import { supabase } from "./supabaseClient";
import { NetworkChargingProfile, PricingElement, PricingRule, Subscription, TimeRange } from "../types";
import { logger } from "./logger";
import { mapSubscriptionFromDb, mapSubscriptionToDb } from "./mappers";

/**
 * Normalise le nom d'une carte de paiement pour comparaison.
 */
const normalizePaymentCard = (card: string | undefined): string => {
  return (card || "").trim().toLowerCase();
};

const getDistinctPaymentCards = (paymentCards?: string[]): string[] => {
  const uniqueCards = new Map<string, string>();

  for (const paymentCard of paymentCards ?? []) {
    const normalized = normalizePaymentCard(paymentCard);
    if (!normalized || uniqueCards.has(normalized)) continue;
    uniqueCards.set(normalized, paymentCard.trim());
  }

  return Array.from(uniqueCards.values());
};

/**
 * Filtre les abonnements pour ne garder que ceux correspondants aux cartes de paiement spécifiées.
 */
export const filterSubscriptionsByPaymentCards = (subscriptions: Subscription[], paymentCards?: string[]): Subscription[] => {
  const distinctPaymentCards = getDistinctPaymentCards(paymentCards);
  if (distinctPaymentCards.length === 0) return subscriptions;

  const normalizedCards = new Set(distinctPaymentCards.map(normalizePaymentCard));
  return subscriptions.filter((subscription) => normalizedCards.has(normalizePaymentCard(subscription.paymentCard)));
};

export interface SlotComparison {
  label: string;
  subRule: PricingRule;
  refRule: PricingRule | null;
  subEffectiveKwh: number | null;
  refEffectiveKwh: number | null;
  subSessionFee: number | null;
  refSessionFee: number | null;
  breakEvenKwh: number | null;
  feeSavingPerSession: number | null;
  breakEvenSessions: number | null;
}

export const formatTimeRange = (tr: TimeRange | null | undefined): string => {
  if (!tr) return "Toute la journée";
  return `${tr.start}–${tr.end}`;
};

export const computeBreakEvenKwh = (monthlyCost: number, subPerKwh: number, refPerKwh: number): number | null => {
  const diff = refPerKwh - subPerKwh;
  if (diff <= 0 || monthlyCost <= 0) return null;
  return parseFloat((monthlyCost / diff).toFixed(1));
};

export const extractPerKwhPrice = (rule: PricingRule): number | null => {
  const element = rule.elements.find((entry) => entry.type === "per_kwh");
  return element != null ? Number(element.price) : null;
};

export const findReferencePerKwh = (rules: PricingRule[]): number | null => {
  const rates = rules
    .filter((rule) => !rule.isSubscription)
    .map((rule) => extractPerKwhPrice(rule))
    .filter((price): price is number => price !== null && price > 0);

  return rates.length > 0 ? Math.min(...rates) : null;
};

export const avgPowerFromProfile = (profile: NetworkChargingProfile[] | undefined, socFrom: number, socTo: number, fallbackPowerKw: number): number => {
  if (!profile || profile.length === 0) return fallbackPowerKw;

  const points = profile.filter((point) => point.soc >= socFrom && point.soc <= socTo);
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

export const elementToEffectivePerKwh = (element: PricingElement, powerKw: number, estimatedEnergyKwh?: number): number | null => {
  if (powerKw <= 0) return null;

  const price = Number(element.price);
  const thresholdMin = element.thresholdStart ?? 0;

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
        const billedMinutes = durationMin - thresholdMin;
        return (billedMinutes * price) / estimatedEnergyKwh;
      }

      return (price * 60) / powerKw;
    }
    default:
      return null;
  }
};

export const extractEffectivePerKwh = (rule: PricingRule, powerKw: number, estimatedEnergyKwh?: number): number | null => {
  let total = 0;
  let found = false;

  for (const el of rule.elements) {
    const value = elementToEffectivePerKwh(el, powerKw, estimatedEnergyKwh);
    if (value !== null) {
      total += value;
      found = true;
    }
  }

  return found ? total : null;
};

export const extractSessionFee = (rule: PricingRule): number | null => {
  const element = rule.elements.find((entry) => entry.type === "session_fee");
  return element != null ? Number(element.price) : null;
};

