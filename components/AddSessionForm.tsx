
import React, { useState } from 'react';
import { ChargingSession, ChargingNetwork } from '../types';
import { Save, AlertCircle, ArrowRight, Wand2 } from 'lucide-react';

interface AddSessionFormProps {
  lastSession: ChargingSession | null;
  initialData?: ChargingSession | null; // Used for EDITING (implies Update)
  defaultValues?: Partial<ChargingSession> | null; // Used for DUPLICATING (implies Create)
  sessions: ChargingSession[]; 
  existingLocations: string[];
  networks: ChargingNetwork[]; 
  existingPaymentMethods: string[];
  existingPowers: number[];
  onSubmit: (session: Omit<ChargingSession, 'id'>) => Promise<void>;
  onCancel: () => void;
}

export const AddSessionForm: React.FC<AddSessionFormProps> = ({ lastSession, initialData, defaultValues, sessions, existingLocations, networks, existingPaymentMethods, existingPowers, onSubmit, onCancel }) => {
  const [loading, setLoading] = useState(false);
  const [autofilled, setAutofilled] = useState(false);
  
  // Helper: Convert Date (or UTC string) to Local ISO String (YYYY-MM-DDThh:mm) for input
  const toLocalISOString = (dateStr?: string) => {
    const date = dateStr ? new Date(dateStr) : new Date();
    // Offset in milliseconds
    const offset = date.getTimezoneOffset() * 60000;
    const localDate = new Date(date.getTime() - offset);
    return localDate.toISOString().slice(0, 16);
  };

  // Determine source of data: Edit > Duplicate/Default > New
  const sourceData = initialData || defaultValues;

  const [form, setForm] = useState({
    start_time: toLocalISOString(sourceData?.start_time), // Keep original time if duplicating, or now
    location: sourceData?.location || '',
    payment_card: sourceData?.payment_card || '',
    network: sourceData?.network || '',
    charger_type: (sourceData?.charger_type || 'AC') as 'AC' | 'DC',
    power_kw: sourceData?.power_kw !== undefined ? sourceData.power_kw : '', 
    percent_start: (sourceData?.percent_start ?? (lastSession ? lastSession.percent_end - 50 : 20)) as number | string,
    percent_end: (sourceData?.percent_end ?? 80) as number | string,
    kwh_recharged: sourceData?.kwh_recharged ?? 0,
    cost_euro: sourceData?.cost_euro ?? 0,
    mileage_km: sourceData?.mileage_km ?? (lastSession ? lastSession.mileage_km + 200 : 0),
    duration_minutes: sourceData?.duration_minutes ?? 0,
    remarks: sourceData?.remarks || ''
  });

  // Derived state for quick feedback
  const percentDiff = Number(form.percent_end) - Number(form.percent_start);
  const distanceDiff = (lastSession && !initialData) ? Number(form.mileage_km) - lastSession.mileage_km : 0;

  const handleLocationChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newLocation = e.target.value;
    let updates = {};
    let matched = false;

    // Logic: If we are NOT editing an existing session AND NOT duplicating, try to autofill based on history
    if (!initialData && !defaultValues) {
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
    } catch (error) {
      console.error(error);
      alert("Erreur lors de l'enregistrement");
    } finally {
      setLoading(false);
    }
  };

  const inputClass = "w-full p-3 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow outline-none text-slate-700";
  const labelClass = "block text-sm font-medium text-slate-500 mb-1.5 ml-1";
  const networkNames = Array.from(new Set(networks.map(n => n.name))).sort();

  return (
    <div className="max-w-2xl mx-auto animate-in fade-in slide-in-from-bottom-8 duration-500">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-slate-800">
            {initialData ? 'Modifier la recharge' : (defaultValues ? 'Dupliquer la recharge' : 'Nouvelle recharge')}
        </h2>
        <p className="text-slate-500">
            {initialData ? 'Mettez à jour les informations de la session.' : (defaultValues ? 'Créez une nouvelle entrée basée sur une session existante.' : 'Saisissez les détails de votre session.')}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Context */}
        <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide mb-4">Infos Générales</h3>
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
                        <Wand2 className="w-3 h-3" /> Pré-rempli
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
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide mb-4 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-blue-500" />
            Détails techniques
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
                      className={`flex-1 py-2.5 rounded-xl font-medium transition-all ${
                        form.charger_type === type 
                        ? (type === 'DC' ? 'bg-amber-100 text-amber-700 ring-2 ring-amber-500 ring-offset-1' : 'bg-blue-600 text-white shadow-lg shadow-blue-200')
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

          <div className="grid grid-cols-12 gap-4 items-center mb-4">
            <div className="col-span-5">
              <label className={labelClass}>% Départ</label>
              <input 
                type="number" 
                min="0" max="100"
                value={form.percent_start}
                onChange={e => setForm({...form, percent_start: e.target.value === '' ? '' : Number(e.target.value)})}
                className={`${inputClass} text-center font-bold`}
              />
            </div>
            <div className="col-span-2 flex justify-center text-slate-400 mt-6">
              <ArrowRight className="w-5 h-5" />
            </div>
             <div className="col-span-5">
              <label className={labelClass}>% Fin</label>
              <input 
                type="number" 
                min="0" max="100"
                value={form.percent_end}
                onChange={e => setForm({...form, percent_end: e.target.value === '' ? '' : Number(e.target.value)})}
                className={`${inputClass} text-center font-bold text-emerald-600`}
              />
            </div>
          </div>
          <div className="text-center text-xs text-slate-400 font-medium mb-4">
            Ajout de {percentDiff > 0 ? percentDiff : 0}% de batterie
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
        <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100">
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
                <p className="text-xs text-slate-400 mt-1 ml-1">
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
               {lastSession && distanceDiff > 0 && (
                <p className="text-xs text-emerald-600 mt-1 ml-1 font-medium">
                  +{distanceDiff} km parcourus
                </p>
              )}
            </div>
           </div>
        </div>

        <div className="flex gap-3 pt-4">
          <button 
            type="button" 
            onClick={onCancel}
            className="flex-1 px-6 py-4 bg-white border border-slate-200 text-slate-700 font-semibold rounded-xl hover:bg-slate-50 transition-colors"
          >
            Annuler
          </button>
          <button 
            type="submit" 
            disabled={loading}
            className="flex-[2] px-6 py-4 bg-blue-600 text-white font-bold rounded-xl shadow-lg shadow-blue-600/30 hover:bg-blue-700 transition-all flex items-center justify-center gap-2"
          >
            {loading ? 'Enregistrement...' : (
              <>
                <Save className="w-5 h-5" />
                {initialData ? 'Mettre à jour' : 'Enregistrer'}
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
