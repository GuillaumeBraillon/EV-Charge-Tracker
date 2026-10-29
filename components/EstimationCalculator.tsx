import React, { useState, useEffect, useMemo } from "react";
import { ChargingNetwork, UserSettings, Estimation, ComputedSessionStats } from "../types";
import { ConfirmModal } from "./ConfirmModal";

// Imported Sub-components
import { EstimationForm } from "./estimation/EstimationForm";
import { EstimationResult } from "./estimation/EstimationResult";
import { EstimationHistory } from "./estimation/EstimationHistory";
import { calculateEstimation } from "@/services/estimationEngine";
import { useEstimationHistory } from "../hooks/useEstimationHistory";

interface EstimationCalculatorProps {
  networks: ChargingNetwork[];
  settings: UserSettings;
  sessions: ComputedSessionStats[];
  onManageNetwork?: (chargingNetworkId: string) => void;
  initialChargingNetworkId?: string | null;
  initialPaymentCard?: string | null;
  initialStartTime?: string | null;
  initialStartPercent?: number | null;
  initialEndPercent?: number | null;
}

export const EstimationCalculator: React.FC<EstimationCalculatorProps> = ({
  networks,
  settings,
  sessions,
  onManageNetwork,
  initialChargingNetworkId,
  initialPaymentCard,
  initialStartTime,
  initialStartPercent,
  initialEndPercent,
}) => {
  const [selectedNetworkId, setSelectedNetworkId] = useState<string>("");
  const [selectedCard, setSelectedCard] = useState<string>("");

  const [startPercent, setStartPercent] = useState<number>(20);
  const [endPercent, setEndPercent] = useState<number>(80);

  const [startTime, setStartTime] = useState<string>("18:00");

  const { estimations, loadingHistory, saving, deleteConfirmId, saveError, saveEstimation, requestDeleteEstimation, clearSaveError } = useEstimationHistory();

  const [result, setResult] = useState<{
    durationMinutes: number;
    durationMin?: number;
    durationMax?: number;
    costTotal: number;
    costMin?: number;
    costMax?: number;
    costKwh: number;
    grossKwh: number;
    grossKwh_min?: number;
    grossKwh_max?: number;
    appliedRuleName?: string;
    isSubscription?: boolean;
    calibratedFromHa?: boolean;
    haFullCoverage?: boolean;
    haPartialCoverage?: boolean;
    haCoveragePct?: number | null;
    haProfileStartSoc?: number | null;
    haProfileEndSoc?: number | null;
    usedGlobalCurve?: boolean;
    globalCurveFullCoverage?: boolean;
    globalCurvePartialCoverage?: boolean;
    globalCurveCoveragePct?: number | null;
    globalCurveStartSoc?: number | null;
    globalCurveEndSoc?: number | null;
  } | null>(null);

  const batteryCapacity = settings?.batteryCapacityKwh || 60;
  const netKwhToCharge = Math.max(0, parseFloat((((endPercent - startPercent) / 100) * batteryCapacity).toFixed(2)));

  // Pre-select values if initial props are provided
  useEffect(() => {
    if (initialChargingNetworkId) setSelectedNetworkId(initialChargingNetworkId);
    if (initialPaymentCard !== undefined && initialPaymentCard !== null) setSelectedCard(initialPaymentCard);
    if (initialStartTime) setStartTime(initialStartTime);
    if (initialStartPercent !== undefined && initialStartPercent !== null) setStartPercent(initialStartPercent);
    if (initialEndPercent !== undefined && initialEndPercent !== null) setEndPercent(initialEndPercent);
    if (initialChargingNetworkId || initialStartTime || (initialStartPercent && initialEndPercent)) window.scrollTo({ top: 0, behavior: "smooth" });
  }, [initialChargingNetworkId, initialPaymentCard, initialStartTime, initialStartPercent, initialEndPercent]);

  // Filter available cards based on selected network configuration
  const availableCards = useMemo(() => {
    const targetNetworks = selectedNetworkId ? networks.filter((n) => n.id === selectedNetworkId) : networks;

    const cards = new Set<string>();
    targetNetworks.forEach((n) => {
      n.pricingRules.forEach((r) => {
        if (r.paymentMethods && Array.isArray(r.paymentMethods)) {
          r.paymentMethods.forEach((pm) => {
            if (pm && pm.trim()) cards.add(pm.trim());
          });
        }
      });
    });
    return Array.from(cards).sort();
  }, [networks, selectedNetworkId]);

  // Handle Card Selection Logic (Reset invalid or Auto-select first available)
  useEffect(() => {
    if (initialChargingNetworkId && selectedNetworkId === initialChargingNetworkId) {
      // Exception: If the user navigated from history with a specific card, keep it
      // even if it's not in the network's rule list (could be an unlisted card)
      if (initialPaymentCard && selectedCard === initialPaymentCard) {
        return;
      }
    }

    // Normal validation logic
    if (selectedCard && !availableCards.includes(selectedCard)) {
      // If the card is not available for this network, clear it
      // Unless it was explicitly passed as initial prop (double check)
      if (selectedCard !== initialPaymentCard) {
        setSelectedCard("");
      }
    } else if (!selectedCard && availableCards.length > 0 && !initialChargingNetworkId) {
      // Auto-select first card only if not loading a specific state
      setSelectedCard(availableCards[0]);
    }
  }, [availableCards, selectedCard, initialChargingNetworkId, initialPaymentCard, selectedNetworkId]);

  // Recalculate estimation result whenever inputs change
  useEffect(() => {
    if (selectedNetworkId && settings) {
      const network = networks.find((n) => n.id === selectedNetworkId);
      if (network) {
        const hasHaCurves = sessions.some((s) => s.chargingNetworkId === selectedNetworkId && (s.chargingPoints?.length ?? 0) > 0);
        const res = calculateEstimation(network, settings, startPercent, endPercent, startTime, selectedCard, hasHaCurves);
        setResult(res);
      }
    } else {
      setResult(null);
    }
  }, [selectedNetworkId, startPercent, endPercent, startTime, selectedCard, networks, settings, sessions]);

  const handleSave = async () => {
    if (!result || !selectedNetworkId) return;

    const network = networks.find((n) => n.id === selectedNetworkId);

    const safeGrossKwh = isFinite(Number(result.grossKwh)) ? Number(result.grossKwh) : netKwhToCharge || 0;
    const safeDuration = isFinite(Number(result.durationMinutes)) ? Number(result.durationMinutes) : 0;
    const safeCostTotal = isFinite(Number(result.costTotal)) ? Number(result.costTotal) : 0;
    const safeCostKwh = isFinite(Number(result.costKwh)) ? Number(result.costKwh) : 0;

    await saveEstimation({
      networkId: selectedNetworkId,
      networkNameSnapshot: network?.name || "Inconnu",
      kwhRequested: safeGrossKwh,
      startPercent: startPercent,
      endPercent: endPercent,
      startTimeSnapshot: startTime,
      paymentCard: selectedCard,
      durationMinutes: safeDuration,
      costTotal: safeCostTotal,
      costKwh: safeCostKwh,
    });
  };

  const handleLoad = (est: Estimation) => {
    setSelectedNetworkId(est.networkId);
    if (est.startTimeSnapshot) setStartTime(est.startTimeSnapshot);
    if (est.paymentCard) setSelectedCard(est.paymentCard);

    if (est.startPercent !== undefined && est.endPercent !== undefined) {
      setStartPercent(est.startPercent);
      setEndPercent(est.endPercent);
    } else {
      if (batteryCapacity > 0) {
        const neededPercentDiff = (est.kwhRequested / batteryCapacity) * 100;
        let newStart = 20;
        let newEnd = newStart + neededPercentDiff;
        if (newEnd > 100) {
          newEnd = 100;
          newStart = 100 - neededPercentDiff;
        }
        setStartPercent(Math.max(0, Math.round(newStart)));
        setEndPercent(Math.min(100, Math.round(newEnd)));
      }
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const updateStart = (newValue: number) => {
    const val = Math.max(0, Math.min(newValue, endPercent - 1));
    setStartPercent(val);
  };

  const updateEnd = (newValue: number) => {
    const val = Math.min(100, Math.max(newValue, startPercent + 1));
    setEndPercent(val);
  };

  const currentNetwork = networks.find((n) => n.id === selectedNetworkId);
  const hasTimeRules = currentNetwork ? currentNetwork.pricingRules.some((r) => !!r.timeRange) : false;
  const sampleCount = currentNetwork?.sampleCount || 0;

  return (
    <div className="">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 mb-6">
        <div className="flex flex-col gap-2">
          <h2 className="text-2xl font-bold text-slate-800">Calculateur & Estimation</h2>
          <p className="text-slate-500">Estimez le coût selon le niveau de batterie.</p>
        </div>
      </div>

      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-12">
          {/* 1. INPUT FORM */}
          <EstimationForm
            networks={networks}
            settings={settings}
            selectedNetworkId={selectedNetworkId}
            onNetworkChange={setSelectedNetworkId}
            currentNetwork={currentNetwork}
            onManageNetwork={onManageNetwork}
            selectedCard={selectedCard}
            onCardChange={setSelectedCard}
            availableCards={availableCards}
            isSubscriptionPrice={!!result?.isSubscription}
            startPercent={startPercent}
            endPercent={endPercent}
            onStartChange={updateStart}
            onEndChange={updateEnd}
            startTime={startTime}
            onTimeChange={setStartTime}
            hasTimeRules={hasTimeRules}
          />

          {/* 2. RESULT CARD */}
          <EstimationResult result={result} sampleCount={sampleCount} startTime={startTime} onSave={handleSave} saving={saving} />
        </div>

        {/* 3. HISTORY TABLE */}
        <EstimationHistory
          estimations={estimations}
          networks={networks}
          loading={loadingHistory}
          onLoad={handleLoad}
          onDelete={requestDeleteEstimation}
          deleteConfirmId={deleteConfirmId}
        />
      </div>

      <ConfirmModal
        isOpen={!!saveError}
        onClose={clearSaveError}
        onConfirm={clearSaveError}
        title="Erreur"
        message={saveError}
        confirmLabel="Fermer"
        cancelLabel={null}
        variant="danger"
      />
    </div>
  );
};
