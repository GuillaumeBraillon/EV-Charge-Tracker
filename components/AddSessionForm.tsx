
import React, { useState, useEffect, useRef } from 'react';
import { ChargingSession, ChargingNetwork } from '../types';
import { Save, AlertCircle, ArrowRight, Wand2, X, Eraser, Loader2, MessageSquare, PlayCircle, StopCircle, Zap, MapPin, CreditCard, ChevronRight, ChevronLeft, Battery, Trash2 } from 'lucide-react';
import { DRAFT_KEY } from '../App';
import { ConfirmModal } from './ConfirmModal';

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

// Custom Slider Component for Better Mobile UX
const RangeSlider = ({ value, onChange, min = 0, max = 100, step = 1, label, colorClass = "bg-blue-600" }: any) => {
    const percentage = ((value - min) / (max - min)) * 100;
    
    // Helper to dismiss keyboard immediately when touching slider
    const dismissKeyboard = () => {
        if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }
    };

    return (
        <div 
            className="w-full select-none touch-none"
            onTouchStart={dismissKeyboard}
            onMouseDown={dismissKeyboard}
        >
            <div className="flex justify-between items-end mb-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wide">{label}</label>
                <span className={`text-xl font-bold ${colorClass.replace('bg-', 'text-')}`}>{value}%</span>
            </div>
            <div className="relative h-10 flex items-center">
                <input 
                    type="range" 
                    min={min} max={max} step={step}
                    value={value}
                    onChange={(e) => onChange(Number(e.target.value))}
                    className="absolute w-full h-full opacity-0 cursor-pointer z-20"
                />
                <div className="w-full h-4 bg-slate-100 rounded-full overflow-hidden relative z-10 border border-slate-200">
                    <div 
                        className={`h-full ${colorClass} transition-all duration-75 ease-out`} 
                        style={{ width: `${percentage}%` }}
                    />
                </div>
                <div 
                    className="absolute h-8 w-8 bg-white border-2 border-slate-200 rounded-full shadow-md z-10 pointer-events-none transition-all duration-75 ease-out flex items-center justify-center"
                    style={{ left: `calc(${percentage}% - 16px)` }}
                >
                    <div className={`w-2 h-2 rounded-full ${colorClass}`}></div>
                </div>
            </div>
        </div>
    );
};

