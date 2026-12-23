import React, { useMemo } from "react";
import { ComputedSessionStats } from "../../../types";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { CalendarRange } from "lucide-react";

interface MonthlyEvolutionChartProps {
  recentSessions: ComputedSessionStats[];
}

export const MonthlyEvolutionChart: React.FC<MonthlyEvolutionChartProps> = ({ recentSessions }) => {
  const monthlyData = useMemo(() => {
    const data = new Map<string, { name: string; cost: number; savings: number; sortKey: number }>();

    recentSessions.forEach((s) => {
      const date = new Date(s.startTime);
      const key = `${date.getFullYear()}-${date.getMonth()}`;
      const label = date.toLocaleDateString("fr-FR", { month: "short", year: "2-digit" });

      if (!data.has(key)) {
        data.set(key, { name: label, cost: 0, savings: 0, sortKey: date.getTime() });
      }

      const entry = data.get(key)!;
      // Abonnement inclus : dépenses + économies = coût thermique équivalent
      entry.cost += s.sessionCostEur + (s.subscriptionCostShare ?? 0);
      entry.savings += s.savingsEuro;
    });

    return Array.from(data.values()).sort((a, b) => a.sortKey - b.sortKey);
  }, [recentSessions]);

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col h-full overflow-hidden max-w-full">
      <h3 className="text-lg font-semibold text-slate-800 mb-6 flex items-center gap-2">
        <CalendarRange className="w-5 h-5 text-indigo-500" />
        Dépenses et économies par mois
      </h3>

      <div className="w-full h-72 min-w-0">
        <ResponsiveContainer width="100%" height={288} minWidth={0}>
          <BarChart data={monthlyData} margin={{ top: 5, right: 12, left: 8, bottom: 0 }} barGap={4}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 12 }} dy={10} />
            <YAxis axisLine={false} tickLine={false} width={56} tick={{ fill: "#64748b", fontSize: 11 }} tickFormatter={(value: number) => `${value} €`} />
            <Tooltip
              cursor={{ fill: "#f8fafc", opacity: 0.5 }}
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null;

                const cost = Number(payload.find((entry) => entry.dataKey === "cost")?.value ?? 0);
                const savings = Number(payload.find((entry) => entry.dataKey === "savings")?.value ?? 0);
                const thermalCost = cost + savings;
                const savingsPercentage = thermalCost > 0 ? (savings / thermalCost) * 100 : null;

                return (
                  <div className="bg-white p-3 border border-slate-200 shadow-xl rounded-xl text-xs z-50">
                    <p className="font-bold text-slate-800 mb-2 border-b border-slate-100 pb-1">{label}</p>
                    <div className="mb-1 text-orange-500">Dépenses (abonnement inclus) : {cost.toFixed(2)} €</div>
                    <div className="mb-1 text-emerald-600">Économies vs thermique : {savings.toFixed(2)} €</div>
                    <div className="font-semibold text-slate-700">
                      Part économisée : {savingsPercentage === null ? "—" : `${savingsPercentage.toFixed(1)} %`}
                    </div>
                  </div>
                );
              }}
            />
            <Legend iconType="circle" />
            <Bar dataKey="cost" name="Dépenses (abonnement inclus)" fill="#f97316" radius={[4, 4, 0, 0]} />
            <Bar dataKey="savings" name="Économies vs thermique" fill="#10b981" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
