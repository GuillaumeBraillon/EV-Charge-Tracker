/**
 * ToastContainer.tsx
 * ──────────────────
 * Affiche la pile de toasts en bas à droite de l'écran.
 * Chaque toast disparaît automatiquement (géré par useToast).
 */

import React from "react";
import { Toast } from "../../hooks/useToast";
import { CheckCircle, XCircle, Info, AlertTriangle, X } from "lucide-react";

interface ToastContainerProps {
  toasts: Toast[];
  onDismiss: (id: string) => void;
}

const STYLES: Record<Toast["variant"], { bar: string; icon: React.ReactNode; text: string }> = {
  success: {
    bar: "border-emerald-400",
    icon: <CheckCircle className="w-5 h-5 text-emerald-500 shrink-0" />,
    text: "text-emerald-900",
  },
  error: {
    bar: "border-red-400",
    icon: <XCircle className="w-5 h-5 text-red-500 shrink-0" />,
    text: "text-red-900",
  },
  info: {
    bar: "border-blue-400",
    icon: <Info className="w-5 h-5 text-blue-500 shrink-0" />,
    text: "text-blue-900",
  },
  warning: {
    bar: "border-amber-400",
    icon: <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />,
    text: "text-amber-900",
  },
};

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  // Toujours présent dans la page : un lecteur d'écran n'annonce que les ajouts dans une zone existante
  return (
    <div role="status" aria-live="polite" className="fixed bottom-24 right-4 sm:bottom-6 sm:right-6 z-[200] flex flex-col gap-2 items-end pointer-events-none">
      {toasts.map((t) => {
        const s = STYLES[t.variant];
        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 bg-white border-l-4 ${s.bar} rounded-xl shadow-lg px-4 py-3 max-w-xs w-full animate-in slide-in-from-right-4 fade-in duration-200`}
          >
            {s.icon}
            <span className={`flex-1 text-sm font-medium ${s.text}`}>{t.message}</span>
            <button
              type="button"
              aria-label="Fermer la notification"
              onClick={() => onDismiss(t.id)}
              className="text-slate-300 hover:text-slate-500 transition-colors shrink-0 mt-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
