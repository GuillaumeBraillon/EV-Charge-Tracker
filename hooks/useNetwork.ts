/**
 * useNetwork.ts
 * ─────────────
 * Hook de lookup d'un réseau par son identifiant.
 *
 * Règle : on n'identifie JAMAIS un réseau par son nom dans les calculs.
 * `chargingNetworkId` est la clé étrangère canonique.
 *
 * @example
 * ```tsx
 * const { network, label } = useNetwork(session.chargingNetworkId, networks);
 * // label → "Izivia - DC 50kW"  (affichage seulement)
 * ```
 */

import { useMemo } from "react";
import { ChargingNetwork } from "../types";
import { findNetworkById, networkDisplayLabel } from "../services/sessionCalculations";

export interface UseNetworkResult {
  /** Réseau trouvé, ou null si non trouvé / networkId absent */
  network: ChargingNetwork | null;
  /** Label d'affichage "Nom - TYPE PWkW", ou null */
  label: string | null;
}

/**
 * Retrouve un réseau depuis sa liste par son `chargingNetworkId`.
 * Mémoïsé : ne recalcule que si `chargingNetworkId` ou `networks` changent.
 */
export const useNetwork = (chargingNetworkId: string | undefined | null, networks: ChargingNetwork[]): UseNetworkResult => {
  return useMemo(() => {
    const network = findNetworkById(networks, chargingNetworkId);
    return {
      network,
      label: network ? networkDisplayLabel(network) : null,
    };
  }, [chargingNetworkId, networks]);
};
