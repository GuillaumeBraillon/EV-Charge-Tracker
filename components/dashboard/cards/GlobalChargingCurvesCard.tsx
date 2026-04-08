import React, { useMemo, useState } from "react";
import { ComputedSessionStats, UserSettings, VehicleChargingCurvePoint } from "../../../types";
import { Activity, BatteryCharging } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AdviceBox } from "../DashboardShared";

interface GlobalChargingCurvesCardProps {
  settings: UserSettings;
  recentSessions: ComputedSessionStats[];
}

type ChargingMode = "AC" | "DC";

interface CurveTooltipProps {
  active?: boolean;
  payload?: Array<{
    value?: number;
    payload?: VehicleChargingCurvePoint;
    color?: string;
  }>;
  label?: number;
}

const CurveTooltip = ({ active, payload, label }: CurveTooltipProps) => {
  if (!active || !payload || payload.length === 0) return null;

  const point = payload[0];
  return (
    <div className="bg-white p-3 border border-slate-200 shadow-xl rounded-xl text-xs z-50">
      <p className="font-bold text-slate-800 mb-2 border-b border-slate-100 pb-1">SOC {label}%</p>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-500">Puissance max</span>
        <span className="font-bold" style={{ color: point.color }}>
          {Number(point.value).toFixed(1)} kW
        </span>
      </div>
    </div>
  );
};

export const GlobalChargingCurvesCard: React.FC<GlobalChargingCurvesCardProps> = ({ settings, recentSessions }) => {
  const [mode, setMode] = useState<ChargingMode>("DC");

  const curve = mode === "AC" ? settings.charging_curve_ac : settings.charging_curve_dc;
  const vehicleMaxPower = mode === "AC" ? settings.vehicle_max_ac_power_kw : settings.vehicle_max_dc_power_kw;
  const color = mode === "AC" ? "#2563eb" : "#f59e0b";
  const bgColor = mode === "AC" ? "bg-blue-50 text-blue-700 border-blue-100" : "bg-amber-50 text-amber-700 border-amber-100";

  const curveStats = useMemo(() => {
    if (curve.length === 0) {
      return {
        startSoc: null,
        endSoc: null,
        peakPower: null,
      };
    }

    const sorted = [...curve].sort((left, right) => left.soc - right.soc);
    const peakPower = Math.max(...sorted.map((point) => point.powerKw));

    return {
      startSoc: sorted[0].soc,
      endSoc: sorted[sorted.length - 1].soc,
      peakPower,
    };
  }, [curve]);

  const contributingSessionsCount = useMemo(
    () => recentSessions.filter((session) => session.chargerType === mode && (session.chargingPoints?.length ?? 0) > 0).length,
    [mode, recentSessions]
  );

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col h-full overflow-hidden max-w-full">
      <div className="flex items-start justify-between gap-4 mb-5 flex-wrap">
        <div>
          <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
            <BatteryCharging className="w-5 h-5 text-sky-500" />
            Courbe de charge globale
          </h3>
          <p className="text-sm text-slate-500 mt-1">Puissance maximale observée par SOC, apprise depuis vos imports de courbes.</p>
        </div>

        <div className="flex items-center gap-2 bg-slate-50 p-1 rounded-xl border border-slate-200">
          {(["AC", "DC"] as ChargingMode[]).map((candidate) => {
            const isActive = candidate === mode;
            return (
              <button
                key={candidate}
                type="button"
                onClick={() => setMode(candidate)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  isActive ? (candidate === "AC" ? "bg-blue-600 text-white" : "bg-amber-500 text-white") : "text-slate-600 hover:bg-white"
                }`}
              >
                {candidate}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <div className={`rounded-xl border px-4 py-3 ${bgColor}`}>
          <div className="text-[11px] font-bold uppercase tracking-wide opacity-80">Mode</div>
          <div className="text-lg font-bold mt-1">{mode}</div>
        </div>
        <div className="rounded-xl border border-slate-200 px-4 py-3 bg-slate-50">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Couverture SOC</div>
          <div className="text-lg font-bold mt-1 text-slate-800">
            {curveStats.startSoc != null && curveStats.endSoc != null ? `${curveStats.startSoc}% - ${curveStats.endSoc}%` : "Aucune donnée"}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 px-4 py-3 bg-slate-50">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Pic observé</div>
          <div className="text-lg font-bold mt-1 text-slate-800">{curveStats.peakPower != null ? `${curveStats.peakPower.toFixed(1)} kW` : "-"}</div>
          <div className="text-[10px] text-slate-400 mt-1">Plafond véhicule : {vehicleMaxPower} kW</div>
        </div>
        <div className="rounded-xl border border-slate-200 px-4 py-3 bg-slate-50">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Sessions sources</div>
          <div className="text-lg font-bold mt-1 text-slate-800">{contributingSessionsCount}</div>
          <div className="text-[10px] text-slate-400 mt-1">Sessions {mode} avec une courbe importée</div>
        </div>
      </div>

      {curve.length > 0 ? (
        <div className="w-full h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={curve} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="soc" type="number" domain={[0, 100]} tickCount={6} axisLine={false} tickLine={false} tick={{ fill: "#94a3b8", fontSize: 12 }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: "#94a3b8", fontSize: 12 }} width={42} />
              <Tooltip cursor={{ stroke: color, strokeDasharray: "4 4" }} content={<CurveTooltip />} />
              <Line type="monotone" dataKey="powerKw" stroke={color} strokeWidth={3} dot={false} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="flex-1 min-h-72 rounded-2xl border border-dashed border-slate-200 bg-slate-50 flex items-center justify-center text-center px-6">
          <div className="max-w-sm">
            <Activity className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-600">Aucune courbe {mode} disponible</p>
            <p className="text-xs text-slate-400 mt-2">
              Importez des courbes de recharge sur des sessions {mode} ou utilisez le bouton de recalcul global dans Véhicule & Calibration.
            </p>
          </div>
        </div>
      )}

      <AdviceBox
        text="Cette courbe conserve la puissance maximale observée à chaque SOC et sert de fallback quand un réseau ne dispose pas d'une courbe complète."
        color="blue"
      />
    </div>
  );
};
