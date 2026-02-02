
import React, { useState, useEffect } from 'react';
import { Layout } from './components/Layout';
import { Dashboard } from './components/Dashboard';
import { SessionList } from './components/SessionList';
import { AddSessionModal } from './components/AddSessionForm'; // Renamed import, file handles modal now
import { NetworkManager } from './components/NetworkManager';
import { EstimationCalculator } from './components/EstimationCalculator';
import { ChargingSettings } from './components/ChargingSettings';
import { SessionService } from './services/sessionService';
import { NetworkService } from './services/networkService';
import { SettingsService } from './services/settingsService';
import { ComputedSessionStats, GlobalStats, ChargingSession, ChargingNetwork, UserSettings } from './types';
import { Loader2 } from 'lucide-react';
import { ConfirmModal } from './components/ConfirmModal';
import { useAuth } from "./hooks/useAuth";
import { useAuthorization } from "./hooks/useAuthorization";
import { LoginView } from "./components/Auth/LoginView";
import { UnauthorizedView } from "./components/Auth/UnauthorizedView";
import { logger } from "./services/logger";

// Define filter type locally or import if centralized
export interface SessionFilters {
  network?: string;
  charger_type?: 'AC' | 'DC';
  power_kw?: number;
  payment_card?: string;
}

export const DRAFT_KEY = 'ev_tracker_draft_session';

