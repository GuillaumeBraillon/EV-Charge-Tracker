
import React, { useState, useEffect, useMemo } from 'react';
import { ChargingNetwork, UserSettings, TimeSlot, PricingElementType, ChargingSession, ComputedSessionStats } from '../types';
import { NetworkService } from '../services/networkService';
import { SettingsService } from '../services/settingsService';
import { SessionService } from '../services/sessionService'; 
import { ConfirmModal } from './ConfirmModal';
import { Plus, Trash2, Edit2, Save, Clock, Banknote, Activity, BarChart3, Loader2, RefreshCw, ArrowUpDown, ArrowUp, ArrowDown, X, GripVertical, AlertTriangle, TimerOff, CreditCard, Sparkles, Copy, Download, Keyboard, PlusCircle, Calendar, MapPin, ExternalLink, ListFilter, Filter, ChevronDown, CheckSquare, Hourglass } from 'lucide-react';

interface NetworkManagerProps {
    networks: ChargingNetwork[];
    settings: UserSettings;
    sessions: ComputedSessionStats[];
    onRefresh: () => Promise<void>;
    onViewHistory?: (filters: { network?: string, charger_type?: 'AC' | 'DC', power_kw?: number }) => void;
    networkToEditId?: string | null;
    onClearNetworkToEdit?: () => void;
    initialFilterName?: string | null;
    onClearFilter?: () => void;
}

type SortKey = 'name' | 'power' | 'samples' | 'cost';
type SortDirection = 'asc' | 'desc';

