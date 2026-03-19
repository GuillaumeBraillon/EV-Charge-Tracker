import React, { useState, useEffect } from "react";

// Third-party
import { Loader2 } from "lucide-react";

// UI - Top level components
import { Layout } from "./components/Layout";
import { Dashboard } from "./components/Dashboard";
import { SessionList } from "./components/SessionList";
import { AddSessionModal } from "./components/AddSessionForm";
import { NetworkManager } from "./components/NetworkManager";
import { EstimationCalculator } from "./components/EstimationCalculator";
import { ChargingSettings } from "./components/ChargingSettings";

// Smaller UI pieces
import { ConfirmModal } from "./components/ConfirmModal";
import { ToastContainer } from "./components/ui/ToastContainer";
import { LoginView } from "./components/Auth/LoginView";
import { UnauthorizedView } from "./components/Auth/UnauthorizedView";

// Services
import { SessionService } from "./services/sessionService";
import { NetworkService } from "./services/networkService";
import { SettingsService } from "./services/settingsService";
import { logger } from "./services/logger";

// Types
import { ComputedSessionStats, GlobalStats, ChargingSession, ChargingNetwork, UserSettings, SessionFilters } from "./types";

// Hooks
import { useAuth } from "./hooks/useAuth";
import { useAuthorization } from "./hooks/useAuthorization";
import { useToast } from "./hooks/useToast";

