import React, { useMemo } from "react";
import { GlobalStats } from "../../../types";
import { Euro, TrendingUp } from "lucide-react";
import { AdviceBox } from "../DashboardShared";

interface SavingsCardProps {
  stats: GlobalStats;
}

export const SavingsCard: React.FC<SavingsCardProps> = ({ stats }) => {
  const formatMoney = (val: number) => {
    const absVal = Math.abs(val);
    return absVal % 1 === 0 ? absVal.toFixed(0) : absVal.toFixed(2);
  };

  const savingsBar = useMemo(() => {
    const totalThermal = stats.totalCost + stats.totalSavings;

    if (totalThermal <= 0) return { pct: 0, color: "bg-slate-300", text: "0%" };

    const pct = (stats.totalSavings / totalThermal) * 100;

    let color = "bg-slate-300";
    if (pct < 0) color = "bg-red-500";
    else if (pct < 30) color = "bg-amber-500";
    else if (pct < 60) color = "bg-blue-500";
    else color = "bg-emerald-500";

    const visualPct = Math.max(0, Math.min(100, pct));

    return { pct: visualPct, color, text: `${pct.toFixed(0)}%` };
  }, [stats]);

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between relative overflow-hidden group h-full">
      <div className="absolute right-0 top-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
        <Euro className="w-24 h-24 text-emerald-600" />
      </div>
      <div>
        <p className="text-sm font-medium text-slate-500">Économies carburant</p>
        <h3 className={`text-3xl font-bold mt-2 ${stats.totalSavings >= 0 ? "text-emerald-600" : "text-red-600"}`}>{formatMoney(stats.totalSavings)} €</h3>

        <div className="mt-4">
          <div className="flex justify-between items-center text-[10px] mb-1">
            <span className="text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1">
              <TrendingUp className="w-3 h-3" /> Budget préservé
            </span>
            <span className={`font-bold ${savingsBar.pct >= 0 ? "text-emerald-600" : "text-red-600"}`}>{savingsBar.text}</span>
          </div>
          <div
            className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden relative group/bar"
            title={`Vous avez économisé ${savingsBar.text} de votre budget carburant théorique.`}
          >
            <div className={`h-full ${savingsBar.color} transition-all duration-500`} style={{ width: `${savingsBar.pct}%` }}></div>
          </div>
        </div>

        <div className="mt-3">
          <div className="flex justify-between items-center text-[10px] mb-1">
            <span className="text-slate-500 font-bold uppercase tracking-wider">Moy. par recharge</span>
            <span className={`font-bold ${stats.avgSavingsPct >= 0 ? "text-emerald-600" : "text-red-600"}`}>{stats.avgSavingsPct.toFixed(1)} %</span>
          </div>
          <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden" title="Moyenne simple du % d'économie par session">
            <div
              className={`h-full transition-all duration-500 ${stats.avgSavingsPct < 0 ? "bg-red-500" : stats.avgSavingsPct < 30 ? "bg-amber-500" : stats.avgSavingsPct < 60 ? "bg-blue-500" : "bg-emerald-500"}`}
              style={{ width: `${Math.max(0, Math.min(100, stats.avgSavingsPct))}%` }}
            />
          </div>
        </div>
      </div>
      <AdviceBox text="Comparé au prix d'un véhicule thermique." color="emerald" />
    </div>
  );
};
