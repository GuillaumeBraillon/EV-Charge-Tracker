import React, { useState, useEffect, useRef } from "react";
import { ChargingSession, ChargingNetwork, GlobalStats } from "../types";
import { Save, X, Loader2, MessageSquare, StopCircle, Zap, MapPin, CreditCard, ChevronRight, ChevronLeft, Trash2, RefreshCw } from "lucide-react";
import { DRAFT_KEY } from "../App";
import { ConfirmModal } from "./ConfirmModal";
import { N8nBadge } from "./ui/N8nBadge";
import { RangeSlider } from "./ui/RangeSlider";
import { logger } from "../services/logger";
import { networkDisplayLabel } from "../services/sessionCalculations";
import { NetworkService } from "../services/networkService";

type ViteImportMeta = ImportMeta & {
  env?: Record<string, string | boolean | undefined>;
};

interface AddSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  lastSession: ChargingSession | null;
  initialData?: ChargingSession | null; // Used for EDITING
  defaultValues?: Partial<ChargingSession> | null; // Used for DUPLICATING
  sessions: ChargingSession[];
  existingLocations: string[];
  networks: ChargingNetwork[];
  existingPaymentMethods: string[];
  stats: GlobalStats;
  onSubmit: (session: Omit<ChargingSession, "id">) => Promise<void>;
}

type N8nFeedbackKind = "success" | "warning" | "error";

interface N8nFeedback {
  kind: N8nFeedbackKind;
  message: string;
}

// Helper: Convert Date (or UTC string) to Local ISO String (YYYY-MM-DDThh:mm)
const toLocalISOString = (dateStr?: string) => {
  const date = dateStr ? new Date(dateStr) : new Date();
  const offset = date.getTimezoneOffset() * 60000;
  const localDate = new Date(date.getTime() - offset);
  return localDate.toISOString().slice(0, 16);
};

const START_SESSION_WEBHOOK_VALUE = "startSession";
const END_SESSION_WEBHOOK_VALUE = "endSession";
const MILEAGE_WEBHOOK_VALUE_KEY = "vehicleTotalKm";
const START_BATTERY_PERCENT_WEBHOOK_VALUE_KEY = "startBatteryPercent";
const END_BATTERY_PERCENT_WEBHOOK_VALUE_KEY = "endBatteryPercent";
const DEFAULT_START_BATTERY_PERCENT = 20;
const DEFAULT_END_BATTERY_PERCENT = 80;

const parseWebhookNumber = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;

  const normalized = value.trim().replace(",", ".");
  if (!normalized) return null;

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
};

const parseWebhookPayload = (rawPayload: string): unknown => {
  const trimmed = rawPayload.trim();
  if (!trimmed) return null;

  try {
    return JSON.parse(trimmed);
  } catch {
    return trimmed;
  }
};

const asWebhookRecord = (payload: unknown): Record<string, unknown> | null => {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) return null;
  return payload as Record<string, unknown>;
};

const normalizeBatteryPercent = (value: number | null): number | null => {
  if (value === null) return null;
  const rounded = Math.round(value);
  return Math.max(0, Math.min(100, rounded));
};

const extractWebhookNumber = (payload: unknown, requestedKey: string, depth = 0): number | null => {
  if (depth > 4) return null;

  const direct = parseWebhookNumber(payload);
  if (direct !== null) return direct;

  if (Array.isArray(payload)) {
    for (const item of payload) {
      const extracted = extractWebhookNumber(item, requestedKey, depth + 1);
      if (extracted !== null) return extracted;
    }
    return null;
  }

  if (typeof payload !== "object" || payload === null) return null;

  const record = payload as Record<string, unknown>;
  for (const key of [requestedKey, "value", "state", "result"]) {
    if (!(key in record)) continue;
    const extracted = parseWebhookNumber(record[key]);
    if (extracted !== null) return extracted;
  }

  for (const nested of Object.values(record)) {
    if (!Array.isArray(nested) && (typeof nested !== "object" || nested === null)) continue;
    const extracted = extractWebhookNumber(nested, requestedKey, depth + 1);
    if (extracted !== null) return extracted;
  }

  return null;
};

const hasWebhookKey = (payload: unknown, requestedKey: string, depth = 0): boolean => {
  if (depth > 4) return false;

  if (Array.isArray(payload)) {
    return payload.some((item) => hasWebhookKey(item, requestedKey, depth + 1));
  }

  if (typeof payload !== "object" || payload === null) return false;

  const record = payload as Record<string, unknown>;
  if (requestedKey in record) return true;

  return Object.values(record).some((nested) => {
    if (!Array.isArray(nested) && (typeof nested !== "object" || nested === null)) return false;
    return hasWebhookKey(nested, requestedKey, depth + 1);
  });
};

