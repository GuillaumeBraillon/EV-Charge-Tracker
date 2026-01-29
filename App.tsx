
import React, { useState, useEffect } from 'react';
import { Layout } from './components/Layout';
import { Dashboard } from './components/Dashboard';
import { SessionList } from './components/SessionList';
import { AddSessionForm } from './components/AddSessionForm';
import { NetworkManager } from './components/NetworkManager';
import { EstimationCalculator } from './components/EstimationCalculator';
import { ChargingSettings } from './components/ChargingSettings';
import { SessionService } from './services/sessionService';
import { NetworkService } from './services/networkService';
import { ComputedSessionStats, GlobalStats, ChargingSession, ChargingNetwork } from './types';
import { Loader2 } from 'lucide-react';

// Define filter type locally or import if centralized
export interface SessionFilters {
  network?: string;
  charger_type?: 'AC' | 'DC';
  power_kw?: number;
}

export default function App() {
  const [currentView, setCurrentView] = useState<'dashboard' | 'list' | 'add' | 'networks' | 'estimation' | 'settings'>('dashboard');
  const [sessions, setSessions] = useState<ComputedSessionStats[]>([]);
  const [savedNetworks, setSavedNetworks] = useState<ChargingNetwork[]>([]);
  const [stats, setStats] = useState<GlobalStats | null>(null);
  const [loading, setLoading] = useState(true);
  
  // State to hold the session being edited
  const [sessionToEdit, setSessionToEdit] = useState<ChargingSession | null>(null);
  // State to hold the session being duplicated (pre-filled but new)
  const [sessionToDuplicate, setSessionToDuplicate] = useState<Partial<ChargingSession> | null>(null);
  
  // State for session list filtering
  const [sessionFilters, setSessionFilters] = useState<SessionFilters>({});

  const loadData = async () => {
    setLoading(true);
    try {
      // Fetch both sessions and configured network profiles
      const [sessionData, networkData] = await Promise.all([
        SessionService.getSessions(),
        NetworkService.getNetworks()
      ]);
      
      setSessions(sessionData);
      setSavedNetworks(networkData);
      setStats(SessionService.getStats(sessionData));
    } catch (error) {
      console.error("Failed to load data", error);
    } finally {
      setLoading(false);
    }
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
      await loadData();
      setSessionToEdit(null);
      setSessionToDuplicate(null);
      setCurrentView('dashboard');
    } catch (error) {
      console.error("Error saving session", error);
      alert("Erreur lors de la sauvegarde.");
    }
  };

  const handleDeleteSession = async (id: string) => {
    try {
      await SessionService.deleteSession(id);
      await loadData();
    } catch (error) {
      console.error("Error deleting session", error);
      alert("Erreur lors de la suppression.");
    }
  };

  const handleEditRequest = (session: ChargingSession) => {
    setSessionToEdit(session);
    setSessionToDuplicate(null);
    setCurrentView('add');
  };

  const handleDuplicateRequest = (session: ChargingSession) => {
      // Copy data but remove ID to treat as new
      const { id, ...data } = session;
      setSessionToDuplicate(data);
      setSessionToEdit(null);
      setCurrentView('add');
  };

  const handleNavigate = (view: typeof currentView) => {
    // Clear edit/dup state when navigating manually
    if (view !== 'add') {
      setSessionToEdit(null);
      setSessionToDuplicate(null);
    } else if (currentView !== 'add') {
      // If navigating to add manually, ensure we are in clean "add" mode
      setSessionToEdit(null);
      setSessionToDuplicate(null);
    }
    
    // Clear filters if navigating away from list (optional, but cleaner UX)
    if (view !== 'list') {
        setSessionFilters({});
    }

    setCurrentView(view);
  };

  // Handler to jump to history with specific filters
  const handleViewHistoryWithFilters = (filters: SessionFilters) => {
      setSessionFilters(filters);
      setCurrentView('list');
  };
  
  // Handler to update filters manually from the list
  const handleFilterUpdate = (newFilters: SessionFilters) => {
      setSessionFilters(prev => ({ ...prev, ...newFilters }));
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

  return (
    <Layout currentView={currentView} onNavigate={handleNavigate}>
      {currentView === 'dashboard' && stats && (
        <Dashboard stats={stats} recentSessions={sessions} />
      )}
      {currentView === 'list' && (
        <SessionList 
          sessions={sessions} 
          onEdit={handleEditRequest} 
          onDuplicate={handleDuplicateRequest}
          onDelete={handleDeleteSession}
          filters={sessionFilters}
          onFilterChange={handleFilterUpdate}
          onClearFilters={() => setSessionFilters({})}
        />
      )}
      {currentView === 'add' && (
        <AddSessionForm 
          lastSession={sessions.length > 0 ? sessions[0] : null}
          initialData={sessionToEdit}
          defaultValues={sessionToDuplicate}
          sessions={sessions} // Pass full history for autofill
          existingLocations={uniqueLocations}
          networks={savedNetworks} // Pass full network objects for ID lookup
          existingPaymentMethods={uniquePaymentMethods}
          existingPowers={uniquePowers}
          onSubmit={handleSaveSession}
          onCancel={() => {
            setSessionToEdit(null);
            setSessionToDuplicate(null);
            setCurrentView('dashboard');
          }}
        />
      )}
      {currentView === 'networks' && (
        <NetworkManager 
            onViewHistory={handleViewHistoryWithFilters}
        />
      )}
      {currentView === 'estimation' && (
        <EstimationCalculator />
      )}
      {currentView === 'settings' && (
        <ChargingSettings />
      )}
    </Layout>
  );
}
