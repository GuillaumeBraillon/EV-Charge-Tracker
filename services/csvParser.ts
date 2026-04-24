import { ChargingPoint } from "../types";

// ─────────────────────────────────────────────────────────────
//  Types internes
// ─────────────────────────────────────────────────────────────

interface RawRow {
  entityId: string;
  state: string;
  lastChanged: string;
}

interface HaJsonEntry {
  entity_id?: unknown;
  state?: unknown;
  time?: unknown;
  last_changed?: unknown;
}

// ─────────────────────────────────────────────────────────────
//  Constantes
// ─────────────────────────────────────────────────────────────

const BUCKET_MS = 30_000; // Arrondi à 30 secondes

// ─────────────────────────────────────────────────────────────
//  Fonctions pures utilitaires
// ─────────────────────────────────────────────────────────────

/** Arrondit un timestamp ISO à la tranche de 30 secondes la plus proche. */
const roundToNearest30s = (isoString: string): string => {
  const ts = new Date(isoString).getTime();
  const rounded = Math.round(ts / BUCKET_MS) * BUCKET_MS;
  return new Date(rounded).toISOString();
};

/** Calcule la moyenne d'un tableau de nombres. */
const average = (vals: number[]): number => {
  let total = 0;
  for (const value of vals) {
    total += value;
  }

  return total / vals.length;
};

/** Détecte le séparateur CSV (virgule ou tabulation). */
const detectSeparator = (headerLine: string): string => (headerLine.includes("\t") ? "\t" : ",");

// ─────────────────────────────────────────────────────────────
//  Parsing bas niveau
// ─────────────────────────────────────────────────────────────

/**
 * Transforme le texte CSV brut en lignes structurées.
 * Ignore les lignes invalides et les états "unavailable".
 */
const parseCsvRows = (csvText: string): RawRow[] => {
  const lines = csvText.trim().split("\n");
  if (lines.length < 2) return [];

  const sep = detectSeparator(lines[0]);
  const header = lines[0].split(sep).map((h) => h.trim().toLowerCase().replace(/"/g, ""));

  const entityIdx = header.indexOf("entity_id");
  const stateIdx = header.indexOf("state");
  const timeIdx = header.indexOf("last_changed");

  if (entityIdx < 0 || stateIdx < 0 || timeIdx < 0) return [];

  return lines
    .slice(1)
    .map((line) => {
      const cols = line.split(sep);
      return {
        entityId: (cols[entityIdx] ?? "").trim().replace(/"/g, ""),
        state: (cols[stateIdx] ?? "").trim().replace(/"/g, ""),
        lastChanged: (cols[timeIdx] ?? "").trim().replace(/"/g, ""),
      };
    })
    .filter((r) => r.entityId && r.state && r.lastChanged && r.state !== "unavailable");
};

/**
 * Transforme un payload JSON HA/N8N en lignes structurées.
 * Accepte les champs `time` (N8N) ou `last_changed`.
 */
const parseJsonRows = (payload: unknown): RawRow[] => {
  if (!Array.isArray(payload)) return [];

  return payload
    .filter((entry): entry is HaJsonEntry => typeof entry === "object" && entry !== null)
    .map((entry) => {
      const time = typeof entry.time === "string" && entry.time ? entry.time : typeof entry.last_changed === "string" ? entry.last_changed : "";
      return {
        entityId: typeof entry.entity_id === "string" ? entry.entity_id : "",
        state: typeof entry.state === "string" ? entry.state : entry.state != null ? String(entry.state) : "",
        lastChanged: time,
      };
    })
    .filter((r) => r.entityId && r.state && r.lastChanged && r.state !== "unavailable");
};

// ─────────────────────────────────────────────────────────────
//  Agrégation par bucket
// ─────────────────────────────────────────────────────────────

/**
 * Regroupe les valeurs numériques par tranche de 30 secondes.
 * powerMap : power → valeurs brutes (négatives pendant la charge)
 * socMap   : soc   → valeurs brutes (pourcentage batterie)
 */
const buildTimeBuckets = (
  rows: RawRow[]
): {
  powerMap: Map<string, number[]>;
  socMap: Map<string, number[]>;
} => {
  const powerMap = new Map<string, number[]>();
  const socMap = new Map<string, number[]>();

  for (const row of rows) {
    const val = parseFloat(row.state);
    if (isNaN(val)) continue;

    const bucket = roundToNearest30s(row.lastChanged);
    const isPower = row.entityId.endsWith("_power");
    const isSoc = row.entityId.endsWith("_soc");

    if (isPower) {
      // Pendant la charge HA, la puissance est négative.
      // Les valeurs >= 0 signifient généralement fin de charge / bruit capteur.
      if (val >= 0) continue;
      const existing = powerMap.get(bucket) ?? [];
      existing.push(val);
      powerMap.set(bucket, existing);
    } else if (isSoc) {
      const existing = socMap.get(bucket) ?? [];
      existing.push(val);
      socMap.set(bucket, existing);
    }
  }

  return { powerMap, socMap };
};

// ─────────────────────────────────────────────────────────────
//  Export principal
// ─────────────────────────────────────────────────────────────

/**
 * Parse un export CSV Home Assistant contenant les capteurs `_power` et `_soc`.
 *
 * - Les timestamps sont arrondis à 30 secondes; les doublons sont moyennés.
 * - La puissance est stockée en valeur absolue (kW positif).
 * - Seuls les points de la période de charge active sont conservés
 *   (puissance > 0.5 kW ou SOC disponible dans cet intervalle).
 *
 * @returns Tableau trié par temps ascendant de ChargingPoint
 */
export const parseHaChargingCsv = (csvText: string): ChargingPoint[] => {
  const rows = parseCsvRows(csvText);
  if (rows.length === 0) return [];

  const { powerMap, socMap } = buildTimeBuckets(rows);

  const allBuckets = new Set([...powerMap.keys(), ...socMap.keys()]);

  const points: ChargingPoint[] = Array.from(allBuckets)
    .sort()
    .map((bucket) => {
      const powerVals = powerMap.get(bucket);
      const socVals = socMap.get(bucket);

      // La puissance HA est négative pendant la charge → on passe en positif
      const rawPower = powerVals ? average(powerVals) : null;
      const powerKw = rawPower !== null ? parseFloat(Math.abs(rawPower).toFixed(3)) : null;

      const soc = socVals ? parseFloat(average(socVals).toFixed(1)) : null;

      return { time: bucket, soc, powerKw };
    })
    .filter((p) => p.soc !== null && p.powerKw !== null && p.powerKw > 0.5);

  return points;
};

/**
 * Parse une réponse JSON Home Assistant/N8N contenant `entity_id`, `state`
 * et `time` (ou `last_changed`) en `ChargingPoint[]`.
 */
export const parseHaChargingJson = (payload: unknown): ChargingPoint[] => {
  const rows = parseJsonRows(payload);
  if (rows.length === 0) return [];

  const { powerMap, socMap } = buildTimeBuckets(rows);
  const allBuckets = new Set([...powerMap.keys(), ...socMap.keys()]);

  return Array.from(allBuckets)
    .sort()
    .map((bucket) => {
      const powerVals = powerMap.get(bucket);
      const socVals = socMap.get(bucket);

      const rawPower = powerVals ? average(powerVals) : null;
      const powerKw = rawPower !== null ? parseFloat(Math.abs(rawPower).toFixed(3)) : null;
      const soc = socVals ? parseFloat(average(socVals).toFixed(1)) : null;

      return { time: bucket, soc, powerKw };
    })
    .filter((p) => p.soc !== null && p.powerKw !== null && p.powerKw > 0.5);
};
