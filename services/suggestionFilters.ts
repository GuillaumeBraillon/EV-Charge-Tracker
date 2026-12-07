/**
 * Filtres des suggestions (cartes de paiement, réseaux) proposées dans les formulaires et filtres.
 *
 * SoWatt n'est plus utilisé : ses cartes et réseaux restent dans l'historique,
 * mais ne doivent plus apparaître dans les suggestions.
 */
import { normalizeText } from "./normalize";

/** Cartes de paiement obsolètes (comparaison exacte, insensible à la casse et aux espaces). */
const EXCLUDED_PAYMENT_METHODS = new Set(["sowatt", "sowatt (cadeau)", "sowatt (commercial)"]);

/** Mot-clé des réseaux obsolètes (recherché dans le nom du réseau, insensible à la casse). */
const EXCLUDED_NETWORK_KEYWORD = "sowatt";

/** true si la carte peut être proposée en suggestion (non vide et non obsolète). */
export const isSuggestedPaymentMethod = (method: string | null | undefined): method is string => {
  const normalized = normalizeText(method);
  return normalized !== "" && !EXCLUDED_PAYMENT_METHODS.has(normalized);
};

/** true si le réseau peut être proposé en suggestion rapide. */
export const isSuggestedNetwork = (network: { name: string }): boolean => !normalizeText(network.name).includes(EXCLUDED_NETWORK_KEYWORD);
