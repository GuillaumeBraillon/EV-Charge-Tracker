
import React, { useMemo } from 'react';
import { GlobalStats, ComputedSessionStats } from '../../../types';
import { Zap } from 'lucide-react';
import { AdviceBox } from '../DashboardShared';

interface ChargingSpeedCardProps {
    stats: GlobalStats;
    recentSessions: ComputedSessionStats[];
}

export const ChargingSpeedCard: React.FC<ChargingSpeedCardProps> = ({ stats, recentSessions }) => {
    
    const speedStats = useMemo(() => {
        const calculateSpeedStats = (type: 'AC' | 'DC') => {
            const typeSessions = recentSessions.filter(s => s.charger_type === type);
            const totalKwh = typeSessions.reduce((acc, s) => acc + s.kwh_recharged, 0);
            const totalHours = typeSessions.reduce((acc, s) => acc + (s.duration_minutes / 60), 0);
            
            const avgPower = totalHours > 0 ? totalKwh / totalHours : 0;
            const avgSpeedKmH = stats.avg_conso_100km > 0 ? (avgPower / (stats.avg_conso_100km / 100)) : 0;

            return { avgPower, avgSpeedKmH };
        };

        return {
            ac: calculateSpeedStats('AC'),
            dc: calculateSpeedStats('DC')
        };
    }, [stats, recentSessions]);

    return (
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between h-full">
            <div>
                <p className="text-sm font-medium text-slate-500 mb-4">Vitesse de récupération</p>
                <div className="flex justify-between gap-4">
                    {/* AC Side */}
                    <div className="flex-1 flex flex-col items-center border-r border-slate-100">
                        <div className="flex items-center gap-1.5 text-blue-600 mb-1">
                            <Zap className="w-4 h-4 fill-current" />
                            <span className="text-xs font-bold">AC</span>
                        </div>
                        <h3 className="text-xl font-bold text-slate-800">{speedStats.ac.avgSpeedKmH.toFixed(0)} <span className="text-xs text-slate-400 font-normal">km/h</span></h3>
                        <div className="text-[10px] font-medium text-slate-500 bg-slate-50 px-1.5 py-0.5 rounded mt-1">
                            {speedStats.ac.avgPower.toFixed(1)} kW
                        </div>
                    </div>
                    {/* DC Side */}
                    <div className="flex-1 flex flex-col items-center">
                        <div className="flex items-center gap-1.5 text-amber-500 mb-1">
                            <Zap className="w-4 h-4 fill-current" />
                            <span className="text-xs font-bold">DC</span>
                        </div>
                        <h3 className="text-xl font-bold text-slate-800">{speedStats.dc.avgSpeedKmH.toFixed(0)} <span className="text-xs text-slate-400 font-normal">km/h</span></h3>
                        <div className="text-[10px] font-medium text-slate-500 bg-slate-50 px-1.5 py-0.5 rounded mt-1">
                            {speedStats.dc.avgPower.toFixed(1)} kW
                        </div>
                    </div>
                </div>
            </div>
            <AdviceBox text="Moyenne réelle constatée sur vos sessions passées." color="amber" />
        </div>
    );
};
