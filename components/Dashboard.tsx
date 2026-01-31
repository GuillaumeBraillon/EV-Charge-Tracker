
import React, { useState, useMemo, useEffect } from 'react';
import { ComputedSessionStats, GlobalStats, UserSettings, ChargingNetwork } from '../types';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  AreaChart, Area
} from 'recharts';
import { Euro, TrendingUp, BatteryCharging, Zap, MapPin, Plus, CreditCard, Clock, Wallet, ArrowRight, ExternalLink, Fuel, Loader2, PlayCircle } from 'lucide-react';
import { SessionFilters } from '../App';
import { SessionDetailModal } from './SessionDetailModal';

interface DashboardProps {
  stats: GlobalStats;
  settings: UserSettings;
  recentSessions: ComputedSessionStats[];
  networks: ChargingNetwork[];
  onAddSession: () => void;
  onViewHistory?: (filters: SessionFilters) => void;
  onEditSession: (session: ComputedSessionStats) => void;
  onDeleteSession: (id: string) => void;
  hasActiveDraft?: boolean;
}

export const Dashboard: React.FC<DashboardProps> = ({ stats, settings, recentSessions, networks, onAddSession, onViewHistory, onEditSession, onDeleteSession, hasActiveDraft }) => {
  
  // State for Detail Modal
  const [selectedSession, setSelectedSession] = useState<ComputedSessionStats | null>(null);

  // Prepare data for chart: Last 10 sessions reversed (chronological)
  const chartData = [...recentSessions]
    .slice(0, 10)
    .reverse()
    .map(s => ({
      date: new Date(s.start_time).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }),
      cout: s.cost_euro,
      economie: s.savings_euro > 0 ? s.savings_euro : 0
    }));

  // --- Payment Method Analysis Logic ---
  const [selectedCard, setSelectedCard] = useState<string>('');

  const uniqueCards = useMemo(() => {
    return Array.from(new Set(recentSessions.map(s => s.payment_card).filter(c => c && c.trim() !== ''))).sort();
  }, [recentSessions]);

  // Select first card by default if available and none selected
  useEffect(() => {
    if (!selectedCard && uniqueCards.length > 0) {
      setSelectedCard(uniqueCards[0]);
    }
  }, [uniqueCards, selectedCard]);

  const cardStats = useMemo(() => {
    if (!selectedCard) return null;
    const filtered = recentSessions.filter(s => s.payment_card === selectedCard);
    
    const count = filtered.length;
    const totalCost = filtered.reduce((acc, s) => acc + s.cost_euro, 0);
    const totalKwh = filtered.reduce((acc, s) => acc + s.kwh_recharged, 0);
    const totalDuration = filtered.reduce((acc, s) => acc + s.duration_minutes, 0);
    const totalSavings = filtered.reduce((acc, s) => acc + s.savings_euro, 0);
    
    // Weighted Average for accuracy
    const avgPricePerKwh = totalKwh > 0 ? totalCost / totalKwh : 0;
    const avgDuration = count > 0 ? totalDuration / count : 0;

    return {
      count,
      totalCost,
      totalKwh,
      totalSavings,
      avgPricePerKwh,
      avgDuration,
      // Find top network for this card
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

  const handleViewAllHistory = () => {
      if (onViewHistory) {
          onViewHistory({}); // No filters = See All
      }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      
      {/* Detail Modal */}
      <SessionDetailModal 
          session={selectedSession}
          networks={networks}
          isOpen={!!selectedSession}
          onClose={() => setSelectedSession(null)}
          onEdit={(s) => {
             setSelectedSession(null);
             onEditSession(s);
          }}
          onDelete={(id) => {
              onDeleteSession(id);
              setSelectedSession(null);
          }}
      />

      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
          <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-bold text-slate-800">Tableau de bord</h2>
            <p className="text-slate-500">Vue d'ensemble de vos recharges et économies.</p>
          </div>
          
          <button 
            onClick={onAddSession}
            className="w-full md:w-auto px-6 py-3 bg-blue-600 text-white font-bold rounded-xl shadow-lg shadow-blue-600/20 hover:bg-blue-700 hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-2"
          >
             <Plus className="w-5 h-5" />
             Démarrer une recharge
          </button>
      </div>

      {/* ACTIVE DRAFT CARD */}
      {hasActiveDraft && (
          <div className="bg-gradient-to-r from-blue-500 to-indigo-600 rounded-2xl p-1 shadow-lg animate-in slide-in-from-top-4">
              <div className="bg-white rounded-xl p-4 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                      <div className="bg-blue-100 p-3 rounded-full text-blue-600 animate-pulse">
                          <BatteryCharging className="w-6 h-6" />
                      </div>
                      <div>
                          <h3 className="font-bold text-slate-800 text-lg">Recharge en cours...</h3>
                          <p className="text-sm text-slate-500">Vous avez une session non terminée.</p>
                      </div>
                  </div>
                  <button 
                      onClick={onAddSession}
                      className="px-4 py-2 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 transition-colors flex items-center gap-2 shadow-md shadow-blue-200"
                  >
                      <PlayCircle className="w-5 h-5" />
                      Reprendre
                  </button>
              </div>
          </div>
      )}

      {/* Global Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between relative overflow-hidden group">
          <div className="absolute right-0 top-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
            <Euro className="w-24 h-24 text-emerald-600" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500">Économies Totales</p>
            <h3 className={`text-3xl font-bold mt-2 ${stats.total_savings >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                {stats.total_savings > 0 ? '+' : ''}{stats.total_savings} €
            </h3>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 items-center">
             <div className="flex items-center text-xs text-emerald-700 font-medium bg-emerald-50 w-fit px-2 py-1 rounded-full">
                <TrendingUp className="w-3 h-3 mr-1" />
                vs Thermique
             </div>
             <div className="text-[10px] text-slate-400 flex items-center gap-1" title={`Calculé avec un prix fixe de ${settings.ref_fuel_price}€/L`}>
                <Fuel className="w-3 h-3" />
                Réf: {settings.ref_fuel_price} €/L
             </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between">
          <div>
            <p className="text-sm font-medium text-slate-500">Coût Total</p>
            <h3 className="text-3xl font-bold text-slate-900 mt-2">{stats.total_cost} €</h3>
          </div>
          <div className="mt-4 text-xs text-slate-400">
            Pour {stats.total_distance.toLocaleString()} km
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between">
           <div>
            <p className="text-sm font-medium text-slate-500">Conso. Moyenne</p>
            <h3 className="text-3xl font-bold text-blue-600 mt-2">{stats.avg_conso_100km} <span className="text-lg text-slate-400">kWh/100</span></h3>
          </div>
          <div className="mt-4 text-xs text-slate-400">
            Moyenne estimée
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between">
           <div>
            <p className="text-sm font-medium text-slate-500">Énergie Rechargée</p>
            <h3 className="text-3xl font-bold text-indigo-600 mt-2">{stats.total_kwh} <span className="text-lg text-slate-400">kWh</span></h3>
          </div>
           <div className="mt-4 text-xs text-slate-400">
            {stats.total_sessions} sessions
          </div>
        </div>
      </div>

      {/* Payment Method Analysis Card */}
      {uniqueCards.length > 0 && (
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
                            <span className="text-2xl font-bold text-slate-800">{cardStats.totalCost.toFixed(0)}</span>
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
                            <span className="text-2xl">{cardStats.totalSavings > 0 ? '+' : ''}{cardStats.totalSavings.toFixed(0)}</span>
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
      )}

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Cost vs Savings Chart */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
          <h3 className="text-lg font-semibold text-slate-800 mb-6">Coût vs Économies (10 dernières)</h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 12}} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 12}} />
                <Tooltip 
                  cursor={{fill: '#f8fafc'}}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                />
                <Bar dataKey="cout" name="Coût (€)" fill="#ef4444" radius={[4, 4, 0, 0]} barSize={20} />
                <Bar dataKey="economie" name="Économie (€)" fill="#10b981" radius={[4, 4, 0, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Activity List (Mini) */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-semibold text-slate-800">Dernières recharges</h3>
            <button 
                onClick={handleViewAllHistory}
                className="text-xs font-bold text-blue-600 flex items-center gap-1 hover:bg-blue-50 px-2 py-1 rounded transition-colors"
            >
               Voir tout <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto pr-2 space-y-4 max-h-[250px] custom-scrollbar">
            {recentSessions.slice(0, 5).map(session => (
              <div 
                key={session.id} 
                onClick={() => setSelectedSession(session)}
                className="flex items-center justify-between p-3 rounded-xl hover:bg-slate-50 transition-colors border border-transparent hover:border-slate-100 cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg ${session.charger_type === 'DC' ? 'bg-amber-100 text-amber-600' : 'bg-blue-100 text-blue-600'}`}>
                    <Zap className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-medium text-slate-900 text-sm max-w-[150px] truncate group-hover:text-blue-600 transition-colors">{session.location}</p>
                    <p className="text-xs text-slate-500">{new Date(session.start_time).toLocaleDateString()}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-bold text-slate-900 text-sm">-{session.cost_euro.toFixed(2)} €</p>
                  <p className={`text-xs font-medium ${session.savings_euro >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                      {session.savings_euro > 0 ? '+' : ''}{session.savings_euro.toFixed(2)} €
                  </p>
                </div>
              </div>
            ))}
            {recentSessions.length === 0 && (
              <div className="text-center text-slate-400 py-10">Aucune donnée</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
