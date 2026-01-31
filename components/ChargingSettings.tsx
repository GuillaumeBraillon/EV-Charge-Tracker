
import React, { useState, useEffect } from 'react';
import { UserSettings } from '../types';
import { SettingsService } from '../services/settingsService';
import { FUEL_TYPES, FuelService } from '../services/fuelService';
import { SessionService } from '../services/sessionService';
import { Save, Car, Sliders, Info, Fuel, Link, RefreshCw, Loader2, Database, CheckCircle2 } from 'lucide-react';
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
          await SessionService.updateHistoricalPrices((current, total) => {
              setSyncProgress({ current, total });
          });
          await onRefresh();
      } catch (e) {
          console.error(e);
      } finally {
          // Petit délai pour laisser l'utilisateur voir la barre à 100%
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
            {/* Colonne 1: Batterie */}
            <div>
              <label className={labelClass}>Capacité Batterie (kWh)</label>
              <input type="number" step="0.1" value={settings.battery_capacity_kwh} onChange={e => updateField('battery_capacity_kwh', parseFloat(e.target.value))} className={inputClass} />
              <InfoBox>
                Capacité <strong>utile</strong> (net). Utilisé pour convertir les % en kWh.
              </InfoBox>
            </div>

            {/* Colonne 2: Comparatif Thermique */}
            <div className="bg-amber-50/50 p-4 rounded-xl border border-amber-100 space-y-4">
                <h4 className="text-xs font-bold text-amber-800 flex items-center gap-2 mb-2">
                    <Fuel className="w-4 h-4" /> Comparatif Thermique
                </h4>
                
                <div>
                    <label className={labelClass}>Type de carburant</label>
                    <div className="relative">
                        <select 
                            value={settings.fuel_type_id} 
                            onChange={e => updateField('fuel_type_id', parseInt(e.target.value))} 
                            className={inputClass}
                        >
                            {FUEL_TYPES.map(fuel => (
                                <option key={fuel.id} value={fuel.id}>{fuel.name}</option>
                            ))}
                        </select>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className={labelClass}>Conso. (L/100km)</label>
                        <input 
                            type="number" 
                            step="0.1" 
                            value={settings.ref_consumption_l_100km} 
                            onChange={e => updateField('ref_consumption_l_100km', parseFloat(e.target.value))} 
                            className={inputClass} 
                        />
                    </div>
                    <div>
                        <label className={labelClass}>Prix Référence (€/L)</label>
                        <div className="relative">
                            <input 
                                type="number" 
                                step="0.001" 
                                value={settings.ref_fuel_price} 
                                onChange={e => updateField('ref_fuel_price', parseFloat(e.target.value))} 
                                className={inputClass} 
                            />
                            <button 
                                type="button"
                                onClick={handleFetchPrice}
                                disabled={fetchingPrice}
                                title="Récupérer le prix moyen actuel en France"
                                className="absolute right-1 top-1 p-1 bg-amber-100 text-amber-700 hover:bg-amber-200 rounded transition-colors disabled:opacity-50"
                            >
                                {fetchingPrice ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                            </button>
                        </div>
                    </div>
                </div>

                <div className="flex items-start gap-2 text-[10px] text-amber-700 bg-white p-2 rounded border border-amber-100">
                    <Link className="w-3 h-3 mt-0.5 shrink-0" />
                    <span>
                        Ce prix sert de <strong>référence par défaut</strong>. Utilisez le bouton "Synchroniser Historique" ci-dessous pour appliquer les prix réels passés.
                    </span>
                </div>
                
                {/* Advanced History Button */}
                <div className="pt-2 border-t border-amber-200/50">
                    <button 
                        type="button"
                        onClick={handleSyncHistoryRequest}
                        disabled={syncingHistory}
                        className="w-full py-2 bg-white border border-amber-200 text-amber-800 rounded-lg text-xs font-bold hover:bg-amber-50 flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                    >
                        {syncingHistory ? <Loader2 className="w-3 h-3 animate-spin" /> : <Database className="w-3 h-3" />}
                        Synchroniser les prix historiques exacts
                    </button>
                </div>
            </div>
            
            <div className="col-span-1 md:col-span-2 border-t border-slate-50 pt-3">
               <h4 className="text-xs font-bold text-slate-700 mb-2">Limites Puissance (OBC/BMS)</h4>
               <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                 <div>
                    <label className={labelClass}>Max AC (kW)</label>
                    <input type="number" step="0.1" value={settings.vehicle_max_ac_power_kw ?? 11} onChange={e => updateField('vehicle_max_ac_power_kw', parseFloat(e.target.value))} className={inputClass} />
                 </div>
                 <div>
                    <label className={labelClass}>Max DC (kW)</label>
                    <input type="number" step="1" value={settings.vehicle_max_dc_power_kw ?? 150} onChange={e => updateField('vehicle_max_dc_power_kw', parseFloat(e.target.value))} className={inputClass} />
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
                {saving ? 'Enregistrement...' : 'Enregistrer'}
            </button>
          </div>
        </div>
      </form>
      
      {/* Confirmation Modal for History Sync */}
      <ConfirmModal 
          isOpen={showConfirmSync}
          onClose={() => setShowConfirmSync(false)}
          onConfirm={executeSyncHistory}
          title="Synchroniser l'historique ?"
          message="Cette opération va interroger l'API du gouvernement pour chaque session afin de trouver le prix du carburant à la date exacte de la recharge. Cela peut prendre un moment."
          confirmLabel="Lancer la synchronisation"
          variant="info"
      />

      {/* Progress Bar Modal */}
      {syncingHistory && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white p-8 rounded-2xl shadow-2xl w-full max-w-md border border-slate-200 animate-in zoom-in-95">
                <div className="flex flex-col items-center mb-6">
                    <Database className="w-12 h-12 text-blue-600 mb-4 animate-pulse" />
                    <h3 className="text-xl font-bold text-slate-800">Synchronisation en cours...</h3>
                    <p className="text-sm text-slate-500 text-center mt-2">
                        Récupération des prix historiques du carburant pour vos sessions.
                    </p>
                </div>
                
                {syncProgress && (
                    <div className="space-y-3">
                        <div className="flex justify-between text-xs font-bold text-slate-600 uppercase tracking-wide">
                            <span>Progression</span>
                            <span>{Math.round((syncProgress.current / syncProgress.total) * 100)}%</span>
                        </div>
                        
                        {/* Progress Track */}
                        <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                            {/* Progress Fill */}
                            <div 
                                className="h-full bg-blue-600 transition-all duration-300 ease-out rounded-full shadow-[0_0_10px_rgba(37,99,235,0.5)]"
                                style={{ width: `${(syncProgress.current / syncProgress.total) * 100}%` }}
                            />
                        </div>
                        
                        <div className="flex justify-between items-center mt-2">
                            <span className="text-xs text-slate-400">
                                Session {syncProgress.current} sur {syncProgress.total}
                            </span>
                            {syncProgress.current === syncProgress.total && (
                                <span className="text-xs font-bold text-emerald-600 flex items-center gap-1 animate-in fade-in">
                                    <CheckCircle2 className="w-3 h-3" /> Terminé
                                </span>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
      )}
    </div>
  );
};
