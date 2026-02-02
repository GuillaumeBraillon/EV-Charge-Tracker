
import React, { useMemo } from 'react';
import { GlobalStats, ComputedSessionStats } from '../../../types';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { PieChart as PieChartIcon } from 'lucide-react';
import { AdviceBox } from '../DashboardShared';

interface EnergyDistributionChartProps {
    stats: GlobalStats;
    recentSessions: ComputedSessionStats[];
}

export const EnergyDistributionChart: React.FC<EnergyDistributionChartProps> = ({ stats, recentSessions }) => {
    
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
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col h-full">
            <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2 mb-4">
                <PieChartIcon className="w-4 h-4 text-slate-400" />
                Répartition Énergétique
            </h3>
            <div className="flex items-center justify-center py-2 flex-1">
                <div className="h-40 w-40 relative">
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                            <Pie data={acDcData} cx="50%" cy="50%" innerRadius={50} outerRadius={70} paddingAngle={5} dataKey="value">
                                {acDcData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={entry.color} strokeWidth={0} />
                                ))}
                            </Pie>
                            <Tooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)', fontSize: '12px' }} formatter={(val: number) => `${val.toFixed(1)} kWh`} />
                        </PieChart>
                    </ResponsiveContainer>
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
    );
};
