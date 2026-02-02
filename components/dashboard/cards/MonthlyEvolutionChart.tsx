
import React, { useMemo } from 'react';
import { ComputedSessionStats } from '../../../types';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { CalendarRange } from 'lucide-react';
import { AdviceBox, CustomBarTooltip } from '../DashboardShared';

interface MonthlyEvolutionChartProps {
    recentSessions: ComputedSessionStats[];
}

export const MonthlyEvolutionChart: React.FC<MonthlyEvolutionChartProps> = ({ recentSessions }) => {
    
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

    return (
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col h-full">
            <h3 className="text-lg font-semibold text-slate-800 mb-6 flex items-center gap-2">
                <CalendarRange className="w-5 h-5 text-indigo-500" />
                Évolution Mensuelle
            </h3>
            {/* Utilisation de style inline pour forcer la hauteur et éviter width(-1) */}
            <div className="w-full h-72 min-w-0" style={{ width: '100%', height: '288px', position: 'relative' }}>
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
    );
};
