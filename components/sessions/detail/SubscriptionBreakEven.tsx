import React from "react";
import { SubscriptionProfitability } from "../../../services/subscriptionProfitability";
import { formatMoney, formatSignedMoney } from "../../../services/sessionCalculations";

interface SubscriptionBreakEvenProps {
  profitability: SubscriptionProfitability;
}

const formatDay = (date: Date) => date.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });

/** Rentabilité de l'abonnement sur la période de la session : kWh vs seuil, et économie réelle. */
export const SubscriptionBreakEven: React.FC<SubscriptionBreakEvenProps> = ({ profitability }) => {
  const { subscription, current, breakEvenKwh, referenceNetwork } = profitability;
  return (
    <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
      <div>
        ★ Abo <span className="font-semibold text-slate-700">{subscription.monthlyCost.toFixed(2)} €/mois</span>
      </div>
      {current && current.isRentable != null && current.remainingKwh != null && (
        <div>
          <span className={`font-bold px-1.5 py-0.5 rounded-full ${current.isRentable ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
            {current.isRentable ? "✓ Rentable" : `Manque ${current.remainingKwh.toFixed(1)} kWh`}
          </span>
        </div>
      )}
      {current && (
        <div>
          {current.periodKwh.toFixed(1)} kWh{" "}
          <span className="text-slate-400">
            du {formatDay(current.period.from)} au {formatDay(current.period.to)}
          </span>
        </div>
      )}
      {breakEvenKwh != null ? (
        <div>
          seuil <span className={`font-semibold ${current?.isRentable ? "text-green-700" : "text-amber-700"}`}>{breakEvenKwh} kWh</span>
          {referenceNetwork && <span className="text-slate-400"> (tarifs {referenceNetwork.name})</span>}
        </div>
      ) : referenceNetwork ? (
        <div className="text-amber-600 italic">jamais rentable au kWh</div>
      ) : (
        <div className="italic">seuil non calculable</div>
      )}
      {current && current.savings.isRentable != null && (
        <div>
          économie réelle{" "}
          <span className={`font-semibold ${current.savings.netSavingsEur >= 0 ? "text-green-700" : "text-rose-700"}`}>
            {formatSignedMoney(current.savings.grossSavingsEur)} €
          </span>{" "}
          <span className="text-slate-400">
            ({formatSignedMoney(current.savings.netSavingsEur)} € net après {formatMoney(subscription.monthlyCost)} € d&apos;abo)
          </span>
        </div>
      )}
    </div>
  );
};
