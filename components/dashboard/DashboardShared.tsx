import { Lightbulb } from "lucide-react";

interface BarTooltipEntry {
  name?: string;
  value?: unknown;
  fill?: string;
}

// Mini-component for Advice Box
export const AdviceBox = ({ text, color = "amber" }: { text: string; color?: "amber" | "blue" | "emerald" }) => {
  const colors = {
    amber: "bg-amber-50 text-amber-800 border-amber-100",
    blue: "bg-blue-50 text-blue-800 border-blue-100",
    emerald: "bg-emerald-50 text-emerald-800 border-emerald-100",
  };
  return (
    <div className={`mt-4 p-3 rounded-xl border flex gap-3 items-start text-xs leading-relaxed ${colors[color]}`}>
      <Lightbulb className="w-4 h-4 shrink-0 mt-0.5" />
      <span>{text}</span>
    </div>
  );
};

// Custom Tooltip for Bar Chart
export const CustomBarTooltip = ({ active, payload, label }: { active?: boolean; payload?: BarTooltipEntry[]; label?: string }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white p-3 border border-slate-200 shadow-xl rounded-xl text-xs z-50">
        <p className="font-bold text-slate-800 mb-2 border-b border-slate-100 pb-1">{label}</p>
        {payload.map((entry, index: number) => (
          <div key={index} className="flex items-center justify-between gap-4 mb-1">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.fill }}></div>
              <span className="text-slate-500">{entry.name}</span>
            </div>
            <span className="font-bold" style={{ color: entry.fill }}>
              {Number(entry.value).toFixed(2)} €
            </span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};
