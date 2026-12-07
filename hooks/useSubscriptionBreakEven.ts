import { useEffect, useState } from "react";
import { ChargingNetwork, ComputedSessionStats } from "../types";
import { SubscriptionService, computeBreakEvenKwh, extractPerKwhPrice, findReferencePerKwh } from "../services/subscriptionService";

export interface SubscriptionBreakEvenInfo {
  monthlyCost: number;
  breakEvenKwh: number | null;
  refPerKwh: number | null;
  subPerKwh: number | null;
  periodKwh: number | null;
}

/** Seuil de rentabilité de l'abonnement qui couvre la session (null si non couverte ou tarifs incomplets). */
export const useSubscriptionBreakEven = (session: ComputedSessionStats | null, linkedNetwork: ChargingNetwork | null): SubscriptionBreakEvenInfo | null => {
  const [subscriptionInfo, setSubscriptionInfo] = useState<SubscriptionBreakEvenInfo | null>(null);

  useEffect(() => {
    setSubscriptionInfo(null);
    if (!session?.subscriptionId || !linkedNetwork) return;
    const rules = linkedNetwork.pricingRules ?? [];
    const card = session.paymentCard?.trim().toLowerCase() ?? "";
    const subRule = rules.find((r) => r.isSubscription && (r.paymentMethods ?? []).some((c) => c.toLowerCase() === card));
    const subPerKwh = subRule ? extractPerKwhPrice(subRule) : null;
    const refPerKwh = findReferencePerKwh(rules);
    SubscriptionService.getById(session.subscriptionId)
      .then((sub) => {
        if (sub && subPerKwh != null && refPerKwh != null) {
          const share = session.subscriptionCostShare ?? 0;
          const periodKwh = share > 0 ? parseFloat(((session.kwhRecharged * sub.monthlyCost) / share).toFixed(1)) : null;
          setSubscriptionInfo({
            monthlyCost: sub.monthlyCost,
            breakEvenKwh: computeBreakEvenKwh(sub.monthlyCost, subPerKwh, refPerKwh),
            refPerKwh,
            subPerKwh,
            periodKwh,
          });
        }
      })
      .catch(() => {});
  }, [linkedNetwork, session?.id, session?.kwhRecharged, session?.paymentCard, session?.subscriptionCostShare, session?.subscriptionId]);

  return subscriptionInfo;
};
