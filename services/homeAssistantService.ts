import { ChargingPoint, ChargingSession } from "../types";
import { applyPhysicsToNetwork } from "./networkCalibration";
import { parseHaChargingCsv, parseHaChargingJson } from "./csvParser";
import { logger } from "./logger";
import { SessionService } from "./sessionService";
import { SettingsService } from "./settingsService";
import { SUPABASE_KEY, supabase } from "./supabaseClient";

type ViteImportMeta = ImportMeta & {
  env?: Record<string, string | boolean | undefined>;
};

const START_SESSION_WEBHOOK_VALUE = "startSession";
const END_SESSION_WEBHOOK_VALUE = "endSession";
const MILEAGE_WEBHOOK_VALUE_KEY = "vehicleTotalKm";
const START_BATTERY_PERCENT_WEBHOOK_VALUE_KEY = "startBatteryPercent";
const END_BATTERY_PERCENT_WEBHOOK_VALUE_KEY = "endBatteryPercent";

interface BaseWebhookSessionValues {
  vehicleTotalKm: number | null;
  hasVehicleTotalKm: boolean;
}

interface StartSessionValues extends BaseWebhookSessionValues {
  startBatteryPercent: number | null;
  hasStartBatteryPercent: boolean;
}

interface EndSessionValues extends BaseWebhookSessionValues {
  endBatteryPercent: number | null;
  hasEndBatteryPercent: boolean;
}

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
  if (Array.isArray(payload)) return payload.some((item) => hasWebhookKey(item, requestedKey, depth + 1));
  if (typeof payload !== "object" || payload === null) return false;

  const record = payload as Record<string, unknown>;
  if (requestedKey in record) return true;
  return Object.values(record).some((nested) => {
    if (!Array.isArray(nested) && (typeof nested !== "object" || nested === null)) return false;
    return hasWebhookKey(nested, requestedKey, depth + 1);
  });
};

/**
 * Appelle un webhook N8N avec la session Supabase de l'utilisateur.
 * N8N la vérifie auprès de Supabase (`is_authorized_user`) avant de répondre.
 */
