import React from "react";
import { ComposedChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts";
import { NetworkChargingProfile } from "../../types";

interface NetworkChargingProfileChartProps {
  profile: NetworkChargingProfile[];
  rampDownThresholdPct?: number;
}

const CustomTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ name: string; value: number | null; color: string }>;
  label?: number;
}> = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-lg p-3 text-xs">
      <p className="font-bold text-slate-600 mb-2">SOC : {label} %</p>
      {payload.map((entry) =>
        entry.value !== null && entry.value !== undefined ? (
          <div key={entry.name} className="flex items-center gap-2 mb-1">
            <span className="inline-block w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
            <span className="text-slate-600">{entry.name} :</span>
            <span className="font-semibold text-slate-800">{entry.value.toFixed(1)} kW</span>
          </div>
        ) : null
      )}
    </div>
  );
};

export const NetworkChargingProfileChart: React.FC<NetworkChargingProfileChartProps> = ({ profile, rampDownThresholdPct }) => {
  if (!profile || profile.length === 0) return null;

  const maxPower = Math.max(...profile.map((p) => p.powerKw));
  const powerDomain: [number, number] = [0, Math.ceil(maxPower * 1.15)];
  let totalMeasures = 0;
  for (const point of profile) {
    totalMeasures += point.count;
  }

  return (
    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
      <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
        <span className="inline-block w-2 h-2 rounded-full bg-amber-500" />
        Profil SOC → Puissance ({profile.length} buckets)
      </h4>

      <ResponsiveContainer width="100%" height={200}>
        <ComposedChart data={profile} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
          <XAxis
            dataKey="soc"
            type="number"
            domain={[0, 100]}
            tickFormatter={(v: number) => `${v}%`}
            tick={{ fontSize: 11, fill: "#94a3b8" }}
            interval="preserveStartEnd"
            minTickGap={20}
          />
          <YAxis domain={powerDomain} tick={{ fontSize: 11, fill: "#f59e0b" }} width={36} tickFormatter={(v: number) => `${v}`} />
          <Tooltip content={<CustomTooltip />} />
          {rampDownThresholdPct !== undefined && (
            <ReferenceLine
              x={rampDownThresholdPct}
              stroke="#94a3b8"
              strokeDasharray="4 3"
              label={{ value: `${rampDownThresholdPct}%`, position: "top", fontSize: 10, fill: "#94a3b8" }}
            />
          )}
          <Line type="monotone" dataKey="powerKw" name="Puissance" stroke="#f59e0b" strokeWidth={2} dot={false} connectNulls={false} />
        </ComposedChart>
      </ResponsiveContainer>

      <p className="text-[10px] text-slate-400 mt-2 text-right">Moyenne pondérée par SOC · {totalMeasures} mesures totales</p>
    </div>
  );
};
