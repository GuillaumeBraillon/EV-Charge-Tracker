import { supabase } from "./supabaseClient";
import { SettingsService } from "./settingsService";
import { FuelService } from "./fuelService";
import { ChargingPoint, ChargingSession, ComputedSessionStats, GlobalStats, UserSettings } from "../types";
import { logger } from "./logger";
import { mapSessionFromDb, mapSessionToDb } from "./mappers";
import { enrichSession, computeGlobalStats } from "./sessionCalculations";
import { syncSubscriptionCosts } from "./subscriptionService";
import { toLocalDay } from "./timeUtils";

const compareSessionsByJourneyOrder = (left: ChargingSession, right: ChargingSession) => {
  if (left.vehicleTotalKm !== right.vehicleTotalKm) {
    return left.vehicleTotalKm - right.vehicleTotalKm;
  }

  const leftStartTime = new Date(left.startTime).getTime();
  const rightStartTime = new Date(right.startTime).getTime();
  if (leftStartTime !== rightStartTime) {
    return leftStartTime - rightStartTime;
  }

  return left.id.localeCompare(right.id);
};

const sortSessionsByJourneyOrder = (sessions: ChargingSession[]) => {
  return [...sessions].sort(compareSessionsByJourneyOrder);
};

const syncStoredConsumptionValues = async (settings: UserSettings) => {
  const { data, error } = await supabase.from("charging_sessions").select("*");
  if (error) throw error;
  if (!data || data.length === 0) return;

  const orderedSessions = sortSessionsByJourneyOrder(data.map(mapSessionFromDb));

  for (let index = 0; index < orderedSessions.length; index++) {
    const currentSession = orderedSessions[index];
    const previousSession = index > 0 ? orderedSessions[index - 1] : null;
    const nextConsumption = enrichSession(currentSession, previousSession, settings).consumptionKwh100km ?? null;
    const currentConsumption = currentSession.consumptionKwh100km ?? null;

    if (currentConsumption === nextConsumption) continue;

    const { error: updateError } = await supabase.from("charging_sessions").update({ consumption_kwh_100km: nextConsumption }).eq("id", currentSession.id);
    if (updateError) throw updateError;
  }
};

/** Trie les sessions par ordre de trajet et calcule leurs statistiques (la plus récente en premier). @pure */
const enrichSessions = (sessions: ChargingSession[], settings: UserSettings): ComputedSessionStats[] => {
  const sorted = sortSessionsByJourneyOrder(sessions);
  return sorted.map((session, index) => enrichSession(session, index > 0 ? sorted[index - 1] : null, settings)).reverse();
};

/**
 * Recalculs qui suivent une écriture déjà enregistrée (consommations, parts d'abonnement).
 * Un échec ne doit pas faire passer l'écriture pour ratée, sinon un nouvel essai crée un doublon :
 * il est tracé et signalé par la valeur de retour.
 */
const runFollowUpSyncs = async (getSettings: () => UserSettings | Promise<UserSettings>, paymentCards: Array<string | null | undefined>): Promise<boolean> => {
  let synced = true;
  try {
    await syncStoredConsumptionValues(await getSettings());
  } catch (error) {
    logger.error("Recalcul des consommations échoué", error);
    synced = false;
  }
  try {
    await syncSubscriptionCosts({ paymentCards });
  } catch (error) {
    logger.error("Recalcul des parts d'abonnement échoué", error);
    synced = false;
  }
  return synced;
};

export interface SessionMutationResult {
  id: string;
  /** Faux si la modification est enregistrée mais qu'un recalcul associé a échoué */
  synced: boolean;
  /** Vrai si le prix historique du carburant doit être récupéré (ajout ou changement de jour) */
  needsFuelPrice: boolean;
}

