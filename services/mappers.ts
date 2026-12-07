import {
  ChargingNetwork,
  ChargingPoint,
  ChargingSession,
  DbPricingElement,
  DbPricingRule,
  Estimation,
  PricingElement,
  PricingElementType,
  PricingRule,
  Subscription,
  UserSettings,
} from "../types";
import { generateId } from "./ids";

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
  user_id?: string;
}

interface DbNetworkRecord {
  id: string;
  created_at?: string;
  user_id?: string;
  name: string;
  charger_type: "AC" | "DC";
  power_kw: number;
  color: string;
  notes: string;
  sample_count: number;
  pricing_rules: unknown;
  fixed_overhead_min: number;
  loss_factor: number;
  ramp_down_threshold_pct: number;
  efficiency_pre_ramp: number;
  efficiency_post_ramp: number;
  average_cost_per_kwh?: number;
  ha_calibrated?: boolean;
  charging_profile?: unknown;
}

interface DbSubscriptionRecord {
  id: string;
  created_at?: string;
  user_id?: string;
  network_name: string;
  payment_card: string;
  monthly_cost: number;
  start_date: string;
  end_date?: string | null;
  notes?: string | null;
}

interface DbEstimationRecord {
  id: string;
  created_at?: string;
  user_id?: string;
  network_id: string;
  network_name_snapshot?: string;
  kwh_requested: number;
  duration_minutes: number;
  cost_total: number;
  cost_kwh: number;
  start_percent: number;
  end_percent: number;
  payment_card?: string;
  start_time_snapshot?: string;
}

interface DbSettingsRecord {
  id: string;
  created_at?: string;
  user_id?: string;
  battery_capacity_kwh: number;
  ref_consumption_l_100km: number;
  fuel_type_id: number;
  ref_fuel_price: number;
  ref_ev_consumption_kwh_100km: number;
  vehicle_max_ac_power_kw: number;
  vehicle_max_dc_power_kw: number;
  charging_curve_ac: unknown;
  charging_curve_dc: unknown;
  ramp_down_threshold_pct: number;
  session_fixed_overhead_min: number;
  ac_loss_factor: number;
  dc_loss_factor: number;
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
    userId: dbSessionRecord.user_id,
  };
};

