import React from "react";
import { LogOut, RefreshCw, WifiOff } from "lucide-react";

interface ErrorViewProps {
  title: string;
  message: string;
  onRetry: () => void;
  onLogout?: () => void;
}

/** Écran d'erreur plein écran : l'application n'a pas pu charger ce dont elle a besoin. */
export const ErrorView: React.FC<ErrorViewProps> = ({ title, message, onRetry, onLogout }) => (
  <div role="alert" className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
    <div className="bg-white p-8 rounded-xl shadow-lg max-w-md text-center border border-slate-200">
      <div className="bg-amber-50 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 text-amber-500">
        <WifiOff size={40} />
      </div>
      <h2 className="text-2xl font-bold text-slate-900 mb-3">{title}</h2>
      <p className="text-slate-600 mb-6 leading-relaxed">{message}</p>
      <div className="space-y-3">
        <button
          type="button"
          onClick={onRetry}
          className="w-full bg-blue-600 text-white px-6 py-3 rounded-lg font-bold hover:bg-blue-700 transition-colors flex items-center justify-center gap-2"
        >
          <RefreshCw size={18} />
          Réessayer
        </button>
        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            className="w-full text-slate-600 px-6 py-3 rounded-lg font-bold hover:bg-slate-100 transition-colors flex items-center justify-center gap-2"
          >
            <LogOut size={18} />
            Se déconnecter
          </button>
        )}
      </div>
    </div>
  </div>
);
