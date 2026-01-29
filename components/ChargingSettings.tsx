
import React, { useState, useEffect } from 'react';
import { UserSettings } from '../types';
import { SettingsService } from '../services/settingsService';
import { Save, Car, Sliders, Info } from 'lucide-react';

const InfoBox = ({ children }: { children?: React.ReactNode }) => (
  <div className="mt-1.5 flex gap-2 items-start text-[11px] text-slate-500 bg-slate-50 p-2 rounded border border-slate-100 leading-snug">
    <Info className="w-3.5 h-3.5 text-blue-500 mt-0.5 shrink-0" />
    <div className="opacity-90">{children}</div>
  </div>
);

export const ChargingSettings: React.FC = () => {
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const sData = await SettingsService.getSettings();
      setSettings(sData);
    } catch (err) {
      console.error(err);
      alert('Erreur lors du chargement des paramètres');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      await SettingsService.updateSettings(settings.id, settings);
      alert('Paramètres sauvegardés avec succès !');
    } catch (err) {
      alert('Erreur lors de la sauvegarde');
    } finally {
      setSaving(false);
    }
  };

  const updateField = (field: keyof UserSettings, value: number) => {
    if (!settings) return;
    setSettings({ ...settings, [field]: value });
  };

  if (loading) return <div className="p-8 text-center text-slate-500">Chargement...</div>;
  if (!settings) return <div className="p-8 text-center text-red-500">Impossible de charger les paramètres.</div>;

  const inputClass = "w-full p-2 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-slate-700 text-sm";
  const labelClass = "block text-[11px] font-bold text-slate-500 mb-1 ml-1 uppercase tracking-wide";
  const sectionClass = "bg-white rounded-2xl shadow-sm border border-slate-200 p-5";

  return (
    <div className="max-w-4xl mx-auto space-y-4 animate-in fade-in duration-500 pb-10">
      <div className="flex flex-col gap-1 mb-2">
        <h2 className="text-2xl font-bold text-slate-800">Paramètres</h2>
        <p className="text-slate-500 text-sm">Configuration du véhicule et valeurs de référence.</p>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        
        {/* Basic Vehicle Config */}
        <div className={sectionClass}>
          <div className="flex items-center gap-3 mb-4 border-b border-slate-100 pb-3">
             <div className="bg-slate-100 p-1.5 rounded-lg text-slate-600">
               <Car className="w-5 h-5" />
             </div>
             <h3 className="text-base font-bold text-slate-800">Véhicule & Références</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Capacité Batterie (kWh)</label>
              <input type="number" step="0.1" value={settings.battery_capacity_kwh} onChange={e => updateField('battery_capacity_kwh', parseFloat(e.target.value))} className={inputClass} />
              <InfoBox>
                Capacité <strong>utile</strong> (net). Utilisé pour convertir les % en kWh.
              </InfoBox>
            </div>
            <div>
              <label className={labelClass}>Coût Réf. Thermique (€/100km)</label>
              <input type="number" step="0.01" value={settings.ref_cost_100km} onChange={e => updateField('ref_cost_100km', parseFloat(e.target.value))} className={inputClass} />
              <InfoBox>
                Prix carburant x Conso L/100km. Base du calcul d'économies.
              </InfoBox>
            </div>
            
            <div className="col-span-1 md:col-span-2 border-t border-slate-50 pt-3">
               <h4 className="text-xs font-bold text-slate-700 mb-2">Limites Puissance (OBC/BMS)</h4>
               <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                 <div>
                    <label className={labelClass}>Max AC (kW)</label>
                    <input type="number" step="0.1" value={settings.vehicle_max_ac_power_kw ?? 11} onChange={e => updateField('vehicle_max_ac_power_kw', parseFloat(e.target.value))} className={inputClass} />
                    <InfoBox>
                      Charge lente (domicile/ville). Ex: 7 ou 11 kW.
                    </InfoBox>
                 </div>
                 <div>
                    <label className={labelClass}>Max DC (kW)</label>
                    <input type="number" step="1" value={settings.vehicle_max_dc_power_kw ?? 150} onChange={e => updateField('vehicle_max_dc_power_kw', parseFloat(e.target.value))} className={inputClass} />
                    <InfoBox>
                       Pic puissance batterie (Superchargeurs).
                    </InfoBox>
                 </div>
               </div>
            </div>
          </div>
          
          <div className="flex items-center gap-3 mt-6 mb-4 border-b border-slate-100 pb-3">
             <div className="bg-slate-100 p-1.5 rounded-lg text-slate-600">
               <Sliders className="w-5 h-5" />
             </div>
             <div>
                <h3 className="text-base font-bold text-slate-800">Valeurs par défaut (Réseaux inconnus)</h3>
             </div>
          </div>

          <div className="mb-4">
             <InfoBox>
               Ces valeurs sont utilisées par le calculateur si le réseau n'a pas encore de profil calibré. Recommandé : 80%, 0.10, 0.10.
             </InfoBox>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
             <div>
                <label className={labelClass}>Seuil Ralentissement (%)</label>
                <input type="number" step="1" value={settings.ramp_down_threshold_pct} onChange={e => updateField('ramp_down_threshold_pct', parseFloat(e.target.value))} className={inputClass} />
             </div>
             <div>
                <label className={labelClass}>Pertes AC</label>
                <input type="number" step="0.01" value={settings.ac_loss_factor} onChange={e => updateField('ac_loss_factor', parseFloat(e.target.value))} className={inputClass} />
             </div>
             <div>
                <label className={labelClass}>Pertes DC</label>
                <input type="number" step="0.01" value={settings.dc_loss_factor} onChange={e => updateField('dc_loss_factor', parseFloat(e.target.value))} className={inputClass} />
             </div>
          </div>

          <div className="flex justify-end pt-4">
            <button 
                type="submit" 
                disabled={saving}
                className="px-6 py-2 bg-slate-800 text-white font-bold rounded-xl hover:bg-slate-900 transition-colors flex items-center gap-2 shadow-lg text-sm"
                >
                <Save className="w-4 h-4" />
                {saving ? '...' : 'Enregistrer'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
