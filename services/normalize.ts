/**
 * Normalisation pour comparer des libellés saisis à la main (cartes de paiement, noms) :
 * sans espaces autour, sans distinction de casse.
 */
export const normalizeText = (value: string | null | undefined): string => (value ?? "").trim().toLowerCase();
