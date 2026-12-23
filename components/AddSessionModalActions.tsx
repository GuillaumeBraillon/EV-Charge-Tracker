import React from "react";
import { ChevronLeft, ChevronRight, Loader2, Save, StopCircle } from "lucide-react";

interface AddSessionModalActionsProps {
  step: "start" | "end";
  isEditing: boolean;
  loading: boolean;
  canContinue: boolean;
  onPause: () => void;
  onContinue: () => void;
  onBack: () => void;
  onSubmit: () => void;
}

export const AddSessionModalActions: React.FC<AddSessionModalActionsProps> = ({
  step,
  isEditing,
  loading,
  canContinue,
  onPause,
  onContinue,
  onBack,
  onSubmit,
}) => (
  <div className="p-4 bg-white border-t border-slate-100 flex gap-3 shrink-0 pb-6 sm:pb-4 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] z-20">
    {step === "start" ? (
      <>
        <button
          type="button"
          onClick={onPause}
          className="flex-1 py-4 rounded-xl font-bold text-slate-600 bg-slate-50 border border-slate-200 hover:bg-slate-100 active:scale-95 transition-all flex items-center justify-center gap-2"
        >
          <StopCircle className="w-5 h-5" />
          Pause
        </button>
        <button
          type="button"
          onClick={onContinue}
          disabled={!canContinue}
          className="flex-1 py-4 rounded-xl font-bold text-white bg-blue-600 shadow-lg shadow-blue-200 hover:bg-blue-700 active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Suivant
          <ChevronRight className="w-5 h-5" />
        </button>
      </>
    ) : (
      <>
        <button
          type="button"
          onClick={onBack}
          aria-label="Étape précédente"
          className="w-14 py-4 rounded-xl font-bold text-slate-500 bg-white border border-slate-200 hover:bg-slate-50 active:scale-95 transition-all flex items-center justify-center"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        {!isEditing && (
          <button
            type="button"
            onClick={onPause}
            className="flex-1 py-4 rounded-xl font-bold text-slate-600 bg-slate-50 border border-slate-200 hover:bg-slate-100 active:scale-95 transition-all flex items-center justify-center gap-2"
            title="Mettre en pause"
          >
            <StopCircle className="w-5 h-5" />
            Pause
          </button>
        )}

        <button
          type="button"
          onClick={onSubmit}
          disabled={loading}
          className="flex-1 py-4 rounded-xl font-bold text-white bg-emerald-600 shadow-lg shadow-emerald-200 hover:bg-emerald-700 active:scale-95 transition-all flex items-center justify-center gap-2"
        >
          {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
          Terminer
        </button>
      </>
    )}
  </div>
);
