
import React from 'react';
import { ComputedSessionStats, ChargingNetwork } from '../../types';
import { NetworkService } from '../../services/networkService';
import { Copy, CreditCard, Zap, Battery, Gauge, Clock, Fuel, PiggyBank, TrendingDown, Info } from 'lucide-react';

interface SessionCardProps {
    session: ComputedSessionStats;
    networks: ChargingNetwork[];
    onSelect: (session: ComputedSessionStats) => void;
    onDuplicate?: (e: React.MouseEvent, session: ComputedSessionStats) => void;
}

export const SessionCard: React.FC<SessionCardProps> = ({ session, networks, onSelect, onDuplicate }) => {
    
    const formatMoney = (val: number) => {
        const absVal = Math.abs(val);
        return absVal % 1 === 0 ? absVal.toFixed(0) : absVal.toFixed(2);
    };

    // --- Calculate Theoretical Network Price on the fly ---
    let networkPrice: number | null = null;
    if (networks && session.network) {
        const sessionName = session.network.trim().toLowerCase();
        
        // 1. Filtrer candidats (Nom + Type)
        const candidates = networks.filter(n => 
            n.name.toLowerCase() === sessionName && 
            n.charger_type === session.charger_type
        );

        // 2. Trouver le plus proche en puissance
        let matchedNetwork = null;
        if (candidates.length > 0) {
            matchedNetwork = candidates.sort((a, b) => 
                Math.abs(a.power_kw - session.power_kw) - Math.abs(b.power_kw - session.power_kw)
            )[0];
        } else {
            matchedNetwork = networks.find(n => n.name.toLowerCase() === sessionName);
        }

        if (matchedNetwork) {
            const sim = NetworkService.simulatePrice(
                matchedNetwork,
                session.kwh_recharged,
                session.duration_minutes,
                session.start_time,
                session.payment_card
            );
            
            const kwh = parseFloat(session.kwh_recharged as any);
            
            if (kwh > 0) {
                networkPrice = sim.cost / kwh;
            } else if (sim.cost === 0) {
                networkPrice = 0; 
            }
        }
    }

    return (
        <div 
            onClick={() => onSelect(session)} 
            className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 relative group active:scale-[0.98] transition-all hover:shadow-md cursor-pointer flex flex-col justify-between"
        >
            
            {/* Top Row: Location & Actions */}
            <div className="flex justify-between items-start mb-3">
                <div className="overflow-hidden pr-8">
                    <h3 className="font-bold text-slate-900 truncate" title={session.location}>{session.location}</h3>
                    <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                        {new Date(session.start_time).toLocaleDateString()} <span className="opacity-50">•</span> {new Date(session.start_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                    </p>
                </div>
                
                {/* DUPLICATE action */}
                <div className="absolute top-4 right-4 z-10">
                    {onDuplicate && (
                        <button 
                            onClick={(e) => onDuplicate(e, session)}
                            className="p-1.5 text-slate-300 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                            title="Dupliquer"
                        >
                            <Copy className="w-4 h-4" />
                        </button>
                    )}
                </div>
            </div>
            
            {/* Badges Row */}
            <div className="flex flex-wrap gap-2 mb-4">
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${session.charger_type === 'DC' ? 'bg-amber-50 text-amber-700 border-amber-100' : 'bg-blue-50 text-blue-700 border-blue-100'}`}>
                    {session.charger_type} {session.power_kw}kW
                </span>
                <span className="bg-slate-50 border border-slate-100 text-slate-600 px-2 py-0.5 rounded text-[10px] font-semibold">
                    {session.network || 'Autre'}
                </span>
                {session.payment_card && (
                    <span className="bg-slate-50 border border-slate-100 text-slate-500 px-2 py-0.5 rounded text-[10px] font-medium flex items-center gap-1">
                        <CreditCard className="w-3 h-3" /> {session.payment_card}
                    </span>
                )}
            </div>

            {/* Split Content: Energy vs Cost */}
            <div className="grid grid-cols-2 gap-4 border-t border-slate-50 pt-3 mt-auto">
                {/* Left: Compact Energy */}
                <div className="flex flex-col justify-center gap-1">
                    <div className="flex items-center gap-1.5">
                        <Zap className="w-4 h-4 text-amber-500 fill-current" />
                        <span className="font-bold text-slate-700 text-sm">{session.kwh_recharged} kWh</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-400 pl-0.5">
                        <Battery className="w-3.5 h-3.5" />
                        <span>{session.percent_start}% → {session.percent_end}%</span>
                    </div>
                </div>

                {/* Right: Cost & Unit Price */}
                <div className="text-right">
                    <div className="font-bold text-lg text-slate-900">{formatMoney(session.cost_euro)} €</div>
                    <div className="flex flex-col items-end gap-1 mt-0.5">
                        <div className="text-[10px] font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded" title="Tarif unitaire réellement payé">
                            Payé {session.cost_per_kwh > 0 ? `${session.cost_per_kwh.toFixed(2)}` : '0'} €/kWh
                        </div>
                        {networkPrice !== null && (
                                <div className={`text-[10px] flex items-center gap-1 ${Math.abs(networkPrice - session.cost_per_kwh) > 0.02 ? 'text-amber-600 font-bold' : 'text-slate-400'}`} title="Tarif officiel du réseau (simulé)">
                                <Info className="w-3 h-3" /> Réseau {networkPrice.toFixed(2)} €/kWh
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Footer: Savings & Stats */}
            <div className="mt-3 bg-slate-50/50 rounded-lg p-2 flex flex-wrap gap-2 items-center justify-between text-xs border border-slate-100">
                <div className="flex items-center gap-3 text-slate-500">
                    <span className="flex items-center gap-1"><Gauge className="w-3 h-3" /> {session.mileage_km} km</span>
                    <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {session.duration_minutes} min</span>
                </div>
                
                <div className="flex items-center gap-2">
                    {/* Thermal Price */}
                    <div className="flex items-center gap-1 text-slate-400 bg-white border border-slate-200 px-1.5 py-0.5 rounded shadow-sm" title="Prix référence carburant">
                        <Fuel className="w-3 h-3" />
                        <span>{session.thermal_price_snapshot?.toFixed(3)} €/L</span>
                    </div>
                    
                    {/* Compact Savings */}
                    <div 
                        className={`flex items-center gap-1 px-1.5 py-0.5 rounded border ${session.savings_euro >= 0 ? 'bg-emerald-100 border-emerald-200 text-emerald-700' : 'bg-red-100 border-red-200 text-red-700'}`} 
                        title={`Comparé au thermique`}
                    >
                        {session.savings_euro >= 0 ? <PiggyBank className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                        <span className="font-bold">
                            {session.savings_euro >= 0 ? 'Éco.' : 'Perte'} {formatMoney(session.savings_euro)} €
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
};
