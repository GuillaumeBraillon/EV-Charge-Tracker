import React from "react";
import { ChargingNetwork, Estimation } from "../../types";
import { History, Loader2, RotateCcw, Trash2, CreditCard, Battery, Zap } from "lucide-react";
import { formatDate, formatDuration, formatTime } from "../../services/format";
import { parseTimeToMinutes } from "../../services/timeUtils";

interface EstimationHistoryProps {
  estimations: Estimation[];
  networks: ChargingNetwork[];
  loading: boolean;
  loadFailed: boolean;
  onRetry: () => void;
  onLoad: (est: Estimation) => void;
  onDelete: (id: string) => void;
  deleteConfirmId: string | null;
}

export const EstimationHistory: React.FC<EstimationHistoryProps> = ({
  estimations,
  networks,
  loading,
  loadFailed,
  onRetry,
  onLoad,
  onDelete,
  deleteConfirmId,
}) => {
  return (
    <div className="mt-8 border-t border-slate-200 pt-8 animate-in slide-in-from-bottom-4">
      <h3 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-2">
        <History className="w-6 h-6 text-slate-500" /> Historique des estimations
      </h3>

      {loading && estimations.length === 0 ? (
        <div className="text-center py-12 text-slate-400 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Chargement de l'historique...
        </div>
      ) : loadFailed && estimations.length === 0 ? (
        <div role="alert" className="text-center py-12 bg-red-50 rounded-2xl border border-red-100 text-red-700 space-y-3">
          <p>Impossible de charger l'historique des estimations.</p>
          <button type="button" onClick={onRetry} className="px-4 py-2 bg-white border border-red-200 rounded-xl font-bold hover:bg-red-100 transition-colors">
            Réessayer
          </button>
        </div>
      ) : estimations.length === 0 ? (
        <div className="text-center py-12 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-slate-400">
          Aucune estimation enregistrée pour le moment.
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-500 font-medium">
                <tr>
                  <th className="px-6 py-4">Date</th>
                  <th className="px-6 py-4">Réseau</th>
                  <th className="px-6 py-4">Énergie</th>
                  <th className="px-6 py-4">Durée / fin estimée</th>
                  <th className="px-6 py-4">Coût Total</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {estimations.map((est) => {
                  const network = networks.find((item) => item.id === est.networkId);
                  const startMinutes = parseTimeToMinutes(est.startTimeSnapshot);
                  const hasStartTime = startMinutes !== null;
                  const estimatedEnd = startMinutes !== null ? new Date(2000, 0, 1, 0, startMinutes + est.durationMinutes) : null;

                  return (
                    <tr key={est.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-6 py-4 text-slate-500">
                        {est.createdAt ? formatDate(est.createdAt) : "-"}
                        <span className="text-xs ml-2 text-slate-400">{est.createdAt ? formatTime(est.createdAt) : ""}</span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-bold text-slate-800">{est.networkNameSnapshot}</div>
                        {network && (
                          <div className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                            <Zap className="w-3 h-3" /> {network.powerKw} kW
                          </div>
                        )}
                        <div className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                          {est.paymentCard && (
                            <span className="flex items-center gap-1">
                              <CreditCard className="w-3 h-3" /> {est.paymentCard}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-medium text-slate-700">{est.kwhRequested} kWh</div>
                        {est.startPercent !== undefined && est.endPercent !== undefined ? (
                          <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                            <Battery className="w-3 h-3 text-slate-400" />
                            {est.startPercent}% <span className="text-slate-300">→</span> {est.endPercent}%
                            <span className="text-slate-400">(+{est.endPercent - est.startPercent}%)</span>
                          </div>
                        ) : null}
                      </td>
                      <td className="px-6 py-4 text-slate-600">
                        {formatDuration(est.durationMinutes)}
                        {hasStartTime && <div className="text-xs text-slate-400 mt-0.5">Début : {est.startTimeSnapshot}</div>}
                        {estimatedEnd && <div className="text-xs text-slate-400 mt-0.5">Fin estimée : {formatTime(estimatedEnd)}</div>}
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-bold text-slate-900 bg-slate-100 px-2 py-1 rounded">{est.costTotal} €</span>
                        <div className="text-xs text-slate-400 mt-1">
                          {est.costKwh.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €/kWh
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => onLoad(est)}
                            className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Charger dans le calculateur"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => onDelete(est.id)}
                            className={`p-2 rounded-lg transition-all duration-200 ${
                              deleteConfirmId === est.id ? "bg-red-500 text-white shadow-md scale-110" : "text-slate-400 hover:text-red-600 hover:bg-red-50"
                            }`}
                            title={deleteConfirmId === est.id ? "Cliquez pour confirmer" : "Supprimer"}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
