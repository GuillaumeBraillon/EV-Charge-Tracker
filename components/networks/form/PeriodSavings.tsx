import React from "react";
import { SubscriptionPeriodStats } from "../../../services/subscriptionProfitability";
import { formatSignedMoney } from "../../../services/sessionCalculations";

interface PeriodSavingsProps {
  stats: SubscriptionPeriodStats;
}

/** Économie réelle d'une période d'abonnement (prix sans abonnement − prix payé, puis net du coût mensuel). */
export const PeriodSavings: React.FC<PeriodSavingsProps> = ({ stats }) => {
  const { savings } = stats;
  if (savings.isRentable == null) return null;
  return (
    <span className="w-full text-[10px] text-slate-500">
      Économie réelle <span className="font-semibold text-slate-700">{formatSignedMoney(savings.grossSavingsEur)} €</span>, soit{" "}
      <span className={`font-bold ${savings.netSavingsEur >= 0 ? "text-green-700" : "text-rose-700"}`}>{formatSignedMoney(savings.netSavingsEur)} € net</span>
      {savings.unpricedSessions > 0 && <span className="text-slate-400"> ({savings.unpricedSessions} session(s) non chiffrable(s))</span>}
    </span>
  );
};
