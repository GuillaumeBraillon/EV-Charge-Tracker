import React, { useEffect, useMemo, useState } from "react";
import { ComputedSessionStats, UserSettings } from "../../../types";
import { Euro, TrendingUp, CalendarRange, Gauge, BatteryCharging, Route } from "lucide-react";
import { computeGlobalStats } from "../../../services/sessionCalculations";
import { formatMoney } from "../../../services/format";

interface BudgetPeriodCardProps {
  recentSessions: ComputedSessionStats[];
  settings: UserSettings;
}

type PeriodMode = "all" | "year" | "month" | "rolling";

type RollingPeriodKey = "30d" | "90d" | "12m";

const rollingOptions: Array<{ key: RollingPeriodKey; label: string }> = [
  { key: "30d", label: "30 derniers jours" },
  { key: "90d", label: "90 derniers jours" },
  { key: "12m", label: "12 derniers mois" },
];

export const BudgetPeriodCard: React.FC<BudgetPeriodCardProps> = ({ recentSessions, settings }) => {
  const sortedSessions = useMemo(
    () => [...recentSessions].sort((left, right) => new Date(right.startTime).getTime() - new Date(left.startTime).getTime()),
    [recentSessions]
  );

  const yearOptions = useMemo(() => {
    return Array.from(new Set(sortedSessions.map((session) => new Date(session.startTime).getFullYear()))).sort((left, right) => right - left);
  }, [sortedSessions]);

  const monthOptions = useMemo(() => {
    return Array.from(
      new Map(
        sortedSessions.map((session) => {
          const date = new Date(session.startTime);
          const year = date.getFullYear();
          const month = date.getMonth();
          const key = `${year}-${String(month + 1).padStart(2, "0")}`;
          const label = date.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
          return [key, { key, label }];
        })
      ).entries()
    ).map(([, value]) => value);
  }, [sortedSessions]);

  const [periodMode, setPeriodMode] = useState<PeriodMode>("all");
  const [selectedYear, setSelectedYear] = useState<string>(yearOptions[0] != null ? String(yearOptions[0]) : "");
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(monthOptions[0]?.key ?? "");
  const [selectedRollingKey, setSelectedRollingKey] = useState<RollingPeriodKey>("12m");

  useEffect(() => {
    if (yearOptions.length > 0 && !yearOptions.some((year) => String(year) === selectedYear)) {
      setSelectedYear(String(yearOptions[0]));
    }
  }, [selectedYear, yearOptions]);

  useEffect(() => {
    if (monthOptions.length > 0 && !monthOptions.some((month) => month.key === selectedMonthKey)) {
      setSelectedMonthKey(monthOptions[0].key);
    }
  }, [monthOptions, selectedMonthKey]);

  const filteredSessions = useMemo(() => {
    if (periodMode === "all") {
      return sortedSessions;
    }

    if (periodMode === "rolling") {
      const durationMs =
        selectedRollingKey === "30d" ? 30 * 24 * 60 * 60 * 1000 : selectedRollingKey === "90d" ? 90 * 24 * 60 * 60 * 1000 : 365 * 24 * 60 * 60 * 1000;
      const minTime = Date.now() - durationMs;
      return sortedSessions.filter((session) => new Date(session.startTime).getTime() >= minTime);
    }

    if (periodMode === "year") {
      const targetYear = Number(selectedYear);
      return sortedSessions.filter((session) => new Date(session.startTime).getFullYear() === targetYear);
    }

    return sortedSessions.filter((session) => {
      const date = new Date(session.startTime);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      return key === selectedMonthKey;
    });
  }, [periodMode, selectedMonthKey, selectedRollingKey, selectedYear, sortedSessions]);

  const scopedStats = useMemo(() => computeGlobalStats(filteredSessions), [filteredSessions]);

  const periodLabel = useMemo(() => {
    if (periodMode === "all") return "depuis le début";
    if (periodMode === "rolling") return rollingOptions.find((option) => option.key === selectedRollingKey)?.label ?? "Période glissante";
    if (periodMode === "year") return selectedYear || "Aucune année";
    return monthOptions.find((month) => month.key === selectedMonthKey)?.label ?? "Aucun mois";
  }, [monthOptions, periodMode, selectedMonthKey, selectedRollingKey, selectedYear]);

  // Dépense réelle : recharges et parts d'abonnement, comme dans le calcul des économies
  const totalSpent = scopedStats.totalCost + scopedStats.totalSubscriptionCost;

  const savingsBar = useMemo(() => {
    const totalThermal = scopedStats.totalThermalCost;
    if (totalThermal <= 0) return { pct: 0, color: "bg-slate-300", text: "0%" };

    const pct = (scopedStats.totalSavings / totalThermal) * 100;
    let color = "bg-slate-300";
    if (pct < 0) color = "bg-red-500";
    else if (pct < 30) color = "bg-amber-500";
    else if (pct < 60) color = "bg-blue-500";
    else color = "bg-emerald-500";

    return {
      pct: Math.max(0, Math.min(100, pct)),
      color,
      text: `${pct.toFixed(0)}%`,
    };
  }, [scopedStats]);

  const efficiencyStats = useMemo(() => {
    const estimatedRange = scopedStats.avgConso100km > 0 ? (settings.batteryCapacityKwh / scopedStats.avgConso100km) * 100 : 0;
    const estimatedRange60 = estimatedRange * 0.6;
    const costPer100km = scopedStats.totalDistance > 0 ? (totalSpent / scopedStats.totalDistance) * 100 : 0;
    return { estimatedRange, estimatedRange60, costPer100km };
  }, [scopedStats, settings, totalSpent]);

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col gap-5 h-full relative overflow-hidden">
      <div className="absolute right-0 top-0 p-4 opacity-5">
        <Euro className="w-24 h-24 text-blue-700" />
      </div>

      <div className="flex items-start justify-between gap-4 flex-wrap relative z-10">
        <div>
          <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
            <CalendarRange className="w-5 h-5 text-blue-600" />
            Budget & Économies
          </h3>
          <p className="text-sm text-slate-500 mt-1">Vue dynamique depuis le début, par année, par mois ou sur période glissante.</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-2 bg-slate-50 p-1 rounded-xl border border-slate-200">
            {(["all", "year", "month", "rolling"] as PeriodMode[]).map((mode) => {
              const isActive = mode === periodMode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPeriodMode(mode)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${isActive ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-white"}`}
                >
                  {mode === "all" ? "Tout" : mode === "year" ? "Année" : mode === "month" ? "Mois" : "Glissant"}
                </button>
              );
            })}
          </div>

          {periodMode !== "all" && (
            <select
              value={periodMode === "year" ? selectedYear : periodMode === "month" ? selectedMonthKey : selectedRollingKey}
              onChange={(event) => {
                if (periodMode === "year") setSelectedYear(event.target.value);
                else if (periodMode === "month") setSelectedMonthKey(event.target.value);
                else setSelectedRollingKey(event.target.value as RollingPeriodKey);
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-700 font-medium"
            >
              {(periodMode === "year"
                ? yearOptions.map((year) => ({ value: String(year), label: String(year) }))
                : periodMode === "month"
                  ? monthOptions.map((month) => ({ value: month.key, label: month.label }))
                  : rollingOptions.map((option) => ({ value: option.key, label: option.label }))
              ).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 relative z-10">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
          <p className="text-sm font-medium text-slate-500">Coût total</p>
          <h4 className="text-3xl font-bold text-slate-900 mt-2">{formatMoney(totalSpent)} €</h4>
          {scopedStats.totalSubscriptionCost > 0 && (
            <div className="mt-1 text-xs font-medium text-purple-700">dont {formatMoney(scopedStats.totalSubscriptionCost)} € d'abonnement</div>
          )}
          <div className="mt-3 text-xs text-slate-500">
            {filteredSessions.length} recharge{filteredSessions.length > 1 ? "s" : ""} {periodMode === "all" ? periodLabel : `sur ${periodLabel}`}
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5">
          <p className="text-sm font-medium text-emerald-700">Économies carburant</p>
          <h4 className={`text-3xl font-bold mt-2 ${scopedStats.totalSavings >= 0 ? "text-emerald-700" : "text-red-600"}`}>
            {formatMoney(scopedStats.totalSavings)} €
          </h4>
          <div className="mt-4">
            <div className="flex justify-between items-center text-[10px] mb-1">
              <span className="text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1">
                <TrendingUp className="w-3 h-3" /> Budget préservé
              </span>
              <span className={`font-bold ${scopedStats.totalSavings >= 0 ? "text-emerald-600" : "text-red-600"}`}>{savingsBar.text}</span>
            </div>
            <div
              className="w-full bg-white h-1.5 rounded-full overflow-hidden"
              title={`Vous avez économisé ${savingsBar.text} de votre budget carburant théorique.`}
            >
              <div className={`h-full ${savingsBar.color} transition-all duration-500`} style={{ width: `${savingsBar.pct}%` }}></div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 relative z-10">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm font-medium text-slate-500">Conso. moyenne</p>
              <h4 className="text-3xl font-bold text-blue-600 mt-2">
                {scopedStats.avgConso100km} <span className="text-lg text-slate-400">kWh/100</span>
              </h4>
            </div>
            <div className="bg-blue-50 p-2 rounded-lg text-blue-600">
              <Gauge className="w-5 h-5" />
            </div>
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <div className="flex justify-between items-center text-[10px] mb-1">
                <span className="text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1">
                  <BatteryCharging className="w-3 h-3" /> Autonomie 100%
                </span>
                <span className="font-bold text-slate-800">{efficiencyStats.estimatedRange.toFixed(0)} km</span>
              </div>
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                <div className="h-full bg-blue-500 w-full"></div>
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center text-[10px] mb-1">
                <span className="text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1">
                  <Route className="w-3 h-3" /> Plage 20-80%
                </span>
                <span className="font-bold text-slate-800">{efficiencyStats.estimatedRange60.toFixed(0)} km</span>
              </div>
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden relative">
                <div className="absolute left-[20%] w-[60%] h-full bg-indigo-500"></div>
              </div>
            </div>

            <div className="flex justify-between items-center text-xs pt-1 border-t border-slate-50">
              <span className="text-slate-500 flex items-center gap-1">
                <Euro className="w-3 h-3" /> Coût/100km
              </span>
              <span className="font-bold text-slate-800">{efficiencyStats.costPer100km.toFixed(2)} €</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 xl:grid-cols-1 gap-3">
          <div className="rounded-xl border border-slate-200 px-4 py-3 bg-white">
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Moy. par recharge</div>
            <div className={`text-lg font-bold mt-1 ${scopedStats.avgSavingsPct >= 0 ? "text-emerald-600" : "text-red-600"}`}>
              {scopedStats.avgSavingsPct.toFixed(1)} %
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 px-4 py-3 bg-white">
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Distance</div>
            <div className="text-lg font-bold mt-1 text-slate-800">{scopedStats.totalDistance.toFixed(0)} km</div>
          </div>
          <div className="rounded-xl border border-slate-200 px-4 py-3 bg-white">
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Énergie</div>
            <div className="text-lg font-bold mt-1 text-slate-800">{scopedStats.totalKwh.toFixed(1)} kWh</div>
          </div>
        </div>
      </div>
    </div>
  );
};
