/** Brouillon de la session en cours de saisie, conservé dans le navigateur (localStorage). */
import { logger } from "./logger";

const DRAFT_KEY = "ev_tracker_draft_session";

/** Champs saisis par l'utilisateur : les autres ont une valeur par défaut ou sont remplis par N8N à l'ouverture du formulaire. */
const USER_INPUT_FIELDS = ["location", "chargingNetworkId", "paymentCard", "kwhRecharged", "sessionCostEur", "remarks"];

/** Contenu du brouillon, ou null s'il est absent ou illisible. */
export const loadSessionDraft = (): Record<string, unknown> | null => {
  const raw = localStorage.getItem(DRAFT_KEY);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch (error) {
    logger.warn("Brouillon de session illisible", error);
    return null;
  }
};

export const saveSessionDraft = (draft: object): void => localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));

export const clearSessionDraft = (): void => localStorage.removeItem(DRAFT_KEY);

/** Vrai si le brouillon contient une vraie saisie, et pas seulement les valeurs d'un formulaire ouvert puis fermé. */
export const hasMeaningfulSessionDraft = (): boolean => {
  const draft = loadSessionDraft();
  if (!draft) return false;
  return USER_INPUT_FIELDS.some((field) => String(draft[field] ?? "").trim() !== "");
};
