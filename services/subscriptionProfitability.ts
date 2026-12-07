/**
 * Rentabilité des abonnements : source unique pour le dashboard, l'onglet Abonnements
 * d'un réseau et le détail d'une session.
 *
 * - Seuil (kWh/mois) : comparaison plage par plage des tarifs abonné / non abonné du
 *   réseau de référence, frais au temps convertis en €/kWh (`buildSlotComparisons`).
 * - Réseau de référence : celui où l'abonnement a été le plus utilisé (UUID).
 * - kWh d'une période : sessions liées à l'abonnement, découpées par jour comme
 *   `syncSubscriptionCosts` (le dernier jour de la période est inclus).
 * - Économie réelle : pour chaque session, prix sans abonnement (moteur de tarification,
 *   règles abonnement exclues) − prix payé, comparée au coût mensuel.
 *
 * @pure — aucun accès Supabase.
 */
import { ChargingNetwork, ChargingSession, Subscription } from "../types";
import { computeNetworkPriceUnified } from "./pricingEngine";
import { findNetworkById } from "./sessionCalculations";
import { avgPowerFromProfile, buildSlotComparisons, getSubscriptionPeriod, normalizePaymentCard, SlotComparison } from "./subscriptionService";

/** Nombre maximal de périodes passées calculées (10 ans). */
const MAX_HISTORY_PERIODS = 120;

/** Plage de SOC utilisée pour estimer une session type (frais au temps → €/kWh). */
const REFERENCE_SOC_FROM = 20;
const REFERENCE_SOC_TO = 80;

export interface SubscriptionPeriod {
  from: Date;
  to: Date;
}

export interface SubscriptionSavings {
  /** Somme de (prix sans abonnement − prix payé) sur les sessions chiffrables */
  grossSavingsEur: number;
  /** Économie brute − coût mensuel */
  netSavingsEur: number;
  /** Sessions dont le prix sans abonnement a pu être calculé */
  pricedSessions: number;
  /** Sessions sans réseau connu ou sans tarif non abonné applicable */
  unpricedSessions: number;
  /** Économie brute ≥ coût mensuel ; null si des sessions existent mais qu'aucune n'est chiffrable */
  isRentable: boolean | null;
}

export interface SubscriptionPeriodStats {
  period: SubscriptionPeriod;
  sessionCount: number;
  periodKwh: number;
  /** kWh restants avant le seuil (0 si atteint) ; null si seuil inconnu */
  remainingKwh: number | null;
  /** Progression vers le seuil, plafonnée à 100 ; null si seuil inconnu */
  progressPct: number | null;
  /** periodKwh ≥ seuil ; null si seuil inconnu */
  isRentable: boolean | null;
  savings: SubscriptionSavings;
}

export interface SubscriptionProfitability {
  subscription: Subscription;
  isActive: boolean;
  /** Réseau dont les tarifs servent au seuil ; null si aucun réseau ne propose de tarif abonné pour la carte */
  referenceNetwork: ChargingNetwork | null;
  /** Puissance moyenne utilisée pour convertir les frais au temps */
  referencePowerKw: number;
  /** Énergie d'une session type (20→80 %) utilisée pour les frais au temps ; null si batterie inconnue */
  referenceEnergyKwh: number | null;
  slots: SlotComparison[];
  /** Seuil le plus favorable parmi les plages horaires (kWh/mois) */
  breakEvenKwh: number | null;
  /** Période de la date de référence (aujourd'hui, ou date de fin si résilié) */
  current: SubscriptionPeriodStats | null;
  /** Périodes précédentes, de la plus récente à la plus ancienne */
  history: SubscriptionPeriodStats[];
}

export interface ComputeSubscriptionProfitabilityParams {
  subscription: Subscription;
  /** Toutes les sessions : seules celles liées à l'abonnement (`subscriptionId`) sont utilisées */
  sessions: ChargingSession[];
  networks: ChargingNetwork[];
  batteryCapacityKwh?: number | null;
  /** Jour "YYYY-MM-DD" dont on veut la période ; par défaut aujourd'hui (ou la date de fin si résilié) */
  referenceDay?: string;
}

/** Jour local "YYYY-MM-DD" (et non UTC, contrairement à toISOString). */
export const toLocalDay = (date: Date): string => {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
};

const samePeriod = (a: SubscriptionPeriod, b: SubscriptionPeriod): boolean => a.from.getTime() === b.from.getTime();

/** Le réseau le plus utilisé avec l'abonnement (à égalité : le plus récent) ; à défaut, un réseau qui propose un tarif abonné pour la carte. */
export const findReferenceNetwork = (subscription: Subscription, linkedSessions: ChargingSession[], networks: ChargingNetwork[]): ChargingNetwork | null => {
  const usage = new Map<string, { count: number; lastUsed: number }>();
  for (const session of linkedSessions) {
    if (!session.chargingNetworkId) continue;
    const entry = usage.get(session.chargingNetworkId) ?? { count: 0, lastUsed: 0 };
    entry.count += 1;
    entry.lastUsed = Math.max(entry.lastUsed, new Date(session.startTime).getTime() || 0);
    usage.set(session.chargingNetworkId, entry);
  }

  const ranked = [...usage.entries()].sort(([, a], [, b]) => b.count - a.count || b.lastUsed - a.lastUsed);
  for (const [networkId] of ranked) {
    const network = networks.find((candidate) => candidate.id === networkId);
    if (network) return network;
  }

  const card = normalizePaymentCard(subscription.paymentCard);
  return (
    networks.find((network) =>
      (network.pricingRules ?? []).some((rule) => rule.isSubscription && (rule.paymentMethods ?? []).some((method) => normalizePaymentCard(method) === card))
    ) ?? null
  );
};

