import { supabase } from "./supabaseClient";
import { ChargingNetwork, ChargingPoint, NetworkChargingProfile, UserSettings } from "../types";
import { logger } from "./logger";
import { analyzeChargingProfile } from "./networkProfileAnalysis";
import { mapNetworkToDb } from "./mappers";
import { normalizeText } from "./normalize";
import { DEFAULT_BATTERY_CAPACITY_KWH, DEFAULT_RAMP_DOWN_THRESHOLD_PCT } from "./defaults";

// Types pour les records Supabase
interface SessionRecord {
  id: string;
  network_id?: string | null;
  charger_type: string;
  power_kw: number;
  kwh_recharged: number;
  cost_euro: number;
  duration_minutes: number;
  percent_start: number;
  percent_end: number;
}

interface NetworkRecord {
  id: string;
  name: string;
  charger_type: string;
  power_kw: number;
  loss_factor: number;
  efficiency_pre_ramp: number;
  ramp_down_threshold_pct: number;
}

const SESSION_SELECT = "id, network_id, charger_type, power_kw, kwh_recharged, cost_euro, duration_minutes, percent_start, percent_end";

const fetchCalibrationSessions = async (): Promise<SessionRecord[]> => {
  const { data, error } = await supabase.from("charging_sessions").select(SESSION_SELECT).gt("duration_minutes", 5).gt("kwh_recharged", 1);

  if (error || !data) {
    throw error;
  }

  return data as SessionRecord[];
};

const buildGroupKey = (session: SessionRecord): string => {
  if (session.network_id) return `id:${session.network_id}`;
  return `orphan|${session.charger_type || "DC"}|${session.power_kw || 0}`;
};

const findNetworkByKey = (key: string, existingNetworks: NetworkRecord[], name: string, chargerType: string, powerKw: number): NetworkRecord | undefined => {
  if (key.startsWith("id:")) {
    return existingNetworks.find((n) => n.id === key.slice(3));
  }
  return existingNetworks.find((n) => normalizeText(n.name) === normalizeText(name) && n.charger_type === chargerType && Math.abs(n.power_kw - powerKw) < 1);
};

