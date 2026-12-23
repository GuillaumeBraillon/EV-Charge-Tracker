import { supabase } from "./supabaseClient";
import { DbSessionRecord, NetworkChargingProfile, PricingElement, PricingRule, Subscription, TimeRange } from "../types";
import { logger } from "./logger";
import { mapSubscriptionFromDb, mapSubscriptionToDb } from "./mappers";
import { normalizeText } from "./normalize";
import { toLocalDay } from "./timeUtils";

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
 * Détermine la période d'abonnement (mois glissant) pour un jour de session donné ("YYYY-MM-DD", jour local).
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

export interface SubscriptionMutationResult {
  /** Faux si la modification est enregistrée mais que la répartition des coûts n'a pas pu être recalculée */
  synced: boolean;
}

/** Recalcul après une modification déjà enregistrée : un échec est signalé sans annuler la modification. */
const trySyncSubscriptionCosts = async (paymentCards: Array<string | null | undefined>): Promise<boolean> => {
  try {
    await syncSubscriptionCosts({ paymentCards });
    return true;
  } catch (error) {
    logger.error("Recalcul des parts d'abonnement échoué", error);
    return false;
  }
};

const fetchSubscriptionCard = async (id: string): Promise<string | undefined> => {
  const { data, error } = await supabase.from("subscriptions").select("payment_card").eq("id", id).maybeSingle();
  if (error) throw error;
  return data?.payment_card as string | undefined;
};

export const SubscriptionService = {
  getAll: async (): Promise<Subscription[]> => {
    const { data, error } = await supabase.from("subscriptions").select("*").order("start_date", { ascending: false });

    if (error) {
      logger.error("Error fetching subscriptions", error);
      throw error;
    }

    return (data || []).map(mapSubscriptionFromDb);
  },

  /** Lève si l'ajout échoue. `synced` est faux si l'abonnement est enregistré mais que sa répartition n'a pas pu être recalculée. */
  add: async (subscription: Omit<Subscription, "id" | "createdAt">): Promise<SubscriptionMutationResult> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = session?.user?.id;

    const dbPayload = mapSubscriptionToDb({ ...subscription, userId });
    const { error } = await supabase.from("subscriptions").insert([dbPayload]);

    if (error) {
      logger.error("Error creating subscription", error);
      throw error;
    }

    return { synced: await trySyncSubscriptionCosts([subscription.paymentCard]) };
  },

  update: async (id: string, subscription: Partial<Subscription>): Promise<SubscriptionMutationResult> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = session?.user?.id;

    const dbPayload = mapSubscriptionToDb({ ...subscription, userId });
    const cleanedPayload = Object.fromEntries(Object.entries(dbPayload).filter(([_, v]) => v !== undefined));

    // Carte avant modification : ses sessions doivent être recalculées si la carte change
    const previousCard = await fetchSubscriptionCard(id);

    const { data, error } = await supabase.from("subscriptions").update(cleanedPayload).eq("id", id).select().single();

    if (error) {
      logger.error("Error updating subscription", error);
      throw error;
    }

    const updatedSub = mapSubscriptionFromDb(data);
    return { synced: await trySyncSubscriptionCosts([updatedSub.paymentCard, previousCard]) };
  },

  delete: async (id: string): Promise<SubscriptionMutationResult> => {
    const cardToSync = await fetchSubscriptionCard(id);

    const { error } = await supabase.from("subscriptions").delete().eq("id", id);
    if (error) {
      logger.error("Error deleting subscription", error);
      throw error;
    }

    return { synced: await trySyncSubscriptionCosts([cardToSync]) };
  },
};

type SessionShareRecord = Pick<DbSessionRecord, "id" | "start_time" | "payment_card" | "kwh_recharged" | "subscription_id" | "subscription_cost_share">;

interface SubscriptionShare {
  subscriptionId: string;
  costShare: number;
}

/**
 * Répartit le coût de chaque période d'abonnement au prorata de l'énergie rechargée.
 * Une session couverte par plusieurs abonnements est attribuée au plus récent.
 * @pure
 */