export const SessionService = {
  getSessions: async (settings: UserSettings): Promise<ComputedSessionStats[]> => {
    // On s'assure de bien récupérer le champ historical_fuel_price
    const { data, error } = await supabase.from("charging_sessions").select("*").order("start_time", { ascending: true });

    if (error) throw error;
    if (!data) return [];

    return enrichSessions(data.map(mapSessionFromDb), settings);
  },

  /** Recalcule les statistiques de sessions déjà chargées, après un changement de réglages. */
  recomputeSessions: (sessions: ComputedSessionStats[], settings: UserSettings): ComputedSessionStats[] => enrichSessions(sessions, settings),

  addSession: async (session: Omit<ChargingSession, "id">, settings: UserSettings): Promise<SessionMutationResult> => {
    try {
      const {
        data: { session: authSession },
      } = await supabase.auth.getSession();
      const userId = authSession?.user?.id;

      const sessionToSave: Omit<ChargingSession, "id"> = { ...session, userId };

      const dbPayload = mapSessionToDb(sessionToSave);
      const cleanedPayload = Object.fromEntries(Object.entries(dbPayload).filter(([_, v]) => v !== undefined));

      const { data, error } = await supabase.from("charging_sessions").insert([cleanedPayload]).select("id").single();
      if (error) throw error;
      return { id: data.id as string, synced: await runFollowUpSyncs(() => settings, [session.paymentCard]), needsFuelPrice: true };
    } catch (err) {
      logger.error("addSession failed", err);
      throw err;
    }
  },

  updateSession: async (id: string, session: Partial<ChargingSession>, settings: UserSettings): Promise<SessionMutationResult> => {
    try {
      const { data: existingData, error: fetchError } = await supabase.from("charging_sessions").select("*").eq("id", id).limit(1);

      if (fetchError) throw fetchError;
      const existing = existingData?.[0];
      if (!existing) throw new Error("Session introuvable");

      const existingMapped = mapSessionFromDb(existing);
      const updatedSession: ChargingSession = { ...existingMapped, ...(session as ChargingSession) };
      const impactedPaymentCards = [existingMapped.paymentCard, updatedSession.paymentCard];

      // Le prix historique du carburant correspond au jour de la recharge : il n'est plus valable si elle change de jour
      const dayChanged = toLocalDay(new Date(existingMapped.startTime)) !== toLocalDay(new Date(updatedSession.startTime));
      const dbPayload = { ...mapSessionToDb(updatedSession), ...(dayChanged ? { historical_fuel_price: null } : {}) };
      const cleanedPayload = Object.fromEntries(Object.entries(dbPayload).filter(([_, v]) => v !== undefined));

      const { error: updateError } = await supabase.from("charging_sessions").update(cleanedPayload).eq("id", id);

      if (updateError) throw updateError;
      return { id, synced: await runFollowUpSyncs(() => settings, impactedPaymentCards), needsFuelPrice: dayChanged };
    } catch (err) {
      logger.error("updateSession failed", err);
      throw err;
    }
  },

  deleteSession: async (id: string): Promise<SessionMutationResult> => {
    const { data: existingSession, error: fetchError } = await supabase.from("charging_sessions").select("payment_card").eq("id", id).maybeSingle();
    if (fetchError) throw fetchError;

    const { error } = await supabase.from("charging_sessions").delete().eq("id", id);
    if (error) throw error;

    return { id, synced: await runFollowUpSyncs(SettingsService.getSettings, [existingSession?.payment_card]), needsFuelPrice: false };
  },

  /**
   * Force update historical price for a single session
   */
  syncSessionFuelPrice: async (sessionId: string): Promise<number | null> => {
    // 1. Get Session Date (Raw DB Access)
    const { data: session, error: fetchError } = await supabase.from("charging_sessions").select("start_time").eq("id", sessionId).maybeSingle();
    if (fetchError) throw fetchError;
    if (!session) return null;

    // 2. Get Fuel ID setting
    const settings = await SettingsService.getSettings();
    if (!settings.fuelTypeId) return null;

    // 3. Fetch Price
    const price = await FuelService.getAveragePriceForDate(toLocalDay(new Date(session.start_time)), settings.fuelTypeId);

    // 4. Update DB
    if (price) {
      const { error: updateError } = await supabase.from("charging_sessions").update({ historical_fuel_price: price }).eq("id", sessionId);
      if (updateError) throw updateError;
      return price;
    }
    return null;
  },

  /**
   * Batch process to fetch historical fuel prices for all sessions
   * @param onProgress Callback for progress bar
   * @param force If true, overwrites existing historical prices
   * Lève à la fin si des prix récupérés n'ont pas pu être enregistrés (les autres le sont).
   */
  updateHistoricalPrices: async (onProgress?: (current: number, total: number) => void, force: boolean = false) => {
    const settings = await SettingsService.getSettings();
    const fuelId = settings.fuelTypeId;
    if (!fuelId) return;

    // On s'assure de récupérer les sessions, y compris le prix déjà stocké
    const { data: sessions, error: fetchError } = await supabase.from("charging_sessions").select("id, start_time, historical_fuel_price");
    if (fetchError) throw fetchError;
    if (!sessions) return;

    let processed = 0;
    let failedUpdates = 0;
    const total = sessions.length;

    for (const session of sessions) {
      // Si force est vrai OU si le prix est manquant
      if (force || session.historical_fuel_price === null || session.historical_fuel_price === undefined) {
        const price = await FuelService.getAveragePriceForDate(toLocalDay(new Date(session.start_time)), fuelId);

        if (price) {
          // Sauvegarde explicite du prix historique
          const { error } = await supabase.from("charging_sessions").update({ historical_fuel_price: price }).eq("id", session.id);
          if (error) {
            logger.error("Failed to update historical fuel price for session", { sessionId: session.id, error });
            failedUpdates++;
          }
        }
        // Petit délai pour éviter le rate-limiting
        await new Promise((r) => setTimeout(r, 150));
      }
      processed++;
      if (onProgress) onProgress(processed, total);
    }
    if (failedUpdates > 0) throw new Error(`${failedUpdates} prix historique(s) non enregistré(s)`);
  },

  getStats: (sessions: ComputedSessionStats[]): GlobalStats => computeGlobalStats(sessions),

  /**
   * Sauvegarde la courbe de recharge (points Home Assistant) pour une session.
   * Nécessite la colonne `charging_points` (JSONB) dans la table `charging_sessions`.
   */
  saveChargingPoints: async (sessionId: string, points: ChargingPoint[]): Promise<void> => {
    const { error } = await supabase.from("charging_sessions").update({ charging_points: points }).eq("id", sessionId);

    if (error) {
      logger.error("saveChargingPoints failed", error);
      throw error;
    }
  },

  deleteChargingPoints: async (sessionId: string): Promise<void> => {
    const { error } = await supabase.from("charging_sessions").update({ charging_points: null }).eq("id", sessionId);

    if (error) {
      logger.error("deleteChargingPoints failed", error);
      throw error;
    }
  },
};
