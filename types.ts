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

export interface ChargingSession {
  id: string;
  createdAt?: string;
  networkId?: string; // Foreign Key vers ChargingNetwork
  startTime: string;
  location: string;
  paymentCard: string;
  network: string;
  chargerType: "AC" | "DC";
  powerKw: number;
  percentStart: number;
  percentEnd: number;
  kwhRecharged: number;
  costEuro: number;
  mileageKm: number;
  durationMinutes: number;
  remarks: string;
  /** Consumption measured or estimated at time of save (kWh per 100km) */
  consumptionKwh100km?: number;
  // Calculated fields
  percentDiff?: number;
  // Historical data
  historicalFuelPrice?: number; // Prix du carburant à la date de la session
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
  network?: string;
  chargerType?: "AC" | "DC";
  powerKw?: number;
  paymentCard?: string;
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
  fast_dc_threshold_kw?: number;

  // Analytics
  average_cost_per_kwh?: number;
}

export interface Estimation {
  id: string;
  created_at?: string;
  network_id: string;
  network_name_snapshot?: string;
  kwh_requested: number;
  start_percent: number;
  end_percent: number;
  period: "DAY" | "NIGHT";
  start_time_snapshot?: string; // "HH:MM"
  payment_card?: string; // Carte utilisée pour l'estimation
  duration_minutes: number;
  cost_total: number;
  cost_kwh: number;
}

/** Filtres applicables à la liste des sessions */
export interface SessionFilters {
  network?: string;
  chargerType?: "AC" | "DC";
  powerKw?: number;
  paymentCard?: string;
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

  // Global Defaults
  ramp_down_threshold_pct: number;
  session_fixed_overhead_min: number;
  ac_loss_factor: number;
  dc_loss_factor: number;
}
