import { Lightbulb } from "lucide-react";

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