/** Économie réelle d'un ensemble de sessions par rapport aux tarifs non abonnés de leur réseau. */
export const computeSubscriptionSavings = (sessions: ChargingSession[], networks: ChargingNetwork[], monthlyCost: number): SubscriptionSavings => {
  let grossSavingsEur = 0;
  let pricedSessions = 0;
  let unpricedSessions = 0;

  for (const session of sessions) {
    const network = findNetworkById(networks, session.chargingNetworkId);
    const rulesWithoutSubscription = (network?.pricingRules ?? []).filter((rule) => !rule.isSubscription);
    const withoutSubscription =
      rulesWithoutSubscription.length > 0
        ? computeNetworkPriceUnified({
            network: { pricingRules: rulesWithoutSubscription },
            kwh: Number(session.kwhRecharged) || 0,
            durationMinutes: Number(session.sessionDurationMin) || 0,
            startTime: session.startTime,
            paymentCard: session.paymentCard,
          })
        : null;

    if (!withoutSubscription?.ruleFound) {
      unpricedSessions += 1;
      continue;
    }

    grossSavingsEur += withoutSubscription.cost - (Number(session.sessionCostEur) || 0);
    pricedSessions += 1;
  }

  const roundedGross = Math.round(grossSavingsEur * 100) / 100;
  const hasSessions = sessions.length > 0;

  return {
    grossSavingsEur: roundedGross,
    netSavingsEur: Math.round((roundedGross - monthlyCost) * 100) / 100,
    pricedSessions,
    unpricedSessions,
    isRentable: hasSessions && pricedSessions === 0 ? null : roundedGross >= monthlyCost,
  };
};

export const computeSubscriptionProfitability = ({
  subscription,
  sessions,
  networks,
  batteryCapacityKwh,
  referenceDay,
}: ComputeSubscriptionProfitabilityParams): SubscriptionProfitability => {
  const today = toLocalDay(new Date());
  const isActive = !subscription.endDate || subscription.endDate >= today;
  const day = referenceDay ?? (isActive ? today : (subscription.endDate ?? today));

  const linkedSessions = sessions.filter((session) => session.subscriptionId === subscription.id);

  // Seuil : tarifs du réseau de référence
  const referenceNetwork = findReferenceNetwork(subscription, linkedSessions, networks);
  const nominalPowerKw = Number(referenceNetwork?.powerKw ?? 0);
  const referencePowerKw = referenceNetwork ? avgPowerFromProfile(referenceNetwork.chargingProfile, REFERENCE_SOC_FROM, REFERENCE_SOC_TO, nominalPowerKw) : 0;
  const referenceEnergyKwh =
    batteryCapacityKwh != null && batteryCapacityKwh > 0 ? Math.round(((REFERENCE_SOC_TO - REFERENCE_SOC_FROM) / 100) * batteryCapacityKwh) : null;
  const slots = referenceNetwork
    ? buildSlotComparisons(
        referenceNetwork.pricingRules ?? [],
        subscription.paymentCard,
        subscription.monthlyCost,
        referencePowerKw,
        referenceEnergyKwh ?? undefined
      )
    : [];
  const breakEvenCandidates = slots.map((slot) => slot.breakEvenKwh).filter((value): value is number => value != null && value > 0);
  const breakEvenKwh = breakEvenCandidates.length > 0 ? Math.min(...breakEvenCandidates) : null;

  // Sessions regroupées par période (même découpage que syncSubscriptionCosts)
  const sessionsByPeriod = new Map<number, ChargingSession[]>();
  for (const session of linkedSessions) {
    const period = getSubscriptionPeriod(subscription.startDate, session.startTime);
    if (!period) continue;
    const key = period.from.getTime();
    sessionsByPeriod.set(key, [...(sessionsByPeriod.get(key) ?? []), session]);
  }

  const buildStats = (period: SubscriptionPeriod): SubscriptionPeriodStats => {
    const periodSessions = sessionsByPeriod.get(period.from.getTime()) ?? [];
    const periodKwh = Math.round(periodSessions.reduce((sum, session) => sum + (Number(session.kwhRecharged) || 0), 0) * 10) / 10;
    return {
      period,
      sessionCount: periodSessions.length,
      periodKwh,
      remainingKwh: breakEvenKwh != null ? Math.max(0, Math.round((breakEvenKwh - periodKwh) * 10) / 10) : null,
      progressPct: breakEvenKwh != null ? Math.min(100, (periodKwh / breakEvenKwh) * 100) : null,
      isRentable: breakEvenKwh != null ? periodKwh >= breakEvenKwh : null,
      savings: computeSubscriptionSavings(periodSessions, networks, subscription.monthlyCost),
    };
  };

  const currentPeriod = getSubscriptionPeriod(subscription.startDate, day);
  const history: SubscriptionPeriodStats[] = [];
  if (currentPeriod) {
    // On remonte période par période : la veille du début de la période courante appartient à la précédente
    let cursor = currentPeriod;
    while (history.length < MAX_HISTORY_PERIODS) {
      const dayBefore = new Date(cursor.from);
      dayBefore.setDate(dayBefore.getDate() - 1);
      const previous = getSubscriptionPeriod(subscription.startDate, toLocalDay(dayBefore));
      if (!previous || samePeriod(previous, cursor)) break;
      history.push(buildStats(previous));
      cursor = previous;
    }
  }

  return {
    subscription,
    isActive,
    referenceNetwork,
    referencePowerKw,
    referenceEnergyKwh,
    slots,
    breakEvenKwh,
    current: currentPeriod ? buildStats(currentPeriod) : null,
    history,
  };
};