const addMonthsClamped = (date: Date, monthOffset: number): Date => {
  const anchorDay = date.getDate();
  const targetMonthStart = new Date(date.getFullYear(), date.getMonth() + monthOffset, 1);
  const lastDayOfTargetMonth = new Date(targetMonthStart.getFullYear(), targetMonthStart.getMonth() + 1, 0).getDate();

  return new Date(targetMonthStart.getFullYear(), targetMonthStart.getMonth(), Math.min(anchorDay, lastDayOfTargetMonth));
};

/**
 * Détermine la période d'abonnement (mois glissant) pour une date de session donnée.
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

export const SubscriptionService = {
  getById: async (id: string): Promise<Subscription | null> => {
    const { data, error } = await supabase.from("subscriptions").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? mapSubscriptionFromDb(data) : null;
  },

  getByNetworkName: async (networkName: string): Promise<Subscription[]> => {
    const { data, error } = await supabase.from("subscriptions").select("*").ilike("network_name", networkName).order("start_date", { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapSubscriptionFromDb);
  },

  getByPaymentCards: async (paymentCards: string[]): Promise<Subscription[]> => {
    if (paymentCards.length === 0) return [];

    const orFilter = paymentCards.map((card) => `payment_card.ilike.${card}`).join(",");
    const { data, error } = await supabase.from("subscriptions").select("*").or(orFilter).order("start_date", { ascending: false });
    if (error) throw error;

    const dedupedSubscriptions = new Map<string, Subscription>();
    for (const subscription of (data ?? []).map(mapSubscriptionFromDb)) {
      dedupedSubscriptions.set(subscription.id, subscription);
    }

    return Array.from(dedupedSubscriptions.values());
  },

  getAll: async (): Promise<Subscription[]> => {
    const { data, error } = await supabase.from("subscriptions").select("*").order("start_date", { ascending: false });

    if (error) {
      logger.error("Error fetching subscriptions", error);
      throw error;
    }

    return (data || []).map(mapSubscriptionFromDb);
  },

  add: async (subscription: Omit<Subscription, "id" | "createdAt">): Promise<Subscription> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = session?.user?.id;

    const dbPayload = mapSubscriptionToDb({ ...subscription, userId } as Subscription);
    const { data, error } = await supabase.from("subscriptions").insert([dbPayload]).select().single();

    if (error) {
      logger.error("Error creating subscription", error);
      throw error;
    }

    const newSub = mapSubscriptionFromDb(data);
    await syncSubscriptionCosts({ paymentCards: [newSub.paymentCard] });
    return newSub;
  },

  update: async (id: string, subscription: Partial<Subscription>): Promise<void> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = session?.user?.id;

    const dbPayload = mapSubscriptionToDb({ ...subscription, userId } as Subscription);
    const cleanedPayload = Object.fromEntries(Object.entries(dbPayload).filter(([_, v]) => v !== undefined));

    const { data, error } = await supabase.from("subscriptions").update(cleanedPayload).eq("id", id).select().single();

    if (error) {
      logger.error("Error updating subscription", error);
      throw error;
    }

    const updatedSub = mapSubscriptionFromDb(data);
    await syncSubscriptionCosts({ paymentCards: [updatedSub.paymentCard] });
  },

  delete: async (id: string): Promise<void> => {
    const { data: subData } = await supabase.from("subscriptions").select("payment_card").eq("id", id).single();
    const cardToSync = subData?.payment_card as string | undefined;

    const { error } = await supabase.from("subscriptions").delete().eq("id", id);
    if (error) {
      logger.error("Error deleting subscription", error);
      throw error;
    }

    if (cardToSync) {
      await syncSubscriptionCosts({ paymentCards: [cardToSync] });
    }
  },
};

export const syncSubscriptionCosts = async (scope: { paymentCards?: string[] } = {}): Promise<void> => {
  const targetPaymentCards = getDistinctPaymentCards(scope.paymentCards);
  const { data: subscriptions, error: subError } = await supabase.from("subscriptions").select("*");

  if (subError) {
    logger.error("syncSubscriptionCosts: impossible de récupérer les abonnements", subError);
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

  const mappedSubscriptions = (subscriptions ?? []).map(mapSubscriptionFromDb);
  const scopedSubscriptions = filterSubscriptionsByPaymentCards(mappedSubscriptions, targetPaymentCards);

  if (scopedSubscriptions.length === 0) return;

  for (const sub of scopedSubscriptions) {
    const { data: sessions, error: sessError } = await supabase
      .from("charging_sessions")
      .select("id, start_time, kwh_recharged")
      .ilike("payment_card", sub.paymentCard);

    if (sessError) {
      logger.error("syncSubscriptionCosts: session fetch error", sessError);
      continue;
    }

    const periodMap = new Map<string, { from: Date; to: Date; items: Array<{ id: string; kwh: number }> }>();

    for (const s of sessions ?? []) {
      const sessionDay = (s.start_time as string).split("T")[0];
      if (sub.endDate && sessionDay > sub.endDate) continue;

      const period = getSubscriptionPeriod(sub.startDate, sessionDay);
      if (!period) continue;

      const key = period.from.toISOString().split("T")[0];
      if (!periodMap.has(key)) {
        periodMap.set(key, { from: period.from, to: period.to, items: [] });
      }
      periodMap.get(key)!.items.push({ id: s.id as string, kwh: Number(s.kwh_recharged) || 0 });
    }

    for (const [, { items }] of periodMap) {
      let totalKwh = 0;
      for (const item of items) totalKwh += item.kwh;

      try {
        await Promise.all(
          items.map((s) => {
            const share = totalKwh > 0 ? parseFloat(((s.kwh / totalKwh) * sub.monthlyCost).toFixed(4)) : 0;
            return supabase.from("charging_sessions").update({ subscription_cost_share: share, subscription_id: sub.id }).eq("id", s.id);
          })
        );
      } catch (updateErr) {
        logger.warn("syncSubscriptionCosts: update share failed", updateErr);
      }
    }
  }
};

export const syncAllSubscriptionCosts = async (): Promise<void> => {
  await syncSubscriptionCosts();
};

export const calculateProfitabilityComparisons = (
  allRules: PricingRule[],
  monthlyCost: number,
  paymentCard: string,
  powerKw: number,
  estimatedEnergyKwh?: number
): SlotComparison[] => {
  return buildSlotComparisons(allRules, paymentCard, monthlyCost, powerKw, estimatedEnergyKwh);
};

export const buildSlotComparisons = (
  allRules: PricingRule[],
  paymentCard: string,
  monthlyCost: number,
  powerKw: number,
  estimatedEnergyKwh?: number
): SlotComparison[] => {
  const subRules = allRules.filter((r) => r.isSubscription && (r.paymentMethods ?? []).some((c) => c.toLowerCase() === paymentCard.toLowerCase()));

  const refRules = allRules.filter((r) => !r.isSubscription);
  const fallbackRefRule = refRules.find((r) => !r.timeRange) ?? null;

  return subRules.map((subRule) => {
    const exactRefRule =
      refRules.find((r) => {
        const s = subRule.timeRange;
        const ref = r.timeRange;

        if (!s && !ref) return true;
        if (!s || !ref) return false;

        return s.start === ref.start && s.end === ref.end;
      }) ?? null;

    const refRule = exactRefRule ?? (subRule.timeRange ? fallbackRefRule : null);

    const subEffectiveKwh = extractEffectivePerKwh(subRule, powerKw, estimatedEnergyKwh);
    const refEffectiveKwh = refRule ? extractEffectivePerKwh(refRule, powerKw, estimatedEnergyKwh) : null;

    const subSessionFee = extractSessionFee(subRule);
    const refSessionFee = refRule ? extractSessionFee(refRule) : null;

    const breakEvenKwh = subEffectiveKwh != null && refEffectiveKwh != null ? computeBreakEvenKwh(monthlyCost, subEffectiveKwh, refEffectiveKwh) : null;

    const feeSavingPerSession =
      refSessionFee != null && subSessionFee != null && refSessionFee !== subSessionFee ? parseFloat((refSessionFee - subSessionFee).toFixed(2)) : null;

    const breakEvenSessions = feeSavingPerSession != null && feeSavingPerSession > 0 ? Math.ceil(monthlyCost / feeSavingPerSession) : null;

    return {
      label: formatTimeRange(subRule.timeRange),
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
