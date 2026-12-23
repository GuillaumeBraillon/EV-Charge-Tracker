export interface TimeRange {
  start: string; // "HH:MM"
  end: string; // "HH:MM"
}

export type PricingElementType = "session_fee" | "per_kwh" | "per_minute" | "per_hour";

export interface PricingElement {
  type: PricingElementType;
  price: number; // Montant en € (ex: 0.59) - corresponds to 'price' in DB
  stepSize?: number; // Pas de facturation (ex: 60 pour une minute si on parle en secondes)
  thresholdStart?: number; // Seuil de déclenchement (ex: gratuit avant 20kWh, ou surcoût après 60min)
}

export type DbPricingElement = {
  type: unknown;
  price: unknown;
  step_size?: unknown;
  threshold_start?: unknown;
};

export interface PricingRule {
  id: string; // Pour manipulation UI
  timeRange?: TimeRange; // Si vide = tout le temps (Règle par défaut)
  days?: number[]; // 0-6 (Dimanche-Samedi), optionnel (Préparation futur)
  paymentMethods?: string[]; // Ex: ["CB", "Fulli"] - Si vide = s'applique à tout le monde
  freeStartMinutes?: number; // Durée de gratuité au début de la session (ex: 60 min offertes)
  isSubscription: boolean; // Si true, indique que ce tarif est lié à un abonnement payant
  elements: PricingElement[];
}

export interface DbPricingRule {
  id: string;
  time_range?: TimeRange;
  days?: number[];
  payment_methods?: string[];
  free_start_minutes?: number;
  is_subscription: boolean;
  elements: DbPricingElement[] | unknown;
}

/**
 * Point de mesure issu d'un export Home Assistant (capteurs _power et _soc).
 * Le timestamp est arrondi à 30 secondes ; la puissance est en valeur absolue (kW).
 */
export interface ChargingPoint {
  time: string; // ISO string arrondi à 30 s
  soc: number | null; // % batterie
  powerKw: number | null; // puissance en kW (valeur absolue)
}

export interface ChargingSession {
  id: string;
  createdAt?: string;
  chargingNetworkId?: string; // Foreign Key vers ChargingNetwork
  startTime: string;
  location: string;
  paymentCard: string;
  chargerType: "AC" | "DC";
  chargerPowerKw: number;
  startBatteryPercent: number;
  endBatteryPercent: number;
  kwhRecharged: number;
  sessionCostEur: number;
  vehicleTotalKm: number;
  sessionDurationMin: number;
  remarks: string;
  /** Consumption measured or estimated at time of save (kWh per 100km) */
  consumptionKwh100km?: number | null;
  // Calculated fields
  batteryPercentAdded?: number;
  // Historical data
  historicalFuelPrice?: number; // Prix du carburant à la date de la session
  /** Courbe de recharge importée depuis Home Assistant */
  chargingPoints?: ChargingPoint[];
  /** Identifiant de l'abonnement couvrant cette session (UUID, calculé par subscriptionService) */
  subscriptionId?: string | null;
  /** Part du coût mensuel d'abonnement allouée à cette session (calculée par subscriptionService) */
  subscriptionCostShare?: number | null;
  userId?: string;
}

export interface ComputedSessionStats extends ChargingSession {
  distanceSinceLast: number;
  /** Stored or computed consumption (kWh per 100km). Can be null if unknown */
  consumptionKwh100km?: number | null;
  /** Économie par rapport au thermique : `thermalCostEur` − (coût de la borne + part d'abonnement) */
  savingsEuro: number;
  /** Coût thermique équivalent à l'énergie rechargée */
  thermalCostEur: number;
  costPerKwh: number;
  thermalPriceSnapshot?: number;
}

export interface GlobalStats {
  totalKwh: number;
  /** Coût des recharges, hors abonnements */
  totalCost: number;
  /** Parts d'abonnement allouées aux sessions */
  totalSubscriptionCost: number;
  /** Coût thermique équivalent */
  totalThermalCost: number;
  avgConso100km: number;
  totalSavings: number;
  totalSessions: number;
  totalDistance: number;
  /** % global : totalSavings / totalThermalCost — pondéré par les montants */
  globalSavingsPct: number;
  /** % moyen par session — moyenne simple des savingsPct individuels */
  avgSavingsPct: number;
}

/** Valeur du filtre « carte de paiement » pour les sessions sans carte. */
export const NO_PAYMENT_CARD = "Non précisé";

export interface SessionFilters {
  networkName?: string;
  chargerType?: "AC" | "DC";
  chargerPowerKw?: number;
  paymentCard?: string;
}

/**
 * Point du profil puissance/SOC consolidé sur un réseau de recharge.
 * Agrège les mesures de toutes les sessions avec courbe HA sur ce réseau.
 */
export interface NetworkChargingProfile {
  soc: number; // SOC % arrondi à l'entier (bucket)
  powerKw: number; // Puissance moyenne observée à ce SOC (kW)
  count: number; // Nombre de mesures agrégées (pour la pondération)
}

/**
 * Point d'une courbe de charge véhicule maximale stockée dans user_settings.
 * Pour chaque SOC entier, on conserve la puissance maximale observée.
 */
