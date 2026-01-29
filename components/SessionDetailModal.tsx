
import React from 'react';
import { ComputedSessionStats } from '../types';
import { X, MapPin, Calendar, Clock, Zap, Battery, BatteryCharging, Euro, TrendingUp, Gauge, Car, Plug, Edit2 } from 'lucide-react';

interface SessionDetailModalProps {
  session: ComputedSessionStats | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit: (session: ComputedSessionStats) => void;
}

export const SessionDetailModal: React.FC<SessionDetailModalProps> = ({ session, isOpen, onClose, onEdit }) => {
  if (!isOpen || !session) return null;

  const isDC = session.charger_type === 'DC';
  const typeColor = isDC ? 'text-amber-600 bg-amber-50 border-amber-100' : 'text-blue-600 bg-blue-50 border-blue-100';
  const iconColor = isDC ? 'text-amber-500' : 'text-blue-500';

  const startDate = new Date(session.start_time);
  const endDate = new Date(startDate.getTime() + session.duration_minutes * 60000);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200" onClick={onClose}>
      <div 
        className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Header */}
        <div className="relative h-32 bg-slate-100 flex items-end p-6 border-b border-slate-200">
             <div className="absolute top-0 left-0 right-0 h-full overflow-hidden opacity-10">
                 {/* Abstract Pattern */}
                 <div className={`absolute -right-10 -top-10 w-64 h-64 rounded-full ${isDC ? 'bg-amber-400' : 'bg-blue-400'} blur-3xl`}></div>
                 <div className={`absolute left-10 bottom-10 w-32 h-32 rounded-full ${isDC ? 'bg-amber-300' : 'bg-blue-300'} blur-2xl`}></div>
             </div>

             <div className="relative z-10 w-full flex justify-between items-end">
                <div>
                    <div className="flex items-center gap-2 mb-2 text-slate-500 text-sm font-medium">
                        <Calendar className="w-4 h-4" />
                        {startDate.toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                    </div>
                    <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
                        <MapPin className="w-6 h-6 text-slate-400" />
                        {session.location}
                    </h2>
                </div>
                
                <div className={`px-3 py-1.5 rounded-xl border font-bold text-sm flex items-center gap-2 ${typeColor}`}>
                    <Plug className="w-4 h-4" />
                    {session.charger_type} - {session.power_kw} kW
                </div>
             </div>

             <button 
                onClick={onClose}
                className="absolute top-4 right-4 z-50 p-2 bg-white/50 hover:bg-white rounded-full transition-colors text-slate-500 hover:text-slate-800 shadow-sm"
             >
                 <X className="w-5 h-5" />
             </button>
        </div>

        {/* Content Scrollable */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50/30">
            
            {/* Primary Stats Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                    <div className="text-xs font-bold text-slate-400 uppercase mb-1 flex items-center gap-1"><Zap className="w-3 h-3" /> Énergie</div>
                    <div className="text-xl font-bold text-slate-800">{session.kwh_recharged} <span className="text-sm font-normal text-slate-500">kWh</span></div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                    <div className="text-xs font-bold text-slate-400 uppercase mb-1 flex items-center gap-1"><Euro className="w-3 h-3" /> Coût Total</div>
                    <div className="text-xl font-bold text-slate-800">{session.cost_euro.toFixed(2)} <span className="text-sm font-normal text-slate-500">€</span></div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                    <div className="text-xs font-bold text-slate-400 uppercase mb-1 flex items-center gap-1"><Clock className="w-3 h-3" /> Durée</div>
                    <div className="text-xl font-bold text-slate-800">
                        {Math.floor(session.duration_minutes / 60) > 0 && `${Math.floor(session.duration_minutes / 60)}h `}
                        {session.duration_minutes % 60} <span className="text-sm font-normal text-slate-500">min</span>
                    </div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                    <div className="text-xs font-bold text-slate-400 uppercase mb-1 flex items-center gap-1"><Zap className="w-3 h-3" /> P. Moyenne</div>
                    <div className="text-xl font-bold text-slate-800">
                        {(session.kwh_recharged / (session.duration_minutes / 60)).toFixed(1)} <span className="text-sm font-normal text-slate-500">kW</span>
                    </div>
                </div>
            </div>

            {/* Battery Visual */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="text-sm font-bold text-slate-700 uppercase tracking-wide flex items-center gap-2">
                        <BatteryCharging className="w-4 h-4 text-emerald-500" /> Cycle de charge
                    </h3>
                    <span className="text-sm font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100">
                        +{session.percent_diff}% gagnés
                    </span>
                </div>
                
                <div className="relative h-8 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                    {/* Base */}
                    <div className="absolute top-0 bottom-0 left-0 bg-slate-300 border-r border-white/50" style={{ width: `${session.percent_start}%` }}></div>
                    {/* Charged */}
                    <div 
                        className="absolute top-0 bottom-0 bg-gradient-to-r from-emerald-400 to-emerald-500 flex items-center justify-center text-[10px] font-bold text-white shadow-inner" 
                        style={{ left: `${session.percent_start}%`, width: `${session.percent_diff}%` }}
                    >
                        <div className="w-full h-full animate-pulse opacity-20 bg-white"></div>
                    </div>
                </div>
                <div className="flex justify-between mt-2 text-sm font-medium text-slate-600">
                    <span>{session.percent_start}% <span className="text-xs text-slate-400">Départ</span></span>
                    <span className="text-slate-400 text-xs">Capacité rechargée</span>
                    <span>{session.percent_end}% <span className="text-xs text-slate-400">Fin</span></span>
                </div>
            </div>

            {/* Advanced Stats */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-3">
                    <h3 className="text-xs font-bold text-slate-400 uppercase">Performance Économique</h3>
                    
                    <div className="flex justify-between items-center">
                        <span className="text-sm text-slate-600">Prix unitaire réel</span>
                        <span className="font-bold text-slate-800">{session.cost_per_kwh.toFixed(2)} €/kWh</span>
                    </div>
                    <div className="flex justify-between items-center pt-2 border-t border-slate-200/50">
                        <span className="text-sm text-slate-600">Économie vs Thermique</span>
                        <span className={`font-bold flex items-center gap-1 ${session.savings_euro >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                            <TrendingUp className="w-3 h-3" />
                            {session.savings_euro > 0 ? '+' : ''}{session.savings_euro.toFixed(2)} €
                        </span>
                    </div>
                </div>

                <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-3">
                    <h3 className="text-xs font-bold text-slate-400 uppercase">Contexte Véhicule</h3>
                    
                    <div className="flex justify-between items-center">
                        <span className="text-sm text-slate-600 flex items-center gap-1.5"><Gauge className="w-3 h-3" /> Kilométrage total</span>
                        <span className="font-bold text-slate-800">{session.mileage_km.toLocaleString()} km</span>
                    </div>
                    <div className="flex justify-between items-center pt-2 border-t border-slate-200/50">
                        <span className="text-sm text-slate-600 flex items-center gap-1.5"><Car className="w-3 h-3" /> Distance parcourue</span>
                        <span className="font-bold text-slate-800">
                            {session.distance_since_last > 0 ? `+${session.distance_since_last} km` : '-'}
                        </span>
                    </div>
                     <div className="flex justify-between items-center pt-2 border-t border-slate-200/50">
                        <span className="text-sm text-slate-600">Conso. estimée</span>
                        <span className="font-bold text-blue-600">
                            {session.consumption_kwh_100km > 0 ? `${session.consumption_kwh_100km} kWh/100` : '-'}
                        </span>
                    </div>
                </div>
            </div>

            {/* Context Info */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-4 md:items-center justify-between">
                <div>
                     <span className="text-xs font-bold text-slate-400 uppercase block mb-1">Réseau & Paiement</span>
                     <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-700">{session.network || 'Inconnu'}</span>
                        <span className="text-slate-300">|</span>
                        <span className="text-sm text-slate-600 bg-slate-100 px-2 py-0.5 rounded">{session.payment_card || 'Non spécifié'}</span>
                     </div>
                </div>
                <div className="text-right">
                    <span className="text-xs font-bold text-slate-400 uppercase block mb-1">Horaires</span>
                    <div className="text-sm text-slate-600">
                        {startDate.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})} 
                        <span className="mx-1">➔</span>
                        {endDate.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                    </div>
                </div>
            </div>

            {session.remarks && (
                <div className="bg-amber-50 p-4 rounded-xl border border-amber-100 text-sm text-amber-800 italic">
                    <span className="font-bold not-italic mr-1">Note:</span> 
                    "{session.remarks}"
                </div>
            )}

        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-white border-t border-slate-100 flex justify-end gap-3">
             <button 
                onClick={() => { onClose(); onEdit(session); }}
                className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold transition-colors"
             >
                <Edit2 className="w-4 h-4" />
                Modifier
             </button>
             <button 
                onClick={onClose}
                className="px-6 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold transition-colors"
             >
                Fermer
             </button>
        </div>
      </div>
    </div>
  );
};
