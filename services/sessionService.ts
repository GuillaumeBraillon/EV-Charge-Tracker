import { supabase } from "./supabaseClient";
import { SettingsService } from "./settingsService";
import { FuelService } from "./fuelService";
import { ChargingSession, ComputedSessionStats, GlobalStats, UserSettings } from "../types";
import { logger } from "./logger";
import { mapSessionFromDb, mapSessionToDb } from "./mappers";
import { enrichSession, computeGlobalStats } from "./sessionCalculations";

export const SessionService = {
  getSessions: async (settings: UserSettings): Promise<ComputedSessionStats[]> => {
    // On s'assure de bien récupérer le champ historical_fuel_price
    const { data, error } = await supabase.from("charging_sessions").select("*").order("start_time", { ascending: true });

    if (error) throw error;
    if (!data) return [];

    const domainSessions = data.map(mapSessionFromDb);

    const sorted = [...domainSessions].sort((a, b) => {
      if (a.vehicleTotalKm !== b.vehicleTotalKm) return a.vehicleTotalKm - b.vehicleTotalKm;
      return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
    });

    const enriched: ComputedSessionStats[] = [];
    for (let i = 0; i < sorted.length; i++) {
      const prev = i > 0 ? sorted[i - 1] : null;
      const item = enrichSession(sorted[i], prev, settings);
      // Préférer la valeur stockée en base :
      // - si la colonne existe (même NULL), on la prend telle quelle (y compris null)
      // - si elle est undefined (pas présente), on conserve la valeur calculée
      if (sorted[i].consumptionKwh100km !== undefined) {
        item.consumptionKwh100km = sorted[i].consumptionKwh100km;
      }
      enriched.push(item);
    }
    return enriched.reverse();
  },

  addSession: async (session: Omit<ChargingSession, "id">, settings: UserSettings): Promise<string | null> => {
    // Compute derived consumption before saving so it is stored in DB
    try {
      // Find previous session by start_time (chronological previous)
      const { data: prevData } = await supabase
        .from("charging_sessions")
        .select("*")
        .lt("start_time", session.startTime)
        .order("start_time", { ascending: false })
        .limit(1);

      const prevSession = prevData?.[0] ? mapSessionFromDb(prevData[0]) : null;

      const enriched = enrichSession(session as ChargingSession, prevSession as ChargingSession | null, settings);
      const sessionToSave: Omit<ChargingSession, "id"> = { ...session, consumptionKwh100km: enriched.consumptionKwh100km };

      const dbPayload = mapSessionToDb(sessionToSave);
      // Remove undefined values to avoid issues
      const cleanedPayload = Object.fromEntries(Object.entries(dbPayload).filter(([_, v]) => v !== undefined));

      const { data, error } = await supabase.from("charging_sessions").insert([cleanedPayload]).select("id").single();
      if (error) throw error;
      return data?.id ?? null;
    } catch (err) {
      logger.error("addSession failed", err);
      throw err;
    }
  },

  updateSession: async (id: string, session: Partial<ChargingSession>, settings: UserSettings): Promise<void> => {
    try {
      // Session existante
      const { data: existingData, error: fetchError } = await supabase.from("charging_sessions").select("*").eq("id", id).limit(1);

      if (fetchError) throw fetchError;
      const existing = existingData?.[0];
      if (!existing) throw new Error("Session introuvable");

      const existingMapped = mapSessionFromDb(existing);
      const updatedSession: ChargingSession = { ...existingMapped, ...(session as ChargingSession) };

      const enriched = enrichSession(updatedSession, null, settings);
      updatedSession.consumptionKwh100km = enriched.consumptionKwh100km;

      // Session précédente
      const { data: prevData, error: prevError } = await supabase
        .from("charging_sessions")
        .select("*")
        .lt("start_time", updatedSession.startTime)
        .neq("id", id)
        .order("start_time", { ascending: false })
        .limit(1);

      if (prevError) throw prevError;
      const prevSession = prevData?.[0] ? mapSessionFromDb(prevData[0]) : null;

      const enrichedWithPrev = enrichSession(updatedSession, prevSession, settings);
      updatedSession.consumptionKwh100km = enrichedWithPrev.consumptionKwh100km;

      const dbPayload = mapSessionToDb(updatedSession);
      const cleanedPayload = Object.fromEntries(Object.entries(dbPayload).filter(([_, v]) => v !== undefined));

      const { error: updateError } = await supabase.from("charging_sessions").update(cleanedPayload).eq("id", id);

      if (updateError) throw updateError;

      // Session suivante
      const { data: nextData, error: nextError } = await supabase
        .from("charging_sessions")
        .select("*")
        .gt("start_time", updatedSession.startTime)
        .order("start_time", { ascending: true })
        .limit(1);

      if (nextError) throw nextError;
      const nextSession = nextData?.[0] ? mapSessionFromDb(nextData[0]) : null;

      if (nextSession) {
        const nextEnriched = enrichSession(nextSession, updatedSession, settings);
        try {
          await supabase.from("charging_sessions").update({ consumption_kwh_100km: nextEnriched.consumptionKwh100km }).eq("id", nextSession.id);
        } catch (e) {
          logger.warn("Failed to update next session consumption", e);
        }
      }
    } catch (err) {
      logger.error("updateSession failed", err);
      throw err;
    }
  },

  deleteSession: async (id: string): Promise<void> => {
    const { error } = await supabase.from("charging_sessions").delete().eq("id", id);
    if (error) throw error;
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
    if (!settings.fuel_type_id) return null;

    // 3. Fetch Price
    const dateStr = session.start_time.split("T")[0];
    const price = await FuelService.getAveragePriceForDate(dateStr, settings.fuel_type_id);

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
    const fuelId = settings.fuel_type_id;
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
};
