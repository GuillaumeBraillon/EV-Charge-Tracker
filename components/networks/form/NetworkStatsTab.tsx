import React from "react";
import { ChargingNetwork, ComputedSessionStats } from "../../../types";
import { Activity, Banknote, BarChart3, ExternalLink, Calendar, MapPin, Trash2 } from "lucide-react";
import { NetworkChargingProfileChart } from "../NetworkChargingProfileChart";
import { analyzeChargingProfile } from "../../../services/networkProfileAnalysis";

interface NetworkStatsTabProps {
  networkForm: Partial<ChargingNetwork>;
  linkedSessions: ComputedSessionStats[];
  onGoToHistory: () => void;
  onClearProfile?: () => void;
}

export const NetworkStatsTab: React.FC<NetworkStatsTabProps> = ({ networkForm, linkedSessions, onGoToHistory, onClearProfile }) => {
  const hasProfile = networkForm.ha_calibrated === true || (networkForm.charging_profile && networkForm.charging_profile.length > 0);
  const profileAnalysis = networkForm.charging_profile?.length ? analyzeChargingProfile(networkForm.charging_profile) : null;
  const slowdownStartPct = profileAnalysis?.slowdownStartPct ?? null;
  const durableRampThresholdPct = profileAnalysis?.rampDownThresholdPct ?? networkForm.ramp_down_threshold_pct;

  return (
    <div className="space-y-4 animate-in slide-in-from-left-4 duration-300">
      <div className="flex items-center gap-2 mb-2 p-3 bg-indigo-50 text-indigo-800 rounded-lg text-xs border border-indigo-100">
        <Activity className="w-4 h-4 shrink-0" />
        <p>Ces données sont calculées automatiquement par l'analyseur de sessions. Elles servent à affiner les estimations.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-1">
            <Banknote className="w-3 h-3" /> Coûts Historique
          </h4>
          <div className="flex justify-between items-center">
            <div>
              <div className="text-2xl font-bold text-slate-800">
                {networkForm.average_cost_per_kwh ? `${networkForm.average_cost_per_kwh.toFixed(2)} €` : "-"}
              </div>
              <div className="text-[10px] text-slate-500">Moyenne Réelle / kWh</div>
            </div>
            <div className="text-right">
              <div className="text-sm font-semibold text-slate-600">{networkForm.sample_count} sessions</div>
              <div className="text-[10px] text-slate-400">Analysées</div>
            </div>
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1">
            <BarChart3 className="w-3 h-3" /> Efficacité de charge
          </h4>
          <div className="flex gap-6 mt-2">
            <div>
              <span className="text-xl font-bold text-slate-800">{((networkForm.efficiency_pre_ramp || 0.9) * 100).toFixed(0)}%</span>
              <span className="block text-[10px] text-slate-400">Pic (Pre-ramp)</span>
            </div>
            <div>
              <span className="text-xl font-bold text-slate-800">{((networkForm.efficiency_post_ramp || 0.4) * 100).toFixed(0)}%</span>
              <span className="block text-[10px] text-slate-400">Fin (Post-ramp)</span>
            </div>
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm md:col-span-2">
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              Paramètres Physiques (Calibration)
              {hasProfile && <span className="ml-1 text-[9px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full font-bold">HA calibré</span>}
            </h4>
            {hasProfile && onClearProfile && (
              <button
                type="button"
                onClick={onClearProfile}
                className="flex items-center gap-1 text-[10px] text-red-500 hover:text-red-700 bg-red-50 hover:bg-red-100 px-2 py-1 rounded-lg border border-red-100 transition-colors font-medium"
                title="Supprimer la courbe HA et réinitialiser la calibration"
              >
                <Trash2 className="w-3 h-3" />
                Supprimer la courbe
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
            <div>
              <span className="text-slate-500 block">Pertes (Loss Factor)</span>
              <span className="font-semibold text-slate-700">{networkForm.loss_factor}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Début ralentissement</span>
              <span className="font-semibold text-slate-700">{slowdownStartPct !== null ? `${slowdownStartPct}%` : "-"}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Seuil durable (75% pic)</span>
              <span className="font-semibold text-slate-700">
                {durableRampThresholdPct !== null && durableRampThresholdPct !== undefined ? `${durableRampThresholdPct}%` : "-"}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Temps Mort (Overhead)</span>
              <span className="font-semibold text-slate-700">{networkForm.fixed_overhead_min} min</span>
            </div>
          </div>
        </div>

        {/* COURBE SOC → PUISSANCE */}
        {networkForm.charging_profile && networkForm.charging_profile.length > 0 && (
          <div className="md:col-span-2">
            <NetworkChargingProfileChart
              profile={networkForm.charging_profile}
              slowdownStartPct={slowdownStartPct}
              rampDownThresholdPct={durableRampThresholdPct}
            />
          </div>
        )}

        {/* LISTE DES SESSIONS LIEES */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm md:col-span-2">
          <div className="flex justify-between items-end mb-3">
            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">Sessions liées ({linkedSessions.length})</h4>
            {linkedSessions.length > 0 && (
              <button
                onClick={onGoToHistory}
                type="button"
                className="flex items-center gap-1.5 text-xs text-blue-600 font-medium hover:text-blue-800 transition-colors bg-blue-50 px-2 py-1 rounded-lg border border-blue-100"
              >
                <ExternalLink className="w-3 h-3" />
                Voir dans l'historique
              </button>
            )}
          </div>
          <div className="max-h-60 overflow-y-auto pr-1 custom-scrollbar">
            {linkedSessions.length === 0 ? (
              <div className="text-xs text-slate-400 text-center py-4 italic">
                Aucune session trouvée avec ces critères exacts ({networkForm.name}, {networkForm.charger_type}, {networkForm.power_kw}kW).
              </div>
            ) : (
              <table className="w-full text-xs text-left border-collapse">
                <thead className="text-slate-500 bg-slate-50 sticky top-0">
                  <tr>
                    <th className="p-2 font-medium">Date</th>
                    <th className="p-2 font-medium">Lieu</th>
                    <th className="p-2 font-medium">Énergie</th>
                    <th className="p-2 font-medium">Prix/kWh</th>
                    <th className="p-2 font-medium text-right">Coût Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {linkedSessions.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50 transition-colors">
                      <td className="p-2 text-slate-500 flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-300" />
                        {new Date(s.startTime).toLocaleDateString()}
                      </td>
                      <td className="p-2 text-slate-700 font-medium">
                        <div className="flex items-center gap-1 max-w-[150px] truncate" title={s.location}>
                          <MapPin className="w-3 h-3 text-slate-300" />
                          {s.location}
                        </div>
                      </td>
                      <td className="p-2 text-slate-600">{s.kwhRecharged} kWh</td>
                      <td className="p-2 text-slate-600 font-medium">{s.costPerKwh > 0 ? `${s.costPerKwh.toFixed(2)} €` : "-"}</td>
                      <td className="p-2 text-right font-bold text-slate-800">{s.sessionCostEur.toFixed(2)} €</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
