import React from "react";
import { ArrowUpDown, ChevronDown } from "lucide-react";
import { SortConfig } from "../../hooks/useSortedList";
import { SortIcon } from "./SortIcon";

export interface SortOption<K extends string> {
  key: K;
  label: string;
}

interface SortMenuProps<K extends string> {
  options: SortOption<K>[];
  sortConfig: SortConfig<K>;
  onSortChange: (key: K) => void;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Bouton « Trier » et son menu déroulant (composant générique : la clé de tri est typée). */
export const SortMenu = <K extends string>({ options, sortConfig, onSortChange, isOpen, onOpenChange }: SortMenuProps<K>): React.ReactElement => (
  <div className="relative">
    <button
      onClick={() => onOpenChange(!isOpen)}
      className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl font-medium transition-colors ${isOpen ? "bg-slate-800 text-white shadow-lg" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}
    >
      <ArrowUpDown className="w-4 h-4" />
      <span className="hidden sm:inline">Trier</span>
      <ChevronDown className={`w-3 h-3 transition-transform ${isOpen ? "rotate-180" : ""}`} />
    </button>

    {isOpen && (
      <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-xl border border-slate-100 py-1 z-20 animate-in fade-in zoom-in-95">
        {options.map((option) => (
          <button
            key={option.key}
            onClick={() => {
              onSortChange(option.key);
              onOpenChange(false);
            }}
            className={`w-full px-4 py-2 text-sm text-left flex items-center justify-between hover:bg-slate-50 ${sortConfig.key === option.key ? "text-blue-600 font-semibold" : "text-slate-600"}`}
          >
            {option.label}
            <SortIcon active={sortConfig.key === option.key} direction={sortConfig.direction} />
          </button>
        ))}
      </div>
    )}
  </div>
);
