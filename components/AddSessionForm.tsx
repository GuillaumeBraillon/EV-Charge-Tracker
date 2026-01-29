
import React, { useState, useEffect, useRef } from 'react';
import { ChargingSession, ChargingNetwork } from '../types';
import { Save, AlertCircle, ArrowRight, Wand2, X, Eraser, Loader2, MessageSquare } from 'lucide-react';

interface AddSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  lastSession: ChargingSession | null;
  initialData?: ChargingSession | null; // Used for EDITING
  defaultValues?: Partial<ChargingSession> | null; // Used for DUPLICATING
  sessions: ChargingSession[]; 
  existingLocations: string[];
  networks: ChargingNetwork[]; 
  existingPaymentMethods: string[];
  existingPowers: number[];
  onSubmit: (session: Omit<ChargingSession, 'id'>) => Promise<void>;
}

const DRAFT_KEY = 'ev_tracker_draft_session';

export const AddSessionModal: React.FC<AddSessionModalProps> = ({ 
  isOpen, onClose, lastSession, initialData, defaultValues, 
  sessions, existingLocations, networks, existingPaymentMethods, existingPowers, onSubmit 
}) => {
  const [loading, setLoading] = useState(false);
  const [autofilled, setAutofilled] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false); // Security flag to prevent early auto-save

  // Helper: Convert Date (or UTC string) to Local ISO String (YYYY-MM-DDThh:mm) for input
  const toLocalISOString = (dateStr?: string) => {
    const date = dateStr ? new Date(dateStr) : new Date();
    const offset = date.getTimezoneOffset() * 60000;
    const localDate = new Date(date.getTime() - offset);
    return localDate.toISOString().slice(0, 16);
  };

  // Generate defaults based on current props (re-evaluated when modal opens)
  const getDefaults = () => ({
    start_time: toLocalISOString(),
    location: '',
    payment_card: '',
    network: '',
    charger_type: 'DC' as 'AC' | 'DC',
    power_kw: '' as number | string, 
    percent_start: 20 as number | string, // Fixed 20%
    percent_end: 80 as number | string,
    kwh_recharged: 0,
    cost_euro: 0,
    mileage_km: (lastSession ? lastSession.mileage_km + 200 : 0),
    duration_minutes: 0,
    remarks: ''
  });

  const [form, setForm] = useState(getDefaults());
  
  // Reference to track the "clean" state for comparison
  const baseStateRef = useRef<any>(null);

  // 1. INITIALIZATION LOGIC
  useEffect(() => {
    if (isOpen) {
      const defaults = getDefaults();
      baseStateRef.current = defaults; // Store baseline for dirty check

      if (initialData) {
        // EDIT MODE: Load existing data
        setForm({
          ...defaults,
          ...initialData,
          start_time: toLocalISOString(initialData.start_time),
          power_kw: initialData.power_kw,
          percent_start: initialData.percent_start,
          percent_end: initialData.percent_end,
          kwh_recharged: initialData.kwh_recharged,
          cost_euro: initialData.cost_euro,
          mileage_km: initialData.mileage_km,
          duration_minutes: initialData.duration_minutes,
          remarks: initialData.remarks || ''
        });
        setHasDraft(false);
      } else if (defaultValues) {
        // DUPLICATE MODE: Load default values
        setForm({ ...defaults, ...defaultValues });
        setHasDraft(false);
      } else {
        // NEW MODE: Check for Draft
        const savedDraft = localStorage.getItem(DRAFT_KEY);
        if (savedDraft) {
          try {
            const parsed = JSON.parse(savedDraft);
            
            // Only use draft if it has meaningful data (simple check)
            // Or just trust it. We merge with defaults to ensure structure.
            const merged = { ...defaults, ...parsed };
            
            // Fix: If draft had "start_time" from long ago, we might want to keep it OR reset it.
            // Currently keeping draft time as user might have set it.
            
            setForm(merged);
            setHasDraft(true);
          } catch (e) {
            console.error("Draft parse error", e);
            setForm(defaults);
          }
        } else {
           // No draft, fresh start
           setForm(defaults);
           setHasDraft(false);
        }
      }
      setIsLoaded(true); // Allow auto-save to start
    } else {
        setIsLoaded(false);
        setHasDraft(false);
    }
  }, [isOpen, initialData, defaultValues]); // Depend only on open state and mode props

  // 2. AUTO-SAVE LOGIC (Only for NEW sessions, and only if LOADED)
  useEffect(() => {
    if (isOpen && isLoaded && !initialData && !defaultValues) {
      const timeoutId = setTimeout(() => {
        // Dirty check: Only save if different from defaults (ignoring seconds in time if needed, but strict check is safer)
        // We exclude start_time from dirty check to avoid auto-saving just because seconds ticked? 
        // No, let's keep it simple: if form string differs from base string.
        
        // Exclude time from dirty check to avoid "Empty draft" created just by opening modal
        const { start_time: t1, ...formRest } = form;
        const { start_time: t2, ...baseRest } = baseStateRef.current || {};
        
        if (JSON.stringify(formRest) !== JSON.stringify(baseRest)) {
            localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
        }
      }, 500);
      return () => clearTimeout(timeoutId);
    }
  }, [form, isOpen, isLoaded, initialData, defaultValues]);

  const clearDraft = () => {
      localStorage.removeItem(DRAFT_KEY);
      const defaults = getDefaults();
      setForm(defaults);
      baseStateRef.current = defaults;
      setHasDraft(false);
  };

  const handleLocationChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newLocation = e.target.value;
    let updates = {};
    let matched = false;

    // Autofill logic only for new/draft sessions
    if (!initialData) {
        const previousVisit = sessions.find(s => s.location.toLowerCase() === newLocation.toLowerCase());
        if (previousVisit) {
            updates = {
                network: previousVisit.network,
                payment_card: previousVisit.payment_card,
                charger_type: previousVisit.charger_type,
                power_kw: previousVisit.power_kw
            };
            matched = true;
        }
    }
    
    setForm(prev => ({ ...prev, location: newLocation, ...updates }));
    if (matched) {
        setAutofilled(true);
        setTimeout(() => setAutofilled(false), 3000);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const matchedNetwork = networks.find(n => n.name.toLowerCase() === form.network.trim().toLowerCase());
      const network_id = matchedNetwork ? matchedNetwork.id : undefined;

      const payload = {
        ...form,
        start_time: new Date(form.start_time).toISOString(),
        power_kw: Number(form.power_kw),
        percent_start: Number(form.percent_start),
        percent_end: Number(form.percent_end),
        kwh_recharged: Number(form.kwh_recharged),
        cost_euro: Number(form.cost_euro),
        mileage_km: Number(form.mileage_km),
        duration_minutes: Number(form.duration_minutes),
        network_id: network_id
      };
      
      await onSubmit(payload);
      
      // Success: Clear draft and close
      if (!initialData) {
          localStorage.removeItem(DRAFT_KEY);
      }
      onClose();
    } catch (error) {
      console.error(error);
      alert("Erreur lors de l'enregistrement");
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const inputClass = "w-full p-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow outline-none text-slate-700 text-sm";
  const labelClass = "block text-xs font-bold text-slate-500 mb-1 ml-1 uppercase tracking-wide";
  const networkNames = Array.from(new Set(networks.map(n => n.name))).sort();

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl flex flex-col max-h-[95vh] overflow-hidden animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-white shrink-0">
            <div>
                <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                    {initialData ? 'Modifier la session' : 'Nouvelle session'}
                    {hasDraft && !initialData && (
                        <span className="text-[10px] bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full font-medium animate-pulse">
                            Brouillon récupéré
                        </span>
                    )}
                </h3>
                <p className="text-xs text-slate-400">
                    {initialData ? 'Modification de l\'historique' : 'Les données sont sauvegardées automatiquement.'}
                </p>
            </div>
            <div className="flex gap-2">
                {!initialData && (
                    <button 
                        type="button" 
                        onClick={clearDraft} 
                        className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-full transition-colors"
                        title="Effacer le formulaire"
                    >
                        <Eraser className="w-5 h-5" />
                    </button>
                )}
                <button 
                    onClick={onClose} 
                    className="p-2 bg-slate-50 rounded-full hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition-colors"
                >
                    <X className="w-5 h-5" />
                </button>
            </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50">
            <form id="sessionForm" onSubmit={handleSubmit} className="space-y-5">
                
                {/* Section 1: Context */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                    <label className={labelClass}>Date & Heure</label>
                    <input 
                        type="datetime-local" 
                        value={form.start_time}
                        onChange={e => setForm({...form, start_time: e.target.value})}
                        className={inputClass}
                        required
                    />
                    </div>
                    <div className="relative">
                    <label className={labelClass}>
                        Lieu
                        {autofilled && (
                            <span className="ml-2 text-[10px] bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full inline-flex items-center gap-1 animate-in fade-in zoom-in">
                                <Wand2 className="w-3 h-3" /> Auto
                            </span>
                        )}
                    </label>
                    <input 
                        type="text" 
                        list="location-suggestions"
                        placeholder="Ex: Ionity Aire de..."
                        value={form.location}
                        onChange={handleLocationChange}
                        className={inputClass}
                        required
                        autoComplete="off"
                    />
                    <datalist id="location-suggestions">
                        {existingLocations.map((loc, index) => (
                        <option key={index} value={loc} />
                        ))}
                    </datalist>
                    </div>
                    <div>
                    <label className={labelClass}>Réseau</label>
                    <input 
                        type="text"
                        list="network-suggestions"
                        placeholder="Ex: Tesla, Ionity..."
                        value={form.network}
                        onChange={e => setForm({...form, network: e.target.value})}
                        className={inputClass}
                        autoComplete="off"
                    />
                    <datalist id="network-suggestions">
                        {networkNames.map((name, index) => (
                        <option key={index} value={name} />
                        ))}
                    </datalist>
                    </div>
                    <div>
                    <label className={labelClass}>Moyen de paiement</label>
                    <input 
                        type="text"
                        list="payment-suggestions"
                        placeholder="Ex: Chargemap, CB..."
                        value={form.payment_card}
                        onChange={e => setForm({...form, payment_card: e.target.value})}
                        className={inputClass}
                        autoComplete="off"
                    />
                    <datalist id="payment-suggestions">
                        {existingPaymentMethods.map((pm, index) => (
                        <option key={index} value={pm} />
                        ))}
                    </datalist>
                    </div>
                </div>
                </div>

                {/* Section 2: Technical */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-3 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" /> Données de charge
                </h3>
                
                <div className="grid grid-cols-2 gap-4 mb-4">
                    <div>
                        <label className={labelClass}>Type</label>
                        <div className="flex gap-2">
                        {['AC', 'DC'].map((type) => (
                            <button
                            key={type}
                            type="button"
                            onClick={() => setForm({...form, charger_type: type as 'AC'|'DC'})}
                            className={`flex-1 py-2 rounded-lg font-bold text-xs transition-all ${
                                form.charger_type === type 
                                ? (type === 'DC' ? 'bg-amber-100 text-amber-700 ring-1 ring-amber-500' : 'bg-blue-600 text-white shadow-md')
                                : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                            }`}
                            >
                            {type}
                            </button>
                        ))}
                        </div>
                    </div>
                    <div>
                        <label className={labelClass}>Puissance (kW)</label>
                        <input 
                        type="number" 
                        step="0.1"
                        list="power-suggestions"
                        value={form.power_kw}
                        onChange={e => setForm({...form, power_kw: e.target.value})}
                        className={inputClass}
                        autoComplete="off"
                        placeholder="Ex: 22"
                        />
                        <datalist id="power-suggestions">
                        {existingPowers.map((p, index) => (
                            <option key={index} value={p} />
                        ))}
                        </datalist>
                    </div>
                </div>

                <div className="grid grid-cols-12 gap-2 items-center mb-4 bg-slate-50 p-2 rounded-xl border border-slate-100">
                    <div className="col-span-5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase text-center block mb-1">Départ</label>
                    <input 
                        type="number" 
                        min="0" max="100"
                        value={form.percent_start}
                        onChange={e => setForm({...form, percent_start: e.target.value === '' ? '' : Number(e.target.value)})}
                        className="w-full text-center font-bold text-xl bg-transparent border-b-2 border-slate-200 focus:border-blue-500 outline-none p-1 text-slate-700"
                    />
                    </div>
                    <div className="col-span-2 flex justify-center text-slate-300">
                      <ArrowRight className="w-5 h-5" />
                    </div>
                    <div className="col-span-5">
                    <label className="text-[10px] font-bold text-emerald-500 uppercase text-center block mb-1">Fin</label>
                    <input 
                        type="number" 
                        min="0" max="100"
                        value={form.percent_end}
                        onChange={e => setForm({...form, percent_end: e.target.value === '' ? '' : Number(e.target.value)})}
                        className="w-full text-center font-bold text-xl bg-transparent border-b-2 border-emerald-200 focus:border-emerald-500 outline-none p-1 text-emerald-600"
                    />
                    </div>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                    <div>
                    <label className={labelClass}>Énergie (kWh)</label>
                    <input 
                        type="number" step="0.1"
                        value={form.kwh_recharged}
                        onChange={e => setForm({...form, kwh_recharged: Number(e.target.value)})}
                        className={inputClass}
                    />
                    </div>
                    <div>
                    <label className={labelClass}>Coût (€)</label>
                    <input 
                        type="number" step="0.01"
                        value={form.cost_euro}
                        onChange={e => setForm({...form, cost_euro: Number(e.target.value)})}
                        className={inputClass}
                    />
                    </div>
                </div>
                </div>

                {/* Section 3: Odometry */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <div className="grid grid-cols-2 gap-4">
                    <div>
                    <label className={labelClass}>Kilométrage (Total)</label>
                    <input 
                        type="number"
                        value={form.mileage_km}
                        onChange={e => setForm({...form, mileage_km: Number(e.target.value)})}
                        className={inputClass}
                    />
                    {lastSession && !initialData && (
                        <p className="text-[10px] text-slate-400 mt-1 ml-1">
                        Précédent: {lastSession.mileage_km} km
                        </p>
                    )}
                    </div>
                    <div>
                    <label className={labelClass}>Durée (min)</label>
                    <input 
                        type="number"
                        value={form.duration_minutes}
                        onChange={e => setForm({...form, duration_minutes: Number(e.target.value)})}
                        className={inputClass}
                    />
                    </div>
                </div>
                </div>

                {/* Section 4: Remarks */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                    <label className={labelClass}><span className="flex items-center gap-1"><MessageSquare className="w-3 h-3" /> Remarques (Optionnel)</span></label>
                    <textarea 
                        rows={3}
                        value={form.remarks}
                        onChange={e => setForm({...form, remarks: e.target.value})}
                        className={inputClass + " resize-none"}
                        placeholder="Ex: Borne défectueuse, charge offerte..."
                    />
                </div>
            </form>
        </div>

        {/* Footer */}
        <div className="p-4 bg-white border-t border-slate-100 flex gap-3 shrink-0">
          <button 
            type="button" 
            onClick={onClose}
            className="px-6 py-3 bg-white border border-slate-200 text-slate-600 font-bold rounded-xl hover:bg-slate-50 transition-colors"
          >
            Annuler
          </button>
          <button 
            type="submit" 
            form="sessionForm"
            disabled={loading}
            className="flex-1 px-6 py-3 bg-blue-600 text-white font-bold rounded-xl shadow-lg shadow-blue-600/20 hover:bg-blue-700 transition-all flex items-center justify-center gap-2"
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
            {initialData ? 'Mettre à jour' : 'Enregistrer'}
          </button>
        </div>
      </div>
    </div>
  );
};
