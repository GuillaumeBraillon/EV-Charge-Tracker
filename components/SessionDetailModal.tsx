import React, { useState, useEffect, useMemo } from "react";
import { ComputedSessionStats, ChargingNetwork, Subscription } from "../types";
import { SessionService } from "../services/sessionService";
import { AlertTriangle } from "lucide-react";
import { ConfirmModal } from "./ConfirmModal";
import { logger } from "../services/logger";
import { computeNetworkPriceUnified } from "@/services/pricingEngine";
import { findNetworkById, getSessionNetworkName } from "@/services/sessionCalculations";
import { syncSubscriptionCosts } from "../services/subscriptionService";
import { SessionDetailHeader } from "./sessions/detail/SessionDetailHeader";
import { SessionOverview } from "./sessions/detail/SessionOverview";
import { SessionPricingAnalysis } from "./sessions/detail/SessionPricingAnalysis";
import { SessionThermalComparison } from "./sessions/detail/SessionThermalComparison";
import { SessionChargingCurveSection } from "./sessions/detail/SessionChargingCurveSection";
import { SessionDetailFooter } from "./sessions/detail/SessionDetailFooter";
import { useSessionChargingCurve } from "../hooks/useSessionChargingCurve";
import { computeSubscriptionProfitability } from "../services/subscriptionProfitability";
import { normalizeText } from "../services/normalize";
import { toLocalDay } from "../services/timeUtils";
import { Modal } from "./ui/Modal";

interface SessionDetailModalProps {
  session: ComputedSessionStats | null;
  /** Toutes les sessions (rentabilité de l'abonnement sur la période) */
  sessions: ComputedSessionStats[];
  networks: ChargingNetwork[];
  subscriptions: Subscription[];
  batteryCapacityKwh?: number;
  isOpen: boolean;
  onClose: () => void;
  onEdit: (session: ComputedSessionStats) => void;
  onDelete: (id: string) => void;
  onEstimate?: (session: ComputedSessionStats) => void;
  onUpdate?: () => void;
}

