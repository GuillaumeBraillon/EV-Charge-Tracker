import React, { useEffect, useRef, useState } from "react";
import { ChargingPoint, ComputedSessionStats } from "../types";
import { SessionService } from "../services/sessionService";
import { HomeAssistantService } from "../services/homeAssistantService";
import { applyPhysicsToNetwork } from "../services/networkCalibration";
import { logger } from "../services/logger";

/** Courbe de recharge d'une session : import CSV / N8N, suppression et calibration du réseau. */
export const useSessionChargingCurve = (session: ComputedSessionStats | null, onUpdate?: () => void) => {
  const [chargingPoints, setChargingPoints] = useState<ChargingPoint[] | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [curveError, setCurveError] = useState<string | null>(null);
  const [isCalibrating, setIsCalibrating] = useState(false);
  const [calibrationDone, setCalibrationDone] = useState(false);
  const [isDeletingCurve, setIsDeletingCurve] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isWebhookImporting, setIsWebhookImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Recharge la courbe stockée à chaque changement de session
  useEffect(() => {
    if (session) {
      setChargingPoints(session.chargingPoints ?? null);
      setCurveError(null);
    }
  }, [session]);

  const openFilePicker = () => fileInputRef.current?.click();

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !session) return;

    setIsImporting(true);
    setCurveError(null);

    try {
      const text = await file.text();
      const points = await HomeAssistantService.importChargingCurveFromCsv(session, text);
      setChargingPoints(points);
      setCalibrationDone(false);
      onUpdate?.();
    } catch (err) {
      logger.error("CSV import failed", err);
      setCurveError(err instanceof Error ? err.message : "Erreur lors de l'import. Vérifiez le format du fichier.");
    } finally {
      setIsImporting(false);
      // Reset input pour permettre un re-import du même fichier
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleWebhookImport = async () => {
    if (!session) return;
    setIsWebhookImporting(true);
    setCurveError(null);
    try {
      const points = await HomeAssistantService.importChargingCurveFromN8n(session);
      setChargingPoints(points);
      setCalibrationDone(false);
      onUpdate?.();
    } catch (err) {
      logger.error("Webhook import failed", err);
      setCurveError(err instanceof Error ? err.message : "Erreur lors de l'import via webhook N8N.");
    } finally {
      setIsWebhookImporting(false);
    }
  };

  const handleDeleteCurve = async () => {
    if (!session) return;
    setIsDeletingCurve(true);
    setCurveError(null);
    try {
      await SessionService.deleteChargingPoints(session.id);
      setChargingPoints(null);
      setCalibrationDone(false);
      onUpdate?.();
    } catch (err) {
      logger.error("Delete curve failed", err);
      setCurveError("Impossible de supprimer la courbe. Réessayez plus tard.");
    } finally {
      setIsDeletingCurve(false);
      setIsDeleteConfirmOpen(false);
    }
  };

  const handleCalibrateNetwork = async () => {
    if (!session?.chargingNetworkId || session.chargerPowerKw <= 0) return;
    setIsCalibrating(true);
    setCurveError(null);
    try {
      await applyPhysicsToNetwork(session.chargingNetworkId, session.chargerPowerKw);
      setCalibrationDone(true);
      onUpdate?.();
    } catch (err) {
      logger.error("Network calibration failed", err);
      setCurveError("Impossible de calibrer le réseau. Réessayez plus tard.");
    } finally {
      setIsCalibrating(false);
    }
  };

  return {
    chargingPoints,
    isImporting,
    curveError,
    isCalibrating,
    calibrationDone,
    isDeletingCurve,
    isWebhookImporting,
    fileInputRef,
    openFilePicker,
    handleCsvImport,
    handleWebhookImport,
    isDeleteConfirmOpen,
    requestDeleteCurve: () => setIsDeleteConfirmOpen(true),
    cancelDeleteCurve: () => setIsDeleteConfirmOpen(false),
    handleDeleteCurve,
    handleCalibrateNetwork,
  };
};

export type SessionChargingCurveState = ReturnType<typeof useSessionChargingCurve>;
