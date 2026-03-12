import React, { useState, useEffect, useMemo, useCallback } from "react";
import { ChargingNetwork, ComputedSessionStats } from "../types";
import { NetworkService } from "../services/networkService";
import { ConfirmModal } from "./ConfirmModal";
import { Plus, Save, Loader2, ArrowUpDown, ArrowUp, ArrowDown, X, ListFilter, ChevronDown, Filter } from "lucide-react";
import { logger } from "../services/logger";
import { ToastActions } from "../hooks/useToast";

// New Components Import
import { NetworkCard } from "./networks/NetworkCard";
import { NetworkFilterPanel } from "./networks/NetworkFilterPanel";
import { NetworkStatsTab } from "./networks/form/NetworkStatsTab";
import { NetworkConfigTab } from "./networks/form/NetworkConfigTab";

interface NetworkManagerProps {
  networks: ChargingNetwork[];
  // settings prop removed as unused
  sessions: ComputedSessionStats[];
  onRefresh: () => Promise<void>;
  onViewHistory?: (filters: { network?: string; charger_type?: "AC" | "DC"; power_kw?: number }) => void;
  networkToEditId?: string | null;
  onClearNetworkToEdit?: () => void;
  initialFilterName?: string | null;
  onClearFilter?: () => void;
  toast?: ToastActions;
}

type SortKey = "name" | "power" | "samples" | "cost";
type SortDirection = "asc" | "desc";

