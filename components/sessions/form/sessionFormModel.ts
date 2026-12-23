import type React from "react";
import type { N8nFeedbackKind } from "../../N8nFeedbackMessage";

/** État du formulaire d'ajout / édition de session (les champs numériques saisis restent des chaînes jusqu'à l'envoi). */
export type SessionFormState = {
  startTime: string;
  location: string;
  paymentCard: string;
  chargingNetworkId?: string;
  chargerType: "AC" | "DC";
  chargerPowerKw: number;
  startBatteryPercent: number;
  endBatteryPercent: number;
  kwhRecharged: number | string;
  sessionCostEur: number | string;
  vehicleTotalKm: number | string;
  sessionDurationMin: number | string;
  remarks: string;
};

export type SessionFormStep = "start" | "end";

export interface N8nFeedback {
  kind: N8nFeedbackKind;
  message: string;
}

/** Statut affiché par `N8nBadge` à côté d'un champ auto-rempli, ou null pour ne rien afficher. */
export type N8nBadgeStatus = "loading" | "success" | "missing" | null;

export const DEFAULT_START_BATTERY_PERCENT = 20;
export const DEFAULT_END_BATTERY_PERCENT = 80;

// Helper: Convert Date (or UTC string) to Local ISO String (YYYY-MM-DDThh:mm)
export const toLocalISOString = (dateStr?: string) => {
  const date = dateStr ? new Date(dateStr) : new Date();
  const offset = date.getTimezoneOffset() * 60000;
  const localDate = new Date(date.getTime() - offset);
  return localDate.toISOString().slice(0, 16);
};

export const normalizeBatteryPercent = (value: number | null): number | null => {
  if (value === null) return null;
  const rounded = Math.round(value);
  return Math.max(0, Math.min(100, rounded));
};

/** Valeurs par défaut : tous les champs sont pré-remplis pour éviter les inputs controlled/uncontrolled. */
export const createDefaultSessionForm = (): SessionFormState => ({
  startTime: toLocalISOString(),
  location: "",
  paymentCard: "",
  chargingNetworkId: undefined,
  chargerType: "DC",
  chargerPowerKw: 0,
  startBatteryPercent: DEFAULT_START_BATTERY_PERCENT,
  endBatteryPercent: DEFAULT_END_BATTERY_PERCENT,
  kwhRecharged: "",
  sessionCostEur: "",
  vehicleTotalKm: "",
  sessionDurationMin: "",
  remarks: "",
});

/** Erreurs qui empêchent l'enregistrement (un message par champ), liste vide si la saisie est valide. */
export const validateSessionForm = (form: SessionFormState): string[] => {
  const errors: string[] = [];
  const isBlank = (value: number | string) => String(value).trim() === "";

  if (Number.isNaN(Date.parse(form.startTime))) errors.push("Indiquez la date et l'heure de début.");
  if (!form.location.trim()) errors.push("Indiquez le lieu de la recharge.");
  if (!(Number(form.endBatteryPercent) > Number(form.startBatteryPercent))) errors.push("La batterie de fin doit être supérieure à la batterie de départ.");
  if (!(Number(form.kwhRecharged) > 0)) errors.push("L'énergie rechargée doit être supérieure à 0 kWh.");
  if (isBlank(form.sessionCostEur) || !(Number(form.sessionCostEur) >= 0)) errors.push("Indiquez le coût (0 si la recharge est gratuite).");
  if (!(Math.round(Number(form.sessionDurationMin)) > 0)) errors.push("La durée doit être d'au moins 1 minute.");
  if (!(Math.round(Number(form.vehicleTotalKm)) > 0)) errors.push("Indiquez le kilométrage total du véhicule.");

  return errors;
};

// Added scroll-mt-24 for better visibility when scrolled to top
export const sessionInputClass =
  "w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none text-slate-800 text-base font-medium transition-all shadow-sm scroll-mt-24";
export const sessionLabelClass = "block text-xs font-bold text-slate-500 mb-1.5 ml-1 uppercase tracking-wide";

/** FOCUS INPUT : fait défiler le champ en haut de la vue pour éviter le clavier sur mobile (marge via scroll-mt-24). */
export const scrollFieldIntoView = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
  const target = e.target;
  setTimeout(() => {
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  }, 400);
};
