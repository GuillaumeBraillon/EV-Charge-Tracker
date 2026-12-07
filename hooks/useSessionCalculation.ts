/**
 * useSessionCalculation.ts
 * ────────────────────────
 * Hook de calcul du prix réseau simulé pour une session.
 *
 * Expose :
 *  - `networkPriceResult` : résultat complet de la simulation (prix/kWh, règle, réseau)
 *  - `priceDiff` : écart entre prix payé et prix simulé (positif = surpayé)
 *  - `hasDrift` : vrai si l'écart dépasse un seuil (utile pour alerter dans l'UI)
 *
 * Utilise `chargingNetworkId` stocké sur la session — pas de matching par nom.
 *
 */

import { useMemo } from "react";
import { ChargingSession, ChargingNetwork } from "../types";
import { computeNetworkPrice, NetworkPriceResult } from "../services/sessionCalculations";

/** Seuil en €/kWh au-delà duquel on considère qu'il y a une dérive tarifaire */
const DRIFT_THRESHOLD_EUR_KWH = 0.02;

export interface UseSessionCalculationResult {
  /** Résultat de simulation (prix réseau), ou null si réseau introuvable */
  networkPriceResult: NetworkPriceResult | null;
  /** Différence prixPayé - prixRéseau (positif = surpayé, négatif = sous-payé) */
  priceDiff: number | null;
  /** Vrai si l'écart dépasse DRIFT_THRESHOLD_EUR_KWH */
  hasDrift: boolean;
}

/**
 * Calcule le prix réseau simulé pour une session et détecte les dérives tarifaires.
 * Mémoïsé selon `session.chargingNetworkId`, `session.kwhRecharged`, `session.sessionDurationMin`,
 * `session.costPerKwh`, et la liste de réseaux.
 */
export const useSessionCalculation = (
  session: Pick<ChargingSession, "chargingNetworkId" | "kwhRecharged" | "sessionDurationMin" | "startTime" | "paymentCard"> & { costPerKwh?: number },
  networks: ChargingNetwork[]
): UseSessionCalculationResult => {
  // On ne dépend que des champs utilisés (pas de l'identité de l'objet session) :
  // l'objet transmis au calcul est reconstruit à partir de ces seuls champs.
  const { chargingNetworkId, kwhRecharged, sessionDurationMin, startTime, paymentCard, costPerKwh } = session;

  return useMemo(() => {
    const networkPriceResult = computeNetworkPrice({ chargingNetworkId, kwhRecharged, sessionDurationMin, startTime, paymentCard }, networks);

    if (!networkPriceResult || networkPriceResult.pricePerKwh === null) {
      return { networkPriceResult, priceDiff: null, hasDrift: false };
    }

    const priceDiff = costPerKwh !== undefined ? costPerKwh - networkPriceResult.pricePerKwh : null;

    const hasDrift = priceDiff !== null && Math.abs(priceDiff) > DRIFT_THRESHOLD_EUR_KWH;

    return { networkPriceResult, priceDiff, hasDrift };
  }, [chargingNetworkId, kwhRecharged, sessionDurationMin, startTime, paymentCard, costPerKwh, networks]);
};
