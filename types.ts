

export interface TimeSlot {
  start: string; // "HH:MM"
  end: string;   // "HH:MM"
}

export type PricingElementType = 'session_fee' | 'per_kwh' | 'per_minute' | 'per_hour';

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
  created_at?: string;
  network_id?: string; // Foreign Key vers ChargingNetwork
  start_time: string;
  location: string;
  payment_card: string;
  network: string;
  charger_type: 'AC' | 'DC';
  power_kw: number;
  percent_start: number;
  percent_end: number;
  kwh_recharged: number;
  cost_euro: number;
  mileage_km: number;
  duration_minutes: number;
  remarks: string;
  // Calculated fields
  percent_diff?: number; 
  // Historical data
  historical_fuel_price?: number; // Prix du carburant à la date de la session
}

export interface ComputedSessionStats extends ChargingSession {
  distance_since_last: number;
  consumption_kwh_100km: number;
  savings_euro: number;
  cost_per_kwh: number;
  // Debug info for UI hover if needed
  thermal_price_snapshot?: number;
}

export interface GlobalStats {
  total_kwh: number;
  total_cost: number;
  avg_conso_100km: number;
  total_savings: number;
  total_sessions: number;
  total_distance: number;
}

export interface ChargingNetwork {
  id: string;
  created_at?: string;
  
  // Identification Logic
  name: string;
  charger_type: 'AC' | 'DC';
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
  period: 'DAY' | 'NIGHT';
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

  // Global Defaults
  ramp_down_threshold_pct: number;
  session_fixed_overhead_min: number;
  ac_loss_factor: number;
  dc_loss_factor: number;
}
