import { ChargingPoint, ChargingSession } from "../types";

interface DbSessionRecord {
  id: string;
  created_at?: string;
  network_id: string;
  start_time: string;
  location: string;
  payment_card: string;
  charger_type: "AC" | "DC";
  power_kw: number;
  percent_start: number;
  percent_end: number;
  kwh_recharged: number;
  cost_euro: number;
  mileage_km: number;
  duration_minutes: number;
  remarks: string;
  historical_fuel_price?: number;
  consumption_kwh_100km?: number;
  charging_points?: ChargingPoint[] | string | null;
  subscription_id?: string | null;
  subscription_cost_share?: number | null;
}

export const normalizeChargingPoints = (value: ChargingPoint[] | string | null | undefined): ChargingPoint[] | undefined => {
  if (value == null) return undefined;

  const raw =
    typeof value === "string"
      ? (() => {
          try {
            return JSON.parse(value) as unknown;
          } catch {
            return null;
          }
        })()
      : value;

  if (!Array.isArray(raw)) return undefined;

  const points = raw
    .filter((entry): entry is { time: unknown; soc: unknown; powerKw: unknown } => typeof entry === "object" && entry !== null)
    .map((entry) => ({
      time: String(entry.time ?? ""),
      soc: entry.soc === null ? null : Number(entry.soc),
      powerKw: entry.powerKw === null ? null : Number(entry.powerKw),
    }))
    .filter(
      (entry) => entry.time.length > 0 && (entry.soc === null || Number.isFinite(entry.soc)) && (entry.powerKw === null || Number.isFinite(entry.powerKw))
    );

  return points.length > 0 ? points : undefined;
};

export const mapSessionFromDb = (dbSessionRecord: DbSessionRecord): ChargingSession => {
  return {
    id: dbSessionRecord.id,
    createdAt: dbSessionRecord.created_at,
    chargingNetworkId: dbSessionRecord.network_id,
    startTime: dbSessionRecord.start_time,
    location: dbSessionRecord.location,
    paymentCard: dbSessionRecord.payment_card,
    chargerType: dbSessionRecord.charger_type,
    chargerPowerKw: dbSessionRecord.power_kw,
    startBatteryPercent: dbSessionRecord.percent_start,
    endBatteryPercent: dbSessionRecord.percent_end,
    kwhRecharged: dbSessionRecord.kwh_recharged,
    sessionCostEur: dbSessionRecord.cost_euro,
    vehicleTotalKm: dbSessionRecord.mileage_km,
    sessionDurationMin: dbSessionRecord.duration_minutes,
    remarks: dbSessionRecord.remarks,
    // Calculated or Optional
    batteryPercentAdded: undefined, // Usually calculated later
    historicalFuelPrice: dbSessionRecord.historical_fuel_price,
    consumptionKwh100km: dbSessionRecord.consumption_kwh_100km,
    chargingPoints: normalizeChargingPoints(dbSessionRecord.charging_points),
    subscriptionId: dbSessionRecord.subscription_id ?? null,
    subscriptionCostShare: dbSessionRecord.subscription_cost_share ?? null,
  };
};

export const mapSessionToDb = (session: Partial<ChargingSession>) => {
  return {
    // id is usually not sent for inserts, but needed for updates
    // created_at is handled by DB defaults usually
    network_id: session.chargingNetworkId,
    start_time: session.startTime,
    location: session.location,
    payment_card: session.paymentCard,
    charger_type: session.chargerType,
    power_kw: session.chargerPowerKw,
    percent_start: session.startBatteryPercent,
    percent_end: session.endBatteryPercent,
    kwh_recharged: session.kwhRecharged,
    cost_euro: session.sessionCostEur,
    mileage_km: session.vehicleTotalKm,
    duration_minutes: session.sessionDurationMin,
    remarks: session.remarks,
    historical_fuel_price: session.historicalFuelPrice,
    consumption_kwh_100km: session.consumptionKwh100km,
    charging_points: session.chargingPoints ?? null,
  };
};
