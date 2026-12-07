import React, { useState, useEffect, useMemo } from "react";

// Third-party
import { Loader2 } from "lucide-react";

// UI - Top level components
import { Layout } from "./components/Layout";

// Smaller UI pieces
import { ToastContainer } from "./components/ui/ToastContainer";
import { LoginView } from "./components/Auth/LoginView";
import { UnauthorizedView } from "./components/Auth/UnauthorizedView";

// Services
import { SessionService } from "./services/sessionService";
import { NetworkService } from "./services/networkService";
import { SettingsService } from "./services/settingsService";
import { syncNetworkCalibration } from "./services/networkCalibration";
import { logger } from "./services/logger";
import { normalizeText } from "./services/normalize";
import { isSuggestedPaymentMethod } from "./services/suggestionFilters";

// Types
import { ComputedSessionStats, GlobalStats, ChargingSession, ChargingNetwork, UserSettings, SessionFilters, Subscription } from "./types";

// Hooks
import { useAuth } from "./hooks/useAuth";
import { useAuthorization } from "./hooks/useAuthorization";
import { useToast } from "./hooks/useToast";
import { SubscriptionService } from "./services/subscriptionService";

// SessionFilters est désormais défini dans types.ts
export const DRAFT_KEY = "ev_tracker_draft_session";

const Dashboard = React.lazy(() => import("./components/Dashboard").then(({ Dashboard }) => ({ default: Dashboard })));
const SessionList = React.lazy(() => import("./components/SessionList").then(({ SessionList }) => ({ default: SessionList })));
const AddSessionModal = React.lazy(() => import("./components/AddSessionForm").then(({ AddSessionModal }) => ({ default: AddSessionModal })));
const NetworkManager = React.lazy(() => import("./components/NetworkManager").then(({ NetworkManager }) => ({ default: NetworkManager })));
const EstimationCalculator = React.lazy(() =>
  import("./components/EstimationCalculator").then(({ EstimationCalculator }) => ({ default: EstimationCalculator }))
);
const ChargingSettings = React.lazy(() => import("./components/ChargingSettings").then(({ ChargingSettings }) => ({ default: ChargingSettings })));

const ViewLoader: React.FC = () => (
  <div className="flex min-h-64 items-center justify-center">
    <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
  </div>
);

