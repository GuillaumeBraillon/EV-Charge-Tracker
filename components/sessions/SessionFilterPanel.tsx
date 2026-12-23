import React from "react";
import { CreditCard, Filter, X } from "lucide-react";
import { SessionFilters } from "../../types";
import { FilterPanelCard } from "../ui/FilterPanelCard";

interface SessionFilterPanelProps {
  filters: SessionFilters;
  onUpdate: (key: keyof SessionFilters, value: string | number | undefined) => void;
  onClear: () => void;
  uniqueNetworks: string[];
  uniquePaymentMethods: string[];
  uniquePowers: number[];
  hasActiveFilters: boolean;
}

export const SessionFilterPanel: React.FC<SessionFilterPanelProps> = ({
  filters,
  onUpdate,
  onClear,
  uniqueNetworks,
  uniquePaymentMethods,
  uniquePowers,
  hasActiveFilters,
}) => {
  return (
    <FilterPanelCard footerLabel={`Critères actifs : ${Object.keys(filters).length}`} hasActiveFilters={hasActiveFilters} onClear={onClear}>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <label htmlFor="session-filter-network" className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">
            Réseau
          </label>
          <select
            id="session-filter-network"
            value={filters.networkName || ""}
            onChange={(e) => onUpdate("networkName", e.target.value)}
            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 text-slate-700"
          >
            <option value="">Tous les réseaux</option>
            {uniqueNetworks.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="session-filter-card" className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">
            Moyen de paiement
          </label>
          <select
            id="session-filter-card"
            value={filters.paymentCard || ""}
            onChange={(e) => onUpdate("paymentCard", e.target.value)}
            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 text-slate-700"
          >
            <option value="">Tous</option>
            {uniquePaymentMethods.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="session-filter-type" className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">
            Type de charge
          </label>
          <select
            id="session-filter-type"
            value={filters.chargerType || ""}
            onChange={(e) => onUpdate("chargerType", e.target.value)}
            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 text-slate-700"
          >
            <option value="">Tous</option>
            <option value="AC">AC (Lent)</option>
            <option value="DC">DC (Rapide)</option>
          </select>
        </div>
        <div>
          <label htmlFor="session-filter-power" className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">
            Puissance (kW)
          </label>
          <select
            id="session-filter-power"
            value={filters.chargerPowerKw || ""}
            onChange={(e) => onUpdate("chargerPowerKw", e.target.value ? Number(e.target.value) : "")}
            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 text-slate-700"
          >
            <option value="">Toutes puissances</option>
            {uniquePowers.map((p) => (
              <option key={p} value={p}>
                {p} kW
              </option>
            ))}
          </select>
        </div>
      </div>
    </FilterPanelCard>
  );
};

export const SessionActiveFiltersSummary: React.FC<{ filters: SessionFilters; onClear: () => void }> = ({ filters, onClear }) => (
  <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 flex items-center justify-between animate-in zoom-in-95">
    <div className="flex items-center gap-3">
      <div className="bg-blue-100 p-1.5 rounded-lg text-blue-600">
        <Filter className="w-4 h-4" />
      </div>
      <div className="flex flex-wrap gap-2">
        {filters.networkName && (
          <span className="text-xs px-2 py-0.5 bg-white border border-blue-200 rounded text-blue-700 font-medium">{filters.networkName}</span>
        )}
        {filters.paymentCard && (
          <span className="text-xs px-2 py-0.5 bg-white border border-blue-200 rounded text-blue-700 font-medium flex items-center gap-1">
            <CreditCard className="w-3 h-3" />
            {filters.paymentCard}
          </span>
        )}
        {filters.chargerType && (
          <span className="text-xs px-2 py-0.5 bg-white border border-blue-200 rounded text-blue-700 font-medium">{filters.chargerType}</span>
        )}
        {filters.chargerPowerKw && (
          <span className="text-xs px-2 py-0.5 bg-white border border-blue-200 rounded text-blue-700 font-medium">{filters.chargerPowerKw} kW</span>
        )}
      </div>
    </div>
    <button onClick={onClear} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Tout effacer">
      <X className="w-4 h-4" />
    </button>
  </div>
);
