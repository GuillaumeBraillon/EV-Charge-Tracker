import React from "react";
import { CheckCircle2, Fuel, PiggyBank, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
import { ComputedSessionStats } from "../../../types";
import { InfoTooltip } from "../../InfoTooltip";
import { formatMoney } from "../../../services/format";

interface SessionThermalComparisonProps {
  session: ComputedSessionStats;
  displayPrice: number | null;
  isHistoricalDisplay: boolean;
  isSyncing: boolean;
  onSyncPrice: () => void;
}

/** Économie (ou surcoût) par rapport à un véhicule thermique et prix du carburant de référence. */
export const SessionThermalComparison: React.FC<SessionThermalComparisonProps> = ({ session, displayPrice, isHistoricalDisplay, isSyncing, onSyncPrice }) => {
  // Derived Thermal Cost for display consistency
  const thermalCost = session.savingsEuro + session.sessionCostEur;
  const equivalentLiters = displayPrice && displayPrice > 0 ? thermalCost / displayPrice : 0;
  const savingsPct = thermalCost > 0 ? Math.round((session.savingsEuro / thermalCost) * 100) : null;

  return (
    <div>
      <h3 className="text-sm font-bold text-slate-700 mb-3 flex items-center gap-2 px-1">
        <TrendingUp className="w-4 h-4 text-slate-400" />
        Comparatif Thermique
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Gain / Perte */}
        <div className={`p-4 rounded-xl border shadow-sm ${session.savingsEuro >= 0 ? "bg-emerald-50 border-emerald-100" : "bg-red-50 border-red-100"}`}>
          <div className={`text-xs font-bold mb-1 flex items-center gap-1 ${session.savingsEuro >= 0 ? "text-emerald-700" : "text-red-700"}`}>
            {session.savingsEuro >= 0 ? <PiggyBank className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
            {session.savingsEuro >= 0 ? "Économie réalisée" : "Surcoût vs Thermique"}
            <InfoTooltip text="Économie réalisée par rapport à un véhicule thermique équivalent." />
          </div>
          <div className={`text-xl font-bold ${session.savingsEuro >= 0 ? "text-emerald-700" : "text-red-700"}`}>
            {formatMoney(session.savingsEuro)} <span className="text-sm font-normal">€</span>
            {savingsPct !== null && <span className="ml-2 text-sm font-semibold opacity-70">({savingsPct}%)</span>}
          </div>
        </div>

        {/* Card 2: Coût Thermique Équivalent */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-xs font-bold text-slate-500 mb-1 flex items-center">
            <Fuel className="w-3 h-3 mr-1" /> Coût Thermique
            <InfoTooltip text={`Coût théorique pour parcourir la même distance (${equivalentLiters.toFixed(1)}L).`} />
          </div>
          <div className="text-xl font-bold text-slate-800">
            {formatMoney(thermalCost)} <span className="text-sm font-normal text-slate-500">€</span>
          </div>
        </div>

        {/* Card 3: Prix Référence Carburant */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-xs font-bold text-slate-500 mb-1 flex items-center justify-between">
            <span>Prix Carburant</span>
            {!isHistoricalDisplay && displayPrice !== null && (
              <button
                onClick={onSyncPrice}
                disabled={isSyncing}
                className="text-blue-600 hover:bg-blue-50 p-1 rounded transition-colors"
                title="Mettre à jour le prix officiel pour cette date"
              >
                <RefreshCw className={`w-3 h-3 ${isSyncing ? "animate-spin" : ""}`} />
              </button>
            )}
          </div>
          <div className="text-xl font-bold text-slate-600 flex items-center gap-2">
            {displayPrice?.toFixed(3)} <span className="text-sm font-normal text-slate-500">€/L</span>
            {isHistoricalDisplay && (
              <div title="Prix historique vérifié">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
