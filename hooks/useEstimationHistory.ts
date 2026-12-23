import { useCallback, useEffect, useRef, useState } from "react";
import { Estimation } from "../types";
import { NetworkService } from "../services/networkService";
import { logger } from "../services/logger";

type SavedEstimationInput = Omit<Estimation, "id" | "createdAt">;

export const useEstimationHistory = () => {
  const [estimations, setEstimations] = useState<Estimation[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const deleteConfirmTimeoutRef = useRef<number | null>(null);

  const refreshEstimations = useCallback(async () => {
    try {
      const nextEstimations = await NetworkService.getEstimations();
      setEstimations(nextEstimations);
      setLoadFailed(false);
    } catch (error) {
      logger.error(error);
      setLoadFailed(true);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  const clearDeleteConfirmation = useCallback(() => {
    if (deleteConfirmTimeoutRef.current !== null) {
      window.clearTimeout(deleteConfirmTimeoutRef.current);
      deleteConfirmTimeoutRef.current = null;
    }
    setDeleteConfirmId(null);
  }, []);

  const clearSaveError = useCallback(() => {
    setSaveError(null);
  }, []);

  const saveEstimation = useCallback(
    async (estimationInput: SavedEstimationInput) => {
      setSaving(true);

      try {
        await NetworkService.saveEstimation(estimationInput);
        await refreshEstimations();
      } catch (error) {
        logger.error("Save failed:", error);
        const errorMessage = error instanceof Error ? error.message : "Erreur inconnue";
        setSaveError(`Erreur lors de la sauvegarde: ${errorMessage}`);
      } finally {
        setSaving(false);
      }
    },
    [refreshEstimations]
  );

  const requestDeleteEstimation = useCallback(
    async (estimationId: string) => {
      if (deleteConfirmId === estimationId) {
        try {
          await NetworkService.deleteEstimation(estimationId);
          await refreshEstimations();
          clearDeleteConfirmation();
        } catch (error) {
          logger.error("Erreur lors de la suppression", error);
          const errorMessage = error instanceof Error ? error.message : "Erreur inconnue";
          setSaveError(`Erreur lors de la suppression: ${errorMessage}`);
        }
        return;
      }

      if (deleteConfirmTimeoutRef.current !== null) {
        window.clearTimeout(deleteConfirmTimeoutRef.current);
      }

      setDeleteConfirmId(estimationId);
      deleteConfirmTimeoutRef.current = window.setTimeout(() => {
        setDeleteConfirmId((currentConfirmId) => (currentConfirmId === estimationId ? null : currentConfirmId));
        deleteConfirmTimeoutRef.current = null;
      }, 3000);
    },
    [clearDeleteConfirmation, deleteConfirmId, refreshEstimations]
  );

  useEffect(() => {
    refreshEstimations();
  }, [refreshEstimations]);

  useEffect(() => {
    return () => {
      if (deleteConfirmTimeoutRef.current !== null) {
        window.clearTimeout(deleteConfirmTimeoutRef.current);
      }
    };
  }, []);

  return {
    estimations,
    loadingHistory,
    loadFailed,
    saving,
    deleteConfirmId,
    saveError,
    refreshEstimations,
    saveEstimation,
    requestDeleteEstimation,
    clearSaveError,
  };
};
