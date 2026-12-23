import React from "react";
import { Trash2, X } from "lucide-react";

interface AddSessionModalHeaderProps {
  step: "start" | "end";
  isEditing: boolean;
  hasDraft: boolean;
  canClearDraft: boolean;
  onClearDraft: () => void;
  onClose: () => void;
}

export const AddSessionModalHeader: React.FC<AddSessionModalHeaderProps> = ({ step, isEditing, hasDraft, canClearDraft, onClearDraft, onClose }) => (
  <div className="px-5 py-4 border-b border-slate-100 flex justify-between items-center bg-white shrink-0 z-20">
    <div className="flex flex-col">
      <span className="text-xs font-bold text-blue-600 uppercase tracking-wider mb-0.5">
        {isEditing ? "Modification" : hasDraft ? "Reprise session" : "Nouvelle recharge"}
      </span>
      <h3 className="text-xl font-bold text-slate-900 leading-none">{step === "start" ? "Début de charge" : "Fin de charge"}</h3>
    </div>

    <div className="flex gap-2">
      {!isEditing && canClearDraft && (
        <button
          type="button"
          onClick={onClearDraft}
          className="p-2 text-red-400 hover:text-red-600 bg-red-50 hover:bg-red-100 rounded-full transition-colors"
          title="Supprimer la saisie"
        >
          <Trash2 className="w-5 h-5" />
        </button>
      )}
      <button type="button" aria-label="Fermer" onClick={onClose} className="p-2 bg-slate-100 rounded-full hover:bg-slate-200 text-slate-600 transition-colors">
        <X className="w-6 h-6" />
      </button>
    </div>
  </div>
);
