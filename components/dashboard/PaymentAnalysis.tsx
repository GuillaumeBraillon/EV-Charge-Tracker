
import React, { useState, useMemo, useEffect } from 'react';
import { ComputedSessionStats } from '../../types';
import { Wallet, CreditCard, ExternalLink, MapPin } from 'lucide-react';
import { SessionFilters } from '../../App';

interface PaymentAnalysisProps {
    recentSessions: ComputedSessionStats[];
    onViewHistory?: (filters: SessionFilters) => void;
}

export const PaymentAnalysis: React.FC<PaymentAnalysisProps> = ({ recentSessions, onViewHistory }) => {
    
    // --- Payment Method Analysis Logic (Dropdown) ---
    const [selectedCard, setSelectedCard] = useState<string>('');
    
    const uniqueCards = useMemo(() => {
        return Array.from(new Set(recentSessions.map(s => s.payment_card).filter(c => c && c.trim() !== ''))).sort();
    }, [recentSessions]);

    useEffect(() => {
        if (!selectedCard && uniqueCards.length > 0) {
            setSelectedCard(uniqueCards[0]);
        }
    }, [uniqueCards, selectedCard]);

    const formatMoney = (val: number) => {
        const absVal = Math.abs(val);
        return absVal % 1 === 0 ? absVal.toFixed(0) : absVal.toFixed(2);
    };

    const cardStats = useMemo(() => {
        if (!selectedCard) return null;
        const filtered = recentSessions.filter(s => s.payment_card === selectedCard);
        
        const count = filtered.length;
        const totalCost = filtered.reduce((acc, s) => acc + s.cost_euro, 0);
        const totalKwh = filtered.reduce((acc, s) => acc + s.kwh_recharged, 0);
        const totalDuration = filtered.reduce((acc, s) => acc + s.duration_minutes, 0);
        const totalSavings = filtered.reduce((acc, s) => acc + s.savings_euro, 0);
        
        const avgPricePerKwh = totalKwh > 0 ? totalCost / totalKwh : 0;
        const avgDuration = count > 0 ? totalDuration / count : 0;

        return {
            count,
            totalCost,
            totalKwh,
            totalSavings,
            avgPricePerKwh,
            avgDuration,
            topNetwork: filtered.length > 0 ? 
                Object.entries(filtered.reduce((acc, s) => { acc[s.network] = (acc[s.network]||0)+1; return acc; }, {} as Record<string, number>))
                .sort((a,b) => Number(b[1]) - Number(a[1]))[0][0] : '-'
        };
    }, [selectedCard, recentSessions]);

    const handleGoToHistory = () => {
        if (onViewHistory && selectedCard) {
            onViewHistory({ payment_card: selectedCard });
        }
    };

    if (uniqueCards.length === 0) return null;

    return (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row justify-between items-center gap-4">
                <div className="flex items-center gap-2">
                    <div className="bg-white p-2 rounded-lg border border-slate-200 text-blue-600 shadow-sm">
                        <Wallet className="w-5 h-5" />
                    </div>
                    <div>
                        <h3 className="font-bold text-slate-800 text-sm">Analyse par abonnement</h3>
                        <p className="text-xs text-slate-500">Statistiques filtrées par moyen de paiement</p>
                    </div>
                </div>
                <div className="relative w-full sm:w-64">
                    <select 
                        value={selectedCard}
                        onChange={(e) => setSelectedCard(e.target.value)}
                        className="w-full appearance-none pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 shadow-sm"
                    >
                        {uniqueCards.map(c => (
                            <option key={c} value={c}>{c}</option>
                        ))}
                    </select>
                    <CreditCard className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
            </div>

            {cardStats && (
                <div className="p-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-6 relative">
                    <div className="space-y-1">
                        <span className="text-[10px] uppercase font-bold text-slate-400">Utilisation</span>
                        <div className="flex items-baseline gap-2">
                            <span className="text-2xl font-bold text-slate-800">{cardStats.count}</span>
                            {onViewHistory && (
                                <button 
                                    onClick={handleGoToHistory}
                                    className="p-1 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                                    title={`Voir les ${cardStats.count} recharges`}
                                >
                                    <ExternalLink className="w-3 h-3" />
                                </button>
                            )}
                        </div>
                    </div>
                    
                    <div className="space-y-1">
                        <span className="text-[10px] uppercase font-bold text-slate-400">Coût Moyen</span>
                        <div className="flex items-baseline gap-1">
                            <span className="text-2xl font-bold text-blue-600">{cardStats.avgPricePerKwh.toFixed(2)}</span>
                            <span className="text-xs text-slate-500 font-medium">€/kWh</span>
                        </div>
                    </div>

                    <div className="space-y-1">
                        <span className="text-[10px] uppercase font-bold text-slate-400">Dépense Totale</span>
                        <div className="flex items-baseline gap-1">
                            <span className="text-2xl font-bold text-slate-800">{formatMoney(cardStats.totalCost)}</span>
                            <span className="text-xs text-slate-500 font-medium">€</span>
                        </div>
                    </div>

                        <div className="space-y-1">
                            <span className="text-[10px] uppercase font-bold text-slate-400">Énergie</span>
                            <div className="flex items-baseline gap-1">
                            <span className="text-2xl font-bold text-slate-800">{cardStats.totalKwh.toFixed(0)}</span>
                            <span className="text-xs text-slate-500 font-medium">kWh</span>
                        </div>
                    </div>

                        <div className="space-y-1">
                        <span className="text-[10px] uppercase font-bold text-slate-400">Rentabilité</span>
                            <div className={`flex items-baseline gap-1 font-bold ${cardStats.totalSavings >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                            <span className="text-2xl">{formatMoney(cardStats.totalSavings)}</span>
                            <span className="text-xs font-medium opacity-80">€</span>
                        </div>
                    </div>

                        <div className="space-y-1 hidden sm:block">
                        <span className="text-[10px] uppercase font-bold text-slate-400">Réseau favori</span>
                            <div className="flex items-center gap-1 font-semibold text-slate-700 mt-1 truncate" title={cardStats.topNetwork}>
                            <MapPin className="w-3 h-3 text-slate-400" />
                            {cardStats.topNetwork}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
