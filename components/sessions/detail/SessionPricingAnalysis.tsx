import React from "react";
import { CreditCard, Euro, RefreshCw } from "lucide-react";
import { ComputedSessionStats } from "../../../types";
import { InfoTooltip } from "../../InfoTooltip";
import { SubscriptionBreakEven } from "./SubscriptionBreakEven";
import { SubscriptionProfitability } from "../../../services/subscriptionProfitability";
import { formatMoney } from "../../../services/format";

export interface NetworkOfficialPrice {
  pricePerKwh: number;
  totalCost: number;
  ruleName: string;
}

interface SessionPricingAnalysisProps {
  session: ComputedSessionStats;
  networkOfficialData: NetworkOfficialPrice | null;
  subscriptionProfitability: SubscriptionProfitability | null;
  canSyncSubscription: boolean;
  isSyncingSubscription: boolean;
  onSyncSubscription: () => void;
}

/** Coût total, prix réel (électricité + part d'abonnement) et prix théorique du réseau. */
export const SessionPricingAnalysis: React.FC<SessionPricingAnalysisProps> = ({
  session,
  networkOfficialData,
  subscriptionProfitability,
  canSyncSubscription,
  isSyncingSubscription,
  onSyncSubscription,
}) => (
  <div>
    <div className="flex items-center justify-between mb-3 px-1">
      <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2">
        <Euro className="w-4 h-4 text-slate-400" />
        Analyse tarifaire
      </h3>
      <div className="flex items-center gap-2">
        {canSyncSubscription && (
          <button
            onClick={onSyncSubscription}
            disabled={isSyncingSubscription}
            className="text-purple-600 hover:bg-purple-50 p-1 rounded transition-colors"
            title="Recalculer les quotes-parts d'abonnement"
          >
            <RefreshCw className={`w-3 h-3 ${isSyncingSubscription ? "animate-spin" : ""}`} />
          </button>
        )}
        {session.paymentCard && (
          <span className="text-xs font-medium text-slate-500 bg-slate-100 border border-slate-200 px-2 py-1 rounded-md flex items-center gap-1.5">
            <CreditCard className="w-3 h-3" />
            {session.paymentCard}
          </span>
        )}
      </div>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {/* Card 1: Coût Total (Moved here) */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="text-xs font-bold text-slate-500 mb-1 flex items-center">
          Coût Total
          <InfoTooltip text="Montant final facturé." align="left" />
        </div>
        <div className="text-xl font-bold text-slate-800">
          {formatMoney(session.sessionCostEur)} <span className="text-sm font-normal text-slate-500">€</span>
        </div>
      </div>

      {/* Card 2: Prix Réel */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="text-xs font-bold text-slate-500 mb-1 flex items-center">
          Prix Réel
          <InfoTooltip text="Coût total (électricité + part d'abonnement) divisé par l'énergie rechargée." />
        </div>
        <div className="text-xl font-bold text-slate-800">
          {session.costPerKwh.toFixed(2)} <span className="text-sm font-normal text-slate-500">€/kWh</span>
        </div>
        {session.subscriptionCostShare != null && session.subscriptionCostShare > 0 && session.kwhRecharged > 0 && (
          <div className="mt-2 space-y-0.5 border-t border-slate-100 pt-2">
            <div className="flex justify-between text-[11px] text-slate-500">
              <span>⚡ Électricité</span>
              <span className="font-semibold text-slate-700">{(session.sessionCostEur / session.kwhRecharged).toFixed(3)} €/kWh</span>
            </div>
            <div className="flex justify-between text-[11px] text-slate-500">
              <span>★ Abonnement</span>
              <span className="font-semibold text-purple-700">+{(session.subscriptionCostShare / session.kwhRecharged).toFixed(3)} €/kWh</span>
            </div>
          </div>
        )}
      </div>

      {/* Card 3: Prix Réseau */}
      <div className={`bg-white p-4 rounded-xl border border-slate-200 shadow-sm ${networkOfficialData === null ? "opacity-60 bg-slate-50" : ""}`}>
        <div className="text-xs font-bold text-slate-500 mb-1 flex items-center">
          Prix Réseau
          <InfoTooltip
            text={networkOfficialData ? `Basé sur la règle : ${networkOfficialData.ruleName}` : "Aucun tarif du réseau ne s'applique à cette recharge."}
            align="right"
          />
        </div>
        <div className="text-xl font-bold text-slate-600">
          {networkOfficialData !== null ? networkOfficialData.pricePerKwh.toFixed(2) : "-"} <span className="text-sm font-normal text-slate-500">€/kWh</span>
        </div>
        {subscriptionProfitability && <SubscriptionBreakEven profitability={subscriptionProfitability} />}
      </div>
    </div>
  </div>
);
