import React, { useMemo } from "react";
import { ComputedSessionStats, ChargingNetwork } from "../../types";
import { ArrowRight, Zap, CreditCard, Clock, MapPin, TrendingDown, PiggyBank, BatteryCharging } from "lucide-react";
import { SessionFilters } from "../../types";
import { getSessionNetworkName } from "../../services/sessionCalculations";

const MAX_RECENT_ACTIVITY_ITEMS = 8;

interface RecentActivityProps {
  recentSessions: ComputedSessionStats[];
  networks: ChargingNetwork[];
  onViewHistory?: (filters: SessionFilters) => void;
  onSelectSession: (session: ComputedSessionStats) => void;
}

export const RecentActivity: React.FC<RecentActivityProps> = ({ recentSessions, networks, onViewHistory, onSelectSession }) => {
  const displayedSessions = useMemo(() => recentSessions.slice(0, MAX_RECENT_ACTIVITY_ITEMS), [recentSessions]);

  const handleViewAllHistory = () => {
    if (onViewHistory) {
      onViewHistory({});
    }
  };

  const formatValue = (val: number) => {
    const absVal = Math.abs(val);
    return absVal % 1 === 0 ? absVal.toFixed(0) : absVal.toFixed(2);
  };

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex flex-col h-full">
      <div className="flex justify-between items-center mb-4">
        <h3 className="text-sm font-bold text-slate-700">Dernières recharges</h3>
        <button
          onClick={handleViewAllHistory}
          className="text-xs font-bold text-blue-600 flex items-center gap-1 hover:bg-blue-50 px-2 py-1 rounded transition-colors"
        >
          Voir tout <ArrowRight className="w-3 h-3" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto pr-1 space-y-3 custom-scrollbar min-h-[400px] max-h-[800px]">
        {displayedSessions.map((session) => (
          <div
            key={session.id}
            onClick={() => onSelectSession(session)}
            className="group bg-slate-50/50 hover:bg-white border border-slate-100 hover:border-blue-200 p-3 rounded-xl transition-all cursor-pointer hover:shadow-md"
          >
            {/* Header Row: Icon + Network/Location + Date */}
            <div className="flex items-start gap-3 mb-2">
              <div className={`mt-0.5 p-2 rounded-lg shrink-0 ${session.chargerType === "DC" ? "bg-amber-100 text-amber-600" : "bg-blue-100 text-blue-600"}`}>
                <Zap className="w-4 h-4 fill-current" />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-start">
                  <h4 className="font-bold text-slate-800 text-sm truncate pr-2">{getSessionNetworkName(session, networks)}</h4>
                  <span className="text-[10px] font-medium text-slate-400 bg-white border border-slate-100 px-1.5 py-0.5 rounded whitespace-nowrap">
                    {new Date(session.startTime).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                  </span>
                </div>
                <div className="flex items-center gap-1 text-xs text-slate-500 truncate mt-0.5">
                  <MapPin className="w-3 h-3" /> {session.location}
                </div>
              </div>
            </div>

            {/* Tags Row: Tech specs & Context */}
            <div className="flex flex-wrap gap-1.5 ml-[44px] mb-3">
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 border border-slate-200 text-slate-700">
                <BatteryCharging className="w-3 h-3 text-emerald-600" />
                Énergie {formatValue(session.kwhRecharged)} kWh ({session.endBatteryPercent - session.startBatteryPercent}%)
              </span>

              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium border ${session.chargerType === "DC" ? "bg-amber-50 border-amber-100 text-amber-700" : "bg-blue-50 border-blue-100 text-blue-700"}`}
              >
                {session.chargerType} {session.chargerPowerKw}kW
              </span>

              {session.paymentCard && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-white border border-slate-200 text-slate-600">
                  <CreditCard className="w-3 h-3" /> {session.paymentCard}
                </span>
              )}

              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-white border border-slate-200 text-slate-600">
                <Clock className="w-3 h-3" /> {Math.floor(session.sessionDurationMin / 60) > 0 ? `${Math.floor(session.sessionDurationMin / 60)}h` : ""}
                {session.sessionDurationMin % 60}m
              </span>
            </div>

            {/* Footer Row: Financials */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 ml-[44px]">
              <div className="flex items-center gap-3 text-xs">
                <span className="font-medium text-slate-500" title="Prix unitaire payé">
                  {session.costPerKwh.toFixed(2)} €/kWh
                </span>

                <span
                  className={`font-bold flex items-center gap-1 ${session.savingsEuro >= 0 ? "text-emerald-600" : "text-red-600"}`}
                  title="Gain par rapport à un véhicule thermique"
                >
                  {session.savingsEuro >= 0 ? <PiggyBank className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                  {session.savingsEuro >= 0 ? "Éco." : "Perte"} {formatValue(session.savingsEuro)} €
                  {(() => {
                    const totalCost = session.savingsEuro + session.sessionCostEur;
                    if (totalCost <= 0) return null;
                    const percentage = Math.round((session.savingsEuro / totalCost) * 100);
                    return <span className="ml-1 opacity-75">({percentage}%)</span>;
                  })()}
                </span>
              </div>

              <span className="font-bold text-slate-900 text-sm">{formatValue(session.sessionCostEur)} €</span>
            </div>
          </div>
        ))}

        {recentSessions.length === 0 && <div className="text-center text-slate-400 py-10 italic">Aucune activité récente</div>}
      </div>
    </div>
  );
};
