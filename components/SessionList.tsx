
import React, { useState, useMemo } from 'react';
import { ComputedSessionStats } from '../types';
import { ConfirmModal } from './ConfirmModal';
import { DataTable, ColumnDef } from './DataTable';
import { MapPin, Calendar, Gauge, Battery, CreditCard, Clock, Zap, Edit2, Trash2, Filter, X, ChevronDown, ListFilter } from 'lucide-react';

export interface SessionFilters {
  network?: string;
  charger_type?: 'AC' | 'DC';
  power_kw?: number;
}

interface SessionListProps {
  sessions: ComputedSessionStats[];
  onEdit: (session: ComputedSessionStats) => void;
  onDelete: (id: string) => void;
  filters?: SessionFilters;
  onFilterChange?: (filters: SessionFilters) => void;
  onClearFilters?: () => void;
}

export const SessionList: React.FC<SessionListProps> = ({ sessions, onEdit, onDelete, filters = {}, onFilterChange, onClearFilters }) => {
  const [sessionToDelete, setSessionToDelete] = useState<string | null>(null);
  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false);
  
  const handleDeleteRequest = (e: React.MouseEvent, id: string) => {
    e.stopPropagation(); // Empêcher le clic sur la ligne
    setSessionToDelete(id);
  };

  const handleEditRequest = (e: React.MouseEvent, session: ComputedSessionStats) => {
      e.stopPropagation();
      onEdit(session);
  };

  const confirmDelete = () => {
    if (sessionToDelete) {
      onDelete(sessionToDelete);
      setSessionToDelete(null);
    }
  };

  // --- FILTERING LOGIC ---
  const hasActiveFilters = Object.keys(filters).length > 0;
  
  const filteredSessions = sessions.filter(s => {
      if (filters.network && s.network.trim().toLowerCase() !== filters.network.trim().toLowerCase()) return false;
      if (filters.charger_type && s.charger_type !== filters.charger_type) return false;
      if (filters.power_kw && Math.abs(s.power_kw - filters.power_kw) > 1) return false; // Tolerance of 1kw
      return true;
  });

  // Extract unique values for filters
  const uniqueNetworks = Array.from(new Set(sessions.map(s => s.network))).sort();
  const uniquePowers = Array.from(new Set(sessions.map(s => s.power_kw))).sort((a, b) => a - b);

  const handleFilterUpdate = (key: keyof SessionFilters, value: any) => {
      if (onFilterChange) {
          if (value === '' || value === undefined) {
              onFilterChange({ [key]: undefined });
          } else {
              onFilterChange({ [key]: value });
          }
      }
  };
  
  const handleReset = () => {
      if (onClearFilters) onClearFilters();
  };

  // --- TABLE COLUMNS CONFIG ---
  const columns: ColumnDef<ComputedSessionStats>[] = useMemo(() => [
    {
        header: 'Date & Lieu',
        accessorFn: (row) => new Date(row.start_time).getTime(), // Sort by date timestamp
        sortable: true,
        cell: ({ row }) => (
            <div>
                <div className="font-medium text-slate-900">{row.location}</div>
                <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {new Date(row.start_time).toLocaleDateString()}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">{row.network}</div>
            </div>
        )
    },
    {
        header: 'Charge',
        accessorKey: 'kwh_recharged',
        sortable: true,
        cell: ({ row }) => (
            <div>
                <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${row.charger_type === 'DC' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'}`}>
                        {row.charger_type}
                    </span>
                    <span className="text-slate-600 font-medium">{row.kwh_recharged} kWh</span>
                </div>
                <div className="text-xs text-slate-400 mt-1">{row.power_kw} kW max</div>
            </div>
        )
    },
    {
        header: 'Batterie',
        accessorKey: 'percent_diff',
        sortable: true,
        cell: ({ row }) => (
            <div>
                <div className="flex items-center gap-2 text-slate-700">
                    <Battery className="w-4 h-4 text-slate-400" />
                    <span>{row.percent_start}% → {row.percent_end}%</span>
                </div>
                <div className="text-xs text-emerald-600 font-medium mt-1">
                    +{row.percent_diff}%
                </div>
            </div>
        )
    },
    {
        header: 'Coût',
        accessorKey: 'cost_euro',
        sortable: true,
        cell: ({ row }) => (
            <div>
                <div className="font-bold text-slate-900">{row.cost_euro.toFixed(2)} €</div>
                <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                    <CreditCard className="w-3 h-3" />
                    {row.payment_card}
                </div>
            </div>
        )
    },
    {
        header: 'Stats',
        accessorKey: 'consumption_kwh_100km', // Tri par conso
        sortable: true,
        cell: ({ row }) => (
            <div className="text-xs space-y-1">
                <div className="flex justify-between w-32">
                    <span className="text-slate-500">Dist.</span>
                    <span className="font-medium text-slate-700">{row.distance_since_last} km</span>
                </div>
                <div className="flex justify-between w-32">
                    <span className="text-slate-500">Éco.</span>
                    <span className="font-medium text-emerald-600">+{row.savings_euro.toFixed(2)} €</span>
                </div>
            </div>
        )
    },
    {
        header: 'Actions',
        className: 'text-right',
        cell: ({ row }) => (
            <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                <button 
                    onClick={(e) => handleEditRequest(e, row)}
                    className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                    title="Modifier"
                >
                    <Edit2 className="w-4 h-4" />
                </button>
                <button 
                    onClick={(e) => handleDeleteRequest(e, row.id)}
                    className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    title="Supprimer"
                >
                    <Trash2 className="w-4 h-4" />
                </button>
            </div>
        )
    }
  ], [onEdit, onDelete]);

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 relative">
      
       {/* DELETE CONFIRMATION MODAL */}
       <ConfirmModal 
          isOpen={!!sessionToDelete}
          onClose={() => setSessionToDelete(null)}
          onConfirm={confirmDelete}
          title="Supprimer cette session ?"
          message="Cette action supprimera la session de l'historique et recalculera les statistiques globales."
          confirmLabel="Confirmer"
          variant="danger"
       />

      <div className="flex items-end justify-between">
          <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-bold text-slate-800">Historique</h2>
            <p className="text-slate-500">Détail complet de vos sessions de recharge.</p>
          </div>
          <button 
            onClick={() => setIsFilterMenuOpen(!isFilterMenuOpen)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-medium transition-colors ${isFilterMenuOpen || hasActiveFilters ? 'bg-blue-600 text-white shadow-lg shadow-blue-200' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}`}
          >
              <ListFilter className="w-4 h-4" />
              <span>Filtrer</span>
              {(hasActiveFilters) && (
                  <span className="bg-white/20 px-1.5 py-0.5 rounded text-xs font-bold">{Object.keys(filters).length}</span>
              )}
              <ChevronDown className={`w-3 h-3 transition-transform ${isFilterMenuOpen ? 'rotate-180' : ''}`} />
          </button>
      </div>

      {/* FILTER PANEL */}
      {isFilterMenuOpen && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm animate-in slide-in-from-top-2">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">Réseau</label>
                      <select 
                        value={filters.network || ''}
                        onChange={(e) => handleFilterUpdate('network', e.target.value)}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                      >
                          <option value="">Tous les réseaux</option>
                          {uniqueNetworks.map(n => <option key={n} value={n}>{n}</option>)}
                      </select>
                  </div>
                  <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">Type de charge</label>
                      <select 
                        value={filters.charger_type || ''}
                        onChange={(e) => handleFilterUpdate('charger_type', e.target.value)}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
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
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                      >
                          <option value="">Toutes puissances</option>
                          {uniquePowers.map(p => <option key={p} value={p}>{p} kW</option>)}
                      </select>
                  </div>
              </div>
              <div className="flex justify-between items-center mt-4 pt-4 border-t border-slate-100">
                  <span className="text-xs text-slate-400">
                      {filteredSessions.length} résultats trouvés
                  </span>
                  <div className="flex gap-2">
                      {hasActiveFilters && (
                          <button 
                            onClick={handleReset}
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

      {/* DESKTOP TABLE - USING REUSABLE COMPONENT */}
      <div className="hidden lg:block">
          <DataTable 
            data={filteredSessions}
            columns={columns}
            onRowClick={onEdit}
            emptyMessage="Aucune session trouvée avec ces critères."
          />
      </div>

      {/* Mobile Cards (Resté inchangé pour l'adaptation mobile) */}
      <div className="lg:hidden space-y-4">
        {filteredSessions.length === 0 ? (
            <div className="text-center py-10 text-slate-400 bg-white rounded-xl border border-dashed border-slate-200">
                Aucun résultat.
            </div>
        ) : filteredSessions.map((session) => (
          <div key={session.id} onClick={() => onEdit(session)} className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 relative active:scale-95 transition-transform">
            
            {/* Actions Absolute for Mobile */}
            <div className="absolute top-4 right-4 flex gap-1">
               <button 
                  onClick={(e) => { e.stopPropagation(); onEdit(session); }}
                  className="p-1.5 text-slate-400 hover:text-blue-600 bg-slate-50 rounded-lg"
               >
                 <Edit2 className="w-4 h-4" />
               </button>
               <button 
                  onClick={(e) => { e.stopPropagation(); handleDeleteRequest(e, session.id); }}
                  className="p-1.5 text-slate-400 hover:text-red-600 bg-slate-50 rounded-lg"
               >
                 <Trash2 className="w-4 h-4" />
               </button>
            </div>

            <div className="flex justify-between items-start mb-3 pr-16">
              <div>
                <h3 className="font-bold text-slate-900 truncate">{session.location}</h3>
                <p className="text-sm text-slate-500 flex items-center gap-1 mt-1">
                  <Calendar className="w-3 h-3" /> {new Date(session.start_time).toLocaleDateString()}
                  <span className="mx-1">•</span> {session.start_time.split('T')[1].slice(0,5)}
                </p>
              </div>
            </div>
            
            <div className="flex gap-2 mb-3">
              <span className={`px-2 py-1 rounded text-xs font-bold ${session.charger_type === 'DC' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'}`}>
                {session.charger_type}
              </span>
              <span className="bg-slate-100 text-slate-600 px-2 py-1 rounded text-xs font-medium">
                {session.network || 'Autre'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 py-3 border-t border-b border-slate-50">
              <div>
                <p className="text-xs text-slate-400 mb-1">Batterie</p>
                <div className="flex items-center gap-1 font-medium text-slate-700">
                  <Battery className="w-4 h-4 text-emerald-500" />
                  {session.percent_start}% → {session.percent_end}%
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-400 mb-1">Énergie</p>
                <div className="flex items-center gap-1 font-medium text-slate-700">
                  <Zap className="w-4 h-4 text-amber-500" />
                  {session.kwh_recharged} kWh
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-400 mb-1">Coût</p>
                <div className="font-bold text-slate-900">{session.cost_euro.toFixed(2)} €</div>
              </div>
              <div>
                <p className="text-xs text-slate-400 mb-1">Économie</p>
                <div className="font-bold text-emerald-600">+{session.savings_euro.toFixed(2)} €</div>
              </div>
            </div>
            
            <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
               <span className="flex items-center gap-1">
                 <Gauge className="w-3 h-3" /> {session.mileage_km.toLocaleString()} km
               </span>
               <span className="flex items-center gap-1">
                 <Clock className="w-3 h-3" /> {session.duration_minutes} min
               </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
