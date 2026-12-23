import { PricingRule } from "../types";
import { parseTimeToMinutes, toTimeOfDay } from "./timeUtils";
import { normalizeText } from "./normalize";

export interface PriceScenarioResult {
  cost: number;
  ruleName: string;
  isSubscription: boolean;
  /** Faux si aucune règle ne s'applique (données invalides, aucune règle, aucun tarif applicable) */
  ruleFound: boolean;
}

export const calculatePriceForScenario = (
  grossKwhInput: number | string,
  durationMinutesInput: number | string,
  pricingRules: PricingRule[],
  startTimeStr?: string,
  paymentCard?: string
): PriceScenarioResult => {
  const grossKwh = typeof grossKwhInput === "string" ? parseFloat(grossKwhInput) : grossKwhInput;
  const durationMinutes = typeof durationMinutesInput === "string" ? parseFloat(durationMinutesInput) : durationMinutesInput;

  if (isNaN(grossKwh) || isNaN(durationMinutes)) {
    return { cost: 0, ruleName: "Erreur données", isSubscription: false, ruleFound: false };
  }

  if (!pricingRules || pricingRules.length === 0) {
    return { cost: 0, ruleName: "Aucune règle (Gratuit)", isSubscription: false, ruleFound: false };
  }

  // Sans heure de début : midi
  const currentMin = startTimeStr ? parseTimeToMinutes(startTimeStr) : 12 * 60;

  const matchesTime = (rule: PricingRule) => {
    if (!rule.timeRange) return true;
    const rangeStart = parseTimeToMinutes(rule.timeRange.start);
    const rangeEnd = parseTimeToMinutes(rule.timeRange.end);
    if (currentMin === null || rangeStart === null || rangeEnd === null) return false;
    if (rangeEnd < rangeStart) {
      return currentMin >= rangeStart || currentMin < rangeEnd;
    }
    return currentMin >= rangeStart && currentMin < rangeEnd;
  };

  const matchesPayment = (rule: PricingRule) => {
    if (!rule.paymentMethods || rule.paymentMethods.length === 0) return true;
    if (!paymentCard) return false;
    const cardToTest = normalizeText(paymentCard);
    return rule.paymentMethods.some((pm) => {
      const ruleMethod = normalizeText(pm);
      return ruleMethod === cardToTest || cardToTest.includes(ruleMethod) || ruleMethod.includes(cardToTest);
    });
  };

  /** 2 : la carte est nommée exactement ; 1 : correspondance partielle ; 0 : règle valable pour toutes les cartes. */
  const paymentSpecificity = (rule: PricingRule): number => {
    if (!rule.paymentMethods || rule.paymentMethods.length === 0) return 0;
    return rule.paymentMethods.some((pm) => normalizeText(pm) === normalizeText(paymentCard)) ? 2 : 1;
  };

  const candidateRules = pricingRules
    .filter((r) => matchesTime(r) && matchesPayment(r))
    .sort((a, b) => {
      const paymentDiff = paymentSpecificity(b) - paymentSpecificity(a);
      if (paymentDiff !== 0) return paymentDiff;
      const aTime = !!a.timeRange;
      const bTime = !!b.timeRange;
      if (aTime && !bTime) return -1;
      if (!aTime && bTime) return 1;
      return 0;
    });

  const activeRule = candidateRules.length > 0 ? candidateRules[0] : null;

  if (!activeRule) {
    return { cost: 0, ruleName: "Aucun tarif applicable", isSubscription: false, ruleFound: false };
  }

  const priceParts: string[] = [];
  activeRule.elements.forEach((el) => {
    const p = Number(el.price);
    if (p > 0) {
      const priceStr = p % 1 === 0 ? p.toFixed(0) : p.toFixed(2);
      if (el.type === "per_kwh") priceParts.push(`${priceStr}€/kWh`);
      else if (el.type === "per_minute") priceParts.push(`${priceStr}€/min`);
      else if (el.type === "per_hour") priceParts.push(`${priceStr}€/h`);
      else if (el.type === "session_fee") priceParts.push(`${priceStr}€ fixe`);
    }
  });

  const priceSummary = priceParts.length > 0 ? priceParts.join(" + ") : "Gratuit";
  let appliedRuleName = priceSummary;

  if (activeRule.timeRange) {
    appliedRuleName = `${activeRule.timeRange.start}-${activeRule.timeRange.end} : ${appliedRuleName}`;
  }

  if (activeRule.paymentMethods && activeRule.paymentMethods.length > 0) {
    const joined = activeRule.paymentMethods.join(", ");
    const cards = joined.length > 25 ? `${activeRule.paymentMethods.length} cartes` : joined;
    appliedRuleName += ` (${cards})`;
  }

  let cost = 0;
  let billedKwh = grossKwh;
  let billedMinutes = durationMinutes;

  const freeMin = Number(activeRule.freeStartMinutes) || 0;
  if (freeMin > 0) {
    if (durationMinutes <= freeMin) {
      return { cost: 0, ruleName: `${appliedRuleName} (Gratuit < ${freeMin}min)`, isSubscription: !!activeRule.isSubscription, ruleFound: true };
    }
    const paidMinutes = durationMinutes - freeMin;
    const ratio = paidMinutes / durationMinutes;
    billedMinutes = paidMinutes;
    billedKwh = grossKwh * ratio;
    appliedRuleName += ` (Gratuit ${freeMin}min)`;
  }

  billedKwh = Math.max(0, billedKwh);
  billedMinutes = Math.max(0, billedMinutes);

  activeRule.elements.forEach((el) => {
    const threshold = Number(el.thresholdStart) || 0;
    const price = Number(el.price) || 0;

    if (el.type === "session_fee") {
      cost += price;
    } else if (el.type === "per_kwh") {
      cost += Math.max(0, billedKwh - threshold) * price;
    } else if (el.type === "per_minute") {
      cost += Math.max(0, billedMinutes - threshold) * price;
    } else if (el.type === "per_hour") {
      cost += Math.max(0, billedMinutes - threshold) * (price / 60);
    }
  });

  return { cost, ruleName: appliedRuleName, isSubscription: !!activeRule.isSubscription, ruleFound: true };
};

export interface ComputeNetworkPriceParams {
  network: { pricingRules: PricingRule[] };
  kwh: number;
  durationMinutes: number;
  startTime?: string;
  paymentCard?: string;
}

export interface ComputeNetworkPriceResult {
  cost: number;
  pricePerKwh: number;
  ruleName: string;
  isSubscription: boolean;
  ruleFound: boolean;
}

export const computeNetworkPriceUnified = ({ network, kwh, durationMinutes, startTime, paymentCard }: ComputeNetworkPriceParams): ComputeNetworkPriceResult => {
  const raw = calculatePriceForScenario(kwh, durationMinutes, network.pricingRules, toTimeOfDay(startTime), paymentCard);
  const cost = Number(isFinite(raw.cost) ? Number(raw.cost.toFixed(2)) : 0);
  const pricePerKwh = kwh > 0 ? Number((cost / kwh).toFixed(3)) : 0;

  return {
    cost,
    pricePerKwh,
    ruleName: raw.ruleName || "Aucun tarif",
    isSubscription: !!raw.isSubscription,
    ruleFound: raw.ruleFound,
  };
};
