import React from "react";
import { FilterPanelCard } from "../ui/FilterPanelCard";

type NetworkFilters = {
  name?: string;
  charger_type?: "AC" | "DC";
  power_kw?: number;
};

interface NetworkFilterPanelProps {
  filters: NetworkFilters;
  onUpdate: <K extends keyof NetworkFilters>(key: K, value: NetworkFilters[K] | "") => void;
  onClear: () => void;
  uniqueNames: string[];
  uniquePowers: number[];
  resultCount: number;
  hasActiveFilters: boolean;
}

export const NetworkFilterPanel: React.FC<NetworkFilterPanelProps> = ({
  filters,
  onUpdate,
  onClear,
  uniqueNames,
  uniquePowers,
  resultCount,
  hasActiveFilters,
}) => {
  return (
    <FilterPanelCard footerLabel={`${resultCount} resultats trouves`} hasActiveFilters={hasActiveFilters} onClear={onClear}>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">Réseau</label>
          <select
            value={filters.name || ""}
            onChange={(e) => onUpdate("name", e.target.value)}
            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 text-slate-700"
          >
            <option value="">Tous les réseaux</option>
            {uniqueNames.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">Type de charge</label>
          <select
            value={filters.charger_type || ""}
            onChange={(e) => onUpdate("charger_type", e.target.value === "" ? "" : (e.target.value as NetworkFilters["charger_type"]))}
            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 text-slate-700"
          >
            <option value="">Tous</option>
            <option value="AC">AC (Lent)</option>
            <option value="DC">DC (Rapide)</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">Puissance (kW)</label>
          <select
            value={filters.power_kw || ""}
            onChange={(e) => onUpdate("power_kw", e.target.value ? Number(e.target.value) : "")}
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