export const NetworkManager: React.FC<NetworkManagerProps> = ({ networks, settings, sessions, onRefresh, onViewHistory, networkToEditId, onClearNetworkToEdit, initialFilterName, onClearFilter }) => {
  // Removed local fetch state
  
  // New State for Suggestions
  const [globalPaymentMethods, setGlobalPaymentMethods] = useState<string[]>([]);
  const [networkPaymentHistory, setNetworkPaymentHistory] = useState<Record<string, string[]>>({});

  // Input states for Tag Inputs
  const [tagInputs, setTagInputs] = useState<Record<number, string>>({});

  const [actionLoading, setActionLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  
  const [networkToDelete, setNetworkToDelete] = useState<ChargingNetwork | null>(null);
  const [importNetworkId, setImportNetworkId] = useState<string | null>(null); // State for import confirmation

  // --- FILTERS STATE ---
  const [filters, setFilters] = useState<{name?: string, charger_type?: 'AC' | 'DC', power_kw?: number}>({});
  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false);

  // --- SORTING STATE ---
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
  const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: SortDirection }>({ key: 'name', direction: 'asc' });

  // --- MODAL & FORM STATE ---
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editNetworkId, setEditNetworkId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'config' | 'stats'>('config'); 
  
  // Clean Form Data - UPDATED DEFAULTS FOR REALISM
  const initialNetworkForm: Omit<ChargingNetwork, 'id' | 'created_at'> = {
    name: '', 
    charger_type: 'DC',
    power_kw: 50, 
    color: '#3b82f6', 
    notes: '',
    sample_count: 0,
    pricing_rules: [],
    fixed_overhead_min: 4, // Default DC overhead
    loss_factor: 0.1,
    efficiency_pre_ramp: 0.80, // More conservative start
    efficiency_post_ramp: 0.4,
    ramp_down_threshold_pct: 80
  };
  
  const [networkForm, setNetworkForm] = useState(initialNetworkForm);

  useEffect(() => { 
      // Initialize suggestions based on passed sessions prop
      if (sessions.length > 0) {
          const allCards = Array.from(new Set(sessions.map(s => s.payment_card).filter(c => c && c.trim() !== ''))).sort();
          setGlobalPaymentMethods(allCards);

          const netMap: Record<string, Set<string>> = {};
          sessions.forEach(s => {
              if (!s.network) return;
              if (!netMap[s.network]) netMap[s.network] = new Set();
              if (s.payment_card && s.payment_card.trim() !== '') {
                  netMap[s.network].add(s.payment_card);
              }
          });
          const netHistory: Record<string, string[]> = {};
          Object.keys(netMap).forEach(k => {
              netHistory[k] = Array.from(netMap[k]).sort();
          });
          setNetworkPaymentHistory(netHistory);
      }
  }, [sessions]);

  // Effect to handle incoming edit requests
  useEffect(() => {
    if (networkToEditId && networks.length > 0) {
        const target = networks.find(n => n.id === networkToEditId);
        if (target) {
            openModal(target);
            // Clear the ID in parent so it doesn't reopen if we close the modal but stay on the page
            if (onClearNetworkToEdit) {
                // Use timeout to allow modal state to settle, though React batching usually handles this
                onClearNetworkToEdit();
            }
        }
    }
  }, [networkToEditId, networks]);

  // Effect to handle incoming FILTER requests (from Dashboard Top 3)
  useEffect(() => {
      if (initialFilterName) {
          setFilters(prev => ({ ...prev, name: initialFilterName }));
      }
  }, [initialFilterName]);

  const handleSync = async () => {
     if(!settings) return;
     setSyncing(true);
     try {
         await NetworkService.syncNetworkCalibration(settings);
         await NetworkService.autoLinkSessionsToNetworks(); // Link FKs
         await onRefresh();
     } catch (e) { alert("Erreur lors de l'analyse des sessions"); } 
     finally { setSyncing(false); }
  };

  const handleSubmitNetwork = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading(true);
    try {
      if (editNetworkId) {
        await NetworkService.updateNetwork(editNetworkId, networkForm);
      } else {
        await NetworkService.addNetwork(networkForm);
      }
      closeModal();
      await onRefresh();
    } catch (err: any) {
      console.error("Erreur sauvegarde réseau:", err);
      let msg = "Erreur technique lors de la sauvegarde.";
      
      // Gestion des erreurs Supabase
      if (err.code === '23505') { 
          if (err.message?.includes('pkey')) {
             msg = "Erreur technique : Tentative de duplication d'ID interne. Si le problème persiste, rafraîchissez la page.";
          } else {
             msg = "Impossible de créer ce réseau : Un réseau avec ce nom existe déjà (ou la combinaison Nom/Puissance est déjà utilisée).";
          }
      } else if (err.message) {
          msg = `Erreur : ${err.message}`;
      }
      
      alert(msg);
    } finally {
        setActionLoading(false);
    }
  };

  const openModal = (network?: ChargingNetwork) => {
    if (network) {
      setNetworkForm({
        ...initialNetworkForm,
        ...network,
        pricing_rules: network.pricing_rules || []
      });
      setEditNetworkId(network.id);
      setActiveTab('stats'); 
    } else {
      setNetworkForm(initialNetworkForm);
      setEditNetworkId(null);
      setActiveTab('config');
    }
    setTagInputs({}); 
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditNetworkId(null);
    setNetworkForm(initialNetworkForm);
  };

  const handleDeleteRequest = (e: React.MouseEvent, network: ChargingNetwork) => {
      e.stopPropagation(); 
      setNetworkToDelete(network);
  };

  const handleDuplicateRequest = (e: React.MouseEvent, network: ChargingNetwork) => {
    e.stopPropagation();
    // 1. Copy data but deep copy rules
    const duplicatedRules = (network.pricing_rules || []).map(r => ({
        ...r,
        id: Math.random().toString(36).substr(2, 9), // New IDs for rules
        elements: r.elements.map(e => ({ ...e }))
    }));

    // 2. Setup form - IMPORTANT: Exclude ID and CreatedAt from the copy
    const { id, created_at, ...cleanNetworkData } = network;

    setNetworkForm({
        ...initialNetworkForm,
        ...cleanNetworkData,
        name: `${network.name} (Copie)`,
        pricing_rules: duplicatedRules,
        sample_count: 0 // Reset analytics
    });
    
    // 3. Ensure no Edit ID is set (so it creates new)
    setEditNetworkId(null);
    setActiveTab('config');
    setTagInputs({}); 
    setIsModalOpen(true);
  };

  const confirmDelete = async () => {
    if (!networkToDelete) return;
    setActionLoading(true);
    try {
      await NetworkService.deleteNetwork(networkToDelete.id);
      await onRefresh();
      setNetworkToDelete(null);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  // --- FILTERING LOGIC ---
  const filteredNetworks = networks.filter(n => {
      if (filters.name && n.name !== filters.name) return false;
      if (filters.charger_type && n.charger_type !== filters.charger_type) return false;
      if (filters.power_kw && n.power_kw !== filters.power_kw) return false;
      return true;
  });

  const uniqueNames = Array.from(new Set(networks.map(n => n.name))).sort();
  const uniquePowers = Array.from(new Set(networks.map(n => n.power_kw))).sort((a,b) => Number(a) - Number(b));
  const hasActiveFilters = Object.keys(filters).length > 0;

  const handleFilterUpdate = (key: string, value: any) => {
      if (value === '' || value === undefined) {
          const newF = {...filters};
          // @ts-ignore
          delete newF[key];
          setFilters(newF);
      } else {
          setFilters(prev => ({...prev, [key]: value}));
      }
  };

  const clearAllFilters = () => {
      setFilters({});
      if (onClearFilter) onClearFilter();
  };

  // --- SORTING LOGIC ---
  const handleSortChange = (key: SortKey) => {
    setSortConfig(current => ({
      key,
      direction: current.key === key && current.direction === 'desc' ? 'asc' : 'desc'
    }));
    setIsSortMenuOpen(false);
  };

  const sortedNetworks = useMemo(() => {
    return [...filteredNetworks].sort((a, b) => {
      let valA, valB;
      switch(sortConfig.key) {
        case 'power':
          valA = a.power_kw; valB = b.power_kw; break;
        case 'samples':
          valA = a.sample_count; valB = b.sample_count; break;
        case 'cost':
          valA = a.average_cost_per_kwh || 0; valB = b.average_cost_per_kwh || 0; break;
        case 'name':
        default:
          valA = a.name.toLowerCase(); valB = b.name.toLowerCase(); break;
      }
      if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
      if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [filteredNetworks, sortConfig]);

  const SortIcon = ({ active, direction }: { active: boolean, direction: SortDirection }) => {
    if (!active) return <ArrowUpDown className="w-3 h-3 text-slate-300" />;
    return direction === 'asc' ? <ArrowUp className="w-3 h-3 text-blue-600" /> : <ArrowDown className="w-3 h-3 text-blue-600" />;
  };

  // --- RULE ACTIONS & LOGIC ---
  const addRule = (isTimed: boolean) => {
      setNetworkForm(prev => ({
          ...prev,
          pricing_rules: [...(prev.pricing_rules || []), { 
              id: Date.now().toString(), 
              time_range: isTimed ? { start: '22:00', end: '06:00' } : undefined,
              free_start_minutes: 0,
              payment_methods: [],
              elements: [],
              is_subscription: false
          }]
      }));
  };

  const duplicateRule = (idx: number) => {
      const ruleToCopy = (networkForm.pricing_rules || [])[idx];
      const newRule = {
          ...ruleToCopy,
          id: Date.now().toString(),
          elements: ruleToCopy.elements.map(e => ({ ...e })), 
          payment_methods: [...(ruleToCopy.payment_methods || [])]
      };
      
      setNetworkForm(prev => ({
          ...prev,
          pricing_rules: [...(prev.pricing_rules || []), newRule]
      }));
  };

  const handleImportRequest = (sourceNetworkId: string) => {
      if (!sourceNetworkId) return;
      setImportNetworkId(sourceNetworkId);
  };

  const confirmImport = () => {
      if (!importNetworkId) return;
      const source = networks.find(n => n.id === importNetworkId);
      if (source && source.pricing_rules) {
          const importedRules = source.pricing_rules.map(r => ({
              ...r,
              id: Math.random().toString(36).substr(2, 9),
              elements: r.elements.map(e => ({ ...e }))
          }));
          setNetworkForm(prev => ({ ...prev, pricing_rules: importedRules }));
      }
      setImportNetworkId(null);
  };

  const removeRule = (idx: number) => setNetworkForm(prev => ({ ...prev, pricing_rules: (prev.pricing_rules || []).filter((_, i) => i !== idx) }));
  
  const updateRuleField = (idx: number, field: string, value: any) => {
      const rules = [...(networkForm.pricing_rules || [])];
      // @ts-ignore
      rules[idx][field] = value;
      setNetworkForm(prev => ({ ...prev, pricing_rules: rules }));
  };

  // --- TAG INPUT LOGIC ---
  const addPaymentMethodToRule = (ruleIdx: number, card: string) => {
      if(!card) return;
      const rules = [...(networkForm.pricing_rules || [])];
      const currentMethods = rules[ruleIdx].payment_methods || [];
      if (!currentMethods.includes(card)) {
          rules[ruleIdx].payment_methods = [...currentMethods, card];
          setNetworkForm(prev => ({ ...prev, pricing_rules: rules }));
      }
  };

  const removePaymentMethodFromRule = (ruleIdx: number, card: string) => {
      const rules = [...(networkForm.pricing_rules || [])];
      rules[ruleIdx].payment_methods = (rules[ruleIdx].payment_methods || []).filter(c => c !== card);
      setNetworkForm(prev => ({ ...prev, pricing_rules: rules }));
  };

  const handleTagInputKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
          e.preventDefault();
          const val = tagInputs[idx]?.trim();
          if (val) {
              addPaymentMethodToRule(idx, val);
              setTagInputs(prev => ({ ...prev, [idx]: '' }));
          }
      }
  };

  const handleManualAddClick = (idx: number) => {
     const val = tagInputs[idx]?.trim();
     if (val) {
         addPaymentMethodToRule(idx, val);
         setTagInputs(prev => ({ ...prev, [idx]: '' }));
     }
  };

  const updateRuleTime = (idx: number, type: 'start' | 'end', value: string) => {
      const rules = [...(networkForm.pricing_rules || [])];
      if (!rules[idx].time_range) rules[idx].time_range = { start: '00:00', end: '23:59' };
      if (type === 'start') rules[idx].time_range!.start = value; else rules[idx].time_range!.end = value;
      setNetworkForm(prev => ({ ...prev, pricing_rules: rules }));
  };
  const addRuleElement = (idx: number, type: PricingElementType) => {
      const rules = [...(networkForm.pricing_rules || [])];
      rules[idx].elements.push({ type, price: 0 });
      setNetworkForm(prev => ({ ...prev, pricing_rules: rules }));
  };
  const removeRuleElement = (rIdx: number, elIdx: number) => {
      const rules = [...(networkForm.pricing_rules || [])];
      rules[rIdx].elements = rules[rIdx].elements.filter((_, i) => i !== elIdx);
      setNetworkForm(prev => ({ ...prev, pricing_rules: rules }));
  };
  const updateRuleElement = (rIdx: number, elIdx: number, field: string, value: any) => {
      const rules = [...(networkForm.pricing_rules || [])];
      rules[rIdx].elements[elIdx] = { ...rules[rIdx].elements[elIdx], [field]: value };
      setNetworkForm(prev => ({ ...prev, pricing_rules: rules }));
  };

  const getLinkedSessions = () => {
      if (!networkForm.name) return [];
      
      const targetName = networkForm.name.trim().toLowerCase();
      const targetType = networkForm.charger_type;
      const targetPower = networkForm.power_kw;

      return sessions.filter(s => {
          const sName = (s.network || '').trim().toLowerCase();
          const sType = s.charger_type;
          const sPower = s.power_kw;

          if (sName !== targetName) return false;
          if (sType !== targetType) return false;
          if (Math.abs(sPower - targetPower) > 1) return false;

          return true;
      });
  };

  const handleGoToHistory = () => {
      if (onViewHistory) {
          onViewHistory({
              network: networkForm.name,
              charger_type: networkForm.charger_type,
              power_kw: networkForm.power_kw
          });
      }
  };

  const formatMinutesToHours = (mins: number) => {
      if (!mins) return '';
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      if (h > 0) return `${h}h${m > 0 ? m.toString().padStart(2, '0') : ''}`;
      return `${m} min`;
  };

  const currentNetworkSuggestions = networkPaymentHistory[networkForm.name] || [];
  const linkedSessions = getLinkedSessions();

  // ADDED text-slate-700 explicitly
  const inputClass = "w-full p-2.5 bg-white border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 text-slate-700";
  const labelClass = "block text-xs font-semibold text-slate-500 mb-1 ml-1";
  const tabButtonClass = (isActive: boolean) => `flex-1 py-3 text-sm font-medium border-b-2 transition-colors ${isActive ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-400 hover:text-slate-600'}`;

  // Removed blocking loader
  
  return (
    <div className="">
      
      {/* HEADER - No top margin interference */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 mb-6">
        <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-bold text-slate-800">Réseaux & Bornes</h2>
            <p className="text-slate-500">Gestion et Calibration</p>
        </div>
        <div className="flex flex-wrap gap-2 w-full md:w-auto justify-end">
            
            {/* Sort Button */}
            <div className="relative">
              <button 
                onClick={() => { setIsSortMenuOpen(!isSortMenuOpen); setIsFilterMenuOpen(false); }}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl font-medium transition-colors ${isSortMenuOpen ? 'bg-slate-800 text-white shadow-lg' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}`}
              >
                  <ArrowUpDown className="w-4 h-4" />
                  <span className="hidden sm:inline">Trier</span>
                  <ChevronDown className={`w-3 h-3 transition-transform ${isSortMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {isSortMenuOpen && (
                <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-xl border border-slate-100 py-1 z-20 animate-in fade-in zoom-in-95">
                  {[
                    { key: 'name', label: 'Nom' },
                    { key: 'power', label: 'Puissance' },
                    { key: 'samples', label: 'Fiabilité' },
                    { key: 'cost', label: 'Coût' }
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      onClick={() => { handleSortChange(opt.key as SortKey); setIsSortMenuOpen(false); }}
                      className={`w-full px-4 py-2 text-sm text-left flex items-center justify-between hover:bg-slate-50 ${sortConfig.key === opt.key ? 'text-blue-600 font-semibold' : 'text-slate-600'}`}
                    >
                      {opt.label}
                      <SortIcon active={sortConfig.key === opt.key} direction={sortConfig.direction} />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button 
                onClick={() => setIsFilterMenuOpen(!isFilterMenuOpen)}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl font-medium transition-colors ${isFilterMenuOpen || hasActiveFilters ? 'bg-blue-600 text-white shadow-lg shadow-blue-200' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}`}
            >
                <ListFilter className="w-4 h-4" />
                <span className="hidden sm:inline">Filtrer</span>
                {hasActiveFilters && <span className="bg-white/20 px-1.5 py-0.5 rounded text-xs font-bold">{Object.keys(filters).length}</span>}
                <ChevronDown className={`w-3 h-3 transition-transform ${isFilterMenuOpen ? 'rotate-180' : ''}`} />
            </button>
            <button onClick={handleSync} disabled={syncing} className="p-2 bg-indigo-50 text-indigo-700 rounded-xl hover:bg-indigo-100 border border-indigo-100"><RefreshCw className={`w-5 h-5 ${syncing ? 'animate-spin' : ''}`} /></button>
            <button onClick={() => openModal()} className="flex gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl shadow-lg hover:bg-blue-700 font-medium ml-auto md:ml-0"><Plus className="w-5 h-5" /> <span className="hidden sm:inline">Nouveau</span></button>
        </div>
      </div>

      {/* CONTENT WRAPPER */}
      <div className="space-y-6">
        {/* FILTER PANEL */}
        {isFilterMenuOpen && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm animate-in slide-in-from-top-2">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">Réseau</label>
                        <select 
                            value={filters.name || ''}
                            onChange={(e) => handleFilterUpdate('name', e.target.value)}
                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 text-slate-700"
                        >
                            <option value="">Tous les réseaux</option>
                            {uniqueNames.map(n => <option key={n} value={n}>{n}</option>)}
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
                        {filteredNetworks.length} résultats trouvés
                    </span>
                    <div className="flex gap-2">
                        {hasActiveFilters && (
                            <button 
                                onClick={clearAllFilters}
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
                        {filters.name && (
                            <span className="text-xs px-2 py-0.5 bg-white border border-blue-200 rounded text-blue-700 font-medium">
                                {filters.name}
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
                    onClick={clearAllFilters}
                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    title="Tout effacer"
                >
                    <X className="w-4 h-4" />
                </button>
            </div>
        )}

        {/* CARD GRID VIEW (Replaces Table) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {sortedNetworks.length === 0 ? (
                <div className="col-span-full text-center py-16 text-slate-400 bg-white rounded-xl border border-dashed border-slate-200">
                    Aucun réseau trouvé.
                </div>
            ) : sortedNetworks.map((network) => (
            <div 
                key={network.id} 
                onClick={() => openModal(network)} 
                className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 relative group active:scale-[0.98] transition-all hover:shadow-md cursor-pointer flex flex-col"
                style={{ borderLeft: `4px solid ${network.color || '#cbd5e1'}` }}
            >
                
                {/* Actions Absolute */}
                <div className="absolute top-4 right-4 flex gap-1 z-10 opacity-0 group-hover:opacity-100 transition-opacity">
                <button 
                    onClick={(e) => handleDuplicateRequest(e, network)}
                    className="p-1.5 text-slate-400 hover:text-indigo-600 bg-slate-50 hover:bg-indigo-50 rounded-lg transition-colors"
                    title="Dupliquer"
                >
                    <Copy className="w-4 h-4" />
                </button>
                <button 
                    onClick={(e) => handleDeleteRequest(e, network)}
                    className="p-1.5 text-slate-400 hover:text-red-600 bg-slate-50 hover:bg-red-50 rounded-lg transition-colors"
                    title="Supprimer"
                >
                    <Trash2 className="w-4 h-4" />
                </button>
                </div>

                <div className="mb-3 pr-16">
                <h3 className="font-bold text-slate-900 truncate text-lg">{network.name}</h3>
                <div className="flex items-center gap-2 mt-1">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${network.charger_type === 'DC' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'}`}>
                        {network.charger_type}
                    </span>
                    <span className="text-sm text-slate-500 font-medium">{network.power_kw} kW</span>
                </div>
                </div>
                
                <div className="flex-1 space-y-3">
                    <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                        <p className="text-[10px] uppercase font-bold text-slate-400 mb-2 flex items-center justify-between">
                            Règles Tarifaires
                            <Banknote className="w-3 h-3" />
                        </p>
                        
                        {(!network.pricing_rules || network.pricing_rules.length === 0) ? (
                            <div className="text-xs text-slate-400 italic">Gratuit ou Non défini</div>
                        ) : (
                            <div className="space-y-1.5">
                                {network.pricing_rules.map((rule, idx) => {
                                    const kwhPrice = rule.elements.find(e => e.type === 'per_kwh')?.price;
                                    const minPrice = rule.elements.find(e => e.type === 'per_minute')?.price;
                                    const sessionFee = rule.elements.find(e => e.type === 'session_fee')?.price;
                                    
                                    let label = rule.time_range ? `${rule.time_range.start}-${rule.time_range.end}` : '24/24';
                                    if (rule.payment_methods && rule.payment_methods.length > 0) {
                                        label = rule.payment_methods[0] + (rule.payment_methods.length > 1 ? '...' : '');
                                    }

                                    return (
                                        <div key={idx} className="flex justify-between items-center text-xs">
                                            <div className="flex items-center gap-1.5">
                                                {rule.time_range ? (
                                                    <Clock className="w-3 h-3 text-slate-400" />
                                                ) : rule.payment_methods?.length ? (
                                                    <CreditCard className="w-3 h-3 text-slate-400" />
                                                ) : (
                                                    <div className="w-1 h-1 rounded-full bg-slate-300"></div>
                                                )}
                                                <span className="text-slate-600 truncate max-w-[80px]" title={label}>{label}</span>
                                            </div>
                                            <div className="font-bold text-slate-700 flex gap-1">
                                                {kwhPrice !== undefined && <span>{kwhPrice.toFixed(2)}€/kWh</span>}
                                                {minPrice !== undefined && <span>{minPrice.toFixed(2)}€/min</span>}
                                                {kwhPrice === undefined && minPrice === undefined && sessionFee === undefined && <span className="text-slate-400 font-normal">0€</span>}
                                                {sessionFee && <span className="text-[10px] text-slate-400 font-normal self-end mb-0.5 ml-0.5">(+{sessionFee}€)</span>}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-sm pt-1">
                        <div>
                            <p className="text-[10px] uppercase font-bold text-slate-400 mb-0.5">Fiabilité</p>
                            <div className="flex items-center gap-1.5">
                                <div className={`w-2 h-2 rounded-full ${network.sample_count > 5 ? 'bg-emerald-500' : network.sample_count > 0 ? 'bg-amber-400' : 'bg-slate-300'}`}></div>
                                <span className="text-slate-700 font-medium">{network.sample_count} <span className="text-[10px] font-normal text-slate-400">sess.</span></span>
                            </div>
                        </div>
                        <div>
                            <p className="text-[10px] uppercase font-bold text-slate-400 mb-0.5">Coût Moy.</p>
                            <div className="font-bold text-slate-900">
                                {network.average_cost_per_kwh ? `${network.average_cost_per_kwh.toFixed(2)} €/kWh` : '-'}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            ))}
        </div>
      </div>

      {/* MODALS & HIDDEN ELEMENTS */}
      <ConfirmModal 
        isOpen={!!networkToDelete} onClose={() => setNetworkToDelete(null)} onConfirm={confirmDelete}
        title="Supprimer ce réseau ?" message="Action irréversible. Supprime aussi les estimations." confirmLabel="Supprimer" isLoading={actionLoading} variant="danger"
      />
      
      {/* Import Confirmation Modal */}
      <ConfirmModal 
        isOpen={!!importNetworkId} 
        onClose={() => setImportNetworkId(null)} 
        onConfirm={confirmImport}
        title="Importer les règles ?" 
        message={`Attention, cela va écraser TOUTES les règles tarifaires actuelles de ce formulaire par celles du réseau "${networks.find(n => n.id === importNetworkId)?.name}".`} 
        confirmLabel="Écraser et Importer" 
        variant="danger"
      />

      {/* EDIT MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-white w-full max-w-3xl max-h-[90vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
                {/* ... (Modal Content) ... */}
                
                {/* Modal Header */}
                <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-white">
                    <div>
                        <h3 className="text-lg font-bold text-slate-800">
                            {editNetworkId 
                                ? `${networkForm.name} - ${networkForm.charger_type} - ${networkForm.power_kw} kW` 
                                : 'Nouveau réseau'}
                        </h3>
                        <p className="text-xs text-slate-400">
                            {editNetworkId ? 'Modification des paramètres et règles' : 'Définition des règles et paramètres'}
                        </p>
                    </div>
                    <button onClick={closeModal} className="p-2 bg-slate-50 rounded-full hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Tabs */}
                <div className="flex bg-slate-50/50 border-b border-slate-100 px-6">
                    <button type="button" onClick={() => setActiveTab('stats')} className={tabButtonClass(activeTab === 'stats')}>Analyse & Calibration</button>
                    <button type="button" onClick={() => setActiveTab('config')} className={tabButtonClass(activeTab === 'config')}>Configuration</button>
                </div>

                {/* Modal Content - Scrollable */}
                <div className="flex-1 overflow-y-auto p-6 bg-slate-50/30">
                    <form id="networkForm" onSubmit={handleSubmitNetwork} className="space-y-6">
                        
                        {/* TAB ANALYSE (Read-Only) */}
                        {activeTab === 'stats' && (
                             <div className="space-y-4 animate-in slide-in-from-left-4 duration-300">
                                 {/* ... (Existing Stats Content) ... */}
                                 <div className="flex items-center gap-2 mb-2 p-3 bg-indigo-50 text-indigo-800 rounded-lg text-xs border border-indigo-100">
                                     <Activity className="w-4 h-4 shrink-0" />
                                     <p>Ces données sont calculées automatiquement par l'analyseur de sessions. Elles servent à affiner les estimations.</p>
                                 </div>
                                 <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                                        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-1"><Banknote className="w-3 h-3" /> Coûts Historique</h4>
                                        <div className="flex justify-between items-center">
                                            <div><div className="text-2xl font-bold text-slate-800">{networkForm.average_cost_per_kwh ? `${networkForm.average_cost_per_kwh.toFixed(2)} €` : '-'}</div><div className="text-[10px] text-slate-500">Moyenne Réelle / kWh</div></div>
                                            <div className="text-right"><div className="text-sm font-semibold text-slate-600">{networkForm.sample_count} sessions</div><div className="text-[10px] text-slate-400">Analysées</div></div>
                                        </div>
                                    </div>
                                    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                                        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1"><BarChart3 className="w-3 h-3" /> Efficacité de charge</h4>
                                        <div className="flex gap-6 mt-2">
                                            <div>
                                                <span className="text-xl font-bold text-slate-800">{((networkForm.efficiency_pre_ramp || 0.9)*100).toFixed(0)}%</span>
                                                <span className="block text-[10px] text-slate-400">Pic (Pre-ramp)</span>
                                            </div>
                                            <div>
                                                <span className="text-xl font-bold text-slate-800">{((networkForm.efficiency_post_ramp || 0.4)*100).toFixed(0)}%</span>
                                                <span className="block text-[10px] text-slate-400">Fin (Post-ramp)</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm md:col-span-2">
                                        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Paramètres Physiques (Calibration)</h4>
                                        <div className="grid grid-cols-3 gap-4 text-xs">
                                            <div><span className="text-slate-500 block">Pertes (Loss Factor)</span><span className="font-semibold text-slate-700">{networkForm.loss_factor}</span></div>
                                            <div><span className="text-slate-500 block">Seuil Ralentissement</span><span className="font-semibold text-slate-700">{networkForm.ramp_down_threshold_pct}%</span></div>
                                            <div><span className="text-slate-500 block">Temps Mort (Overhead)</span><span className="font-semibold text-slate-700">{networkForm.fixed_overhead_min} min</span></div>
                                        </div>
                                    </div>
                                    
                                    {/* LISTE DES SESSIONS LIEES */}
                                    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm md:col-span-2">
                                        <div className="flex justify-between items-end mb-3">
                                            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                                                Sessions liées ({linkedSessions.length})
                                            </h4>
                                            {linkedSessions.length > 0 && (
                                                <button 
                                                    onClick={handleGoToHistory}
                                                    className="flex items-center gap-1.5 text-xs text-blue-600 font-medium hover:text-blue-800 transition-colors bg-blue-50 px-2 py-1 rounded-lg border border-blue-100"
                                                >
                                                    <ExternalLink className="w-3 h-3" />
                                                    Voir dans l'historique
                                                </button>
                                            )}
                                        </div>
                                        <div className="max-h-60 overflow-y-auto pr-1 custom-scrollbar">
                                            {linkedSessions.length === 0 ? (
                                                <div className="text-xs text-slate-400 text-center py-4 italic">Aucune session trouvée avec ces critères exacts ({networkForm.name}, {networkForm.charger_type}, {networkForm.power_kw}kW).</div>
                                            ) : (
                                                <table className="w-full text-xs text-left border-collapse">
                                                    <thead className="text-slate-500 bg-slate-50 sticky top-0">
                                                        <tr>
                                                            <th className="p-2 font-medium">Date</th>
                                                            <th className="p-2 font-medium">Lieu</th>
                                                            <th className="p-2 font-medium">Énergie</th>
                                                            <th className="p-2 font-medium">Prix/kWh</th>
                                                            <th className="p-2 font-medium text-right">Coût Total</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-100">
                                                        {linkedSessions.map(s => (
                                                            <tr key={s.id} className="hover:bg-slate-50 transition-colors">
                                                                <td className="p-2 text-slate-500 flex items-center gap-1">
                                                                    <Calendar className="w-3 h-3 text-slate-300" />
                                                                    {new Date(s.start_time).toLocaleDateString()}
                                                                </td>
                                                                <td className="p-2 text-slate-700 font-medium">
                                                                    <div className="flex items-center gap-1 max-w-[150px] truncate" title={s.location}>
                                                                         <MapPin className="w-3 h-3 text-slate-300" />
                                                                         {s.location}
                                                                    </div>
                                                                </td>
                                                                <td className="p-2 text-slate-600">{s.kwh_recharged} kWh</td>
                                                                <td className="p-2 text-slate-600 font-medium">
                                                                    {s.cost_per_kwh > 0 ? `${s.cost_per_kwh.toFixed(2)} €` : '-'}
                                                                </td>
                                                                <td className="p-2 text-right font-bold text-slate-800">{s.cost_euro.toFixed(2)} €</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            )}
                                        </div>
                                    </div>
                                 </div>
                             </div>
                        )}

                        {/* TAB CONFIGURATION (General + Pricing) */}
                        {activeTab === 'config' && (
                            <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
                                {/* Section General */}
                                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-2"><Banknote className="w-4 h-4" /> Informations Générales</h4>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="md:col-span-2"><label className={labelClass}>Nom du réseau</label><input required type="text" value={networkForm.name} onChange={e => setNetworkForm({...networkForm, name: e.target.value})} className={inputClass} placeholder="Ex: Ionity, Tesla..." /></div>
                                        <div><label className={labelClass}>Type</label><select value={networkForm.charger_type} onChange={e => setNetworkForm({...networkForm, charger_type: e.target.value as 'AC'|'DC'})} className={inputClass}><option value="DC">DC (Rapide)</option><option value="AC">AC (Lent)</option></select></div>
                                        <div><label className={labelClass}>Puissance (kW)</label><input required type="number" step="0.1" value={networkForm.power_kw} onChange={e => setNetworkForm({...networkForm, power_kw: Number(e.target.value)})} className={inputClass} /></div>
                                        <div><label className={labelClass}>Couleur</label><div className="flex gap-2"><input type="color" value={networkForm.color} onChange={e => setNetworkForm({...networkForm, color: e.target.value})} className="h-9 w-12 rounded cursor-pointer border shadow-sm" /><input type="text" value={networkForm.color} onChange={e => setNetworkForm({...networkForm, color: e.target.value})} className={inputClass} /></div></div>
                                        <div><label className={labelClass}>Notes</label><input type="text" value={networkForm.notes} onChange={e => setNetworkForm({...networkForm, notes: e.target.value})} className={inputClass} /></div>
                                    </div>
                                </div>

                                {/* Section Pricing */}
                                <div className="space-y-4">
                                     {/* (Pricing logic same as before) */}
                                     <div className="flex items-center justify-between">
                                        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2"><Clock className="w-4 h-4" /> Règles de Tarification</h4>
                                        {/* Import From other network */}
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] text-slate-400 font-medium">Importer :</span>
                                            <div className="relative">
                                                <select 
                                                    className="appearance-none bg-white border border-slate-200 rounded-lg text-xs pl-2 pr-6 py-1 text-slate-600 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                                                    onChange={(e) => {
                                                        handleImportRequest(e.target.value);
                                                        e.target.value = ''; // Reset
                                                    }}
                                                >
                                                    <option value="">-- Choisir un réseau --</option>
                                                    {networks.filter(n => n.id !== editNetworkId).map(n => (
                                                        <option key={n.id} value={n.id}>{n.name} ({n.power_kw}kW)</option>
                                                    ))}
                                                </select>
                                                <Download className="w-3 h-3 text-slate-400 absolute right-2 top-1.5 pointer-events-none" />
                                            </div>
                                        </div>
                                     </div>
                                     
                                     {networkForm.pricing_rules.length === 0 && (
                                         <div className="text-center py-8 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50 text-slate-400">
                                             Aucune règle définie. Le coût sera de 0€.
                                         </div>
                                     )}

                                     {networkForm.pricing_rules.map((rule, ruleIdx) => (
                                        <div key={rule.id || ruleIdx} className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden group">
                                            <div className="bg-slate-50 p-3 border-b border-slate-100 flex items-center justify-between">
                                                <div className="flex items-center gap-3">
                                                    <div className={`p-1.5 rounded-lg border ${rule.time_range ? 'bg-white border-slate-200' : 'bg-blue-100 border-blue-200'}`}>
                                                        <Clock className={`w-4 h-4 ${rule.time_range ? 'text-slate-400' : 'text-blue-600'}`} />
                                                    </div>
                                                    <div className="flex flex-col">
                                                        <span className="text-xs font-bold text-slate-700 uppercase tracking-wide flex items-center gap-2">
                                                            {rule.time_range ? 'Condition Horaire' : 'Règle par défaut'}
                                                            {rule.payment_methods && rule.payment_methods.length > 0 && (
                                                                <span className="bg-slate-200 text-slate-800 px-1.5 py-0.5 rounded text-[10px] font-normal normal-case">
                                                                    {rule.payment_methods.length} carte(s)
                                                                </span>
                                                            )}
                                                            {rule.is_subscription && (
                                                                <span className="bg-purple-100 text-purple-700 border border-purple-200 px-1.5 py-0.5 rounded text-[10px] font-bold">
                                                                    Abonnement
                                                                </span>
                                                            )}
                                                        </span>
                                                        
                                                        {rule.time_range && (
                                                            <div className="flex items-center gap-2 mt-1">
                                                                <input 
                                                                    type="time" 
                                                                    value={rule.time_range.start} 
                                                                    onChange={e => updateRuleTime(ruleIdx, 'start', e.target.value)}
                                                                    className="bg-white border border-slate-200 rounded px-2 py-0.5 text-xs w-24 text-center font-medium shadow-sm text-slate-700"
                                                                />
                                                                <span className="text-slate-400 text-xs">à</span>
                                                                <input 
                                                                    type="time" 
                                                                    value={rule.time_range.end} 
                                                                    onChange={e => updateRuleTime(ruleIdx, 'end', e.target.value)}
                                                                    className="bg-white border border-slate-200 rounded px-2 py-0.5 text-xs w-24 text-center font-medium shadow-sm text-slate-700"
                                                                />
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                                
                                                <div className="flex items-center gap-1">
                                                    <button type="button" onClick={() => duplicateRule(ruleIdx)} className="text-slate-400 hover:text-blue-600 p-2 transition-colors" title="Dupliquer la règle">
                                                        <Copy className="w-4 h-4" />
                                                    </button>
                                                    <button type="button" onClick={() => removeRule(ruleIdx)} className="text-slate-400 hover:text-red-500 p-2 transition-colors">
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="p-4 space-y-4">
                                                {/* Payment Methods Input - TAG STYLE */}
                                                <div className="flex items-start gap-3">
                                                    <div className="w-full">
                                                        <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">Cartes / Abonnements acceptés (Optionnel)</label>
                                                        
                                                        {/* Tag Container */}
                                                        <div className="flex flex-wrap gap-2 p-2 bg-slate-50 border border-slate-200 rounded-lg min-h-[42px] relative focus-within:ring-1 focus-within:ring-blue-500 focus-within:border-blue-500 transition-shadow">
                                                            <CreditCard className="w-4 h-4 text-slate-400 absolute left-2 top-3" />
                                                            
                                                            <div className="flex flex-wrap gap-1.5 ml-6 items-center w-full">
                                                                {/* Active Tags */}
                                                                {rule.payment_methods && rule.payment_methods.map((pm, i) => (
                                                                    <span key={i} className="px-2 py-0.5 bg-blue-100 text-blue-700 border border-blue-200 rounded text-[11px] font-semibold flex items-center gap-1">
                                                                        {pm}
                                                                        <button type="button" onClick={() => removePaymentMethodFromRule(ruleIdx, pm)} className="hover:text-blue-900"><X className="w-3 h-3" /></button>
                                                                    </span>
                                                                ))}

                                                                {/* Input Field for new tags */}
                                                                <input 
                                                                    type="text"
                                                                    list="all-payment-methods"
                                                                    placeholder={rule.payment_methods?.length ? "" : "Ajouter carte..."}
                                                                    value={tagInputs[ruleIdx] || ''}
                                                                    onChange={e => setTagInputs(prev => ({...prev, [ruleIdx]: e.target.value}))}
                                                                    onKeyDown={e => handleTagInputKeyDown(ruleIdx, e)}
                                                                    className="bg-transparent text-xs font-medium outline-none min-w-[120px] flex-1 text-slate-700 placeholder:text-slate-400"
                                                                />
                                                            </div>
                                                            {/* Manual Add Button (Visible Help) */}
                                                            {tagInputs[ruleIdx] && (
                                                                <button type="button" onClick={() => handleManualAddClick(ruleIdx)} className="absolute right-2 top-2 p-1 text-blue-600 hover:bg-blue-100 rounded">
                                                                    <PlusCircle className="w-4 h-4" />
                                                                </button>
                                                            )}
                                                        </div>
                                                        
                                                        {/* Help Text */}
                                                        <div className="flex justify-between items-center mt-1">
                                                            <span className="text-[9px] text-slate-400 flex items-center gap-1">
                                                                <Keyboard className="w-3 h-3" /> Entrée pour ajouter, Backspace pour supprimer.
                                                            </span>

                                                            {/* SUBSCRIPTION TOGGLE */}
                                                            <label className="flex items-center gap-1.5 cursor-pointer group/sub">
                                                                <input 
                                                                    type="checkbox" 
                                                                    checked={!!rule.is_subscription}
                                                                    onChange={(e) => updateRuleField(ruleIdx, 'is_subscription', e.target.checked)}
                                                                    className="w-3.5 h-3.5 rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                                                                />
                                                                <span className={`text-[10px] font-bold uppercase transition-colors ${rule.is_subscription ? 'text-purple-600' : 'text-slate-400 group-hover/sub:text-slate-600'}`}>
                                                                    Tarif lié à un abonnement
                                                                </span>
                                                            </label>
                                                        </div>
                                                        
                                                        {/* SUGGESTIONS BASED ON HISTORY */}
                                                        {currentNetworkSuggestions.length > 0 && (
                                                            <div className="mt-2 flex items-center gap-2 animate-in fade-in">
                                                                <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
                                                                <span className="text-[10px] text-slate-500">Détectés sur ce réseau :</span>
                                                                <div className="flex flex-wrap gap-1.5">
                                                                    {currentNetworkSuggestions
                                                                        .filter(s => !(rule.payment_methods || []).includes(s))
                                                                        .map(s => (
                                                                        <button 
                                                                            key={s} 
                                                                            type="button" 
                                                                            onClick={() => addPaymentMethodToRule(ruleIdx, s)}
                                                                            className="px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-100 rounded text-[10px] hover:bg-amber-100 transition-colors"
                                                                        >
                                                                            + {s}
                                                                        </button>
                                                                    ))}
                                                                    {currentNetworkSuggestions.every(s => (rule.payment_methods || []).includes(s)) && (
                                                                        <span className="text-[10px] text-slate-300 italic">Tous ajoutés</span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Free Start Input - RENDU CONDITIONNEL & STYLE UNIFIÉ */}
                                                {(rule.free_start_minutes || 0) > 0 && (
                                                    <div className="flex flex-wrap items-center gap-2 text-sm bg-emerald-50 p-2 rounded-lg border border-emerald-100 relative group/el animate-in fade-in slide-in-from-top-1">
                                                        <TimerOff className="w-4 h-4 text-emerald-600 ml-1" />
                                                        <span className="text-xs font-bold text-emerald-800 uppercase mr-2">Gratuité début</span>
                                                        
                                                        <div className="flex items-center">
                                                            <input 
                                                                type="number" 
                                                                min="1"
                                                                value={rule.free_start_minutes} 
                                                                onChange={e => updateRuleField(ruleIdx, 'free_start_minutes', Number(e.target.value))}
                                                                className="w-16 bg-white border border-emerald-200 rounded-l px-2 py-1.5 text-xs font-bold text-emerald-900 focus:outline-none focus:border-emerald-500 text-right" 
                                                            />
                                                            <div className="bg-emerald-100/50 border border-l-0 border-emerald-200 px-2 py-1.5 rounded-r text-xs text-emerald-700 font-medium">min</div>
                                                        </div>
                                                        
                                                        <span className="text-[10px] text-emerald-600/70 ml-2 italic hidden sm:inline">
                                                            Les kWh chargés pendant ce délai ne seront pas facturés.
                                                        </span>
                                                        
                                                        <div className="flex-1"></div>
                                                        <button 
                                                            type="button" 
                                                            onClick={() => updateRuleField(ruleIdx, 'free_start_minutes', 0)} 
                                                            className="text-emerald-400 hover:text-red-500 p-1 transition-colors"
                                                            title="Supprimer la gratuité"
                                                        >
                                                            <X className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                )}

                                                <div className="space-y-3 pl-1">
                                                    {rule.elements.map((el, elIdx) => (
                                                        <div key={elIdx} className="flex flex-wrap items-center gap-2 text-sm bg-slate-50 p-2 rounded-lg border border-slate-100 relative group/el">
                                                            <GripVertical className="w-4 h-4 text-slate-300 cursor-grab" />
                                                            <select value={el.type} onChange={e => updateRuleElement(ruleIdx, elIdx, 'type', e.target.value)} className="bg-white border border-slate-200 rounded px-2 py-1.5 text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-500 shadow-sm"><option value="per_kwh">Coût / kWh</option><option value="per_minute">Coût / Minute</option><option value="per_hour">Coût / Heure</option><option value="session_fee">Frais Fixe (Session)</option></select>
                                                            <div className="flex items-center"><input type="number" step="0.001" value={el.price} onChange={e => updateRuleElement(ruleIdx, elIdx, 'price', Number(e.target.value))} className="w-20 bg-white border border-slate-200 rounded-l px-2 py-1.5 text-xs font-bold text-slate-800 text-right focus:outline-none focus:border-blue-500" placeholder="0.00" /><div className="bg-slate-100 border border-l-0 border-slate-200 px-2 py-1.5 rounded-r text-xs text-slate-500">€</div></div>
                                                            
                                                            {el.type !== 'session_fee' && (
                                                                <div className="flex items-center gap-1 pl-3 border-l border-slate-200 ml-1">
                                                                    <span className="text-[10px] font-medium text-slate-500 uppercase">
                                                                        {el.type === 'per_minute' ? 'Gratuit durant :' : (el.type === 'per_kwh' ? 'Après (kWh)' : 'Seuil')}
                                                                    </span>
                                                                    <div className="relative flex items-center">
                                                                        <input 
                                                                            type="number" 
                                                                            value={el.threshold_start || 0} 
                                                                            onChange={e => updateRuleElement(ruleIdx, elIdx, 'threshold_start', Number(e.target.value))} 
                                                                            className="w-16 bg-white border border-slate-200 rounded px-1 py-1 text-xs text-center font-medium focus:outline-none focus:border-blue-500 text-slate-700" 
                                                                        />
                                                                        <span className="text-[10px] text-slate-400 ml-1">
                                                                            {el.type === 'per_kwh' ? 'kWh' : 'min'}
                                                                        </span>
                                                                    </div>
                                                                    {el.type === 'per_minute' && (el.threshold_start || 0) > 60 && (
                                                                        <div className="flex items-center gap-1 ml-1 text-[10px] text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100">
                                                                            <Hourglass className="w-3 h-3" />
                                                                            {formatMinutesToHours(el.threshold_start || 0)}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            )}
                                                            
                                                            <div className="flex-1"></div><button type="button" onClick={() => removeRuleElement(ruleIdx, elIdx)} className="text-slate-300 hover:text-red-400 p-1"><X className="w-4 h-4" /></button>
                                                        </div>
                                                    ))}
                                                </div>

                                                <div className="flex gap-2 pt-2 border-t border-dashed border-slate-100">
                                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide self-center mr-1">Ajouter :</span>
                                                    <button type="button" onClick={() => addRuleElement(ruleIdx, 'per_kwh')} className="px-2 py-1 bg-white border border-slate-200 rounded hover:bg-slate-50 text-[10px] font-medium text-slate-600 transition-colors">+ kWh</button>
                                                    <button type="button" onClick={() => addRuleElement(ruleIdx, 'per_minute')} className="px-2 py-1 bg-white border border-slate-200 rounded hover:bg-slate-50 text-[10px] font-medium text-slate-600 transition-colors">+ Minute</button>
                                                    <button type="button" onClick={() => addRuleElement(ruleIdx, 'session_fee')} className="px-2 py-1 bg-white border border-slate-200 rounded hover:bg-slate-50 text-[10px] font-medium text-slate-600 transition-colors">+ Forfait</button>
                                                    
                                                    {/* BOUTON AJOUT GRATUITÉ (si pas déjà présent) */}
                                                    {(!rule.free_start_minutes || rule.free_start_minutes <= 0) && (
                                                        <button 
                                                            type="button" 
                                                            onClick={() => updateRuleField(ruleIdx, 'free_start_minutes', 30)} 
                                                            className="px-2 py-1 bg-emerald-50 border border-emerald-100 rounded hover:bg-emerald-100 text-[10px] font-medium text-emerald-700 transition-colors flex items-center gap-1"
                                                        >
                                                            <TimerOff className="w-3 h-3" />
                                                            + Gratuité
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                     ))}

                                     <div className="grid grid-cols-2 gap-4 pt-2">
                                        <button type="button" onClick={() => addRule(false)} className="py-3 border-2 border-dashed border-slate-300 rounded-xl text-slate-500 hover:border-blue-400 hover:text-blue-600 hover:bg-blue-50 transition-all flex flex-col items-center justify-center gap-1 bg-white"><span className="font-bold text-sm">+ Règle Standard</span><span className="text-[10px]">S'applique tout le temps</span></button>
                                        <button type="button" onClick={() => addRule(true)} className="py-3 border-2 border-dashed border-slate-300 rounded-xl text-slate-500 hover:border-indigo-400 hover:text-indigo-600 hover:bg-indigo-50 transition-all flex flex-col items-center justify-center gap-1 bg-white"><span className="font-bold text-sm">+ Règle Horaire</span><span className="text-[10px]">Heures creuses, nuit...</span></button>
                                     </div>
                                </div>
                            </div>
                        )}
                    </form>
                </div>

                {/* Modal Footer */}
                {/* ... (Kept same) ... */}
                {activeTab === 'config' && (
                    <div className="p-4 border-t border-slate-100 bg-white flex justify-end gap-3">
                        <button type="button" onClick={closeModal} className="px-5 py-2.5 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 font-semibold text-slate-700 text-sm transition-colors">Annuler</button>
                        <button type="submit" form="networkForm" disabled={actionLoading} className="px-5 py-2.5 bg-blue-600 text-white rounded-xl shadow-lg shadow-blue-600/20 hover:bg-blue-700 font-bold flex items-center gap-2 text-sm transition-colors">
                            <Save className="w-4 h-4" />
                            {editNetworkId ? 'Mettre à jour' : 'Enregistrer'}
                        </button>
                    </div>
                )}
                 {activeTab === 'stats' && (
                    <div className="p-4 border-t border-slate-100 bg-white flex justify-end gap-3">
                        <button type="button" onClick={closeModal} className="px-5 py-2.5 bg-slate-100 text-slate-700 rounded-xl hover:bg-slate-200 font-medium text-sm transition-colors">Fermer</button>
                    </div>
                )}
            </div>
        </div>
      )}

      {actionLoading && (
        <div className="fixed inset-0 bg-white/50 backdrop-blur-sm z-[60] flex items-center justify-center">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
        </div>
      )}
      
      <datalist id="all-payment-methods">
          {globalPaymentMethods.map(pm => (
              <option key={pm} value={pm} />
          ))}
      </datalist>
    </div>
  );
};
