import React, { useState, useMemo, useCallback, useEffect } from "react";
import { ComputedSessionStats, ChargingNetwork, SessionFilters, Subscription } from "../types";
import { SessionDetailModal } from "./SessionDetailModal";
import { ArrowUpDown, ListFilter, ChevronDown, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { SessionCard } from "./sessions/SessionCard";
import { SessionFilterPanel, SessionActiveFiltersSummary } from "./sessions/SessionFilterPanel";
import { SortIcon } from "./ui/SortIcon";
import { findNetworkById } from "../services/sessionCalculations";
import { isSuggestedPaymentMethod } from "../services/suggestionFilters";
import { normalizeText } from "../services/normalize";

type SortKey = "date" | "cost" | "kwh" | "location" | "vehicleTotalKm";
type SortDirection = "asc" | "desc";
const PAGE_SIZE = 25;

interface SessionListProps {
  sessions: ComputedSessionStats[];
  networks: ChargingNetwork[];
  subscriptions: Subscription[];
  batteryCapacityKwh?: number;
  onEdit: (session: ComputedSessionStats) => void;
  onDuplicate?: (session: ComputedSessionStats) => void;
  onDelete: (id: string) => void;
  onAddSession?: () => void;
  onRefresh?: () => void;
  filters?: SessionFilters;
  onFilterChange?: (filters: SessionFilters) => void;
  onClearFilters?: () => void;
  onEstimateSession?: (session: ComputedSessionStats) => void;
}

export const SessionList: React.FC<SessionListProps> = ({
  sessions,
  networks,
  subscriptions,
  batteryCapacityKwh,
  onEdit,
  onDuplicate,
  onDelete,
  onAddSession,
  onRefresh,
  filters = {} as SessionFilters,
  onFilterChange,
  onClearFilters,
  onEstimateSession,
}) => {
  const [selectedSession, setSelectedSession] = useState<ComputedSessionStats | null>(null); // State for Read-Only Modal

  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false);
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
  const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: SortDirection }>({ key: "date", direction: "desc" });
  const [currentPage, setCurrentPage] = useState(1);

  const handleDuplicateRequest = (e: React.MouseEvent, session: ComputedSessionStats) => {
    e.stopPropagation();
    if (onDuplicate) onDuplicate(session);
  };

  // --- FILTERING LOGIC ---
  const hasActiveFilters = Object.keys(filters).length > 0;

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (filters.networkName) {
        const network = findNetworkById(networks, s.chargingNetworkId);
        if (!network || normalizeText(network.name) !== normalizeText(filters.networkName)) return false;
      }
      if (filters.chargerType && s.chargerType !== filters.chargerType) return false;
      if (filters.chargerPowerKw && Math.abs(s.chargerPowerKw - filters.chargerPowerKw) > 1) return false;
      if (filters.paymentCard && s.paymentCard !== filters.paymentCard) return false;
      return true;
    });
  }, [filters.chargerPowerKw, filters.chargerType, filters.networkName, filters.paymentCard, networks, sessions]);

  const uniqueNetworks = useMemo(() => {
    return Array.from(
      new Set(sessions.map((s) => findNetworkById(networks, s.chargingNetworkId)?.name).filter((name): name is string => Boolean(name && name.trim())))
    ).sort();
  }, [networks, sessions]);

  const uniquePowers = useMemo(() => {
    return Array.from(new Set(sessions.map((s) => s.chargerPowerKw))).sort((a, b) => Number(a) - Number(b));
  }, [sessions]);

  const uniquePaymentMethods = useMemo(() => {
    return Array.from(new Set(sessions.map((s) => s.paymentCard).filter(isSuggestedPaymentMethod))).sort();
  }, [sessions]);

  const handleFilterUpdate = useCallback(
    (key: keyof SessionFilters, value: SessionFilters[keyof SessionFilters] | "" | undefined) => {
      if (!onFilterChange) return;

      const normalizedValue = value === "" || value === undefined ? undefined : value;
      if (filters[key] === normalizedValue) return;

      onFilterChange({ [key]: normalizedValue } as SessionFilters);
    },
    [filters, onFilterChange]
  );

  // --- SORTING LOGIC ---
  const handleSortChange = (key: SortKey) => {
    setSortConfig((current) => ({
      key,
      direction: current.key === key && current.direction === "desc" ? "asc" : "desc",
    }));
    setIsSortMenuOpen(false);
  };

  const sortedSessions = useMemo(() => {
    return [...filteredSessions].sort((a, b) => {
      let valA, valB;

      switch (sortConfig.key) {
        case "cost":
          valA = a.sessionCostEur;
          valB = b.sessionCostEur;
          break;
        case "kwh":
          valA = a.kwhRecharged;
          valB = b.kwhRecharged;
          break;
        case "location":
          valA = a.location.toLowerCase();
          valB = b.location.toLowerCase();
          break;
        case "vehicleTotalKm":
          valA = a.vehicleTotalKm;
          valB = b.vehicleTotalKm;
          break;
        case "date":
        default:
          valA = new Date(a.startTime).getTime();
          valB = new Date(b.startTime).getTime();
          break;
      }

      if (valA < valB) return sortConfig.direction === "asc" ? -1 : 1;
      if (valA > valB) return sortConfig.direction === "asc" ? 1 : -1;
      return 0;
    });
  }, [filteredSessions, sortConfig]);

  const totalPages = Math.max(1, Math.ceil(sortedSessions.length / PAGE_SIZE));

  useEffect(() => {
    setCurrentPage(1);
  }, [filters, sortConfig, sessions.length]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedSessions = useMemo(() => {
    const startIndex = (currentPage - 1) * PAGE_SIZE;
    return sortedSessions.slice(startIndex, startIndex + PAGE_SIZE);
  }, [currentPage, sortedSessions]);

  const pageStart = sortedSessions.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(currentPage * PAGE_SIZE, sortedSessions.length);

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 relative pb-20">
      {/* READ-ONLY DETAIL MODAL (With Edit/Delete options inside) */}
      <SessionDetailModal
        session={selectedSession}
        sessions={sessions}
        networks={networks}
        subscriptions={subscriptions}
        batteryCapacityKwh={batteryCapacityKwh}
        isOpen={!!selectedSession}
        onClose={() => setSelectedSession(null)}
        onEdit={(s) => {
          setSelectedSession(null);
          onEdit(s);
        }}
        onDelete={(id) => {
          onDelete(id);
          setSelectedSession(null);
        }}
        onEstimate={onEstimateSession}
        onUpdate={onRefresh}
      />

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold text-slate-800">Historique</h2>
            <span className="text-sm font-bold bg-slate-100 text-slate-600 px-3 py-1 rounded-full border border-slate-200">
              {filteredSessions.length} session{filteredSessions.length > 1 ? "s" : ""}
            </span>
          </div>
          <p className="text-slate-500">{hasActiveFilters ? "Résultats filtrés selon vos critères." : "Détail complet de vos sessions de recharge."}</p>
        </div>

        <div className="flex gap-2">
          {/* Sort Button */}
          <div className="relative">
            <button
              onClick={() => {
                setIsSortMenuOpen(!isSortMenuOpen);
                setIsFilterMenuOpen(false);
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl font-medium transition-colors ${isSortMenuOpen ? "bg-slate-800 text-white shadow-lg" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}
            >
              <ArrowUpDown className="w-4 h-4" />
              <span className="hidden sm:inline">Trier</span>
              <ChevronDown className={`w-3 h-3 transition-transform ${isSortMenuOpen ? "rotate-180" : ""}`} />
            </button>

            {isSortMenuOpen && (
              <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-xl border border-slate-100 py-1 z-20 animate-in fade-in zoom-in-95">
                {[
                  { key: "date", label: "Date" },
                  { key: "cost", label: "Coût" },
                  { key: "kwh", label: "Énergie" },
                  { key: "location", label: "Lieu" },
                  { key: "vehicleTotalKm", label: "Kilométrage" },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    onClick={() => handleSortChange(opt.key as SortKey)}
                    className={`w-full px-4 py-2 text-sm text-left flex items-center justify-between hover:bg-slate-50 ${sortConfig.key === opt.key ? "text-blue-600 font-semibold" : "text-slate-600"}`}
                  >
                    {opt.label}
                    <SortIcon active={sortConfig.key === opt.key} direction={sortConfig.direction} />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Filter Button */}
          <button
            onClick={() => {
              setIsFilterMenuOpen(!isFilterMenuOpen);
              setIsSortMenuOpen(false);
            }}
            className={`md:hidden flex items-center gap-2 px-4 py-2 rounded-xl font-medium transition-colors ${isFilterMenuOpen || hasActiveFilters ? "bg-blue-600 text-white shadow-lg shadow-blue-200" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}
          >
            <ListFilter className="w-4 h-4" />
            <span className="hidden sm:inline">Filtrer</span>
            {hasActiveFilters && <span className="bg-white/20 px-1.5 py-0.5 rounded text-xs font-bold">{Object.keys(filters).length}</span>}
            <ChevronDown className={`w-3 h-3 transition-transform ${isFilterMenuOpen ? "rotate-180" : ""}`} />
          </button>
          {onAddSession && (
            <button onClick={onAddSession} className="flex gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl shadow-lg hover:bg-blue-700 font-medium">
              <Plus className="w-5 h-5" /> <span className="hidden sm:inline">Nouveau</span>
            </button>
          )}
        </div>
      </div>

      {/* FILTER PANEL */}
      <div className={`${isFilterMenuOpen ? "block" : "hidden"} md:block`}>
        <SessionFilterPanel
          filters={filters}
          onUpdate={handleFilterUpdate}
          onClear={onClearFilters || (() => {})}
          uniqueNetworks={uniqueNetworks}
          uniquePaymentMethods={uniquePaymentMethods}
          uniquePowers={uniquePowers}
          hasActiveFilters={hasActiveFilters}
        />
      </div>

      {/* ACTIVE FILTERS SUMMARY */}
      {!isFilterMenuOpen && hasActiveFilters && onClearFilters && (
        <div className="md:hidden">
          <SessionActiveFiltersSummary filters={filters} onClear={onClearFilters} />
        </div>
      )}

      {/* DENSE LIST VIEW */}
      <div className="flex flex-col gap-3">
        {sortedSessions.length === 0 ? (
          <div className="text-center py-16 text-slate-400 bg-white rounded-xl border border-dashed border-slate-200">
            Aucun résultat ne correspond à vos critères.
          </div>
        ) : (
          paginatedSessions.map((session) => (
            <SessionCard
              key={session.id}
              session={session}
              networks={networks}
              onSelect={setSelectedSession}
              onDuplicate={onDuplicate ? handleDuplicateRequest : undefined}
            />
          ))
        )}
      </div>

      {sortedSessions.length > PAGE_SIZE && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
          <p className="text-sm text-slate-500">
            {pageStart}-{pageEnd} sur {sortedSessions.length}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
              disabled={currentPage === 1}
              className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ChevronLeft className="h-4 w-4" />
              Préc.
            </button>
            <span className="text-sm font-medium text-slate-600">
              Page {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
              disabled={currentPage === totalPages}
              className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Suiv.
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
