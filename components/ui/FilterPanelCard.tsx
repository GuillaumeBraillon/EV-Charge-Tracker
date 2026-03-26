import React from "react";

interface FilterPanelCardProps {
  children: React.ReactNode;
  footerLabel: string;
  hasActiveFilters: boolean;
  onClear: () => void;
}

export const FilterPanelCard: React.FC<FilterPanelCardProps> = ({ children, footerLabel, hasActiveFilters, onClear }) => {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm animate-in slide-in-from-top-2">
      {children}
      <div className="flex justify-between items-center mt-4 pt-4 border-t border-slate-100">
        <span className="text-xs text-slate-400">{footerLabel}</span>
        <div className="flex gap-2">
          {hasActiveFilters && (
            <button onClick={onClear} className="px-3 py-1.5 text-xs font-semibold text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition-colors">
              Réinitialiser
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
