
import React from 'react';
import { Estimation } from '../../types';
import { History, Loader2, RotateCcw, Trash2, Clock, Sun, Moon, CreditCard, Battery } from 'lucide-react';

interface EstimationHistoryProps {
    estimations: Estimation[];
    loading: boolean;
    onLoad: (est: Estimation) => void;
    onDelete: (id: string) => void;
    deleteConfirmId: string | null;
}

export const EstimationHistory: React.FC<EstimationHistoryProps> = ({ estimations, loading, onLoad, onDelete, deleteConfirmId }) => {
    return (
        <div className="mt-8 border-t border-slate-200 pt-8 animate-in slide-in-from-bottom-4">
            <h3 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-2">
                <History className="w-6 h-6 text-slate-500" /> Historique des estimations
            </h3>
            
            {loading && estimations.length === 0 ? (
                <div className="text-center py-12 text-slate-400 flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" /> Chargement de l'historique...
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
                        <th className="px-6 py-4">Durée</th>
                        <th className="px-6 py-4">Coût Total</th>
                        <th className="px-6 py-4 text-right">Actions</th>
                    </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                    {estimations.map((est) => (
                        <tr key={est.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-6 py-4 text-slate-500">
                            {est.created_at ? new Date(est.created_at).toLocaleDateString() : '-'}
                            <span className="text-xs ml-2 text-slate-400">
                            {est.created_at ? new Date(est.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : ''}
                            </span>
                        </td>
                        <td className="px-6 py-4">
                            <div className="font-bold text-slate-800">{est.network_name_snapshot}</div>
                            <div className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                            {est.start_time_snapshot ? (
                                <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {est.start_time_snapshot}</span>
                            ) : (
                                <>
                                {est.period === 'DAY' ? <Sun className="w-3 h-3 text-amber-500" /> : <Moon className="w-3 h-3 text-indigo-500" />}
                                {est.period === 'DAY' ? 'Jour' : 'Nuit'}
                                </>
                            )}
                            {est.payment_card && (
                                <span className="flex items-center gap-1 ml-2 pl-2 border-l border-slate-200">
                                    <CreditCard className="w-3 h-3" /> {est.payment_card}
                                </span>
                            )}
                            </div>
                        </td>
                        <td className="px-6 py-4">
                            <div className="font-medium text-slate-700">{est.kwh_requested} kWh</div>
                            {est.start_percent !== undefined && est.end_percent !== undefined ? (
                            <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                                <Battery className="w-3 h-3 text-slate-400" />
                                {est.start_percent}% <span className="text-slate-300">→</span> {est.end_percent}%
                            </div>
                            ) : (
                                <div className="text-xs text-slate-400 mt-0.5">{est.cost_kwh} €/kWh</div>
                            )}
                        </td>
                        <td className="px-6 py-4 text-slate-600">
                            {Math.floor(est.duration_minutes / 60)}h {est.duration_minutes % 60}m
                        </td>
                        <td className="px-6 py-4">
                            <span className="font-bold text-slate-900 bg-slate-100 px-2 py-1 rounded">
                            {est.cost_total} €
                            </span>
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
                                    deleteConfirmId === est.id 
                                    ? 'bg-red-500 text-white shadow-md scale-110' 
                                    : 'text-slate-400 hover:text-red-600 hover:bg-red-50'
                                }`}
                                title={deleteConfirmId === est.id ? "Cliquez pour confirmer" : "Supprimer"}
                                >
                                <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        </td>
                        </tr>
                    ))}
                    </tbody>
                </table>
                </div>
            </div>
            )}
        </div>
    );
};
