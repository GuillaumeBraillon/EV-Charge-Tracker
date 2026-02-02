
import React, { useState, useEffect } from 'react';
import { UserSettings } from '../types';
import { SettingsService } from '../services/settingsService';
import { FuelService } from '../services/fuelService';
import { SessionService } from '../services/sessionService';
import { NetworkService } from '../services/networkService';
import { Save, Loader2, AlertTriangle } from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';
import { VehicleSettingsSection } from './settings/VehicleSettingsSection';
import { ThermalSettingsSection } from './settings/ThermalSettingsSection';
import { logger } from '../services/logger';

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
  const [showSuccessCalibration, setShowSuccessCalibration] = useState(false);
  
  // Modal State
  const [showConfirmSync, setShowConfirmSync] = useState(false);
  const [alertInfo, setAlertInfo] = useState<{title: string, message: string, variant: 'info' | 'danger'} | null>(null);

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
      logger.error('Erreur sauvegarde', err);
      setAlertInfo({ title: "Erreur", message: "Impossible d'enregistrer les paramètres.", variant: "danger" });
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
              logger.warn("Impossible de récupérer le prix.");
              setAlertInfo({ title: "Information", message: "Impossible de récupérer le prix moyen actuel. Veuillez réessayer plus tard ou le saisir manuellement.", variant: "info" });
          }
      } catch (e) {
          logger.error(e);
          setAlertInfo({ title: "Erreur", message: "Une erreur est survenue lors de la récupération du prix.", variant: "danger" });
      } finally {
          setFetchingPrice(false);
      }
  };

  const handleCalculateAvgConso = async () => {
      setCalculatingAvg(true);
      try {
          const sessions = await SessionService.getSessions();
          const stats = SessionService.getStats(sessions);
          
          if (stats && stats.avg_conso_100km > 0) {
              setSettings(prev => ({ ...prev, ref_ev_consumption_kwh_100km: stats.avg_conso_100km }));
          } else {
              setAlertInfo({ 
                  title: "Données insuffisantes", 
                  message: "Pas assez de données de conduite pour calculer une moyenne fiable. Effectuez plus de trajets et de recharges pour utiliser cette fonction.", 
                  variant: "info" 
              });
          }
      } catch (e) {
          logger.error("Erreur calcul auto", e);
          setAlertInfo({ title: "Erreur", message: "Une erreur est survenue lors du calcul de la consommation.", variant: "danger" });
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
          await SessionService.updateHistoricalPrices((current, total) => {
              setSyncProgress({ current, total });
          }, forceSync);
          await onRefresh();
      } catch (e) {
          logger.error(e);
          setAlertInfo({ title: "Erreur", message: "La synchronisation de l'historique a échoué partiellement ou totalement.", variant: "danger" });
      } finally {
          setTimeout(() => {
              setSyncingHistory(false);
              setSyncProgress(null);
          }, 1000);
      }
  };

  const handleCalibrationRequest = async () => {
      if (!settings) return;
      setCalibrating(true);
      setShowConfirmCalibration(false);
      try {
        await SettingsService.updateSettings(settings.id, settings);
        await NetworkService.syncNetworkCalibration(settings);
        await onRefresh();
        setShowSuccessCalibration(true);
      } catch (e) {
        logger.error("Calibration error", e);
        setAlertInfo({ title: "Erreur de calibration", message: "Une erreur est survenue lors de l'analyse des réseaux. Veuillez réessayer.", variant: "danger" });
      } finally {
        setCalibrating(false);
      }
  };

  const updateField = (field: keyof UserSettings, value: number) => {
    if (!settings) return;
    setSettings({ ...settings, [field]: value });
  };

  return (
    <div className="">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 mb-6">
        <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-bold text-slate-800">Paramètres</h2>
            <p className="text-slate-500 text-sm">Configuration du véhicule et valeurs de référence.</p>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        
        {/* COMPONENT 1: VEHICLE & PHYSICS */}
        <VehicleSettingsSection 
            settings={settings}
            onUpdate={updateField}
            onCalibrationRequest={() => setShowConfirmCalibration(true)}
            isCalibrating={calibrating}
        />

        {/* COMPONENT 2: THERMAL & HISTORY */}
        <ThermalSettingsSection 
            settings={settings}
            onUpdate={updateField}
            onFetchPrice={handleFetchPrice}
            isFetchingPrice={fetchingPrice}
            onCalculateAvgConso={handleCalculateAvgConso}
            isCalculatingAvg={calculatingAvg}
            onSyncRequest={handleSyncHistoryRequest}
            isSyncing={syncingHistory}
            syncProgress={syncProgress}
            forceSync={forceSync}
            setForceSync={setForceSync}
        />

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

      {/* MODAL: Calibration SUCCESS */}
      <ConfirmModal 
        isOpen={showSuccessCalibration}
        onClose={() => setShowSuccessCalibration(false)}
        onConfirm={() => setShowSuccessCalibration(false)}
        title="Calibration terminée"
        message="L'analyse des sessions est terminée. Les profils d'efficacité de vos réseaux ont été mis à jour pour améliorer la précision des estimations futures."
        confirmLabel="Parfait"
        cancelLabel={null} // Hide cancel button
        variant="success"
      />

      {/* MODAL: Generic Alerts */}
      <ConfirmModal 
        isOpen={!!alertInfo}
        onClose={() => setAlertInfo(null)}
        onConfirm={() => setAlertInfo(null)}
        title={alertInfo?.title || ''}
        message={alertInfo?.message || ''}
        confirmLabel="OK"
        cancelLabel={null}
        variant={alertInfo?.variant || 'info'}
      />
    </div>
  );
};
