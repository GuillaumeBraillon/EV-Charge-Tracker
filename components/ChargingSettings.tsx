
import React, { useState, useEffect } from 'react';
import { UserSettings } from '../types';
import { SettingsService } from '../services/settingsService';
import { FUEL_TYPES, FuelService } from '../services/fuelService';
import { SessionService } from '../services/sessionService';
import { NetworkService } from '../services/networkService';
import { Save, Car, Sliders, Info, Fuel, Link, RefreshCw, Loader2, Database, AlertTriangle, ExternalLink, Wand2, Settings2, HelpCircle, Activity } from 'lucide-react';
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
  const [calculatingAvg, setCalculatingAvg] = useState(false);
  
  // History Sync State
  const [syncingHistory, setSyncingHistory] = useState(false);
  const [syncProgress, setSyncProgress] = useState<{current: number, total: number} | null>(null);
  const [forceSync, setForceSync] = useState(false);

  // Network Calibration State
  const [calibrating, setCalibrating] = useState(false);
  const [showConfirmCalibration, setShowConfirmCalibration] = useState(false);
  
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

  const handleCalculateAvgConso = async () => {
      setCalculatingAvg(true);
      try {
          // 1. Récupérer toutes les sessions enrichies (le calcul se fait dans le service)
          const sessions = await SessionService.getSessions();
          
          // 2. Récupérer les stats globales
          const stats = SessionService.getStats(sessions);
          
          if (stats && stats.avg_conso_100km > 0) {
              // Note: Le calcul du service utilise la capacité batterie stockée en BDD.
              // Si l'utilisateur vient de changer la capacité dans le formulaire sans sauvegarder,
              // il faudrait idéalement ajuster le ratio, mais pour simplifier on prend la valeur calculée.
              setSettings(prev => ({ ...prev, ref_ev_consumption_kwh_100km: stats.avg_conso_100km }));
          } else {
              alert("Pas assez de données de conduite pour calculer une moyenne fiable.");
          }
      } catch (e) {
          console.error("Erreur calcul auto", e);
      } finally {
          setCalculatingAvg(false);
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

  const handleCalibrationRequest = async () => {
      // Sauvegarder d'abord si nécessaire pour être sûr d'utiliser la bonne capacité
      if (!settings) return;
      setCalibrating(true);
      setShowConfirmCalibration(false);
      try {
        await SettingsService.updateSettings(settings.id, settings);
        await NetworkService.syncNetworkCalibration(settings);
        await onRefresh();
        alert("Calibration terminée avec succès. Les efficacités des réseaux ont été mises à jour.");
      } catch (e) {
        console.error("Calibration error", e);
        alert("Erreur lors de la calibration.");
      } finally {
        setCalibrating(false);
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

      <form onSubmit={handleSave} className="space-y-6">
        
        {/* GROUPE 1: Véhicule & Technique (COMPACT) */}
        <div className={sectionClass}>
          <div className="flex items-center justify-between mb-5 border-b border-slate-100 pb-3">
             <div className="flex items-center gap-3">
                <div className="bg-slate-100 p-1.5 rounded-lg text-slate-600">
                    <Car className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-slate-800">Véhicule & Calibration</h3>
             </div>
             
             {/* BOUTON RECALIBRATION */}
             <button
                type="button"
                onClick={() => setShowConfirmCalibration(true)}
                disabled={calibrating}
                className="text-xs font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg border border-indigo-100 flex items-center gap-2 transition-colors"
             >
                <Activity className={`w-3.5 h-3.5 ${calibrating ? 'animate-spin' : ''}`} />
                {calibrating ? 'Calcul...' : 'Recalibrer Réseaux'}
             </button>
          </div>
          
          {/* GUIDE EV-DATABASE */}
          <div className="mb-6 bg-indigo-50 border border-indigo-100 rounded-xl p-4">
            <h4 className="text-sm font-bold text-indigo-900 flex items-center gap-2 mb-3">
                <HelpCircle className="w-4 h-4 text-indigo-600" />
                Où trouver les données techniques ?
            </h4>
            <div className="text-xs text-indigo-800 space-y-2 leading-relaxed">
                <p>Pour obtenir des valeurs précises, nous recommandons le site de référence :</p>
                <a href="https://ev-database.org/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-indigo-700 underline hover:text-indigo-900 mb-2">
                    <ExternalLink className="w-3 h-3" /> Accéder à ev-database.org
                </a>
                <ol className="list-decimal pl-4 space-y-1.5 marker:font-bold marker:text-indigo-400">
                    <li>Recherchez votre véhicule (ex: <em>MGS5</em>).</li>
                    <li>Dans la catégorie <strong>Battery</strong>, notez la valeur <strong>Useable Capacity</strong> (Capacité Utile) et non "Nominal".</li>
                    <li>Cliquez sur <em>"Click here for all charging information"</em> en bas de la section Battery.</li>
                    <li>Relevez le <strong>Max. Power</strong> (Type 2) pour la puissance AC.</li>
                    <li>Relevez le <strong>Max. Power</strong> (CCS Combo 2) pour la puissance DC.</li>
                </ol>
            </div>
          </div>
          
          <div className="space-y-6">
              {/* PRIMARY SPECS */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Battery Capacity */}
                <div className="md:col-span-1">
                  <label className={labelClass}>Capacité Batterie (Nette)</label>
                  <div className="relative">
                     <input type="number" step="0.1" value={settings.battery_capacity_kwh} onChange={e => updateField('battery_capacity_kwh', parseFloat(e.target.value))} className={`${inputClass} font-bold text-lg`} />
                     <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-bold">kWh</span>
                  </div>
                  <div className="mt-1.5 text-[10px] text-slate-400 leading-tight">Valeur "Useable Capacity" sur EV-Database (ex: 62.1 pour MGS5).</div>
                </div>

                {/* Vehicle Hardware Limits */}
                <div className="md:col-span-2 grid grid-cols-2 gap-4">
                    <div>
                        <label className={labelClass}>Puissance Max AC</label>
                        <div className="relative">
                            <input type="number" step="1" value={settings.vehicle_max_ac_power_kw} onChange={e => updateField('vehicle_max_ac_power_kw', parseFloat(e.target.value))} className={inputClass} />
                            <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-bold">kW</span>
                        </div>
                        <div className="mt-1.5 text-[10px] text-slate-400 leading-tight">Charge lente (Type 2).</div>
                    </div>
                    <div>
                        <label className={labelClass}>Puissance Max DC</label>
                        <div className="relative">
                            <input type="number" step="1" value={settings.vehicle_max_dc_power_kw} onChange={e => updateField('vehicle_max_dc_power_kw', parseFloat(e.target.value))} className={inputClass} />
                            <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-bold">kW</span>
                        </div>
                        <div className="mt-1.5 text-[10px] text-slate-400 leading-tight">Charge rapide (CCS).</div>
                    </div>
                </div>
              </div>

              {/* ADVANCED / FALLBACK SECTION */}
              <div className="bg-slate-50 rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center gap-2 mb-3">
                      <Settings2 className="w-4 h-4 text-slate-500" />
                      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide">Paramètres Avancés (Valeurs par défaut)</h4>
                  </div>
                  
                  <div className="mb-4 text-[11px] text-slate-500 leading-relaxed bg-white p-3 rounded-lg border border-slate-100 flex gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                      <div>
                          Ces valeurs sont utilisées <strong>uniquement</strong> pour simuler le coût sur des réseaux inconnus ou sans historique.
                          <br/>
                          <span className="opacity-75">Dès que vous avez enregistré des sessions réelles, l'application calcule automatiquement l'efficacité spécifique de chaque réseau. Il est recommandé de ne pas modifier ces valeurs.</span>
                      </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                        <label className={labelClass}>Perte AC (Coeff.)</label>
                        <input type="number" step="0.01" value={settings.ac_loss_factor} onChange={e => updateField('ac_loss_factor', parseFloat(e.target.value))} className={`${inputClass} text-slate-500`} />
                    </div>
                    <div>
                        <label className={labelClass}>Perte DC (Coeff.)</label>
                        <input type="number" step="0.01" value={settings.dc_loss_factor} onChange={e => updateField('dc_loss_factor', parseFloat(e.target.value))} className={`${inputClass} text-slate-500`} />
                    </div>
                    <div>
                        <label className={labelClass}>Overhead (min)</label>
                        <input type="number" value={settings.session_fixed_overhead_min} onChange={e => updateField('session_fixed_overhead_min', parseFloat(e.target.value))} className={`${inputClass} text-slate-500`} />
                    </div>
                    <div>
                        <label className={labelClass}>Seuil Ralent. (%)</label>
                        <input type="number" value={settings.ramp_down_threshold_pct} onChange={e => updateField('ramp_down_threshold_pct', parseFloat(e.target.value))} className={`${inputClass} text-slate-500`} />
                    </div>
                  </div>
              </div>
          </div>
        </div>

        {/* GROUPE 2: Comparatif Thermique & Historique */}
        <div className={sectionClass}>
            <div className="flex items-center gap-3 mb-4 border-b border-slate-100 pb-3">
             <div className="bg-amber-100 p-1.5 rounded-lg text-amber-600">
               <Fuel className="w-5 h-5" />
             </div>
             <h3 className="text-base font-bold text-slate-800">Comparatif Thermique & Historique</h3>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* Column 1: Settings */}
                <div className="bg-amber-50/50 p-4 rounded-xl border border-amber-100 h-full">
                    <div className="flex items-center gap-2 mb-3 text-amber-800 font-bold text-sm">
                        Paramètres de référence
                    </div>
                    <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <div className="flex justify-between items-center mb-1">
                                    <label className={labelClass.replace('mb-1', 'mb-0')}>Conso. Thermique (L/100)</label>
                                    <a 
                                        href="https://www.fiches-auto.fr/consommation" 
                                        target="_blank" 
                                        rel="noopener noreferrer"
                                        className="text-[10px] text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1 transition-colors"
                                        title="Consulter les moyennes sur fiches-auto.fr"
                                    >
                                        <ExternalLink className="w-3 h-3" />
                                        Info
                                    </a>
                                </div>
                                <input type="number" step="0.1" value={settings.ref_consumption_l_100km} onChange={e => updateField('ref_consumption_l_100km', parseFloat(e.target.value))} className={inputClass} />
                            </div>
                             <div>
                                <div className="flex justify-between items-center mb-1">
                                    <label className={labelClass.replace('mb-1', 'mb-0')}>Conso. EV Ref (kWh/100)</label>
                                    <button 
                                        type="button" 
                                        onClick={handleCalculateAvgConso}
                                        disabled={calculatingAvg}
                                        className="text-[10px] text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1 transition-colors disabled:opacity-50"
                                        title="Calculer la moyenne réelle depuis votre historique"
                                    >
                                        <Wand2 className={`w-3 h-3 ${calculatingAvg ? 'animate-spin' : ''}`} />
                                        Calculer
                                    </button>
                                </div>
                                <input type="number" step="0.1" value={settings.ref_ev_consumption_kwh_100km || 18} onChange={e => updateField('ref_ev_consumption_kwh_100km', parseFloat(e.target.value))} className={inputClass} />
                            </div>
                        </div>
                        <InfoBox>
                            Sert à estimer l'autonomie gagnée lors d'une recharge pour calculer l'économie réalisée (Energy-based).
                        </InfoBox>
                        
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
                            <div className="flex justify-between items-center mb-1">
                                <label className={labelClass.replace('mb-1', 'mb-0')}>Prix Référence Actuel (€/L)</label>
                                <button 
                                    type="button" 
                                    onClick={handleFetchPrice}
                                    disabled={fetchingPrice}
                                    className="text-[10px] text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1 transition-colors disabled:opacity-50"
                                    title="Récupérer le prix moyen actuel en France"
                                >
                                    <Wand2 className={`w-3 h-3 ${fetchingPrice ? 'animate-spin' : ''}`} />
                                    Moyenne France
                                </button>
                            </div>
                            <input type="number" step="0.001" value={settings.ref_fuel_price} onChange={e => updateField('ref_fuel_price', parseFloat(e.target.value))} className={inputClass} />
                            <div className="mt-1 text-[10px] text-slate-400">Prix par défaut si l'historique officiel est manquant.</div>
                        </div>
                    </div>
                </div>

                {/* Column 2: Sync Action */}
                <div className="flex flex-col justify-between h-full bg-slate-50 p-4 rounded-xl border border-slate-100">
                    <div>
                        <div className="flex items-center gap-2 mb-3 text-slate-800 font-bold text-sm">
                            <Database className="w-4 h-4 text-slate-500" /> Synchronisation Historique
                        </div>
                        <p className="text-xs text-slate-500 mb-4 leading-relaxed">
                            Cette fonction met à jour chaque session passée avec le prix officiel du carburant en France à la date exacte de la charge.
                            <br/><br/>
                            Cela permet d'affiner le calcul des économies réalisées par rapport à votre référence thermique ci-contre.
                        </p>
                    </div>

                    <div className="space-y-3 pt-4 border-t border-slate-200">
                         {/* CHECKBOX FORCE SYNC */}
                        <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                            <input 
                                type="checkbox" 
                                checked={forceSync}
                                onChange={(e) => setForceSync(e.target.checked)}
                                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            />
                            <span>Écraser les prix déjà synchronisés</span>
                        </label>

                        {syncingHistory ? (
                            <div className="w-full bg-white border border-slate-200 rounded-xl h-10 px-4 flex items-center justify-between">
                                 <span className="text-xs font-bold text-slate-500">
                                     {syncProgress ? Math.round((syncProgress.current / syncProgress.total) * 100) : 0}%
                                 </span>
                                 <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                            </div>
                        ) : (
                            <button 
                                type="button" 
                                onClick={handleSyncHistoryRequest}
                                className="w-full px-4 py-2 bg-white text-blue-700 font-bold rounded-xl border border-slate-200 hover:bg-blue-50 hover:border-blue-200 transition-colors flex items-center justify-center gap-2"
                            >
                                <Link className="w-4 h-4" />
                                Lancer la synchronisation
                            </button>
                        )}
                    </div>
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

      {/* MODAL: Sync Confirmation */}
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

       {/* MODAL: Calibration Confirmation */}
      <ConfirmModal 
        isOpen={showConfirmCalibration}
        onClose={() => setShowConfirmCalibration(false)}
        onConfirm={handleCalibrationRequest}
        title="Recalibrer les réseaux ?"
        message={
            <div className="text-slate-600 text-sm">
                <p>Vous avez modifié la <strong>Capacité Batterie</strong> ou d'autres données physiques.</p>
                <p className="mt-2">Il est recommandé de lancer cette opération pour mettre à jour les statistiques d'efficacité (Pertes/Ratio) de tous vos réseaux enregistrés en se basant sur cette nouvelle capacité.</p>
                <p className="mt-2 text-xs text-slate-500">Vos paramètres actuels seront d'abord enregistrés.</p>
            </div>
        }
        confirmLabel="Recalibrer"
        variant="info"
      />
    </div>
  );
};
