import { supabase } from "./supabaseClient";
import { ChargingNetwork, UserSettings } from "../types";
import { logger } from "./logger";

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

const SESSION_SELECT =
  "id, network_id, charger_type, power_kw, kwh_recharged, cost_euro, duration_minutes, percent_start, percent_end";

const fetchCalibrationSessions = async (): Promise<SessionRecord[]> => {
  const { data, error } = await supabase
    .from("charging_sessions")
    .select(SESSION_SELECT)
    .gt("duration_minutes", 5)
    .gt("kwh_recharged", 1);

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
  return existingNetworks.find((n) => n.name.toLowerCase() === name.toLowerCase() && n.charger_type === chargerType && Math.abs(n.power_kw - powerKw) < 1);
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
    calibratedLoss = settings.ac_loss_factor;
  } else {
    calibratedLoss = settings.dc_loss_factor;
  }

  // Seuil de ralentissement
  let calibratedThreshold = 80;
  if (chargerType === "DC" && powerKw < 50) {
    calibratedThreshold = 95;
  } else if (chargerType === "AC") {
    calibratedThreshold = 100;
  } else if (existingNetwork) {
    calibratedThreshold = existingNetwork.ramp_down_threshold_pct || 80;
  }

  return {
    sample_count: groupSessions.length,
    average_cost_per_kwh: parseFloat(avgCost.toFixed(3)),
    efficiency_pre_ramp: parseFloat(calibratedEfficiency.toFixed(3)),
    loss_factor: parseFloat(calibratedLoss.toFixed(3)),
    ramp_down_threshold_pct: calibratedThreshold,
  };
};

export const syncNetworkCalibration = async (settings: UserSettings): Promise<void> => {
  const sessions = await fetchCalibrationSessions();

  const { data: existingNetworks } = await supabase
    .from("charging_networks")
    .select("id, name, charger_type, power_kw, loss_factor, efficiency_pre_ramp, ramp_down_threshold_pct");

  const networks: NetworkRecord[] = existingNetworks || [];
  const vehicleCapacity = settings.battery_capacity_kwh || 60;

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
      await supabase.from("charging_networks").update(payload).eq("id", target.id);
    } else if (!isIdKey) {
      logger.warn(`[syncCalibration] Création auto-réseau (orphelin): ${name} ${chargerType} ${powerKw}kW`);
      await supabase.from("charging_networks").insert([
        {
          name,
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