export const AddSessionModal: React.FC<AddSessionModalProps> = ({ 
  isOpen, onClose, lastSession, initialData, defaultValues, 
  sessions, existingLocations, networks, existingPaymentMethods, existingPowers, onSubmit 
}) => {
  const [loading, setLoading] = useState(false);
  const [autofilled, setAutofilled] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [showConfirmCancel, setShowConfirmCancel] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  // STEPPER STATE: 'start' (Context, Battery Start) -> 'end' (Battery End, Cost, Odo)
  const [step, setStep] = useState<'start' | 'end'>('start');

  // Helper: Convert Date (or UTC string) to Local ISO String (YYYY-MM-DDThh:mm)
  const toLocalISOString = (dateStr?: string) => {
    const date = dateStr ? new Date(dateStr) : new Date();
    const offset = date.getTimezoneOffset() * 60000;
    const localDate = new Date(date.getTime() - offset);
    return localDate.toISOString().slice(0, 16);
  };

  // Generate defaults
  const getDefaults = () => ({
    start_time: toLocalISOString(),
    location: '',
    payment_card: '',
    network: '',
    charger_type: 'DC' as 'AC' | 'DC',
    power_kw: '' as number | string, 
    percent_start: 20 as number,
    percent_end: 80 as number,
    kwh_recharged: '' as number | string,
    cost_euro: '' as number | string,
    mileage_km: (lastSession ? lastSession.mileage_km + 200 : '') as number | string,
    duration_minutes: '' as number | string,
    remarks: ''
  });

  const [form, setForm] = useState(getDefaults());
  
  // Initialize
  useEffect(() => {
    if (isOpen) {
      if (initialData) {
        // EDIT MODE
        setForm({
          ...getDefaults(), // Ensure structure
          ...initialData,
          start_time: toLocalISOString(initialData.start_time),
          // Ensure numbers are numbers
          percent_start: Number(initialData.percent_start),
          percent_end: Number(initialData.percent_end),
        });
        setHasDraft(false);
        setStep('start'); // Or smart detect? Let's start at beginning for edit
      } else if (defaultValues) {
        // DUPLICATE MODE
        setForm({ ...getDefaults(), ...defaultValues });
        setHasDraft(false);
        setStep('start');
      } else {
        // NEW MODE: Check for Draft
        const savedDraft = localStorage.getItem(DRAFT_KEY);
        if (savedDraft) {
          try {
            const parsed = JSON.parse(savedDraft);
            setForm({ ...getDefaults(), ...parsed });
            setHasDraft(true);
            
            // Smart Resume: If location is set, assume we want to finish
            if (parsed.location && parsed.network) {
                setStep('end');
            } else {
                setStep('start');
            }
          } catch (e) {
            setForm(getDefaults());
          }
        } else {
           setForm(getDefaults());
           setHasDraft(false);
           setStep('start');
        }
      }
      setIsLoaded(true);
    } else {
        setIsLoaded(false);
        // Reset step on close to ensure fresh start animation next time
        setTimeout(() => setStep('start'), 300); 
    }
  }, [isOpen, initialData, defaultValues]);

  // AUTO-SAVE DRAFT
  useEffect(() => {
    if (isOpen && isLoaded && !initialData && !defaultValues) {
      const timeoutId = setTimeout(() => {
        // Save everything to local storage
        localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
      }, 500);
      return () => clearTimeout(timeoutId);
    }
  }, [form, isOpen, isLoaded, initialData, defaultValues]);

  // SCROLL HELPER FOR INPUTS
  const handleInputFocus = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      // Use 'start' block to put input at top of view (avoiding keyboard)
      // 'scroll-mt-24' CSS class provides margin for header
      const target = e.target;
      setTimeout(() => {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 400);
  };

  const handleCancelClick = () => {
      setShowConfirmCancel(true);
  };

  const confirmCancel = () => {
      // Clear local storage logic must happen and prevent auto-save from recreating it immediately
      localStorage.removeItem(DRAFT_KEY);
      setForm(getDefaults());
      setHasDraft(false);
      setShowConfirmCancel(false);
      // Important: Close modal directly
      onClose();
  };

  const handleLocationChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newLocation = e.target.value;
    let updates = {};
    let matched = false;

    // Autofill logic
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

  const handleSubmit = async (e?: React.FormEvent) => {
    if(e) e.preventDefault();
    setLoading(true);
    try {
      const matchedNetwork = networks.find(n => n.name.toLowerCase() === form.network.trim().toLowerCase());
      const network_id = matchedNetwork ? matchedNetwork.id : undefined;

      const payload = {
        ...form,
        start_time: new Date(form.start_time).toISOString(),
        power_kw: Number(form.power_kw) || 0,
        percent_start: Number(form.percent_start),
        percent_end: Number(form.percent_end),
        kwh_recharged: Number(form.kwh_recharged) || 0,
        cost_euro: Number(form.cost_euro) || 0,
        mileage_km: Number(form.mileage_km) || 0,
        duration_minutes: Number(form.duration_minutes) || 0,
        network_id: network_id
      };
      
      await onSubmit(payload);
      
      if (!initialData) {
          localStorage.removeItem(DRAFT_KEY);
      }
      onClose();
    } catch (error) {
      console.error(error);
      setErrorMsg("Une erreur technique est survenue lors de l'enregistrement. Veuillez réessayer.");
    } finally {
      setLoading(false);
    }
  };

  const handlePause = () => {
      // Just close, useEffect handles save
      onClose(); 
  };

  if (!isOpen) return null;

  // Added scroll-mt-24 for better visibility when scrolled to top
  const inputClass = "w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none text-slate-800 text-base font-medium transition-all shadow-sm scroll-mt-24";
  const labelClass = "block text-xs font-bold text-slate-500 mb-1.5 ml-1 uppercase tracking-wide";
  
  // SUGGESTION CHIPS
  const quickNetworks = Array.from(new Set(networks.map(n => n.name))).sort().slice(0, 4);
  const quickCards = existingPaymentMethods.slice(0, 3);

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/80 backdrop-blur-sm animate-in fade-in duration-200">
      
      {/* MAIN MODAL CONTAINER */}
      {/* Changed h-[92vh] to h-[90dvh] for better mobile keyboard handling */}
      <div className="bg-white w-full sm:max-w-lg sm:rounded-3xl rounded-t-3xl shadow-2xl flex flex-col h-[90dvh] sm:h-auto sm:max-h-[90vh] overflow-hidden animate-in slide-in-from-bottom-10 duration-300">
        
        {/* HEADER */}
        <div className="px-5 py-4 border-b border-slate-100 flex justify-between items-center bg-white shrink-0 z-20">
            <div className="flex flex-col">
                <span className="text-xs font-bold text-blue-600 uppercase tracking-wider mb-0.5">
                    {initialData ? 'Modification' : (hasDraft ? 'Reprise session' : 'Nouvelle recharge')}
                </span>
                <h3 className="text-xl font-bold text-slate-900 leading-none">
                    {step === 'start' ? 'Début de charge' : 'Fin de charge'}
                </h3>
            </div>
            
            <div className="flex gap-2">
                {!initialData && (form.location || form.network || hasDraft) && (
                    <button 
                        type="button" 
                        onClick={handleCancelClick} 
                        className="p-2 text-red-400 hover:text-red-600 bg-red-50 hover:bg-red-100 rounded-full transition-colors"
                        title="Supprimer la saisie"
                    >
                        <Trash2 className="w-5 h-5" />
                    </button>
                )}
                <button 
                    onClick={onClose} 
                    className="p-2 bg-slate-100 rounded-full hover:bg-slate-200 text-slate-600 transition-colors"
                >
                    <X className="w-6 h-6" />
                </button>
            </div>
        </div>

        {/* PROGRESS BAR */}
        <div className="h-1 w-full bg-slate-100 flex">
            <div className={`h-full bg-blue-600 transition-all duration-500 ${step === 'start' ? 'w-1/2' : 'w-full'}`}></div>
        </div>

        {/* CONTENT AREA */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-5 bg-white relative">
            
            {/* STEP 1: START */}
            <div className={`space-y-6 transition-all duration-300 ${step === 'start' ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-full hidden'}`}>
                
                {/* Date & Time */}
                <div>
                    <label className={labelClass}>Date & Heure début</label>
                    <input 
                        type="datetime-local" 
                        value={form.start_time}
                        onChange={e => setForm({...form, start_time: e.target.value})}
                        onFocus={handleInputFocus}
                        className={inputClass}
                    />
                </div>

                {/* Location */}
                <div className="relative">
                    <label className={labelClass}>
                        Lieu 
                        {autofilled && <span className="ml-2 text-blue-600 animate-pulse text-[10px] bg-blue-50 px-1.5 py-0.5 rounded">Auto-complété</span>}
                    </label>
                    <div className="relative">
                        <MapPin className="absolute left-3 top-3.5 w-5 h-5 text-slate-400 pointer-events-none" />
                        <input 
                            type="text" 
                            list="locs"
                            placeholder="Ex: Aire de Mornas..."
                            value={form.location}
                            onChange={handleLocationChange}
                            onFocus={handleInputFocus}
                            className={`${inputClass} pl-10 pr-10`} 
                            autoComplete="off"
                        />
                        {form.location && (
                            <button 
                                type="button" 
                                onClick={() => setForm({...form, location: ''})} 
                                className="absolute right-3 top-3.5 text-slate-300 hover:text-slate-500 p-1 rounded-full transition-colors"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        )}
                        <datalist id="locs">{existingLocations.map((l,i) => <option key={i} value={l} />)}</datalist>
                    </div>
                </div>

                {/* Network & Card Group */}
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className={labelClass}>Réseau</label>
                        <div className="relative">
                            <input 
                                type="text"
                                list="nets"
                                placeholder="Tesla..."
                                value={form.network}
                                onChange={e => setForm({...form, network: e.target.value})}
                                onFocus={handleInputFocus}
                                className={`${inputClass} pr-10`} 
                            />
                            {form.network && (
                                <button 
                                    type="button" 
                                    onClick={() => setForm({...form, network: ''})} 
                                    className="absolute right-2 top-3.5 text-slate-300 hover:text-slate-500 p-1 rounded-full transition-colors"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            )}
                        </div>
                        <datalist id="nets">{networks.map(n => <option key={n.id} value={n.name} />)}</datalist>
                        {/* Quick Chips */}
                        <div className="flex flex-wrap gap-1.5 mt-2">
                            {quickNetworks.map(n => (
                                <button key={n} type="button" onClick={() => setForm({...form, network: n})} className="text-[10px] bg-slate-50 border border-slate-200 px-2 py-1 rounded-full text-slate-600 active:bg-blue-100">{n}</button>
                            ))}
                        </div>
                    </div>
                    <div>
                        <label className={labelClass}>Carte Paiement</label>
                        <div className="relative">
                            <input 
                                type="text"
                                list="cards"
                                placeholder="Carte..."
                                value={form.payment_card}
                                onChange={e => setForm({...form, payment_card: e.target.value})}
                                onFocus={handleInputFocus}
                                className={`${inputClass} pr-10`} 
                            />
                            {form.payment_card && (
                                <button 
                                    type="button" 
                                    onClick={() => setForm({...form, payment_card: ''})} 
                                    className="absolute right-2 top-3.5 text-slate-300 hover:text-slate-500 p-1 rounded-full transition-colors"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            )}
                        </div>
                        <datalist id="cards">{existingPaymentMethods.map((c,i) => <option key={i} value={c} />)}</datalist>
                         {/* Quick Chips */}
                         <div className="flex flex-wrap gap-1.5 mt-2">
                            {quickCards.map(c => (
                                <button key={c} type="button" onClick={() => setForm({...form, payment_card: c})} className="text-[10px] bg-slate-50 border border-slate-200 px-2 py-1 rounded-full text-slate-600 active:bg-blue-100">{c}</button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Charger Tech */}
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                    <label className={labelClass}>Type de borne & Puissance</label>
                    <div className="flex gap-4 items-center">
                        <div className="flex bg-white p-1 rounded-xl border border-slate-200 shadow-sm">
                            <button
                                type="button"
                                onClick={() => setForm({...form, charger_type: 'AC'})}
                                className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${form.charger_type === 'AC' ? 'bg-blue-600 text-white shadow' : 'text-slate-500 hover:bg-slate-50'}`}
                            >AC</button>
                            <button
                                type="button"
                                onClick={() => setForm({...form, charger_type: 'DC'})}
                                className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${form.charger_type === 'DC' ? 'bg-amber-500 text-white shadow' : 'text-slate-500 hover:bg-slate-50'}`}
                            >DC</button>
                        </div>
                        <div className="relative flex-1">
                            <input 
                                type="number" 
                                placeholder="Puissance"
                                value={form.power_kw}
                                onChange={e => setForm({...form, power_kw: e.target.value})}
                                onFocus={handleInputFocus}
                                className={`${inputClass} text-center font-bold`}
                            />
                            <span className="absolute right-3 top-3.5 text-slate-400 text-sm font-bold">kW</span>
                        </div>
                    </div>
                </div>

                {/* Battery Slider */}
                <div className="pt-2 pb-4">
                    <RangeSlider 
                        label="Batterie Départ" 
                        value={form.percent_start} 
                        onChange={(v: number) => setForm({...form, percent_start: v})}
                        colorClass="bg-slate-600"
                    />
                </div>

            </div>

            {/* STEP 2: END */}
            <div className={`space-y-6 transition-all duration-300 ${step === 'end' ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-full hidden'}`}>
                
                {/* Battery Slider End */}
                <div className="pt-2 pb-6">
                    <RangeSlider 
                        label="Batterie Fin" 
                        value={form.percent_end} 
                        min={form.percent_start} // Constraint
                        onChange={(v: number) => setForm({...form, percent_end: v})}
                        colorClass="bg-emerald-500"
                    />
                </div>

                {/* Grid Inputs */}
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className={labelClass}>Énergie</label>
                        <div className="relative">
                            <Zap className="absolute left-3 top-3.5 w-5 h-5 text-amber-500" />
                            <input 
                                type="number" step="0.1" placeholder="0"
                                value={form.kwh_recharged}
                                onChange={e => setForm({...form, kwh_recharged: e.target.value})}
                                onFocus={handleInputFocus}
                                className={`${inputClass} pl-10`}
                            />
                            <span className="absolute right-3 top-3.5 text-slate-400 text-xs font-bold">kWh</span>
                        </div>
                    </div>
                    <div>
                        <label className={labelClass}>Coût</label>
                        <div className="relative">
                            <CreditCard className="absolute left-3 top-3.5 w-5 h-5 text-slate-400" />
                            <input 
                                type="number" step="0.01" placeholder="0.00"
                                value={form.cost_euro}
                                onChange={e => setForm({...form, cost_euro: e.target.value})}
                                onFocus={handleInputFocus}
                                className={`${inputClass} pl-10`}
                            />
                            <span className="absolute right-3 top-3.5 text-slate-400 text-xs font-bold">€</span>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className={labelClass}>Durée (min)</label>
                        <input 
                            type="number" placeholder="min"
                            value={form.duration_minutes}
                            onChange={e => setForm({...form, duration_minutes: e.target.value})}
                            onFocus={handleInputFocus}
                            className={inputClass}
                        />
                    </div>
                    <div>
                        <label className={labelClass}>Kilométrage</label>
                        <input 
                            type="number" placeholder="Total"
                            value={form.mileage_km}
                            onChange={e => setForm({...form, mileage_km: e.target.value})}
                            onFocus={handleInputFocus}
                            className={inputClass}
                        />
                    </div>
                </div>

                {/* Remarks */}
                <div>
                    <label className={labelClass}>Remarque</label>
                    <div className="relative">
                        <MessageSquare className="absolute left-3 top-3.5 w-5 h-5 text-slate-300" />
                        <textarea 
                            rows={2}
                            value={form.remarks}
                            onChange={e => setForm({...form, remarks: e.target.value})}
                            onFocus={handleInputFocus}
                            className={`${inputClass} pl-10 resize-none`}
                            placeholder="..."
                        />
                    </div>
                </div>

            </div>

        </div>

        {/* BOTTOM ACTION BAR */}
        <div className="p-4 bg-white border-t border-slate-100 flex gap-3 shrink-0 pb-6 sm:pb-4 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] z-20">
            
            {step === 'start' ? (
                <>
                    <button 
                        type="button" 
                        onClick={handlePause}
                        className="flex-1 py-4 rounded-xl font-bold text-slate-600 bg-slate-50 border border-slate-200 hover:bg-slate-100 active:scale-95 transition-all flex items-center justify-center gap-2"
                    >
                        <StopCircle className="w-5 h-5" />
                        Pause
                    </button>
                    <button 
                        type="button" 
                        onClick={() => setStep('end')}
                        className="flex-1 py-4 rounded-xl font-bold text-white bg-blue-600 shadow-lg shadow-blue-200 hover:bg-blue-700 active:scale-95 transition-all flex items-center justify-center gap-2"
                    >
                        Suivant
                        <ChevronRight className="w-5 h-5" />
                    </button>
                </>
            ) : (
                <>
                    <button 
                        type="button" 
                        onClick={() => setStep('start')}
                        className="w-14 py-4 rounded-xl font-bold text-slate-500 bg-white border border-slate-200 hover:bg-slate-50 active:scale-95 transition-all flex items-center justify-center"
                    >
                        <ChevronLeft className="w-6 h-6" />
                    </button>
                    
                    {/* BUTTON PAUSE (VISIBLE STEP 2) */}
                    {!initialData && (
                        <button 
                            type="button" 
                            onClick={handlePause}
                            className="flex-1 py-4 rounded-xl font-bold text-slate-600 bg-slate-50 border border-slate-200 hover:bg-slate-100 active:scale-95 transition-all flex items-center justify-center gap-2"
                            title="Mettre en pause"
                        >
                            <StopCircle className="w-5 h-5" />
                            Pause
                        </button>
                    )}

                    <button 
                        type="button" 
                        onClick={() => handleSubmit()}
                        disabled={loading}
                        className="flex-1 py-4 rounded-xl font-bold text-white bg-emerald-600 shadow-lg shadow-emerald-200 hover:bg-emerald-700 active:scale-95 transition-all flex items-center justify-center gap-2"
                    >
                        {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                        Terminer
                    </button>
                </>
            )}
        </div>

      </div>

      <ConfirmModal 
        isOpen={showConfirmCancel} 
        onClose={() => setShowConfirmCancel(false)}
        onConfirm={confirmCancel}
        title="Abandonner la saisie ?"
        message="Voulez-vous vraiment supprimer cette saisie ? Les données seront perdues."
        confirmLabel="Supprimer"
        variant="danger"
      />

      <ConfirmModal
        isOpen={!!errorMsg}
        onClose={() => setErrorMsg(null)}
        onConfirm={() => setErrorMsg(null)}
        title="Erreur"
        message={errorMsg}
        confirmLabel="OK"
        cancelLabel={null}
        variant="danger"
      />
    </div>
  );
};