export const SessionDetailModal: React.FC<SessionDetailModalProps> = ({
  session,
  sessions,
  networks,
  subscriptions,
  batteryCapacityKwh,
  isOpen,
  onClose,
  onEdit,
  onDelete,
  onEstimate,
  onUpdate,
}) => {
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSyncingSubscription, setIsSyncingSubscription] = useState(false);
  const [displayPrice, setDisplayPrice] = useState<number | null>(null);
  const [isHistoricalDisplay, setIsHistoricalDisplay] = useState<boolean>(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const linkedNetwork = useMemo(() => (session ? findNetworkById(networks, session.chargingNetworkId) : null), [networks, session]);
  const sessionNetworkName = useMemo(() => (session ? getSessionNetworkName(session, networks, "Inconnu") : "Inconnu"), [networks, session]);

  // --- Network Official Data (Direct from DB) ---
  const networkOfficialData = useMemo(() => {
    if (!session || !linkedNetwork) return null;

    const kwh = Number(session.kwhRecharged) || 0;
    const sim = computeNetworkPriceUnified({
      network: linkedNetwork,
      kwh,
      durationMinutes: session.sessionDurationMin,
      startTime: session.startTime,
      paymentCard: session.paymentCard,
    });

    // Sans tarif applicable, un prix de 0 €/kWh ferait croire à une recharge gratuite
    if (!sim.ruleFound) return null;

    if (kwh > 0) {
      return { pricePerKwh: sim.cost / kwh, totalCost: sim.cost, ruleName: sim.ruleName };
    }
    if (sim.cost === 0) {
      return { pricePerKwh: 0, totalCost: 0, ruleName: sim.ruleName };
    }
    return null;
  }, [linkedNetwork, session]);

  // --- Rentabilité de l'abonnement sur la période de la session ---
  const subscriptionProfitability = useMemo(() => {
    if (!session?.subscriptionId) return null;
    const subscription = subscriptions.find((candidate) => candidate.id === session.subscriptionId);
    if (!subscription) return null;
    return computeSubscriptionProfitability({ subscription, sessions, networks, batteryCapacityKwh, referenceDay: toLocalDay(new Date(session.startTime)) });
  }, [batteryCapacityKwh, networks, session, sessions, subscriptions]);

  /** Un abonnement existe pour la carte : la part peut être recalculée, même si elle est absente. */
  const canSyncSubscription = useMemo(() => {
    if (!session?.paymentCard) return false;
    const card = normalizeText(session.paymentCard);
    return session.subscriptionCostShare != null || subscriptions.some((subscription) => normalizeText(subscription.paymentCard) === card);
  }, [session, subscriptions]);

  // --- Courbe de recharge Home Assistant ---
  const curve = useSessionChargingCurve(session, onUpdate);

  // --- Sync Price on Load ---
  useEffect(() => {
    setActionError(null);
    if (session) {
      setDisplayPrice(session.thermalPriceSnapshot || null);
      // Check strictly for non-null and non-zero
      setIsHistoricalDisplay(!!session.historicalFuelPrice && session.historicalFuelPrice > 0);
    }
  }, [session]);

  // --- Guard Clause ---
  if (!isOpen || !session) return null;

  const handleSyncSubscription = async () => {
    setIsSyncingSubscription(true);
    setActionError(null);
    try {
      await syncSubscriptionCosts({ paymentCards: [session.paymentCard] });
      onUpdate?.();
    } catch (e) {
      logger.error("Subscription sync failed", e);
      setActionError("Impossible de recalculer la part d'abonnement. Réessayez plus tard.");
    } finally {
      setIsSyncingSubscription(false);
    }
  };

  const handleSyncPrice = async () => {
    setIsSyncing(true);
    setActionError(null);
    try {
      const newPrice = await SessionService.syncSessionFuelPrice(session.id);
      if (newPrice) {
        setDisplayPrice(newPrice);
        setIsHistoricalDisplay(true);
        onUpdate?.();
      } else {
        setActionError("Aucun prix du carburant disponible pour cette date. Vérifiez le type de carburant dans les Paramètres.");
      }
    } catch (e) {
      logger.error("Sync failed", e);
      setActionError("Impossible de récupérer le prix du carburant. Réessayez plus tard.");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDelete = () => {
    onDelete(session.id);
    setShowDeleteConfirm(false);
    onClose();
  };

  return (
    <>
      <Modal
        layer="detail"
        onClose={onClose}
        closeOnBackdrop
        ariaLabel="Détail de la recharge"
        panelClassName="bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200"
      >
        {/* Header - RESTRUCTURED: Vertical layout with flexible height */}
        <SessionDetailHeader session={session} sessionNetworkName={sessionNetworkName} onClose={onClose} />

        {/* Content Scrollable */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50/30">
          {actionError && (
            <div role="alert" className="flex items-start gap-2 p-3 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{actionError}</span>
            </div>
          )}
          <SessionOverview session={session} />

          {/* Lower Grid: Analyse Tarifaire (3 Cards) */}
          <SessionPricingAnalysis
            session={session}
            networkOfficialData={networkOfficialData}
            subscriptionProfitability={subscriptionProfitability}
            canSyncSubscription={canSyncSubscription}
            isSyncingSubscription={isSyncingSubscription}
            onSyncSubscription={handleSyncSubscription}
          />

          {/* COMPARATIF THERMIQUE / SAVINGS (New Grid) */}
          <SessionThermalComparison
            session={session}
            displayPrice={displayPrice}
            isHistoricalDisplay={isHistoricalDisplay}
            isSyncing={isSyncing}
            onSyncPrice={handleSyncPrice}
          />

          {session.remarks && (
            <div className="bg-amber-50 p-4 rounded-xl border border-amber-100 text-sm text-amber-800 italic">
              <span className="font-bold not-italic mr-1">Note :</span>"{session.remarks}"
            </div>
          )}

          {/* ── Courbe de recharge HA ─────────────────────────────── */}
          <SessionChargingCurveSection session={session} curve={curve} />
        </div>

        {/* Footer Actions */}
        <SessionDetailFooter session={session} onClose={onClose} onEdit={onEdit} onEstimate={onEstimate} onRequestDelete={() => setShowDeleteConfirm(true)} />
      </Modal>

      <ConfirmModal
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={handleDelete}
        title="Supprimer cette session ?"
        message="Cette action est irréversible. La session sera retirée de l'historique et les statistiques seront recalculées."
        confirmLabel="Supprimer définitivement"
        variant="danger"
      />

      <ConfirmModal
        isOpen={curve.isDeleteConfirmOpen}
        onClose={curve.cancelDeleteCurve}
        onConfirm={curve.handleDeleteCurve}
        title="Supprimer la courbe ?"
        message="Les points de puissance et de SOC de cette recharge seront supprimés. La session elle-même est conservée."
        confirmLabel="Supprimer"
        variant="danger"
        isLoading={curve.isDeletingCurve}
      />
    </>
  );
};
