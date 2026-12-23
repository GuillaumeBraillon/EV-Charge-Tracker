import React, { useState, useEffect, useMemo } from "react";

// Third-party
import { Loader2 } from "lucide-react";

// UI - Top level components
import { Layout } from "./components/Layout";

// Smaller UI pieces
import { ToastContainer } from "./components/ui/ToastContainer";
import { ErrorView } from "./components/ui/ErrorView";
import { FullScreenLoader } from "./components/ui/FullScreenLoader";
import { LoginView } from "./components/Auth/LoginView";
import { UnauthorizedView } from "./components/Auth/UnauthorizedView";

// Services
import { SessionService } from "./services/sessionService";
import { NetworkService } from "./services/networkService";
import { SettingsService } from "./services/settingsService";
import { syncNetworkCalibration } from "./services/networkCalibration";
import { hasMeaningfulSessionDraft } from "./services/sessionDraft";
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
  // null tant que les données n'ont pas été chargées
  const [loadedSessions, setSessions] = useState<ComputedSessionStats[] | null>(null);
  const [savedNetworks, setSavedNetworks] = useState<ChargingNetwork[]>([]);
  const [userSettings, setUserSettings] = useState<UserSettings | null>(null);
  const sessions = useMemo(() => loadedSessions ?? [], [loadedSessions]);
  const stats = useMemo<GlobalStats | null>(() => (loadedSessions ? SessionService.getStats(loadedSessions) : null), [loadedSessions]);
  const [loadFailed, setLoadFailed] = useState(false);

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
  const { isAuthorized, loading: authzLoading, error: authzError, retry: retryAuthorization } = useAuthorization(session);

  const checkForDraft = () => setHasActiveDraft(hasMeaningfulSessionDraft());

  const loadData = React.useCallback(async () => {
    try {
      setLoadFailed(false);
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
      setSavedSubscriptions(subscriptionData);

      // Check draft
      checkForDraft();
    } catch (error) {
      logger.error("Failed to load data", error);
      setLoadFailed(true);
      toast.error("Impossible de charger vos données. Vérifiez votre connexion puis réessayez.");
    }
  }, [toast]);

  // Les données ne sont lues qu'une fois l'accès vérifié (la RLS renverrait des listes vides)
  useEffect(() => {
    if (isAuthorized) loadData();
  }, [isAuthorized, loadData]);

  /** Réglages enregistrés depuis la page Paramètres : on recalcule les statistiques sans relire la base. */
  const handleSettingsSaved = React.useCallback((saved: UserSettings) => {
    setUserSettings(saved);
    setSessions((current) => (current ? SessionService.recomputeSessions(current, saved) : current));
  }, []);

  // Recalculs lancés après l'affichage du résultat, puis rechargement pour en montrer l'effet
  const runBackgroundSyncs = async (tasks: Array<Promise<unknown>>) => {
    const results = await Promise.allSettled(tasks);
    for (const result of results) {
      if (result.status === "rejected") logger.error("Background sync failed", result.reason);
    }
    await loadData();
  };

  const warnIfNotSynced = (synced: boolean) => {
    if (!synced) toast.warning("Modification enregistrée, mais certains recalculs (consommation, abonnement) ont échoué. Elle n'est pas à refaire.");
  };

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
      const result = sessionToEdit
        ? await SessionService.updateSession(sessionToEdit.id, sessionData, userSettings)
        : await SessionService.addSession(sessionData, userSettings);
      toast.success(sessionToEdit ? "Session mise à jour." : "Session ajoutée.");
      warnIfNotSynced(result.synced);
      await loadData();

      const backgroundTasks: Array<Promise<unknown>> = [syncNetworkCalibration(userSettings)];
      if (result.needsFuelPrice) backgroundTasks.push(SessionService.syncSessionFuelPrice(result.id));
      void runBackgroundSyncs(backgroundTasks);
      return sessionToEdit ? null : result.id;
    } catch (error) {
      logger.error("Error saving session", error);
      toast.error("Une erreur est survenue lors de la sauvegarde de la session.");
      throw error;
    }
  };

  const handleDeleteSession = async (id: string) => {
    try {
      const { synced } = await SessionService.deleteSession(id);
      toast.success("Session supprimée.");
      warnIfNotSynced(synced);
      await loadData();
      if (userSettings) void runBackgroundSyncs([syncNetworkCalibration(userSettings)]);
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
    const { id: _id, ...data } = session;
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

  const handleSignOut = async () => {
    if (!(await signOut())) toast.error("La déconnexion a échoué. Réessayez.");
  };

  if (authLoading) return <FullScreenLoader message="Vérification de l'identité..." />;

  // Non connecté -> Login Screen
  if (!session) {
    return <LoginView onLogin={signInWithGoogle} loading={authLoading} error={authError} />;
  }

  // Vérification impossible (panne réseau) : ce n'est pas un refus d'accès
  if (authzError) {
    return (
      <ErrorView
        title="Vérification impossible"
        message="Vos autorisations n'ont pas pu être vérifiées. Contrôlez votre connexion, puis réessayez."
        onRetry={retryAuthorization}
        onLogout={handleSignOut}
      />
    );
  }

  if (authzLoading || isAuthorized === null) return <FullScreenLoader message="Vérification des autorisations..." />;

  // Non autorisé -> Accès refusé
  if (!isAuthorized) {
    return <UnauthorizedView userEmail={session.user.email} onLogout={handleSignOut} />;
  }

  if (!stats) {
    return loadFailed ? (
      <ErrorView
        title="Chargement impossible"
        message="Vos données n'ont pas pu être chargées. Contrôlez votre connexion, puis réessayez."
        onRetry={loadData}
        onLogout={handleSignOut}
      />
    ) : (
      <FullScreenLoader message="Chargement de vos données..." />
    );
  }

  return (
    <Layout currentView={currentView} onNavigate={handleNavigate} onAddSession={openAddModal} userEmail={session.user.email} onSignOut={handleSignOut}>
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

        {currentView === "dashboard" && userSettings && (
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
        {currentView === "settings" && userSettings && (
          <ChargingSettings settings={userSettings} onRefresh={handleRefreshData} onSaved={handleSettingsSaved} onSaveError={toast.error} />
        )}
      </React.Suspense>

      {/* TOASTS */}
      <ToastContainer toasts={toasts} onDismiss={dismiss} />
    </Layout>
  );
};

export default App;
