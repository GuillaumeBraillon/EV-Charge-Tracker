/**
 * useN8nSessionAutofill.ts
 * ────────────────────────
 * Auto-remplissage du formulaire de session depuis Home Assistant (webhooks N8N) :
 * kilométrage et batterie de départ à l'étape 1, batterie de fin à l'étape 2.
 *
 * Une valeur n'est appliquée automatiquement que si le champ est encore à sa valeur
 * par défaut ou à la dernière valeur récupérée (jamais par-dessus une saisie manuelle),
 * sauf rafraîchissement explicite (`forceApply`).
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import { HomeAssistantService } from "../services/homeAssistantService";
import { logger } from "../services/logger";
import {
  DEFAULT_END_BATTERY_PERCENT,
  DEFAULT_START_BATTERY_PERCENT,
  N8nBadgeStatus,
  N8nFeedback,
  SessionFormState,
  SessionFormStep,
  normalizeBatteryPercent,
} from "../components/sessions/form/sessionFormModel";

interface UseN8nSessionAutofillParams {
  form: SessionFormState;
  setForm: React.Dispatch<React.SetStateAction<SessionFormState>>;
  isOpen: boolean;
  isLoaded: boolean;
  /** En édition, aucune valeur n'est récupérée automatiquement ni signalée par un badge. */
  isEditing: boolean;
  step: SessionFormStep;
}

const classifyWebhookError = (error: unknown, didTimeout: boolean, signalAborted: boolean, flow: "startSession" | "endSession"): N8nFeedback | null => {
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
};

