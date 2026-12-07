import React from "react";
import { Calculator, Edit2, Trash2 } from "lucide-react";
import { ComputedSessionStats } from "../../../types";

interface SessionDetailFooterProps {
  session: ComputedSessionStats;
  onClose: () => void;
  onEdit: (session: ComputedSessionStats) => void;
  onEstimate?: (session: ComputedSessionStats) => void;
  onRequestDelete: () => void;
}

export const SessionDetailFooter: React.FC<SessionDetailFooterProps> = ({ session, onClose, onEdit, onEstimate, onRequestDelete }) => (
  <div className="p-4 bg-white border-t border-slate-100 flex justify-between gap-3">
    <button
      onClick={onRequestDelete}
      className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
      title="Supprimer la session"
    >
      <Trash2 className="w-5 h-5" />
    </button>

    <div className="flex gap-2">
      {onEstimate && (
        <button
          onClick={() => {
            onClose();
            onEstimate({
              ...session,
              chargerType: session.chargerType,
              chargerPowerKw: session.chargerPowerKw,
              chargingNetworkId: session.chargingNetworkId,
              paymentCard: session.paymentCard,
              startBatteryPercent: session.startBatteryPercent,
              endBatteryPercent: session.endBatteryPercent,
            });
          }}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl font-semibold transition-colors border border-indigo-100"
        >
          <Calculator className="w-4 h-4" />
          Simuler
        </button>
      )}
      <button
        onClick={() => {
          onClose();
          onEdit(session);
        }}
        className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold transition-colors"
      >
        <Edit2 className="w-4 h-4" />
        Modifier
      </button>
      <button onClick={onClose} className="px-6 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold transition-colors">
        Fermer
      </button>
    </div>
  </div>
);
