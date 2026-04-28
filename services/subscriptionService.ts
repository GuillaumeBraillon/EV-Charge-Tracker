/**
 * subscriptionService.ts
 * ─────────────────────
 * Gestion des abonnements de recharge (IONITY Motion, IONITY Power, etc.).
 *
 * Les abonnements sont persistés dans la table `subscriptions` (une ligne = une
 * période contractuelle). Cela permet de conserver l'historique des changements
 * de tarif ou de date de souscription indépendamment des règles de tarification.
 *
 * SQL :
 *   CREATE TABLE IF NOT EXISTS subscriptions (
 *     id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 *     created_at   TIMESTAMPTZ DEFAULT NOW(),
 *     network_name TEXT NOT NULL,
 *     payment_card TEXT NOT NULL,
 *     monthly_cost NUMERIC NOT NULL,
 *     start_date   DATE NOT NULL,
 *     end_date     DATE DEFAULT NULL,
 *     notes        TEXT DEFAULT NULL
 *   );
 */

import { supabase } from "./supabaseClient";
import { NetworkChargingProfile, PricingElement, PricingRule, Subscription } from "../types";
import { logger } from "./logger";

const normalizePaymentCard = (paymentCard: string) => paymentCard.trim().toLowerCase();

const getDistinctPaymentCards = (paymentCards?: string[]): string[] => {
  const uniqueCards = new Map<string, string>();

  for (const paymentCard of paymentCards ?? []) {
    const normalized = normalizePaymentCard(paymentCard);
    if (!normalized || uniqueCards.has(normalized)) continue;
    uniqueCards.set(normalized, paymentCard.trim());
  }

  return Array.from(uniqueCards.values());
};

const filterSubscriptionsByPaymentCards = (subscriptions: Subscription[], paymentCards?: string[]) => {
  const distinctPaymentCards = getDistinctPaymentCards(paymentCards);
  if (distinctPaymentCards.length === 0) return subscriptions;

  const normalizedCards = new Set(distinctPaymentCards.map(normalizePaymentCard));
  return subscriptions.filter((subscription) => normalizedCards.has(normalizePaymentCard(subscription.payment_card)));
};

// ─────────────────────────────────────────────────────────────────────────────
// 1. CALCUL DE PÉRIODE
// ─────────────────────────────────────────────────────────────────────────────

const addMonthsClamped = (date: Date, monthOffset: number): Date => {
  const anchorDay = date.getDate();
  const targetMonthStart = new Date(date.getFullYear(), date.getMonth() + monthOffset, 1);
  const lastDayOfTargetMonth = new Date(targetMonthStart.getFullYear(), targetMonthStart.getMonth() + 1, 0).getDate();

  return new Date(targetMonthStart.getFullYear(), targetMonthStart.getMonth(), Math.min(anchorDay, lastDayOfTargetMonth));
};

/**
 * Calcule la période mensuelle glissante qui contient une date de session donnée.
 *
 * Les périodes partent de `start_date` et se répètent chaque mois :
 *   Exemple : start = 2026-04-14 -> Periode 1: 14 avr -> 13 mai, Periode 2: 14 mai -> 13 juin...
 *
 * @returns La période {from, to} ou null si la date est antérieure à la souscription.
 */
export const getSubscriptionPeriod = (startDateStr: string, sessionDateStr: string): { from: Date; to: Date } | null => {
  const startDay = startDateStr.split("T")[0];
  const sessionDay = sessionDateStr.split("T")[0];
  if (!startDay || !sessionDay) return null;

  const [sY, sM, sD] = startDay.split("-").map(Number);
  const [dY, dM, dD] = sessionDay.split("-").map(Number);

  if ([sY, sM, sD, dY, dM, dD].some((v) => isNaN(v))) return null;

  const start = new Date(sY, sM - 1, sD);
  const session = new Date(dY, dM - 1, dD);
  if (session < start) return null;

  const rawMonthDiff = (session.getFullYear() - start.getFullYear()) * 12 + (session.getMonth() - start.getMonth());
  let periodIndex = rawMonthDiff;
  const candidateFrom = addMonthsClamped(start, periodIndex);
  if (session < candidateFrom) {
    periodIndex -= 1;
  }

  if (periodIndex < 0) return null;

  const from = addMonthsClamped(start, periodIndex);
  const nextFrom = addMonthsClamped(start, periodIndex + 1);
  const to = new Date(nextFrom);
  to.setDate(to.getDate() - 1);

  return { from, to };
};

