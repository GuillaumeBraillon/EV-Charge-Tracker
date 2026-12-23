import React from "react";
import { Activity, Globe, Trash2, Upload } from "lucide-react";
import { ComputedSessionStats } from "../../../types";
import { SessionChargingChart } from "../SessionChargingChart";
import { SessionChargingCurveState } from "../../../hooks/useSessionChargingCurve";

interface SessionChargingCurveSectionProps {
  session: ComputedSessionStats;
  curve: SessionChargingCurveState;
}

/** Courbe de recharge Home Assistant : graphique, import CSV / N8N, calibration du réseau, suppression. */
export const SessionChargingCurveSection: React.FC<SessionChargingCurveSectionProps> = ({ session, curve }) => (
  <>
    {curve.curveError && (
      <p role="alert" className="text-xs text-red-600 font-medium">
        {curve.curveError}
      </p>
    )}

    {curve.chargingPoints && curve.chargingPoints.length > 0 ? (
      <SessionChargingChart points={curve.chargingPoints} />
    ) : (
      <div className="bg-slate-50 border border-dashed border-slate-200 rounded-xl p-4 flex flex-col items-center gap-2">
        <p className="text-xs text-slate-400 text-center">
          Aucune courbe de recharge. Importez un export CSV Home Assistant pour visualiser la puissance et le SOC.
        </p>
        <button
          onClick={() => curve.openFilePicker()}
          disabled={curve.isImporting}
          className="flex items-center gap-2 px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 rounded-lg text-xs font-medium transition-colors disabled:opacity-50"
        >
          <Upload className="w-3.5 h-3.5" />
          {curve.isImporting ? "Import en cours…" : "Importer un CSV Home Assistant"}
        </button>
        <button
          onClick={curve.handleWebhookImport}
          disabled={curve.isWebhookImporting}
          className="flex items-center gap-2 px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 rounded-lg text-xs font-medium transition-colors disabled:opacity-50"
        >
          <Globe className="w-3.5 h-3.5" />
          {curve.isWebhookImporting ? "Import N8N…" : "Importer via N8N"}
        </button>
      </div>
    )}

    {/* Boutons si courbe déjà présente */}
    {curve.chargingPoints && curve.chargingPoints.length > 0 && (
      <div className="flex items-center justify-between gap-2">
        {session.chargingNetworkId && session.chargerPowerKw > 0 ? (
          <button
            onClick={curve.handleCalibrateNetwork}
            disabled={curve.isCalibrating || curve.calibrationDone}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 rounded-lg text-xs font-medium transition-colors disabled:opacity-50"
          >
            <Activity className="w-3.5 h-3.5" />
            {curve.isCalibrating ? "Calibration…" : curve.calibrationDone ? "Réseau calibré ✓" : "Calibrer le réseau"}
          </button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-3">
          <button
            onClick={curve.requestDeleteCurve}
            disabled={curve.isDeletingCurve}
            className="flex items-center gap-1.5 text-xs text-red-400 hover:text-red-600 transition-colors disabled:opacity-50"
          >
            <Trash2 className="w-3 h-3" />
            {curve.isDeletingCurve ? "Suppression…" : "Supprimer la courbe"}
          </button>
          <button
            onClick={() => curve.openFilePicker()}
            disabled={curve.isImporting}
            className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-600 transition-colors disabled:opacity-50"
          >
            <Upload className="w-3 h-3" />
            {curve.isImporting ? "Import…" : "Remplacer"}
          </button>
          <button
            onClick={curve.handleWebhookImport}
            disabled={curve.isWebhookImporting}
            className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-600 transition-colors disabled:opacity-50"
          >
            <Globe className="w-3 h-3" />
            {curve.isWebhookImporting ? "Import N8N…" : "N8N"}
          </button>
        </div>
      </div>
    )}

    {/* Input CSV caché */}
    <input ref={curve.fileInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={curve.handleCsvImport} />
  </>
);
