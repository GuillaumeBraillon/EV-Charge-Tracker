
import React, { useState, useEffect } from 'react';
import { UserSettings } from '../types';
import { SettingsService } from '../services/settingsService';
import { FUEL_TYPES, FuelService } from '../services/fuelService';
import { SessionService } from '../services/sessionService';
import { Save, Car, Sliders, Info, Fuel, Link, RefreshCw, Loader2, Database, AlertTriangle } from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';

const InfoBox = ({ children }: { children?: React.ReactNode }) => (
  <div className="mt-1.5 flex gap-2 items-start text-[11px] text-slate-500 bg-slate-50 p-2 rounded border border-slate-100 leading-snug">
    <Info className="w-3.5 h-3.5 text-blue-500 mt-0.5 shrink-0" />
    <div className="opacity-90">{children}</div>
  </div>
);

interface ChargingSettingsProps {
    settings: UserSettings;
    onRefresh: () => Promise<void>;
}

export const ChargingSettings: React.FC<ChargingSettingsProps> = ({ settings: initialSettings, onRefresh }) => {
  const [settings, setSettings] = useState<UserSettings>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [fetchingPrice, setFetchingPrice] = useState(false);
  
  // History Sync State
  const [syncingHistory, setSyncingHistory] = useState(false);
  const [syncProgress, setSyncProgress] = useState<{current: number, total: number} | null>(null);
  const [forceSync, setForceSync] = useState(false);
  
  // Modal State
  const [showConfirmSync, setShowConfirmSync] = useState(false);

  // Sync if parent updates
  useEffect(() => {
      setSettings(initialSettings);
  }, [initialSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      await SettingsService.updateSettings(settings.id, settings);
      await onRefresh();
    } catch (err) {
      console.error('Erreur sauvegarde', err);
    } finally {
      setSaving(false);
    }
  };

  const handleFetchPrice = async () => {
      if (!settings.fuel_type_id) return;
      setFetchingPrice(true);
      try {
          const price = await FuelService.getCurrentAveragePrice(settings.fuel_type_id);
          if (price) {
              setSettings(prev => ({ ...prev, ref_fuel_price: price }));
          } else {
              console.warn("Impossible de récupérer le prix.");
          }
      } catch (e) {
          console.error(e);
      } finally {
          setFetchingPrice(false);
      }
  };
  
  const handleSyncHistoryRequest = () => {
      setShowConfirmSync(true);
  };

  const executeSyncHistory = async () => {
      setShowConfirmSync(false);
      setSyncingHistory(true);
      setSyncProgress({ current: 0, total: 0 });
      
      try {
          // On passe le paramètre forceSync au service
          await SessionService.updateHistoricalPrices((current, total) => {
              setSyncProgress({ current, total });
          }, forceSync);
          await onRefresh();
      } catch (e) {
          console.error(e);
      } finally {
          setTimeout(() => {
              setSyncingHistory(false);
              setSyncProgress(null);
          }, 1000);
      }
  };

  const updateField = (field: keyof UserSettings, value: number) => {
    if (!settings) return;
    setSettings({ ...settings, [field]: value });
  };

  const inputClass = "w-full p-2 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-slate-700 text-sm";
  const labelClass = "block text-[11px] font-bold text-slate-500 mb-1 ml-1 uppercase tracking-wide";
  const sectionClass = "bg-white rounded-2xl shadow-sm border border-slate-200 p-5";

  return (
    <div className="">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 mb-6">
        <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-bold text-slate-800">Paramètres</h2>
            <p className="text-slate-500 text-sm">Configuration du véhicule et valeurs de référence.</p>
        </div>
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
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className={labelClass}>Capacité Batterie (kWh)</label>
              <input type="number" step="0.1" value={settings.battery_capacity_kwh} onChange={e => updateField('battery_capacity_kwh', parseFloat(e.target.value))} className={inputClass} />
              <InfoBox>
                Capacité <strong>utile</strong> (net). Utilisé pour convertir les % en kWh.
              </InfoBox>
            </div>

            <div className="bg-amber-50/50 p-4 rounded-xl border border-amber-100">
                <div className="flex items-center gap-2 mb-3 text-amber-800 font-bold text-sm">
                    <Fuel className="w-4 h-4" /> Comparatif Thermique
                </div>
                
                <div className="space-y-3">
                    <div>
                        <label className={labelClass}>Consommation Référence (L/100km)</label>
                        <input type="number" step="0.1" value={settings.ref_consumption_l_100km} onChange={e => updateField('ref_consumption_l_100km', parseFloat(e.target.value))} className={inputClass} />
                    </div>
                    
                    <div>
                         <label className={labelClass}>Type de Carburant</label>
                         <select 
                            value={settings.fuel_type_id || 1} 
                            onChange={(e) => updateField('fuel_type_id', parseInt(e.target.value))}
                            className={inputClass}
                         >
                             {FUEL_TYPES.map(f => (
                                 <option key={f.id} value={f.id}>{f.name}</option>
                             ))}
                         </select>
                    </div>

                    <div>
                        <label className={labelClass}>Prix Référence Actuel (€/L)</label>
                        <div className="flex gap-2">
                            <input type="number" step="0.001" value={settings.ref_fuel_price} onChange={e => updateField('ref_fuel_price', parseFloat(e.target.value))} className={inputClass} />
                            <button 
                                type="button" 
                                onClick={handleFetchPrice}
                                disabled={fetchingPrice}
                                className="px-3 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-600 disabled:opacity-50"
                                title="Récupérer le prix moyen actuel en France"
                            >
                                <RefreshCw className={`w-4 h-4 ${fetchingPrice ? 'animate-spin' : ''}`} />
                            </button>
                        </div>
                         <InfoBox>
                             Ce prix est utilisé par défaut si le prix historique n'est pas disponible pour la date d'une charge.
                         </InfoBox>
                    </div>
                </div>
            </div>
          </div>
        </div>

        {/* Historique Sync Section */}
        <div className={sectionClass}>
            <div className="flex items-center gap-3 mb-4 border-b border-slate-100 pb-3">
             <div className="bg-blue-100 p-1.5 rounded-lg text-blue-600">
               <Database className="w-5 h-5" />
             </div>
             <h3 className="text-base font-bold text-slate-800">Données Historiques</h3>
            </div>
            
            <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                <div className="text-sm text-slate-600">
                    <p className="font-medium text-slate-800">Synchronisation des prix carburant</p>
                    <p className="text-xs text-slate-400 mt-1 max-w-md">
                        Met à jour chaque session passée avec le prix officiel du carburant en France à la date de la charge.
                        Utile pour affiner le calcul des économies réalisées.
                    </p>
                </div>

                <div className="flex flex-col items-end gap-3 w-full md:w-auto">
                    {/* CHECKBOX FORCE SYNC */}
                    <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none bg-slate-50 px-3 py-2 rounded-lg border border-slate-100 hover:bg-slate-100 transition-colors">
                        <input 
                            type="checkbox" 
                            checked={forceSync}
                            onChange={(e) => setForceSync(e.target.checked)}
                            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                        <span className="font-medium">Écraser les prix déjà synchronisés</span>
                    </label>

                    {syncingHistory ? (
                        <div className="w-full md:w-48 bg-slate-100 rounded-xl h-10 px-4 flex items-center justify-between">
                             <span className="text-xs font-bold text-slate-500">
                                 {syncProgress ? Math.round((syncProgress.current / syncProgress.total) * 100) : 0}%
                             </span>
                             <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                        </div>
                    ) : (
                        <button 
                            type="button" 
                            onClick={handleSyncHistoryRequest}
                            className="px-4 py-2 bg-blue-50 text-blue-700 font-bold rounded-xl border border-blue-100 hover:bg-blue-100 transition-colors flex items-center gap-2"
                        >
                            <Link className="w-4 h-4" />
                            Lancer la synchronisation
                        </button>
                    )}
                </div>
            </div>
        </div>
        
        {/* Advanced Calibration Section */}
        <div className={sectionClass}>
             <div className="flex items-center gap-3 mb-4 border-b border-slate-100 pb-3">
             <div className="bg-slate-100 p-1.5 rounded-lg text-slate-600">
               <Sliders className="w-5 h-5" />
             </div>
             <h3 className="text-base font-bold text-slate-800">Calibration Technique (Avancé)</h3>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                  <label className={labelClass}>Perte AC (Facteur)</label>
                  <input type="number" step="0.01" value={settings.ac_loss_factor} onChange={e => updateField('ac_loss_factor', parseFloat(e.target.value))} className={inputClass} />
              </div>
              <div>
                  <label className={labelClass}>Perte DC (Facteur)</label>
                  <input type="number" step="0.01" value={settings.dc_loss_factor} onChange={e => updateField('dc_loss_factor', parseFloat(e.target.value))} className={inputClass} />
              </div>
              <div>
                  <label className={labelClass}>Overhead (min)</label>
                  <input type="number" value={settings.session_fixed_overhead_min} onChange={e => updateField('session_fixed_overhead_min', parseFloat(e.target.value))} className={inputClass} />
              </div>
              <div>
                  <label className={labelClass}>Seuil Ralent. (%)</label>
                  <input type="number" value={settings.ramp_down_threshold_pct} onChange={e => updateField('ramp_down_threshold_pct', parseFloat(e.target.value))} className={inputClass} />
              </div>
          </div>
        </div>

        <div className="flex justify-end pt-4">
             <button 
                type="submit" 
                disabled={saving}
                className="px-8 py-3 bg-blue-600 text-white font-bold rounded-xl shadow-lg shadow-blue-600/20 hover:bg-blue-700 transition-all flex items-center gap-2"
             >
                {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                Enregistrer les paramètres
             </button>
        </div>
      </form>

      <ConfirmModal 
        isOpen={showConfirmSync}
        onClose={() => setShowConfirmSync(false)}
        onConfirm={executeSyncHistory}
        title="Synchroniser l'historique ?"
        message={
            <div>
                <p>Cette opération va interroger l'API publique des carburants pour chaque session de votre historique.</p>
                {forceSync && (
                    <div className="mt-2 p-2 bg-amber-50 border border-amber-200 rounded text-amber-800 text-xs font-bold flex gap-2 items-start">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>Attention : Vous avez choisi d'écraser les valeurs existantes. Toutes les données de prix carburant seront mises à jour.</span>
                    </div>
                )}
                <p className="mt-2 text-xs text-slate-500">Cela peut prendre quelques secondes selon le nombre de sessions.</p>
            </div>
        }
        confirmLabel="Synchroniser"
        variant="info"
      />
    </div>
  );
};