const computeCalibrationPayload = (
  groupSessions: SessionRecord[],
  chargerType: string,
  powerKw: number,
  vehicleCapacity: number,
  existingNetwork: NetworkRecord | undefined,
  settings: UserSettings
): Partial<ChargingNetwork> => {
  let totalCost = 0;
  let totalKwh = 0;
  let weightedEfficiencySum = 0;
  let validPhysicsSamples = 0;
  let weightedLossSum = 0;
  let validLossSamples = 0;

  groupSessions.forEach((s) => {
    totalCost += s.cost_euro;
    totalKwh += s.kwh_recharged;

    // Efficacité
    if (s.duration_minutes > 10 && s.kwh_recharged > 2 && powerKw > 0) {
      const durationHours = s.duration_minutes / 60;
      if (durationHours > 0) {
        let eff = s.kwh_recharged / durationHours / powerKw;
        if (eff > 1.0) eff = 1.0;
        if (eff > 0.4) {
          weightedEfficiencySum += eff * s.kwh_recharged;
          validPhysicsSamples += s.kwh_recharged;
        }
      }
    }

    // Pertes (sessions bulk uniquement)
    const percentDiff = s.percent_end - s.percent_start;
    if (percentDiff > 10 && s.kwh_recharged > 5) {
      const netKwh = (percentDiff / 100) * vehicleCapacity;
      const ratio = netKwh / s.kwh_recharged;
      if (ratio > 0.5 && ratio <= 1.1) {
        const sampleLoss = 1 - ratio;
        if (s.percent_end <= 90) {
          weightedLossSum += sampleLoss * s.kwh_recharged;
          validLossSamples += s.kwh_recharged;
        }
      }
    }
  });

  // Fallback pertes sans filtre bulk
  if (validLossSamples === 0) {
    groupSessions.forEach((s) => {
      const percentDiff = s.percent_end - s.percent_start;
      if (percentDiff > 10 && s.kwh_recharged > 5) {
        const netKwh = (percentDiff / 100) * vehicleCapacity;
        const ratio = netKwh / s.kwh_recharged;
        if (ratio > 0.5 && ratio <= 1.1) {
          weightedLossSum += (1 - ratio) * s.kwh_recharged;
          validLossSamples += s.kwh_recharged;
        }
      }
    });
  }

  const avgCost = totalKwh > 0 ? totalCost / totalKwh : 0;

  // Efficacité calibrée
  let calibratedEfficiency = 0.85;
  if (validPhysicsSamples > 0) {
    calibratedEfficiency = weightedEfficiencySum / validPhysicsSamples;
  } else if (existingNetwork) {
    calibratedEfficiency = existingNetwork.efficiency_pre_ramp;
  } else if (chargerType === "AC") {
    calibratedEfficiency = 0.95;
  }

  // Pertes calibrées
  let calibratedLoss = 0.1;
  if (validLossSamples > 0) {
    calibratedLoss = weightedLossSum / validLossSamples;
    const maxLoss = chargerType === "DC" ? 0.18 : 0.25;
    calibratedLoss = Math.max(-0.05, Math.min(maxLoss, calibratedLoss));
  } else if (existingNetwork) {
    calibratedLoss = existingNetwork.loss_factor;
  } else if (chargerType === "AC") {
    calibratedLoss = settings.acLossFactor;
  } else {
    calibratedLoss = settings.dcLossFactor;
  }

  // Seuil de ralentissement
  let calibratedThreshold = 80;
  if (chargerType === "DC" && powerKw < 50) {
    calibratedThreshold = 95;
  } else if (chargerType === "AC") {
    calibratedThreshold = 100;
  } else if (existingNetwork) {
    calibratedThreshold = existingNetwork.ramp_down_threshold_pct || DEFAULT_RAMP_DOWN_THRESHOLD_PCT;
  }

  return {
    sampleCount: groupSessions.length,
    averageCostPerKwh: parseFloat(avgCost.toFixed(3)),
    efficiencyPreRamp: parseFloat(calibratedEfficiency.toFixed(3)),
    lossFactor: parseFloat(calibratedLoss.toFixed(3)),
    rampDownThresholdPct: calibratedThreshold,
  };
};

export const syncNetworkCalibration = async (settings: UserSettings): Promise<void> => {
  const sessions = await fetchCalibrationSessions();

  const { data: existingNetworks } = await supabase
    .from("charging_networks")
    .select("id, name, charger_type, power_kw, loss_factor, efficiency_pre_ramp, ramp_down_threshold_pct");

  const networks: NetworkRecord[] = existingNetworks || [];
  const vehicleCapacity = settings.batteryCapacityKwh || DEFAULT_BATTERY_CAPACITY_KWH;

  // Groupement des sessions
  const groups: Record<string, SessionRecord[]> = {};
  sessions.forEach((s) => {
    const key = buildGroupKey(s);
    if (!groups[key]) groups[key] = [];
    groups[key].push(s);
  });

  for (const key of Object.keys(groups)) {
    const groupSessions = groups[key];
    const isIdKey = key.startsWith("id:");
    const isOrphanKey = key.startsWith("orphan|");

    let name: string;
    let chargerType: string;
    let powerKw: number;

    if (isIdKey) {
      const networkId = key.slice(3);
      const found = networks.find((n) => n.id === networkId);
      if (!found) {
        logger.warn(`[syncCalibration] networkId="${networkId}" introuvable, groupe ignoré`);
        continue;
      }
      name = found.name;
      chargerType = found.charger_type;
      powerKw = found.power_kw;
    } else {
      const [, keyType, keyPower] = key.split("|");
      name = "Réseau non lié";
      chargerType = keyType;
      powerKw = parseFloat(keyPower);
    }

    if (isOrphanKey) {
      logger.warn("[syncCalibration] Sessions sans network_id ignorees", {
        chargerType,
        powerKw,
        count: groupSessions.length,
      });
      continue;
    }

    const target = findNetworkByKey(key, networks, name, chargerType, powerKw);
    const payload = computeCalibrationPayload(groupSessions, chargerType, powerKw, vehicleCapacity, target, settings);

    if (target) {
      await supabase
        .from("charging_networks")
        .update(
          mapNetworkToDb({
            ...target,
            ...payload,
          })
        )
        .eq("id", target.id);
    } else if (!isIdKey) {
      logger.warn(`[syncCalibration] Création auto-réseau (orphelin): ${name} ${chargerType} ${powerKw}kW`);
      const {
        data: { session: authSession },
      } = await supabase.auth.getSession();
      const userId = authSession?.user?.id;

      await supabase.from("charging_networks").insert([
        {
          name,
          user_id: userId,
          charger_type: chargerType,
          power_kw: powerKw,
          color: "#94a3b8",
          notes: "Auto-généré",
          pricing_rules: [],
          ...payload,
        },
      ]);
    }
  }
};