const App: React.FC = () => {
  const [currentView, setCurrentView] = useState<"dashboard" | "list" | "networks" | "estimation" | "settings">("dashboard");
  const [sessions, setSessions] = useState<ComputedSessionStats[]>([]);
  const [savedNetworks, setSavedNetworks] = useState<ChargingNetwork[]>([]);
  const [userSettings, setUserSettings] = useState<UserSettings | null>(null);
  const [stats, setStats] = useState<GlobalStats | null>(null);
  const [loading, setLoading] = useState(true);

  // Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Draft State
  const [hasActiveDraft, setHasActiveDraft] = useState(false);

  // State to hold the session being edited
  const [sessionToEdit, setSessionToEdit] = useState<ChargingSession | null>(null);
  // State to hold the session being duplicated (pre-filled but new)
  const [sessionToDuplicate, setSessionToDuplicate] = useState<Partial<ChargingSession> | null>(null);

  // State for session list filtering
  const [sessionFilters, setSessionFilters] = useState<SessionFilters>({});

  // NEW: State to trigger network edit modal from other views
  const [networkContext, setNetworkContext] = useState<{
    editId: string | null;
    filterNetworkName: string | null;
  }>({ editId: null, filterNetworkName: null });

  // NEW: State to trigger estimation with a specific network AND CARD pre-selected
  const [estimationContext, setEstimationContext] = useState<{
    chargingNetworkId: string | null;
    card: string | null;
    time: string | null;
    startPct: number | null;
    endPct: number | null;
  } | null>(null);

  const [savedSubscriptions, setSavedSubscriptions] = useState<Subscription[]>([]);

  // Toasts — notifications légères non bloquantes
  const { toasts, toast, dismiss } = useToast();

  // 1. Authentification & Configuration
  const { session, loading: authLoading, signInWithGoogle, signOut, error: authError } = useAuth();

  // 2. Autorisation (whitelist)
  const { isAuthorized, loading: authzLoading } = useAuthorization(session);

  const loadData = React.useCallback(async () => {
    // Note: We don't set loading(true) here to avoid flashing the global loader on refresh
    // Only initial load sets global loading
    try {
      // Données centrales : réseaux, réglages et abonnements, puis sessions (enrichies avec les réglages)
      const [networkData, settingsData, subscriptionData] = await Promise.all([
        NetworkService.getNetworks(),
        SettingsService.getSettings(),
        SubscriptionService.getAll(),
      ]);
      const sessionData = await SessionService.getSessions(settingsData);

      setSessions(sessionData);
      setSavedNetworks(networkData);
      setUserSettings(settingsData);
      setStats(SessionService.getStats(sessionData));
      setSavedSubscriptions(subscriptionData);

      // Check draft
      checkForDraft();
    } catch (error) {
      logger.error("Failed to load data", error);
      toast.error("Impossible de charger vos données. Vérifiez votre connexion puis rechargez la page.");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const checkForDraft = () => {
    const draft = localStorage.getItem(DRAFT_KEY);
    if (draft) {
      try {
        const parsed = JSON.parse(draft);
        // Basic validation: consider draft active if it contains any meaningful value
        const hasMeaningfulValue = Object.values(parsed).some((v) => {
          if (v === null || v === undefined) return false;
          if (typeof v === "string") return v.trim() !== "";
          if (typeof v === "number") return !isNaN(v) && v !== 0;
          if (typeof v === "boolean") return v === true;
          // For objects/arrays, consider non-empty as meaningful
          if (Array.isArray(v)) return v.length > 0;
          if (typeof v === "object") return Object.keys(v).length > 0;
          return false;
        });

        if (hasMeaningfulValue) {
          setHasActiveDraft(true);
          return;
        }
      } catch (error) {
        logger.warn("Failed to parse draft", error);
      }
    }
    setHasActiveDraft(false);
  };

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handlers for session operations (add, edit, delete)
  const handleSaveSession = async (sessionData: Omit<ChargingSession, "id">): Promise<string | null> => {
    if (!userSettings) {
      // Les réglages sont nécessaires au calcul de la session (batterie, consommation)
      const error = new Error("User settings not loaded");
      logger.error("Cannot save session without user settings", error);
      toast.error("Impossible d'enregistrer la session : les paramètres ne sont pas chargés. Rechargez la page.");
      throw error;
    }
    try {
      if (sessionToEdit) {
        await SessionService.updateSession(sessionToEdit.id, sessionData, userSettings);
        toast.success("Session mise à jour.");
        await loadData();
        return null;
      } else {
        const newId = await SessionService.addSession(sessionData, userSettings);
        toast.success("Session ajoutée.");
        if (newId) SessionService.syncSessionFuelPrice(newId).catch((e) => logger.error("Sync fuel price failed", e));
        syncNetworkCalibration(userSettings).catch((e) => logger.error("Sync network calibration failed", e));
        await loadData();
        return newId;
      }
    } catch (error) {
      logger.error("Error saving session", error);
      toast.error("Une erreur est survenue lors de la sauvegarde de la session.");
      throw error;
    }
  };

  const handleDeleteSession = async (id: string) => {
    try {
      await SessionService.deleteSession(id);
      toast.success("Session supprimée.");
      if (userSettings) {
        syncNetworkCalibration(userSettings).catch((e) => logger.error("Sync network calibration failed", e));
      }
      await loadData();
    } catch (error) {
      logger.error("Error deleting session", error);
      toast.error("Une erreur est survenue lors de la suppression de la session.");
    }
  };

  const openAddModal = () => {
    setSessionToEdit(null);
    setSessionToDuplicate(null);
    setIsAddModalOpen(true);
  };

  const handleEditRequest = (session: ChargingSession) => {
    setSessionToEdit(session);
    setSessionToDuplicate(null);
    setIsAddModalOpen(true);
  };

  const handleDuplicateRequest = (session: ChargingSession) => {
    // Copy data but remove ID to treat as new
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { id, ...data } = session;
    setSessionToDuplicate(data);
    setSessionToEdit(null);
    setIsAddModalOpen(true);
  };

  const handleNavigate = (view: typeof currentView) => {
    // Clear filters if navigating away from list (optional, but cleaner UX)
    if (view !== "list") {
      setSessionFilters({});
    }
    // Clear network filters if navigating away from networks
    if (view !== "networks") setNetworkContext({ editId: null, filterNetworkName: null });

    // Clear estimation context if navigating away from estimation
    if (view !== "estimation") setEstimationContext(null);

    setCurrentView(view);
  };

  // Handler to jump to history with specific filters
  const handleViewHistoryWithFilters = (filters: SessionFilters) => {
    setSessionFilters(filters);
    setCurrentView("list");
  };

  // Handler to jump to Network Manager and open specific network config
  const handleManageNetwork = (networkId: string) => {
    setNetworkContext({ editId: networkId, filterNetworkName: null });
    setCurrentView("networks");
  };

  // Handler to jump to Network Manager and FILTER by network name
  const handleFilterByNetworkName = (networkName: string) => {
    setNetworkContext({ editId: null, filterNetworkName: networkName });
    setCurrentView("networks");
  };

  // Handler to jump to Estimation Calculator with a pre-selected network AND card AND time
  const handleEstimateNetwork = (chargingNetworkId: string, card?: string, time?: string) => {
    setEstimationContext({ chargingNetworkId, card: card ?? null, time: time ?? null, startPct: null, endPct: null });
    setCurrentView("estimation");
  };

  // Handler to jump to Estimation Calculator initialized with SESSION values
  const handleEstimateSession = (session: ComputedSessionStats) => {
    const netId = session.chargingNetworkId ?? null;
    const date = new Date(session.startTime);
    const timeStr = `${date.getHours().toString().padStart(2, "0")}:${date.getMinutes().toString().padStart(2, "0")}`;
    setEstimationContext({
      chargingNetworkId: netId,
      card: session.paymentCard,
      time: timeStr,
      startPct: session.startBatteryPercent,
      endPct: session.endBatteryPercent,
    });
    setCurrentView("estimation");
  };

  // Handler to update filters manually from the list
  const handleFilterUpdate = (newFilters: SessionFilters) => {
    setSessionFilters((prev) => {
      const updated = { ...prev, ...newFilters };
      // Clean up undefined/empty keys to ensure Object.keys().length is accurate in UI
      (Object.keys(updated) as Array<keyof SessionFilters>).forEach((key) => {
        if (updated[key] === undefined || updated[key] === "") {
          delete updated[key];
        }
      });
      return updated;
    });
  };

  // Handler for child components to trigger a global refresh
  const handleRefreshData = async () => {
    await loadData();
  };

  // Handle modal close to refresh draft state in UI
  const handleModalClose = () => {
    setIsAddModalOpen(false);
    checkForDraft();
  };

  // Extract unique locations for autocomplete, sorted alphabetically
  const uniqueLocations = useMemo(() => Array.from(new Set(sessions.map((s) => s.location))).sort(), [sessions]);
  // Payment Methods: Extract from History & subscriptions, unique & sorted
  const uniquePaymentMethods = useMemo(() => {
    const fromSessions = sessions.map((s) => s.paymentCard).filter(isSuggestedPaymentMethod);
    const fromSubscriptions = savedSubscriptions.map((s) => s.paymentCard).filter(isSuggestedPaymentMethod);

    // Comptage des utilisations par carte (insensible à la casse)
    const usageCount = new Map<string, number>();
    for (const card of fromSessions) {
      const key = normalizeText(card);
      usageCount.set(key, (usageCount.get(key) ?? 0) + 1);
    }

    return Array.from(new Set([...fromSessions, ...fromSubscriptions])).sort((a, b) => {
      const countDiff = (usageCount.get(normalizeText(b)) ?? 0) - (usageCount.get(normalizeText(a)) ?? 0);
      if (countDiff !== 0) return countDiff;
      return a.localeCompare(b, undefined, { sensitivity: "base" });
    });
  }, [sessions, savedSubscriptions]);

  if (loading && !stats) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-10 h-10 text-blue-600 animate-spin" />
          <p className="text-slate-500 font-medium">Chargement de vos données...</p>
        </div>
      </div>
    );
  }

  // 2. Chargement de l'Auth
  if (authLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 text-slate-400 gap-4">
        <Loader2 size={48} className="animate-spin text-indigo-600" />
        <p className="text-sm font-medium animate-pulse">Vérification de l'identité...</p>
      </div>
    );
  }

  // 3. Non connecté -> Login Screen
  if (!session) {
    return <LoginView onLogin={signInWithGoogle} loading={authLoading} error={authError} />;
  }

  // 4. Vérification autorisation (whitelist)
  if (authzLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 text-slate-400 gap-4">
        <Loader2 size={48} className="animate-spin text-indigo-600" />
        <p className="text-sm font-medium animate-pulse">Vérification des autorisations...</p>
      </div>
    );
  }

  // 5. Non autorisé -> Accès refusé
  if (isAuthorized === false) {
    return <UnauthorizedView userEmail={session.user.email} onLogout={signOut} />;
  }

  return (
    <Layout currentView={currentView} onNavigate={handleNavigate} onAddSession={openAddModal}>
      <React.Suspense fallback={<ViewLoader />}>
        {isAddModalOpen && (
          <AddSessionModal
            isOpen={isAddModalOpen}
            onClose={handleModalClose}
            initialData={sessionToEdit}
            defaultValues={sessionToDuplicate}
            sessions={sessions}
            existingLocations={uniqueLocations}
            networks={savedNetworks}
            existingPaymentMethods={uniquePaymentMethods}
            onSubmit={handleSaveSession}
            onRefresh={loadData}
            onImportFailure={toast.warning}
          />
        )}

        {currentView === "dashboard" && stats && userSettings && (
          <Dashboard
            stats={stats}
            settings={userSettings}
            recentSessions={sessions}
            networks={savedNetworks}
            subscriptions={savedSubscriptions}
            onAddSession={openAddModal}
            onViewHistory={handleViewHistoryWithFilters}
            onEditSession={handleEditRequest}
            onDeleteSession={handleDeleteSession}
            onRefresh={loadData}
            hasActiveDraft={hasActiveDraft}
            onFilterByNetworkName={handleFilterByNetworkName}
            onEstimateNetwork={handleEstimateNetwork}
            onEstimateSession={handleEstimateSession}
          />
        )}
        {currentView === "list" && (
          <SessionList
            sessions={sessions}
            networks={savedNetworks}
            subscriptions={savedSubscriptions}
            batteryCapacityKwh={userSettings?.batteryCapacityKwh}
            onEdit={handleEditRequest}
            onDuplicate={handleDuplicateRequest}
            onDelete={handleDeleteSession}
            onAddSession={openAddModal}
            filters={sessionFilters}
            onFilterChange={handleFilterUpdate}
            onClearFilters={() => setSessionFilters({})}
            onRefresh={loadData}
            onEstimateSession={handleEstimateSession}
          />
        )}
        {currentView === "networks" && userSettings && (
          <NetworkManager
            networks={savedNetworks}
            sessions={sessions}
            subscriptions={savedSubscriptions}
            batteryCapacityKwh={userSettings.batteryCapacityKwh}
            onRefresh={handleRefreshData}
            onViewHistory={handleViewHistoryWithFilters}
            networkToEditId={networkContext.editId}
            onClearNetworkToEdit={() => setNetworkContext((prev) => ({ ...prev, editId: null }))}
            initialNetworkNameFilter={networkContext.filterNetworkName}
            onClearFilter={() => setNetworkContext((prev) => ({ ...prev, filterNetworkName: null }))}
            toast={toast}
          />
        )}
        {currentView === "estimation" && userSettings && (
          <EstimationCalculator
            networks={savedNetworks}
            settings={userSettings}
            sessions={sessions}
            onManageNetwork={handleManageNetwork}
            initialChargingNetworkId={estimationContext?.chargingNetworkId ?? null}
            initialPaymentCard={estimationContext?.card ?? null}
            initialStartTime={estimationContext?.time ?? null}
            initialStartPercent={estimationContext?.startPct ?? null}
            initialEndPercent={estimationContext?.endPct ?? null}
          />
        )}
        {currentView === "settings" && userSettings && <ChargingSettings settings={userSettings} onRefresh={handleRefreshData} />}
      </React.Suspense>

      {/* TOASTS */}
      <ToastContainer toasts={toasts} onDismiss={dismiss} />
    </Layout>
  );
};

export default App;
