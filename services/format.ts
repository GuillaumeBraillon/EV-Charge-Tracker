/**
 * Formats d'affichage partagés (montants, énergie, durées, dates).
 * L'interface est en français : les dates et heures sont formatées en fr-FR.
 */

/** Montant sans signe : sans décimales s'il est entier, sinon avec 2 décimales. */
export const formatMoney = (value: number): string => {
  const absValue = Math.abs(value);
  return absValue % 1 === 0 ? absValue.toFixed(0) : absValue.toFixed(2);
};

/** Montant avec son signe (+ / −), au format de `formatMoney`. */
export const formatSignedMoney = (value: number): string => `${value < 0 ? "−" : "+"}${formatMoney(value)}`;

/** Valeur d'un champ numérique contrôlé : vide si le nombre est absent ou invalide (champ effacé). */
export const numberInputValue = (value: number | null | undefined): number | "" => (typeof value === "number" && Number.isFinite(value) ? value : "");

/** Énergie : sans décimales si elle est entière, sinon avec 1 décimale. */
export const formatKwh = (value: number): string => (value % 1 === 0 ? value.toFixed(0) : value.toFixed(1));

/** Durée : "1h05", "2h" ou "45 min". */
export const formatDuration = (minutes: number): string => {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest} min`;
  return rest > 0 ? `${hours}h${rest.toString().padStart(2, "0")}` : `${hours}h`;
};

/** "YYYY-MM-DD" est lu comme un jour local (et non minuit UTC) ; les autres chaînes comme des dates ISO. */
const toDate = (value: Date | string): Date => {
  if (value instanceof Date) return value;
  const dayOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return dayOnly ? new Date(Number(dayOnly[1]), Number(dayOnly[2]) - 1, Number(dayOnly[3])) : new Date(value);
};

/** Date courte : "07/12/2026". */
export const formatDate = (value: Date | string): string => toDate(value).toLocaleDateString("fr-FR");

/** Jour et mois : "07/12". */
export const formatDayMonth = (value: Date | string): string => toDate(value).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });

/** Heure : "18:05". */
export const formatTime = (value: Date | string): string => toDate(value).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
