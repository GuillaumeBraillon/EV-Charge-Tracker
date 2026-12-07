/** Utilitaires d'heures et de jours (purs). */

/** Minutes depuis minuit pour une heure "HH:MM" (ou "H:MM"), null si invalide. */
export const parseTimeToMinutes = (value: string | null | undefined): number | null => {
  const match = /^(\d{1,2}):(\d{2})/.exec(value?.trim() ?? "");
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
};

/** Heure locale "HH:MM" d'une date. */
export const toLocalTime = (date: Date): string => `${date.getHours().toString().padStart(2, "0")}:${date.getMinutes().toString().padStart(2, "0")}`;

/** Heure "HH:MM" d'une heure déjà au format "H:MM" ou d'une date ISO ; undefined si illisible. */
export const toTimeOfDay = (value: string | null | undefined): string | undefined => {
  if (!value) return undefined;
  if (parseTimeToMinutes(value) !== null && !value.includes("T")) return value.trim();
  const date = new Date(value);
  return isNaN(date.getTime()) ? undefined : toLocalTime(date);
};

/** Jour local "YYYY-MM-DD" (et non UTC, contrairement à toISOString). */
export const toLocalDay = (date: Date): string => {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
};
