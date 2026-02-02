
import React, { useState, useMemo } from 'react';
import { ComputedSessionStats, ChargingNetwork } from '../types';
import { ConfirmModal } from './ConfirmModal';
import { SessionDetailModal } from './SessionDetailModal';
import { SessionService } from '../services/sessionService';
import { NetworkService } from '../services/networkService';
import { MapPin, Calendar, Gauge, Battery, CreditCard, Clock, Zap, Edit2, Trash2, Filter, X, ChevronDown, ListFilter, Copy, ArrowUpDown, ArrowUp, ArrowDown, Fuel, History, AlertCircle, RefreshCw, AlertTriangle, TrendingUp, TrendingDown, Info, PiggyBank } from 'lucide-react';

export interface SessionFilters {
  network?: string;
  charger_type?: 'AC' | 'DC';
  power_kw?: number;
  payment_card?: string;
}

type SortKey = 'date' | 'cost' | 'kwh' | 'location';
type SortDirection = 'asc' | 'desc';

interface SessionListProps {
  sessions: ComputedSessionStats[];
  networks: ChargingNetwork[];
  onEdit: (session: ComputedSessionStats) => void;
  onDuplicate?: (session: ComputedSessionStats) => void;
  onDelete: (id: string) => void;
  filters?: SessionFilters;
  onFilterChange?: (filters: SessionFilters) => void;
  onClearFilters?: () => void;
  onRefresh?: () => Promise<void>;
}

