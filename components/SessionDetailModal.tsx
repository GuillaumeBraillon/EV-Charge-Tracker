import React, { useState, useEffect, useMemo, useRef } from "react";
import { ComputedSessionStats, ChargingNetwork, ChargingPoint } from "../types";
import { SessionService } from "../services/sessionService";
import { ConfirmModal } from "./ConfirmModal";
import { InfoTooltip } from "./InfoTooltip";
import {
  X,
  MapPin,
  Calendar,
  Clock,
  BatteryCharging,
  Euro,
  TrendingUp,
  TrendingDown,
  Gauge,
  Plug,
  Edit2,
  Trash2,
  CreditCard,
  Fuel,
  ArrowRight,
  Activity,
  RefreshCw,
  CheckCircle2,
  PiggyBank,
  Calculator,
  Upload,
  Globe,
} from "lucide-react";
import { logger } from "../services/logger";
import { computeNetworkPriceUnified } from "@/services/pricingEngine";
import { findNetworkById, getSessionNetworkName } from "@/services/sessionCalculations";
import { parseHaChargingCsv, parseHaChargingJson } from "@/services/csvParser";
import { applyPhysicsToNetwork } from "@/services/networkCalibration";
import {
  syncAllSubscriptionCosts,
  syncSubscriptionCosts,
  SubscriptionService,
  computeBreakEvenKwh,
  extractPerKwhPrice,
  findReferencePerKwh,
} from "../services/subscriptionService";
import { SettingsService } from "@/services/settingsService";
import { SessionChargingChart } from "./sessions/SessionChargingChart";

