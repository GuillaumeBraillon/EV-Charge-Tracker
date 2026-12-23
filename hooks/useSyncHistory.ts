import { useCallback, useState } from "react";
import { SessionService } from "../services/sessionService";
import { logger } from "../services/logger";

interface AlertInfo {
  title: string;
  message: string;
  variant: "info" | "danger";
}

interface UseSyncHistoryParams {
  onRefresh: () => Promise<void>;
  onError: (alert: AlertInfo) => void;
}

export const useSyncHistory = ({ onRefresh, onError }: UseSyncHistoryParams) => {
  const [syncingHistory, setSyncingHistory] = useState(false);
  const [syncProgress, setSyncProgress] = useState<{ current: number; total: number } | null>(null);
  const [forceSync, setForceSync] = useState(false);
  const [showConfirmSync, setShowConfirmSync] = useState(false);

  const requestSyncHistory = useCallback(() => {
    setShowConfirmSync(true);
  }, []);

  const closeSyncHistoryConfirm = useCallback(() => {
    setShowConfirmSync(false);
  }, []);

  /** Renvoie true si la synchronisation a réussi. */
  const executeSyncHistory = useCallback(async (): Promise<boolean> => {
    setShowConfirmSync(false);
    setSyncingHistory(true);
    setSyncProgress({ current: 0, total: 0 });

    try {
      await SessionService.updateHistoricalPrices((current, total) => {
        setSyncProgress({ current, total });
      }, forceSync);
      await onRefresh();
      return true;
    } catch (error) {
      logger.error(error);
      onError({
        title: "Erreur",
        message: "La synchronisation de l'historique a échoué partiellement ou totalement.",
        variant: "danger",
      });
      return false;
    } finally {
      setTimeout(() => {
        setSyncingHistory(false);
        setSyncProgress(null);
      }, 1000);
    }
  }, [forceSync, onError, onRefresh]);

  return {
    syncingHistory,
    syncProgress,
    forceSync,
    setForceSync,
    showConfirmSync,
    requestSyncHistory,
    closeSyncHistoryConfirm,
    executeSyncHistory,
  };
};
