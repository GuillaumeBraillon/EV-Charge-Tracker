import React, { useState, useEffect, useMemo, useCallback } from "react";
import { ChargingNetwork, ComputedSessionStats } from "../types";
import { NetworkService } from "../services/networkService";
import { ConfirmModal } from "./ConfirmModal";
import { Plus, Loader2, ArrowUpDown, ArrowUp, ArrowDown, X, ListFilter, ChevronDown, Filter } from "lucide-react";
import { logger } from "../services/logger";
import { ToastActions } from "../hooks/useToast";
import { findNetworkById } from "../services/sessionCalculations";

// New Components Import
import { NetworkCard } from "./networks/NetworkCard";
import { NetworkFilterPanel } from "./networks/NetworkFilterPanel";
import { NetworkEditModal } from "./networks/NetworkEditModal";

interface NetworkManagerProps {
  networks: ChargingNetwork[];
  // settings prop removed as unused
  sessions: ComputedSessionStats[];
  batteryCapacityKwh?: number;
  onRefresh: () => Promise<void>;
  onViewHistory?: (filters: { networkName?: string; chargerType?: "AC" | "DC"; chargerPowerKw?: number }) => void;
  networkToEditId?: string | null;
  onClearNetworkToEdit?: () => void;
  initialNetworkNameFilter?: string | null;
  onClearFilter?: () => void;
  toast?: ToastActions;
}

type SortKey = "name" | "power" | "samples" | "cost";
type SortDirection = "asc" | "desc";
type NetworkFilters = {
  name?: string;
  charger_type?: "AC" | "DC";
  power_kw?: number;
};