export const mapSessionToDb = (session: Partial<ChargingSession>) => {
  return {
    // id is usually not sent for inserts, but needed for updates
    // created_at is handled by DB defaults usually
    user_id: session.userId,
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

export const mapPricingRuleFromDb = (db: DbPricingRule): PricingRule => {
  return {
    id: db.id || generateId(),

    timeRange: db.time_range,
    days: db.days,
    paymentMethods: db.payment_methods,
    freeStartMinutes: db.free_start_minutes,
    isSubscription: !!db.is_subscription,

    elements: (Array.isArray(db.elements) ? db.elements : [])
      .filter((e): e is DbPricingElement => e !== null && typeof e === "object")
      .map((e) => ({
        type: e.type as PricingElementType,
        price: Number(e.price),
        stepSize: e.step_size ? Number(e.step_size) : undefined,
        thresholdStart: e.threshold_start ? Number(e.threshold_start) : undefined,
      })),
  };
};

export const mapPricingRuleToDb = (rule: PricingRule) => {
  return {
    id: rule.id,
    time_range: rule.timeRange,
    days: rule.days,
    payment_methods: rule.paymentMethods,
    free_start_minutes: rule.freeStartMinutes,
    is_subscription: rule.isSubscription,
    elements: rule.elements.map((e: PricingElement) => ({
      type: e.type,
      price: e.price,
      step_size: e.stepSize,
      threshold_start: e.thresholdStart,
    })),
  };
};

export const mapNetworkFromDb = (db: DbNetworkRecord): ChargingNetwork => {
  return {
    id: db.id,
    createdAt: db.created_at,
    userId: db.user_id,
    name: db.name,
    chargerType: db.charger_type,
    powerKw: db.power_kw,
    color: db.color,
    notes: db.notes,
    sampleCount: db.sample_count,
    pricingRules: Array.isArray(db.pricing_rules) ? db.pricing_rules.map(mapPricingRuleFromDb) : [],
    fixedOverheadMin: db.fixed_overhead_min,
    lossFactor: db.loss_factor,
    rampDownThresholdPct: db.ramp_down_threshold_pct,
    efficiencyPreRamp: db.efficiency_pre_ramp,
    efficiencyPostRamp: db.efficiency_post_ramp,
    averageCostPerKwh: db.average_cost_per_kwh,
    haCalibrated: db.ha_calibrated,
    chargingProfile: Array.isArray(db.charging_profile) ? db.charging_profile : [],
  };
};

export const mapNetworkToDb = (n: Partial<ChargingNetwork>) => {
  return {
    user_id: n.userId,
    name: n.name,
    charger_type: n.chargerType,
    power_kw: n.powerKw,
    color: n.color,
    notes: n.notes,
    sample_count: n.sampleCount,
    pricing_rules: n.pricingRules ? n.pricingRules.map(mapPricingRuleToDb) : undefined,
    fixed_overhead_min: n.fixedOverheadMin,
    loss_factor: n.lossFactor,
    ramp_down_threshold_pct: n.rampDownThresholdPct,
    efficiency_pre_ramp: n.efficiencyPreRamp,
    efficiency_post_ramp: n.efficiencyPostRamp,
    average_cost_per_kwh: n.averageCostPerKwh,
    ha_calibrated: n.haCalibrated,
    charging_profile: n.chargingProfile,
  };
};

export const mapSubscriptionFromDb = (db: DbSubscriptionRecord): Subscription => {
  return {
    id: db.id,
    createdAt: db.created_at,
    userId: db.user_id,
    networkName: db.network_name,
    paymentCard: db.payment_card,
    monthlyCost: db.monthly_cost,
    startDate: db.start_date,
    endDate: db.end_date,
    notes: db.notes,
  };
};

export const mapSubscriptionToDb = (s: Partial<Subscription>) => {
  return {
    user_id: s.userId,
    network_name: s.networkName,
    payment_card: s.paymentCard,
    monthly_cost: s.monthlyCost,
    start_date: s.startDate,
    end_date: s.endDate,
    notes: s.notes,
  };
};

export const mapEstimationFromDb = (db: DbEstimationRecord): Estimation => {
  return {
    id: db.id,
    createdAt: db.created_at,
    userId: db.user_id,
    networkId: db.network_id,
    networkNameSnapshot: db.network_name_snapshot,
    kwhRequested: db.kwh_requested,
    durationMinutes: db.duration_minutes,
    costTotal: db.cost_total,
    costKwh: db.cost_kwh,
    startPercent: db.start_percent,
    endPercent: db.end_percent,
    paymentCard: db.payment_card,
    startTimeSnapshot: db.start_time_snapshot,
  };
};

export const mapEstimationToDb = (e: Partial<Estimation>) => {
  return {
    user_id: e.userId,
    network_id: e.networkId,
    network_name_snapshot: e.networkNameSnapshot,
    kwh_requested: e.kwhRequested,
    duration_minutes: e.durationMinutes,
    cost_total: e.costTotal,
    cost_kwh: e.costKwh,
    start_percent: e.startPercent,
    end_percent: e.endPercent,
    payment_card: e.paymentCard,
    start_time_snapshot: e.startTimeSnapshot,
  };
};

export const mapSettingsFromDb = (db: DbSettingsRecord): UserSettings => {
  return {
    id: db.id,
    createdAt: db.created_at,
    userId: db.user_id,
    batteryCapacityKwh: db.battery_capacity_kwh,
    refConsumptionL100km: db.ref_consumption_l_100km,
    fuelTypeId: db.fuel_type_id,
    refFuelPrice: db.ref_fuel_price,
    refEvConsumptionKwh100km: db.ref_ev_consumption_kwh_100km,
    vehicleMaxAcPowerKw: db.vehicle_max_ac_power_kw,
    vehicleMaxDcPowerKw: db.vehicle_max_dc_power_kw,
    chargingCurveAc: Array.isArray(db.charging_curve_ac) ? db.charging_curve_ac : [],
    chargingCurveDc: Array.isArray(db.charging_curve_dc) ? db.charging_curve_dc : [],
    rampDownThresholdPct: db.ramp_down_threshold_pct,
    sessionFixedOverheadMin: db.session_fixed_overhead_min,
    acLossFactor: db.ac_loss_factor,
    dcLossFactor: db.dc_loss_factor,
  };
};

export const mapSettingsToDb = (s: Partial<UserSettings>) => {
  return {
    user_id: s.userId,
    battery_capacity_kwh: s.batteryCapacityKwh,
    ref_consumption_l_100km: s.refConsumptionL100km,
    fuel_type_id: s.fuelTypeId,
    ref_fuel_price: s.refFuelPrice,
    ref_ev_consumption_kwh_100km: s.refEvConsumptionKwh100km,
    vehicle_max_ac_power_kw: s.vehicleMaxAcPowerKw,
    vehicle_max_dc_power_kw: s.vehicleMaxDcPowerKw,
    charging_curve_ac: s.chargingCurveAc,
    charging_curve_dc: s.chargingCurveDc,
    ramp_down_threshold_pct: s.rampDownThresholdPct,
    session_fixed_overhead_min: s.sessionFixedOverheadMin,
    ac_loss_factor: s.acLossFactor,
    dc_loss_factor: s.dcLossFactor,
  };
};
