
import React, { useMemo } from 'react';
import { GlobalStats, UserSettings, ComputedSessionStats } from '../../types';
import { Euro, TrendingUp, BatteryCharging, Gauge, Route, Zap } from 'lucide-react';
import { AdviceBox } from './DashboardShared';

interface GlobalStatsCardsProps {
    stats: GlobalStats;
    settings: UserSettings;
    recentSessions: ComputedSessionStats[];
}

export const GlobalStatsCards: React.FC<GlobalStatsCardsProps> = ({ stats, settings, recentSessions }) => {
    
    // --- Kilometric Ratio / Charging Speed Logic ---
    const efficiencyStats = useMemo(() => {
        // Consumption Card Stats
        const estimatedRange = stats.avg_conso_100km > 0 ? (settings.battery_capacity_kwh / stats.avg_conso_100km) * 100 : 0;
        const estimatedRange60 = estimatedRange * 0.6; // 60% range (20-80%)
        const costPer100km = stats.total_distance > 0 ? (stats.total_cost / stats.total_distance) * 100 : 0;

        // Charging Speed Stats (Split AC/DC)
        const calculateSpeedStats = (type: 'AC' | 'DC') => {
            const typeSessions = recentSessions.filter(s => s.charger_type === type);
            const totalKwh = typeSessions.reduce((acc, s) => acc + s.kwh_recharged, 0);
            const totalHours = typeSessions.reduce((acc, s) => acc + (s.duration_minutes / 60), 0);
            
            // Average Power (Real)
            const avgPower = totalHours > 0 ? totalKwh / totalHours : 0;
            
            // Speed km/h based on consumption
            const avgSpeedKmH = stats.avg_conso_100km > 0 ? (avgPower / (stats.avg_conso_100km / 100)) : 0;

            return { avgPower, avgSpeedKmH };
        };

        return {
            estimatedRange,
            estimatedRange60,
            costPer100km,
            ac: calculateSpeedStats('AC'),
            dc: calculateSpeedStats('DC')
        };
    }, [stats, recentSessions, settings]);

    // --- Savings Bar Logic ---
    const savingsBar = useMemo(() => {
        const totalThermal = stats.total_cost + stats.total_savings;
        if (totalThermal <= 0) return { pct: 0, color: 'bg-slate-300', text: '0%' };

        const pct = (stats.total_savings / totalThermal) * 100;
        
        let color = 'bg-slate-300';
        if (pct < 0) color = 'bg-red-500'; // Negative savings (Loss)
        else if (pct < 30) color = 'bg-amber-500'; // Low savings
        else if (pct < 60) color = 'bg-blue-500'; // Moderate
        else color = 'bg-emerald-500'; // High

        const visualPct = Math.max(0, Math.min(100, pct));
        
        return { pct: visualPct, color, text: `${pct.toFixed(0)}%` };
    }, [stats]);

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            
            {/* CARD 1: Gain vs Thermique */}
            <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between relative overflow-hidden group">
            <div className="absolute right-0 top-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
                <Euro className="w-24 h-24 text-emerald-600" />
            </div>
            <div>
                <p className="text-sm font-medium text-slate-500">Gain vs Thermique</p>
                <h3 className={`text-3xl font-bold mt-2 ${stats.total_savings >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                    {stats.total_savings > 0 ? '+' : ''}{stats.total_savings} €
                </h3>
                
                <div className="mt-4">
                    <div className="flex justify-between items-center text-[10px] mb-1">
                        <span className="text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1">
                            <TrendingUp className="w-3 h-3" /> Budget préservé
                        </span>
                        <span className={`font-bold ${savingsBar.pct >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                            {savingsBar.text}
                        </span>
                    </div>
                    <div 
                        className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden relative group/bar"
                        title={`Vous avez économisé ${savingsBar.text} de votre budget carburant théorique.`}
                    >
                        <div 
                            className={`h-full ${savingsBar.color} transition-all duration-500`} 
                            style={{ width: `${savingsBar.pct}%` }}
                        ></div>
                    </div>
                </div>
            </div>
            <AdviceBox text="Comparé au prix d'un véhicule thermique (paramétrable)." color="emerald" />
            </div>

            {/* CARD 2: Coût Total */}
            <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between">
            <div>
                <p className="text-sm font-medium text-slate-500">Coût Total</p>
                <h3 className="text-3xl font-bold text-slate-900 mt-2">{stats.total_cost} €</h3>
            </div>
            <AdviceBox text="Comparez les tarifs des différents réseaux pour optimiser votre coût au kilomètre." color="blue" />
            </div>

            {/* CARD 3: Conso Moyenne */}
            <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between">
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

            {/* CARD 4: Charging Speed (SPLIT AC/DC) */}
            <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between">
            <div>
                <p className="text-sm font-medium text-slate-500 mb-4">Vitesse de récupération</p>
                
                <div className="flex justify-between gap-4">
                    {/* AC Side */}
                    <div className="flex-1 flex flex-col items-center border-r border-slate-100">
                        <div className="flex items-center gap-1.5 text-blue-600 mb-1">
                            <Zap className="w-4 h-4 fill-current" />
                            <span className="text-xs font-bold">AC</span>
                        </div>
                        <h3 className="text-xl font-bold text-slate-800">{efficiencyStats.ac.avgSpeedKmH.toFixed(0)} <span className="text-xs text-slate-400 font-normal">km/h</span></h3>
                        <div className="text-[10px] font-medium text-slate-500 bg-slate-50 px-1.5 py-0.5 rounded mt-1">
                            {efficiencyStats.ac.avgPower.toFixed(1)} kW
                        </div>
                    </div>

                    {/* DC Side */}
                    <div className="flex-1 flex flex-col items-center">
                        <div className="flex items-center gap-1.5 text-amber-500 mb-1">
                            <Zap className="w-4 h-4 fill-current" />
                            <span className="text-xs font-bold">DC</span>
                        </div>
                        <h3 className="text-xl font-bold text-slate-800">{efficiencyStats.dc.avgSpeedKmH.toFixed(0)} <span className="text-xs text-slate-400 font-normal">km/h</span></h3>
                        <div className="text-[10px] font-medium text-slate-500 bg-slate-50 px-1.5 py-0.5 rounded mt-1">
                            {efficiencyStats.dc.avgPower.toFixed(1)} kW
                        </div>
                    </div>
                </div>
            </div>
            <AdviceBox text="Moyenne réelle constatée sur vos sessions passées." color="amber" />
            </div>
        </div>
    );
};