// ─────────────────────────────────────────────────────────────
//  Calibration depuis une courbe de recharge réelle (HA CSV)
// ─────────────────────────────────────────────────────────────

interface PhysicsFromPoints {
  ramp_down_threshold_pct: number;
  efficiency_pre_ramp: number;
  efficiency_post_ramp: number;
}

// ─── Consolidation : agréger les courbes de recharge de toutes les sessions ──

/**
 * Fusionne les courbes de recharge de plusieurs sessions en un profil SOC→puissance.
 * Chaque SOC entier (0–100) accumule une moyenne pondérée de la puissance observée.
 *
 * @param allSessionPoints  Tableau de tableaux : un ChargingPoint[] par session
 * @returns Profil consolidé trié par SOC croissant
 */
export const consolidateSessionPoints = (allSessionPoints: ChargingPoint[][]): NetworkChargingProfile[] => {
  const buckets = new Map<number, { sum: number; count: number }>();

  for (const sessionPoints of allSessionPoints) {
    for (const p of sessionPoints) {
      if (p.soc === null || p.powerKw === null || p.powerKw < 0.5) continue;
      const socBucket = Math.round(p.soc);
      const existing = buckets.get(socBucket) ?? { sum: 0, count: 0 };
      existing.sum += p.powerKw;
      existing.count += 1;
      buckets.set(socBucket, existing);
    }
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a - b)
    .map(([soc, { sum, count }]) => ({
      soc,
      powerKw: parseFloat((sum / count).toFixed(3)),
      count,
    }));
};

/**
 * Dérive les paramètres physiques clés depuis un profil SOC→puissance consolidé.
 * Utilise une moyenne pondérée par `count` pour chaque plage.
 */
const extractPhysicsFromProfile = (profile: NetworkChargingProfile[], nominalPowerKw: number): PhysicsFromPoints | null => {
  if (profile.length < 10) return null;

  const sorted = [...profile].sort((a, b) => a.soc - b.soc);
  const analysis = analyzeChargingProfile(sorted);
  const rampSoc = analysis.rampDownThresholdPct;

  if (analysis.peakPowerKw === null || rampSoc === null) return null;

  const preRamp = sorted.filter((p) => p.soc < rampSoc);
  const postRamp = sorted.filter((p) => p.soc >= rampSoc);

  const weightedAvg = (pts: NetworkChargingProfile[]) => {
    let totalWeight = 0;
    let weightedPowerSum = 0;

    for (const point of pts) {
      totalWeight += point.count;
      weightedPowerSum += point.powerKw * point.count;
    }

    return totalWeight > 0 ? weightedPowerSum / totalWeight : 0;
  };

  const preAvg = weightedAvg(preRamp);
  const postAvg = postRamp.length >= 3 ? weightedAvg(postRamp) : 0;

  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  const effPre = clamp(preAvg / nominalPowerKw, 0.3, 1.0);
  const effPost = postRamp.length >= 3 ? clamp(postAvg / nominalPowerKw, 0.1, 0.9) : 0.4;

  return {
    ramp_down_threshold_pct: Math.round(rampSoc),
    efficiency_pre_ramp: parseFloat(effPre.toFixed(3)),
    efficiency_post_ramp: parseFloat(effPost.toFixed(3)),
  };
};

