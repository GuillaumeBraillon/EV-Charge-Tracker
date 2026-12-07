import React from "react";
import { ChargingNetwork, ComputedSessionStats, NetworkForm, Subscription } from "../../types";
import { ToastActions } from "../../hooks/useToast";
import { Save, X } from "lucide-react";
import { NetworkStatsTab } from "./form/NetworkStatsTab";
import { NetworkConfigTab } from "./form/NetworkConfigTab";
import { SubscriptionsTab } from "./form/SubscriptionsTab";

interface NetworkEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  editNetworkId: string | null;
  networkForm: NetworkForm;
  setNetworkForm: React.Dispatch<React.SetStateAction<NetworkForm>>;
  activeTab: "config" | "stats" | "subscriptions";
  onTabChange: (tab: "config" | "stats" | "subscriptions") => void;
  actionLoading: boolean;
  networks: ChargingNetwork[];
  subscriptions: Subscription[];
  onSubscriptionsChange: () => Promise<void>;
  toast?: ToastActions;
  linkedSessions: ComputedSessionStats[];
  allSessions: ComputedSessionStats[];
  batteryCapacityKwh?: number;
  onImportRequest: (sourceId: string) => void;
  onGoToHistory: () => void;
  onClearProfile?: () => void;
  globalPaymentMethods: string[];
  networkPaymentHistory: Record<string, string[]>;
}

export const NetworkEditModal: React.FC<NetworkEditModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  editNetworkId,
  networkForm,
  setNetworkForm,
  activeTab,
  onTabChange,
  actionLoading,
  networks,
  subscriptions,
  onSubscriptionsChange,
  toast,
  linkedSessions,
  allSessions,
  batteryCapacityKwh,
  onImportRequest,
  onGoToHistory,
  onClearProfile,
  globalPaymentMethods: _globalPaymentMethods,
  networkPaymentHistory,
}) => {
  if (!isOpen) return null;

  const tabButtonClass = (isActive: boolean) =>
    `flex-1 py-3 text-sm font-medium border-b-2 transition-colors ${
      isActive ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
    }`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-3xl max-h-[90vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-white">
          <div>
            <h3 className="text-lg font-bold text-slate-800">
              {editNetworkId ? `${networkForm.name} - ${networkForm.chargerType} - ${networkForm.powerKw} kW` : "Nouveau réseau"}
            </h3>
            <p className="text-xs text-slate-400">{editNetworkId ? "Modification des paramètres et règles" : "Définition des règles et paramètres"}</p>
          </div>
          <button onClick={onClose} className="p-2 bg-slate-50 rounded-full hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex bg-slate-50/50 border-b border-slate-100 px-6">
          <button type="button" onClick={() => onTabChange("config")} className={tabButtonClass(activeTab === "config")}>
            Configuration
          </button>
          <button type="button" onClick={() => onTabChange("stats")} className={tabButtonClass(activeTab === "stats")}>
            Analyse & Calibration
          </button>
          {editNetworkId && (
            <button type="button" onClick={() => onTabChange("subscriptions")} className={tabButtonClass(activeTab === "subscriptions")}>
              Abonnements
            </button>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/30">
          <form id="networkForm" onSubmit={onSubmit} className="h-full">
            {activeTab === "stats" && (
              <NetworkStatsTab networkForm={networkForm} linkedSessions={linkedSessions} onGoToHistory={onGoToHistory} onClearProfile={onClearProfile} />
            )}
            {activeTab === "config" && (
              <NetworkConfigTab
                networkForm={networkForm}
                setNetworkForm={setNetworkForm}
                networks={networks}
                onImportRequest={onImportRequest}
                networkPaymentHistory={networkPaymentHistory}
              />
            )}
          </form>
          {activeTab === "subscriptions" && editNetworkId && (
            <SubscriptionsTab
              networkName={networkForm.name ?? ""}
              networkForm={networkForm}
              editNetworkId={editNetworkId}
              networks={networks}
              subscriptions={subscriptions}
              allSessions={allSessions}
              batteryCapacityKwh={batteryCapacityKwh}
              onSubscriptionsChange={onSubscriptionsChange}
              toast={toast}
            />
          )}
        </div>

        {/* Footer */}
        {activeTab === "config" && (
          <div className="p-4 border-t border-slate-100 bg-white flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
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
        {(activeTab === "stats" || activeTab === "subscriptions") && (
          <div className="p-4 border-t border-slate-100 bg-white flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 bg-slate-100 text-slate-700 rounded-xl hover:bg-slate-200 font-medium text-sm transition-colors"
            >
              Fermer
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
