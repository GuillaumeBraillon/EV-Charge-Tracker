
import React, { useState, useEffect, useMemo } from 'react';
import { ChargingNetwork, UserSettings, Estimation, ComputedSessionStats } from '../types';
import { NetworkService } from '../services/networkService';
import { InfoTooltip } from './InfoTooltip';
import { Calculator, Moon, Sun, Clock, Zap, Save, Battery, BatteryCharging, Loader2, History, Trash2, RotateCcw, CreditCard, Info, AlertTriangle, Minus, Plus, BadgeCheck, Euro, Settings, ExternalLink } from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';

interface EstimationCalculatorProps {
    networks: ChargingNetwork[];
    settings: UserSettings;
    sessions: ComputedSessionStats[];
    onManageNetwork?: (networkId: string) => void;
    initialNetworkId?: string | null;
    initialPaymentCard?: string | null;
    initialStartTime?: string | null; // NEW
}

export const EstimationCalculator: React.FC<EstimationCalculatorProps> = ({ networks, settings, sessions, onManageNetwork, initialNetworkId, initialPaymentCard, initialStartTime }) => {
  const [selectedNetworkId, setSelectedNetworkId] = useState<string>('');
  const [estimations, setEstimations] = useState<Estimation[]>([]); // History state
  
  // Payment card selector
  // Now derived from networks config instead of session history
  const [selectedCard, setSelectedCard] = useState<string>('');

  const [loadingHistory, setLoadingHistory] = useState(true);
  const [saving, setSaving] = useState(false);
  
  // State for percentages
  const [startPercent, setStartPercent] = useState<number>(20);
  const [endPercent, setEndPercent] = useState<number>(80);
  
  const [period, setPeriod] = useState<'DAY' | 'NIGHT'>('DAY');
  const [startTime, setStartTime] = useState<string>('18:00');
  
  // Track which item is pending deletion confirmation
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  
  const [result, setResult] = useState<{
      duration_minutes: number, 
      duration_min?: number,
      duration_max?: number,
      
      cost_total: number, 
      cost_min?: number,
      cost_max?: number,

      cost_kwh: number, 
      
      gross_kwh?: number,
      gross_kwh_min?: number,
      gross_kwh_max?: number,
      
      applied_rule_name?: string
      is_subscription?: boolean
  } | null>(null);

  // Derived kWh calculation uses the state batteryCapacity
  const batteryCapacity = settings?.battery_capacity_kwh || 60;
  
  // Note: This is NET energy (Battery gain). The result will provide GROSS energy (Grid draw).
  const netKwhToCharge = Math.max(0, parseFloat((((endPercent - startPercent) / 100) * batteryCapacity).toFixed(2)));

  // Pre-select network AND CARD if initial IDs are provided
  useEffect(() => {
      if (initialNetworkId) {
          setSelectedNetworkId(initialNetworkId);
          // If a card is passed, use it. Otherwise, card logic below handles auto-selection.
          if (initialPaymentCard !== undefined) {
              // Note: initialPaymentCard can be null/empty string (Public tariff), so we respect that.
              setSelectedCard(initialPaymentCard || '');
          }
          
          // Use provided start time if available
          if (initialStartTime) {
              setStartTime(initialStartTime);
          }

          // UX Fix: Scroll to top to show parameters, not history
          window.scrollTo({ top: 0, behavior: 'smooth' });
      }
  }, [initialNetworkId, initialPaymentCard, initialStartTime]);

  // Filter available cards based on selected network configuration
  const availableCards = useMemo(() => {
    const targetNetworks = selectedNetworkId 
        ? networks.filter(n => n.id === selectedNetworkId)
        : networks;

    const cards = new Set<string>();
    targetNetworks.forEach(n => {
        n.pricing_rules.forEach(r => {
            if (r.payment_methods && Array.isArray(r.payment_methods)) {
                r.payment_methods.forEach(pm => {
                    if (pm && pm.trim()) cards.add(pm.trim());
                });
            }
        });
    });
    return Array.from(cards).sort();
  }, [networks, selectedNetworkId]);

  // Handle Card Selection Logic (Reset invalid or Auto-select first available)
  useEffect(() => {
      // Logic runs only if we are NOT in the middle of initializing from props (prevents override)
      if (initialNetworkId && selectedNetworkId === initialNetworkId) {
          // Exception: If the current card is invalid for this network, reset it
          if (selectedCard && !availableCards.includes(selectedCard)) {
             setSelectedCard('');
          }
          // IMPORTANT: We do NOT auto-select a card here if !selectedCard.
          // Because coming from Dashboard with an empty card means "Public Tariff", which is intentional.
          return;
      }

      // Standard behavior (Manual usage):
      // Case 1: Selected card is no longer valid -> Reset
      if (selectedCard && !availableCards.includes(selectedCard)) {
          setSelectedCard('');
      }
      // Case 2: No card selected but cards are available -> Auto-select the first one
      // Only if NOT coming from a preset (initialNetworkId is null)
      else if (!selectedCard && availableCards.length > 0 && !initialNetworkId) {
          setSelectedCard(availableCards[0]);
      }
  }, [availableCards, selectedCard, initialNetworkId, initialPaymentCard, selectedNetworkId]);

  // Auto-update Period based on Time (Hidden Logic for DB consistency)
  useEffect(() => {
      if (startTime) {
          const hour = parseInt(startTime.split(':')[0], 10);
          // Simple logic: 06:00 to 22:00 is DAY
          if (hour >= 6 && hour < 22) setPeriod('DAY');
          else setPeriod('NIGHT');
      }
  }, [startTime]);

  useEffect(() => {
    // Fetch History only (Background)
    const loadHistory = async () => {
        try {
            const ests = await NetworkService.getEstimations();
            setEstimations(ests);
        } catch (e) {
            console.error(e);
        } finally {
            setLoadingHistory(false);
        }
    };
    loadHistory();
  }, []);

  useEffect(() => {
    if (selectedNetworkId && settings) {
      const network = networks.find(n => n.id === selectedNetworkId);
      if (network) {
        const res = NetworkService.calculateEstimation(
          network, 
          period, 
          settings,
          startPercent,
          endPercent,
          startTime,
          selectedCard
        );
        setResult(res);
      }
    } else {
      setResult(null);
    }
  }, [selectedNetworkId, startPercent, endPercent, period, startTime, selectedCard, networks, settings]);

  const handleSave = async () => {
    if (!result || !selectedNetworkId) return;
    
    setSaving(true);
    const network = networks.find(n => n.id === selectedNetworkId);
    
    try {
      // Safe guard against NaN or Infinity before sending to DB
      const safeGrossKwh = isFinite(Number(result.gross_kwh)) ? Number(result.gross_kwh) : (netKwhToCharge || 0);
      const safeDuration = isFinite(Number(result.duration_minutes)) ? Number(result.duration_minutes) : 0;
      const safeCostTotal = isFinite(Number(result.cost_total)) ? Number(result.cost_total) : 0;
      const safeCostKwh = isFinite(Number(result.cost_kwh)) ? Number(result.cost_kwh) : 0;

      await NetworkService.saveEstimation({
        network_id: selectedNetworkId,
        network_name_snapshot: network?.name || 'Inconnu',
        kwh_requested: safeGrossKwh, 
        start_percent: startPercent, 
        end_percent: endPercent,     
        period,
        start_time_snapshot: startTime,
        payment_card: selectedCard,
        duration_minutes: safeDuration,
        cost_total: safeCostTotal,
        cost_kwh: safeCostKwh
      });
      
      // Refresh history immediately
      const updatedList = await NetworkService.getEstimations();
      setEstimations(updatedList);
      
    } catch (e: any) {
      console.error('Save failed:', e);
      setSaveError(`Erreur lors de la sauvegarde: ${e.message || 'Erreur inconnue'}`);
    } finally {
      setSaving(false);
    }
  };

  const handleLoad = (est: Estimation) => {
    // 1. Set Network, Period, Time and Card
    setSelectedNetworkId(est.network_id);
    setPeriod(est.period);
    if(est.start_time_snapshot) setStartTime(est.start_time_snapshot);
    if(est.payment_card) setSelectedCard(est.payment_card);

    // 2. Restore Exact Sliders
    if (est.start_percent !== undefined && est.end_percent !== undefined) {
      setStartPercent(est.start_percent);
      setEndPercent(est.end_percent);
    } else {
      // Fallback for legacy data (approximate based on kWh)
      if (batteryCapacity > 0) {
        const neededPercentDiff = (est.kwh_requested / batteryCapacity) * 100;
        let newStart = 20;
        let newEnd = newStart + neededPercentDiff;
        if (newEnd > 100) {
          newEnd = 100;
          newStart = 100 - neededPercentDiff;
        }
        setStartPercent(Math.max(0, Math.round(newStart)));
        setEndPercent(Math.min(100, Math.round(newEnd)));
      }
    }
    // 3. UX: Scroll to top
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id: string) => {
    if (deleteConfirmId === id) {
      try {
        await NetworkService.deleteEstimation(id);
        const updatedList = await NetworkService.getEstimations();
        setEstimations(updatedList);
        setDeleteConfirmId(null);
      } catch (e) {
        console.error("Erreur lors de la suppression", e);
      }
    } else {
      setDeleteConfirmId(id);
      setTimeout(() => {
        setDeleteConfirmId(prev => (prev === id ? null : prev));
      }, 3000);
    }
  };

  const updateStart = (newValue: number) => {
    const val = Math.max(0, Math.min(newValue, endPercent - 1)); // Ensure start < end
    setStartPercent(val);
  };

  const updateEnd = (newValue: number) => {
    const val = Math.min(100, Math.max(newValue, startPercent + 1)); // Ensure end > start
    setEndPercent(val);
  };
  
  // Helper to get current network details safely
  const currentNetwork = networks.find(n => n.id === selectedNetworkId);
  const hasTimeRules = currentNetwork ? currentNetwork.pricing_rules.some(r => !!r.time_range) : false;
  
  // Check confidence level for display
  const sampleCount = currentNetwork?.sample_count || 0;
  
  // Variance Display Logic (Matching NetworkService logic)
  let variancePct = "10%";
  if (sampleCount > 5) variancePct = "4%";
  else if (sampleCount > 2) variancePct = "7%";

  const confidenceColor = sampleCount > 5 ? 'text-emerald-400' : sampleCount > 0 ? 'text-amber-400' : 'text-slate-500';

  return (
    <div className="">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 mb-6">
          <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-bold text-slate-800">Calculateur & Estimation</h2>
            <p className="text-slate-500">Estimez le coût selon le niveau de batterie.</p>
          </div>
      </div>

      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-12">
            {/* Input Panel */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm h-fit">
            <h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2">
                <Calculator className="w-5 h-5 text-blue-600" /> Paramètres
            </h3>
            
            <div className="space-y-8">
                <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Réseau de recharge</label>
                <select 
                    value={selectedNetworkId} 
                    onChange={e => setSelectedNetworkId(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-700 font-medium"
                >
                    <option value="">-- Sélectionner un réseau --</option>
                    {networks.map(n => (
                    <option key={n.id} value={n.id}>{n.name} ({n.power_kw} kW)</option>
                    ))}
                </select>
                
                {/* Selected Network Summary (Visible Feedback) */}
                {currentNetwork && (
                    <div className="mt-3 p-3 bg-blue-50/50 rounded-xl border border-blue-100 flex items-center justify-between text-sm animate-in fade-in group relative">
                        <div className="flex flex-col">
                            <span className="font-bold text-slate-700 flex items-center gap-2">
                                {currentNetwork.name}
                                {onManageNetwork && (
                                    <button 
                                        onClick={() => onManageNetwork(currentNetwork.id)}
                                        className="p-1 hover:bg-blue-100 rounded-lg text-blue-600 transition-colors"
                                        title="Modifier les règles tarifaires"
                                    >
                                        <ExternalLink className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </span>
                            <span className="text-slate-500 text-xs mt-0.5">
                                {currentNetwork.pricing_rules.length > 0
                                    ? `${currentNetwork.pricing_rules.length} règles tarifaires` 
                                    : `Aucune règle définie (0€)`}
                            </span>
                        </div>
                        <span className={`px-2 py-1 rounded text-xs font-bold ${currentNetwork.charger_type === 'DC' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'}`}>
                            {currentNetwork.charger_type} {currentNetwork.power_kw} kW
                        </span>
                    </div>
                )}
                </div>

                {/* Payment Card Selection */}
                <div>
                <label className="block text-sm font-medium text-slate-700 mb-2 flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-slate-400" />
                    Carte / Abonnement
                </label>
                <div className="relative">
                    <select 
                        value={selectedCard}
                        onChange={e => setSelectedCard(e.target.value)}
                        className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-700 font-medium appearance-none"
                    >
                        <option value="">(Aucune / Défaut)</option>
                        {availableCards.map(c => (
                            <option key={c} value={c}>{c}</option>
                        ))}
                    </select>
                    <div className="absolute inset-y-0 right-0 flex items-center px-3 pointer-events-none text-slate-500">
                        <svg className="w-4 h-4 fill-current" viewBox="0 0 20 20"><path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" fillRule="evenodd"></path></svg>
                    </div>
                </div>
                <div className="flex items-center justify-between mt-1">
                    <p className="text-[10px] text-slate-400 ml-1">
                        Sélectionnez une carte pour voir si un tarif préférentiel s'applique.
                        {availableCards.length === 0 && selectedNetworkId && " (Aucune carte configurée sur ce réseau)"}
                    </p>
                    {/* Badge Abonnement à coté du selecteur */}
                    {result?.is_subscription && (
                        <span className="text-[10px] bg-purple-100 text-purple-700 border border-purple-200 px-1.5 py-0.5 rounded font-bold animate-in fade-in flex items-center gap-1">
                            <BadgeCheck className="w-3 h-3" /> Tarif Abonnement
                        </span>
                    )}
                </div>
                </div>

                {/* Battery Controls Section */}
                <div>
                <div className="flex justify-between items-center mb-4">
                    <div className="flex items-center gap-2">
                        <label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                            <BatteryCharging className="w-4 h-4 text-emerald-600" />
                            Charge de la batterie
                        </label>
                        <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">
                            +{endPercent - startPercent}%
                        </span>
                    </div>
                    <span className="text-xs font-bold text-slate-400 bg-slate-100 px-2 py-1 rounded hidden sm:inline-block">
                        Capacité: {batteryCapacity} kWh
                    </span>
                </div>

                {/* Visual Bar */}
                <div className="relative h-6 bg-slate-100 rounded-lg mb-6 overflow-hidden border border-slate-200">
                    <div 
                    className="absolute top-0 bottom-0 bg-slate-300 transition-all duration-300 border-r border-white/50"
                    style={{ left: 0, width: `${startPercent}%` }}
                    />
                    <div 
                    className="absolute top-0 bottom-0 bg-gradient-to-r from-emerald-400 to-emerald-500 transition-all duration-300"
                    style={{ left: `${startPercent}%`, width: `${endPercent - startPercent}%` }}
                    />
                    <div className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-slate-500 mix-blend-multiply pointer-events-none">
                        {startPercent}% <span className="mx-1">→</span> {endPercent}%
                    </div>
                </div>

                {/* Steppers Control */}
                <div className="grid grid-cols-2 gap-4 md:gap-8">
                    {/* START CONTROL */}
                    <div className="bg-slate-50 p-2 rounded-xl border border-slate-100">
                        <div className="text-xs text-slate-500 mb-2 text-center font-bold uppercase tracking-wider">Départ</div>
                        <div className="flex items-center justify-between bg-white rounded-lg border border-slate-200 p-1 shadow-sm">
                            <button 
                                onClick={() => updateStart(startPercent - 5)}
                                className="w-10 h-10 flex items-center justify-center text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors active:scale-95"
                            >
                                <Minus className="w-5 h-5" />
                            </button>
                            <div className="flex-1 px-2 relative">
                                <input 
                                    type="number" 
                                    min="0" max="100"
                                    value={startPercent}
                                    onChange={(e) => updateStart(Number(e.target.value))}
                                    className="w-full text-center font-bold text-xl text-slate-800 bg-transparent outline-none p-0"
                                />
                                <span className="absolute top-1 right-1 text-[10px] text-slate-400 pointer-events-none">%</span>
                            </div>
                            <button 
                                onClick={() => updateStart(startPercent + 5)}
                                className="w-10 h-10 flex items-center justify-center text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors active:scale-95"
                            >
                                <Plus className="w-5 h-5" />
                            </button>
                        </div>
                    </div>

                    {/* END CONTROL */}
                    <div className="bg-emerald-50/50 p-2 rounded-xl border border-emerald-100">
                        <div className="text-xs text-emerald-700 mb-2 text-center font-bold uppercase tracking-wider">Cible</div>
                         <div className="flex items-center justify-between bg-white rounded-lg border border-emerald-200 p-1 shadow-sm">
                            <button 
                                onClick={() => updateEnd(endPercent - 5)}
                                className="w-10 h-10 flex items-center justify-center text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors active:scale-95"
                            >
                                <Minus className="w-5 h-5" />
                            </button>
                            <div className="flex-1 px-2 relative">
                                <input 
                                    type="number" 
                                    min="0" max="100"
                                    value={endPercent}
                                    onChange={(e) => updateEnd(Number(e.target.value))}
                                    className="w-full text-center font-bold text-xl text-emerald-600 bg-transparent outline-none p-0"
                                />
                                <span className="absolute top-1 right-1 text-[10px] text-emerald-300 pointer-events-none">%</span>
                            </div>
                            <button 
                                onClick={() => updateEnd(endPercent + 5)}
                                className="w-10 h-10 flex items-center justify-center text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors active:scale-95"
                            >
                                <Plus className="w-5 h-5" />
                            </button>
                        </div>
                    </div>
                </div>
                
                </div>

                {/* Time Slot Input (Conditionally Visible) */}
                {hasTimeRules && (
                    <div className="animate-in fade-in slide-in-from-top-4">
                        <label className="block text-sm font-medium text-slate-700 mb-2">Heure de début de charge</label>
                        <input 
                            type="time" 
                            value={startTime}
                            onChange={(e) => setStartTime(e.target.value)}
                            className="w-full p-4 text-xl font-bold bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-center text-slate-900 shadow-sm"
                        />
                        <div className="text-xs text-slate-500 mt-2 text-center">
                            Ce réseau applique des tarifs différents selon l'heure.
                        </div>
                    </div>
                )}
            </div>
            </div>

            {/* Result Panel */}
            <div className="flex flex-col gap-4">
            <div className={`bg-slate-900 text-white p-6 rounded-2xl shadow-xl transition-all ${result ? 'opacity-100 translate-y-0' : 'opacity-50 translate-y-4'}`}>
                <div className="flex justify-between items-start mb-6">
                    <h3 className="text-slate-400 text-sm font-medium uppercase tracking-wider">Estimation du coût</h3>
                    {currentNetwork && (
                        <div className={`flex items-center gap-1.5 text-xs font-medium ${confidenceColor} bg-white/5 px-2 py-1 rounded`}>
                            <AlertTriangle className="w-3 h-3" />
                            {sampleCount > 5 ? 'Fiabilité Élevée' : sampleCount > 0 ? 'Fiabilité Moyenne' : 'Fiabilité Faible'}
                        </div>
                    )}
                </div>
                
                {result ? (
                <div className="space-y-6">
                    
                    {/* DURATION ROW */}
                    <div className="flex items-end justify-between border-b border-slate-700 pb-4">
                    <div className="flex items-center gap-3 text-slate-300">
                        <Clock className="w-5 h-5" />
                        <span>Durée estimée</span>
                        <InfoTooltip text={`Cette plage de +/- ${variancePct} est calculée selon la fiabilité des données (${sampleCount} sessions analysées).`} />
                    </div>
                    <div className="text-right">
                        <div className="text-2xl font-bold">
                            {Math.floor(result.duration_minutes / 60)}h {result.duration_minutes % 60}m
                        </div>
                        {result.duration_min && result.duration_max && result.duration_min !== result.duration_max && (
                            <div className="text-xs text-slate-500">
                                Entre {Math.floor(result.duration_min/60)}h{result.duration_min%60} et {Math.floor(result.duration_max/60)}h{result.duration_max%60}
                            </div>
                        )}
                    </div>
                    </div>

                    {/* ENERGY ROW */}
                    <div className="flex items-end justify-between border-b border-slate-700 pb-4">
                        <div className="flex items-center gap-3 text-slate-300">
                            <Zap className="w-5 h-5" />
                            <span>Énergie Facturée</span>
                            <InfoTooltip text={`Inclut les pertes. La marge d'erreur de +/- ${variancePct} dépend de la quantité de données historiques disponibles.`} />
                        </div>
                        <div className="text-right">
                            <div className="text-2xl font-bold text-blue-400">
                                {result.gross_kwh} <span className="text-sm font-normal text-slate-400">kWh</span>
                            </div>
                            {result.gross_kwh_min && result.gross_kwh_max && result.gross_kwh_min !== result.gross_kwh_max && (
                                <div className="text-xs text-slate-500">
                                    Entre {result.gross_kwh_min} et {result.gross_kwh_max} kWh
                                </div>
                            )}
                        </div>
                    </div>

                    {/* COST ROW - HARMONIZED */}
                    <div className="flex items-end justify-between border-b border-slate-700 pb-4">
                        <div className="flex flex-col justify-center gap-1">
                            <div className="flex items-center gap-3 text-slate-300">
                                <Euro className="w-5 h-5" />
                                <span>Total à payer</span>
                                <InfoTooltip text={`Fourchette de +/- ${variancePct} basée sur la fiabilité actuelle. L'enrichissement de l'historique réduira cette marge.`} />
                            </div>
                            {result.is_subscription && (
                                 <span className="text-[10px] bg-purple-900 text-purple-200 px-1.5 py-0.5 rounded font-bold uppercase tracking-wide border border-purple-700/50 flex items-center gap-1 w-fit ml-8">
                                    <BadgeCheck className="w-3 h-3" /> Tarif Abonnement
                                 </span>
                            )}
                        </div>
                        
                        <div className="text-right">
                            <div className="text-2xl font-bold text-emerald-400">
                                {result.cost_total} <span className="text-sm font-normal text-slate-400">€</span>
                            </div>
                            {result.cost_min && result.cost_max && result.cost_min !== result.cost_max && (
                                <div className="text-xs text-slate-500">
                                    Entre {result.cost_min.toFixed(2)} et {result.cost_max.toFixed(2)} €
                                </div>
                            )}
                        </div>
                    </div>
                    
                    {/* FOOTER DETAILS */}
                    <div className="pt-2 space-y-3">
                        {result.applied_rule_name && (
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2 text-[10px] text-slate-400 uppercase font-bold tracking-wider shrink-0">
                                    <Info className="w-3 h-3" /> Tarif Appliqué
                                </div>
                                <div className="text-sm font-medium text-indigo-300 truncate text-right ml-4">
                                    {result.applied_rule_name}
                                </div>
                            </div>
                        )}

                        {/* Modification Ici : Affichage du Prix Unitaire ESTIMÉ au lieu de la moyenne historique globale */}
                        <div className="flex justify-between items-center text-xs bg-slate-800/50 p-2 rounded">
                            <span className="text-slate-400">Prix unitaire estimé :</span>
                            <span className="font-bold text-slate-200">
                                {(result.cost_total / (result.gross_kwh || 1)).toFixed(2)} €/kWh
                            </span>
                        </div>
                    </div>
                </div>
                ) : (
                <div className="h-48 flex items-center justify-center text-slate-600">
                    En attente des paramètres...
                </div>
                )}
            </div>

            {result && (
                <button 
                onClick={handleSave}
                disabled={saving}
                className={`w-full py-4 rounded-xl font-bold transition-colors flex items-center justify-center gap-2 shadow-sm ${
                    saving 
                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200' 
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
                >
                {saving ? (
                    <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Sauvegarde en cours...
                    </>
                ) : (
                    <>
                    <Save className="w-5 h-5" />
                    Sauvegarder cette estimation
                    </>
                )}
                </button>
            )}
            </div>
        </div>

        {/* History Section */}
        <div className="mt-8 border-t border-slate-200 pt-8 animate-in slide-in-from-bottom-4">
            <h3 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-2">
                <History className="w-6 h-6 text-slate-500" /> Historique des estimations
            </h3>
            
            {loadingHistory && estimations.length === 0 ? (
                <div className="text-center py-12 text-slate-400 flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" /> Chargement de l'historique...
                </div>
            ) : estimations.length === 0 ? (
            <div className="text-center py-12 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-slate-400">
                Aucune estimation enregistrée pour le moment.
            </div>
            ) : (
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-slate-500 font-medium">
                    <tr>
                        <th className="px-6 py-4">Date</th>
                        <th className="px-6 py-4">Réseau</th>
                        <th className="px-6 py-4">Énergie</th>
                        <th className="px-6 py-4">Durée</th>
                        <th className="px-6 py-4">Coût Total</th>
                        <th className="px-6 py-4 text-right">Actions</th>
                    </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                    {estimations.map((est) => (
                        <tr key={est.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-6 py-4 text-slate-500">
                            {est.created_at ? new Date(est.created_at).toLocaleDateString() : '-'}
                            <span className="text-xs ml-2 text-slate-400">
                            {est.created_at ? new Date(est.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : ''}
                            </span>
                        </td>
                        <td className="px-6 py-4">
                            <div className="font-bold text-slate-800">{est.network_name_snapshot}</div>
                            <div className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                            {est.start_time_snapshot ? (
                                <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {est.start_time_snapshot}</span>
                            ) : (
                                <>
                                {est.period === 'DAY' ? <Sun className="w-3 h-3 text-amber-500" /> : <Moon className="w-3 h-3 text-indigo-500" />}
                                {est.period === 'DAY' ? 'Jour' : 'Nuit'}
                                </>
                            )}
                            {est.payment_card && (
                                <span className="flex items-center gap-1 ml-2 pl-2 border-l border-slate-200">
                                    <CreditCard className="w-3 h-3" /> {est.payment_card}
                                </span>
                            )}
                            </div>
                        </td>
                        <td className="px-6 py-4">
                            <div className="font-medium text-slate-700">{est.kwh_requested} kWh</div>
                            {est.start_percent !== undefined && est.end_percent !== undefined ? (
                            <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                                <Battery className="w-3 h-3 text-slate-400" />
                                {est.start_percent}% <span className="text-slate-300">→</span> {est.end_percent}%
                            </div>
                            ) : (
                                <div className="text-xs text-slate-400 mt-0.5">{est.cost_kwh} €/kWh</div>
                            )}
                        </td>
                        <td className="px-6 py-4 text-slate-600">
                            {Math.floor(est.duration_minutes / 60)}h {est.duration_minutes % 60}m
                        </td>
                        <td className="px-6 py-4">
                            <span className="font-bold text-slate-900 bg-slate-100 px-2 py-1 rounded">
                            {est.cost_total} €
                            </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                            <div className="flex justify-end gap-2">
                                <button 
                                onClick={() => handleLoad(est)}
                                className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                title="Charger dans le calculateur"
                                >
                                <RotateCcw className="w-4 h-4" />
                                </button>
                                <button 
                                onClick={() => handleDelete(est.id)}
                                className={`p-2 rounded-lg transition-all duration-200 ${
                                    deleteConfirmId === est.id 
                                    ? 'bg-red-500 text-white shadow-md scale-110' 
                                    : 'text-slate-400 hover:text-red-600 hover:bg-red-50'
                                }`}
                                title={deleteConfirmId === est.id ? "Cliquez pour confirmer" : "Supprimer"}
                                >
                                <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        </td>
                        </tr>
                    ))}
                    </tbody>
                </table>
                </div>
            </div>
            )}
        </div>
      </div>

      <ConfirmModal
        isOpen={!!saveError}
        onClose={() => setSaveError(null)}
        onConfirm={() => setSaveError(null)}
        title="Erreur"
        message={saveError}
        confirmLabel="Fermer"
        cancelLabel={null}
        variant="danger"
      />
    </div>
  );
};
