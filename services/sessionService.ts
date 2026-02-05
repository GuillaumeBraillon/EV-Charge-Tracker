import { supabase } from "./supabaseClient";
import { SettingsService } from "./settingsService";
import { NetworkService } from "./networkService";
import { FuelService } from "./fuelService";
import { ChargingSession, ComputedSessionStats, GlobalStats, UserSettings } from "../types";
import { logger } from "./logger";
import { mapSessionFromDb, mapSessionToDb } from "./mappers";

// Helper to calculate derived stats with fallback logic
const enrichSession = (session: ChargingSession, prevSession: ChargingSession | null, settings: UserSettings): ComputedSessionStats => {
  const distance = prevSession ? session.mileageKm - prevSession.mileageKm : 0;

  // Consumption logic
  let percentConsumedDriving = 0;
  if (prevSession) {
    percentConsumedDriving = prevSession.percentEnd - session.percentStart;
    if (percentConsumedDriving < 0) percentConsumedDriving = 0;
  }

  const kwhConsumedEstimated = (percentConsumedDriving / 100) * settings.battery_capacity_kwh;
  const conso100 = distance > 0 ? (kwhConsumedEstimated / distance) * 100 : 0;

  // --- HYBRID Fuel Pricing Logic ---
  // 1. If session has a stored historical price (fetched from API), use it.
  // 2. Otherwise, fallback to the user's Reference Price settings.
  const fuelPricePerLiter = session.historicalFuelPrice || settings.ref_fuel_price;

  // --- NOUVEAU CALCUL D'ÉCONOMIE (Basé sur l'Énergie) ---
  // Au lieu d'utiliser la distance passée (qui est aléatoire selon quand on charge),
  // on convertit l'énergie acquise (kWh) en "Kilomètres théoriques gagnés"
  // puis on calcule combien ces km auraient coûté en essence.
  const evRefConso = settings.ref_ev_consumption_kwh_100km || 18; // Sécurité si 0 ou undefined

  const theoreticalRangeGainedKm = (session.kwhRecharged / evRefConso) * 100;
  const thermalCost = (theoreticalRangeGainedKm / 100) * settings.ref_consumption_l_100km * fuelPricePerLiter;

  const savings = thermalCost - session.costEuro;

  return {
    ...session,
    percentDiff: session.percentEnd - session.percentStart,
    distanceSinceLast: distance,
    consumptionKwh100km: parseFloat(conso100.toFixed(1)),
    savingsEuro: parseFloat(savings.toFixed(2)),
    costPerKwh: session.kwhRecharged > 0 ? parseFloat((session.costEuro / session.kwhRecharged).toFixed(2)) : 0,
    thermalPriceSnapshot: fuelPricePerLiter,
  };
};

const triggerCalibration = async () => {
  try {
    const settings = await SettingsService.getSettings();
    await NetworkService.syncNetworkCalibration(settings);
  } catch (e) {
    logger.error("Auto-calibration failed", e);
  }
};

export const SessionService = {
  getSessions: async (): Promise<ComputedSessionStats[]> => {
    const settings = await SettingsService.getSettings();
    // On s'assure de bien récupérer le champ historical_fuel_price
    const { data, error } = await supabase.from("charging_sessions").select("*").order("start_time", { ascending: true });

    if (error) throw error;
    if (!data) return [];

    const domainSessions = data.map(mapSessionFromDb);

    const sorted = [...domainSessions].sort((a, b) => {
      if (a.mileageKm !== b.mileageKm) return a.mileageKm - b.mileageKm;
      return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
    });

    const enriched: ComputedSessionStats[] = [];
    for (let i = 0; i < sorted.length; i++) {
      const prev = i > 0 ? sorted[i - 1] : null;
      enriched.push(enrichSession(sorted[i], prev, settings));
    }
    return enriched.reverse();
  },

  addSession: async (session: Omit<ChargingSession, "id">): Promise<void> => {
    const dbPayload = mapSessionToDb(session);
    // Remove undefined values to avoid issues
    const cleanedPayload = Object.fromEntries(Object.entries(dbPayload).filter(([_, v]) => v !== undefined));

    const { error } = await supabase.from("charging_sessions").insert([cleanedPayload]);
    if (error) throw error;
    await triggerCalibration();
  },

  updateSession: async (id: string, session: Partial<ChargingSession>): Promise<void> => {
    const dbPayload = mapSessionToDb(session);
    const cleanedPayload = Object.fromEntries(Object.entries(dbPayload).filter(([_, v]) => v !== undefined));

    const { error } = await supabase.from("charging_sessions").update(cleanedPayload).eq("id", id);
    if (error) throw error;
    await triggerCalibration();
  },

  deleteSession: async (id: string): Promise<void> => {
    const { error } = await supabase.from("charging_sessions").delete().eq("id", id);
    if (error) throw error;
    await triggerCalibration();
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

  getStats: (sessions: ComputedSessionStats[]): GlobalStats => {
    const total_kwh = sessions.reduce((acc, s) => acc + s.kwhRecharged, 0);
    const total_cost = sessions.reduce((acc, s) => acc + s.costEuro, 0);
    const total_sessions = sessions.length;

    const validDrivingSessions = sessions.filter((s) => s.distanceSinceLast > 0);
    const total_distance = validDrivingSessions.reduce((acc, s) => acc + s.distanceSinceLast, 0);
    const total_savings = validDrivingSessions.reduce((acc, s) => acc + s.savingsEuro, 0);

    let total_consumed_kwh = 0;
    validDrivingSessions.forEach((s) => {
      const consumption = (s.consumptionKwh100km * s.distanceSinceLast) / 100;
      total_consumed_kwh += consumption;
    });

    const avg_conso_100km = total_distance > 0 ? (total_consumed_kwh / total_distance) * 100 : 0;

    return {
      totalKwh: parseFloat(total_kwh.toFixed(1)),
      totalCost: parseFloat(total_cost.toFixed(2)),
      avgConso100km: parseFloat(avg_conso_100km.toFixed(1)),
      totalSavings: parseFloat(total_savings.toFixed(2)),
      totalSessions: total_sessions,
      totalDistance: total_distance,
    };
  },
};
