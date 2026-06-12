import { supabase } from "./supabaseClient";
import { ChargingPoint, UserSettings, VehicleChargingCurvePoint } from "../types";
import { logger } from "./logger";
import { mapSettingsFromDb, mapSettingsToDb, normalizeChargingPoints } from "./mappers";

export const normalizeStoredCurve = (value: unknown): VehicleChargingCurvePoint[] => {
  if (!Array.isArray(value)) return [];

  return value
    .filter((entry): entry is { soc: unknown; powerKw: unknown } => typeof entry === "object" && entry !== null)
    .map((entry) => ({
      soc: Math.round(Number(entry.soc)),
      powerKw: Number(entry.powerKw),
    }))
    .filter((entry) => Number.isFinite(entry.soc) && Number.isFinite(entry.powerKw) && entry.soc >= 0 && entry.soc <= 100 && entry.powerKw > 0)
    .sort((left, right) => left.soc - right.soc);
};

export const mergeMaxChargingCurve = (
  existingCurve: VehicleChargingCurvePoint[],
  importedPoints: ChargingPoint[],
  vehicleMaxPowerKw: number
): VehicleChargingCurvePoint[] => {
  const merged = new Map<number, number>();

  for (const point of existingCurve) {
    if (!Number.isFinite(point.soc) || !Number.isFinite(point.powerKw)) continue;
    merged.set(point.soc, Math.min(point.powerKw, vehicleMaxPowerKw));
  }

  for (const point of importedPoints) {
    if (point.soc === null || point.powerKw === null) continue;
    const soc = Math.round(point.soc);
    if (soc < 0 || soc > 100) continue;
    const powerKw = Math.min(Math.max(point.powerKw, 0), vehicleMaxPowerKw);
    const existingPower = merged.get(soc) ?? 0;
    if (powerKw > existingPower) {
      merged.set(soc, powerKw);
    }
  }

  const sorted = Array.from(merged.entries())
    .sort(([a], [b]) => a - b)
    .map(([soc, powerKw]) => ({ soc, powerKw }));

  // Aucun lissage ici : on conserve uniquement le max brut observé par SOC.
  // Le lissage est appliqué une seule fois en aval via smoothChargingCurve().
  return sorted.map((point) => ({ soc: point.soc, powerKw: parseFloat(point.powerKw.toFixed(3)) }));
};

/**
 * Applique un lissage "max de voisinage" sur une courbe déjà construite.
 * À appeler UNE SEULE FOIS sur la courbe finale, jamais à chaque merge intermédiaire.
 *
 * Principe : pour chaque SOC, prend le maximum observé dans une fenêtre de ±windowSize
 * afin de combler les creux dus à l'entrelacement de sessions différentes.
 */
export const smoothChargingCurve = (curve: VehicleChargingCurvePoint[], windowSize = 2): VehicleChargingCurvePoint[] => {
  if (curve.length === 0) return [];

  const sorted = [...curve].sort((a, b) => a.soc - b.soc);

  return sorted.map((point, i) => {
    const window = sorted.slice(Math.max(0, i - windowSize), Math.min(sorted.length, i + windowSize + 1));
    const maxPower = Math.max(...window.map((p) => p.powerKw));
    return { soc: point.soc, powerKw: parseFloat(maxPower.toFixed(3)) };
  });
};

export const SettingsService = {
  getSettings: async (): Promise<UserSettings> => {
    const { data, error } = await supabase.from("user_settings").select("*").limit(1).single();

    if (error) {
      logger.warn("Error fetching settings, using defaults", error);
      // Fallback defaults if DB is empty or error
      return {
        id: "default",
        batteryCapacityKwh: 60,

        // Default Thermal Reference (Gazole generic)
        refConsumptionL100km: 6.0,
        fuelTypeId: 1, // Gazole
        refFuelPrice: 1.75, // Default price
        refEvConsumptionKwh100km: 18.0, // Default EV consumption for calculation

        // Default Vehicle Limits
        vehicleMaxAcPowerKw: 11,
        vehicleMaxDcPowerKw: 139,
        chargingCurveAc: [],
        chargingCurveDc: [],

        // Global Defaults
        rampDownThresholdPct: 80,
        sessionFixedOverheadMin: 3,
        acLossFactor: 0.1,
        dcLossFactor: 0.1,
      };
    }

    return mapSettingsFromDb(data);
  },

  updateSettings: async (id: string, settings: Partial<UserSettings>): Promise<void> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = session?.user?.id;

    const dbPayload = mapSettingsToDb({ ...settings, userId });
    // Remove undefined
    const cleanedPayload = Object.fromEntries(Object.entries(dbPayload).filter(([_, v]) => v !== undefined));

    // Check if ID exists, if 'default' (fallback mode), we need to insert instead
    if (id === "default") {
      const { error } = await supabase.from("user_settings").insert([cleanedPayload]);
      if (error) throw error;
    } else {
      const { error } = await supabase.from("user_settings").update(cleanedPayload).eq("id", id);
      if (error) throw error;
    }
  },

  updateChargingCurveFromImport: async (chargerType: "AC" | "DC", importedPoints: ChargingPoint[]): Promise<void> => {
    const settings = await SettingsService.getSettings();
    const isAC = chargerType === "AC";
    const vehicleMaxPowerKw = isAC ? settings.vehicleMaxAcPowerKw || 11 : settings.vehicleMaxDcPowerKw || 139;
    const targetField = isAC ? "chargingCurveAc" : "chargingCurveDc";
    const currentCurve = isAC ? settings.chargingCurveAc : settings.chargingCurveDc;
    const nextCurve = smoothChargingCurve(mergeMaxChargingCurve(currentCurve, importedPoints, vehicleMaxPowerKw));

    await SettingsService.updateSettings(settings.id, {
      [targetField]: nextCurve,
    });
  },

  rebuildChargingCurvesFromImports: async (): Promise<void> => {
    const settings = await SettingsService.getSettings();
    const { data, error } = await supabase.from("charging_sessions").select("charger_type, charging_points").not("charging_points", "is", null);

    if (error) {
      logger.error("Erreur lors du recalcul des courbes globales", error);
      throw error;
    }

    let chargingCurveAc: VehicleChargingCurvePoint[] = [];
    let chargingCurveDc: VehicleChargingCurvePoint[] = [];

    for (const session of data ?? []) {
      const chargerType = session.charger_type as "AC" | "DC" | null;
      const chargingPoints = normalizeChargingPoints(session.charging_points) ?? [];
      if (!chargerType || chargingPoints.length === 0) continue;

      if (chargerType === "AC") {
        chargingCurveAc = mergeMaxChargingCurve(chargingCurveAc, chargingPoints, settings.vehicleMaxAcPowerKw || 11);
      } else {
        chargingCurveDc = mergeMaxChargingCurve(chargingCurveDc, chargingPoints, settings.vehicleMaxDcPowerKw || 139);
      }
    }

    await SettingsService.updateSettings(settings.id, {
      chargingCurveAc: smoothChargingCurve(chargingCurveAc),
      chargingCurveDc: smoothChargingCurve(chargingCurveDc),
    });
  },
};
