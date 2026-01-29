
import React from 'react';
import { AlertCircle, Trash2, X, CheckCircle } from 'lucide-react';

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'info' | 'success';
  isLoading?: boolean;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({ 
  isOpen, 
  onClose, 
  onConfirm, 
  title, 
  message, 
  confirmLabel = "Confirmer", 
  cancelLabel = "Annuler",
  variant = 'danger',
  isLoading = false
}) => {
  if (!isOpen) return null;

  const isDanger = variant === 'danger';

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 space-y-4 border border-slate-200 animate-in zoom-in-95 duration-200">
        
        <div className={`flex items-center gap-3 ${isDanger ? 'text-red-600' : 'text-blue-600'}`}>
            <div className={`p-2 rounded-full ${isDanger ? 'bg-red-50' : 'bg-blue-50'}`}>
                <AlertCircle className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">{title}</h3>
        </div>
        
        <div className="text-slate-600 text-sm leading-relaxed">
            {message}
        </div>
        
        <div className="flex gap-3 justify-end pt-2">
            <button 
                onClick={onClose}
                disabled={isLoading}
                className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl hover:bg-slate-200 transition-colors disabled:opacity-50"
            >
                {cancelLabel}
            </button>
            <button 
                onClick={onConfirm}
                disabled={isLoading}
                className={`px-4 py-2 text-white font-bold rounded-xl shadow-lg transition-colors flex items-center gap-2 disabled:opacity-50 ${
                    isDanger 
                    ? 'bg-red-600 shadow-red-600/20 hover:bg-red-700' 
                    : 'bg-blue-600 shadow-blue-600/20 hover:bg-blue-700'
                }`}
            >
                {isDanger && <Trash2 className="w-4 h-4" />}
                {isLoading ? 'Traitement...' : confirmLabel}
            </button>
        </div>
      </div>
    </div>
  );
};