export interface VehicleChargingCurvePoint {
  soc: number;
  powerKw: number;
}

export interface ChargingNetwork {
  id: string;
  createdAt?: string;
  userId?: string;

  // Identification Logic
  name: string;
  chargerType: "AC" | "DC";
  powerKw: number;

  // Metadata
  color: string;
  notes: string;
  sampleCount: number;

  // --- CORE PRICING ENGINE ---
  pricingRules: PricingRule[];

  // Normalized Physics (Auto-Calibrated)
  fixedOverheadMin: number;
  lossFactor: number;

  // Calibration Segments
  rampDownThresholdPct: number;
  efficiencyPreRamp: number;
  efficiencyPostRamp: number;

  // Source de calibration
  /** true si les paramètres physiques ont été calibrés depuis une courbe Home Assistant */
  haCalibrated?: boolean;
  /** Profil puissance/SOC consolidé depuis toutes les sessions avec courbe HA */
  chargingProfile?: NetworkChargingProfile[];

  // Analytics
  averageCostPerKwh?: number;
}

export type NetworkForm = Omit<ChargingNetwork, "id" | "createdAt">;

/**
 * Abonnement à un réseau de recharge (IONITY Motion, IONITY Power, etc.).
 * Persiste en base dans la table `subscriptions` pour conserver l'historique
 * des changements de tarif ou de date de souscription.
 */
export interface Subscription {
  id: string;
  createdAt?: string;
  userId?: string;
  /** Nom du réseau de recharge (pas l'ID) — un abonnement couvre toutes les variantes de puissance du même réseau */
  networkName: string;
  /** Carte de paiement liée à l'abonnement (doit correspondre à un payment_method d'une PricingRule is_subscription) */
  paymentCard: string;
  /** Coût mensuel en € */
  monthlyCost: number;
  /** Date de début de la souscription "YYYY-MM-DD" */
  startDate: string;
  /** Date de fin "YYYY-MM-DD", null = abonnement actif */
  endDate?: string | null;
  notes?: string | null;
}

export type SubscriptionForm = Omit<Subscription, "id" | "createdAt">;

export interface Estimation {
  id: string;
  createdAt?: string;
  userId?: string;
  networkId: string;
  networkNameSnapshot?: string;
  kwhRequested: number;
  startPercent: number;
  endPercent: number;
  startTimeSnapshot?: string; // "HH:MM"
  paymentCard?: string; // Carte utilisée pour l'estimation
  durationMinutes: number;
  costTotal: number;
  costKwh: number;
}

export interface EstimationResult {
  durationMinutes: number;
  durationMin: number;
  durationMax: number;

  costTotal: number;
  costMin: number;
  costMax: number;
  costKwh: number;

  grossKwh: number;
  grossKwhMin: number;
  grossKwhMax: number;

  appliedRuleName: string;
  isSubscription: boolean;

  calibratedFromHa: boolean;

  haFullCoverage: boolean;
  haPartialCoverage: boolean;
  haCoveragePct: number | null;
  haProfileStartSoc: number | null;
  haProfileEndSoc: number | null;

  usedGlobalCurve: boolean;
  globalCurveFullCoverage: boolean;
  globalCurvePartialCoverage: boolean;
  globalCurveCoveragePct: number | null;
  globalCurveStartSoc: number | null;
  globalCurveEndSoc: number | null;
}

export interface UserSettings {
  id: string;
  createdAt?: string;
  userId?: string;

  // Battery & Reference
  batteryCapacityKwh: number;

  // New Thermal Reference Logic
  refConsumptionL100km: number; // e.g., 6.5 L/100km
  fuelTypeId: number; // 1=Gazole, 2=SP95, etc.
  refFuelPrice: number; // Prix fixe de référence en €/L

  // New EV Reference Logic for Savings Calculation
  refEvConsumptionKwh100km: number; // e.g., 18 kWh/100km (pour estimer l'équivalence énergie)

  // Vehicle Hardware Limits
  vehicleMaxAcPowerKw: number;
  vehicleMaxDcPowerKw: number;
  chargingCurveAc: VehicleChargingCurvePoint[];
  chargingCurveDc: VehicleChargingCurvePoint[];

  // Global Defaults
  rampDownThresholdPct: number;
  sessionFixedOverheadMin: number;
  acLossFactor: number;
  dcLossFactor: number;
}

// ─── Lignes Supabase (snake_case), converties par services/mappers.ts ───

export interface DbSessionRecord {
  id: string;
  created_at?: string;
  network_id: string;
  start_time: string;
  location: string;
  payment_card: string | null;
  charger_type: "AC" | "DC";
  power_kw: number;
  percent_start: number;
  percent_end: number;
  kwh_recharged: number;
  cost_euro: number;
  mileage_km: number | null;
  duration_minutes: number;
  remarks: string | null;
  historical_fuel_price?: number;
  consumption_kwh_100km?: number;
  charging_points?: ChargingPoint[] | string | null;
  subscription_id?: string | null;
  subscription_cost_share?: number | null;
  user_id?: string;
}

export interface DbNetworkRecord {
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

export interface DbSubscriptionRecord {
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

export interface DbEstimationRecord {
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

export interface DbSettingsRecord {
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
