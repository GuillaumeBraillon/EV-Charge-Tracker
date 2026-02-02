
import React, { useState, useMemo } from 'react';
import { ComputedSessionStats, ChargingNetwork } from '../types';
import { SessionDetailModal } from './SessionDetailModal';
import { ArrowUpDown, ArrowUp, ArrowDown, ChevronDown, ListFilter } from 'lucide-react';
import { SessionCard } from './sessions/SessionCard';
import { SessionFilterPanel, SessionActiveFiltersSummary } from './sessions/SessionFilterPanel';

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
  onEstimateSession?: (session: ComputedSessionStats) => void;
}

export const SessionList: React.FC<SessionListProps> = ({ sessions, networks, onEdit, onDuplicate, onDelete, filters = {} as SessionFilters, onFilterChange, onClearFilters, onRefresh, onEstimateSession }) => {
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
        case 'cost': valA = a.cost_euro; valB = b.cost_euro; break;
        case 'kwh': valA = a.kwh_recharged; valB = b.kwh_recharged; break;
        case 'location': valA = a.location.toLowerCase(); valB = b.location.toLowerCase(); break;
        case 'date': default: valA = new Date(a.start_time).getTime(); valB = new Date(b.start_time).getTime(); break;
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
          onEstimate={onEstimateSession}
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
                {hasActiveFilters ? "Résultats filtrés selon vos critères." : "Détail complet de vos sessions de recharge."}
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
          <SessionFilterPanel 
            filters={filters}
            onUpdate={handleFilterUpdate}
            onClear={onClearFilters || (() => {})}
            onClose={() => setIsFilterMenuOpen(false)}
            uniqueNetworks={uniqueNetworks}
            uniquePaymentMethods={uniquePaymentMethods}
            uniquePowers={uniquePowers}
            hasActiveFilters={hasActiveFilters}
            resultCount={Object.keys(filters).length}
          />
      )}

      {/* ACTIVE FILTERS SUMMARY */}
      {!isFilterMenuOpen && hasActiveFilters && onClearFilters && (
          <SessionActiveFiltersSummary filters={filters} onClear={onClearFilters} />
      )}

      {/* CARD GRID VIEW (Unified for Mobile & Desktop) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {sortedSessions.length === 0 ? (
            <div className="col-span-full text-center py-16 text-slate-400 bg-white rounded-xl border border-dashed border-slate-200">
                Aucun résultat ne correspond à vos critères.
            </div>
        ) : sortedSessions.map((session) => (
            <SessionCard 
                key={session.id}
                session={session}
                networks={networks}
                onSelect={setSelectedSession}
                onDuplicate={onDuplicate ? handleDuplicateRequest : undefined}
            />
        ))}
      </div>
    </div>
  );
};
