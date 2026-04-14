import { supabase } from "./supabaseClient";
import { ChargingPoint, UserSettings, VehicleChargingCurvePoint } from "../types";
import { logger } from "./logger";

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

  // Lissage par fenêtre glissante de 5 SOC points (±2) : prend le max du voisinage
  // pour éliminer les discontinuités entre sessions de puissance différente (AC vs DC)
  return sorted.map((point, i) => {
    const window = sorted.slice(Math.max(0, i - 2), Math.min(sorted.length, i + 3));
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
        battery_capacity_kwh: 60,

        // Default Thermal Reference (Gazole generic)
        ref_consumption_l_100km: 6.0,
        fuel_type_id: 1, // Gazole
        ref_fuel_price: 1.75, // Default price
        ref_ev_consumption_kwh_100km: 18.0, // Default EV consumption for calculation

        // Default Vehicle Limits
        vehicle_max_ac_power_kw: 11,
        vehicle_max_dc_power_kw: 139,
        charging_curve_ac: [],
        charging_curve_dc: [],

        // Global Defaults
        ramp_down_threshold_pct: 80,
        session_fixed_overhead_min: 3,
        ac_loss_factor: 0.1,
        dc_loss_factor: 0.1,
      };
    }

    // Migration helper: if old data exists but new fields are missing
    const safeData = {
      ...data,
      ref_consumption_l_100km: data.ref_consumption_l_100km ?? 6.0,
      fuel_type_id: data.fuel_type_id ?? 1,
      ref_fuel_price: data.ref_fuel_price ?? 1.75,
      ref_ev_consumption_kwh_100km: data.ref_ev_consumption_kwh_100km ?? 18.0,
      vehicle_max_ac_power_kw: data.vehicle_max_ac_power_kw ?? 11,
      vehicle_max_dc_power_kw: data.vehicle_max_dc_power_kw ?? 139,
      charging_curve_ac: normalizeStoredCurve(data.charging_curve_ac),
      charging_curve_dc: normalizeStoredCurve(data.charging_curve_dc),
    };

    return safeData;
  },

  updateSettings: async (id: string, settings: Partial<UserSettings>): Promise<void> => {
    // Check if ID exists, if 'default' (fallback mode), we need to insert instead
    if (id === "default") {
      const { error } = await supabase.from("user_settings").insert([settings]);
      if (error) throw error;
    } else {
      const { error } = await supabase.from("user_settings").update(settings).eq("id", id);
      if (error) throw error;
    }
  },

  updateChargingCurveFromImport: async (chargerType: "AC" | "DC", importedPoints: ChargingPoint[]): Promise<void> => {
    const settings = await SettingsService.getSettings();
    const isAC = chargerType === "AC";
    const vehicleMaxPowerKw = isAC ? settings.vehicle_max_ac_power_kw || 11 : settings.vehicle_max_dc_power_kw || 139;
    const targetField = isAC ? "charging_curve_ac" : "charging_curve_dc";
    const currentCurve = isAC ? settings.charging_curve_ac : settings.charging_curve_dc;
    const nextCurve = mergeMaxChargingCurve(currentCurve, importedPoints, vehicleMaxPowerKw);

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
      const chargingPoints = Array.isArray(session.charging_points) ? (session.charging_points as ChargingPoint[]) : [];
      if (!chargerType || chargingPoints.length === 0) continue;

      if (chargerType === "AC") {
        chargingCurveAc = mergeMaxChargingCurve(chargingCurveAc, chargingPoints, settings.vehicle_max_ac_power_kw || 11);
      } else {
        chargingCurveDc = mergeMaxChargingCurve(chargingCurveDc, chargingPoints, settings.vehicle_max_dc_power_kw || 139);
      }
    }

    await SettingsService.updateSettings(settings.id, {
      charging_curve_ac: chargingCurveAc,
      charging_curve_dc: chargingCurveDc,
    });
  },
};
