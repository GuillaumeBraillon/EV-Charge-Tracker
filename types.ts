export interface TimeSlot {
  start: string; // "HH:MM"
  end: string; // "HH:MM"
}

export type PricingElementType = "session_fee" | "per_kwh" | "per_minute" | "per_hour";

export interface PricingElement {
  type: PricingElementType;
  price: number; // Montant en €
  step_size?: number; // Pas de facturation (ex: 60 pour une minute si on parle en secondes)
  threshold_start?: number; // Seuil de déclenchement (ex: gratuit avant 20kWh, ou surcoût après 60min)
}

export interface PricingRule {
  id: string; // Pour manipulation UI
  // Conditions
  time_range?: TimeSlot; // Si vide = tout le temps (Règle par défaut)
  days?: number[]; // 0-6 (Dimanche-Samedi), optionnel (Préparation futur)
  payment_methods?: string[]; // Ex: ["CB", "Fulli"] - Si vide = s'applique à tout le monde

  // Modifiers
  free_start_minutes?: number; // Durée de gratuité au début de la session (ex: 60 min offertes)
  is_subscription?: boolean; // Si true, indique que ce tarif est lié à un abonnement payant

  // Actions
  elements: PricingElement[];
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
  consumptionKwh100km?: number;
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
}

export interface ComputedSessionStats extends ChargingSession {
  distanceSinceLast: number;
  /** Stored or computed consumption (kWh per 100km). Can be null if unknown */
  consumptionKwh100km?: number | null;
  savingsEuro: number;
  costPerKwh: number;
  thermalPriceSnapshot?: number;
}

export interface GlobalStats {
  totalKwh: number;
  totalCost: number;
  avgConso100km: number;
  totalSavings: number;
  totalSessions: number;
  totalDistance: number;
  /** % global : totalSavings / (totalSavings + totalCost) — pondéré par les montants */
  globalSavingsPct: number;
  /** % moyen par session — moyenne simple des savingsPct individuels */
  avgSavingsPct: number;
}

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
  created_at?: string;

  // Identification Logic
  name: string;
  charger_type: "AC" | "DC";
  power_kw: number;

  // Metadata
  color: string;
  notes: string;
  sample_count: number;

  // --- CORE PRICING ENGINE ---
  pricing_rules: PricingRule[];

  // Normalized Physics (Auto-Calibrated)
  fixed_overhead_min: number;
  loss_factor: number;

  // Calibration Segments
  ramp_down_threshold_pct: number;
  efficiency_pre_ramp: number;
  efficiency_post_ramp: number;

  // Source de calibration
  /** true si les paramètres physiques ont été calibrés depuis une courbe Home Assistant */
  ha_calibrated?: boolean;
  /** Profil puissance/SOC consolidé depuis toutes les sessions avec courbe HA */
  charging_profile?: NetworkChargingProfile[];

  // Analytics
  average_cost_per_kwh?: number;
}

/**
 * Abonnement à un réseau de recharge (IONITY Motion, IONITY Power, etc.).
 * Persiste en base dans la table `subscriptions` pour conserver l'historique
 * des changements de tarif ou de date de souscription.
 */
export interface Subscription {
  id: string;
  created_at?: string;
  /** Nom du réseau de recharge (pas l'ID) — un abonnement couvre toutes les variantes de puissance du même réseau */
  network_name: string;
  /** Carte de paiement liée à l'abonnement (doit correspondre à un payment_method d'une PricingRule is_subscription) */
  payment_card: string;
  /** Coût mensuel en € */
  monthly_cost: number;
  /** Date de début de la souscription "YYYY-MM-DD" */
  start_date: string;
  /** Date de fin "YYYY-MM-DD", null = abonnement actif */
  end_date?: string | null;
  notes?: string | null;
}

export interface Estimation {
  id: string;
  created_at?: string;
  network_id: string;
  network_name_snapshot?: string;
  kwh_requested: number;
  start_percent: number;
  end_percent: number;
  start_time_snapshot?: string; // "HH:MM"
  payment_card?: string; // Carte utilisée pour l'estimation
  duration_minutes: number;
  cost_total: number;
  cost_kwh: number;
}

export interface UserSettings {
  id: string;
  created_at?: string;

  // Battery & Reference
  battery_capacity_kwh: number;

  // New Thermal Reference Logic
  ref_consumption_l_100km: number; // e.g., 6.5 L/100km
  fuel_type_id: number; // 1=Gazole, 2=SP95, etc.
  ref_fuel_price: number; // Prix fixe de référence en €/L

  // New EV Reference Logic for Savings Calculation
  ref_ev_consumption_kwh_100km: number; // e.g., 18 kWh/100km (pour estimer l'équivalence énergie)

  // Vehicle Hardware Limits
  vehicle_max_ac_power_kw: number;
  vehicle_max_dc_power_kw: number;
  charging_curve_ac: VehicleChargingCurvePoint[];
  charging_curve_dc: VehicleChargingCurvePoint[];

  // Global Defaults
  ramp_down_threshold_pct: number;
  session_fixed_overhead_min: number;
  ac_loss_factor: number;
  dc_loss_factor: number;
}
