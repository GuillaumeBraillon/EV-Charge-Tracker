import React from "react";
import { Activity, ArrowRight, BatteryCharging, Clock, Gauge } from "lucide-react";
import { ComputedSessionStats } from "../../../types";
import { InfoTooltip } from "../../InfoTooltip";

interface SessionOverviewProps {
  session: ComputedSessionStats;
}

/** Durée, kilométrage, consommation, puis cycle de batterie et performance de la recharge. */
export const SessionOverview: React.FC<SessionOverviewProps> = ({ session }) => {
  const startDate = new Date(session.startTime);
  const endDate = new Date(startDate.getTime() + session.sessionDurationMin * 60000);

  return (
    <>
      {/* Top Stats Grid (3 Cards: Durée, Km, Conso) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-xs font-bold text-slate-500 mb-1 flex items-center">
            <Clock className="w-3 h-3 mr-1" /> Durée
            <InfoTooltip text="Temps de branchement total." />
          </div>
          <div className="text-xl font-bold text-slate-800">
            {Math.floor(session.sessionDurationMin / 60) > 0 && `${Math.floor(session.sessionDurationMin / 60)}h `}
            {session.sessionDurationMin % 60} <span className="text-sm font-normal text-slate-500">min</span>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>{startDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
            <ArrowRight className="w-3 h-3 text-slate-300" />
            <span>{endDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-xs font-bold text-slate-500 mb-1 flex items-center">
            <Gauge className="w-3 h-3 mr-1" /> Kilométrage
          </div>
          <div className="text-xl font-bold text-slate-800">
            {session.vehicleTotalKm.toLocaleString()} <span className="text-sm font-normal text-slate-500">km</span>
          </div>

          {/* ADDED: Distance since last session */}
          {session.distanceSinceLast > 0 && (
            <div className="mt-2 pt-2 border-t border-slate-100 flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <span className="bg-blue-50 text-blue-700 border border-blue-100 px-1.5 py-0.5 rounded font-bold">
                +{session.distanceSinceLast.toLocaleString()} km
              </span>
              <span className="opacity-80">parcourus</span>
            </div>
          )}
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-xs font-bold text-slate-500 mb-1 flex items-center">
            <Activity className="w-3 h-3 mr-1" /> Conso.
            <InfoTooltip
              text="Énergie consommée en roulant (delta SOC × capacité batterie) divisée par la distance depuis la session précédente."
              align="right"
            />
          </div>
          <div className="text-xl font-bold text-blue-600">
            {session.consumptionKwh100km != null ? session.consumptionKwh100km : "-"} <span className="text-sm font-normal text-slate-500">kWh/100</span>
          </div>
        </div>
      </div>

      {/* Combined Battery & Technical Card */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-sm font-bold text-slate-700 flex items-center">
            <BatteryCharging className="w-4 h-4 text-emerald-500 mr-2" /> Cycle & performance
          </h3>
          <span className="text-sm font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100">
            +{session.batteryPercentAdded}% gagnés
          </span>
        </div>

        {/* Visual Bar */}
        <div className="relative h-8 bg-slate-100 rounded-lg overflow-hidden border border-slate-200">
          <div className="absolute top-0 bottom-0 left-0 bg-slate-300 border-r border-white/50" style={{ width: `${session.startBatteryPercent}%` }}></div>
          <div
            className="absolute top-0 bottom-0 bg-gradient-to-r from-emerald-400 to-emerald-500 flex items-center justify-center text-[10px] font-bold text-white shadow-inner"
            style={{ left: `${session.startBatteryPercent}%`, width: `${session.batteryPercentAdded}%` }}
          ></div>
        </div>

        {/* Text Labels */}
        <div className="flex justify-between mt-2 mb-6 text-sm font-medium text-slate-600">
          <span>
            {session.startBatteryPercent}% <span className="text-xs text-slate-400">Départ</span>
          </span>
          <span className="text-slate-400 text-xs">Capacité rechargée</span>
          <span>
            {session.endBatteryPercent}% <span className="text-xs text-slate-400">Fin</span>
          </span>
        </div>

        {/* Technical Details Grid */}
        <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-100">
          <div className="text-center md:text-left">
            <div className="text-[10px] font-bold text-slate-400 mb-1 flex items-center justify-center md:justify-start">
              Énergie
              <InfoTooltip text="Électricité totale délivrée et stockée." />
            </div>
            <div className="text-lg font-bold text-slate-800">
              {session.kwhRecharged} <span className="text-xs font-medium text-slate-500">kWh</span>
            </div>
          </div>

          <div className="text-center md:text-right border-l border-slate-100 pl-4">
            <div className="text-[10px] font-bold text-slate-400 mb-1 flex items-center justify-center md:justify-end">
              Puissance moy.
              <InfoTooltip text="Puissance moyenne (Énergie / Temps)." align="right" />
            </div>
            <div className="text-lg font-bold text-slate-800">
              {(session.kwhRecharged / (session.sessionDurationMin / 60 || 1)).toFixed(1)} <span className="text-xs font-medium text-slate-500">kW</span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
