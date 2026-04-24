import { useCallback } from "react";
import { FuelService } from "../services/fuelService";
import { SessionService } from "../services/sessionService";
import { SettingsService } from "../services/settingsService";
import { syncNetworkCalibration } from "../services/networkCalibration";
import { logger } from "../services/logger";
import { UserSettings } from "../types";

interface BulkSettingsAlert {
  title: string;
  message: string;
  variant: "info" | "danger";
}

interface UseBulkSettingsUpdateParams {
  settings: UserSettings;
  onRefresh: () => Promise<void>;
  onSettingsChange: (settings: UserSettings) => void;
  onAlert: (alert: BulkSettingsAlert) => void;
  executeSyncHistory: () => Promise<void>;
  setCalculatingAvg: (value: boolean) => void;
  setFetchingPrice: (value: boolean) => void;
  setCalibrating: (value: boolean) => void;
  setRebuildingGlobalCurves: (value: boolean) => void;
}

export const useBulkSettingsUpdate = ({
  settings,
  onRefresh,
  onSettingsChange,
  onAlert,
  executeSyncHistory,
  setCalculatingAvg,
  setFetchingPrice,
  setCalibrating,
  setRebuildingGlobalCurves,
}: UseBulkSettingsUpdateParams) => {
  const handleBulkUpdate = useCallback(async () => {
    let nextSettings = settings;
    let settingsPersisted = false;

    const applySettingsPatch = (patch: Partial<UserSettings>) => {
      nextSettings = { ...nextSettings, ...patch };
      onSettingsChange(nextSettings);
    };

    const persistSettings = async () => {
      if (settingsPersisted) return;
      await SettingsService.updateSettings(nextSettings.id, nextSettings);
      settingsPersisted = true;
    };

    try {
      setCalculatingAvg(true);
      const sessions = await SessionService.getSessions(nextSettings);
      const stats = SessionService.getStats(sessions);
      if (stats.avgConso100km > 0) {
        applySettingsPatch({ ref_ev_consumption_kwh_100km: stats.avgConso100km });
      }
    } catch (error) {
      logger.error("BulkUpdate: calcul conso", error);
    } finally {
      setCalculatingAvg(false);
    }

    try {
      if (nextSettings.fuel_type_id) {
        setFetchingPrice(true);
        const price = await FuelService.getCurrentAveragePrice(nextSettings.fuel_type_id);
        if (price) {
          applySettingsPatch({ ref_fuel_price: price });
        }
      }
    } catch (error) {
      logger.error("BulkUpdate: fetch price", error);
    } finally {
      setFetchingPrice(false);
    }

    await executeSyncHistory();

    try {
      setCalibrating(true);
      await persistSettings();
      await syncNetworkCalibration(nextSettings);
    } catch (error) {
      logger.error("BulkUpdate: calibration", error);
    } finally {
      setCalibrating(false);
    }

    try {
      setRebuildingGlobalCurves(true);
      await persistSettings();
      await SettingsService.rebuildChargingCurvesFromImports();
    } catch (error) {
      logger.error("BulkUpdate: rebuild curves", error);
    } finally {
      setRebuildingGlobalCurves(false);
    }

    await onRefresh();
    onAlert({
      title: "Mise à jour complète",
      message: "Toutes les données ont été synchronisées et recalculées avec succès.",
      variant: "info",
    });
  }, [
    executeSyncHistory,
    onAlert,
    onRefresh,
    onSettingsChange,
    setCalibrating,
    setCalculatingAvg,
    setFetchingPrice,
    setRebuildingGlobalCurves,
    settings,
  ]);

  return { handleBulkUpdate };
};
