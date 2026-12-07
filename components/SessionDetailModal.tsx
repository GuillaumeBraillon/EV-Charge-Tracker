import React, { useState, useEffect, useMemo } from "react";
import { ComputedSessionStats, ChargingNetwork } from "../types";
import { SessionService } from "../services/sessionService";
import { ConfirmModal } from "./ConfirmModal";
import { logger } from "../services/logger";
import { computeNetworkPriceUnified } from "@/services/pricingEngine";
import { findNetworkById, getSessionNetworkName } from "@/services/sessionCalculations";
import { syncAllSubscriptionCosts, syncSubscriptionCosts } from "../services/subscriptionService";
import { SessionDetailHeader } from "./sessions/detail/SessionDetailHeader";
import { SessionOverview } from "./sessions/detail/SessionOverview";
import { SessionPricingAnalysis } from "./sessions/detail/SessionPricingAnalysis";
import { SessionThermalComparison } from "./sessions/detail/SessionThermalComparison";
import { SessionChargingCurveSection } from "./sessions/detail/SessionChargingCurveSection";
import { SessionDetailFooter } from "./sessions/detail/SessionDetailFooter";
import { useSessionChargingCurve } from "../hooks/useSessionChargingCurve";
import { useSubscriptionBreakEven } from "../hooks/useSubscriptionBreakEven";

interface SessionDetailModalProps {
  session: ComputedSessionStats | null;
  networks: ChargingNetwork[];
  isOpen: boolean;
  onClose: () => void;
  onEdit: (session: ComputedSessionStats) => void;
  onDelete: (id: string) => void;
  onEstimate?: (session: ComputedSessionStats) => void;
  onUpdate?: () => void;
}

export const SessionDetailModal: React.FC<SessionDetailModalProps> = ({ session, networks, isOpen, onClose, onEdit, onDelete, onEstimate, onUpdate }) => {
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSyncingSubscription, setIsSyncingSubscription] = useState(false);
  const [displayPrice, setDisplayPrice] = useState<number | null>(null);
  const [isHistoricalDisplay, setIsHistoricalDisplay] = useState<boolean>(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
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

    if (kwh > 0) {
      return { pricePerKwh: sim.cost / kwh, totalCost: sim.cost, ruleName: sim.ruleName };
    }
    if (sim.cost === 0) {
      return { pricePerKwh: 0, totalCost: 0, ruleName: sim.ruleName };
    }
    return null;
  }, [linkedNetwork, session]);

  // --- Subscription break-even ---
  const subscriptionInfo = useSubscriptionBreakEven(session, linkedNetwork);

  // --- Courbe de recharge Home Assistant ---
  const curve = useSessionChargingCurve(session, onUpdate);

  // --- Sync Price on Load ---
  useEffect(() => {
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
    try {
      if (session.paymentCard) {
        await syncSubscriptionCosts({ paymentCards: [session.paymentCard] });
      } else {
        await syncAllSubscriptionCosts();
      }
      onUpdate?.();
    } catch (e) {
      logger.error("Subscription sync failed", e);
    } finally {
      setIsSyncingSubscription(false);
    }
  };

  const handleSyncPrice = async () => {
    setIsSyncing(true);
    try {
      const newPrice = await SessionService.syncSessionFuelPrice(session.id);
      if (newPrice) {
        setDisplayPrice(newPrice);
        setIsHistoricalDisplay(true);
        onUpdate?.();
      }
    } catch (e) {
      logger.error("Sync failed", e);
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
      <div
        className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={onClose}
      >
        <div
          className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header - RESTRUCTURED: Vertical layout with flexible height */}
          <SessionDetailHeader session={session} sessionNetworkName={sessionNetworkName} onClose={onClose} />

          {/* Content Scrollable */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50/30">
            <SessionOverview session={session} />

            {/* Lower Grid: Analyse Tarifaire (3 Cards) */}
            <SessionPricingAnalysis
              session={session}
              networkOfficialData={networkOfficialData}
              subscriptionInfo={subscriptionInfo}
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
                <span className="font-bold not-italic mr-1">Note:</span>"{session.remarks}"
              </div>
            )}

            {/* ── Courbe de recharge HA ─────────────────────────────── */}
            <SessionChargingCurveSection session={session} curve={curve} />
          </div>

          {/* Footer Actions */}
          <SessionDetailFooter session={session} onClose={onClose} onEdit={onEdit} onEstimate={onEstimate} onRequestDelete={() => setShowDeleteConfirm(true)} />
        </div>
      </div>

      <ConfirmModal
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={handleDelete}
        title="Supprimer cette session ?"
        message="Cette action est irréversible. La session sera retirée de l'historique et les statistiques seront recalculées."
        confirmLabel="Supprimer définitivement"
        variant="danger"
      />
    </>
  );
};