/**
 * Consolide toutes les courbes HA importées pour un réseau, calcule les
 * paramètres physiques depuis le profil consolidé, puis sauvegarde en base.
 *
 * La fonction récupère toutes les sessions du réseau ayant des `charging_points`,
 * les fusionne par bucket SOC (cf. consolidateSessionPoints), et met à jour :
 *   - charging_profile : profil SOC→puissance consolidé (JSONB)
 *   - ha_calibrated    : true
 *   - ramp_down_threshold_pct, efficiency_pre_ramp, efficiency_post_ramp
 *
 * @param networkId      ID du réseau à mettre à jour
 * @param nominalPowerKw Puissance nominale du chargeur
 */
export const applyPhysicsToNetwork = async (networkId: string, nominalPowerKw: number): Promise<void> => {
  // 1. Récupérer toutes les sessions du réseau ayant des courbes HA
  const { data, error } = await supabase.from("charging_sessions").select("charging_points").eq("network_id", networkId).not("charging_points", "is", null);

  if (error) {
    logger.error("[applyPhysicsToNetwork] Échec de la récupération des sessions", error);
    throw error;
  }

  const allPoints = (data ?? []).map((s) => s.charging_points as ChargingPoint[] | null).filter((p): p is ChargingPoint[] => p !== null && p.length > 0);

  if (allPoints.length === 0) {
    logger.warn("[applyPhysicsToNetwork] Aucune courbe HA disponible pour ce réseau", { networkId });
    return;
  }

  // 2. Consolider en profil SOC→puissance
  const profile = consolidateSessionPoints(allPoints);

  if (profile.length < 10) {
    const { error: sparseUpdateError } = await supabase.from("charging_networks").update({ charging_profile: profile }).eq("id", networkId);
    if (sparseUpdateError) {
      logger.error("[applyPhysicsToNetwork] Mise à jour du profil sparse échouée", sparseUpdateError);
      throw sparseUpdateError;
    }
    logger.warn("[applyPhysicsToNetwork] Profil consolidé trop sparse", { networkId, buckets: profile.length });
    return;
  }

  // 3. Extraire les paramètres physiques
  const physics = extractPhysicsFromProfile(profile, nominalPowerKw);
  if (!physics) {
    const { error: profileOnlyUpdateError } = await supabase.from("charging_networks").update({ charging_profile: profile }).eq("id", networkId);
    if (profileOnlyUpdateError) {
      logger.error("[applyPhysicsToNetwork] Mise à jour du profil sans physics échouée", profileOnlyUpdateError);
      throw profileOnlyUpdateError;
    }
    logger.warn("[applyPhysicsToNetwork] Extraction physique insuffisante", { networkId });
    return;
  }

  // 4. Sauvegarder profil + physics sur le réseau
  const { error: updateError } = await supabase
    .from("charging_networks")
    .update({ ...physics, ha_calibrated: true, charging_profile: profile })
    .eq("id", networkId);

  if (updateError) {
    logger.error("[applyPhysicsToNetwork] Mise à jour réseau échouée", updateError);
    throw updateError;
  }

  logger.log("[applyPhysicsToNetwork] Profil consolidé et physics sauvegardés", {
    networkId,
    sessions: allPoints.length,
    socRange: `${profile[0].soc}%–${profile[profile.length - 1].soc}%`,
    buckets: profile.length,
    ...physics,
  });
};