export default function App() {
  const [currentView, setCurrentView] = useState<'dashboard' | 'list' | 'networks' | 'estimation' | 'settings'>('dashboard');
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

  // Global Error State
  const [globalError, setGlobalError] = useState<string | null>(null);

    // 1. Authentification & Configuration
  const { session, loading: authLoading, signInWithGoogle, signOut, error: authError } = useAuth();

  // 2. Autorisation (whitelist)
  const { isAuthorized, loading: authzLoading } = useAuthorization(session);

  const loadData = async () => {
    // Note: We don't set loading(true) here to avoid flashing the global loader on refresh
    // Only initial load sets global loading
    try {
      // Fetch sessions, networks AND settings centrally
      const [sessionData, networkData, settingsData] = await Promise.all([
        SessionService.getSessions(),
        NetworkService.getNetworks(),
        SettingsService.getSettings()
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
  };

  const checkForDraft = () => {
      const draft = localStorage.getItem(DRAFT_KEY);
      if (draft) {
          try {
              const parsed = JSON.parse(draft);
              // Basic validation to ensure it's not an empty shell
              if (parsed.location || parsed.network) {
                  setHasActiveDraft(true);
                  return;
              }
          } catch(e) {}
      }
      setHasActiveDraft(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveSession = async (sessionData: Omit<ChargingSession, 'id'>) => {
    try {
      if (sessionToEdit) {
        await SessionService.updateSession(sessionToEdit.id, sessionData);
      } else {
        await SessionService.addSession(sessionData);
      }
      await loadData(); // This will also re-check drafts
    } catch (error) {
      logger.error("Error saving session", error);
      setGlobalError("Une erreur est survenue lors de la sauvegarde de la session.");
      throw error; // Re-throw to let form handle loading state if needed
    }
  };

  const handleDeleteSession = async (id: string) => {
    try {
      await SessionService.deleteSession(id);
      await loadData();
    } catch (error) {
      logger.error("Error deleting session", error);
      setGlobalError("Une erreur est survenue lors de la suppression de la session.");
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
      const { id, ...data } = session;
      setSessionToDuplicate(data);
      setSessionToEdit(null);
      setIsAddModalOpen(true);
  };

  const handleNavigate = (view: typeof currentView) => {
    // Clear filters if navigating away from list (optional, but cleaner UX)
    if (view !== 'list') {
        setSessionFilters({});
    }
    // Clear network filters if navigating away from networks
    if (view !== 'networks') {
        setNetworkViewFilter(null);
        setNetworkToEditId(null);
    }
    // Clear estimation network if navigating away
    if (view !== 'estimation') {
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
      setCurrentView('list');
  };

  // Handler to jump to Network Manager and open specific network config
  const handleManageNetwork = (networkId: string) => {
      setNetworkToEditId(networkId);
      setCurrentView('networks');
  };

  // Handler to jump to Network Manager and FILTER by network name
  const handleFilterNetworks = (networkName: string) => {
      setNetworkViewFilter(networkName);
      setCurrentView('networks');
  };

  // Handler to jump to Estimation Calculator with a pre-selected network AND card AND time
  const handleEstimateNetwork = (networkId: string, card?: string, time?: string) => {
      setEstimationNetworkId(networkId);
      // Ensure empty string is passed as empty string, not null, if that was the intent (Public)
      setEstimationCard(card !== undefined ? card : null);
      setEstimationTime(time || null);
      setCurrentView('estimation');
  };
  
  // Handler to jump to Estimation Calculator initialized with SESSION values
  const handleEstimateSession = (session: ComputedSessionStats) => {
      // 1. Try to find network by ID (most reliable)
      let netId = session.network_id;
      
      // 2. If no ID, try fuzzy matching (Name + Type + Power)
      if (!netId) {
          const sessionName = (session.network || '').trim().toLowerCase();
          
          const candidates = savedNetworks.filter(n => 
              n.name.trim().toLowerCase() === sessionName && 
              n.charger_type === session.charger_type
          );
          
          if (candidates.length > 0) {
              // Pick the one with closest power
              const best = candidates.sort((a,b) => Math.abs(a.power_kw - session.power_kw) - Math.abs(b.power_kw - session.power_kw))[0];
              netId = best.id;
          } else {
              // 3. Last resort: Name only
              const simpleMatch = savedNetworks.find(n => n.name.trim().toLowerCase() === sessionName);
              if (simpleMatch) netId = simpleMatch.id;
          }
      }

      setEstimationNetworkId(netId || null);
      setEstimationCard(session.payment_card);
      
      const date = new Date(session.start_time);
      const timeStr = `${date.getHours().toString().padStart(2,'0')}:${date.getMinutes().toString().padStart(2,'0')}`;
      setEstimationTime(timeStr);
      
      setEstimationStartPct(session.percent_start);
      setEstimationEndPct(session.percent_end);
      
      setCurrentView('estimation');
  };
  
  // Handler to update filters manually from the list
  const handleFilterUpdate = (newFilters: SessionFilters) => {
      setSessionFilters(prev => {
          const updated = { ...prev, ...newFilters };
          // Clean up undefined/empty keys to ensure Object.keys().length is accurate in UI
          (Object.keys(updated) as Array<keyof SessionFilters>).forEach(key => {
              if (updated[key] === undefined || updated[key] === '') {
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
  const uniqueLocations = Array.from(new Set(sessions.map(s => s.location))).sort();
  
  // Payment Methods: Extract from History only
  const uniquePaymentMethods = Array.from(new Set(
    sessions.map(s => s.payment_card).filter(p => p && p.trim() !== '')
  )).sort();

  // Power Levels: Extract from History only
  const uniquePowers = Array.from(new Set(
    sessions.map(s => s.power_kw)
  )).sort((a, b) => Number(a) - Number(b));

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
    <Layout 
        currentView={currentView} 
        onNavigate={handleNavigate}
        onAddSession={openAddModal}
    >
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
      />

      {currentView === 'dashboard' && stats && userSettings && (
        <Dashboard 
            stats={stats} 
            settings={userSettings}
            recentSessions={sessions} 
            networks={savedNetworks}
            onAddSession={openAddModal}
            onViewHistory={handleViewHistoryWithFilters}
            onEditSession={handleEditRequest}
            onDeleteSession={handleDeleteSession}
            hasActiveDraft={hasActiveDraft}
            onFilterNetworks={handleFilterNetworks}
            onEstimateNetwork={handleEstimateNetwork}
            onEstimateSession={handleEstimateSession}
        />
      )}
      {currentView === 'list' && (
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
      {currentView === 'networks' && userSettings && (
        <NetworkManager 
            networks={savedNetworks}
            settings={userSettings}
            sessions={sessions}
            onRefresh={handleRefreshData}
            onViewHistory={handleViewHistoryWithFilters}
            networkToEditId={networkToEditId}
            onClearNetworkToEdit={() => setNetworkToEditId(null)}
            initialFilterName={networkViewFilter}
            onClearFilter={() => setNetworkViewFilter(null)}
        />
      )}
      {currentView === 'estimation' && userSettings && (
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
      {currentView === 'settings' && userSettings && (
        <ChargingSettings 
            settings={userSettings}
            onRefresh={handleRefreshData}
        />
      )}

      {/* GLOBAL ERROR MODAL */}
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
    </Layout>
  );
}
