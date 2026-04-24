/**
 * sessionCalculations.ts
 * ──────────────────────
 * SEULE SOURCE DE VÉRITÉ pour tous les calculs dérivés d'une session de recharge.
 *
 * Règles :
 *  - Fonctions pures uniquement (pas d'effets de bord, pas d'import Supabase).
 *  - Chaque calcul prend ses dépendances en paramètre (pas d'accès au state global).
 *  - Importé par les services, hooks et composants — jamais l'inverse.
 */

import { ChargingSession, ChargingNetwork, ComputedSessionStats, UserSettings, GlobalStats } from "../types";
import { calculatePriceForScenario } from "./pricingEngine";
import { logger } from "./logger";

// ─────────────────────────────────────────────────────────────────────────────
// 1. ENRICHISSEMENT D'UNE SESSION (statistiques dérivées)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calcule les statistiques dérivées d'une session à partir de la session
 * précédente (pour le kilométrage) et des paramètres utilisateur.
 *
 * @pure — ne modifie pas les paramètres, retourne un nouvel objet.
 */
export const enrichSession = (session: ChargingSession, prevSession: ChargingSession | null, settings: UserSettings): ComputedSessionStats => {
  // Distance depuis la dernière recharge
  const hasOdometerRegression = prevSession ? session.vehicleTotalKm < prevSession.vehicleTotalKm : false;
  if (hasOdometerRegression) {
    logger.warn("[enrichSession] Kilometrage decroissant detecte, consommation ignoree pour cette session", {
      sessionId: session.id,
      previousSessionId: prevSession?.id,
      currentKm: session.vehicleTotalKm,
      previousKm: prevSession?.vehicleTotalKm,
    });
  }
  const distance = hasOdometerRegression ? 0 : prevSession ? session.vehicleTotalKm - prevSession.vehicleTotalKm : 0;

  // Consommation : delta SOC entre fin de session précédente et début de session courante.
  // Plus juste que kwhRecharged / distance car mesure l'énergie réellement consommée
  // sur le trajet, indépendamment de la quantité rechargée (top-up, recharge préventive…).
  // Ex : si batterie à 80% en partant et 30% à l'arrivée → 50% × capacité = énergie consommée.
  // Seuil MIN_SOC_DELTA : évite le bruit des SOC entiers sur de courts trajets
  // (1% sur 77 kWh = ±0.77 kWh d'imprécision → non fiable en dessous de 3%).
  const MIN_SOC_DELTA_PCT = 3;
  let socConsumedDriving = 0;
  if (prevSession) {
    socConsumedDriving = prevSession.endBatteryPercent - session.startBatteryPercent;
    if (socConsumedDriving < 0) socConsumedDriving = 0;
  }
  const kwhConsumedDriving = (socConsumedDriving / 100) * settings.battery_capacity_kwh;
  const conso100 = distance > 0 && socConsumedDriving >= MIN_SOC_DELTA_PCT ? (kwhConsumedDriving / distance) * 100 : null;

  // Prix carburant : historique si disponible, sinon référence utilisateur
  const fuelPricePerLiter = session.historicalFuelPrice ?? settings.ref_fuel_price;

  // Coût total réel = coût terminal + part d'abonnement mensuel allouée à cette session
  const totalSessionCost = session.sessionCostEur + (session.subscriptionCostShare ?? 0);

  // Calcul d'économie basé sur l'énergie rechargée (plus stable que la distance)
  const evRefConso = settings.ref_ev_consumption_kwh_100km || 18;
  const theoreticalRangeGainedKm = (session.kwhRecharged / evRefConso) * 100;
  const thermalCost = (theoreticalRangeGainedKm / 100) * settings.ref_consumption_l_100km * fuelPricePerLiter;
  const savings = thermalCost - totalSessionCost;

  return {
    ...session,
    batteryPercentAdded: session.endBatteryPercent - session.startBatteryPercent,
    distanceSinceLast: distance,
    consumptionKwh100km: conso100 !== null ? parseFloat(conso100.toFixed(1)) : null,
    savingsEuro: parseFloat(savings.toFixed(2)),
    costPerKwh: session.kwhRecharged > 0 ? parseFloat((totalSessionCost / session.kwhRecharged).toFixed(2)) : 0,
    thermalPriceSnapshot: fuelPricePerLiter,
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// 2. LOOKUP RÉSEAU PAR ID (source de vérité — pas de matching par nom)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Retrouve un réseau par son identifiant unique.
 * C'est la méthode canonique : on ne doit JAMAIS matcher par nom dans les calculs.
 *
 * @returns Le réseau ou `null` si introuvable.
 */
export const findNetworkById = (networks: ChargingNetwork[], chargingNetworkId: string | undefined | null): ChargingNetwork | null => {
  if (!chargingNetworkId) return null;
  const found = networks.find((n) => n.id === chargingNetworkId);
  if (!found) logger.warn(`[sessionCalculations] Réseau introuvable pour chargingNetworkId="${chargingNetworkId}"`);

  return found ?? null;
};

export const getSessionNetworkName = (
  session: Pick<ChargingSession, "chargingNetworkId" | "chargerType" | "chargerPowerKw">,
  networks: ChargingNetwork[],
  fallback: string = "Autre"
): string => {
  const network = findNetworkById(networks, session.chargingNetworkId);
  if (network) return network.name;

  if (session.chargerType && session.chargerPowerKw) {
    return `${fallback} ${session.chargerType} ${session.chargerPowerKw}kW`;
  }

  return fallback;
};

// ─────────────────────────────────────────────────────────────────────────────
// 3. SIMULATION DU PRIX RÉSEAU (pour comparaison avec le prix payé)
// ─────────────────────────────────────────────────────────────────────────────

export interface NetworkPriceResult {
  /** Prix unitaire simulé en €/kWh, ou null si non calculable */
  pricePerKwh: number | null;
  /** Coût total estimé en € par le moteur de tarification */
  estimatedCost: number;
  /** Nom de la règle tarifaire appliquée */
  ruleName: string;
  /** Vrai si le tarif est lié à un abonnement */
  isSubscription: boolean;
  /** Réseau utilisé pour le calcul */
  network: ChargingNetwork;
}

/**
 * Simule le coût réseau d'une session à partir du réseau identifié par `chargingNetworkId`.
 * Retourne `null` si le réseau est introuvable.
 *
 * Utilise `calculatePriceForScenario` du moteur de tarification.
 */
export const computeNetworkPrice = (
  session: Pick<ChargingSession, "chargingNetworkId" | "kwhRecharged" | "sessionDurationMin" | "startTime" | "paymentCard">,
  networks: ChargingNetwork[]
): NetworkPriceResult | null => {
  const network = findNetworkById(networks, session.chargingNetworkId);

  if (!network) {
    return null;
  }

  try {
    const kwh = Number(session.kwhRecharged) || 0;
    const minutes = Number(session.sessionDurationMin) || 0;

    // Extraire HH:MM depuis l'ISO string
    const date = new Date(session.startTime);
    const timeStr = `${date.getHours().toString().padStart(2, "0")}:${date.getMinutes().toString().padStart(2, "0")}`;

    const sim = calculatePriceForScenario(kwh, minutes, network.pricing_rules, timeStr, session.paymentCard);

    let pricePerKwh: number | null = null;
    if (kwh > 0) {
      pricePerKwh = sim.cost / kwh;
    } else if (sim.cost === 0) {
      pricePerKwh = 0;
    }

    return { pricePerKwh, estimatedCost: sim.cost, ruleName: sim.ruleName, isSubscription: sim.isSubscription, network };
  } catch (err) {
    logger.error(`[computeNetworkPrice] Erreur lors de la simulation pour chargingNetworkId="${session.chargingNetworkId}"`, err);
    return null;
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// 4. STATISTIQUES GLOBALES
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calcule les statistiques globales à partir de toutes les sessions enrichies.
 * @pure
 */
export const computeGlobalStats = (sessions: ComputedSessionStats[]): GlobalStats => {
  let totalKwh = 0;
  let totalCost = 0;
  let totalSavings = 0;
  let totalDistance = 0;
  let consoSum = 0;
  let validConsoCount = 0;
  let avgSavingsPctSum = 0;
  let sessionsWithThermalCount = 0;

  for (const session of sessions) {
    totalKwh += session.kwhRecharged || 0;
    totalCost += session.sessionCostEur || 0;
    totalSavings += session.savingsEuro || 0;
    totalDistance += session.distanceSinceLast || 0;

    if (session.consumptionKwh100km != null && session.consumptionKwh100km > 0) {
      consoSum += session.consumptionKwh100km;
      validConsoCount += 1;
    }

    const thermalCost = session.savingsEuro + session.sessionCostEur;
    if (thermalCost > 0) {
      avgSavingsPctSum += (session.savingsEuro / thermalCost) * 100;
      sessionsWithThermalCount += 1;
    }
  }

  const avgConso100km = validConsoCount > 0 ? consoSum / validConsoCount : 0;

  // % global pondéré par les montants
  const totalThermal = totalCost + totalSavings;
  const globalSavingsPct = totalThermal > 0 ? parseFloat(((totalSavings / totalThermal) * 100).toFixed(1)) : 0;

  // % moyen simple par session (chaque session pèse 1)
  const avgSavingsPct = sessionsWithThermalCount > 0 ? parseFloat((avgSavingsPctSum / sessionsWithThermalCount).toFixed(1)) : 0;

  return {
    totalKwh: parseFloat(totalKwh.toFixed(2)),
    totalCost: parseFloat(totalCost.toFixed(2)),
    avgConso100km: parseFloat(avgConso100km.toFixed(1)),
    totalSavings: parseFloat(totalSavings.toFixed(2)),
    totalSessions: sessions.length,
    totalDistance: parseFloat(totalDistance.toFixed(0)),
    globalSavingsPct,
    avgSavingsPct,
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// 5. FORMATAGE / HELPERS UI (pures, sans dépendance React)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Formate un montant en euros : entier si sans décimales, sinon 2 décimales.
 * Ex : 4 → "4", 4.5 → "4.50", -3.2 → "3.20" (valeur absolue)
 */
export const formatMoney = (val: number): string => {
  const absVal = Math.abs(val);
  return absVal % 1 === 0 ? absVal.toFixed(0) : absVal.toFixed(2);
};

/**
 * Génère le label affiché dans les sélecteurs de réseau.
 * Format : "Nom - TYPE PWkW" — ex: "Izivia - DC 50kW"
 * Ce label sert UNIQUEMENT à l'affichage ; c'est toujours `id` qui est stocké.
 */
export const networkDisplayLabel = (network: ChargingNetwork): string => {
  if (!network) return "";
  return `${network.name} - ${network.charger_type.toUpperCase()} ${network.power_kw}kW`;
};

/**
 * Estime le kilométrage après recharge à partir de l'énergie ajoutée.
 *
 * ⚠️ Ne dépend QUE de :
 * - kwh rechargés
 * - consommation moyenne
 * - dernier kilométrage
 *
 * Retourne `null` si kwh ou avgConso100km non valides
 *
 * @pure
 */
export const estimateMileage = (kwh: number, lastMileage: number, avgConso100km: number): number | null => {
  if (!kwh || kwh <= 0) return null;
  if (!avgConso100km || avgConso100km <= 0) return null;

  const estimatedDistance = (kwh / avgConso100km) * 100;
  return Math.round(lastMileage + estimatedDistance);
};
