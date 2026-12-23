import React from "react";
import { Calendar, MapPin, Plug, X } from "lucide-react";
import { ComputedSessionStats } from "../../../types";

interface SessionDetailHeaderProps {
  session: ComputedSessionStats;
  sessionNetworkName: string;
  onClose: () => void;
}

export const SessionDetailHeader: React.FC<SessionDetailHeaderProps> = ({ session, sessionNetworkName, onClose }) => {
  const isDC = session.chargerType === "DC";
  const typeColor = isDC ? "text-amber-600 bg-amber-50 border-amber-100" : "text-blue-600 bg-blue-50 border-blue-100";
  const startDate = new Date(session.startTime);

  return (
    <div className="relative h-auto min-h-[140px] bg-slate-100 flex items-end p-6 border-b border-slate-200">
      <div className="absolute top-0 left-0 right-0 h-full overflow-hidden opacity-10">
        <div className={`absolute -right-10 -top-10 w-64 h-64 rounded-full ${isDC ? "bg-amber-400" : "bg-blue-400"} blur-3xl`}></div>
        <div className={`absolute left-10 bottom-10 w-32 h-32 rounded-full ${isDC ? "bg-amber-300" : "bg-blue-300"} blur-2xl`}></div>
      </div>

      <div className="relative z-10 w-full flex flex-col items-start gap-3 pt-6">
        <div className="flex items-center gap-2 text-slate-500 text-sm font-medium">
          <Calendar className="w-4 h-4" />
          {startDate.toLocaleDateString("fr-FR", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
        </div>

        <h2 className="text-2xl font-bold text-slate-800 flex items-start gap-2 leading-tight">
          <MapPin className="w-6 h-6 text-slate-400 shrink-0 mt-1" />
          <span className="break-words">{session.location}</span>
        </h2>

        {/* Network & Characteristics (Stacked Below Title) */}
        <div className="flex flex-wrap items-center gap-2 mt-1">
          <span className="px-3 py-1.5 rounded-xl bg-white/80 border border-slate-200 text-slate-700 text-sm font-bold shadow-sm backdrop-blur-sm">
            {sessionNetworkName}
          </span>

          <div className={`px-3 py-1.5 rounded-xl border font-bold text-sm flex items-center gap-2 ${typeColor} shadow-sm bg-opacity-90`}>
            <Plug className="w-4 h-4" />
            {session.chargerType} - {session.chargerPowerKw} kW
          </div>
        </div>
      </div>

      <button
        type="button"
        aria-label="Fermer"
        onClick={onClose}
        className="absolute top-4 right-4 z-50 p-2 bg-white/50 hover:bg-white rounded-full transition-colors text-slate-500 hover:text-slate-800 shadow-sm"
      >
        <X className="w-5 h-5" />
      </button>
    </div>
  );
};
