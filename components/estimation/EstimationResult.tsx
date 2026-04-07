import React from "react";
import { AlertTriangle, Clock, Zap, Euro, BadgeCheck, Info, Loader2, Save, Activity } from "lucide-react";
import { InfoTooltip } from "../InfoTooltip";

interface EstimationResultProps {
  result: {
    duration_minutes: number;
    duration_min?: number;
    duration_max?: number;
    cost_total: number;
    cost_min?: number;
    cost_max?: number;
    cost_kwh: number;
    gross_kwh: number;
    gross_kwh_min?: number;
    gross_kwh_max?: number;
    applied_rule_name?: string;
    is_subscription?: boolean;
    calibrated_from_ha?: boolean;
  } | null;
  sampleCount: number;
  onSave: () => void;
  saving: boolean;
}

export const EstimationResult: React.FC<EstimationResultProps> = ({ result, sampleCount, onSave, saving }) => {
  const haCalibrated = result?.calibrated_from_ha === true;

  // Variance Display Logic
  let variancePct = "10%";
  if (haCalibrated) variancePct = "3%";
  else if (sampleCount > 5) variancePct = "4%";
  else if (sampleCount > 2) variancePct = "7%";

  // Reliability badge
  type ReliabilityLevel = "ha" | "high" | "medium" | "low";
  const reliabilityLevel: ReliabilityLevel = haCalibrated ? "ha" : sampleCount > 5 ? "high" : sampleCount > 0 ? "medium" : "low";

  const reliabilityConfig: Record<ReliabilityLevel, { label: string; color: string; tooltip: string }> = {
    ha: {
      label: "Courbe HA · Très élevée",
      color: "text-sky-400",
      tooltip: "Paramètres physiques calibrés depuis une courbe de recharge Home Assistant réelle. Variance ±3%.",
    },
    high: {
      label: "Fiabilité Élevée",
      color: "text-emerald-400",
      tooltip: `Basé sur ${sampleCount} sessions. Variance ±4%.`,
    },
    medium: {
      label: "Fiabilité Moyenne",
      color: "text-amber-400",
      tooltip: `Basé sur ${sampleCount} session(s). Variance ±7%.`,
    },
    low: {
      label: "Fiabilité Faible",
      color: "text-slate-500",
      tooltip: "Paramètres génériques, aucune session historique. Variance ±10%.",
    },
  };

  const { label: reliabilityLabel, color: reliabilityColor, tooltip: reliabilityTooltip } = reliabilityConfig[reliabilityLevel];

  return (
    <div className="flex flex-col gap-4">
      <div className={`bg-slate-900 text-white p-6 rounded-2xl shadow-xl transition-all ${result ? "opacity-100 translate-y-0" : "opacity-50 translate-y-4"}`}>
        <div className="flex justify-between items-start mb-6">
          <h3 className="text-slate-400 text-sm font-medium uppercase tracking-wider">Estimation du coût</h3>
          {sampleCount >= 0 && (
            <div className={`flex items-center gap-1.5 text-xs font-medium ${reliabilityColor} bg-white/5 px-2 py-1 rounded`}>
              {reliabilityLevel === "ha" ? <Activity className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
              <span>{reliabilityLabel}</span>
              <InfoTooltip text={reliabilityTooltip} />
            </div>
          )}
        </div>

        {result ? (
          <div className="space-y-6">
            {/* DURATION ROW */}
            <div className="flex items-end justify-between border-b border-slate-700 pb-4">
              <div className="flex items-center gap-3 text-slate-300">
                <Clock className="w-5 h-5" />
                <span>Durée estimée</span>
                <InfoTooltip
                  text={
                    haCalibrated
                      ? `Plage de ±${variancePct} basée sur la courbe de recharge Home Assistant (mesures réelles).`
                      : `Cette plage de ±${variancePct} est calculée selon la fiabilité des données (${sampleCount} sessions analysées).`
                  }
                />
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold">
                  {Math.floor(result.duration_minutes / 60)}h {result.duration_minutes % 60}m
                </div>
                {result.duration_min && result.duration_max && result.duration_min !== result.duration_max && (
                  <div className="text-xs text-slate-500">
                    Entre {Math.floor(result.duration_min / 60)}h{result.duration_min % 60} et {Math.floor(result.duration_max / 60)}h{result.duration_max % 60}
                  </div>
                )}
              </div>
            </div>

            {/* ENERGY ROW */}
            <div className="flex items-end justify-between border-b border-slate-700 pb-4">
              <div className="flex items-center gap-3 text-slate-300">
                <Zap className="w-5 h-5" />
                <span>Énergie Facturée</span>
                <InfoTooltip
                  text={
                    haCalibrated
                      ? `Inclut les pertes. Marge ±${variancePct} calculée depuis la courbe de recharge réelle.`
                      : `Inclut les pertes. La marge d'erreur de ±${variancePct} dépend de la quantité de données historiques disponibles.`
                  }
                />
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold text-blue-400">
                  {result.gross_kwh} <span className="text-sm font-normal text-slate-400">kWh</span>
                </div>
                {result.gross_kwh_min && result.gross_kwh_max && result.gross_kwh_min !== result.gross_kwh_max && (
                  <div className="text-xs text-slate-500">
                    Entre {result.gross_kwh_min} et {result.gross_kwh_max} kWh
                  </div>
                )}
              </div>
            </div>

            {/* COST ROW */}
            <div className="flex items-end justify-between border-b border-slate-700 pb-4">
              <div className="flex flex-col justify-center gap-1">
                <div className="flex items-center gap-3 text-slate-300">
                  <Euro className="w-5 h-5" />
                  <span>Total à payer</span>
                  <InfoTooltip
                    text={
                      haCalibrated
                        ? `Fourchette de ±${variancePct} basée sur la courbe de recharge Home Assistant.`
                        : `Fourchette de ±${variancePct} basée sur la fiabilité actuelle. L'enrichissement de l'historique réduira cette marge.`
                    }
                  />
                </div>
                {result.is_subscription && (
                  <span className="text-[10px] bg-purple-900 text-purple-200 px-1.5 py-0.5 rounded font-bold uppercase tracking-wide border border-purple-700/50 flex items-center gap-1 w-fit ml-8">
                    <BadgeCheck className="w-3 h-3" /> Tarif Abonnement
                  </span>
                )}
              </div>

              <div className="text-right">
                <div className="text-2xl font-bold text-emerald-400">
                  {result.cost_total} <span className="text-sm font-normal text-slate-400">€</span>
                </div>
                {result.cost_min && result.cost_max && result.cost_min !== result.cost_max && (
                  <div className="text-xs text-slate-500">
                    Entre {result.cost_min.toFixed(2)} et {result.cost_max.toFixed(2)} €
                  </div>
                )}
              </div>
            </div>

            {/* FOOTER DETAILS */}
            <div className="pt-2 space-y-3">
              {result.applied_rule_name && (
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[10px] text-slate-400 uppercase font-bold tracking-wider shrink-0">
                    <Info className="w-3 h-3" /> Tarif Appliqué
                  </div>
                  <div className="text-sm font-medium text-indigo-300 truncate text-right ml-4">{result.applied_rule_name}</div>
                </div>
              )}

              <div className="flex justify-between items-center text-xs bg-slate-800/50 p-2 rounded">
                <span className="text-slate-400">Prix unitaire estimé :</span>
                <span className="font-bold text-slate-200">{(result.cost_total / (result.gross_kwh || 1)).toFixed(2)} €/kWh</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="h-48 flex items-center justify-center text-slate-600">En attente des paramètres...</div>
        )}
      </div>

      {result && (
        <button
          onClick={onSave}
          disabled={saving}
          className={`w-full py-4 rounded-xl font-bold transition-colors flex items-center justify-center gap-2 shadow-sm ${
            saving
              ? "bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200"
              : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          {saving ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              Sauvegarde en cours...
            </>
          ) : (
            <>
              <Save className="w-5 h-5" />
              Sauvegarder cette estimation
            </>
          )}
        </button>
      )}
    </div>
  );
};