// ─────────────────────────────────────────────────────────────────────────────
// 2. CALCUL DU SEUIL DE RENTABILITÉ
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calcule le nombre de kWh mensuel à partir duquel l'abonnement est rentable.
 * Formule: breakEvenKwh = monthlyCost / (refPerKwh - subPerKwh)
 */
export const computeBreakEvenKwh = (monthlyCost: number, subPerKwh: number, refPerKwh: number): number | null => {
  const diff = refPerKwh - subPerKwh;
  if (diff <= 0 || monthlyCost <= 0) return null;
  return parseFloat((monthlyCost / diff).toFixed(1));
};

/** Extrait le premier prix `per_kwh` d'une règle tarifaire. */
export const extractPerKwhPrice = (rule: PricingRule): number | null => {
  const el = rule.elements.find((e) => e.type === "per_kwh");
  return el != null ? Number(el.price) : null;
};

/**
 * Retourne le tarif de reference: prix/kWh minimal parmi les regles non-abonnement.
 */
export const findReferencePerKwh = (rules: PricingRule[]): number | null => {
  const rates = rules
    .filter((r) => !r.is_subscription)
    .map((r) => extractPerKwhPrice(r))
    .filter((p): p is number => p !== null && p > 0);
  return rates.length > 0 ? Math.min(...rates) : null;
};

/**
 * Calcule la puissance moyenne pondérée (par count) entre socFrom et socTo
 * depuis le profil de recharge calibré. Fallback sur powerKw si pas assez de points.
 */
export const avgPowerFromProfile = (profile: NetworkChargingProfile[] | undefined, socFrom: number, socTo: number, fallbackPowerKw: number): number => {
  if (!profile || profile.length === 0) return fallbackPowerKw;
  const points = profile.filter((p) => p.soc >= socFrom && p.soc <= socTo);
  if (points.length === 0) return fallbackPowerKw;
  let totalWeight = 0;
  let weightedPowerSum = 0;

  for (const point of points) {
    totalWeight += point.count;
    weightedPowerSum += point.powerKw * point.count;
  }

  if (totalWeight === 0) return fallbackPowerKw;
  return weightedPowerSum / totalWeight;
};

/**
 * Convertit un élément tarifaire en équivalent €/kWh estimé à la puissance du réseau.
 * Si `estimatedEnergyKwh` est fourni, le `threshold_start` (minutes) est pris en compte :
 * les éléments per_minute / per_hour ne s'appliquent que sur la durée au-delà du seuil.
 * Retourne null pour les session_fee (coût fixe, non proportionnel aux kWh).
 */
export const elementToEffectivePerKwh = (element: PricingElement, powerKw: number, estimatedEnergyKwh?: number): number | null => {
  if (powerKw <= 0) return null;
  const price = Number(element.price);
  const thresholdMin = element.threshold_start ?? 0;
  switch (element.type) {
    case "per_kwh":
      return price;
    case "per_hour": {
      if (thresholdMin > 0 && estimatedEnergyKwh != null && estimatedEnergyKwh > 0) {
        const durationMin = (estimatedEnergyKwh / powerKw) * 60;
        if (durationMin <= thresholdMin) return 0;
        const billedHours = (durationMin - thresholdMin) / 60;
        return (billedHours * price) / estimatedEnergyKwh;
      }
      return price / powerKw;
    }
    case "per_minute": {
      if (thresholdMin > 0 && estimatedEnergyKwh != null && estimatedEnergyKwh > 0) {
        const durationMin = (estimatedEnergyKwh / powerKw) * 60;
        if (durationMin <= thresholdMin) return 0;
        const billedMin = durationMin - thresholdMin;
        return (billedMin * price) / estimatedEnergyKwh;
      }
      return (price * 60) / powerKw;
    }
    default:
      return null; // session_fee
  }
};

