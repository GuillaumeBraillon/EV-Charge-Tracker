
import React from 'react';
import { ComputedSessionStats } from '../../types';
import { ArrowRight, Zap, CreditCard, Clock, MapPin, Fuel, TrendingUp, TrendingDown, PiggyBank, BatteryCharging } from 'lucide-react';
import { SessionFilters } from '../../App';

interface RecentActivityProps {
    recentSessions: ComputedSessionStats[];
    onViewHistory?: (filters: SessionFilters) => void;
    onSelectSession: (session: ComputedSessionStats) => void;
}

export const RecentActivity: React.FC<RecentActivityProps> = ({ recentSessions, onViewHistory, onSelectSession }) => {
    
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
                <button onClick={handleViewAllHistory} className="text-xs font-bold text-blue-600 flex items-center gap-1 hover:bg-blue-50 px-2 py-1 rounded transition-colors">
                    Voir tout <ArrowRight className="w-3 h-3" />
                </button>
            </div>
            
            <div className="flex-1 overflow-y-auto pr-1 space-y-3 custom-scrollbar min-h-[400px] max-h-[800px]">
                {recentSessions.slice(0, 8).map(session => (
                    <div 
                        key={session.id} 
                        onClick={() => onSelectSession(session)} 
                        className="group bg-slate-50/50 hover:bg-white border border-slate-100 hover:border-blue-200 p-3 rounded-xl transition-all cursor-pointer hover:shadow-md"
                    >
                        {/* Header Row: Icon + Network/Location + Date */}
                        <div className="flex items-start gap-3 mb-2">
                            <div className={`mt-0.5 p-2 rounded-lg shrink-0 ${session.charger_type === 'DC' ? 'bg-amber-100 text-amber-600' : 'bg-blue-100 text-blue-600'}`}>
                                <Zap className="w-4 h-4 fill-current" />
                            </div>
                            
                            <div className="flex-1 min-w-0">
                                <div className="flex justify-between items-start">
                                    <h4 className="font-bold text-slate-800 text-sm truncate pr-2">{session.network || 'Autre'}</h4>
                                    <span className="text-[10px] font-medium text-slate-400 bg-white border border-slate-100 px-1.5 py-0.5 rounded whitespace-nowrap">
                                        {new Date(session.start_time).toLocaleDateString(undefined, {month: 'short', day: 'numeric'})}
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
                                Énergie {formatValue(session.kwh_recharged)} kWh ({session.percent_end - session.percent_start}%)
                            </span>

                            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium border ${session.charger_type === 'DC' ? 'bg-amber-50 border-amber-100 text-amber-700' : 'bg-blue-50 border-blue-100 text-blue-700'}`}>
                                {session.charger_type} {session.power_kw}kW
                            </span>
                            
                            {session.payment_card && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-white border border-slate-200 text-slate-600">
                                    <CreditCard className="w-3 h-3" /> {session.payment_card}
                                </span>
                            )}
                            
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-white border border-slate-200 text-slate-600">
                                <Clock className="w-3 h-3" /> {Math.floor(session.duration_minutes/60) > 0 ? `${Math.floor(session.duration_minutes/60)}h` : ''}{session.duration_minutes%60}m
                            </span>
                        </div>

                        {/* Footer Row: Financials */}
                        <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 ml-[44px]">
                            <div className="flex items-center gap-3 text-xs">
                                <span className="font-medium text-slate-500" title="Prix unitaire payé">
                                    {session.cost_per_kwh.toFixed(2)} €/kWh
                                </span>
                                
                                <span 
                                    className={`font-bold flex items-center gap-1 ${session.savings_euro >= 0 ? 'text-emerald-600' : 'text-red-600'}`}
                                    title="Gain par rapport à un véhicule thermique"
                                >
                                    {session.savings_euro >= 0 ? <PiggyBank className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                                    {session.savings_euro >= 0 ? 'Éco.' : 'Perte'} {formatValue(session.savings_euro)}€
                                </span>
                            </div>
                            
                            <span className="font-bold text-slate-900 text-sm">
                                {formatValue(session.cost_euro)} €
                            </span>
                        </div>
                    </div>
                ))}
                
                {recentSessions.length === 0 && <div className="text-center text-slate-400 py-10 italic">Aucune activité récente</div>}
            </div>
        </div>
    );
};
