import { supabase } from "./supabaseClient";
import { ChargingPoint, UserSettings, VehicleChargingCurvePoint } from "../types";
import { logger } from "./logger";
import { mapSettingsFromDb, mapSettingsToDb, normalizeChargingPoints } from "./mappers";
import {
  DEFAULT_AC_LOSS_FACTOR,
  DEFAULT_BATTERY_CAPACITY_KWH,
  DEFAULT_DC_LOSS_FACTOR,
  DEFAULT_RAMP_DOWN_THRESHOLD_PCT,
  DEFAULT_VEHICLE_MAX_AC_POWER_KW,
  DEFAULT_VEHICLE_MAX_DC_POWER_KW,
} from "./defaults";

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

/** Identifiant des réglages par défaut, tant qu'aucune ligne n'existe en base. */
const DEFAULT_SETTINGS_ID = "default";

const createDefaultSettings = (): UserSettings => ({
  id: DEFAULT_SETTINGS_ID,
  batteryCapacityKwh: DEFAULT_BATTERY_CAPACITY_KWH,

  // Default Thermal Reference (Gazole generic)
  refConsumptionL100km: 6.0,
  fuelTypeId: 1, // Gazole
  refFuelPrice: 1.75, // Default price
  refEvConsumptionKwh100km: 18.0, // Default EV consumption for calculation

  // Default Vehicle Limits
  vehicleMaxAcPowerKw: DEFAULT_VEHICLE_MAX_AC_POWER_KW,
  vehicleMaxDcPowerKw: DEFAULT_VEHICLE_MAX_DC_POWER_KW,
  chargingCurveAc: [],
  chargingCurveDc: [],

  // Global Defaults
  rampDownThresholdPct: DEFAULT_RAMP_DOWN_THRESHOLD_PCT,
  sessionFixedOverheadMin: 3,
  acLossFactor: DEFAULT_AC_LOSS_FACTOR,
  dcLossFactor: DEFAULT_DC_LOSS_FACTOR,
});

/** Réglages enregistrés, ou null si la table est vide. S'il existe plusieurs lignes, la plus ancienne fait foi. */
const fetchStoredSettings = async (): Promise<UserSettings | null> => {
  const { data, error } = await supabase.from("user_settings").select("*").order("created_at", { ascending: true }).limit(1).maybeSingle();
  if (error) {
    logger.error("Erreur lors de la lecture des réglages", error);
    throw error;
  }
  return data ? mapSettingsFromDb(data) : null;
};

export const SettingsService = {
  /** Lève en cas d'erreur de lecture : les valeurs par défaut ne servent que si aucun réglage n'existe. */
  getSettings: async (): Promise<UserSettings> => (await fetchStoredSettings()) ?? createDefaultSettings(),

  /** Enregistre les champs fournis et renvoie l'identifiant de la ligne (nouveau si elle vient d'être créée). */
  updateSettings: async (id: string, settings: Partial<UserSettings>): Promise<string> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = session?.user?.id;

    const dbPayload = mapSettingsToDb({ ...settings, userId });
    // Retire les champs absents et les nombres invalides (champ vidé)
    const cleanedPayload = Object.fromEntries(
      Object.entries(dbPayload).filter(([_, value]) => value !== undefined && !(typeof value === "number" && !Number.isFinite(value)))
    );

    // Mode "default" : une ligne a pu être créée entre-temps, on la réutilise plutôt que d'en ajouter une
    const targetId = id === DEFAULT_SETTINGS_ID ? (await fetchStoredSettings())?.id : id;

    if (!targetId) {
      const { data, error } = await supabase.from("user_settings").insert([cleanedPayload]).select("id").single();
      if (error) throw error;
      return data.id as string;
    }

    const { error } = await supabase.from("user_settings").update(cleanedPayload).eq("id", targetId);
    if (error) throw error;
    return targetId;
  },

  /** Reconstruit les courbes AC et DC du véhicule depuis les points bruts de toutes les sessions (lissage appliqué une seule fois). */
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
        chargingCurveAc = mergeMaxChargingCurve(chargingCurveAc, chargingPoints, settings.vehicleMaxAcPowerKw || DEFAULT_VEHICLE_MAX_AC_POWER_KW);
      } else {
        chargingCurveDc = mergeMaxChargingCurve(chargingCurveDc, chargingPoints, settings.vehicleMaxDcPowerKw || DEFAULT_VEHICLE_MAX_DC_POWER_KW);
      }
    }

    await SettingsService.updateSettings(settings.id, {
      chargingCurveAc: smoothChargingCurve(chargingCurveAc),
      chargingCurveDc: smoothChargingCurve(chargingCurveDc),
    });
  },
};