type ViteImportMeta = ImportMeta & {
  env?: Record<string, string | boolean | undefined>;
};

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
  const [chargingPoints, setChargingPoints] = useState<ChargingPoint[] | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [isCalibrating, setIsCalibrating] = useState(false);
  const [calibrationDone, setCalibrationDone] = useState(false);
  const [isDeletingCurve, setIsDeletingCurve] = useState(false);
  const [isWebhookImporting, setIsWebhookImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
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
  const [subscriptionInfo, setSubscriptionInfo] = useState<{
    monthlyCost: number;
    breakEvenKwh: number | null;
    refPerKwh: number | null;
    subPerKwh: number | null;
    periodKwh: number | null;
  } | null>(null);

  useEffect(() => {
    setSubscriptionInfo(null);
    if (!session?.subscriptionId || !linkedNetwork) return;
    const rules = linkedNetwork.pricing_rules ?? [];
    const card = session.paymentCard?.trim().toLowerCase() ?? "";
    const subRule = rules.find((r) => r.is_subscription && (r.payment_methods ?? []).some((c) => c.toLowerCase() === card));
    const subPerKwh = subRule ? extractPerKwhPrice(subRule) : null;
    const refPerKwh = findReferencePerKwh(rules);
    SubscriptionService.getById(session.subscriptionId)
      .then((sub) => {
        if (sub && subPerKwh != null && refPerKwh != null) {
          const share = session.subscriptionCostShare ?? 0;
          const periodKwh = share > 0 ? parseFloat(((session.kwhRecharged * sub.monthly_cost) / share).toFixed(1)) : null;
          setSubscriptionInfo({
            monthlyCost: sub.monthly_cost,
            breakEvenKwh: computeBreakEvenKwh(sub.monthly_cost, subPerKwh, refPerKwh),
            refPerKwh,
            subPerKwh,
            periodKwh,
          });
        }
      })
      .catch(() => {});
  }, [linkedNetwork, session?.id, session?.kwhRecharged, session?.paymentCard, session?.subscriptionCostShare, session?.subscriptionId]);

  // --- Sync Price on Load ---
  useEffect(() => {
    if (session) {
      setDisplayPrice(session.thermalPriceSnapshot || null);
      // Check strictly for non-null and non-zero
      setIsHistoricalDisplay(!!session.historicalFuelPrice && session.historicalFuelPrice > 0);
      setChargingPoints(session.chargingPoints ?? null);
      setImportError(null);
    }
  }, [session]);

  // --- Guard Clause ---
  if (!isOpen || !session) return null;

  const formatMoney = (val: number) => {
    const absVal = Math.abs(val);
    return absVal % 1 === 0 ? absVal.toFixed(0) : absVal.toFixed(2);
  };

  const isDC = session.chargerType === "DC";
  const typeColor = isDC ? "text-amber-600 bg-amber-50 border-amber-100" : "text-blue-600 bg-blue-50 border-blue-100";

  const startDate = new Date(session.startTime);
  const endDate = new Date(startDate.getTime() + session.sessionDurationMin * 60000);

  // Derived Thermal Cost for display consistency
  const thermalCost = session.savingsEuro + session.sessionCostEur;
  const equivalentLiters = displayPrice && displayPrice > 0 ? thermalCost / displayPrice : 0;
  const savingsPct = thermalCost > 0 ? Math.round((session.savingsEuro / thermalCost) * 100) : null;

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

  const validateImportedPoints = (points: ChargingPoint[]): string | null => {
    if (points.length === 0) {
      return "Aucun point valide trouvé. Vérifiez le format des données importées.";
    }

    const hasPower = points.some((p) => p.powerKw !== null && p.powerKw > 0);
    const hasSoc = points.some((p) => p.soc !== null);
    if (!hasPower && !hasSoc) {
      return "Aucune donnée de puissance ni de SOC détectée. Vérifiez que les capteurs finissent par _power et _soc.";
    }
    if (!hasPower) {
      return "Aucune donnée de puissance détectée. Vérifiez la présence d'un capteur _power.";
    }
    if (!hasSoc) {
      return "Aucune donnée de SOC détectée. Vérifiez la présence d'un capteur _soc.";
    }

    return null;
  };

  const persistImportedPoints = async (points: ChargingPoint[]) => {
    await SessionService.saveChargingPoints(session.id, points);
    setChargingPoints(points);

    try {
      await SettingsService.updateChargingCurveFromImport(session.chargerType, points);
    } catch (settingsErr) {
      logger.warn("Mise à jour de la courbe max véhicule ignorée", settingsErr);
    }

    if (session.chargingNetworkId && session.chargerPowerKw > 0) {
      try {
        await applyPhysicsToNetwork(session.chargingNetworkId, session.chargerPowerKw);
      } catch (calibErr) {
        logger.warn("Calibration physique depuis courbe HA ignorée", calibErr);
      }
    }

    setCalibrationDone(false);
    onUpdate?.();
  };

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !session) return;

    setIsImporting(true);
    setImportError(null);

    try {
      const text = await file.text();
      const points = parseHaChargingCsv(text);
      const validationError = validateImportedPoints(points);
      if (validationError) {
        setImportError(validationError);
        return;
      }

      await persistImportedPoints(points);
    } catch (err) {
      logger.error("CSV import failed", err);
      setImportError("Erreur lors de l'import. Vérifiez le format du fichier.");
    } finally {
      setIsImporting(false);
      // Reset input pour permettre un re-import du même fichier
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleWebhookImport = async () => {
    const env = (import.meta as ViteImportMeta).env;
    const webhookBaseUrl = env?.VITE_HA_WEBHOOK_URL as string | undefined;
    if (!webhookBaseUrl) {
      setImportError("Webhook N8N non configuré. Définissez VITE_HA_WEBHOOK_URL dans l'environnement.");
      return;
    }

    setIsWebhookImporting(true);
    setImportError(null);
    try {
      const from = new Date(session.startTime).toISOString();
      const endMs = new Date(session.startTime).getTime() + session.sessionDurationMin * 60000;
      const to = new Date(endMs + 2 * 60_000).toISOString();

      const url = new URL(webhookBaseUrl);
      url.searchParams.set("from", from);
      url.searchParams.set("to", to);

      const requestUrl = url.toString();
      logger.log("Webhook import request", { requestUrl, sessionId: session.id, from, to });

      const response = await fetch(requestUrl, { method: "GET" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const payload = (await response.json()) as unknown;
      const points = parseHaChargingJson(payload);
      const validationError = validateImportedPoints(points);
      if (validationError) {
        setImportError(validationError);
        return;
      }

      await persistImportedPoints(points);
    } catch (err) {
      logger.error("Webhook import failed", err);
      setImportError("Erreur lors de l'import via webhook N8N.");
    } finally {
      setIsWebhookImporting(false);
    }
  };

  const handleDeleteCurve = async () => {
    if (!session) return;
    setIsDeletingCurve(true);
    try {
      await SessionService.deleteChargingPoints(session.id);
      setChargingPoints(null);
      setCalibrationDone(false);
      onUpdate?.();
    } catch (err) {
      logger.error("Delete curve failed", err);
    } finally {
      setIsDeletingCurve(false);
    }
  };

  const handleCalibrateNetwork = async () => {
    if (!session.chargingNetworkId || session.chargerPowerKw <= 0) return;
    setIsCalibrating(true);
    try {
      await applyPhysicsToNetwork(session.chargingNetworkId, session.chargerPowerKw);
      setCalibrationDone(true);
      onUpdate?.();
    } catch (err) {
      logger.error("Network calibration failed", err);
    } finally {
      setIsCalibrating(false);
    }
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
          <div className="relative h-auto min-h-[140px] bg-slate-100 flex items-end p-6 border-b border-slate-200">
            <div className="absolute top-0 left-0 right-0 h-full overflow-hidden opacity-10">
              <div className={`absolute -right-10 -top-10 w-64 h-64 rounded-full ${isDC ? "bg-amber-400" : "bg-blue-400"} blur-3xl`}></div>
              <div className={`absolute left-10 bottom-10 w-32 h-32 rounded-full ${isDC ? "bg-amber-300" : "bg-blue-300"} blur-2xl`}></div>
            </div>

            <div className="relative z-10 w-full flex flex-col items-start gap-3 pt-6">
              <div className="flex items-center gap-2 text-slate-500 text-sm font-medium">
                <Calendar className="w-4 h-4" />
                {startDate.toLocaleDateString("fr-FR", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
              </div>

              <h2 className="text-2xl font-bold text-slate-800 flex items-start gap-2 leading-tight">
                <MapPin className="w-6 h-6 text-slate-400 shrink-0 mt-1" />
                <span className="break-words">{session.location}</span>
              </h2>

              {/* Network & Characteristics (Stacked Below Title) */}
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <span className="px-3 py-1.5 rounded-xl bg-white/80 border border-slate-200 text-slate-700 text-sm font-bold shadow-sm backdrop-blur-sm">
                  {sessionNetworkName}
                </span>

                <div className={`px-3 py-1.5 rounded-xl border font-bold text-sm flex items-center gap-2 ${typeColor} shadow-sm bg-opacity-90`}>
                  <Plug className="w-4 h-4" />
                  {session.chargerType} - {session.chargerPowerKw} kW
                </div>
              </div>
            </div>

            <button
              onClick={onClose}
              className="absolute top-4 right-4 z-50 p-2 bg-white/50 hover:bg-white rounded-full transition-colors text-slate-500 hover:text-slate-800 shadow-sm"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Content Scrollable */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50/30">
            {/* Top Stats Grid (3 Cards: Durée, Km, Conso) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <div className="text-xs font-bold text-slate-500 mb-1 flex items-center">
                  <Clock className="w-3 h-3 mr-1" /> Durée
                  <InfoTooltip text="Temps de branchement total." />
                </div>
                <div className="text-xl font-bold text-slate-800">
                  {Math.floor(session.sessionDurationMin / 60) > 0 && `${Math.floor(session.sessionDurationMin / 60)}h `}
                  {session.sessionDurationMin % 60} <span className="text-sm font-normal text-slate-500">min</span>
                </div>
                <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 font-medium">
                  <span>{startDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                  <ArrowRight className="w-3 h-3 text-slate-300" />
                  <span>{endDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                </div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <div className="text-xs font-bold text-slate-500 mb-1 flex items-center">
                  <Gauge className="w-3 h-3 mr-1" /> Kilométrage
                </div>
                <div className="text-xl font-bold text-slate-800">
                  {session.vehicleTotalKm.toLocaleString()} <span className="text-sm font-normal text-slate-500">km</span>
                </div>

                {/* ADDED: Distance since last session */}
                {session.distanceSinceLast > 0 && (
                  <div className="mt-2 pt-2 border-t border-slate-100 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <span className="bg-blue-50 text-blue-700 border border-blue-100 px-1.5 py-0.5 rounded font-bold">
                      +{session.distanceSinceLast.toLocaleString()} km
                    </span>
                    <span className="opacity-80">parcourus</span>
                  </div>
                )}
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <div className="text-xs font-bold text-slate-500 mb-1 flex items-center">
                  <Activity className="w-3 h-3 mr-1" /> Conso.
                  <InfoTooltip
                    text="Énergie consommée en roulant (delta SOC × capacité batterie) divisée par la distance depuis la session précédente."
                    align="right"
                  />
                </div>
                <div className="text-xl font-bold text-blue-600">
                  {session.consumptionKwh100km != null ? session.consumptionKwh100km : "-"} <span className="text-sm font-normal text-slate-500">kWh/100</span>
                </div>
              </div>
            </div>

            {/* Combined Battery & Technical Card */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-sm font-bold text-slate-700 flex items-center">
                  <BatteryCharging className="w-4 h-4 text-emerald-500 mr-2" /> Cycle & performance
                </h3>
                <span className="text-sm font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100">
                  +{session.batteryPercentAdded}% gagnés
                </span>
              </div>

              {/* Visual Bar */}
              <div className="relative h-8 bg-slate-100 rounded-lg overflow-hidden border border-slate-200">
                <div
                  className="absolute top-0 bottom-0 left-0 bg-slate-300 border-r border-white/50"
                  style={{ width: `${session.startBatteryPercent}%` }}
                ></div>
                <div
                  className="absolute top-0 bottom-0 bg-gradient-to-r from-emerald-400 to-emerald-500 flex items-center justify-center text-[10px] font-bold text-white shadow-inner"
                  style={{ left: `${session.startBatteryPercent}%`, width: `${session.batteryPercentAdded}%` }}
                ></div>
              </div>

              {/* Text Labels */}
              <div className="flex justify-between mt-2 mb-6 text-sm font-medium text-slate-600">
                <span>
                  {session.startBatteryPercent}% <span className="text-xs text-slate-400">Départ</span>
                </span>
                <span className="text-slate-400 text-xs">Capacité rechargée</span>
                <span>
                  {session.endBatteryPercent}% <span className="text-xs text-slate-400">Fin</span>
                </span>
              </div>

              {/* Technical Details Grid */}
              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-100">
                <div className="text-center md:text-left">
                  <div className="text-[10px] font-bold text-slate-400 mb-1 flex items-center justify-center md:justify-start">
                    Énergie
                    <InfoTooltip text="Électricité totale délivrée et stockée." />
                  </div>
                  <div className="text-lg font-bold text-slate-800">
                    {session.kwhRecharged} <span className="text-xs font-medium text-slate-500">kWh</span>
                  </div>
                </div>

                <div className="text-center md:text-right border-l border-slate-100 pl-4">
                  <div className="text-[10px] font-bold text-slate-400 mb-1 flex items-center justify-center md:justify-end">
                    Puissance moy.
                    <InfoTooltip text="Puissance moyenne (Énergie / Temps)." align="right" />
                  </div>
                  <div className="text-lg font-bold text-slate-800">
                    {(session.kwhRecharged / (session.sessionDurationMin / 60 || 1)).toFixed(1)} <span className="text-xs font-medium text-slate-500">kW</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Lower Grid: Analyse Tarifaire (3 Cards) */}
            <div>
              <div className="flex items-center justify-between mb-3 px-1">
                <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2">
                  <Euro className="w-4 h-4 text-slate-400" />
                  Analyse tarifaire
                </h3>
                <div className="flex items-center gap-2">
                  {session.subscriptionCostShare != null && (
                    <button
                      onClick={handleSyncSubscription}
                      disabled={isSyncingSubscription}
                      className="text-purple-600 hover:bg-purple-50 p-1 rounded transition-colors"
                      title="Recalculer les quotes-parts d'abonnement"
                    >
                      <RefreshCw className={`w-3 h-3 ${isSyncingSubscription ? "animate-spin" : ""}`} />
                    </button>
                  )}
                  {session.paymentCard && (
                    <span className="text-xs font-medium text-slate-500 bg-slate-100 border border-slate-200 px-2 py-1 rounded-md flex items-center gap-1.5">
                      <CreditCard className="w-3 h-3" />
                      {session.paymentCard}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Card 1: Coût Total (Moved here) */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <div className="text-xs font-bold text-slate-500 mb-1 flex items-center">
                    Coût Total
                    <InfoTooltip text="Montant final facturé." align="left" />
                  </div>
                  <div className="text-xl font-bold text-slate-800">
                    {formatMoney(session.sessionCostEur)} <span className="text-sm font-normal text-slate-500">€</span>
                  </div>
                </div>

                {/* Card 2: Prix Réel */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <div className="text-xs font-bold text-slate-500 mb-1 flex items-center">
                    Prix Réel
                    <InfoTooltip text="Coût total (électricité + part d'abonnement) divisé par l'énergie rechargée." />
                  </div>
                  <div className="text-xl font-bold text-slate-800">
                    {session.costPerKwh.toFixed(2)} <span className="text-sm font-normal text-slate-500">€/kWh</span>
                  </div>
                  {session.subscriptionCostShare != null && session.subscriptionCostShare > 0 && session.kwhRecharged > 0 && (
                    <div className="mt-2 space-y-0.5 border-t border-slate-100 pt-2">
                      <div className="flex justify-between text-[11px] text-slate-500">
                        <span>⚡ Électricité</span>
                        <span className="font-semibold text-slate-700">{(session.sessionCostEur / session.kwhRecharged).toFixed(3)} €/kWh</span>
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-500">
                        <span>★ Abonnement</span>
                        <span className="font-semibold text-purple-700">+{(session.subscriptionCostShare / session.kwhRecharged).toFixed(3)} €/kWh</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Card 3: Prix Réseau */}
                <div className={`bg-white p-4 rounded-xl border border-slate-200 shadow-sm ${networkOfficialData === null ? "opacity-60 bg-slate-50" : ""}`}>
                  <div className="text-xs font-bold text-slate-500 mb-1 flex items-center">
                    Prix Réseau
                    <InfoTooltip
                      text={networkOfficialData ? `Basé sur la règle : ${networkOfficialData.ruleName}` : `Tarif théorique du réseau.`}
                      align="right"
                    />
                  </div>
                  <div className="text-xl font-bold text-slate-600">
                    {networkOfficialData !== null ? networkOfficialData.pricePerKwh.toFixed(2) : "-"}{" "}
                    <span className="text-sm font-normal text-slate-500">€/kWh</span>
                  </div>
                  {subscriptionInfo &&
                    (() => {
                      const isRentable =
                        subscriptionInfo.breakEvenKwh != null &&
                        subscriptionInfo.periodKwh != null &&
                        subscriptionInfo.periodKwh >= subscriptionInfo.breakEvenKwh;
                      const isUnknown = subscriptionInfo.periodKwh == null || subscriptionInfo.breakEvenKwh == null;
                      return (
                        <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                          <div>
                            ★ Abo <span className="font-semibold text-slate-700">{subscriptionInfo.monthlyCost.toFixed(2)} €/mois</span>
                          </div>
                          {!isUnknown && (
                            <div>
                              <span
                                className={`font-bold px-1.5 py-0.5 rounded-full ${isRentable ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}
                              >
                                {isRentable ? "✓ Rentable" : `Manque ${(subscriptionInfo.breakEvenKwh! - subscriptionInfo.periodKwh!).toFixed(1)} kWh`}
                              </span>
                            </div>
                          )}
                          {subscriptionInfo.periodKwh != null && (
                            <div>
                              {subscriptionInfo.periodKwh.toFixed(1)} kWh <span className="text-slate-400">ce mois</span>
                            </div>
                          )}
                          {subscriptionInfo.breakEvenKwh != null ? (
                            <div>
                              seuil{" "}
                              <span
                                className={`font-semibold ${!isUnknown && isRentable ? "text-green-700" : !isUnknown ? "text-amber-700" : "text-slate-700"}`}
                              >
                                {subscriptionInfo.breakEvenKwh} kWh
                              </span>
                            </div>
                          ) : (
                            <div className="text-amber-600 italic">jamais rentable</div>
                          )}
                          {subscriptionInfo.refPerKwh != null && subscriptionInfo.breakEvenKwh != null && (
                            <div>
                              au seuil : <span className="font-semibold text-slate-700">{subscriptionInfo.refPerKwh.toFixed(3)} €/kWh</span>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                </div>
              </div>
            </div>

            {/* COMPARATIF THERMIQUE / SAVINGS (New Grid) */}
            <div>
              <h3 className="text-sm font-bold text-slate-700 mb-3 flex items-center gap-2 px-1">
                <TrendingUp className="w-4 h-4 text-slate-400" />
                Comparatif Thermique
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Card 1: Gain / Perte */}
                <div
                  className={`p-4 rounded-xl border shadow-sm ${session.savingsEuro >= 0 ? "bg-emerald-50 border-emerald-100" : "bg-red-50 border-red-100"}`}
                >
                  <div className={`text-xs font-bold mb-1 flex items-center gap-1 ${session.savingsEuro >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                    {session.savingsEuro >= 0 ? <PiggyBank className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                    {session.savingsEuro >= 0 ? "Économie réalisée" : "Surcoût vs Thermique"}
                    <InfoTooltip text="Économie réalisée par rapport à un véhicule thermique équivalent." />
                  </div>
                  <div className={`text-xl font-bold ${session.savingsEuro >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                    {formatMoney(session.savingsEuro)} <span className="text-sm font-normal">€</span>
                    {savingsPct !== null && <span className="ml-2 text-sm font-semibold opacity-70">({savingsPct}%)</span>}
                  </div>
                </div>

                {/* Card 2: Coût Thermique Équivalent */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <div className="text-xs font-bold text-slate-500 mb-1 flex items-center">
                    <Fuel className="w-3 h-3 mr-1" /> Coût Thermique
                    <InfoTooltip text={`Coût théorique pour parcourir la même distance (${equivalentLiters.toFixed(1)}L).`} />
                  </div>
                  <div className="text-xl font-bold text-slate-800">
                    {formatMoney(thermalCost)} <span className="text-sm font-normal text-slate-500">€</span>
                  </div>
                </div>

                {/* Card 3: Prix Référence Carburant */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <div className="text-xs font-bold text-slate-500 mb-1 flex items-center justify-between">
                    <span>Prix Carburant</span>
                    {!isHistoricalDisplay && displayPrice !== null && (
                      <button
                        onClick={handleSyncPrice}
                        disabled={isSyncing}
                        className="text-blue-600 hover:bg-blue-50 p-1 rounded transition-colors"
                        title="Mettre à jour le prix officiel pour cette date"
                      >
                        <RefreshCw className={`w-3 h-3 ${isSyncing ? "animate-spin" : ""}`} />
                      </button>
                    )}
                  </div>
                  <div className="text-xl font-bold text-slate-600 flex items-center gap-2">
                    {displayPrice?.toFixed(3)} <span className="text-sm font-normal text-slate-500">€/L</span>
                    {isHistoricalDisplay && (
                      <div title="Prix historique vérifié">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {session.remarks && (
              <div className="bg-amber-50 p-4 rounded-xl border border-amber-100 text-sm text-amber-800 italic">
                <span className="font-bold not-italic mr-1">Note:</span>"{session.remarks}"
              </div>
            )}

            {/* ── Courbe de recharge HA ─────────────────────────────── */}
            {chargingPoints && chargingPoints.length > 0 ? (
              <SessionChargingChart points={chargingPoints} />
            ) : (
              <div className="bg-slate-50 border border-dashed border-slate-200 rounded-xl p-4 flex flex-col items-center gap-2">
                <p className="text-xs text-slate-400 text-center">
                  Aucune courbe de recharge. Importez un export CSV Home Assistant pour visualiser la puissance et le SOC.
                </p>
                {importError && <p className="text-xs text-red-600 font-medium">{importError}</p>}
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isImporting}
                  className="flex items-center gap-2 px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 rounded-lg text-xs font-medium transition-colors disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {isImporting ? "Import en cours…" : "Importer un CSV Home Assistant"}
                </button>
                <button
                  onClick={handleWebhookImport}
                  disabled={isWebhookImporting}
                  className="flex items-center gap-2 px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 rounded-lg text-xs font-medium transition-colors disabled:opacity-50"
                >
                  <Globe className="w-3.5 h-3.5" />
                  {isWebhookImporting ? "Import N8N…" : "Importer via N8N"}
                </button>
              </div>
            )}

            {/* Boutons si courbe déjà présente */}
            {chargingPoints && chargingPoints.length > 0 && (
              <div className="flex items-center justify-between gap-2">
                {session.chargingNetworkId && session.chargerPowerKw > 0 ? (
                  <button
                    onClick={handleCalibrateNetwork}
                    disabled={isCalibrating || calibrationDone}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 rounded-lg text-xs font-medium transition-colors disabled:opacity-50"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    {isCalibrating ? "Calibration…" : calibrationDone ? "Réseau calibré ✓" : "Calibrer le réseau"}
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-3">
                  <button
                    onClick={handleDeleteCurve}
                    disabled={isDeletingCurve}
                    className="flex items-center gap-1.5 text-xs text-red-400 hover:text-red-600 transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-3 h-3" />
                    {isDeletingCurve ? "Suppression…" : "Supprimer la courbe"}
                  </button>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isImporting}
                    className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-600 transition-colors disabled:opacity-50"
                  >
                    <Upload className="w-3 h-3" />
                    {isImporting ? "Import…" : "Remplacer"}
                  </button>
                  <button
                    onClick={handleWebhookImport}
                    disabled={isWebhookImporting}
                    className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-600 transition-colors disabled:opacity-50"
                  >
                    <Globe className="w-3 h-3" />
                    {isWebhookImporting ? "Import N8N…" : "N8N"}
                  </button>
                </div>
              </div>
            )}

            {/* Input CSV caché */}
            <input ref={fileInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleCsvImport} />
          </div>

          {/* Footer Actions */}
          <div className="p-4 bg-white border-t border-slate-100 flex justify-between gap-3">
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
              title="Supprimer la session"
            >
              <Trash2 className="w-5 h-5" />
            </button>

            <div className="flex gap-2">
              {onEstimate && (
                <button
                  onClick={() => {
                    onClose();
                    onEstimate({
                      ...session,
                      chargerType: session.chargerType,
                      chargerPowerKw: session.chargerPowerKw,
                      chargingNetworkId: session.chargingNetworkId,
                      paymentCard: session.paymentCard,
                      startBatteryPercent: session.startBatteryPercent,
                      endBatteryPercent: session.endBatteryPercent,
                    });
                  }}
                  className="flex items-center gap-2 px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl font-semibold transition-colors border border-indigo-100"
                >
                  <Calculator className="w-4 h-4" />
                  Simuler
                </button>
              )}
              <button
                onClick={() => {
                  onClose();
                  onEdit(session);
                }}
                className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold transition-colors"
              >
                <Edit2 className="w-4 h-4" />
                Modifier
              </button>
              <button onClick={onClose} className="px-6 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold transition-colors">
                Fermer
              </button>
            </div>
          </div>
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
