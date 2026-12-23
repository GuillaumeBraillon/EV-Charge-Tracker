import React, { useState } from "react";
import { UserSettings } from "../types";
import { Loader2, AlertTriangle, CheckCircle2 } from "lucide-react";
import { ConfirmModal } from "./ConfirmModal";
import { VehicleSettingsSection } from "./settings/VehicleSettingsSection";
import { ThermalSettingsSection } from "./settings/ThermalSettingsSection";
import { useSyncHistory } from "../hooks/useSyncHistory";
import { ActionsPanel } from "./settings/ActionsPanel";
import { useSettingsActions } from "../hooks/useSettingsActions";
import { useSettingsAutosave } from "../hooks/useSettingsAutosave";

interface ChargingSettingsProps {
  settings: UserSettings;
  onRefresh: () => Promise<void>;
  /** Réglages enregistrés : l'application met à jour ses calculs sans tout recharger */
  onSaved: (settings: UserSettings) => void;
  onSaveError: (message: string) => void;
}

export const ChargingSettings: React.FC<ChargingSettingsProps> = ({ settings: initialSettings, onRefresh, onSaved, onSaveError }) => {
  const { settings, saving, savedBadge, applyChanges, flush, restoreEmptyFields } = useSettingsAutosave({ initialSettings, onSaved, onError: onSaveError });
  // Network Calibration State
  const [showConfirmCalibration, setShowConfirmCalibration] = useState(false);
  const [showSuccessCalibration, setShowSuccessCalibration] = useState(false);

  // Modal State
  const [alertInfo, setAlertInfo] = useState<{ title: string; message: string; variant: "info" | "danger" } | null>(null);
  const { syncingHistory, syncProgress, forceSync, setForceSync, showConfirmSync, requestSyncHistory, closeSyncHistoryConfirm, executeSyncHistory } =
    useSyncHistory({
      onRefresh,
      onError: setAlertInfo,
    });
  const {
    fetchingPrice,
    calculatingAvg,
    calibrating,
    rebuildingGlobalCurves,
    handleFetchPrice,
    handleCalculateAvgConso,
    handleCalibration,
    handleRebuildGlobalCurves,
    handleBulkUpdate,
  } = useSettingsActions({ flushSettings: flush, applyChanges, onRefresh, onAlert: setAlertInfo, executeSyncHistory });

  const handleCalibrationRequest = async () => {
    setShowConfirmCalibration(false);
    if (await handleCalibration()) setShowSuccessCalibration(true);
  };

  const updateField = (field: keyof UserSettings, value: number) => {
    applyChanges({ [field]: value });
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

      <div className="space-y-6" onBlur={restoreEmptyFields}>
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