// SessionFilters est désormais défini dans types.ts
export const DRAFT_KEY = "ev_tracker_draft_session";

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
  const [networkToEditId, setNetworkToEditId] = useState<string | null>(null);

  // NEW: State to trigger network view filtering from other views (like Dashboard Top 3)
  const [networkViewFilter, setNetworkViewFilter] = useState<string | null>(null);

  // NEW: State to trigger estimation with a specific network AND CARD pre-selected
  const [estimationNetworkId, setEstimationNetworkId] = useState<string | null>(null);
  const [estimationCard, setEstimationCard] = useState<string | null>(null);
  const [estimationTime, setEstimationTime] = useState<string | null>(null);
  const [estimationStartPct, setEstimationStartPct] = useState<number | null>(null);
  const [estimationEndPct, setEstimationEndPct] = useState<number | null>(null);

  // Global Error State (modale bloquante, conservée pour les cas critiques)
  const [globalError, setGlobalError] = useState<string | null>(null);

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
      // Fetch sessions, networks AND settings centrally
      const [sessionData, networkData, settingsData] = await Promise.all([
        SessionService.getSessions(),
        NetworkService.getNetworks(),
        SettingsService.getSettings(),
      ]);

      setSessions(sessionData);
      setSavedNetworks(networkData);
      setUserSettings(settingsData);
      setStats(SessionService.getStats(sessionData));

      // Check draft
      checkForDraft();
    } catch (error) {
      logger.error("Failed to load data", error);
    } finally {
      setLoading(false);
    }
  }, []); // Empty dependency array as services are static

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

  const handleSaveSession = async (sessionData: Omit<ChargingSession, "id">) => {
    try {
      if (sessionToEdit) {
        await SessionService.updateSession(sessionToEdit.id, sessionData);
        toast.success("Session mise à jour.");
      } else {
        const newId = await SessionService.addSession(sessionData);
        toast.success("Session ajoutée.");
        // Sync du prix carburant historique en arrière-plan (sans bloquer)
        if (newId) {
          SessionService.syncSessionFuelPrice(newId)
            .then(() => loadData())
            .catch((e) => logger.error("Sync fuel price failed", e));
        }
      }
      await loadData();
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
    if (view !== "networks") {
      setNetworkViewFilter(null);
      setNetworkToEditId(null);
    }
    // Clear estimation network if navigating away
    if (view !== "estimation") {
      setEstimationNetworkId(null);
      setEstimationCard(null);
      setEstimationTime(null);
      setEstimationStartPct(null);
      setEstimationEndPct(null);
    }
    setCurrentView(view);
  };

  // Handler to jump to history with specific filters
  const handleViewHistoryWithFilters = (filters: SessionFilters) => {
    setSessionFilters(filters);
    setCurrentView("list");
  };

  // Handler to jump to Network Manager and open specific network config
  const handleManageNetwork = (networkId: string) => {
    setNetworkToEditId(networkId);
    setCurrentView("networks");
  };

  // Handler to jump to Network Manager and FILTER by network name
  const handleFilterNetworks = (networkName: string) => {
    setNetworkViewFilter(networkName);
    setCurrentView("networks");
  };

  // Handler to jump to Estimation Calculator with a pre-selected network AND card AND time
  const handleEstimateNetwork = (networkId: string, card?: string, time?: string) => {
    setEstimationNetworkId(networkId);
    // Ensure empty string is passed as empty string, not null, if that was the intent (Public)
    setEstimationCard(card !== undefined ? card : null);
    setEstimationTime(time || null);
    setCurrentView("estimation");
  };

  // Handler to jump to Estimation Calculator initialized with SESSION values
  const handleEstimateSession = (session: ComputedSessionStats) => {
    // On utilise directement networkId — pas de fuzzy match par nom
    const netId = session.networkId ?? null;
    if (!netId) {
      logger.warn("handleEstimateSession: session sans networkId", { sessionId: session.id, network: session.network });
    }
    setEstimationNetworkId(netId);
    setEstimationCard(session.paymentCard);

    const date = new Date(session.startTime);
    const timeStr = `${date.getHours().toString().padStart(2, "0")}:${date.getMinutes().toString().padStart(2, "0")}`;
    setEstimationTime(timeStr);

    setEstimationStartPct(session.percentStart);
    setEstimationEndPct(session.percentEnd);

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
  const uniqueLocations = Array.from(new Set(sessions.map((s) => s.location))).sort();

  // Payment Methods: Extract from History only
  const uniquePaymentMethods = Array.from(new Set(sessions.map((s) => s.paymentCard).filter((p) => p && p.trim() !== ""))).sort();

  // Power Levels: Extract from History only
  const uniquePowers = Array.from(new Set(sessions.map((s) => s.powerKw))).sort((a, b) => Number(a) - Number(b));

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
      <AddSessionModal
        isOpen={isAddModalOpen}
        onClose={handleModalClose}
        lastSession={sessions.length > 0 ? sessions[0] : null}
        initialData={sessionToEdit}
        defaultValues={sessionToDuplicate}
        sessions={sessions}
        existingLocations={uniqueLocations}
        networks={savedNetworks}
        existingPaymentMethods={uniquePaymentMethods}
        existingPowers={uniquePowers}
        onSubmit={handleSaveSession}
        stats={stats}
      />

      {currentView === "dashboard" && stats && userSettings && (
        <Dashboard
          stats={stats}
          settings={userSettings}
          recentSessions={sessions}
          networks={savedNetworks}
          onAddSession={openAddModal}
          onViewHistory={handleViewHistoryWithFilters}
          onEditSession={handleEditRequest}
          onDeleteSession={handleDeleteSession}
          onRefresh={loadData}
          hasActiveDraft={hasActiveDraft}
          onFilterNetworks={handleFilterNetworks}
          onEstimateNetwork={handleEstimateNetwork}
          onEstimateSession={handleEstimateSession}
        />
      )}
      {currentView === "list" && (
        <SessionList
          sessions={sessions}
          networks={savedNetworks}
          onEdit={handleEditRequest}
          onDuplicate={handleDuplicateRequest}
          onDelete={handleDeleteSession}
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
          onRefresh={handleRefreshData}
          onViewHistory={handleViewHistoryWithFilters}
          networkToEditId={networkToEditId}
          onClearNetworkToEdit={() => setNetworkToEditId(null)}
          initialFilterName={networkViewFilter}
          onClearFilter={() => setNetworkViewFilter(null)}
          toast={toast}
        />
      )}
      {currentView === "estimation" && userSettings && (
        <EstimationCalculator
          networks={savedNetworks}
          settings={userSettings}
          sessions={sessions}
          onManageNetwork={handleManageNetwork}
          initialNetworkId={estimationNetworkId}
          initialPaymentCard={estimationCard}
          initialStartTime={estimationTime}
          initialStartPercent={estimationStartPct}
          initialEndPercent={estimationEndPct}
        />
      )}
      {currentView === "settings" && userSettings && <ChargingSettings settings={userSettings} onRefresh={handleRefreshData} />}

      {/* GLOBAL ERROR MODAL (erreurs critiques bloquantes uniquement) */}
      <ConfirmModal
        isOpen={!!globalError}
        onClose={() => setGlobalError(null)}
        onConfirm={() => setGlobalError(null)}
        title="Une erreur est survenue"
        message={globalError}
        confirmLabel="OK"
        cancelLabel={null}
        variant="danger"
      />

      {/* TOASTS */}
      <ToastContainer toasts={toasts} onDismiss={dismiss} />
    </Layout>
  );
};

export default App;
