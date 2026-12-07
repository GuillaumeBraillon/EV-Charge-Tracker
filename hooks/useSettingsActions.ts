import React, { useCallback, useState } from "react";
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
  settings: UserSettings;
  setSettings: React.Dispatch<React.SetStateAction<UserSettings>>;
  onRefresh: () => Promise<void>;
  onAlert: (alert: SettingsActionAlert) => void;
  executeSyncHistory: () => Promise<void>;
}

/**
 * Actions de la page Paramètres (prix carburant, consommation moyenne, calibration, courbes globales)
 * et mise à jour complète qui les enchaîne. Chaque étape est écrite une seule fois.
 */
export const useSettingsActions = ({ settings, setSettings, onRefresh, onAlert, executeSyncHistory }: UseSettingsActionsParams) => {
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

  const fetchFuelPrice = useCallback(
    (current: UserSettings) =>
      withBusy(setFetchingPrice, async () => (current.fuelTypeId ? await FuelService.getCurrentAveragePrice(current.fuelTypeId) : null)),
    [withBusy]
  );

  /** La consommation dépend des réglages en cours (éventuellement non enregistrés) : on recalcule les sessions. */
  const computeAvgConsumption = useCallback(
    (current: UserSettings) =>
      withBusy(setCalculatingAvg, async () => {
        const stats = SessionService.getStats(await SessionService.getSessions(current));
        return stats.avgConso100km > 0 ? stats.avgConso100km : null;
      }),
    [withBusy]
  );

  const calibrateNetworks = useCallback(
    (current: UserSettings) =>
      withBusy(setCalibrating, async () => {
        await SettingsService.updateSettings(current.id, current);
        await syncNetworkCalibration(current);
      }),
    [withBusy]
  );

  const rebuildCurves = useCallback(
    (current: UserSettings) =>
      withBusy(setRebuildingGlobalCurves, async () => {
        await SettingsService.updateSettings(current.id, current);
        await SettingsService.rebuildChargingCurvesFromImports();
      }),
    [withBusy]
  );

  // ── Actions unitaires (boutons) ────────────────────────────────────────────
  const handleFetchPrice = useCallback(async () => {
    if (!settings.fuelTypeId) return;
    try {
      const price = await fetchFuelPrice(settings);
      if (price) {
        setSettings((prev) => ({ ...prev, refFuelPrice: price }));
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
  }, [fetchFuelPrice, onAlert, setSettings, settings]);

  const handleCalculateAvgConso = useCallback(async () => {
    try {
      const avgConso = await computeAvgConsumption(settings);
      if (avgConso) {
        setSettings((prev) => ({ ...prev, refEvConsumptionKwh100km: avgConso }));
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
  }, [computeAvgConsumption, onAlert, setSettings, settings]);

  /** Renvoie true si la calibration a réussi. */
  const handleCalibration = useCallback(async (): Promise<boolean> => {
    try {
      await calibrateNetworks(settings);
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
  }, [calibrateNetworks, onAlert, onRefresh, settings]);

  const handleRebuildGlobalCurves = useCallback(async () => {
    try {
      await rebuildCurves(settings);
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
  }, [onAlert, onRefresh, rebuildCurves, settings]);

  // ── Mise à jour complète : enchaîne les étapes et signale celles qui échouent ──
  const handleBulkUpdate = useCallback(async () => {
    let next = settings;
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
      const avgConso = await computeAvgConsumption(next);
      if (avgConso) next = { ...next, refEvConsumptionKwh100km: avgConso };
    });
    await step("prix du carburant", async () => {
      const price = await fetchFuelPrice(next);
      if (price) next = { ...next, refFuelPrice: price };
    });
    setSettings(next);

    await executeSyncHistory();
    await step("calibration des réseaux", () => calibrateNetworks(next));
    await step("courbes globales", () => rebuildCurves(next));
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
  }, [calibrateNetworks, computeAvgConsumption, executeSyncHistory, fetchFuelPrice, onAlert, onRefresh, rebuildCurves, setSettings, settings]);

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
