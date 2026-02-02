
import React, { useMemo } from 'react';
import { GlobalStats, ComputedSessionStats } from '../../types';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, Legend
} from 'recharts';
import { CalendarRange, PieChart as PieChartIcon } from 'lucide-react';
import { AdviceBox, CustomBarTooltip } from './DashboardShared';

interface MonthlyChartsProps {
    stats: GlobalStats;
    recentSessions: ComputedSessionStats[];
}

export const MonthlyCharts: React.FC<MonthlyChartsProps> = ({ stats, recentSessions }) => {
    
    // --- Monthly Evolution Logic ---
    const monthlyData = useMemo(() => {
        const data = new Map<string, { name: string, cost: number, savings: number, sortKey: number }>();
        
        recentSessions.forEach(s => {
            const date = new Date(s.start_time);
            const key = `${date.getFullYear()}-${date.getMonth()}`;
            const label = date.toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' }); 
            
            if (!data.has(key)) {
                data.set(key, { name: label, cost: 0, savings: 0, sortKey: date.getTime() });
            }
            
            const entry = data.get(key)!;
            entry.cost += s.cost_euro;
            entry.savings += s.savings_euro;
        });

        return Array.from(data.values()).sort((a, b) => a.sortKey - b.sortKey);
    }, [recentSessions]);

    // --- AC/DC Distribution Logic ---
    const acDcData = useMemo(() => {
        let ac = 0;
        let dc = 0;
        recentSessions.forEach(s => {
            if (s.charger_type === 'AC') ac += s.kwh_recharged;
            else dc += s.kwh_recharged;
        });
        const data = [];
        if (ac > 0) data.push({ name: 'AC (Lent)', value: ac, color: '#3b82f6' }); 
        if (dc > 0) data.push({ name: 'DC (Rapide)', value: dc, color: '#f59e0b' }); 
        return data;
    }, [recentSessions]);

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* Monthly Evolution Chart */}
            <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm lg:col-span-2">
                <h3 className="text-lg font-semibold text-slate-800 mb-6 flex items-center gap-2">
                    <CalendarRange className="w-5 h-5 text-indigo-500" />
                    Évolution Mensuelle
                </h3>
                <div className="w-full h-64 min-w-0" style={{ width: '100%', height: '256px', position: 'relative' }}>
                    <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyData} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 12}} dy={10} />
                        <YAxis yAxisId="left" orientation="left" axisLine={false} tickLine={false} tick={{fill: '#ef4444', fontSize: 12}} />
                        <YAxis yAxisId="right" orientation="right" axisLine={false} tickLine={false} tick={{fill: '#10b981', fontSize: 12}} />
                        <Tooltip cursor={{fill: '#f8fafc', opacity: 0.5}} content={<CustomBarTooltip />} />
                        <Legend iconType="circle" />
                        <Bar yAxisId="left" dataKey="cost" name="Dépenses (€)" fill="#ef4444" radius={[4, 4, 0, 0]} barSize={20} />
                        <Bar yAxisId="right" dataKey="savings" name="Économies (€)" fill="#10b981" radius={[4, 4, 0, 0]} barSize={20} />
                    </BarChart>
                    </ResponsiveContainer>
                </div>
                <AdviceBox text="L'hiver, la consommation augmente et l'autonomie baisse, ce qui peut réduire vos économies mensuelles." color="blue" />
            </div>

            {/* AC/DC Split */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col">
                <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2 mb-4">
                    <PieChartIcon className="w-4 h-4 text-slate-400" />
                    Répartition Énergétique
                </h3>
                <div className="flex items-center justify-center py-2 flex-1">
                    <div className="h-40 w-40 relative min-w-0 flex items-center justify-center">
                         {/* Utilisation directe de PieChart avec dimensions fixes */}
                        <PieChart width={160} height={160}>
                            <Pie data={acDcData} cx="50%" cy="50%" innerRadius={50} outerRadius={70} paddingAngle={5} dataKey="value">
                                {acDcData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={entry.color} strokeWidth={0} />
                                ))}
                            </Pie>
                            <Tooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)', fontSize: '12px' }} formatter={(val: number) => `${val.toFixed(1)} kWh`} />
                        </PieChart>
                    </div>
                </div>
                <div className="flex justify-center gap-4 text-xs mb-2">
                    {acDcData.map((d) => (
                        <div key={d.name} className="flex items-center gap-1.5">
                            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: d.color }}></div>
                            <span className="text-slate-600 font-medium">{d.name}</span>
                            <span className="font-bold text-slate-800">{((d.value / stats.total_kwh) * 100).toFixed(0)}%</span>
                        </div>
                    ))}
                </div>
                <AdviceBox text="Privilégiez la charge lente (AC) au quotidien pour préserver la santé de votre batterie." color="amber" />
            </div>
        </div>
    );
};