export const NetworkManager: React.FC<NetworkManagerProps> = ({
  networks,
  sessions,
  onRefresh,
  onViewHistory,
  networkToEditId,
  onClearNetworkToEdit,
  initialFilterName,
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
  const [filters, setFilters] = useState<{ name?: string; charger_type?: "AC" | "DC"; power_kw?: number }>({});
  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false);

  // --- SORTING STATE ---
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
  const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: SortDirection }>({ key: "name", direction: "asc" });

  // --- MODAL & FORM STATE ---
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editNetworkId, setEditNetworkId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"config" | "stats">("config");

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
        if (!s.network) return;
        if (!netMap[s.network]) netMap[s.network] = new Set();
        if (s.paymentCard && s.paymentCard.trim() !== "") {
          netMap[s.network].add(s.paymentCard);
        }
      });
      const netHistory: Record<string, string[]> = {};
      Object.keys(netMap).forEach((k) => {
        netHistory[k] = Array.from(netMap[k]).sort();
      });
      setNetworkPaymentHistory(netHistory);
    }
  }, [sessions]);

  const openModal = useCallback(
    (network?: ChargingNetwork) => {
      if (network) {
        setNetworkForm({ ...initialNetworkForm, ...network, pricing_rules: network.pricing_rules || [] });
        setEditNetworkId(network.id);
        setActiveTab("stats");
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
    if (initialFilterName) {
      setFilters((prev) => ({ ...prev, name: initialFilterName }));
    }
  }, [initialFilterName]);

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
      if (err.code === "23505") {
        if (err.message?.includes("pkey")) msg = "Erreur technique : Tentative de duplication d'ID interne.";
        else msg = "Impossible de créer ce réseau : Un réseau avec ce nom existe déjà.";
      } else if (err.message) {
        msg = `Erreur : ${err.message}`;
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

  const handleDeleteRequest = (e: React.MouseEvent, network: ChargingNetwork) => {
    e.stopPropagation();
    setNetworkToDelete(network);
  };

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
      const msg = err.message ?? "Erreur lors de la suppression.";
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

  const handleFilterUpdate = (key: string, value: string | number | undefined) => {
    if (value === "" || value === undefined) {
      const newF = { ...filters };
      delete newF[key];
      setFilters(newF);
    } else {
      setFilters((prev) => ({ ...prev, [key]: value }));
    }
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
  const getLinkedSessions = () => {
    if (!networkForm.name) return [];
    const targetName = networkForm.name.trim().toLowerCase();
    const targetType = networkForm.charger_type;
    const targetPower = networkForm.power_kw;
    return sessions.filter((s) => {
      const sName = (s.network || "").trim().toLowerCase();
      if (sName !== targetName) return false;
      if (s.chargerType !== targetType) return false;
      if (Math.abs(s.powerKw - targetPower) > 1) return false;
      return true;
    });
  };

  const handleGoToHistory = () => {
    if (onViewHistory) {
      onViewHistory({ network: networkForm.name, chargerType: networkForm.charger_type, powerKw: networkForm.power_kw });
    }
  };

  const tabButtonClass = (isActive: boolean) =>
    `flex-1 py-3 text-sm font-medium border-b-2 transition-colors ${isActive ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"}`;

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
            className={`flex items-center gap-2 px-3 py-2 rounded-xl font-medium transition-colors ${isFilterMenuOpen || hasActiveFilters ? "bg-blue-600 text-white shadow-lg shadow-blue-200" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}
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
        {isFilterMenuOpen && (
          <NetworkFilterPanel
            filters={filters}
            onUpdate={handleFilterUpdate}
            onClose={() => setIsFilterMenuOpen(false)}
            onClear={clearAllFilters}
            uniqueNames={uniqueNames}
            uniquePowers={uniquePowers}
            resultCount={filteredNetworks.length}
            hasActiveFilters={hasActiveFilters}
          />
        )}

        {/* ACTIVE FILTERS SUMMARY */}
        {!isFilterMenuOpen && hasActiveFilters && (
          <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 flex items-center justify-between animate-in zoom-in-95">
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
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-3xl max-h-[90vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-white">
              <div>
                <h3 className="text-lg font-bold text-slate-800">
                  {editNetworkId ? `${networkForm.name} - ${networkForm.charger_type} - ${networkForm.power_kw} kW` : "Nouveau réseau"}
                </h3>
                <p className="text-xs text-slate-400">{editNetworkId ? "Modification des paramètres et règles" : "Définition des règles et paramètres"}</p>
              </div>
              <button onClick={closeModal} className="p-2 bg-slate-50 rounded-full hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex bg-slate-50/50 border-b border-slate-100 px-6">
              <button type="button" onClick={() => setActiveTab("stats")} className={tabButtonClass(activeTab === "stats")}>
                Analyse & Calibration
              </button>
              <button type="button" onClick={() => setActiveTab("config")} className={tabButtonClass(activeTab === "config")}>
                Configuration
              </button>
            </div>

            {/* Modal Content - Scrollable */}
            <div className="flex-1 overflow-y-auto p-6 bg-slate-50/30">
              <form id="networkForm" onSubmit={handleSubmitNetwork} className="h-full">
                {activeTab === "stats" && <NetworkStatsTab networkForm={networkForm} linkedSessions={getLinkedSessions()} onGoToHistory={handleGoToHistory} />}

                {activeTab === "config" && (
                  <NetworkConfigTab
                    networkForm={networkForm}
                    setNetworkForm={setNetworkForm}
                    networks={networks}
                    onImportRequest={handleImportRequest}
                    globalPaymentMethods={globalPaymentMethods}
                    networkPaymentHistory={networkPaymentHistory}
                  />
                )}
              </form>
            </div>

            {/* Modal Footer */}
            {activeTab === "config" && (
              <div className="p-4 border-t border-slate-100 bg-white flex justify-end gap-3">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-5 py-2.5 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 font-semibold text-slate-700 text-sm transition-colors"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  form="networkForm"
                  disabled={actionLoading}
                  className="px-5 py-2.5 bg-blue-600 text-white rounded-xl shadow-lg shadow-blue-600/20 hover:bg-blue-700 font-bold flex items-center gap-2 text-sm transition-colors"
                >
                  <Save className="w-4 h-4" />
                  {editNetworkId ? "Mettre à jour" : "Enregistrer"}
                </button>
              </div>
            )}
            {activeTab === "stats" && (
              <div className="p-4 border-t border-slate-100 bg-white flex justify-end gap-3">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-5 py-2.5 bg-slate-100 text-slate-700 rounded-xl hover:bg-slate-200 font-medium text-sm transition-colors"
                >
                  Fermer
                </button>
              </div>
            )}
          </div>
        </div>
      )}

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