/**
 * Extrait le coût variable effectif en €/kWh d'une règle (hors session_fee).
 * Les éléments per_hour / per_minute sont convertis via la puissance du réseau.
 * `estimatedEnergyKwh` permet de respecter les `threshold_start` (durée estimée).
 */
export const extractEffectivePerKwh = (rule: PricingRule, powerKw: number, estimatedEnergyKwh?: number): number | null => {
  let total = 0;
  let found = false;
  for (const el of rule.elements) {
    const v = elementToEffectivePerKwh(el, powerKw, estimatedEnergyKwh);
    if (v !== null) {
      total += v;
      found = true;
    }
  }
  return found ? total : null;
};

/** Extrait le frais de session fixe (session_fee) d'une règle, ou null. */
export const extractSessionFee = (rule: PricingRule): number | null => {
  const el = rule.elements.find((e) => e.type === "session_fee");
  return el != null ? Number(el.price) : null;
};

/** Libellé lisible d'un time_range. */
export const formatTimeRange = (time_range?: { start: string; end: string }): string => {
  if (!time_range) return "Toute la journée";
  return `${time_range.start}–${time_range.end}`;
};

export interface SlotComparison {
  label: string;
  subRule: PricingRule;
  refRule: PricingRule | null;
  subEffectiveKwh: number | null; // €/kWh variable (converti si per_hour/per_minute)
  refEffectiveKwh: number | null;
  subSessionFee: number | null;
  refSessionFee: number | null;
  breakEvenKwh: number | null; // kWh/mois à partir duquel l'abo est rentable sur cette plage
  feeSavingPerSession: number | null; // économie session_fee (ref − sub), > 0 = avantage abonné
  breakEvenSessions: number | null; // nb sessions/mois pour rentabiliser l'abo via session_fee seule
}

/**
 * Apparie chaque règle abonnement d'une carte avec la règle de référence (même time_range).
 * Si aucune ref n'a exactement la même plage, tombe en fallback sur la ref "Toute la journée" (time_range null).
 * `estimatedEnergyKwh` permet de respecter les threshold_start (per_minute/per_hour conditionnels).
 * Calcule les indicateurs de rentabilité par plage horaire.
 */
export const buildSlotComparisons = (
  allRules: PricingRule[],
  paymentCard: string,
  monthlyCost: number,
  powerKw: number,
  estimatedEnergyKwh?: number
): SlotComparison[] => {
  const subRules = allRules.filter((r) => r.is_subscription && (r.payment_methods ?? []).some((c) => c.toLowerCase() === paymentCard.toLowerCase()));
  const refRules = allRules.filter((r) => !r.is_subscription);
  const fallbackRefRule = refRules.find((r) => !r.time_range) ?? null;

  return subRules.map((subRule) => {
    const exactRefRule =
      refRules.find((r) => {
        const s = subRule.time_range;
        const ref = r.time_range;
        if (!s && !ref) return true;
        if (!s || !ref) return false;
        return s.start === ref.start && s.end === ref.end;
      }) ?? null;
    // Si pas de ref exacte pour cette plage, utiliser la ref "Toute la journée" comme base de comparaison
    const refRule = exactRefRule ?? (subRule.time_range ? fallbackRefRule : null);

    const subEffectiveKwh = extractEffectivePerKwh(subRule, powerKw, estimatedEnergyKwh);
    const refEffectiveKwh = refRule ? extractEffectivePerKwh(refRule, powerKw, estimatedEnergyKwh) : null;
    const subSessionFee = extractSessionFee(subRule);
    const refSessionFee = refRule ? extractSessionFee(refRule) : null;
    const breakEvenKwh = subEffectiveKwh != null && refEffectiveKwh != null ? computeBreakEvenKwh(monthlyCost, subEffectiveKwh, refEffectiveKwh) : null;
    const feeSavingPerSession =
      refSessionFee != null && subSessionFee != null && refSessionFee !== subSessionFee ? parseFloat((refSessionFee - subSessionFee).toFixed(2)) : null;
    const breakEvenSessions = feeSavingPerSession != null && feeSavingPerSession > 0 ? Math.ceil(monthlyCost / feeSavingPerSession) : null;

    return {
      label: formatTimeRange(subRule.time_range),
      subRule,
      refRule,
      subEffectiveKwh,
      refEffectiveKwh,
      subSessionFee,
      refSessionFee,
      breakEvenKwh,
      feeSavingPerSession,
      breakEvenSessions,
    };
  });
};

