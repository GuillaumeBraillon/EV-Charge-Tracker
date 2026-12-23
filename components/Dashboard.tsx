import React, { useState } from "react";
import { ComputedSessionStats, GlobalStats, UserSettings, ChargingNetwork, Subscription } from "../types";
import { BatteryCharging, PlayCircle } from "lucide-react";
import { SessionFilters } from "../types";
import { SessionDetailModal } from "./SessionDetailModal";

// Granular Sub-components
import { BudgetPeriodCard } from "./dashboard/cards/BudgetPeriodCard";
import { ChargingSpeedCard } from "./dashboard/cards/ChargingSpeedCard";
import { MonthlyEvolutionChart } from "./dashboard/cards/MonthlyEvolutionChart";
import { EnergyDistributionChart } from "./dashboard/cards/EnergyDistributionChart";
import { GlobalChargingCurvesCard } from "./dashboard/cards/GlobalChargingCurvesCard";
import { SubscriptionProfitabilityCard } from "./dashboard/cards/SubscriptionProfitabilityCard";
import { TopNetworksCard } from "./dashboard/cards/TopNetworksCard";
import { TopPaymentCards } from "./dashboard/cards/TopPaymentCards";

// Standalone Components
import { PricePodium } from "./dashboard/PricePodium";
import { RecentActivity } from "./dashboard/RecentActivity";
import { PaymentAnalysis } from "./dashboard/PaymentAnalysis";

interface DashboardProps {
  stats: GlobalStats;
  settings: UserSettings;
  recentSessions: ComputedSessionStats[];
  networks: ChargingNetwork[];
  subscriptions: Subscription[];
  onAddSession: () => void;
  onViewHistory?: (filters: SessionFilters) => void;
  onEditSession: (session: ComputedSessionStats) => void;
  onDeleteSession: (id: string) => void;
  onRefresh?: () => void;
  onFilterByNetworkName?: (networkName: string) => void;
  onEstimateNetwork?: (chargingNetworkId: string, card?: string, time?: string) => void;
  onEstimateSession?: (session: ComputedSessionStats) => void;
  hasActiveDraft?: boolean;
}

export const Dashboard: React.FC<DashboardProps> = ({
  stats,
  settings,
  recentSessions,
  networks,
  subscriptions,
  onAddSession,
  onViewHistory,
  onEditSession,
  onDeleteSession,
  onRefresh,
  onFilterByNetworkName,
  onEstimateNetwork,
  onEstimateSession,
  hasActiveDraft,
}) => {
  // State for Detail Modal
  const [selectedSession, setSelectedSession] = useState<ComputedSessionStats | null>(null);
  // Version rechargée de la session ouverte : le détail suit les recalculs
  const displayedSession = selectedSession ? (recentSessions.find((session) => session.id === selectedSession.id) ?? selectedSession) : null;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Session Details Modal */}
      <SessionDetailModal
        session={displayedSession}
        sessions={recentSessions}
        networks={networks}
        subscriptions={subscriptions}
        batteryCapacityKwh={settings.batteryCapacityKwh}
        isOpen={!!selectedSession}
        onClose={() => setSelectedSession(null)}
        onEdit={(s) => {
          setSelectedSession(null);
          onEditSession(s);
        }}
        onDelete={(id) => {
          onDeleteSession(id);
          setSelectedSession(null);
        }}
        onEstimate={onEstimateSession}
        onUpdate={onRefresh}
      />

      <div className="flex flex-col gap-2">
        <h2 className="text-2xl font-bold text-slate-800">Tableau de bord</h2>
        <p className="text-slate-500">Synthèse de votre activité et de vos gains.</p>
      </div>

      {/* Draft Notification */}
      {hasActiveDraft && (
        <div className="bg-gradient-to-r from-blue-500 to-indigo-600 rounded-2xl p-1 shadow-lg animate-in slide-in-from-top-4">
          <div className="bg-white rounded-xl p-4 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="bg-blue-100 p-3 rounded-full text-blue-600 animate-pulse">
                <BatteryCharging className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-800 text-lg">Recharge en cours...</h3>
                <p className="text-sm text-slate-500">Vous avez une session non terminée.</p>
              </div>
            </div>
            <button
              onClick={onAddSession}
              className="px-4 py-2 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 transition-colors flex items-center gap-2 shadow-md shadow-blue-200"
            >
              <PlayCircle className="w-5 h-5" /> Reprendre
            </button>
          </div>
        </div>
      )}

      {/* 1. Budget */}
      <BudgetPeriodCard recentSessions={recentSessions} settings={settings} />

      {/* 1bis. KPI Rentabilite abonnements */}
      <SubscriptionProfitabilityCard
        recentSessions={recentSessions}
        networks={networks}
        subscriptions={subscriptions}
        settings={settings}
        onViewHistory={onViewHistory}
      />

      {/* 2. Vehicle Learning */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div>
          <ChargingSpeedCard stats={stats} recentSessions={recentSessions} />
        </div>
        <div className="lg:col-span-2">
          <GlobalChargingCurvesCard settings={settings} recentSessions={recentSessions} />
        </div>
      </div>

      {/* 3. Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 h-full">
          <MonthlyEvolutionChart recentSessions={recentSessions} />
        </div>
        <div className="h-full">
          <EnergyDistributionChart stats={stats} recentSessions={recentSessions} />
        </div>
      </div>

      {/* 4. Price Podium */}
      <PricePodium networks={networks} settings={settings} recentSessions={recentSessions} onEstimateNetwork={onEstimateNetwork} />

      {/* 5. Split Layout (Top Lists & Recent Activity) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Left Column: Top Lists */}
        <div className="flex flex-col gap-6">
          <TopNetworksCard stats={stats} recentSessions={recentSessions} networks={networks} onFilterByNetworkName={onFilterByNetworkName} />
          <TopPaymentCards stats={stats} recentSessions={recentSessions} onViewHistory={onViewHistory} />
        </div>

        {/* Right Column: Recent Activity List (Tall) */}
        <RecentActivity recentSessions={recentSessions} networks={networks} onViewHistory={onViewHistory} onSelectSession={setSelectedSession} />
      </div>

      {/* 6. Payment Method Analysis */}
      <PaymentAnalysis recentSessions={recentSessions} networks={networks} onViewHistory={onViewHistory} />
    </div>
  );
};
