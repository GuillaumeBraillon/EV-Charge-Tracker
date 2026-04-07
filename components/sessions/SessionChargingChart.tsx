import React from "react";
import { ComposedChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { ChargingPoint } from "../../types";

interface SessionChargingChartProps {
  points: ChargingPoint[];
}

/** Formate un timestamp ISO en "HH:MM" pour l'axe X. */
const formatTime = (iso: string): string => {
  try {
    return new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return iso;
  }
};

/** Formateur du tooltip. */
const CustomTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ name: string; value: number | null; color: string }>;
  label?: string;
}> = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-lg p-3 text-xs">
      <p className="font-bold text-slate-600 mb-2">{label ? formatTime(label) : ""}</p>
      {payload.map((entry) =>
        entry.value !== null && entry.value !== undefined ? (
          <div key={entry.name} className="flex items-center gap-2 mb-1">
            <span className="inline-block w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
            <span className="text-slate-600">{entry.name} :</span>
            <span className="font-semibold text-slate-800">{entry.name === "SOC" ? `${entry.value.toFixed(1)} %` : `${entry.value.toFixed(1)} kW`}</span>
          </div>
        ) : null
      )}
    </div>
  );
};

export const SessionChargingChart: React.FC<SessionChargingChartProps> = ({ points }: SessionChargingChartProps) => {
  if (points.length === 0) return null;

  // Sous-échantillonnage : on n'affiche pas plus de 120 points pour la lisibilité
  const MAX_POINTS = 120;
  const displayed = points.length > MAX_POINTS ? points.filter((_: ChargingPoint, i: number) => i % Math.ceil(points.length / MAX_POINTS) === 0) : points;

  const maxPower = Math.max(...points.filter((p: ChargingPoint) => p.powerKw !== null).map((p: ChargingPoint) => p.powerKw as number));
  const powerDomain: [number, number] = [0, Math.ceil(maxPower * 1.1)];

  return (
    <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
      <h3 className="text-sm font-bold text-slate-700 mb-4 flex items-center gap-2">
        <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-500" />
        Courbe de recharge
      </h3>

      <ResponsiveContainer width="100%" height={220}>
        <ComposedChart data={displayed} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
          <XAxis dataKey="time" tickFormatter={formatTime} tick={{ fontSize: 11, fill: "#94a3b8" }} interval="preserveStartEnd" minTickGap={40} />
          {/* Axe gauche : puissance kW */}
          <YAxis
            yAxisId="power"
            orientation="left"
            domain={powerDomain}
            tick={{ fontSize: 11, fill: "#f59e0b" }}
            width={36}
            tickFormatter={(v: number) => `${v}`}
          />
          {/* Axe droit : SOC % */}
          <YAxis
            yAxisId="soc"
            orientation="right"
            domain={[0, 100]}
            tick={{ fontSize: 11, fill: "#10b981" }}
            width={36}
            tickFormatter={(v: number) => `${v}%`}
          />
          <Tooltip content={<CustomTooltip />} />
          <Legend wrapperStyle={{ fontSize: 12 }} formatter={(value: string) => <span className="text-slate-600">{value}</span>} />
          <Line yAxisId="power" type="monotone" dataKey="powerKw" name="Puissance" stroke="#f59e0b" strokeWidth={2} dot={false} connectNulls={false} />
          <Line yAxisId="soc" type="monotone" dataKey="soc" name="SOC" stroke="#10b981" strokeWidth={2} dot={false} connectNulls={false} />
        </ComposedChart>
      </ResponsiveContainer>

      <p className="text-[10px] text-slate-400 mt-2 text-right">{points.length} mesures · arrondi 30 s</p>
    </div>
  );
};
