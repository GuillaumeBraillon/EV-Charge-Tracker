import React, { useState, useEffect, useRef } from "react";
import { UserSettings } from "../types";
import { SettingsService } from "../services/settingsService";
import { FuelService } from "../services/fuelService";
import { SessionService } from "../services/sessionService";
import { Loader2, AlertTriangle, CheckCircle2 } from "lucide-react";
import { ConfirmModal } from "./ConfirmModal";
import { VehicleSettingsSection } from "./settings/VehicleSettingsSection";
import { ThermalSettingsSection } from "./settings/ThermalSettingsSection";
import { logger } from "../services/logger";
import { syncNetworkCalibration } from "@/services/networkCalibration";
import { useSyncHistory } from "../hooks/useSyncHistory";
import { ActionsPanel } from "./settings/ActionsPanel";

interface ChargingSettingsProps {
  settings: UserSettings;
  onRefresh: () => Promise<void>;
}

export const ChargingSettings: React.FC<ChargingSettingsProps> = ({ settings: initialSettings, onRefresh }) => {
  const [settings, setSettings] = useState<UserSettings>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [savedBadge, setSavedBadge] = useState(false);
  const isInitialMount = useRef(true);
  const lastSavedSettings = useRef<UserSettings>(initialSettings);
  const [fetchingPrice, setFetchingPrice] = useState(false);
  const [calculatingAvg, setCalculatingAvg] = useState(false);
  const [rebuildingGlobalCurves, setRebuildingGlobalCurves] = useState(false);

  // Network Calibration State
  const [calibrating, setCalibrating] = useState(false);
  const [showConfirmCalibration, setShowConfirmCalibration] = useState(false);
  const [showSuccessCalibration, setShowSuccessCalibration] = useState(false);

  // Modal State
  const [alertInfo, setAlertInfo] = useState<{ title: string; message: string; variant: "info" | "danger" } | null>(null);
  const { syncingHistory, syncProgress, forceSync, setForceSync, showConfirmSync, requestSyncHistory, closeSyncHistoryConfirm, executeSyncHistory } =
    useSyncHistory({
      onRefresh,
      onError: setAlertInfo,
    });

  // Sync if parent updates
  useEffect(() => {
    lastSavedSettings.current = initialSettings;
    setSettings(initialSettings);
  }, [initialSettings]);

  // Auto-save avec debounce
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    if (settings === lastSavedSettings.current) {
      return;
    }
    const timer = setTimeout(async () => {
      setSaving(true);
      try {
        await SettingsService.updateSettings(settings.id, settings);
        lastSavedSettings.current = settings;
        setSavedBadge(true);
        setTimeout(() => setSavedBadge(false), 2000);
      } catch (err) {
        logger.error("Auto-save error", err);
        setAlertInfo({ title: "Erreur", message: "Impossible d'enregistrer les paramètres.", variant: "danger" });
      } finally {
        setSaving(false);
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [settings]);

  const handleFetchPrice = async () => {
    if (!settings.fuel_type_id) return;
    setFetchingPrice(true);
    try {
      const price = await FuelService.getCurrentAveragePrice(settings.fuel_type_id);
      if (price) {
        setSettings((prev) => ({ ...prev, ref_fuel_price: price }));
      } else {
        logger.warn("Impossible de récupérer le prix.");
        setAlertInfo({
          title: "Information",
          message: "Impossible de récupérer le prix moyen actuel. Veuillez réessayer plus tard ou le saisir manuellement.",
          variant: "info",
        });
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
      const sessions = await SessionService.getSessions(settings);
      const stats = SessionService.getStats(sessions);

      if (stats && stats.avgConso100km > 0) {
        setSettings((prev) => ({ ...prev, ref_ev_consumption_kwh_100km: stats.avgConso100km }));
      } else {
        setAlertInfo({
          title: "Données insuffisantes",
          message: "Pas assez de données de conduite pour calculer une moyenne fiable. Effectuez plus de trajets et de recharges pour utiliser cette fonction.",
          variant: "info",
        });
      }
    } catch (e) {
      logger.error("Erreur calcul auto", e);
      setAlertInfo({ title: "Erreur", message: "Une erreur est survenue lors du calcul de la consommation.", variant: "danger" });
    } finally {
      setCalculatingAvg(false);
    }
  };

  const handleCalibrationRequest = async () => {
    if (!settings) return;
    setCalibrating(true);
    setShowConfirmCalibration(false);
    try {
      await SettingsService.updateSettings(settings.id, settings);
      await syncNetworkCalibration(settings);
      await onRefresh();
      setShowSuccessCalibration(true);
    } catch (e) {
      logger.error("Calibration error", e);
      setAlertInfo({
        title: "Erreur de calibration",
        message: "Une erreur est survenue lors de l'analyse des réseaux. Veuillez réessayer.",
        variant: "danger",
      });
    } finally {
      setCalibrating(false);
    }
  };

  const handleRebuildGlobalCurves = async () => {
    setRebuildingGlobalCurves(true);
    try {
      await SettingsService.updateSettings(settings.id, settings);
      await SettingsService.rebuildChargingCurvesFromImports();
      await onRefresh();
      setAlertInfo({
        title: "Courbes globales recalculées",
        message: "Les courbes de charge AC et DC du véhicule ont été reconstruites depuis toutes les sessions importées.",
        variant: "info",
      });
    } catch (error) {
      logger.error("Erreur recalcul courbes globales", error);
      setAlertInfo({
        title: "Erreur",
        message: "Impossible de recalculer les courbes globales du véhicule.",
        variant: "danger",
      });
    } finally {
      setRebuildingGlobalCurves(false);
    }
  };

  // Exécution groupée sans modals de confirmation intermédiaires
  const handleBulkUpdate = async () => {
    // 1. Conso EV réelle
    try {
      setCalculatingAvg(true);
      const sessions = await SessionService.getSessions(settings);
      const stats = SessionService.getStats(sessions);
      if (stats && stats.avgConso100km > 0) {
        setSettings((prev) => ({ ...prev, ref_ev_consumption_kwh_100km: stats.avgConso100km }));
      }
    } catch (e) {
      logger.error("BulkUpdate: calcul conso", e);
    } finally {
      setCalculatingAvg(false);
    }

    // 2. Prix carburant
    try {
      if (settings.fuel_type_id) {
        setFetchingPrice(true);
        const price = await FuelService.getCurrentAveragePrice(settings.fuel_type_id);
        if (price) setSettings((prev) => ({ ...prev, ref_fuel_price: price }));
      }
    } catch (e) {
      logger.error("BulkUpdate: fetch price", e);
    } finally {
      setFetchingPrice(false);
    }

    // 3. Sync historique carburant (version directe, sans modal de confirmation)
    await executeSyncHistory();

    // 4. Recalibrer réseaux (sans modal de confirmation ni de succès)
    try {
      setCalibrating(true);
      await SettingsService.updateSettings(settings.id, settings);
      await syncNetworkCalibration(settings);
    } catch (e) {
      logger.error("BulkUpdate: calibration", e);
    } finally {
      setCalibrating(false);
    }

    // 5. Recalculer courbes globales
    try {
      setRebuildingGlobalCurves(true);
      await SettingsService.updateSettings(settings.id, settings);
      await SettingsService.rebuildChargingCurvesFromImports();
    } catch (e) {
      logger.error("BulkUpdate: rebuild curves", e);
    } finally {
      setRebuildingGlobalCurves(false);
    }

    // 6. Refresh final + une seule notification
    await onRefresh();
    setAlertInfo({
      title: "Mise à jour complète",
      message: "Toutes les données ont été synchronisées et recalculées avec succès.",
      variant: "info",
    });
  };

  const updateField = (field: keyof UserSettings, value: number) => {
    if (!settings) return;
    setSettings({ ...settings, [field]: value });
  };

  return (
    <div className="">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 mb-6">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold text-slate-800">Paramètres</h2>
            {saving && (
              <span className="flex items-center gap-1 text-xs text-slate-400 mt-1">
                <Loader2 className="w-3 h-3 animate-spin" />
                Enregistrement...
              </span>
            )}
            {savedBadge && !saving && (
              <span className="flex items-center gap-1 text-xs text-emerald-500 mt-1">
                <CheckCircle2 className="w-3 h-3" />
                Enregistré
              </span>
            )}
          </div>
          <p className="text-slate-500 text-sm">Configuration du véhicule et valeurs de référence.</p>
        </div>
      </div>

      <div className="space-y-6">
        {/* COMPONENT 2: THERMAL & HISTORY */}
        <ThermalSettingsSection settings={settings} onUpdate={updateField} />
        {/* COMPONENT 1: VEHICLE & PHYSICS */}
        <VehicleSettingsSection settings={settings} onUpdate={updateField} />
        {/* ACTIONS PANEL */}
        <ActionsPanel
          onBulkUpdate={handleBulkUpdate}
          onCalculateAvgConso={handleCalculateAvgConso}
          isCalculatingAvg={calculatingAvg}
          onFetchPrice={handleFetchPrice}
          isFetchingPrice={fetchingPrice}
          onSyncRequest={requestSyncHistory}
          isSyncing={syncingHistory}
          syncProgress={syncProgress}
          forceSync={forceSync}
          setForceSync={setForceSync}
          onCalibrationRequest={() => setShowConfirmCalibration(true)}
          isCalibrating={calibrating}
          onRebuildGlobalCurves={handleRebuildGlobalCurves}
          isRebuildingGlobalCurves={rebuildingGlobalCurves}
        />
      </div>

      {/* MODAL: Sync Confirmation */}
      <ConfirmModal
        isOpen={showConfirmSync}
        onClose={closeSyncHistoryConfirm}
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
            <p>
              Vous avez modifié la <strong>Capacité Batterie</strong> ou d'autres données physiques.
            </p>
            <p className="mt-2">
              Il est recommandé de lancer cette opération pour mettre à jour les statistiques d'efficacité (Pertes/Ratio) de tous vos réseaux enregistrés en se
              basant sur cette nouvelle capacité.
            </p>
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
        title={alertInfo?.title || ""}
        message={alertInfo?.message || ""}
        confirmLabel="OK"
        cancelLabel={null}
        variant={alertInfo?.variant || "info"}
      />
    </div>
  );
};