const fetchWebhook = async (url: string, signal?: AbortSignal): Promise<string> => {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error("Votre session a expiré. Reconnectez-vous pour interroger N8N.");

  const response = await fetch(url, {
    method: "GET",
    signal,
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${data.session.access_token}` },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
};

const fetchSessionValues = async (time: string, value: string, signal: AbortSignal): Promise<unknown> => {
  const webhookBaseUrl = (import.meta as ViteImportMeta).env?.VITE_HA_WEBHOOK_GETVALUES_URL as string | undefined;
  if (!webhookBaseUrl) {
    throw new Error("Webhook N8N non configuré (VITE_HA_WEBHOOK_GETVALUES_URL absent).");
  }

  const url = new URL(webhookBaseUrl);
  url.searchParams.set("time", time);
  url.searchParams.set("value", value);
  logger.log(`${value === START_SESSION_WEBHOOK_VALUE ? "Start" : "End"} session N8N request`, {
    requestUrl: url.toString(),
    ...(value === START_SESSION_WEBHOOK_VALUE ? { startTimeIso: time } : { currentTimeIso: time }),
  });

  return parseWebhookPayload(await fetchWebhook(url.toString(), signal));
};

const validateChargingPoints = (points: ChargingPoint[], source: "CSV Home Assistant" | "N8N"): void => {
  if (points.length === 0) {
    throw new Error(
      source === "N8N"
        ? "Aucun point de puissance et de SOC valide n'a été renvoyé par N8N."
        : "Aucun point valide trouvé. Vérifiez le format du fichier CSV Home Assistant."
    );
  }
};

const persistChargingPoints = async (session: ChargingSession, points: ChargingPoint[]): Promise<void> => {
  await SessionService.saveChargingPoints(session.id, points);
  try {
    await SettingsService.rebuildChargingCurvesFromImports();
  } catch (settingsError) {
    logger.error("Mise à jour de la courbe max véhicule ignorée", settingsError);
  }

  if (session.chargingNetworkId && session.chargerPowerKw > 0) {
    try {
      await applyPhysicsToNetwork(session.chargingNetworkId, session.chargerPowerKw);
    } catch (calibrationError) {
      logger.error("Calibration physique depuis courbe HA ignorée", calibrationError);
    }
  }
};

export const HomeAssistantService = {
  importChargingCurveFromCsv: async (session: ChargingSession, csvText: string): Promise<ChargingPoint[]> => {
    const points = parseHaChargingCsv(csvText);
    validateChargingPoints(points, "CSV Home Assistant");
    await persistChargingPoints(session, points);
    return points;
  },

  getStartSessionValues: async (startTimeIso: string, signal: AbortSignal): Promise<StartSessionValues> => {
    const payload = await fetchSessionValues(startTimeIso, START_SESSION_WEBHOOK_VALUE, signal);
    const record = asWebhookRecord(payload);
    return {
      vehicleTotalKm: record ? parseWebhookNumber(record[MILEAGE_WEBHOOK_VALUE_KEY]) : extractWebhookNumber(payload, MILEAGE_WEBHOOK_VALUE_KEY),
      hasVehicleTotalKm: record ? MILEAGE_WEBHOOK_VALUE_KEY in record : hasWebhookKey(payload, MILEAGE_WEBHOOK_VALUE_KEY),
      startBatteryPercent: record
        ? parseWebhookNumber(record[START_BATTERY_PERCENT_WEBHOOK_VALUE_KEY])
        : extractWebhookNumber(payload, START_BATTERY_PERCENT_WEBHOOK_VALUE_KEY),
      hasStartBatteryPercent: record ? START_BATTERY_PERCENT_WEBHOOK_VALUE_KEY in record : hasWebhookKey(payload, START_BATTERY_PERCENT_WEBHOOK_VALUE_KEY),
    };
  },

  getEndSessionValues: async (currentTimeIso: string, signal: AbortSignal): Promise<EndSessionValues> => {
    const payload = await fetchSessionValues(currentTimeIso, END_SESSION_WEBHOOK_VALUE, signal);
    const record = asWebhookRecord(payload);
    return {
      vehicleTotalKm: record ? parseWebhookNumber(record[MILEAGE_WEBHOOK_VALUE_KEY]) : extractWebhookNumber(payload, MILEAGE_WEBHOOK_VALUE_KEY),
      hasVehicleTotalKm: record ? MILEAGE_WEBHOOK_VALUE_KEY in record : hasWebhookKey(payload, MILEAGE_WEBHOOK_VALUE_KEY),
      endBatteryPercent: record
        ? parseWebhookNumber(record[END_BATTERY_PERCENT_WEBHOOK_VALUE_KEY])
        : extractWebhookNumber(payload, END_BATTERY_PERCENT_WEBHOOK_VALUE_KEY),
      hasEndBatteryPercent: record ? END_BATTERY_PERCENT_WEBHOOK_VALUE_KEY in record : hasWebhookKey(payload, END_BATTERY_PERCENT_WEBHOOK_VALUE_KEY),
    };
  },

  importChargingCurveFromN8n: async (session: ChargingSession): Promise<ChargingPoint[]> => {
    const webhookBaseUrl = (import.meta as ViteImportMeta).env?.VITE_HA_WEBHOOK_URL as string | undefined;
    if (!webhookBaseUrl) {
      throw new Error("Webhook N8N non configuré. Définissez VITE_HA_WEBHOOK_URL dans l'environnement.");
    }

    const from = new Date(session.startTime).toISOString();
    const endMs = new Date(session.startTime).getTime() + session.sessionDurationMin * 60_000;
    const to = new Date(endMs + 2 * 60_000).toISOString();
    const url = new URL(webhookBaseUrl);
    url.searchParams.set("from", from);
    url.searchParams.set("to", to);

    const requestUrl = url.toString();
    logger.log("Webhook import request", { requestUrl, sessionId: session.id, from, to });

    const responseText = await fetchWebhook(requestUrl);
    if (!responseText.trim()) {
      throw new Error("N8N n'a renvoyé aucune donnée pour cette période.");
    }

    let responsePayload: unknown;
    try {
      responsePayload = JSON.parse(responseText);
    } catch {
      throw new Error("N8N a renvoyé une réponse invalide au lieu des données de recharge.");
    }

    const points = parseHaChargingJson(responsePayload);
    validateChargingPoints(points, "N8N");
    await persistChargingPoints(session, points);

    return points;
  },
};