export const computeSubscriptionShares = (subscriptions: Subscription[], sessions: SessionShareRecord[]): Map<string, SubscriptionShare> => {
  const newestFirst = [...subscriptions].sort((a, b) => b.startDate.localeCompare(a.startDate));
  const periods = new Map<string, { subscription: Subscription; items: Array<{ id: string; kwh: number }>; totalKwh: number }>();

  for (const session of sessions) {
    const card = normalizeText(session.payment_card);
    if (!card) continue;
    const sessionDay = toLocalDay(new Date(session.start_time));

    for (const subscription of newestFirst) {
      if (normalizeText(subscription.paymentCard) !== card) continue;
      if (subscription.endDate && sessionDay > subscription.endDate) continue;
      const period = getSubscriptionPeriod(subscription.startDate, sessionDay);
      if (!period) continue;

      const key = `${subscription.id}|${toLocalDay(period.from)}`;
      const group = periods.get(key) ?? { subscription, items: [], totalKwh: 0 };
      const kwh = Number(session.kwh_recharged) || 0;
      group.items.push({ id: session.id, kwh });
      group.totalKwh += kwh;
      periods.set(key, group);
      break;
    }
  }

  const shares = new Map<string, SubscriptionShare>();
  for (const { subscription, items, totalKwh } of periods.values()) {
    for (const item of items) {
      const costShare = totalKwh > 0 ? parseFloat(((item.kwh / totalKwh) * subscription.monthlyCost).toFixed(4)) : 0;
      shares.set(item.id, { subscriptionId: subscription.id, costShare });
    }
  }
  return shares;
};

/** Nombre d'écritures envoyées en parallèle. */
const SHARE_UPDATE_BATCH_SIZE = 20;

/**
 * Recalcule la part d'abonnement des sessions et n'écrit que les différences.
 * Sans `paymentCards`, toutes les cartes sont traitées ; avec une liste vide de cartes, rien n'est fait.
 * Lève si une lecture ou une écriture échoue : les parts déjà enregistrées ne sont jamais remises à zéro au préalable.
 */
export const syncSubscriptionCosts = async (scope: { paymentCards?: Array<string | null | undefined> } = {}): Promise<void> => {
  const targetCards = scope.paymentCards ? new Set(scope.paymentCards.map(normalizeText).filter(Boolean)) : null;
  if (targetCards?.size === 0) return;

  const [subscriptionsResult, sessionsResult] = await Promise.all([
    supabase.from("subscriptions").select("*"),
    supabase.from("charging_sessions").select("id, start_time, payment_card, kwh_recharged, subscription_id, subscription_cost_share"),
  ]);
  if (subscriptionsResult.error) throw subscriptionsResult.error;
  if (sessionsResult.error) throw sessionsResult.error;

  const sessions = (sessionsResult.data ?? []) as SessionShareRecord[];
  const shares = computeSubscriptionShares((subscriptionsResult.data ?? []).map(mapSubscriptionFromDb), sessions);

  const updates: Array<{ id: string; subscription_id: string | null; subscription_cost_share: number | null }> = [];
  for (const session of sessions) {
    const card = normalizeText(session.payment_card);
    // Une session dont la carte vient d'être effacée doit perdre sa part, quelle que soit la portée
    if (targetCards && card && !targetCards.has(card)) continue;

    const share = shares.get(session.id);
    const nextId = share?.subscriptionId ?? null;
    const nextShare = share?.costShare ?? null;
    const currentShare = session.subscription_cost_share != null ? Number(session.subscription_cost_share) : null;
    if ((session.subscription_id ?? null) === nextId && currentShare === nextShare) continue;
    updates.push({ id: session.id, subscription_id: nextId, subscription_cost_share: nextShare });
  }

  for (let start = 0; start < updates.length; start += SHARE_UPDATE_BATCH_SIZE) {
    const results = await Promise.all(
      updates.slice(start, start + SHARE_UPDATE_BATCH_SIZE).map(({ id, ...payload }) => supabase.from("charging_sessions").update(payload).eq("id", id))
    );
    const failed = results.find((result) => result.error);
    if (failed?.error) throw failed.error;
  }
};

export const syncAllSubscriptionCosts = async (): Promise<void> => {
  await syncSubscriptionCosts();
};

export const buildSlotComparisons = (
  allRules: PricingRule[],
  paymentCard: string,
  monthlyCost: number,
  powerKw: number,
  estimatedEnergyKwh?: number
): SlotComparison[] => {
  const card = normalizeText(paymentCard);
  const subRules = allRules.filter((r) => r.isSubscription && (r.paymentMethods ?? []).some((c) => normalizeText(c) === card));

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
