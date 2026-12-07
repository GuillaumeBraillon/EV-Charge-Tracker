import React from "react";
import { SubscriptionBreakEvenInfo } from "../../../hooks/useSubscriptionBreakEven";

interface SubscriptionBreakEvenProps {
  subscriptionInfo: SubscriptionBreakEvenInfo;
}

/** Rentabilité de l'abonnement sur la période de la session (coût mensuel, kWh du mois, seuil). */
export const SubscriptionBreakEven: React.FC<SubscriptionBreakEvenProps> = ({ subscriptionInfo }) => {
  const isRentable = subscriptionInfo.breakEvenKwh != null && subscriptionInfo.periodKwh != null && subscriptionInfo.periodKwh >= subscriptionInfo.breakEvenKwh;
  const isUnknown = subscriptionInfo.periodKwh == null || subscriptionInfo.breakEvenKwh == null;
  return (
    <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
      <div>
        ★ Abo <span className="font-semibold text-slate-700">{subscriptionInfo.monthlyCost.toFixed(2)} €/mois</span>
      </div>
      {!isUnknown && (
        <div>
          <span className={`font-bold px-1.5 py-0.5 rounded-full ${isRentable ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
            {isRentable ? "✓ Rentable" : `Manque ${(subscriptionInfo.breakEvenKwh! - subscriptionInfo.periodKwh!).toFixed(1)} kWh`}
          </span>
        </div>
      )}
      {subscriptionInfo.periodKwh != null && (
        <div>
          {subscriptionInfo.periodKwh.toFixed(1)} kWh <span className="text-slate-400">ce mois</span>
        </div>
      )}
      {subscriptionInfo.breakEvenKwh != null ? (
        <div>
          seuil{" "}
          <span className={`font-semibold ${!isUnknown && isRentable ? "text-green-700" : !isUnknown ? "text-amber-700" : "text-slate-700"}`}>
            {subscriptionInfo.breakEvenKwh} kWh
          </span>
        </div>
      ) : (
        <div className="text-amber-600 italic">jamais rentable</div>
      )}
      {subscriptionInfo.refPerKwh != null && subscriptionInfo.breakEvenKwh != null && (
        <div>
          au seuil : <span className="font-semibold text-slate-700">{subscriptionInfo.refPerKwh.toFixed(3)} €/kWh</span>
        </div>
      )}
    </div>
  );
};
