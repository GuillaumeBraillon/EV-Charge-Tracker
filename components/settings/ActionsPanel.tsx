import React from "react";
import { Wand2, Link, Activity, RefreshCw, Fuel, Loader2 } from "lucide-react";

interface ActionsPanelProps {
  onBulkUpdate: () => Promise<void>;
  onCalculateAvgConso: () => void;
  isCalculatingAvg: boolean;
  onFetchPrice: () => void;
  isFetchingPrice: boolean;
  onSyncRequest: () => void;
  isSyncing: boolean;
  syncProgress: { current: number; total: number } | null;
  forceSync: boolean;
  setForceSync: (val: boolean) => void;
  onCalibrationRequest: () => void;
  isCalibrating: boolean;
  onRebuildGlobalCurves: () => void;
  isRebuildingGlobalCurves: boolean;
}

interface ActionRowProps {
  iconBg: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  action: React.ReactNode;
  extra?: React.ReactNode;
}

const ActionRow: React.FC<ActionRowProps> = ({ iconBg, icon, title, description, action, extra }) => (
  <div className="flex items-start justify-between gap-4 py-4 border-b border-slate-100 last:border-0">
    <div className="flex items-start gap-3 flex-1 min-w-0">
      <div className={`p-2 rounded-lg shrink-0 mt-0.5 ${iconBg}`}>{icon}</div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold text-slate-800">{title}</p>
        <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{description}</p>
        {extra && <div className="mt-2">{extra}</div>}
      </div>
    </div>
    <div className="shrink-0">{action}</div>
  </div>
);

export const ActionsPanel: React.FC<ActionsPanelProps> = ({
  onBulkUpdate,
  onCalculateAvgConso,
  isCalculatingAvg,
  onFetchPrice,
  isFetchingPrice,
  onSyncRequest,
  isSyncing,
  syncProgress,
  forceSync,
  setForceSync,
  onCalibrationRequest,
  isCalibrating,
  onRebuildGlobalCurves,
  isRebuildingGlobalCurves,
}) => {
  const btnBase = "text-xs font-bold px-3 py-1.5 rounded-lg border flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50";

  // Bouton global
  const [updatingAll, setUpdatingAll] = React.useState(false);
  const handleUpdateAll = async () => {
    setUpdatingAll(true);
    try {
      await onBulkUpdate();
    } finally {
      setUpdatingAll(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
      <div className="flex items-center gap-3 mb-1 border-b border-slate-100 pb-3 justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-100 p-1.5 rounded-lg text-indigo-600">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800">Actions & Synchronisation</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">Calculs, calibrations et synchronisations des données.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleUpdateAll}
          disabled={updatingAll || isCalculatingAvg || isFetchingPrice || isSyncing || isCalibrating || isRebuildingGlobalCurves}
          className="text-xs font-bold px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-colors flex items-center gap-1.5 disabled:opacity-50"
        >
          {updatingAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          {updatingAll ? "Mise à jour..." : "Tout mettre à jour"}
        </button>
      </div>

      <div>
        {/* Conso EV */}
        <ActionRow
          iconBg="bg-blue-100"
          icon={<Wand2 className="w-4 h-4 text-blue-600" />}
          title="Conso. EV Réf. (kWh/100)"
          description="Calcule automatiquement votre consommation électrique réelle depuis l'historique des sessions enregistrées et met à jour la valeur de référence."
          action={
            <button
              type="button"
              onClick={onCalculateAvgConso}
              disabled={isCalculatingAvg}
              className={`${btnBase} text-blue-700 bg-blue-50 hover:bg-blue-100 border-blue-100`}
            >
              {isCalculatingAvg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
              {isCalculatingAvg ? "Calcul..." : "Calculer"}
            </button>
          }
        />

        {/* Fuel price */}
        <ActionRow
          iconBg="bg-amber-100"
          icon={<Fuel className="w-4 h-4 text-amber-600" />}
          title="Prix Moyen Carburant France"
          description="Récupère le prix officiel moyen du carburant actuellement en France (données gouvernementales) et met à jour la valeur de référence."
          action={
            <button
              type="button"
              onClick={onFetchPrice}
              disabled={isFetchingPrice}
              className={`${btnBase} text-amber-700 bg-amber-50 hover:bg-amber-100 border-amber-100`}
            >
              {isFetchingPrice ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Fuel className="w-3.5 h-3.5" />}
              {isFetchingPrice ? "Récup..." : "Moyenne France"}
            </button>
          }
        />

        {/* Sync history */}
        <ActionRow
          iconBg="bg-slate-100"
          icon={<Link className="w-4 h-4 text-slate-600" />}
          title="Synchronisation Historique Carburant"
          description="Met à jour chaque session passée avec le prix officiel du carburant en France à la date exacte de la recharge, pour affiner le calcul des économies réalisées."
          extra={
            <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={forceSync}
                onChange={(e) => setForceSync(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Écraser les prix déjà synchronisés</span>
            </label>
          }
          action={
            isSyncing ? (
              <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 flex items-center gap-2 min-w-[100px]">
                <span className="text-xs font-bold text-slate-500">{syncProgress ? Math.round((syncProgress.current / syncProgress.total) * 100) : 0}%</span>
                <Loader2 className="w-3.5 h-3.5 text-blue-600 animate-spin" />
              </div>
            ) : (
              <button type="button" onClick={onSyncRequest} className={`${btnBase} text-slate-700 bg-white hover:bg-slate-50 border-slate-200`}>
                <Link className="w-3.5 h-3.5" />
                Synchroniser
              </button>
            )
          }
        />

        {/* Recalibrate networks */}
        <ActionRow
          iconBg="bg-indigo-100"
          icon={<Activity className="w-4 h-4 text-indigo-600" />}
          title="Recalibrer les Réseaux"
          description="Analyse toutes vos sessions pour recalculer les paramètres physiques d'efficacité (pertes, seuil de ralentissement, sample count) de chaque réseau enregistré."
          action={
            <button
              type="button"
              onClick={onCalibrationRequest}
              disabled={isCalibrating}
              className={`${btnBase} text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border-indigo-100`}
            >
              {isCalibrating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Activity className="w-3.5 h-3.5" />}
              {isCalibrating ? "Calcul..." : "Recalibrer"}
            </button>
          }
        />

        {/* Rebuild global curves */}
        <ActionRow
          iconBg="bg-sky-100"
          icon={<RefreshCw className="w-4 h-4 text-sky-600" />}
          title="Recalculer Courbe Globale Véhicule"
          description="Reconstruit les courbes de charge AC et DC de votre véhicule depuis toutes les sessions importées (ex : données Home Assistant), pour améliorer la précision des estimations."
          action={
            <button
              type="button"
              onClick={onRebuildGlobalCurves}
              disabled={isRebuildingGlobalCurves}
              className={`${btnBase} text-sky-700 bg-sky-50 hover:bg-sky-100 border-sky-100`}
            >
              {isRebuildingGlobalCurves ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              {isRebuildingGlobalCurves ? "Calcul..." : "Recalculer"}
            </button>
          }
        />
      </div>
    </div>
  );
};