export const SessionList: React.FC<SessionListProps> = ({ sessions, networks, onEdit, onDuplicate, onDelete, filters = {} as SessionFilters, onFilterChange, onClearFilters, onRefresh }) => {
  const [selectedSession, setSelectedSession] = useState<ComputedSessionStats | null>(null); // State for Read-Only Modal
  
  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false);
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
  const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: SortDirection }>({ key: 'date', direction: 'desc' });
  
  const handleDuplicateRequest = (e: React.MouseEvent, session: ComputedSessionStats) => {
      e.stopPropagation();
      if(onDuplicate) onDuplicate(session);
  };

  // --- FILTERING LOGIC ---
  const hasActiveFilters = Object.keys(filters).length > 0;
  
  const filteredSessions = sessions.filter(s => {
      if (filters.network && s.network.trim().toLowerCase() !== filters.network.trim().toLowerCase()) return false;
      if (filters.charger_type && s.charger_type !== filters.charger_type) return false;
      if (filters.power_kw && Math.abs(s.power_kw - filters.power_kw) > 1) return false;
      if (filters.payment_card && s.payment_card !== filters.payment_card) return false;
      return true;
  });

  // Extract unique values for filters
  const uniqueNetworks = Array.from(new Set(sessions.map(s => s.network))).sort();
  const uniquePowers = Array.from(new Set(sessions.map(s => s.power_kw))).sort((a, b) => Number(a) - Number(b));
  const uniquePaymentMethods = Array.from(new Set(sessions.map(s => s.payment_card).filter(c => c && c.trim() !== ''))).sort();

  const handleFilterUpdate = (key: keyof SessionFilters, value: any) => {
      if (onFilterChange) {
          onFilterChange({ [key]: value === '' || value === undefined ? undefined : value });
      }
  };

  // --- SORTING LOGIC ---
  const handleSortChange = (key: SortKey) => {
    setSortConfig(current => ({
      key,
      direction: current.key === key && current.direction === 'desc' ? 'asc' : 'desc'
    }));
    setIsSortMenuOpen(false);
  };

  const sortedSessions = useMemo(() => {
    return [...filteredSessions].sort((a, b) => {
      let valA, valB;
      
      switch (sortConfig.key) {
        case 'cost':
          valA = a.cost_euro;
          valB = b.cost_euro;
          break;
        case 'kwh':
          valA = a.kwh_recharged;
          valB = b.kwh_recharged;
          break;
        case 'location':
          valA = a.location.toLowerCase();
          valB = b.location.toLowerCase();
          break;
        case 'date':
        default:
          valA = new Date(a.start_time).getTime();
          valB = new Date(b.start_time).getTime();
          break;
      }

      if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
      if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [filteredSessions, sortConfig]);

  const SortIcon = ({ active, direction }: { active: boolean, direction: SortDirection }) => {
    if (!active) return <ArrowUpDown className="w-3 h-3 text-slate-300" />;
    return direction === 'asc' ? <ArrowUp className="w-3 h-3 text-blue-600" /> : <ArrowDown className="w-3 h-3 text-blue-600" />;
  };

  const formatMoney = (val: number) => {
      const absVal = Math.abs(val);
      return absVal % 1 === 0 ? absVal.toFixed(0) : absVal.toFixed(2);
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 relative pb-20">

       {/* READ-ONLY DETAIL MODAL (With Edit/Delete options inside) */}
       <SessionDetailModal 
          session={selectedSession}
          networks={networks}
          isOpen={!!selectedSession}
          onClose={() => setSelectedSession(null)}
          onEdit={(s) => { setSelectedSession(null); onEdit(s); }}
          onDelete={(id) => { onDelete(id); setSelectedSession(null); }}
       />

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3">
                <h2 className="text-2xl font-bold text-slate-800">Historique</h2>
                <span className="text-sm font-bold bg-slate-100 text-slate-600 px-3 py-1 rounded-full border border-slate-200">
                    {filteredSessions.length} session{filteredSessions.length > 1 ? 's' : ''}
                </span>
            </div>
            <p className="text-slate-500">
                {hasActiveFilters 
                    ? "Résultats filtrés selon vos critères."
                    : "Détail complet de vos sessions de recharge."
                }
            </p>
          </div>
          
          <div className="flex gap-2">
            {/* Sort Button */}
            <div className="relative">
              <button 
                onClick={() => { setIsSortMenuOpen(!isSortMenuOpen); setIsFilterMenuOpen(false); }}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl font-medium transition-colors ${isSortMenuOpen ? 'bg-slate-800 text-white shadow-lg' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}`}
              >
                  <ArrowUpDown className="w-4 h-4" />
                  <span className="hidden sm:inline">Trier</span>
                  <ChevronDown className={`w-3 h-3 transition-transform ${isSortMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {isSortMenuOpen && (
                <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-xl border border-slate-100 py-1 z-20 animate-in fade-in zoom-in-95">
                  {[
                    { key: 'date', label: 'Date' },
                    { key: 'cost', label: 'Coût' },
                    { key: 'kwh', label: 'Énergie' },
                    { key: 'location', label: 'Lieu' }
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      onClick={() => handleSortChange(opt.key as SortKey)}
                      className={`w-full px-4 py-2 text-sm text-left flex items-center justify-between hover:bg-slate-50 ${sortConfig.key === opt.key ? 'text-blue-600 font-semibold' : 'text-slate-600'}`}
                    >
                      {opt.label}
                      <SortIcon active={sortConfig.key === opt.key} direction={sortConfig.direction} />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Filter Button */}
            <button 
              onClick={() => { setIsFilterMenuOpen(!isFilterMenuOpen); setIsSortMenuOpen(false); }}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl font-medium transition-colors ${isFilterMenuOpen || hasActiveFilters ? 'bg-blue-600 text-white shadow-lg shadow-blue-200' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}`}
            >
                <ListFilter className="w-4 h-4" />
                <span className="hidden sm:inline">Filtrer</span>
                {(hasActiveFilters) && (
                    <span className="bg-white/20 px-1.5 py-0.5 rounded text-xs font-bold">{Object.keys(filters).length}</span>
                )}
                <ChevronDown className={`w-3 h-3 transition-transform ${isFilterMenuOpen ? 'rotate-180' : ''}`} />
            </button>
          </div>
      </div>

      {/* FILTER PANEL */}
      {isFilterMenuOpen && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm animate-in slide-in-from-top-2">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">Réseau</label>
                      <select 
                        value={filters.network || ''}
                        onChange={(e) => handleFilterUpdate('network', e.target.value)}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 text-slate-700"
                      >
                          <option value="">Tous les réseaux</option>
                          {uniqueNetworks.map(n => <option key={n} value={n}>{n}</option>)}
                      </select>
                  </div>
                  <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">Moyen de paiement</label>
                      <select 
                        value={filters.payment_card || ''}
                        onChange={(e) => handleFilterUpdate('payment_card', e.target.value)}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 text-slate-700"
                      >
                          <option value="">Tous</option>
                          {uniquePaymentMethods.map(p => <option key={p} value={p}>{p}</option>)}
                      </select>
                  </div>
                  <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">Type de charge</label>
                      <select 
                        value={filters.charger_type || ''}
                        onChange={(e) => handleFilterUpdate('charger_type', e.target.value)}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 text-slate-700"
                      >
                          <option value="">Tous</option>
                          <option value="AC">AC (Lent)</option>
                          <option value="DC">DC (Rapide)</option>
                      </select>
                  </div>
                  <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">Puissance (kW)</label>
                      <select 
                        value={filters.power_kw || ''}
                        onChange={(e) => handleFilterUpdate('power_kw', e.target.value ? Number(e.target.value) : '')}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 text-slate-700"
                      >
                          <option value="">Toutes puissances</option>
                          {uniquePowers.map(p => <option key={p} value={p}>{p} kW</option>)}
                      </select>
                  </div>
              </div>
              <div className="flex justify-between items-center mt-4 pt-4 border-t border-slate-100">
                  <span className="text-xs text-slate-400">
                      Critères actifs : {Object.keys(filters).length}
                  </span>
                  <div className="flex gap-2">
                      {hasActiveFilters && (
                          <button 
                            onClick={onClearFilters}
                            className="px-3 py-1.5 text-xs font-semibold text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                          >
                              Réinitialiser
                          </button>
                      )}
                      <button 
                        onClick={() => setIsFilterMenuOpen(false)}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
                      >
                          Fermer
                      </button>
                  </div>
              </div>
          </div>
      )}

      {/* ACTIVE FILTERS SUMMARY */}
      {!isFilterMenuOpen && hasActiveFilters && (
          <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 flex items-center justify-between animate-in zoom-in-95">
              <div className="flex items-center gap-3">
                  <div className="bg-blue-100 p-1.5 rounded-lg text-blue-600">
                      <Filter className="w-4 h-4" />
                  </div>
                  <div className="flex flex-wrap gap-2">
                      {filters.network && (
                          <span className="text-xs px-2 py-0.5 bg-white border border-blue-200 rounded text-blue-700 font-medium">
                              {filters.network}
                          </span>
                      )}
                      {filters.payment_card && (
                          <span className="text-xs px-2 py-0.5 bg-white border border-blue-200 rounded text-blue-700 font-medium flex items-center gap-1">
                              <CreditCard className="w-3 h-3" />
                              {filters.payment_card}
                          </span>
                      )}
                      {filters.charger_type && (
                          <span className="text-xs px-2 py-0.5 bg-white border border-blue-200 rounded text-blue-700 font-medium">
                              {filters.charger_type}
                          </span>
                      )}
                      {filters.power_kw && (
                          <span className="text-xs px-2 py-0.5 bg-white border border-blue-200 rounded text-blue-700 font-medium">
                              {filters.power_kw} kW
                          </span>
                      )}
                  </div>
              </div>
              <button 
                  onClick={onClearFilters}
                  className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                  title="Tout effacer"
              >
                  <X className="w-4 h-4" />
              </button>
          </div>
      )}

      {/* CARD GRID VIEW (Unified for Mobile & Desktop) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {sortedSessions.length === 0 ? (
            <div className="col-span-full text-center py-16 text-slate-400 bg-white rounded-xl border border-dashed border-slate-200">
                Aucun résultat ne correspond à vos critères.
            </div>
        ) : sortedSessions.map((session) => {
          
          // Calculate Theoretical Network Price on the fly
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
                 // Fallback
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
                 
                 // IMPORTANT: Use parseFloat to ensure we divide by a Number, not a String
                 const kwh = parseFloat(session.kwh_recharged as any);
                 
                 if (kwh > 0) {
                     // Si le coût total est 0 (gratuit), le prix unitaire est 0
                     networkPrice = sim.cost / kwh;
                 } else if (sim.cost === 0) {
                     networkPrice = 0; 
                 }
             }
          }

          return (
          <div 
            key={session.id} 
            onClick={() => setSelectedSession(session)} 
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
              
              {/* Only DUPLICATE action remains on card */}
              <div className="absolute top-4 right-4 z-10">
               {onDuplicate && (
                   <button 
                      onClick={(e) => handleDuplicateRequest(e, session)}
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
        })}
      </div>
    </div>
  );
};
