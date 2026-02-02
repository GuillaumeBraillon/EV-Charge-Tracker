
import React from 'react';
import { UserSettings } from '../../types';
import { FUEL_TYPES } from '../../services/fuelService';
import { Fuel, ExternalLink, Wand2, Database, Link, Loader2, Info } from 'lucide-react';

const InfoBox = ({ children }: { children?: React.ReactNode }) => (
  <div className="mt-1.5 flex gap-2 items-start text-[11px] text-slate-500 bg-slate-50 p-2 rounded border border-slate-100 leading-snug">
    <Info className="w-3.5 h-3.5 text-blue-500 mt-0.5 shrink-0" />
    <div className="opacity-90">{children}</div>
  </div>
);

interface ThermalSettingsSectionProps {
    settings: UserSettings;
    onUpdate: (field: keyof UserSettings, value: number) => void;
    
    // Price Actions
    onFetchPrice: () => void;
    isFetchingPrice: boolean;
    onCalculateAvgConso: () => void;
    isCalculatingAvg: boolean;

    // Sync Actions
    onSyncRequest: () => void;
    isSyncing: boolean;
    syncProgress: { current: number, total: number } | null;
    forceSync: boolean;
    setForceSync: (val: boolean) => void;
}

export const ThermalSettingsSection: React.FC<ThermalSettingsSectionProps> = ({
    settings,
    onUpdate,
    onFetchPrice,
    isFetchingPrice,
    onCalculateAvgConso,
    isCalculatingAvg,
    onSyncRequest,
    isSyncing,
    syncProgress,
    forceSync,
    setForceSync
}) => {
    
    const inputClass = "w-full p-2 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-slate-700 text-sm";
    const labelClass = "block text-[11px] font-bold text-slate-500 mb-1 ml-1 uppercase tracking-wide";
    const sectionClass = "bg-white rounded-2xl shadow-sm border border-slate-200 p-5";

    return (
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
                                <input type="number" step="0.1" value={settings.ref_consumption_l_100km} onChange={e => onUpdate('ref_consumption_l_100km', parseFloat(e.target.value))} className={inputClass} />
                            </div>
                             <div>
                                <div className="flex justify-between items-center mb-1">
                                    <label className={labelClass.replace('mb-1', 'mb-0')}>Conso. EV Ref (kWh/100)</label>
                                    <button 
                                        type="button" 
                                        onClick={onCalculateAvgConso}
                                        disabled={isCalculatingAvg}
                                        className="text-[10px] text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1 transition-colors disabled:opacity-50"
                                        title="Calculer la moyenne réelle depuis votre historique"
                                    >
                                        <Wand2 className={`w-3 h-3 ${isCalculatingAvg ? 'animate-spin' : ''}`} />
                                        Calculer
                                    </button>
                                </div>
                                <input type="number" step="0.1" value={settings.ref_ev_consumption_kwh_100km || 18} onChange={e => onUpdate('ref_ev_consumption_kwh_100km', parseFloat(e.target.value))} className={inputClass} />
                            </div>
                        </div>
                        <InfoBox>
                            Sert à estimer l'autonomie gagnée lors d'une recharge pour calculer l'économie réalisée (Energy-based).
                        </InfoBox>
                        
                        <div>
                             <label className={labelClass}>Type de Carburant</label>
                             <select 
                                value={settings.fuel_type_id || 1} 
                                onChange={(e) => onUpdate('fuel_type_id', parseInt(e.target.value))}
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
                                    onClick={onFetchPrice}
                                    disabled={isFetchingPrice}
                                    className="text-[10px] text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1 transition-colors disabled:opacity-50"
                                    title="Récupérer le prix moyen actuel en France"
                                >
                                    <Wand2 className={`w-3 h-3 ${isFetchingPrice ? 'animate-spin' : ''}`} />
                                    Moyenne France
                                </button>
                            </div>
                            <input type="number" step="0.001" value={settings.ref_fuel_price} onChange={e => onUpdate('ref_fuel_price', parseFloat(e.target.value))} className={inputClass} />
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

                        {isSyncing ? (
                            <div className="w-full bg-white border border-slate-200 rounded-xl h-10 px-4 flex items-center justify-between">
                                 <span className="text-xs font-bold text-slate-500">
                                     {syncProgress ? Math.round((syncProgress.current / syncProgress.total) * 100) : 0}%
                                 </span>
                                 <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                            </div>
                        ) : (
                            <button 
                                type="button" 
                                onClick={onSyncRequest}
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
    );
};
