import { supabase } from "./supabaseClient";
import { SettingsService } from "./settingsService";
import { FuelService } from "./fuelService";
import { ChargingPoint, ChargingSession, ComputedSessionStats, GlobalStats, UserSettings } from "../types";
import { logger } from "./logger";
import { mapSessionFromDb, mapSessionToDb } from "./mappers";
import { enrichSession, computeGlobalStats } from "./sessionCalculations";
import { syncSubscriptionCosts } from "./subscriptionService";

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

    await supabase.from("charging_sessions").update({ consumption_kwh_100km: nextConsumption }).eq("id", currentSession.id);
  }
};

export const SessionService = {
  getSessions: async (settings: UserSettings): Promise<ComputedSessionStats[]> => {
    // On s'assure de bien récupérer le champ historical_fuel_price
    const { data, error } = await supabase.from("charging_sessions").select("*").order("start_time", { ascending: true });

    if (error) throw error;
    if (!data) return [];

    const domainSessions = data.map(mapSessionFromDb);

    const sorted = sortSessionsByJourneyOrder(domainSessions);

    const enriched: ComputedSessionStats[] = [];
    for (let i = 0; i < sorted.length; i++) {
      const prev = i > 0 ? sorted[i - 1] : null;
      const item = enrichSession(sorted[i], prev, settings);
      enriched.push(item);
    }
    return enriched.reverse();
  },

  addSession: async (session: Omit<ChargingSession, "id">, settings: UserSettings): Promise<string | null> => {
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
      await syncStoredConsumptionValues(settings);
      try {
        await syncSubscriptionCosts({ paymentCards: [session.paymentCard] });
      } catch (subErr) {
        logger.warn("addSession: subscription sync failed", subErr);
      }
      return data?.id ?? null;
    } catch (err) {
      logger.error("addSession failed", err);
      throw err;
    }
  },

  updateSession: async (id: string, session: Partial<ChargingSession>, settings: UserSettings): Promise<void> => {
    try {
      const { data: existingData, error: fetchError } = await supabase.from("charging_sessions").select("*").eq("id", id).limit(1);

      if (fetchError) throw fetchError;
      const existing = existingData?.[0];
      if (!existing) throw new Error("Session introuvable");

      const existingMapped = mapSessionFromDb(existing);
      const updatedSession: ChargingSession = { ...existingMapped, ...(session as ChargingSession) };
      const impactedPaymentCards = [existingMapped.paymentCard, updatedSession.paymentCard];

      const dbPayload = mapSessionToDb(updatedSession);
      const cleanedPayload = Object.fromEntries(Object.entries(dbPayload).filter(([_, v]) => v !== undefined));

      const { error: updateError } = await supabase.from("charging_sessions").update(cleanedPayload).eq("id", id);

      if (updateError) throw updateError;
      await syncStoredConsumptionValues(settings);
      try {
        await syncSubscriptionCosts({ paymentCards: impactedPaymentCards });
      } catch (subErr) {
        logger.warn("updateSession: subscription sync failed", subErr);
      }
    } catch (err) {
      logger.error("updateSession failed", err);
      throw err;
    }
  },

  deleteSession: async (id: string): Promise<void> => {
    const { data: existingSession, error: fetchError } = await supabase.from("charging_sessions").select("payment_card").eq("id", id).maybeSingle();
    if (fetchError) throw fetchError;

    const { error } = await supabase.from("charging_sessions").delete().eq("id", id);
    if (error) throw error;

    try {
      const settings = await SettingsService.getSettings();
      await syncStoredConsumptionValues(settings);
    } catch (syncError) {
      logger.warn("Failed to resync session consumption after deletion", syncError);
    }
    try {
      await syncSubscriptionCosts({ paymentCards: [existingSession?.payment_card ?? ""] });
    } catch (subErr) {
      logger.warn("deleteSession: subscription sync failed", subErr);
    }
  },

  /**
   * Force update historical price for a single session
   */
  syncSessionFuelPrice: async (sessionId: string): Promise<number | null> => {
    // 1. Get Session Date (Raw DB Access)
    const { data: session } = await supabase.from("charging_sessions").select("start_time").eq("id", sessionId).single();
    if (!session) return null;

    // 2. Get Fuel ID setting
    const settings = await SettingsService.getSettings();
    if (!settings.fuelTypeId) return null;

    // 3. Fetch Price
    const dateStr = session.start_time.split("T")[0];
    const price = await FuelService.getAveragePriceForDate(dateStr, settings.fuelTypeId);

    // 4. Update DB
    if (price) {
      await supabase
        .from("charging_sessions")
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .update({ historical_fuel_price: price } as any)
        .eq("id", sessionId);
      return price;
    }
    return null;
  },

  /**
   * Batch process to fetch historical fuel prices for all sessions
   * @param onProgress Callback for progress bar
   * @param force If true, overwrites existing historical prices
   */
  updateHistoricalPrices: async (onProgress?: (current: number, total: number) => void, force: boolean = false) => {
    const settings = await SettingsService.getSettings();
    const fuelId = settings.fuelTypeId;
    if (!fuelId) return;

    // On s'assure de récupérer les sessions, y compris le prix déjà stocké
    const { data: sessions } = await supabase.from("charging_sessions").select("id, start_time, historical_fuel_price");
    if (!sessions) return;

    let processed = 0;
    const total = sessions.length;

    for (const session of sessions) {
      // Si force est vrai OU si le prix est manquant
      if (force || session.historical_fuel_price === null || session.historical_fuel_price === undefined) {
        const dateStr = session.start_time.split("T")[0];
        const price = await FuelService.getAveragePriceForDate(dateStr, fuelId);

        if (price) {
          // Sauvegarde explicite du prix historique
          try {
            await supabase.from("charging_sessions").update({ historical_fuel_price: price }).eq("id", session.id);
          } catch (error) {
            logger.warn("Failed to update historical fuel price for session", { sessionId: session.id, error });
          }
        }
        // Petit délai pour éviter le rate-limiting
        await new Promise((r) => setTimeout(r, 150));
      }
      processed++;
      if (onProgress) onProgress(processed, total);
    }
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
