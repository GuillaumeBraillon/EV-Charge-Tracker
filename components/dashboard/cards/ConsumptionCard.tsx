
import React, { useMemo } from 'react';
import { GlobalStats, UserSettings } from '../../../types';
import { Gauge, BatteryCharging, Route, Euro } from 'lucide-react';

interface ConsumptionCardProps {
    stats: GlobalStats;
    settings: UserSettings;
}

export const ConsumptionCard: React.FC<ConsumptionCardProps> = ({ stats, settings }) => {
    const efficiencyStats = useMemo(() => {
        const estimatedRange = stats.avg_conso_100km > 0 ? (settings.battery_capacity_kwh / stats.avg_conso_100km) * 100 : 0;
        const estimatedRange60 = estimatedRange * 0.6; // 60% range (20-80%)
        const costPer100km = stats.total_distance > 0 ? (stats.total_cost / stats.total_distance) * 100 : 0;
        return { estimatedRange, estimatedRange60, costPer100km };
    }, [stats, settings]);

    return (
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between h-full">
            <div>
                <div className="flex justify-between items-start">
                    <div>
                        <p className="text-sm font-medium text-slate-500">Conso. Moyenne</p>
                        <h3 className="text-3xl font-bold text-blue-600 mt-2">{stats.avg_conso_100km} <span className="text-lg text-slate-400">kWh/100</span></h3>
                    </div>
                    <div className="bg-blue-50 p-2 rounded-lg text-blue-600">
                        <Gauge className="w-5 h-5" />
                    </div>
                </div>
                
                <div className="mt-4 space-y-3">
                    {/* 100% Range */}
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

                    {/* 20-80% Range */}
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
                        <span className="text-slate-500 flex items-center gap-1"><Euro className="w-3 h-3" /> Coût/100km</span>
                        <span className="font-bold text-slate-800">{efficiencyStats.costPer100km.toFixed(2)} €</span>
                    </div>
                </div>
            </div>
        </div>
    );
};
