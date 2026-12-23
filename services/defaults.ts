/** Valeurs par défaut quand une donnée manque (réglages absents, borne ou réseau incomplet). */

/** Capacité de batterie utilisée si les réglages n'en ont pas (kWh). Même valeur que le défaut SQL. */
export const DEFAULT_BATTERY_CAPACITY_KWH = 64;

/** Puissances maximales du véhicule si elles ne sont pas renseignées (kW). Mêmes valeurs que les défauts SQL. */
export const DEFAULT_VEHICLE_MAX_AC_POWER_KW = 11;
export const DEFAULT_VEHICLE_MAX_DC_POWER_KW = 150;

/** Pertes de charge par défaut (coefficient). Mêmes valeurs que les défauts SQL. */
export const DEFAULT_AC_LOSS_FACTOR = 0.1;
export const DEFAULT_DC_LOSS_FACTOR = 0.02;

/** Puissance de borne supposée si elle n'est pas renseignée (kW). */
export const DEFAULT_CHARGER_POWER_KW = 50;

/** SOC à partir duquel la puissance de charge commence à baisser (%). */
export const DEFAULT_RAMP_DOWN_THRESHOLD_PCT = 80;