export const NetworkManager: React.FC<NetworkManagerProps> = ({
  networks,
  sessions,
  batteryCapacityKwh,
  onRefresh,
  onViewHistory,
  networkToEditId,
  onClearNetworkToEdit,
  initialNetworkNameFilter,
  onClearFilter,
  toast,
}) => {
  // Suggestions State (for Form)
  const [globalPaymentMethods, setGlobalPaymentMethods] = useState<string[]>([]);
  const [networkPaymentHistory, setNetworkPaymentHistory] = useState<Record<string, string[]>>({});

  const [actionLoading, setActionLoading] = useState(false);

  const [networkToDelete, setNetworkToDelete] = useState<ChargingNetwork | null>(null);
  const [importNetworkId, setImportNetworkId] = useState<string | null>(null); // State for import confirmation
  const [alertMessage, setAlertMessage] = useState<string | null>(null);

  // --- FILTERS STATE ---
  const [filters, setFilters] = useState<NetworkFilters>({});
  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false);

  // --- SORTING STATE ---
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
  const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: SortDirection }>({ key: "name", direction: "asc" });

  // --- MODAL & FORM STATE ---
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editNetworkId, setEditNetworkId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"config" | "stats" | "subscriptions">("config");

  const initialNetworkForm: Omit<ChargingNetwork, "id" | "created_at"> = useMemo(
    () => ({
      name: "",
      charger_type: "DC",
      power_kw: 50,
      color: "#3b82f6",
      notes: "",
      sample_count: 0,
      pricing_rules: [],
      fixed_overhead_min: 4,
      loss_factor: 0.1,
      efficiency_pre_ramp: 0.8,
      efficiency_post_ramp: 0.4,
      ramp_down_threshold_pct: 80,
    }),
    []
  );

  const [networkForm, setNetworkForm] = useState(initialNetworkForm);

  useEffect(() => {
    // Initialize suggestions based on passed sessions prop
    if (sessions.length > 0) {
      const allCards = Array.from(new Set(sessions.map((s) => s.paymentCard).filter((c) => c && c.trim() !== ""))).sort();
      setGlobalPaymentMethods(allCards);

      const netMap: Record<string, Set<string>> = {};
      sessions.forEach((s) => {
        const network = findNetworkById(networks, s.chargingNetworkId);
        if (!network) return;
        if (!netMap[network.name]) netMap[network.name] = new Set();
        if (s.paymentCard && s.paymentCard.trim() !== "") {
          netMap[network.name].add(s.paymentCard);
        }
      });
      const netHistory: Record<string, string[]> = {};
      Object.keys(netMap).forEach((k) => {
        netHistory[k] = Array.from(netMap[k]).sort();
      });
      setNetworkPaymentHistory(netHistory);
    }
  }, [sessions, networks]);

  const openModal = useCallback(
    (network?: ChargingNetwork) => {
      if (network) {
        setNetworkForm({ ...initialNetworkForm, ...network, pricing_rules: network.pricing_rules || [] });
        setEditNetworkId(network.id);
        setActiveTab("config");
      } else {
        setNetworkForm(initialNetworkForm);
        setEditNetworkId(null);
        setActiveTab("config");
      }
      setIsModalOpen(true);
    },
    [initialNetworkForm]
  );

  // Handle incoming edit requests
  useEffect(() => {
    if (networkToEditId && networks.length > 0) {
      const target = networks.find((n) => n.id === networkToEditId);
      if (target) {
        openModal(target);
        if (onClearNetworkToEdit) onClearNetworkToEdit();
      }
    }
  }, [networkToEditId, networks, onClearNetworkToEdit, openModal]);

  // Handle incoming FILTER requests
  useEffect(() => {
    if (initialNetworkNameFilter) {
      setFilters((prev) => ({ ...prev, name: initialNetworkNameFilter }));
    }
  }, [initialNetworkNameFilter]);

  const handleSubmitNetwork = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading(true);
    try {
      if (editNetworkId) {
        await NetworkService.updateNetwork(editNetworkId, networkForm);
        toast?.success(`Réseau "${networkForm.name}" mis à jour.`);
      } else {
        await NetworkService.addNetwork(networkForm);
        toast?.success(`Réseau "${networkForm.name}" ajouté.`);
      }
      closeModal();
      await onRefresh();
    } catch (err) {
      logger.error("Erreur sauvegarde réseau:", err);
      let msg = "Erreur technique lors de la sauvegarde.";
      const error = err as { code?: string; message?: string };
      if (error.code === "23505") {
        if (error.message?.includes("pkey")) msg = "Erreur technique : Tentative de duplication d'ID interne.";
        else msg = "Impossible de créer ce réseau : Un réseau avec ce nom existe déjà.";
      } else if (error.message) {
        msg = `Erreur : ${error.message}`;
      }
      if (toast) {
        toast.error(msg);
      } else {
        setAlertMessage(msg);
      }
    } finally {
      setActionLoading(false);
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditNetworkId(null);
    setNetworkForm(initialNetworkForm);
  };

  const handleClearProfile = async () => {
    if (!editNetworkId) return;
    setActionLoading(true);
    try {
      await NetworkService.updateNetwork(editNetworkId, { ha_calibrated: false, charging_profile: undefined });
      toast?.success("Courbe de recharge supprimée.");
      closeModal();
      await onRefresh();
    } catch (err) {
      logger.error("Erreur suppression courbe:", err);
      toast?.error("Erreur lors de la suppression de la courbe.");
    } finally {
      setActionLoading(false);
    }
  };

  // Retrouve les sessions liées à un réseau donné via networkId (source de vérité)
  const handleDeleteRequest = (e: React.MouseEvent, network: ChargingNetwork) => {
    e.stopPropagation();
    setNetworkToDelete(network);
  };

  // Duplication : on clone le réseau et ses règles, mais pas les sessions liées (car elles sont attachées au nom du réseau, pas à son ID)
  const handleDuplicateRequest = (e: React.MouseEvent, network: ChargingNetwork) => {
    e.stopPropagation();
    const duplicatedRules = (network.pricing_rules || []).map((r) => ({
      ...r,
      id: Math.random().toString(36).substr(2, 9),
      elements: r.elements.map((e) => ({ ...e })),
    }));
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { id, created_at, ...cleanNetworkData } = network;
    setNetworkForm({ ...initialNetworkForm, ...cleanNetworkData, name: `${network.name} (Copie)`, pricing_rules: duplicatedRules, sample_count: 0 });
    setEditNetworkId(null);
    setActiveTab("config");
    setIsModalOpen(true);
  };

  // Confirmation avant suppression, car c'est destructif et irréversible
  const confirmDelete = async () => {
    if (!networkToDelete) return;
    const deletedName = networkToDelete.name;
    setActionLoading(true);
    try {
      await NetworkService.deleteNetwork(networkToDelete.id);
      toast?.success(`Réseau "${deletedName}" supprimé.`);
      await onRefresh();
      setNetworkToDelete(null);
    } catch (err) {
      const error = err as { message?: string };
      const msg = error.message ?? "Erreur lors de la suppression.";
      if (toast) {
        toast.error(msg);
      } else {
        setAlertMessage(msg);
      }
    } finally {
      setActionLoading(false);
    }
  };

  // --- FILTERING LOGIC ---
  const filteredNetworks = networks.filter((n) => {
    if (filters.name && n.name !== filters.name) return false;
    if (filters.charger_type && n.charger_type !== filters.charger_type) return false;
    if (filters.power_kw && n.power_kw !== filters.power_kw) return false;
    return true;
  });

  const uniqueNames = Array.from(new Set(networks.map((n) => n.name))).sort();
  const uniquePowers = Array.from(new Set(networks.map((n) => n.power_kw))).sort((a, b) => Number(a) - Number(b));
  const hasActiveFilters = Object.keys(filters).length > 0;

  const handleFilterUpdate = <K extends keyof NetworkFilters>(key: K, value: NetworkFilters[K] | "") => {
    if (value === "" || value === undefined) {
      setFilters((prev) => {
        const nextFilters = { ...prev };
        delete nextFilters[key];
        return nextFilters;
      });
      return;
    }

    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const clearAllFilters = () => {
    setFilters({});
    if (onClearFilter) onClearFilter();
  };

  // --- SORTING LOGIC ---
  const handleSortChange = (key: SortKey) => {
    setSortConfig((current) => ({
      key,
      direction: current.key === key && current.direction === "desc" ? "asc" : "desc",
    }));
    setIsSortMenuOpen(false);
  };

  const sortedNetworks = useMemo(() => {
    return [...filteredNetworks].sort((a, b) => {
      let valA, valB;
      switch (sortConfig.key) {
        case "power":
          valA = a.power_kw;
          valB = b.power_kw;
          break;
        case "samples":
          valA = a.sample_count;
          valB = b.sample_count;
          break;
        case "cost":
          valA = a.average_cost_per_kwh || 0;
          valB = b.average_cost_per_kwh || 0;
          break;
        case "name":
        default:
          valA = a.name.toLowerCase();
          valB = b.name.toLowerCase();
          break;
      }
      if (valA < valB) return sortConfig.direction === "asc" ? -1 : 1;
      if (valA > valB) return sortConfig.direction === "asc" ? 1 : -1;
      return 0;
    });
  }, [filteredNetworks, sortConfig]);

  const SortIcon = ({ active, direction }: { active: boolean; direction: SortDirection }) => {
    if (!active) return <ArrowUpDown className="w-3 h-3 text-slate-300" />;
    return direction === "asc" ? <ArrowUp className="w-3 h-3 text-blue-600" /> : <ArrowDown className="w-3 h-3 text-blue-600" />;
  };

  // --- IMPORT LOGIC (Triggered by child component) ---
  const handleImportRequest = (sourceNetworkId: string) => {
    if (!sourceNetworkId) return;
    setImportNetworkId(sourceNetworkId);
  };

  const confirmImport = () => {
    if (!importNetworkId) return;
    const source = networks.find((n) => n.id === importNetworkId);
    if (source && source.pricing_rules) {
      const importedRules = source.pricing_rules.map((r) => ({
        ...r,
        id: Math.random().toString(36).substr(2, 9),
        elements: r.elements.map((e) => ({ ...e })),
      }));
      setNetworkForm((prev) => ({ ...prev, pricing_rules: importedRules }));
    }
    setImportNetworkId(null);
  };

  // Helper for Linked Sessions
  const linkedSessions = useMemo(() => {
    if (!editNetworkId) return [];
    return sessions.filter((s) => {
      return s.chargingNetworkId === editNetworkId;
    });
  }, [editNetworkId, sessions]);

  const handleGoToHistory = () => {
    if (onViewHistory) {
      const targetNetworkName = editNetworkId ? (networks.find((n) => n.id === editNetworkId)?.name ?? networkForm.name) : networkForm.name;
      onViewHistory({ networkName: targetNetworkName, chargerType: networkForm.charger_type, chargerPowerKw: networkForm.power_kw });
    }
  };

  return (
    <div className="">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 mb-6">
        <div className="flex flex-col gap-2">
          <h2 className="text-2xl font-bold text-slate-800">Réseaux & Bornes</h2>
          <p className="text-slate-500">Gestion et Calibration</p>
        </div>
        <div className="flex flex-wrap gap-2 w-full md:w-auto justify-end">
          {/* Sort Button */}
          <div className="relative">
            <button
              onClick={() => {
                setIsSortMenuOpen(!isSortMenuOpen);
                setIsFilterMenuOpen(false);
              }}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl font-medium transition-colors ${isSortMenuOpen ? "bg-slate-800 text-white shadow-lg" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}
            >
              <ArrowUpDown className="w-4 h-4" />
              <span className="hidden sm:inline">Trier</span>
              <ChevronDown className={`w-3 h-3 transition-transform ${isSortMenuOpen ? "rotate-180" : ""}`} />
            </button>

            {isSortMenuOpen && (
              <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-xl border border-slate-100 py-1 z-20 animate-in fade-in zoom-in-95">
                {[
                  { key: "name", label: "Nom" },
                  { key: "power", label: "Puissance" },
                  { key: "samples", label: "Fiabilité" },
                  { key: "cost", label: "Coût" },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    onClick={() => {
                      handleSortChange(opt.key as SortKey);
                      setIsSortMenuOpen(false);
                    }}
                    className={`w-full px-4 py-2 text-sm text-left flex items-center justify-between hover:bg-slate-50 ${sortConfig.key === opt.key ? "text-blue-600 font-semibold" : "text-slate-600"}`}
                  >
                    {opt.label}
                    <SortIcon active={sortConfig.key === opt.key} direction={sortConfig.direction} />
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={() => setIsFilterMenuOpen(!isFilterMenuOpen)}
            className={`md:hidden flex items-center gap-2 px-3 py-2 rounded-xl font-medium transition-colors ${isFilterMenuOpen || hasActiveFilters ? "bg-blue-600 text-white shadow-lg shadow-blue-200" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}
          >
            <ListFilter className="w-4 h-4" />
            <span className="hidden sm:inline">Filtrer</span>
            {hasActiveFilters && <span className="bg-white/20 px-1.5 py-0.5 rounded text-xs font-bold">{Object.keys(filters).length}</span>}
            <ChevronDown className={`w-3 h-3 transition-transform ${isFilterMenuOpen ? "rotate-180" : ""}`} />
          </button>
          <button
            onClick={() => openModal()}
            className="flex gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl shadow-lg hover:bg-blue-700 font-medium ml-auto md:ml-0"
          >
            <Plus className="w-5 h-5" /> <span className="hidden sm:inline">Nouveau</span>
          </button>
        </div>
      </div>

      {/* CONTENT WRAPPER */}
      <div className="space-y-6">
        {/* FILTER PANEL */}
        <div className={`${isFilterMenuOpen ? "block" : "hidden"} md:block`}>
          <NetworkFilterPanel
            filters={filters}
            onUpdate={handleFilterUpdate}
            onClear={clearAllFilters}
            uniqueNames={uniqueNames}
            uniquePowers={uniquePowers}
            resultCount={filteredNetworks.length}
            hasActiveFilters={hasActiveFilters}
          />
        </div>

        {/* ACTIVE FILTERS SUMMARY */}
        {!isFilterMenuOpen && hasActiveFilters && (
          <div className="md:hidden bg-blue-50 border border-blue-100 rounded-xl p-3 flex items-center justify-between animate-in zoom-in-95">
            <div className="flex items-center gap-3">
              <div className="bg-blue-100 p-1.5 rounded-lg text-blue-600">
                <Filter className="w-4 h-4" />
              </div>
              <div className="flex flex-wrap gap-2">
                {filters.name && <span className="text-xs px-2 py-0.5 bg-white border border-blue-200 rounded text-blue-700 font-medium">{filters.name}</span>}
                {filters.charger_type && (
                  <span className="text-xs px-2 py-0.5 bg-white border border-blue-200 rounded text-blue-700 font-medium">{filters.charger_type}</span>
                )}
                {filters.power_kw && (
                  <span className="text-xs px-2 py-0.5 bg-white border border-blue-200 rounded text-blue-700 font-medium">{filters.power_kw} kW</span>
                )}
              </div>
            </div>
            <button
              onClick={clearAllFilters}
              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
              title="Tout effacer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* CARD GRID VIEW */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sortedNetworks.length === 0 ? (
            <div className="col-span-full text-center py-16 text-slate-400 bg-white rounded-xl border border-dashed border-slate-200">Aucun réseau trouvé.</div>
          ) : (
            sortedNetworks.map((network) => (
              <NetworkCard
                key={network.id}
                network={network}
                onClick={() => openModal(network)}
                onDuplicate={(e) => handleDuplicateRequest(e, network)}
                onDelete={(e) => handleDeleteRequest(e, network)}
              />
            ))
          )}
        </div>
      </div>

      {/* MODALS & HIDDEN ELEMENTS */}
      <ConfirmModal
        isOpen={!!networkToDelete}
        onClose={() => setNetworkToDelete(null)}
        onConfirm={confirmDelete}
        title="Supprimer ce réseau ?"
        message="Action irréversible. Supprime aussi les estimations."
        confirmLabel="Supprimer"
        isLoading={actionLoading}
        variant="danger"
      />

      {/* Import Confirmation Modal */}
      <ConfirmModal
        isOpen={!!importNetworkId}
        onClose={() => setImportNetworkId(null)}
        onConfirm={confirmImport}
        title="Importer les règles ?"
        message={`Attention, cela va écraser TOUTES les règles tarifaires actuelles de ce formulaire par celles du réseau "${networks.find((n) => n.id === importNetworkId)?.name}".`}
        confirmLabel="Écraser et Importer"
        variant="danger"
      />

      {/* Alert Modal */}
      <ConfirmModal
        isOpen={!!alertMessage}
        onClose={() => setAlertMessage(null)}
        onConfirm={() => setAlertMessage(null)}
        title="Information"
        message={alertMessage}
        confirmLabel="Compris"
        cancelLabel={null}
        variant="danger"
      />

      {/* EDIT MODAL */}
      <NetworkEditModal
        isOpen={isModalOpen}
        onClose={closeModal}
        onSubmit={handleSubmitNetwork}
        editNetworkId={editNetworkId}
        networkForm={networkForm}
        setNetworkForm={setNetworkForm}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        actionLoading={actionLoading}
        networks={networks}
        linkedSessions={linkedSessions}
        allSessions={sessions}
        batteryCapacityKwh={batteryCapacityKwh}
        onImportRequest={handleImportRequest}
        onGoToHistory={handleGoToHistory}
        onClearProfile={handleClearProfile}
        globalPaymentMethods={globalPaymentMethods}
        networkPaymentHistory={networkPaymentHistory}
      />

      {actionLoading && (
        <div className="fixed inset-0 bg-white/50 backdrop-blur-sm z-[60] flex items-center justify-center">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
        </div>
      )}

      <datalist id="all-payment-methods">
        {globalPaymentMethods.map((pm) => (
          <option key={pm} value={pm} />
        ))}
      </datalist>
    </div>
  );
};