export const AddSessionModal: React.FC<AddSessionModalProps> = ({
  isOpen,
  onClose,
  lastSession,
  initialData,
  defaultValues,
  sessions,
  existingLocations,
  networks,
  existingPaymentMethods,
  onSubmit,
}) => {
  type SessionFormState = {
    startTime: string;
    location: string;
    paymentCard: string;
    chargingNetworkId?: string;
    chargerType: "AC" | "DC";
    chargerPowerKw: number;
    startBatteryPercent: number;
    endBatteryPercent: number;
    kwhRecharged: number | string;
    sessionCostEur: number | string;
    vehicleTotalKm: number | string;
    sessionDurationMin: number | string;
    remarks: string;
  };

  const [loading, setLoading] = useState(false);
  const [autofilled, setAutofilled] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [showConfirmCancel, setShowConfirmCancel] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [networkInput, setNetworkInput] = useState("");
  const [isFetchingStartSessionData, setIsFetchingStartSessionData] = useState(false);
  const [isVehicleKmFromN8n, setIsVehicleKmFromN8n] = useState(false);
  const [isVehicleKmMissingFromN8n, setIsVehicleKmMissingFromN8n] = useState(false);
  const [isStartBatteryPercentFromN8n, setIsStartBatteryPercentFromN8n] = useState(false);
  const [isStartBatteryPercentMissingFromN8n, setIsStartBatteryPercentMissingFromN8n] = useState(false);
  const [isFetchingEndSessionData, setIsFetchingEndSessionData] = useState(false);
  const [isEndBatteryPercentFromN8n, setIsEndBatteryPercentFromN8n] = useState(false);
  const [isEndBatteryPercentMissingFromN8n, setIsEndBatteryPercentMissingFromN8n] = useState(false);
  const [startBatteryN8nFeedback, setStartBatteryN8nFeedback] = useState<N8nFeedback | null>(null);
  const [vehicleKmN8nFeedback, setVehicleKmN8nFeedback] = useState<N8nFeedback | null>(null);
  const [endN8nFeedback, setEndN8nFeedback] = useState<N8nFeedback | null>(null);

  // STEPPER STATE: 'start' (Context, Battery Start) -> 'end' (Battery End, Cost, Odo)
  const [step, setStep] = useState<"start" | "end">("start");

  // On garde une ref de la session précédente pour les calculs et pré-remplissages, même si elle change pendant que le modal est ouvert (ex: on enregistre une session avec une date antérieure)
  const lastSessionRef = useRef(lastSession);
  const lastFetchedVehicleKmRef = useRef<number | null>(null);
  const lastFetchedStartBatteryPercentRef = useRef<number | null>(null);
  const lastFetchedEndBatteryPercentRef = useRef<number | null>(null);
  const vehicleTotalKmRef = useRef<SessionFormState["vehicleTotalKm"]>("");
  const startBatteryPercentRef = useRef<number>(DEFAULT_START_BATTERY_PERCENT);
  const endBatteryPercentRef = useRef<number>(DEFAULT_END_BATTERY_PERCENT);
  const getNetworkLabelById = React.useCallback(
    (chargingNetworkId?: string) => {
      if (!chargingNetworkId) return "";
      const network = networks.find((n) => n.id === chargingNetworkId);
      return network ? networkDisplayLabel(network) : "";
    },
    [networks]
  );

  // STEP 1 → STEP 2: Validation basique avant de passer à la suite
  // Generate defaults
  const getDefaults = React.useCallback(
    (): SessionFormState => ({
      startTime: toLocalISOString(),
      location: "",
      paymentCard: "",
      chargingNetworkId: undefined as string | undefined,
      chargerType: "DC" as "AC" | "DC",
      chargerPowerKw: 0 as number,
      startBatteryPercent: DEFAULT_START_BATTERY_PERCENT as number,
      endBatteryPercent: DEFAULT_END_BATTERY_PERCENT as number,
      kwhRecharged: "" as number | string,
      sessionCostEur: "" as number | string,
      vehicleTotalKm: "" as number | string,
      sessionDurationMin: "" as number | string,
      remarks: "",
    }),
    []
  );

  // Form State: On stocke tout dans un seul objet pour faciliter la gestion et le reset. Les champs sont tous pré-remplis pour éviter les problèmes de controlled/uncontrolled inputs.
  const [form, setForm] = useState(getDefaults());

  // RÉINITIALISATION À L'OUVERTURE : 3 scénarios
  useEffect(() => {
    if (isOpen) {
      lastFetchedVehicleKmRef.current = null;
      lastFetchedStartBatteryPercentRef.current = null;
      lastFetchedEndBatteryPercentRef.current = null;
      setIsFetchingStartSessionData(false);
      setIsVehicleKmFromN8n(false);
      setIsVehicleKmMissingFromN8n(false);
      setIsStartBatteryPercentFromN8n(false);
      setIsStartBatteryPercentMissingFromN8n(false);
      setIsFetchingEndSessionData(false);
      setIsEndBatteryPercentFromN8n(false);
      setIsEndBatteryPercentMissingFromN8n(false);
      setStartBatteryN8nFeedback(null);
      setVehicleKmN8nFeedback(null);
      setEndN8nFeedback(null);
      if (initialData) {
        // EDIT MODE
        setForm({
          ...getDefaults(), // Ensure structure
          ...initialData,
          startTime: toLocalISOString(initialData.startTime),
          // Ensure numbers are numbers
          startBatteryPercent: Number(initialData.startBatteryPercent),
          endBatteryPercent: Number(initialData.endBatteryPercent),
        });
        setNetworkInput(getNetworkLabelById(initialData.chargingNetworkId));
        setHasDraft(false);
        setStep("start"); // Or smart detect? Let's start at beginning for edit
      } else if (defaultValues) {
        // DUPLICATE MODE
        setForm({
          ...getDefaults(),
          ...defaultValues,
        });
        setNetworkInput(getNetworkLabelById(defaultValues.chargingNetworkId));
        setHasDraft(false);
        setStep("start");
      } else {
        // NEW MODE: Check for Draft
        const savedDraft = localStorage.getItem(DRAFT_KEY);
        if (savedDraft) {
          try {
            const parsed = JSON.parse(savedDraft);
            const { network: _legacyNetwork, ...draftData } = parsed as SessionFormState & { network?: string };
            setForm({ ...getDefaults(), ...draftData });
            setNetworkInput(getNetworkLabelById(draftData.chargingNetworkId));
            setHasDraft(true);

            // Smart Resume: If location is set, assume we want to finish
            if (draftData.location && draftData.chargingNetworkId) {
              setStep("end");
            } else {
              setStep("start");
            }
          } catch {
            setForm(getDefaults());
            setNetworkInput("");
          }
        } else {
          setForm(getDefaults());
          setNetworkInput("");
          setHasDraft(false);
          setStep("start");
        }
      }
      setIsLoaded(true);
    } else {
      setIsLoaded(false);
      setNetworkInput("");
      lastFetchedVehicleKmRef.current = null;
      lastFetchedStartBatteryPercentRef.current = null;
      lastFetchedEndBatteryPercentRef.current = null;
      setIsFetchingStartSessionData(false);
      setIsVehicleKmFromN8n(false);
      setIsVehicleKmMissingFromN8n(false);
      setIsStartBatteryPercentFromN8n(false);
      setIsStartBatteryPercentMissingFromN8n(false);
      setIsFetchingEndSessionData(false);
      setIsEndBatteryPercentFromN8n(false);
      setIsEndBatteryPercentMissingFromN8n(false);
      setStartBatteryN8nFeedback(null);
      setVehicleKmN8nFeedback(null);
      setEndN8nFeedback(null);
      // Reset step on close to ensure fresh start animation next time
      setTimeout(() => setStep("start"), 300);
    }
  }, [isOpen, initialData, defaultValues, getDefaults, getNetworkLabelById]);

  // AUTO-SAVE DRAFT
  useEffect(() => {
    if (isOpen && isLoaded && !initialData && !defaultValues) {
      const timeoutId = setTimeout(() => {
        // Save everything to local storage
        localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
      }, 500);
      return () => clearTimeout(timeoutId);
    }
  }, [form, isOpen, isLoaded, initialData, defaultValues]);

  // Si la session précédente change pendant que le modal est ouvert (ex: on enregistre une session avec une date antérieure), on met à jour le mileage de départ et ré-estime le kilométrage
  useEffect(() => {
    if (isOpen) {
      lastSessionRef.current = lastSession;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const canAutofillVehicleMileage = React.useCallback((currentValue: SessionFormState["vehicleTotalKm"]) => {
    if (currentValue === "") return true;
    if (lastFetchedVehicleKmRef.current === null) return false;
    return Number(currentValue) === lastFetchedVehicleKmRef.current;
  }, []);

  const canAutofillStartBatteryPercent = React.useCallback((currentValue: number) => {
    if (currentValue === DEFAULT_START_BATTERY_PERCENT) return true;
    if (lastFetchedStartBatteryPercentRef.current === null) return false;
    return Number(currentValue) === lastFetchedStartBatteryPercentRef.current;
  }, []);

  const canAutofillEndBatteryPercent = React.useCallback((currentValue: number) => {
    if (currentValue === DEFAULT_END_BATTERY_PERCENT) return true;
    if (lastFetchedEndBatteryPercentRef.current === null) return false;
    return Number(currentValue) === lastFetchedEndBatteryPercentRef.current;
  }, []);

  const classifyWebhookError = React.useCallback((error: unknown, didTimeout: boolean, signalAborted: boolean, flow: "startSession" | "endSession") => {
    const flowLabel = flow === "startSession" ? "Batterie Depart / Kilometrage" : "Batterie Fin / Kilometrage";

    if (didTimeout) {
      return {
        kind: "error" as const,
        message: `N8N n'a pas repondu a temps pour ${flowLabel}. Verifiez l'accessibilite de N8N.`,
      };
    }

    if (signalAborted) return null;

    if (error instanceof Error && error.message.startsWith("HTTP")) {
      return {
        kind: "error" as const,
        message: `N8N est joignable mais a renvoye ${error.message} pour ${flowLabel}.`,
      };
    }

    if (error instanceof TypeError) {
      return {
        kind: "error" as const,
        message: `Impossible de joindre N8N pour ${flowLabel}. Verifiez l'URL webhook, le reseau ou CORS.`,
      };
    }

    return {
      kind: "error" as const,
      message: `Erreur technique lors de la recuperation ${flowLabel}. Consultez les logs.`,
    };
  }, []);

  const fetchStartSessionData = React.useCallback(
    async ({ startTimeIso, forceApply }: { startTimeIso: string; forceApply: boolean }) => {
      const env = (import.meta as ViteImportMeta).env;
      const webhookBaseUrl = env?.VITE_HA_WEBHOOK_GETVALUES_URL as string | undefined;
      if (!webhookBaseUrl) {
        setStartBatteryN8nFeedback({
          kind: "warning",
          message: "Webhook N8N non configure (VITE_HA_WEBHOOK_GETVALUES_URL absent).",
        });
        setVehicleKmN8nFeedback({
          kind: "warning",
          message: "Webhook N8N non configure (VITE_HA_WEBHOOK_GETVALUES_URL absent).",
        });
        return;
      }

      const abortController = new AbortController();
      let didTimeout = false;
      const timeoutId = window.setTimeout(() => {
        didTimeout = true;
        abortController.abort();
      }, 8000);

      setIsFetchingStartSessionData(true);
      setIsVehicleKmFromN8n(false);
      setIsVehicleKmMissingFromN8n(false);
      setIsStartBatteryPercentFromN8n(false);
      setIsStartBatteryPercentMissingFromN8n(false);
      setStartBatteryN8nFeedback(null);
      setVehicleKmN8nFeedback(null);

      try {
        const url = new URL(webhookBaseUrl);
        url.searchParams.set("time", startTimeIso);
        url.searchParams.set("value", START_SESSION_WEBHOOK_VALUE);

        logger.log("Start session N8N request", {
          requestUrl: url.toString(),
          startTimeIso,
        });

        const response = await fetch(url.toString(), {
          method: "GET",
          signal: abortController.signal,
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const rawPayload = await response.text();
        const payload = parseWebhookPayload(rawPayload);
        const payloadRecord = asWebhookRecord(payload);
        const fetchedMileage = payloadRecord
          ? parseWebhookNumber(payloadRecord[MILEAGE_WEBHOOK_VALUE_KEY])
          : extractWebhookNumber(payload, MILEAGE_WEBHOOK_VALUE_KEY);
        const fetchedStartBatteryPercent = payloadRecord
          ? parseWebhookNumber(payloadRecord[START_BATTERY_PERCENT_WEBHOOK_VALUE_KEY])
          : extractWebhookNumber(payload, START_BATTERY_PERCENT_WEBHOOK_VALUE_KEY);
        const hasMileageKey = payloadRecord ? MILEAGE_WEBHOOK_VALUE_KEY in payloadRecord : hasWebhookKey(payload, MILEAGE_WEBHOOK_VALUE_KEY);
        const hasStartBatteryPercentKey = payloadRecord
          ? START_BATTERY_PERCENT_WEBHOOK_VALUE_KEY in payloadRecord
          : hasWebhookKey(payload, START_BATTERY_PERCENT_WEBHOOK_VALUE_KEY);

        if (fetchedMileage === null && fetchedStartBatteryPercent === null && !hasMileageKey && !hasStartBatteryPercentKey) {
          setIsVehicleKmMissingFromN8n(true);
          setIsStartBatteryPercentMissingFromN8n(true);
          setStartBatteryN8nFeedback({
            kind: "warning",
            message: "N8N est joignable, mais Home Assistant n'a renvoye aucune valeur exploitable pour Batterie Depart.",
          });
          setVehicleKmN8nFeedback({
            kind: "warning",
            message: "N8N est joignable, mais Home Assistant n'a renvoye aucune valeur exploitable pour Kilometrage.",
          });
          return;
        }

        const normalizedMileage = fetchedMileage !== null ? Math.round(fetchedMileage) : null;
        const normalizedStartBatteryPercent = normalizeBatteryPercent(fetchedStartBatteryPercent);
        const allowMileageApply = forceApply || canAutofillVehicleMileage(vehicleTotalKmRef.current);
        const allowStartApply = forceApply || canAutofillStartBatteryPercent(startBatteryPercentRef.current);
        const shouldApplyMileage = normalizedMileage !== null && allowMileageApply;
        const shouldApplyStartBatteryPercent = normalizedStartBatteryPercent !== null && allowStartApply;
        const shouldMarkVehicleKmMissing = hasMileageKey && normalizedMileage === null && allowMileageApply;
        const shouldMarkStartBatteryPercentMissing = hasStartBatteryPercentKey && normalizedStartBatteryPercent === null && allowStartApply;

        setForm((prev) => {
          const nextVehicleTotalKm = shouldApplyMileage ? normalizedMileage : prev.vehicleTotalKm;
          const nextStartBatteryPercent = shouldApplyStartBatteryPercent ? normalizedStartBatteryPercent : prev.startBatteryPercent;

          if (nextVehicleTotalKm === prev.vehicleTotalKm && nextStartBatteryPercent === prev.startBatteryPercent) {
            return prev;
          }

          if (shouldApplyMileage && normalizedMileage !== null) {
            lastFetchedVehicleKmRef.current = normalizedMileage;
          }
          if (shouldApplyStartBatteryPercent && normalizedStartBatteryPercent !== null) {
            lastFetchedStartBatteryPercentRef.current = normalizedStartBatteryPercent;
          }

          return {
            ...prev,
            vehicleTotalKm: nextVehicleTotalKm,
            startBatteryPercent: nextStartBatteryPercent,
          };
        });

        setIsVehicleKmFromN8n(shouldApplyMileage);
        setIsVehicleKmMissingFromN8n(shouldMarkVehicleKmMissing);
        setIsStartBatteryPercentFromN8n(shouldApplyStartBatteryPercent);
        setIsStartBatteryPercentMissingFromN8n(shouldMarkStartBatteryPercentMissing);

        if (shouldApplyStartBatteryPercent) {
          setStartBatteryN8nFeedback({ kind: "success", message: "Donnee Batterie Depart recuperee depuis N8N." });
        } else if (shouldMarkStartBatteryPercentMissing) {
          setStartBatteryN8nFeedback({ kind: "warning", message: "N8N a repondu, mais la donnee Batterie Depart est absente ou invalide." });
        } else {
          setStartBatteryN8nFeedback({
            kind: "warning",
            message: "N8N a repondu, mais la donnee Batterie Depart n'a pas ete appliquee (valeur deja personnalisee).",
          });
        }

        if (shouldApplyMileage) {
          setVehicleKmN8nFeedback({ kind: "success", message: "Donnee Kilometrage recuperee depuis N8N." });
        } else if (shouldMarkVehicleKmMissing) {
          setVehicleKmN8nFeedback({ kind: "warning", message: "N8N a repondu, mais la donnee Kilometrage est absente ou invalide." });
        } else {
          setVehicleKmN8nFeedback({
            kind: "warning",
            message: "N8N a repondu, mais la donnee Kilometrage n'a pas ete appliquee (valeur deja personnalisee).",
          });
        }
      } catch (error) {
        const feedback = classifyWebhookError(error, didTimeout, abortController.signal.aborted, "startSession");
        if (feedback) {
          setStartBatteryN8nFeedback(feedback);
          setVehicleKmN8nFeedback(feedback);
          logger.warn("Start session N8N request failed", error);
        }
      } finally {
        window.clearTimeout(timeoutId);
        if (!abortController.signal.aborted || didTimeout) {
          setIsFetchingStartSessionData(false);
        }
      }
    },
    [canAutofillStartBatteryPercent, canAutofillVehicleMileage, classifyWebhookError]
  );

  const fetchEndSessionData = React.useCallback(
    async ({ forceApply }: { forceApply: boolean }) => {
      const env = (import.meta as ViteImportMeta).env;
      const webhookBaseUrl = env?.VITE_HA_WEBHOOK_GETVALUES_URL as string | undefined;
      if (!webhookBaseUrl) {
        setEndN8nFeedback({
          kind: "warning",
          message: "Webhook N8N non configure (VITE_HA_WEBHOOK_GETVALUES_URL absent).",
        });
        return;
      }

      const currentTimeIso = new Date().toISOString();
      const abortController = new AbortController();
      let didTimeout = false;
      const timeoutId = window.setTimeout(() => {
        didTimeout = true;
        abortController.abort();
      }, 8000);

      setIsFetchingEndSessionData(true);
      setIsEndBatteryPercentFromN8n(false);
      setIsEndBatteryPercentMissingFromN8n(false);
      setEndN8nFeedback(null);

      try {
        const url = new URL(webhookBaseUrl);
        url.searchParams.set("time", currentTimeIso);
        url.searchParams.set("value", END_SESSION_WEBHOOK_VALUE);

        logger.log("End session N8N request", { requestUrl: url.toString(), currentTimeIso });

        const response = await fetch(url.toString(), { method: "GET", signal: abortController.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const rawPayload = await response.text();
        const payload = parseWebhookPayload(rawPayload);
        const payloadRecord = asWebhookRecord(payload);
        const fetchedEndBatteryPercent = payloadRecord
          ? parseWebhookNumber(payloadRecord[END_BATTERY_PERCENT_WEBHOOK_VALUE_KEY])
          : extractWebhookNumber(payload, END_BATTERY_PERCENT_WEBHOOK_VALUE_KEY);
        const fetchedMileage = payloadRecord
          ? parseWebhookNumber(payloadRecord[MILEAGE_WEBHOOK_VALUE_KEY])
          : extractWebhookNumber(payload, MILEAGE_WEBHOOK_VALUE_KEY);
        const hasEndBatteryPercentKey = payloadRecord
          ? END_BATTERY_PERCENT_WEBHOOK_VALUE_KEY in payloadRecord
          : hasWebhookKey(payload, END_BATTERY_PERCENT_WEBHOOK_VALUE_KEY);
        const hasMileageKey = payloadRecord ? MILEAGE_WEBHOOK_VALUE_KEY in payloadRecord : hasWebhookKey(payload, MILEAGE_WEBHOOK_VALUE_KEY);

        if (fetchedEndBatteryPercent === null && fetchedMileage === null && !hasEndBatteryPercentKey && !hasMileageKey) {
          setIsEndBatteryPercentMissingFromN8n(true);
          setIsVehicleKmMissingFromN8n(true);
          setEndN8nFeedback({
            kind: "warning",
            message: "N8N est joignable, mais Home Assistant n'a renvoye aucune valeur exploitable pour Batterie Fin.",
          });
          setVehicleKmN8nFeedback({
            kind: "warning",
            message: "N8N est joignable, mais Home Assistant n'a renvoye aucune valeur exploitable pour Kilometrage.",
          });
          return;
        }

        const normalizedEndBatteryPercent = normalizeBatteryPercent(fetchedEndBatteryPercent);
        const normalizedMileage = fetchedMileage !== null ? Math.round(fetchedMileage) : null;
        const allowEndApply = forceApply || canAutofillEndBatteryPercent(endBatteryPercentRef.current);
        const allowMileageApply = forceApply || canAutofillVehicleMileage(vehicleTotalKmRef.current);
        const shouldApplyEndBattery = normalizedEndBatteryPercent !== null && allowEndApply;
        const shouldApplyMileage = normalizedMileage !== null && allowMileageApply;
        const shouldMarkEndMissing = normalizedEndBatteryPercent === null && hasEndBatteryPercentKey && allowEndApply;
        const shouldMarkMileageMissing = normalizedMileage === null && hasMileageKey && allowMileageApply;

        setForm((prev) => {
          const nextEndBatteryPercent = shouldApplyEndBattery ? normalizedEndBatteryPercent : prev.endBatteryPercent;
          const nextVehicleTotalKm = shouldApplyMileage ? normalizedMileage : prev.vehicleTotalKm;

          if (nextEndBatteryPercent === prev.endBatteryPercent && nextVehicleTotalKm === prev.vehicleTotalKm) {
            return prev;
          }

          return {
            ...prev,
            endBatteryPercent: nextEndBatteryPercent,
            vehicleTotalKm: nextVehicleTotalKm,
          };
        });

        if (shouldApplyEndBattery && normalizedEndBatteryPercent !== null) {
          lastFetchedEndBatteryPercentRef.current = normalizedEndBatteryPercent;
        }
        if (shouldApplyMileage && normalizedMileage !== null) {
          lastFetchedVehicleKmRef.current = normalizedMileage;
        }

        setIsEndBatteryPercentFromN8n(shouldApplyEndBattery);
        setIsEndBatteryPercentMissingFromN8n(shouldMarkEndMissing);
        setIsVehicleKmFromN8n(shouldApplyMileage);
        setIsVehicleKmMissingFromN8n(shouldMarkMileageMissing);

        if (shouldApplyEndBattery) {
          setEndN8nFeedback({ kind: "success", message: "Donnee Batterie Fin recuperee depuis N8N." });
        } else if (shouldMarkEndMissing) {
          setEndN8nFeedback({ kind: "warning", message: "N8N a repondu, mais la donnee Batterie Fin est absente ou invalide." });
        } else {
          setEndN8nFeedback({
            kind: "warning",
            message: "N8N a repondu, mais la donnee Batterie Fin n'a pas ete appliquee (valeur deja personnalisee).",
          });
        }

        if (shouldApplyMileage) {
          setVehicleKmN8nFeedback({ kind: "success", message: "Donnee Kilometrage recuperee depuis N8N." });
        } else if (shouldMarkMileageMissing) {
          setVehicleKmN8nFeedback({ kind: "warning", message: "N8N a repondu, mais la donnee Kilometrage est absente ou invalide." });
        } else {
          setVehicleKmN8nFeedback({
            kind: "warning",
            message: "N8N a repondu, mais la donnee Kilometrage n'a pas ete appliquee (valeur deja personnalisee).",
          });
        }
      } catch (error) {
        const feedback = classifyWebhookError(error, didTimeout, abortController.signal.aborted, "endSession");
        if (feedback) {
          setEndN8nFeedback(feedback);
          setVehicleKmN8nFeedback(feedback);
          logger.warn("End session N8N request failed", error);
        }
      } finally {
        window.clearTimeout(timeoutId);
        if (!abortController.signal.aborted || didTimeout) {
          setIsFetchingEndSessionData(false);
        }
      }
    },
    [canAutofillEndBatteryPercent, canAutofillVehicleMileage, classifyWebhookError]
  );

  useEffect(() => {
    vehicleTotalKmRef.current = form.vehicleTotalKm;
    startBatteryPercentRef.current = form.startBatteryPercent;
    endBatteryPercentRef.current = form.endBatteryPercent;
  }, [form.vehicleTotalKm, form.startBatteryPercent, form.endBatteryPercent]);

  useEffect(() => {
    if (!isOpen || !isLoaded || initialData) return;

    const startTimestamp = Date.parse(form.startTime);
    if (Number.isNaN(startTimestamp)) return;
    const shouldAutofillVehicleMileage = canAutofillVehicleMileage(vehicleTotalKmRef.current);
    const shouldAutofillStartBatteryPercent = canAutofillStartBatteryPercent(startBatteryPercentRef.current);
    if (!shouldAutofillVehicleMileage && !shouldAutofillStartBatteryPercent) return;

    const startTimeIso = new Date(startTimestamp).toISOString();

    const timeoutId = window.setTimeout(async () => {
      await fetchStartSessionData({ startTimeIso, forceApply: false });
    }, 400);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [isOpen, isLoaded, initialData, form.startTime, canAutofillVehicleMileage, canAutofillStartBatteryPercent, fetchStartSessionData]);

  // END SESSION: Fetch du SOC fin de recharge depuis N8N lors du passage à l'étape 2
  useEffect(() => {
    if (!isOpen || !isLoaded || initialData || step !== "end") return;

    // Calcul automatique de la durée si le champ est vide
    const startTimestamp = Date.parse(form.startTime);
    if (!Number.isNaN(startTimestamp) && form.sessionDurationMin === "") {
      const durationMin = Math.round((Date.now() - startTimestamp) / 60000);
      if (durationMin > 0) {
        setForm((prev) => ({ ...prev, sessionDurationMin: durationMin }));
      }
    }

    if (!canAutofillEndBatteryPercent(endBatteryPercentRef.current)) return;

    const fetchEndData = async () => {
      await fetchEndSessionData({ forceApply: false });
    };

    void fetchEndData();
  }, [isOpen, isLoaded, initialData, step, form.startTime, form.sessionDurationMin, canAutofillEndBatteryPercent, fetchEndSessionData]);

  // FOCUS INPUT: Scroll pour éviter le clavier sur mobile
  const handleInputFocus = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    // Use 'start' block to put input at top of view (avoiding keyboard)
    // 'scroll-mt-24' CSS class provides margin for header
    const target = e.target;
    setTimeout(() => {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 400);
  };

  // STEP 1 → STEP 2: Validation basique avant de passer à la suite
  const handleCancelClick = () => {
    setShowConfirmCancel(true);
  };

  // Confirmation de l'annulation : on efface le brouillon et on réinitialise
  const confirmCancel = () => {
    // Clear local storage logic must happen and prevent auto-save from recreating it immediately
    localStorage.removeItem(DRAFT_KEY);
    setForm(getDefaults());
    setNetworkInput("");
    setHasDraft(false);
    setShowConfirmCancel(false);
    // Important: Close modal directly
    onClose();
  };

  // Handle le changement de lieu : on cherche une visite précédente au même endroit pour pré-remplir le réseau, la carte et le type de chargeur
  const handleLocationChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newLocation = e.target.value;
    let updates: Partial<typeof form> = {};
    let matched = false;

    // Autofill depuis une visite précédente au même lieu
    if (!initialData) {
      const previousVisit = sessions.find((s) => s.location.toLowerCase() === newLocation.toLowerCase());
      if (previousVisit) {
        // On cherche le réseau correspondant via networkId (source de vérité)
        const linkedNetwork = previousVisit.chargingNetworkId ? networks.find((n) => n.id === previousVisit.chargingNetworkId) : null;
        updates = {
          chargingNetworkId: previousVisit.chargingNetworkId,
          paymentCard: previousVisit.paymentCard,
          chargerType: previousVisit.chargerType,
          chargerPowerKw: previousVisit.chargerPowerKw,
        };
        setNetworkInput(linkedNetwork ? networkDisplayLabel(linkedNetwork) : "");
        matched = true;
      }
    }

    setForm((prev) => ({ ...prev, location: newLocation, ...updates }));
    if (matched) {
      setAutofilled(true);
      setTimeout(() => setAutofilled(false), 3000);
    }
  };

  /**
   * Résout le chargingNetworkId depuis le texte saisi dans l'input réseau.
   * Cherche d'abord une correspondance exacte sur le label affiché,
   * puis une correspondance sur le nom seul (pour les chips rapides).
   */
  const resolveNetworkFromLabel = (label: string): { chargingNetworkId?: string; chargerType: "AC" | "DC"; chargerPowerKw: number } => {
    const trimmedLabel = label.trim();
    const normalizedLabel = trimmedLabel.toLowerCase();

    // Correspondance exacte sur le label "Nom - TYPE PWkW"
    const exact = networks.find((n) => networkDisplayLabel(n).toLowerCase() === normalizedLabel);
    if (exact) {
      return { chargingNetworkId: exact.id, chargerType: exact.chargerType, chargerPowerKw: exact.powerKw };
    }
    // Correspondance sur le nom seul (chip rapide ou saisie partielle)
    const byName = networks.find((n) => n.name.toLowerCase() === normalizedLabel);
    if (byName) {
      return { chargingNetworkId: byName.id, chargerType: byName.chargerType, chargerPowerKw: byName.powerKw };
    }
    // Aucun réseau trouvé : on préserve l'ac/dc et la puissance si déjà renseignés
    return { chargingNetworkId: undefined, chargerType: form.chargerType, chargerPowerKw: form.chargerPowerKw };
  };

  const resolveNetworkForCurrentSelection = React.useCallback(
    (currentNetworkInput: string, currentForm: SessionFormState) => {
      const trimmedInput = currentNetworkInput.trim();
      const normalizedInput = trimmedInput.toLowerCase();

      const selectedNetwork = currentForm.chargingNetworkId ? networks.find((n) => n.id === currentForm.chargingNetworkId) : null;
      if (selectedNetwork && selectedNetwork.chargerType === currentForm.chargerType && selectedNetwork.powerKw === currentForm.chargerPowerKw) {
        return selectedNetwork;
      }

      if (trimmedInput) {
        const exactLabelMatch = networks.find(
          (n) =>
            networkDisplayLabel(n).toLowerCase() === normalizedInput && n.chargerType === currentForm.chargerType && n.powerKw === currentForm.chargerPowerKw
        );
        if (exactLabelMatch) return exactLabelMatch;

        const exactNameMatch = networks.find(
          (n) => n.name.toLowerCase() === normalizedInput && n.chargerType === currentForm.chargerType && n.powerKw === currentForm.chargerPowerKw
        );
        if (exactNameMatch) return exactNameMatch;
      }

      if (!trimmedInput) {
        return networks.find((n) => n.chargerType === currentForm.chargerType && n.powerKw === currentForm.chargerPowerKw) ?? null;
      }

      return null;
    },
    [networks]
  );

  React.useEffect(() => {
    if (!isOpen) return;

    const matchedNetwork = resolveNetworkForCurrentSelection(networkInput, form);
    if (matchedNetwork?.id && matchedNetwork.id !== form.chargingNetworkId) {
      setForm((prev) => ({ ...prev, chargingNetworkId: matchedNetwork.id }));
      setNetworkInput(networkDisplayLabel(matchedNetwork));
    }
  }, [form.chargerType, form.chargerPowerKw, form.chargingNetworkId, isOpen, networkInput, resolveNetworkForCurrentSelection]);

  // handleSubmit doit calculer les champs dérivés avant d'appeler onSubmit, pour que la session soit enregistrée avec toutes les données nécessaires (notamment consommation kWh/100km)
  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoading(true);
    try {
      const matchedNetwork = resolveNetworkForCurrentSelection(networkInput, form);
      let activeNetwork = matchedNetwork ?? (form.chargingNetworkId ? networks.find((n) => n.id === form.chargingNetworkId) : null);

      // Si aucun réseau existant ne correspond au choix actuel, on crée un réseau à la volée
      if (!activeNetwork && networkInput.trim()) {
        activeNetwork = await NetworkService.addNetwork({
          name: networkInput.trim(),
          chargerType: form.chargerType,
          powerKw: form.chargerPowerKw || 50,
          color: "#3b82f6",
          notes: "",
          sampleCount: 0,
          pricingRules: [],
          fixedOverheadMin: 4,
          lossFactor: 0.1,
          efficiencyPreRamp: 0.8,
          efficiencyPostRamp: 0.4,
          rampDownThresholdPct: 80,
        });
      }

      if (!activeNetwork) {
        setErrorMsg("Veuillez saisir un réseau de recharge.");
        setLoading(false);
        return;
      }

      const payload: Omit<ChargingSession, "id"> = {
        startTime: new Date(form.startTime).toISOString(),
        location: form.location,
        paymentCard: form.paymentCard,
        chargingNetworkId: activeNetwork.id,
        chargerPowerKw: form.chargerPowerKw || activeNetwork.powerKw || 50,
        chargerType: form.chargerType,
        startBatteryPercent: Number(form.startBatteryPercent),
        endBatteryPercent: Number(form.endBatteryPercent),
        kwhRecharged: Number(form.kwhRecharged) || 0,
        sessionCostEur: Number(form.sessionCostEur) || 0,
        vehicleTotalKm: Number(form.vehicleTotalKm) || 0,
        sessionDurationMin: Number(form.sessionDurationMin) || 0,
        remarks: form.remarks,
      };

      await onSubmit(payload);

      if (!initialData) {
        localStorage.removeItem(DRAFT_KEY);
      }
      onClose();
    } catch (error) {
      logger.error(error);
      setErrorMsg("Une erreur technique est survenue lors de l'enregistrement. Veuillez réessayer.");
    } finally {
      setLoading(false);
    }
  };

  // handlePause : juste fermer le modal, la session n'est pas encore créée donc pas de risque de données incomplètes. Le brouillon est sauvegardé automatiquement, donc à la réouverture on retrouvera tout.
  const handlePause = () => {
    // Just close, useEffect handles save
    onClose();
  };

  if (!isOpen) return null;

  // Added scroll-mt-24 for better visibility when scrolled to top
  const inputClass =
    "w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none text-slate-800 text-base font-medium transition-all shadow-sm scroll-mt-24";
  const labelClass = "block text-xs font-bold text-slate-500 mb-1.5 ml-1 uppercase tracking-wide";

  // SUGGESTION CHIPS — 4 réseaux uniques par nom
  const quickNetworkObjects = networks
    .filter((n, i, arr) => arr.findIndex((x) => x.name === n.name) === i)
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 4);
  const quickCards = existingPaymentMethods.slice(0, 3);
  const quickPowerChips = Array.from(new Set(sessions.map((session) => session.chargerPowerKw))).sort((a, b) => a - b);
  const showStartBatteryPercentLoadingBadge = !initialData && isFetchingStartSessionData && canAutofillStartBatteryPercent(form.startBatteryPercent);
  const showVehicleKmLoadingBadge = !initialData && isFetchingStartSessionData;
  const showEndBatteryPercentLoadingBadge = !initialData && isFetchingEndSessionData && canAutofillEndBatteryPercent(form.endBatteryPercent);
  const n8nFeedbackClass = (kind: N8nFeedbackKind) => {
    if (kind === "success") return "text-emerald-700 bg-emerald-50 border-emerald-200";
    if (kind === "error") return "text-red-700 bg-red-50 border-red-200";
    return "text-amber-700 bg-amber-50 border-amber-200";
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/80 backdrop-blur-sm animate-in fade-in duration-200">
      {/* MAIN MODAL CONTAINER */}
      <div className="bg-white w-full sm:max-w-lg sm:rounded-3xl rounded-t-3xl shadow-2xl flex flex-col h-[90dvh] sm:h-auto sm:max-h-[90vh] overflow-hidden animate-in slide-in-from-bottom-10 duration-300">
        {/* HEADER */}
        <div className="px-5 py-4 border-b border-slate-100 flex justify-between items-center bg-white shrink-0 z-20">
          <div className="flex flex-col">
            <span className="text-xs font-bold text-blue-600 uppercase tracking-wider mb-0.5">
              {initialData ? "Modification" : hasDraft ? "Reprise session" : "Nouvelle recharge"}
            </span>
            <h3 className="text-xl font-bold text-slate-900 leading-none">{step === "start" ? "Début de charge" : "Fin de charge"}</h3>
          </div>

          <div className="flex gap-2">
            {!initialData && (form.location || form.chargingNetworkId || hasDraft) && (
              <button
                type="button"
                onClick={handleCancelClick}
                className="p-2 text-red-400 hover:text-red-600 bg-red-50 hover:bg-red-100 rounded-full transition-colors"
                title="Supprimer la saisie"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            )}
            <button onClick={onClose} className="p-2 bg-slate-100 rounded-full hover:bg-slate-200 text-slate-600 transition-colors">
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* PROGRESS BAR */}
        <div className="h-1 w-full bg-slate-100 flex">
          <div className={`h-full bg-blue-600 transition-all duration-500 ${step === "start" ? "w-1/2" : "w-full"}`}></div>
        </div>

        {/* CONTENT AREA */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-5 bg-white relative">
          {/* STEP 1: START */}
          <div className={`space-y-6 transition-all duration-300 ${step === "start" ? "opacity-100 translate-x-0" : "opacity-0 -translate-x-full hidden"}`}>
            {/* Date & Time */}
            <div>
              <label className={labelClass}>Date & Heure début</label>
              <input
                type="datetime-local"
                value={form.startTime}
                onChange={(e) => {
                  setIsVehicleKmFromN8n(false);
                  setIsVehicleKmMissingFromN8n(false);
                  setIsStartBatteryPercentFromN8n(false);
                  setIsStartBatteryPercentMissingFromN8n(false);
                  setStartBatteryN8nFeedback(null);
                  setVehicleKmN8nFeedback(null);
                  setForm({ ...form, startTime: e.target.value });
                }}
                onFocus={handleInputFocus}
                className={inputClass}
              />
            </div>

            {/* Location */}
            <div className="relative">
              <label className={labelClass}>
                Lieu
                {autofilled && <span className="ml-2 text-blue-600 animate-pulse text-[10px] bg-blue-50 px-1.5 py-0.5 rounded">Auto-complété</span>}
              </label>
              <div className="relative">
                <MapPin className="absolute left-3 top-3.5 w-5 h-5 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  list="locs"
                  placeholder="Ex: Aire de Mornas..."
                  value={form.location}
                  onChange={handleLocationChange}
                  onFocus={handleInputFocus}
                  className={`${inputClass} pl-10 pr-10`}
                  autoComplete="off"
                />
                {form.location && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, location: "" })}
                    className="absolute right-3 top-3.5 text-slate-300 hover:text-slate-500 p-1 rounded-full transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                <datalist id="locs">
                  {existingLocations.map((l, i) => (
                    <option key={i} value={l} />
                  ))}
                </datalist>
              </div>
            </div>

            {/* Network & Card Group */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Réseau</label>
                <div className="relative">
                  <input
                    type="text"
                    list="nets"
                    placeholder="Tesla..."
                    value={networkInput}
                    onChange={(e) => {
                      const label = e.target.value;
                      const resolved = resolveNetworkFromLabel(label);
                      setNetworkInput(label);
                      setForm((prev) => ({
                        ...prev,
                        chargingNetworkId: resolved.chargingNetworkId,
                        chargerType: resolved.chargerType,
                        chargerPowerKw: resolved.chargerPowerKw,
                      }));
                    }}
                    onFocus={handleInputFocus}
                    className={`${inputClass} pr-10`}
                  />
                  {networkInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setNetworkInput("");
                        setForm({ ...form, chargingNetworkId: undefined });
                      }}
                      className="absolute right-2 top-3.5 text-slate-300 hover:text-slate-500 p-1 rounded-full transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                {/* Datalist : affiche "Nom - TYPE PWkW" comme valeur sélectionnable */}
                <datalist id="nets">
                  {networks.map((n) => (
                    <option key={n.id} value={networkDisplayLabel(n)} />
                  ))}
                </datalist>
                {/* Quick Chips : sélectionne le réseau ET stocke chargingNetworkId */}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {quickNetworkObjects.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        setNetworkInput(networkDisplayLabel(n));
                        setForm((prev) => ({
                          ...prev,
                          chargingNetworkId: n.id,
                          chargerType: n.chargerType,
                          chargerPowerKw: n.powerKw,
                        }));
                      }}
                      className="text-[10px] bg-slate-50 border border-slate-200 px-2 py-1 rounded-full text-slate-600 active:bg-blue-100"
                    >
                      {n.name}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className={labelClass}>Carte Paiement</label>
                <div className="relative">
                  <input
                    type="text"
                    list="cards"
                    placeholder="Carte..."
                    value={form.paymentCard}
                    onChange={(e) => setForm({ ...form, paymentCard: e.target.value })}
                    onFocus={handleInputFocus}
                    className={`${inputClass} pr-10`}
                  />
                  {form.paymentCard && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, paymentCard: "" })}
                      className="absolute right-2 top-3.5 text-slate-300 hover:text-slate-500 p-1 rounded-full transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <datalist id="cards">
                  {existingPaymentMethods.map((c, i) => (
                    <option key={i} value={c} />
                  ))}
                </datalist>
                {/* Quick Chips */}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {quickCards.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setForm({ ...form, paymentCard: c })}
                      className="text-[10px] bg-slate-50 border border-slate-200 px-2 py-1 rounded-full text-slate-600 active:bg-blue-100"
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Charger Tech */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
              <label className={labelClass}>Type de borne & Puissance</label>
              <div className="flex gap-4 items-center">
                <div className="flex bg-white p-1 rounded-xl border border-slate-200 shadow-sm">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, chargerType: "AC" })}
                    className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${form.chargerType === "AC" ? "bg-blue-600 text-white shadow" : "text-slate-500 hover:bg-slate-50"}`}
                  >
                    AC
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, chargerType: "DC" })}
                    className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${form.chargerType === "DC" ? "bg-amber-500 text-white shadow" : "text-slate-500 hover:bg-slate-50"}`}
                  >
                    DC
                  </button>
                </div>
                <div className="relative flex-1">
                  <input
                    type="number"
                    placeholder="Puissance"
                    value={form.chargerPowerKw}
                    onChange={(e) => {
                      const value = e.target.value;
                      setForm({ ...form, chargerPowerKw: value === "" ? 0 : parseFloat(value) });
                    }}
                    onFocus={handleInputFocus}
                    className={`${inputClass} text-center font-bold`}
                  />
                  <span className="absolute right-3 top-1 text-slate-400 text-xs font-medium">kW</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 mt-3">
                {quickPowerChips.map((power) => (
                  <button
                    key={power}
                    type="button"
                    onClick={() => setForm({ ...form, chargerPowerKw: power })}
                    className={`text-[11px] font-semibold px-2.5 py-1.5 rounded-full border transition-all ${
                      form.chargerPowerKw === power
                        ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {power} kW
                  </button>
                ))}
              </div>
            </div>

            {/* Battery Slider */}
            <div className="pt-2 pb-4">
              <div className="flex justify-end mb-2">
                <button
                  type="button"
                  onClick={() => {
                    const startTimestamp = Date.parse(form.startTime);
                    if (Number.isNaN(startTimestamp)) {
                      setStartBatteryN8nFeedback({ kind: "warning", message: "Date de debut invalide, impossible d'interroger N8N." });
                      return;
                    }
                    void fetchStartSessionData({ startTimeIso: new Date(startTimestamp).toISOString(), forceApply: true });
                  }}
                  disabled={isFetchingStartSessionData}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Rafraichir Batterie Depart"
                >
                  <RefreshCw className={`w-3 h-3 ${isFetchingStartSessionData ? "animate-spin" : ""}`} />
                  Refresh
                </button>
              </div>
              <RangeSlider
                label="Batterie Départ"
                labelAccessory={
                  showStartBatteryPercentLoadingBadge ? (
                    <N8nBadge status="loading" />
                  ) : !initialData && isStartBatteryPercentFromN8n ? (
                    <N8nBadge status="success" />
                  ) : !initialData && isStartBatteryPercentMissingFromN8n ? (
                    <N8nBadge status="missing" />
                  ) : null
                }
                value={form.startBatteryPercent}
                onChange={(v: number) => {
                  setIsStartBatteryPercentFromN8n(false);
                  setIsStartBatteryPercentMissingFromN8n(false);
                  setStartBatteryN8nFeedback(null);
                  setForm({ ...form, startBatteryPercent: v });
                }}
                variant="slate"
              />
              {startBatteryN8nFeedback && (
                <p className={`mt-2 text-xs border rounded-lg px-2.5 py-2 ${n8nFeedbackClass(startBatteryN8nFeedback.kind)}`}>
                  {startBatteryN8nFeedback.message}
                </p>
              )}
            </div>
          </div>

          {/* STEP 2: END */}
          <div className={`space-y-6 transition-all duration-300 ${step === "end" ? "opacity-100 translate-x-0" : "opacity-0 translate-x-full hidden"}`}>
            {/* Battery Slider End */}
            <div className="pt-2 pb-6">
              <div className="flex justify-end mb-2">
                <button
                  type="button"
                  onClick={() => {
                    void fetchEndSessionData({ forceApply: true });
                  }}
                  disabled={isFetchingEndSessionData}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Rafraichir Batterie Fin"
                >
                  <RefreshCw className={`w-3 h-3 ${isFetchingEndSessionData ? "animate-spin" : ""}`} />
                  Refresh
                </button>
              </div>
              <RangeSlider
                label="Batterie Fin"
                labelAccessory={
                  showEndBatteryPercentLoadingBadge ? (
                    <N8nBadge status="loading" />
                  ) : !initialData && isEndBatteryPercentFromN8n ? (
                    <N8nBadge status="success" />
                  ) : !initialData && isEndBatteryPercentMissingFromN8n ? (
                    <N8nBadge status="missing" />
                  ) : null
                }
                value={form.endBatteryPercent}
                min={form.startBatteryPercent} // Constraint
                onChange={(v: number) => {
                  setIsEndBatteryPercentFromN8n(false);
                  setIsEndBatteryPercentMissingFromN8n(false);
                  setEndN8nFeedback(null);
                  setForm({ ...form, endBatteryPercent: v });
                }}
                variant="emerald"
              />
              {endN8nFeedback && (
                <p className={`mt-2 text-xs border rounded-lg px-2.5 py-2 ${n8nFeedbackClass(endN8nFeedback.kind)}`}>{endN8nFeedback.message}</p>
              )}
            </div>

            {/* Grid Inputs */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Énergie</label>
                <div className="relative">
                  <Zap className="absolute left-3 top-3.5 w-5 h-5 text-amber-500" />
                  <input
                    type="number"
                    step="1"
                    placeholder="0"
                    value={form.kwhRecharged}
                    onChange={(e) => {
                      setForm({ ...form, kwhRecharged: e.target.value });
                    }}
                    onFocus={handleInputFocus}
                    className={`${inputClass} pl-10`}
                  />
                  <span className="absolute right-3 top-1 text-slate-400 text-xs font-bold">kWh</span>
                </div>
              </div>
              <div>
                <label className={labelClass}>Coût</label>
                <div className="relative">
                  <CreditCard className="absolute left-3 top-3.5 w-5 h-5 text-slate-400" />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={form.sessionCostEur}
                    onChange={(e) => setForm({ ...form, sessionCostEur: e.target.value })}
                    onFocus={handleInputFocus}
                    className={`${inputClass} pl-10`}
                  />
                  <span className="absolute right-3 top-1 text-slate-400 text-xs font-bold">€</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Durée (min)</label>
                <input
                  type="number"
                  placeholder="min"
                  value={form.sessionDurationMin}
                  onChange={(e) => {
                    setForm({ ...form, sessionDurationMin: e.target.value });
                  }}
                  onFocus={handleInputFocus}
                  className={inputClass}
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5 ml-1">
                  <label className={labelClass + " mb-0 ml-0"}>Kilométrage</label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const startTimestamp = Date.parse(form.startTime);
                        if (Number.isNaN(startTimestamp)) {
                          setVehicleKmN8nFeedback({ kind: "warning", message: "Date de debut invalide, impossible d'interroger N8N." });
                          return;
                        }
                        void fetchStartSessionData({ startTimeIso: new Date(startTimestamp).toISOString(), forceApply: true });
                      }}
                      disabled={isFetchingStartSessionData}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
                      title="Rafraichir vehicleTotalKm depuis startSession"
                    >
                      <RefreshCw className={`w-3 h-3 ${isFetchingStartSessionData ? "animate-spin" : ""}`} />
                      Refresh
                    </button>
                    {showVehicleKmLoadingBadge ? (
                      <N8nBadge status="loading" />
                    ) : !initialData && isVehicleKmFromN8n ? (
                      <N8nBadge status="success" />
                    ) : !initialData && isVehicleKmMissingFromN8n ? (
                      <N8nBadge status="missing" />
                    ) : null}
                  </div>
                </div>

                <input
                  type="number"
                  placeholder="Total"
                  value={form.vehicleTotalKm}
                  onChange={(e) => {
                    const value = e.target.value;
                    setIsVehicleKmFromN8n(false);
                    setIsVehicleKmMissingFromN8n(false);
                    setVehicleKmN8nFeedback(null);
                    setForm((prev) => ({
                      ...prev,
                      vehicleTotalKm: value === "" ? "" : Number(value),
                    }));
                  }}
                  onFocus={handleInputFocus}
                  className={inputClass}
                />
                {vehicleKmN8nFeedback && (
                  <p className={`mt-2 text-xs border rounded-lg px-2.5 py-2 ${n8nFeedbackClass(vehicleKmN8nFeedback.kind)}`}>{vehicleKmN8nFeedback.message}</p>
                )}
              </div>
            </div>

            {/* Remarks */}
            <div>
              <label className={labelClass}>Remarque</label>
              <div className="relative">
                <MessageSquare className="absolute left-3 top-3.5 w-5 h-5 text-slate-300" />
                <textarea
                  rows={2}
                  value={form.remarks}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                  onFocus={handleInputFocus}
                  className={`${inputClass} pl-10 resize-none`}
                  placeholder="..."
                />
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM ACTION BAR */}
        <div className="p-4 bg-white border-t border-slate-100 flex gap-3 shrink-0 pb-6 sm:pb-4 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] z-20">
          {step === "start" ? (
            <>
              <button
                type="button"
                onClick={handlePause}
                className="flex-1 py-4 rounded-xl font-bold text-slate-600 bg-slate-50 border border-slate-200 hover:bg-slate-100 active:scale-95 transition-all flex items-center justify-center gap-2"
              >
                <StopCircle className="w-5 h-5" />
                Pause
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!form.chargingNetworkId) {
                    setErrorMsg("Veuillez sélectionner un réseau existant avant de continuer.");
                    return;
                  }
                  setStep("end");
                }}
                disabled={!form.chargingNetworkId}
                className="flex-1 py-4 rounded-xl font-bold text-white bg-blue-600 shadow-lg shadow-blue-200 hover:bg-blue-700 active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Suivant
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setStep("start")}
                className="w-14 py-4 rounded-xl font-bold text-slate-500 bg-white border border-slate-200 hover:bg-slate-50 active:scale-95 transition-all flex items-center justify-center"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>

              {/* BUTTON PAUSE (VISIBLE STEP 2) */}
              {!initialData && (
                <button
                  type="button"
                  onClick={handlePause}
                  className="flex-1 py-4 rounded-xl font-bold text-slate-600 bg-slate-50 border border-slate-200 hover:bg-slate-100 active:scale-95 transition-all flex items-center justify-center gap-2"
                  title="Mettre en pause"
                >
                  <StopCircle className="w-5 h-5" />
                  Pause
                </button>
              )}

              <button
                type="button"
                onClick={() => handleSubmit()}
                disabled={loading}
                className="flex-1 py-4 rounded-xl font-bold text-white bg-emerald-600 shadow-lg shadow-emerald-200 hover:bg-emerald-700 active:scale-95 transition-all flex items-center justify-center gap-2"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                Terminer
              </button>
            </>
          )}
        </div>
      </div>

      <ConfirmModal
        isOpen={showConfirmCancel}
        onClose={() => setShowConfirmCancel(false)}
        onConfirm={confirmCancel}
        title="Abandonner la saisie ?"
        message="Voulez-vous vraiment supprimer cette saisie ? Les données seront perdues."
        confirmLabel="Supprimer"
        variant="danger"
      />

      <ConfirmModal
        isOpen={!!errorMsg}
        onClose={() => setErrorMsg(null)}
        onConfirm={() => setErrorMsg(null)}
        title="Erreur"
        message={errorMsg}
        confirmLabel="OK"
        cancelLabel={null}
        variant="danger"
      />
    </div>
  );
};
