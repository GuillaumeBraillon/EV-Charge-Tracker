import { useCallback, useState } from "react";
import { FuelService } from "../services/fuelService";
import { SessionService } from "../services/sessionService";
import { SettingsService } from "../services/settingsService";
import { syncNetworkCalibration } from "../services/networkCalibration";
import { logger } from "../services/logger";
import { UserSettings } from "../types";

export interface SettingsActionAlert {
  title: string;
  message: string;
  variant: "info" | "danger";
}

interface UseSettingsActionsParams {
  /** Enregistre la saisie en attente et renvoie les réglages enregistrés */
  flushSettings: () => Promise<UserSettings>;
  /** Modifie les réglages affichés (enregistrés ensuite automatiquement) */
  applyChanges: (changes: Pick<UserSettings, "refFuelPrice"> | Pick<UserSettings, "refEvConsumptionKwh100km">) => void;
  onRefresh: () => Promise<void>;
  onAlert: (alert: SettingsActionAlert) => void;
  executeSyncHistory: () => Promise<boolean>;
}

/**
 * Actions de la page Paramètres (prix carburant, consommation moyenne, calibration, courbes globales)
 * et mise à jour complète qui les enchaîne. Chaque étape est écrite une seule fois.
 */
export const useSettingsActions = ({ flushSettings, applyChanges, onRefresh, onAlert, executeSyncHistory }: UseSettingsActionsParams) => {
  const [fetchingPrice, setFetchingPrice] = useState(false);
  const [calculatingAvg, setCalculatingAvg] = useState(false);
  const [calibrating, setCalibrating] = useState(false);
  const [rebuildingGlobalCurves, setRebuildingGlobalCurves] = useState(false);

  // ── Étapes : renvoient leur résultat et lèvent en cas d'erreur ────────────
  const withBusy = useCallback(async <T>(setBusy: (value: boolean) => void, task: () => Promise<T>): Promise<T> => {
    setBusy(true);
    try {
      return await task();
    } finally {
      setBusy(false);
    }
  }, []);

  // Chaque étape part des réglages enregistrés : les saisies en attente sont d'abord envoyées
  const fetchFuelPrice = useCallback(
    () =>
      withBusy(setFetchingPrice, async () => {
        const { fuelTypeId } = await flushSettings();
        return fuelTypeId ? await FuelService.getCurrentAveragePrice(fuelTypeId) : null;
      }),
    [flushSettings, withBusy]
  );

  const computeAvgConsumption = useCallback(
    () =>
      withBusy(setCalculatingAvg, async () => {
        const stats = SessionService.getStats(await SessionService.getSessions(await flushSettings()));
        return stats.avgConso100km > 0 ? stats.avgConso100km : null;
      }),
    [flushSettings, withBusy]
  );

  const calibrateNetworks = useCallback(() => withBusy(setCalibrating, async () => syncNetworkCalibration(await flushSettings())), [flushSettings, withBusy]);

  const rebuildCurves = useCallback(
    () =>
      withBusy(setRebuildingGlobalCurves, async () => {
        await flushSettings();
        await SettingsService.rebuildChargingCurvesFromImports();
      }),
    [flushSettings, withBusy]
  );

  // ── Actions unitaires (boutons) ────────────────────────────────────────────
  const handleFetchPrice = useCallback(async () => {
    try {
      const price = await fetchFuelPrice();
      if (price) {
        applyChanges({ refFuelPrice: price });
      } else {
        onAlert({
          title: "Information",
          message: "Impossible de récupérer le prix moyen actuel. Veuillez réessayer plus tard ou le saisir manuellement.",
          variant: "info",
        });
      }
    } catch (error) {
      logger.error("Récupération du prix carburant", error);
      onAlert({ title: "Erreur", message: "Une erreur est survenue lors de la récupération du prix.", variant: "danger" });
    }
  }, [applyChanges, fetchFuelPrice, onAlert]);

  const handleCalculateAvgConso = useCallback(async () => {
    try {
      const avgConso = await computeAvgConsumption();
      if (avgConso) {
        applyChanges({ refEvConsumptionKwh100km: avgConso });
      } else {
        onAlert({
          title: "Données insuffisantes",
          message: "Pas assez de données de conduite pour calculer une moyenne fiable. Effectuez plus de trajets et de recharges pour utiliser cette fonction.",
          variant: "info",
        });
      }
    } catch (error) {
      logger.error("Calcul de la consommation moyenne", error);
      onAlert({ title: "Erreur", message: "Une erreur est survenue lors du calcul de la consommation.", variant: "danger" });
    }
  }, [applyChanges, computeAvgConsumption, onAlert]);

  /** Renvoie true si la calibration a réussi. */
  const handleCalibration = useCallback(async (): Promise<boolean> => {
    try {
      await calibrateNetworks();
      await onRefresh();
      return true;
    } catch (error) {
      logger.error("Calibration des réseaux", error);
      onAlert({
        title: "Erreur de calibration",
        message: "Une erreur est survenue lors de l'analyse des réseaux. Veuillez réessayer.",
        variant: "danger",
      });
      return false;
    }
  }, [calibrateNetworks, onAlert, onRefresh]);

  const handleRebuildGlobalCurves = useCallback(async () => {
    try {
      await rebuildCurves();
      await onRefresh();
      onAlert({
        title: "Courbes globales recalculées",
        message: "Les courbes de charge AC et DC du véhicule ont été reconstruites depuis toutes les sessions importées.",
        variant: "info",
      });
    } catch (error) {
      logger.error("Recalcul des courbes globales", error);
      onAlert({ title: "Erreur", message: "Impossible de recalculer les courbes globales du véhicule.", variant: "danger" });
    }
  }, [onAlert, onRefresh, rebuildCurves]);

  // ── Mise à jour complète : enchaîne les étapes et signale celles qui échouent ──
  const handleBulkUpdate = useCallback(async () => {
    const failures: string[] = [];
    const step = async (label: string, task: () => Promise<void>) => {
      try {
        await task();
      } catch (error) {
        logger.error(`Mise à jour complète : ${label}`, error);
        failures.push(label);
      }
    };

    await step("consommation moyenne", async () => {
      const avgConso = await computeAvgConsumption();
      if (avgConso) applyChanges({ refEvConsumptionKwh100km: avgConso });
    });
    await step("prix du carburant", async () => {
      const price = await fetchFuelPrice();
      if (!price) throw new Error("Prix moyen actuel indisponible");
      applyChanges({ refFuelPrice: price });
    });
    await step("enregistrement des paramètres", async () => {
      await flushSettings();
    });
    if (!(await executeSyncHistory())) failures.push("prix historiques du carburant");
    await step("calibration des réseaux", calibrateNetworks);
    await step("courbes globales", rebuildCurves);
    await onRefresh();

    onAlert(
      failures.length === 0
        ? { title: "Mise à jour complète", message: "Toutes les données ont été synchronisées et recalculées avec succès.", variant: "info" }
        : {
            title: "Mise à jour partielle",
            message: `Ces étapes ont échoué : ${failures.join(", ")}. Les autres ont été appliquées.`,
            variant: "danger",
          }
    );
  }, [applyChanges, calibrateNetworks, computeAvgConsumption, executeSyncHistory, fetchFuelPrice, flushSettings, onAlert, onRefresh, rebuildCurves]);

  return {
    fetchingPrice,
    calculatingAvg,
    calibrating,
    rebuildingGlobalCurves,
    handleFetchPrice,
    handleCalculateAvgConso,
    handleCalibration,
    handleRebuildGlobalCurves,
    handleBulkUpdate,
  };
};