// ─────────────────────────────────────────────────────────────────────────────
// 3. CRUD ABONNEMENTS
// ─────────────────────────────────────────────────────────────────────────────

export const SubscriptionService = {
  /** Charge les abonnements pour un nom de réseau donné (toutes variantes de puissance confondues). */
  getByNetworkName: async (networkName: string): Promise<Subscription[]> => {
    const { data, error } = await supabase.from("subscriptions").select("*").ilike("network_name", networkName).order("start_date", { ascending: false });
    if (error) throw error;
    return (data ?? []) as Subscription[];
  },

  /**
   * Charge un abonnement par son UUID.
   */
  getById: async (id: string): Promise<Subscription | null> => {
    const { data, error } = await supabase.from("subscriptions").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data as Subscription | null;
  },

  /**
   * Charge les abonnements correspondant à une liste de cartes de paiement (insensible à la casse).
   * Permet d'afficher tous les abonnements Fulli quel que soit le réseau où ils ont été créés.
   */
  getByPaymentCards: async (paymentCards: string[]): Promise<Subscription[]> => {
    if (paymentCards.length === 0) return [];
    // Utilise ilike via .or() pour une comparaison insensible à la casse
    const orFilter = paymentCards.map((c) => `payment_card.ilike.${c}`).join(",");
    const { data, error } = await supabase.from("subscriptions").select("*").or(orFilter).order("start_date", { ascending: false });
    if (error) throw error;

    const dedupedSubscriptions = new Map<string, Subscription>();
    for (const subscription of (data ?? []) as Subscription[]) {
      dedupedSubscriptions.set(subscription.id, subscription);
    }

    return Array.from(dedupedSubscriptions.values());
  },

  getAll: async (): Promise<Subscription[]> => {
    const { data, error } = await supabase.from("subscriptions").select("*").order("start_date", { ascending: false });
    if (error) throw error;
    return (data ?? []) as Subscription[];
  },

  add: async (sub: Omit<Subscription, "id" | "created_at">): Promise<Subscription> => {
    const { data, error } = await supabase.from("subscriptions").insert([sub]).select().single();
    if (error) throw error;
    return data as Subscription;
  },

  update: async (id: string, sub: Partial<Omit<Subscription, "id" | "created_at" | "network_name">>): Promise<void> => {
    const { error } = await supabase.from("subscriptions").update(sub).eq("id", id);
    if (error) throw error;
  },

  delete: async (id: string): Promise<void> => {
    const { error } = await supabase.from("subscriptions").delete().eq("id", id);
    if (error) throw error;
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// 4. SYNCHRONISATION DES COÛTS D'ABONNEMENT EN SESSION
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Recalcule et persiste `subscription_cost_share` pour toutes les sessions
 * de recharge liées à un abonnement (table `subscriptions`).
 *
 * Algorithme:
 *  1. Récupère tous les abonnements actifs (end_date IS NULL ou dans le futur).
 *  2. Réinitialise subscription_cost_share à NULL sur toutes les sessions concernées.
 *  3. Pour chaque abonnement, regroupe les sessions de chaque période mensuelle.
 *  4. Répartit le coût mensuel au prorata des kWh.
 */
export const syncSubscriptionCosts = async (scope: { paymentCards?: string[] } = {}): Promise<void> => {
  const targetPaymentCards = getDistinctPaymentCards(scope.paymentCards);
  const { data: subscriptions, error: subError } = await supabase
    .from("subscriptions")
    .select("id, network_name, payment_card, monthly_cost, start_date, end_date");

  if (subError) {
    logger.error("syncAllSubscriptionCosts: impossible de récupérer les abonnements", subError);
    return;
  }

  try {
    if (targetPaymentCards.length === 0) {
      const { error: resetAllErr } = await supabase
        .from("charging_sessions")
        .update({ subscription_cost_share: null, subscription_id: null })
        .not("subscription_cost_share", "is", null);
      if (resetAllErr) {
        logger.warn("syncSubscriptionCosts: la colonne subscription_cost_share est peut-être manquante. Migration SQL requise.", resetAllErr);
        return;
      }
    } else {
      for (const paymentCard of targetPaymentCards) {
        const { error: resetCardErr } = await supabase
          .from("charging_sessions")
          .update({ subscription_cost_share: null, subscription_id: null })
          .ilike("payment_card", paymentCard);

        if (resetCardErr) {
          logger.warn("syncSubscriptionCosts: reset cible echoue", { paymentCard, error: resetCardErr });
          return;
        }
      }
    }
  } catch (e) {
    logger.warn("syncSubscriptionCosts: reset global echoue", e);
    return;
  }

  const scopedSubscriptions = filterSubscriptionsByPaymentCards((subscriptions ?? []) as Subscription[], targetPaymentCards);
  if (scopedSubscriptions.length === 0) return;

  for (const sub of scopedSubscriptions) {
    // Récupère toutes les sessions utilisant la carte de paiement de l'abonnement,
    // tous réseaux confondus (ex: carte Fulli utilisée chez IONITY, Fastned, etc.)
    const { data: sessions, error: sessError } = await supabase
      .from("charging_sessions")
      .select("id, start_time, kwh_recharged")
      .ilike("payment_card", sub.payment_card);

    if (sessError) {
      logger.error("syncAllSubscriptionCosts: impossible de récupérer les sessions", sessError);
      continue;
    }

    const periodMap = new Map<string, { from: Date; to: Date; items: Array<{ id: string; kwh: number }> }>();

    for (const s of sessions ?? []) {
      const sessionDay = (s.start_time as string).split("T")[0];

      // La session doit être dans la plage de vie de l'abonnement
      if (sub.end_date && sessionDay > sub.end_date) continue;

      const period = getSubscriptionPeriod(sub.start_date, sessionDay);
      if (!period) continue;

      const key = period.from.toISOString().split("T")[0];
      if (!periodMap.has(key)) {
        periodMap.set(key, { from: period.from, to: period.to, items: [] });
      }
      periodMap.get(key)!.items.push({ id: s.id as string, kwh: Number(s.kwh_recharged) || 0 });
    }

    for (const [, { items }] of periodMap) {
      let totalKwh = 0;
      for (const item of items) {
        totalKwh += item.kwh;
      }

      try {
        await Promise.all(
          items.map((s) => {
            const share = totalKwh > 0 ? parseFloat(((s.kwh / totalKwh) * sub.monthly_cost).toFixed(4)) : 0;
            return supabase.from("charging_sessions").update({ subscription_cost_share: share, subscription_id: sub.id }).eq("id", s.id);
          })
        );
      } catch (updateErr) {
        logger.warn("syncAllSubscriptionCosts: mise à jour des parts échouée", updateErr);
      }
    }
  }
};

export const syncAllSubscriptionCosts = async (): Promise<void> => {
  await syncSubscriptionCosts();
};
