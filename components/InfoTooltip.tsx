import React from "react";
import { HelpCircle } from "lucide-react";

interface InfoTooltipProps {
  text: string;
  align?: "center" | "right" | "left";
  className?: string;
}

export const InfoTooltip: React.FC<InfoTooltipProps> = ({ text, align = "center", className = "" }) => (
  <div className={`group relative inline-flex items-center ml-1.5 align-middle z-10 ${className}`}>
    <HelpCircle className="w-3 h-3 text-slate-400 hover:text-blue-500 cursor-help transition-colors" />
    <div
      className={`absolute bottom-full mb-2 w-52 p-2.5 bg-slate-800 text-white text-[11px] font-normal leading-snug rounded-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 shadow-xl text-center pointer-events-none transform translate-y-1 group-hover:translate-y-0 ${align === "right" ? "right-0" : align === "left" ? "left-0" : "left-1/2 -translate-x-1/2"}`}
    >
      {text}
      {/* Flèche CSS */}
      <div
        className={`absolute top-full border-4 border-transparent border-t-slate-800 ${align === "right" ? "right-2" : align === "left" ? "left-2" : "left-1/2 -translate-x-1/2"}`}
      ></div>
    </div>
  </div>
);
