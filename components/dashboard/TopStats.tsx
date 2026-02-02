
import React, { useMemo } from 'react';
import { GlobalStats, ComputedSessionStats } from '../../types';
import { Award, CreditCard, ExternalLink, ArrowRight } from 'lucide-react';
import { SessionFilters } from '../../App';

interface TopStatsProps {
    stats: GlobalStats;
    recentSessions: ComputedSessionStats[];
    onViewHistory?: (filters: SessionFilters) => void;
    onFilterNetworks?: (networkName: string) => void;
}

export const TopStats: React.FC<TopStatsProps> = ({ stats, recentSessions, onViewHistory, onFilterNetworks }) => {
    
    // --- Top Networks Logic ---
    const topNetworks = useMemo(() => {
        const map: Record<string, { count: number, kwh: number, cost: number }> = {};
        recentSessions.forEach(s => {
            const net = s.network || 'Autre';
            if (!map[net]) map[net] = { count: 0, kwh: 0, cost: 0 };
            map[net].count += 1;
            map[net].kwh += s.kwh_recharged;
            map[net].cost += s.cost_euro;
        });
        return Object.entries(map)
            .map(([name, data]) => ({ name, ...data }))
            .sort((a, b) => b.kwh - a.kwh) 
            .slice(0, 3); 
    }, [recentSessions]);

    // --- Top Payment Cards Logic ---
    const topCards = useMemo(() => {
        const map: Record<string, { count: number, cost: number }> = {};
        recentSessions.forEach(s => {
            const card = s.payment_card && s.payment_card.trim() !== '' ? s.payment_card : 'Non précisé';
            if (!map[card]) map[card] = { count: 0, cost: 0 };
            map[card].count += 1;
            map[card].cost += s.cost_euro;
        });
        return Object.entries(map)
            .map(([name, data]) => ({ name, ...data }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 3);
    }, [recentSessions]);

    return (
        <div className="flex flex-col gap-6">
            
            {/* Top Networks Usage */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col">
                <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2 mb-4">
                    <Award className="w-4 h-4 text-blue-500" />
                    Réseaux les plus utilisés
                </h3>
                <div className="space-y-4 flex-1">
                    {topNetworks.map((net, idx) => (
                        <div 
                            key={net.name} 
                            onClick={() => { if (onFilterNetworks) onFilterNetworks(net.name); }}
                            className="relative cursor-pointer hover:bg-slate-50 p-1.5 rounded-lg transition-colors group"
                            title="Filtrer les réseaux par nom"
                        >
                            <div className="flex justify-between items-center text-xs mb-1 relative z-10">
                                <span className="font-bold text-slate-700 flex items-center gap-2">
                                    <span className="w-4 h-4 bg-slate-100 rounded-full flex items-center justify-center text-[9px] text-slate-500">{idx + 1}</span>
                                    {net.name}
                                    <ExternalLink className="w-3 h-3 text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                                </span>
                                <div className="flex gap-3">
                                    <span className="text-slate-500">{net.count} recharges</span>
                                    <span className="font-bold text-indigo-600">{net.kwh.toFixed(0)} kWh</span>
                                </div>
                            </div>
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                                <div className="h-full bg-indigo-500 rounded-full opacity-80" style={{ width: `${(net.kwh / stats.total_kwh) * 100}%` }}></div>
                            </div>
                        </div>
                    ))}
                    {topNetworks.length === 0 && <div className="text-xs text-slate-400 italic py-4 text-center">Aucun réseau identifié</div>}
                </div>
            </div>

            {/* Top Payment Cards */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col">
                <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2 mb-4">
                    <CreditCard className="w-4 h-4 text-blue-500" />
                    Top 3 Cartes de Paiement
                </h3>
                <div className="space-y-4 flex-1">
                    {topCards.map((card, idx) => (
                        <div 
                            key={card.name} 
                            onClick={() => onViewHistory && onViewHistory({ payment_card: card.name })}
                            className="relative cursor-pointer hover:bg-slate-50 p-1.5 rounded-lg transition-colors group"
                            title="Voir l'historique de cette carte"
                        >
                            <div className="flex justify-between items-center text-xs mb-1 relative z-10">
                                <span className="font-bold text-slate-700 flex items-center gap-2">
                                    <span className="w-4 h-4 bg-slate-100 rounded-full flex items-center justify-center text-[9px] text-slate-500">{idx + 1}</span>
                                    {card.name}
                                    <ArrowRight className="w-3 h-3 text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                                </span>
                                <div className="flex gap-3">
                                    <span className="text-slate-500">{card.count} recharges</span>
                                    <span className="font-bold text-blue-600">{card.cost.toFixed(0)} €</span>
                                </div>
                            </div>
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                                <div className="h-full bg-blue-500 rounded-full opacity-80" style={{ width: `${stats.total_cost > 0 ? (card.cost / stats.total_cost) * 100 : 0}%` }}></div>
                            </div>
                        </div>
                    ))}
                    {topCards.length === 0 && <div className="text-xs text-slate-400 italic py-2 text-center">Aucune carte utilisée</div>}
                </div>
            </div>

        </div>
    );
};