export const useN8nSessionAutofill = ({ form, setForm, isOpen, isLoaded, isEditing, step }: UseN8nSessionAutofillParams) => {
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

  const lastFetchedVehicleKmRef = useRef<number | null>(null);
  const lastFetchedStartBatteryPercentRef = useRef<number | null>(null);
  const lastFetchedEndBatteryPercentRef = useRef<number | null>(null);
  const vehicleTotalKmRef = useRef<SessionFormState["vehicleTotalKm"]>("");
  const startBatteryPercentRef = useRef<number>(DEFAULT_START_BATTERY_PERCENT);
  const endBatteryPercentRef = useRef<number>(DEFAULT_END_BATTERY_PERCENT);

  /** Réinitialise tout l'état N8N (ouverture / fermeture du modal). */
  const resetN8nState = useCallback(() => {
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
  }, []);

  const canAutofillVehicleMileage = useCallback((currentValue: SessionFormState["vehicleTotalKm"]) => {
    if (currentValue === "") return true;
    if (lastFetchedVehicleKmRef.current === null) return false;
    return Number(currentValue) === lastFetchedVehicleKmRef.current;
  }, []);

  const canAutofillStartBatteryPercent = useCallback((currentValue: number) => {
    if (currentValue === DEFAULT_START_BATTERY_PERCENT) return true;
    if (lastFetchedStartBatteryPercentRef.current === null) return false;
    return Number(currentValue) === lastFetchedStartBatteryPercentRef.current;
  }, []);

  const canAutofillEndBatteryPercent = useCallback((currentValue: number) => {
    if (currentValue === DEFAULT_END_BATTERY_PERCENT) return true;
    if (lastFetchedEndBatteryPercentRef.current === null) return false;
    return Number(currentValue) === lastFetchedEndBatteryPercentRef.current;
  }, []);

  const fetchStartSessionData = useCallback(
    async ({ startTimeIso, forceApply }: { startTimeIso: string; forceApply: boolean }) => {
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
        const {
          vehicleTotalKm: fetchedMileage,
          hasVehicleTotalKm: hasMileageKey,
          startBatteryPercent: fetchedStartBatteryPercent,
          hasStartBatteryPercent: hasStartBatteryPercentKey,
        } = await HomeAssistantService.getStartSessionValues(startTimeIso, abortController.signal);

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
    [canAutofillStartBatteryPercent, canAutofillVehicleMileage, setForm]
  );

  const fetchEndSessionData = useCallback(
    async ({ forceApply }: { forceApply: boolean }) => {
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
        const {
          vehicleTotalKm: fetchedMileage,
          hasVehicleTotalKm: hasMileageKey,
          endBatteryPercent: fetchedEndBatteryPercent,
          hasEndBatteryPercent: hasEndBatteryPercentKey,
        } = await HomeAssistantService.getEndSessionValues(currentTimeIso, abortController.signal);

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
    [canAutofillEndBatteryPercent, canAutofillVehicleMileage, setForm]
  );

  useEffect(() => {
    vehicleTotalKmRef.current = form.vehicleTotalKm;
    startBatteryPercentRef.current = form.startBatteryPercent;
    endBatteryPercentRef.current = form.endBatteryPercent;
  }, [form.vehicleTotalKm, form.startBatteryPercent, form.endBatteryPercent]);

  // START SESSION : fetch du kilométrage et du SOC de départ quand la date de début change
  useEffect(() => {
    if (!isOpen || !isLoaded || isEditing) return;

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
  }, [isOpen, isLoaded, isEditing, form.startTime, canAutofillVehicleMileage, canAutofillStartBatteryPercent, fetchStartSessionData]);

  // END SESSION: Fetch du SOC fin de recharge depuis N8N lors du passage à l'étape 2
  useEffect(() => {
    if (!isOpen || !isLoaded || isEditing || step !== "end") return;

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
  }, [isOpen, isLoaded, isEditing, step, form.startTime, form.sessionDurationMin, canAutofillEndBatteryPercent, fetchEndSessionData, setForm]);

  // --- Actions déclenchées par l'UI ---

  /** Rafraîchit explicitement les données de départ ; le message d'erreur de date va sur le champ cliqué. */
  const refreshStartSessionData = (invalidDateTarget: "startBattery" | "vehicleKm") => {
    const startTimestamp = Date.parse(form.startTime);
    if (Number.isNaN(startTimestamp)) {
      const feedback: N8nFeedback = { kind: "warning", message: "Date de debut invalide, impossible d'interroger N8N." };
      if (invalidDateTarget === "startBattery") setStartBatteryN8nFeedback(feedback);
      else setVehicleKmN8nFeedback(feedback);
      return;
    }
    void fetchStartSessionData({ startTimeIso: new Date(startTimestamp).toISOString(), forceApply: true });
  };

  const refreshEndSessionData = () => {
    void fetchEndSessionData({ forceApply: true });
  };

  /** La date de début a changé : les valeurs de départ récupérées ne sont plus valables. */
  const clearStartSessionFlags = () => {
    setIsVehicleKmFromN8n(false);
    setIsVehicleKmMissingFromN8n(false);
    setIsStartBatteryPercentFromN8n(false);
    setIsStartBatteryPercentMissingFromN8n(false);
    setStartBatteryN8nFeedback(null);
    setVehicleKmN8nFeedback(null);
  };

  /** Saisie manuelle de la batterie de départ. */
  const clearStartBatteryFlags = () => {
    setIsStartBatteryPercentFromN8n(false);
    setIsStartBatteryPercentMissingFromN8n(false);
    setStartBatteryN8nFeedback(null);
  };

  /** Saisie manuelle de la batterie de fin. */
  const clearEndBatteryFlags = () => {
    setIsEndBatteryPercentFromN8n(false);
    setIsEndBatteryPercentMissingFromN8n(false);
    setEndN8nFeedback(null);
  };

  /** Saisie manuelle du kilométrage. */
  const clearVehicleKmFlags = () => {
    setIsVehicleKmFromN8n(false);
    setIsVehicleKmMissingFromN8n(false);
    setVehicleKmN8nFeedback(null);
  };

  // --- Badges affichés à côté des champs ---
  const badgeStatus = (isLoading: boolean, isFromN8n: boolean, isMissing: boolean): N8nBadgeStatus => {
    if (isLoading) return "loading";
    if (!isEditing && isFromN8n) return "success";
    if (!isEditing && isMissing) return "missing";
    return null;
  };

  const startBatteryBadge = badgeStatus(
    !isEditing && isFetchingStartSessionData && canAutofillStartBatteryPercent(form.startBatteryPercent),
    isStartBatteryPercentFromN8n,
    isStartBatteryPercentMissingFromN8n
  );
  const endBatteryBadge = badgeStatus(
    !isEditing && isFetchingEndSessionData && canAutofillEndBatteryPercent(form.endBatteryPercent),
    isEndBatteryPercentFromN8n,
    isEndBatteryPercentMissingFromN8n
  );
  const vehicleKmBadge = badgeStatus(!isEditing && isFetchingStartSessionData, isVehicleKmFromN8n, isVehicleKmMissingFromN8n);

  return {
    isFetchingStartSessionData,
    isFetchingEndSessionData,
    startBatteryN8nFeedback,
    vehicleKmN8nFeedback,
    endN8nFeedback,
    startBatteryBadge,
    endBatteryBadge,
    vehicleKmBadge,
    resetN8nState,
    refreshStartSessionData,
    refreshEndSessionData,
    clearStartSessionFlags,
    clearStartBatteryFlags,
    clearEndBatteryFlags,
    clearVehicleKmFlags,
  };
};
