import React from "react";
import { AlertTriangle, Clock, Zap, Euro, BadgeCheck, Info, Loader2, Save, Activity, AlarmClock } from "lucide-react";
import { InfoTooltip } from "../InfoTooltip";

interface EstimationResultProps {
  result: {
    durationMinutes: number;
    duration_min?: number;
    duration_max?: number;
    costTotal: number;
    cost_min?: number;
    cost_max?: number;
    costKwh: number;
    grossKwh: number;
    grossKwh_min?: number;
    grossKwh_max?: number;
    applied_rule_name?: string;
    isSubscription?: boolean;
    calibrated_from_ha?: boolean;
    ha_full_coverage?: boolean;
    ha_partial_coverage?: boolean;
    ha_coverage_pct?: number | null;
    ha_profile_start_soc?: number | null;
    ha_profile_end_soc?: number | null;
    used_global_curve?: boolean;
    global_curve_full_coverage?: boolean;
    global_curve_partial_coverage?: boolean;
    global_curve_coverage_pct?: number | null;
    global_curve_start_soc?: number | null;
    global_curve_end_soc?: number | null;
  } | null;
  sampleCount: number;
  startTime: string;
  onSave: () => void;
  saving: boolean;
}

export const EstimationResult: React.FC<EstimationResultProps> = ({ result, sampleCount, startTime, onSave, saving }) => {
  const [startHour, startMinute] = startTime.split(":").map(Number);
  const estimatedStart = new Date();
  if (Number.isInteger(startHour) && Number.isInteger(startMinute)) {
    estimatedStart.setHours(startHour, startMinute, 0, 0);
  }
  const estimatedEnd = result ? new Date(estimatedStart.getTime() + result.durationMinutes * 60000) : null;
  const haCalibrated = result?.calibrated_from_ha === true;
  const haFullCoverage = result?.ha_full_coverage === true;
  const haPartialCoverage = result?.ha_partial_coverage === true;
  const haCoveragePct = result?.ha_coverage_pct ?? null;
  const haProfileStartSoc = result?.ha_profile_start_soc ?? null;
  const haProfileEndSoc = result?.ha_profile_end_soc ?? null;
  const usedGlobalCurve = result?.used_global_curve === true;
  const globalCurveFullCoverage = result?.global_curve_full_coverage === true;
  const globalCurvePartialCoverage = result?.global_curve_partial_coverage === true;
  const globalCurveCoveragePct = result?.global_curve_coverage_pct ?? null;
  const globalCurveStartSoc = result?.global_curve_start_soc ?? null;
  const globalCurveEndSoc = result?.global_curve_end_soc ?? null;

  // Variance Display Logic
  let variancePct = "10%";
  if (haFullCoverage) variancePct = "3%";
  else if (haPartialCoverage) variancePct = "6%";
  else if (globalCurveFullCoverage) variancePct = "5%";
  else if (globalCurvePartialCoverage || usedGlobalCurve) variancePct = "8%";
  else if (haCalibrated) variancePct = "7%";
  else if (sampleCount > 5) variancePct = "4%";
  else if (sampleCount > 2) variancePct = "7%";

  // Reliability badge
  type ReliabilityLevel = "ha_full" | "ha_partial" | "global_full" | "global_partial" | "high" | "medium" | "low";
  const reliabilityLevel: ReliabilityLevel = haFullCoverage
    ? "ha_full"
    : haPartialCoverage
      ? "ha_partial"
      : globalCurveFullCoverage
        ? "global_full"
        : globalCurvePartialCoverage || usedGlobalCurve
          ? "global_partial"
          : sampleCount > 5
            ? "high"
            : sampleCount > 0
              ? "medium"
              : "low";

  const reliabilityConfig: Record<ReliabilityLevel, { label: string; color: string; tooltip: string }> = {
    ha_full: {
      label: "Courbe HA · Très élevée",
      color: "text-sky-400",
      tooltip: "Paramètres physiques calibrés depuis une courbe de recharge Home Assistant réelle. Variance ±3%.",
    },
    ha_partial: {
      label: "Courbe HA · Partielle",
      color: "text-cyan-300",
      tooltip:
        haProfileStartSoc != null && haProfileEndSoc != null && haCoveragePct != null
          ? `La courbe HA couvre ${haProfileStartSoc}%–${haProfileEndSoc}% et recouvre ${haCoveragePct}% de cette simulation. La partie hors couverture est extrapolée. Variance ±6%.`
          : "La courbe HA ne couvre qu'une partie de la plage simulée. La partie hors couverture est extrapolée. Variance ±6%.",
    },
    global_full: {
      label: "Courbe globale · Élevée",
      color: "text-blue-300",
      tooltip:
        globalCurveStartSoc != null && globalCurveEndSoc != null
          ? `Estimation basée sur la courbe globale véhicule ${globalCurveStartSoc}%–${globalCurveEndSoc}%, plafonnée par la puissance de la borne. Variance ±5%.`
          : "Estimation basée sur la courbe globale véhicule, plafonnée par la puissance de la borne. Variance ±5%.",
    },
    global_partial: {
      label: "Courbe globale · Partielle",
      color: "text-blue-200",
      tooltip:
        globalCurveStartSoc != null && globalCurveEndSoc != null && globalCurveCoveragePct != null
          ? `La courbe globale véhicule couvre ${globalCurveStartSoc}%–${globalCurveEndSoc}% et recouvre ${globalCurveCoveragePct}% de cette simulation. Le reste utilise le modèle physique. Variance ±8%.`
          : "La courbe globale véhicule ne couvre qu'une partie de la simulation. Le reste utilise le modèle physique. Variance ±8%.",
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
              {reliabilityLevel === "ha_full" || reliabilityLevel === "ha_partial" ? <Activity className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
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
                    haFullCoverage
                      ? `Plage de ±${variancePct} basée sur la courbe de recharge Home Assistant sur toute la plage simulée.`
                      : haPartialCoverage
                        ? usedGlobalCurve
                          ? `Plage de ±${variancePct} : la courbe réseau est utilisée en priorité, puis la courbe globale véhicule prend le relais sur la partie non couverte.`
                          : `Plage de ±${variancePct} : une partie de la simulation sort de la plage mesurée par la courbe Home Assistant, donc cette zone est extrapolée.`
                        : globalCurveFullCoverage
                          ? `Plage de ±${variancePct} basée sur la courbe globale véhicule, plafonnée par la puissance de la borne.`
                          : globalCurvePartialCoverage || usedGlobalCurve
                            ? `Plage de ±${variancePct} : la courbe globale véhicule couvre une partie de la simulation, puis le modèle physique prend le relais.`
                            : haCalibrated
                              ? `Plage de ±${variancePct} basée sur une calibration Home Assistant, mais sans couverture SOC exploitable pour cette simulation.`
                              : `Cette plage de ±${variancePct} est calculée selon la fiabilité des données (${sampleCount} sessions analysées).`
                  }
                />
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold">
                  {Math.floor(result.durationMinutes / 60)}h {result.durationMinutes % 60}m
                </div>
                {result.duration_min && result.duration_max && result.duration_min !== result.duration_max && (
                  <div className="text-xs text-slate-500">
                    Entre {Math.floor(result.duration_min / 60)}h{result.duration_min % 60} et {Math.floor(result.duration_max / 60)}h{result.duration_max % 60}
                  </div>
                )}
              </div>
            </div>

            {/* FIN ESTIMEE ROW */}
            <div className="flex items-end justify-between border-b border-slate-700 pb-4">
              <div className="flex items-center gap-3 text-slate-300">
                <AlarmClock className="w-5 h-5" />
                <span>Fin estimée</span>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold">
                  {estimatedEnd?.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                </div>
              </div>
            </div>

            {/* ENERGY ROW */}
            <div className="flex items-end justify-between border-b border-slate-700 pb-4">
              <div className="flex items-center gap-3 text-slate-300">
                <Zap className="w-5 h-5" />
                <span>Énergie Facturée</span>
                <InfoTooltip
                  text={
                    haFullCoverage
                      ? `Inclut les pertes. Marge ±${variancePct} calculée depuis la courbe de recharge réelle sur toute la plage simulée.`
                      : haPartialCoverage
                        ? usedGlobalCurve
                          ? `Inclut les pertes. La courbe réseau est complétée par la courbe globale véhicule sur les SoC non couverts.`
                          : `Inclut les pertes. Marge ±${variancePct} avec extrapolation hors de la plage couverte par la courbe HA.`
                        : globalCurveFullCoverage
                          ? `Inclut les pertes. Marge ±${variancePct} calculée depuis la courbe globale véhicule plafonnée par la borne.`
                          : globalCurvePartialCoverage || usedGlobalCurve
                            ? `Inclut les pertes. La courbe globale véhicule couvre une partie de la plage, puis le modèle physique complète le reste.`
                            : haCalibrated
                              ? `Inclut les pertes. Marge ±${variancePct} basée sur une calibration HA non complètement applicable à cette plage SOC.`
                              : `Inclut les pertes. La marge d'erreur de ±${variancePct} dépend de la quantité de données historiques disponibles.`
                  }
                />
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold text-blue-400">
                  {result.grossKwh} <span className="text-sm font-normal text-slate-400">kWh</span>
                </div>
                {result.grossKwh_min && result.grossKwh_max && result.grossKwh_min !== result.grossKwh_max && (
                  <div className="text-xs text-slate-500">
                    Entre {result.grossKwh_min} et {result.grossKwh_max} kWh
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
                      haFullCoverage
                        ? `Fourchette de ±${variancePct} basée sur la courbe de recharge Home Assistant sur toute la plage simulée.`
                        : haPartialCoverage
                          ? usedGlobalCurve
                            ? `Fourchette de ±${variancePct} : courbe réseau utilisée en priorité, complétée par la courbe globale véhicule.`
                            : `Fourchette de ±${variancePct} avec extrapolation sur la portion non couverte par la courbe Home Assistant.`
                          : globalCurveFullCoverage
                            ? `Fourchette de ±${variancePct} basée sur la courbe globale véhicule, plafonnée par la borne.`
                            : globalCurvePartialCoverage || usedGlobalCurve
                              ? `Fourchette de ±${variancePct} : la courbe globale véhicule ne couvre qu'une partie de la simulation.`
                              : haCalibrated
                                ? `Fourchette de ±${variancePct} basée sur une calibration Home Assistant partiellement applicable.`
                                : `Fourchette de ±${variancePct} basée sur la fiabilité actuelle. L'enrichissement de l'historique réduira cette marge.`
                    }
                  />
                </div>
                {result.isSubscription && (
                  <span className="text-[10px] bg-purple-900 text-purple-200 px-1.5 py-0.5 rounded font-bold uppercase tracking-wide border border-purple-700/50 flex items-center gap-1 w-fit ml-8">
                    <BadgeCheck className="w-3 h-3" /> Tarif Abonnement
                  </span>
                )}
              </div>

              <div className="text-right">
                <div className="text-2xl font-bold text-emerald-400">
                  {result.costTotal} <span className="text-sm font-normal text-slate-400">€</span>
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
                <span className="font-bold text-slate-200">{(result.costTotal / (result.grossKwh || 1)).toFixed(2)} €/kWh</span>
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
