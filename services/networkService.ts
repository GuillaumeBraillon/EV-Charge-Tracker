import { supabase } from "./supabaseClient";
import { ChargingNetwork, Estimation, UserSettings, PricingRule } from "../types";
import { logger } from "./logger";

// Helper pour calculer le coût sur des valeurs données
export const calculatePriceForScenario = (
  grossKwhInput: number | string,
  durationMinutesInput: number | string,
  pricingRules: PricingRule[],
  startTimeStr?: string,
  paymentCard?: string
): { cost: number; ruleName: string; isSubscription: boolean } => {
  // 1. Sanitize Inputs (Force Number)
  const grossKwh = typeof grossKwhInput === "string" ? parseFloat(grossKwhInput) : grossKwhInput;
  const durationMinutes = typeof durationMinutesInput === "string" ? parseFloat(durationMinutesInput) : durationMinutesInput;

  // Safety check
  if (isNaN(grossKwh) || isNaN(durationMinutes)) {
    return { cost: 0, ruleName: "Erreur données", isSubscription: false };
  }

  if (!pricingRules || pricingRules.length === 0) return { cost: 0, ruleName: "Aucune règle (Gratuit)", isSubscription: false };

  // 2. Time Logic
  const startH = startTimeStr ? parseInt(startTimeStr.split(":")[0]) : 12;
  const startM = startTimeStr ? parseInt(startTimeStr.split(":")[1]) : 0;
  const currentMin = startH * 60 + startM;

  // 3. Rule Selection Logic
  const matchesTime = (rule: PricingRule) => {
    if (!rule.time_range) return true;
    const sH = parseInt(rule.time_range.start.split(":")[0]);
    const sM = parseInt(rule.time_range.start.split(":")[1]);
    const eH = parseInt(rule.time_range.end.split(":")[0]);
    const eM = parseInt(rule.time_range.end.split(":")[1]);
    const rangeStart = sH * 60 + sM;
    const rangeEnd = eH * 60 + eM;
    if (rangeEnd < rangeStart) {
      return currentMin >= rangeStart || currentMin < rangeEnd;
    } else {
      return currentMin >= rangeStart && currentMin < rangeEnd;
    }
  };

  const matchesPayment = (rule: PricingRule) => {
    if (!rule.payment_methods || rule.payment_methods.length === 0) return true;
    if (!paymentCard) return false; // Si règle spécifique mais pas de carte, ne matche pas

    const cardToTest = paymentCard.trim().toLowerCase();
    return rule.payment_methods.some((pm) => {
      const ruleMethod = pm.trim().toLowerCase();
      return ruleMethod === cardToTest || cardToTest.includes(ruleMethod) || ruleMethod.includes(cardToTest);
    });
  };

  const isSpecificPayment = (rule: PricingRule) => rule.payment_methods && rule.payment_methods.length > 0;

  const candidateRules = pricingRules
    .filter((r) => matchesTime(r) && matchesPayment(r))
    .sort((a, b) => {
      // Priorité : Paiement spécifique > Générique
      const aPay = isSpecificPayment(a);
      const bPay = isSpecificPayment(b);
      if (aPay && !bPay) return -1;
      if (!aPay && bPay) return 1;

      // Priorité : Horaire > Tout le temps
      const aTime = !!a.time_range;
      const bTime = !!b.time_range;
      if (aTime && !bTime) return -1;
      if (!aTime && bTime) return 1;

      return 0;
    });

  const activeRule = candidateRules.length > 0 ? candidateRules[0] : null;

  if (!activeRule) {
    return { cost: 0, ruleName: "Aucun tarif applicable", isSubscription: false };
  }

  // 4. Rule Naming (Updated for Clarity: Time > Price > Cards)
  const priceParts: string[] = [];
  activeRule.elements.forEach((el) => {
    const p = Number(el.price);
    if (p > 0) {
      // Logic: If integer, no decimals (6€). Else 2 decimals (0.40€, 6.30€).
      const priceStr = p % 1 === 0 ? p.toFixed(0) : p.toFixed(2);

      if (el.type === "per_kwh") priceParts.push(`${priceStr}€/kWh`);
      else if (el.type === "per_minute") priceParts.push(`${priceStr}€/min`);
      else if (el.type === "per_hour") priceParts.push(`${priceStr}€/h`);
      else if (el.type === "session_fee") priceParts.push(`${priceStr}€ fixe`);
    }
  });

  const priceSummary = priceParts.length > 0 ? priceParts.join(" + ") : "Gratuit";
  let appliedRuleName = priceSummary;

  // Prefix with Time Range if present (Important!)
  if (activeRule.time_range) {
    appliedRuleName = `${activeRule.time_range.start}-${activeRule.time_range.end} : ${appliedRuleName}`;
  }

  // Suffix with Payment Methods if present (Secondary info)
  if (activeRule.payment_methods && activeRule.payment_methods.length > 0) {
    const joined = activeRule.payment_methods.join(", ");
    // If list is too long, truncate
    const cards = joined.length > 25 ? `${activeRule.payment_methods.length} cartes` : joined;
    appliedRuleName += ` (${cards})`;
  }

  // 5. Cost Calculation (BILLING ENGINE)
  let cost = 0;

  // Variables facturables
  let billedKwh = grossKwh;
  let billedMinutes = durationMinutes;

  // A. Gestion de la gratuité (Free Start)
  const freeMin = Number(activeRule.free_start_minutes) || 0;

  if (freeMin > 0) {
    if (durationMinutes <= freeMin) {
      // SESSION ENTIÈREMENT GRATUITE
      return { cost: 0, ruleName: `${appliedRuleName} (Gratuit < ${freeMin}min)`, isSubscription: !!activeRule.is_subscription };
    } else {
      // Prorata
      const paidMinutes = durationMinutes - freeMin;
      const ratio = paidMinutes / durationMinutes;

      billedMinutes = paidMinutes;
      billedKwh = grossKwh * ratio;

      appliedRuleName += ` (Gratuit ${freeMin}min)`;
    }
  }

  // B. Application des éléments de prix
  // On s'assure que les valeurs sont positives
  billedKwh = Math.max(0, billedKwh);
  billedMinutes = Math.max(0, billedMinutes);

  activeRule.elements.forEach((el) => {
    const threshold = Number(el.threshold_start) || 0;
    const price = Number(el.price) || 0;

    if (el.type === "session_fee") {
      // Frais fixe appliqué seulement si la session n'est pas entièrement gratuite (déjà géré par le return plus haut)
      cost += price;
    } else if (el.type === "per_kwh") {
      const chargeable = Math.max(0, billedKwh - threshold);
      cost += chargeable * price;
    } else if (el.type === "per_minute") {
      const chargeable = Math.max(0, billedMinutes - threshold);
      cost += chargeable * price;
    } else if (el.type === "per_hour") {
      const chargeable = Math.max(0, billedMinutes - threshold);
      cost += chargeable * (price / 60);
    }
  });

  return { cost, ruleName: appliedRuleName, isSubscription: !!activeRule.is_subscription };
};

// ---------- Unified public API for network price computation ----------
export interface ComputeNetworkPriceParams {
  network: ChargingNetwork;
  kwh: number;
  durationMinutes: number;
  startTime?: string; // ISO string or "HH:MM"
  paymentCard?: string;
}

export interface ComputeNetworkPriceResult {
  cost: number;
  pricePerKwh: number;
  ruleName: string;
  isSubscription: boolean;
}

export const computeNetworkPriceUnified = ({ network, kwh, durationMinutes, startTime, paymentCard }: ComputeNetworkPriceParams): ComputeNetworkPriceResult => {
  const toTimeStr = (s?: string): string | undefined => {
    if (!s) return undefined;
    if (/^\d{1,2}:\d{2}$/.test(s)) {
      const parts = s.split(":");
      const hh = parts[0].padStart(2, "0");
      return `${hh}:${parts[1]}`;
    }
    const d = new Date(s);
    if (!isNaN(d.getTime())) {
      return `${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}`;
    }
    return undefined;
  };

  const timeStr = toTimeStr(startTime);

  const raw = calculatePriceForScenario(kwh, durationMinutes, network.pricing_rules, timeStr, paymentCard);

  const cost = Number(isFinite(raw.cost) ? Number(raw.cost.toFixed(2)) : 0);
  const pricePerKwh = kwh && kwh > 0 ? Number((cost / kwh).toFixed(3)) : 0;

  return {
    cost,
    pricePerKwh,
    ruleName: raw.ruleName || "Aucun tarif",
    isSubscription: !!raw.isSubscription,
  };
};

export const findMatchingNetwork = (
  networks: ChargingNetwork[],
  sessionNameInput?: string,
  sessionTypeInput?: string,
  sessionPowerInput?: number
): ChargingNetwork | null => {
  const normalize = (s?: string) => (s || "").toString().trim().toLowerCase();

  const sessionName = normalize(sessionNameInput);
  const sessionType = normalize(sessionTypeInput);
  const sessionPower = Number(sessionPowerInput) || 0;

  const nameMatches = networks.filter((n) => normalize(n.name) === sessionName);
  const typeMatches = nameMatches.filter((n) => normalize(n.charger_type) === sessionType);

  const pickClosestByPower = (arr: ChargingNetwork[]) => {
    if (!arr.length) return null;

    return arr.reduce((best, cur) => {
      const bestDiff = Math.abs((best.power_kw || 0) - sessionPower);
      const curDiff = Math.abs((cur.power_kw || 0) - sessionPower);
      return curDiff < bestDiff ? cur : best;
    });
  };

  let matched = pickClosestByPower(typeMatches);

  if (!matched) {
    matched = pickClosestByPower(nameMatches);
  }

  if (!matched) {
    const partials = networks.filter((n) => normalize(n.name).includes(sessionName));
    matched = pickClosestByPower(partials);
  }

  return matched || null;
};

export const NetworkService = {
  // --- Networks ---
  getNetworks: async (): Promise<ChargingNetwork[]> => {
    const { data, error } = await supabase.from("charging_networks").select("*").order("name", { ascending: true }).order("power_kw", { ascending: false });

    if (error) throw error;

    return (data || []).map((n) => {
      let rules = n.pricing_rules;
      // Parsing robuste
      if (typeof rules === "string") {
        try {
          rules = JSON.parse(rules);
        } catch (error) {
          logger.error("Failed to parse pricing_rules for network", { networkId: n.id, error });
          rules = [];
        }
      }
      return {
        ...n,
        pricing_rules: Array.isArray(rules) ? rules : [],
      };
    });
  },

  addNetwork: async (network: Omit<ChargingNetwork, "id" | "created_at">): Promise<void> => {
    const { error } = await supabase.from("charging_networks").insert([network]);
    if (error) throw error;
  },

  updateNetwork: async (id: string, network: Partial<ChargingNetwork>): Promise<void> => {
    const { error } = await supabase.from("charging_networks").update(network).eq("id", id);
    if (error) throw error;
  },

  deleteNetwork: async (id: string): Promise<void> => {
    const { error: estError } = await supabase.from("estimations").delete().eq("network_id", id);
    if (estError) throw new Error("Erreur lors du nettoyage des estimations liées.");

    try {
      await supabase.from("charging_sessions").update({ network_id: null }).eq("network_id", id);
    } catch (error) {
      logger.warn("Avertissement détachement sessions:", error);
    }

    const { error } = await supabase.from("charging_networks").delete().eq("id", id);
    if (error) throw new Error(error.message);
  },

  autoLinkSessionsToNetworks: async () => {
    const { data: networks } = await supabase.from("charging_networks").select("id, name");
    if (!networks) return;
    for (const n of networks) {
      await supabase.from("charging_sessions").update({ network_id: n.id }).ilike("network", n.name).is("network_id", null);
    }
  },

  // simulatePrice removed — use computeNetworkPriceUnified exported function instead

  // --- Estimations Engine (RANGE AWARE) ---
  calculateEstimation: (
    network: ChargingNetwork,
    period: "DAY" | "NIGHT",
    settings: UserSettings,
    startSoc: number,
    endSoc: number,
    startTimeStr?: string,
    paymentCard?: string
  ) => {
    // 1. Determine Physics Parameters (Standard)
    const useProfilePhysics = (network.sample_count || 0) > 0;

    let rampThreshold = useProfilePhysics ? network.ramp_down_threshold_pct || 80 : settings.ramp_down_threshold_pct;
    const lossFactor = useProfilePhysics ? network.loss_factor || 0.1 : network.charger_type === "AC" ? 0.15 : settings.dc_loss_factor;

    const isFastDC = network.charger_type === "DC" && network.power_kw >= 50;
    const isSlowDC = network.charger_type === "DC" && network.power_kw < 50;

    if (isSlowDC && rampThreshold <= 85) rampThreshold = 95;
    if (network.charger_type === "AC") rampThreshold = 100;

    const defaultEff = isFastDC ? 0.85 : 0.9;
    let effPreRamp = useProfilePhysics ? network.efficiency_pre_ramp || defaultEff : defaultEff;
    const maxAllowedEff = network.charger_type === "AC" ? 1.0 : isSlowDC ? 0.98 : 0.92;
    if (effPreRamp > maxAllowedEff) effPreRamp = maxAllowedEff;

    let effPostRamp = useProfilePhysics ? network.efficiency_post_ramp || 0.4 : 0.4;
    if (network.charger_type === "AC") {
      effPreRamp = 1.0;
      effPostRamp = 1.0;
    }

    // 2. Power & Energy Calculation
    const stationNominalPower = network.power_kw;
    const vehicleMaxPower = network.charger_type === "AC" ? settings.vehicle_max_ac_power_kw || 11 : settings.vehicle_max_dc_power_kw || 139;

    const effectiveMaxPowerKw = Math.min(stationNominalPower, vehicleMaxPower);
    const capacity = settings.battery_capacity_kwh;

    // Segment 1 & 2
    const socPhase1 = Math.max(0, Math.min(endSoc, rampThreshold) - startSoc);
    const netEnergyPhase1 = capacity * (socPhase1 / 100);
    const grossEnergyPhase1 = netEnergyPhase1 / (1 - lossFactor);

    const socPhase2 = Math.max(0, endSoc - Math.max(startSoc, rampThreshold));
    const netEnergyPhase2 = capacity * (socPhase2 / 100);
    const grossEnergyPhase2 = netEnergyPhase2 / (1 - lossFactor);

    // Duration
    const powerPhase1 = effectiveMaxPowerKw * effPreRamp;
    const powerPhase2 = effectiveMaxPowerKw * effPostRamp;
    const timePhase1Hours = powerPhase1 > 0 ? grossEnergyPhase1 / powerPhase1 : 0;
    const timePhase2Hours = powerPhase2 > 0 ? grossEnergyPhase2 / powerPhase2 : 0;

    let overheadToAddHours = 0;
    if (useProfilePhysics && network.fixed_overhead_min != null) {
      overheadToAddHours = network.fixed_overhead_min / 60;
    } else {
      overheadToAddHours = settings.session_fixed_overhead_min / 60;
      let minOverhead = 1 / 60;
      if (isFastDC) minOverhead = 4 / 60;
      if (overheadToAddHours < minOverhead) overheadToAddHours = minOverhead;
    }

    const totalDurationHours = timePhase1Hours + timePhase2Hours + overheadToAddHours;
    const durationMinutes = Math.round(totalDurationHours * 60);
    const grossKwhTotal = grossEnergyPhase1 + grossEnergyPhase2;

    // --- RANGE CALCULATION (VARIANCE) ---
    // Define confidence level based on samples
    // 0 samples = High Variance (+/- 10%)
    // > 5 samples = Low Variance (+/- 4%)
    let variancePct = 0.1;
    if ((network.sample_count || 0) > 2) variancePct = 0.07;
    if ((network.sample_count || 0) > 5) variancePct = 0.04;

    // Calculate Ranges
    // Cost calculation is complex (tiers, etc), so we must run the price engine on the ranges
    const minDuration = Math.floor(durationMinutes * (1 - variancePct));
    const maxDuration = Math.ceil(durationMinutes * (1 + variancePct));

    const minKwh = grossKwhTotal * (1 - variancePct);
    const maxKwh = grossKwhTotal * (1 + variancePct);

    // 1. Calculate Standard (Central) Price
    const standard = calculatePriceForScenario(grossKwhTotal, durationMinutes, network.pricing_rules, startTimeStr, paymentCard);

    // 2. Calculate Optimistic Price (Less time, less energy)
    const optimistic = calculatePriceForScenario(minKwh, minDuration, network.pricing_rules, startTimeStr, paymentCard);

    // 3. Calculate Pessimistic Price (More time, more energy)
    const pessimistic = calculatePriceForScenario(maxKwh, maxDuration, network.pricing_rules, startTimeStr, paymentCard);

    const costPerKwh = grossKwhTotal > 0 ? standard.cost / grossKwhTotal : 0;

    return {
      duration_minutes: durationMinutes,
      duration_min: minDuration,
      duration_max: maxDuration,

      cost_total: parseFloat(standard.cost.toFixed(2)),
      cost_min: parseFloat(optimistic.cost.toFixed(2)),
      cost_max: parseFloat(pessimistic.cost.toFixed(2)),

      cost_kwh: parseFloat(costPerKwh.toFixed(2)),

      gross_kwh: parseFloat(grossKwhTotal.toFixed(2)),
      gross_kwh_min: parseFloat(minKwh.toFixed(2)),
      gross_kwh_max: parseFloat(maxKwh.toFixed(2)),

      applied_rule_name: standard.ruleName,
      is_subscription: standard.isSubscription,
    };
  },

  // --- Calibration Logic ---
  syncNetworkCalibration: async (settings: UserSettings) => {
    const { data: sessions, error: sessError } = await supabase.from("charging_sessions").select("*").gt("duration_minutes", 5).gt("kwh_recharged", 1);

    if (sessError || !sessions) throw sessError;

    /**
     * Groupement des sessions pour la calibration.
     * Priorité : si la session a un `network_id` → on utilise `id:<uuid>` comme clé
     *            (source de vérité, évite les doublons liés aux noms incohérents).
     * Fallback  : sessions sans network_id → clé `name|type|power` (comportement legacy).
     */
    const groups: Record<string, (typeof sessions)[0][]> = {};
    sessions.forEach((s) => {
      const key = s.network_id ? `id:${s.network_id}` : `${(s.network || "Autre").trim()}|${s.charger_type || "DC"}|${s.power_kw || 0}`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(s);
    });

    const { data: existingNetworks } = await supabase.from("charging_networks").select("*");
    const processedNetworkIds = new Set<string>();
    const vehicleCapacity = settings.battery_capacity_kwh || 60;

    for (const key in groups) {
      const groupSessions = groups[key];

      // Résoudre le réseau cible : par ID (préféré) ou par nom/type/puissance (legacy)
      const isIdKey = key.startsWith("id:");
      let existing: (typeof existingNetworks extends (infer T)[] | null ? T : never) | undefined;
      let name: string;
      let chargerType: "AC" | "DC";
      let powerKw: number;

      if (isIdKey) {
        const networkId = key.slice(3);
        existing = existingNetworks?.find((n) => n.id === networkId);
        if (!existing) {
          // Réseau supprimé ou introuvable : ignorer ce groupe
          logger.warn(`[syncCalibration] networkId="${networkId}" introuvable, groupe ignoré`);
          continue;
        }
        name = existing.name;
        chargerType = existing.charger_type as "AC" | "DC";
        powerKw = existing.power_kw;
      } else {
        const [keyName, keyType, keyPower] = key.split("|");
        name = keyName;
        chargerType = keyType as "AC" | "DC";
        powerKw = parseFloat(keyPower);

        existing = existingNetworks?.find(
          (n) => n.name.toLowerCase() === name.toLowerCase() && n.charger_type === chargerType && Math.abs(n.power_kw - powerKw) < 1
        );
      } // fin du bloc else (clé legacy)

      // Raccourci local pour les lookups des valeurs de calibration
      const lookupExisting = () =>
        existing ??
        existingNetworks?.find((n) => n.name.toLowerCase() === name.toLowerCase() && n.charger_type === chargerType && Math.abs(n.power_kw - powerKw) < 1);

      let totalCost = 0;
      let totalKwh = 0;

      let weightedEfficiencySum = 0;
      let validPhysicsSamples = 0;
      let weightedLossSum = 0;
      let validLossSamples = 0;

      groupSessions.forEach((s) => {
        totalCost += s.cost_euro;
        totalKwh += s.kwh_recharged;

        if (s.duration_minutes > 10 && s.kwh_recharged > 2 && powerKw > 0) {
          const durationHours = s.duration_minutes / 60;
          if (durationHours > 0) {
            const realAvgPower = s.kwh_recharged / durationHours;
            let eff = realAvgPower / powerKw;
            if (eff > 1.0) eff = 1.0;
            if (eff > 0.4) {
              weightedEfficiencySum += eff * s.kwh_recharged;
              validPhysicsSamples += s.kwh_recharged;
            }
          }
        }

        const isBulkSession = s.percent_end <= 90;
        const percentDiff = s.percent_end - s.percent_start;
        if (percentDiff > 10 && s.kwh_recharged > 5) {
          const netKwh = (percentDiff / 100) * vehicleCapacity;
          if (s.kwh_recharged > 0) {
            const ratio = netKwh / s.kwh_recharged;
            if (ratio > 0.5 && ratio <= 1.1) {
              const sampleLoss = 1 - ratio;
              if (isBulkSession) {
                weightedLossSum += sampleLoss * s.kwh_recharged;
                validLossSamples += s.kwh_recharged;
              }
            }
          }
        }
      });

      if (validLossSamples === 0) {
        groupSessions.forEach((s) => {
          const percentDiff = s.percent_end - s.percent_start;
          if (percentDiff > 10 && s.kwh_recharged > 5) {
            const netKwh = (percentDiff / 100) * vehicleCapacity;
            const ratio = netKwh / s.kwh_recharged;
            if (ratio > 0.5 && ratio <= 1.1) {
              const sampleLoss = 1 - ratio;
              weightedLossSum += sampleLoss * s.kwh_recharged;
              validLossSamples += s.kwh_recharged;
            }
          }
        });
      }

      const avgCost = totalKwh > 0 ? totalCost / totalKwh : 0;

      let calibratedEfficiency = 0.85;
      if (validPhysicsSamples > 0) {
        calibratedEfficiency = weightedEfficiencySum / validPhysicsSamples;
      } else {
        const ref = lookupExisting();
        if (ref) calibratedEfficiency = ref.efficiency_pre_ramp;
        else if (chargerType === "AC") calibratedEfficiency = 0.95;
      }

      let calibratedLoss = 0.1;
      if (validLossSamples > 0) {
        calibratedLoss = weightedLossSum / validLossSamples;
        const maxLoss = chargerType === "DC" ? 0.18 : 0.25;
        calibratedLoss = Math.max(-0.05, Math.min(maxLoss, calibratedLoss));
      } else {
        const ref = lookupExisting();
        if (ref) calibratedLoss = ref.loss_factor;
        else if (chargerType === "AC") calibratedLoss = settings.ac_loss_factor;
        else calibratedLoss = settings.dc_loss_factor;
      }

      let calibratedThreshold = 80;
      if (chargerType === "DC" && powerKw < 50) {
        calibratedThreshold = 95;
      } else if (chargerType === "AC") {
        calibratedThreshold = 100;
      } else {
        const ref = lookupExisting();
        if (ref) calibratedThreshold = ref.ramp_down_threshold_pct || 80;
      }

      const payload: Partial<ChargingNetwork> = {
        sample_count: groupSessions.length,
        average_cost_per_kwh: parseFloat(avgCost.toFixed(3)),
        efficiency_pre_ramp: parseFloat(calibratedEfficiency.toFixed(3)),
        loss_factor: parseFloat(calibratedLoss.toFixed(3)),
        ramp_down_threshold_pct: calibratedThreshold,
      };

      const target = existing ?? lookupExisting();
      if (target) {
        // Mise à jour du réseau existant (trouvé par ID ou par nom)
        await supabase.from("charging_networks").update(payload).eq("id", target.id);
        processedNetworkIds.add(target.id);
      } else if (!isIdKey) {
        // Création uniquement pour les sessions orphelines (sans networkId)
        // Les sessions avec networkId pointant vers un réseau supprimé sont ignorées (log ci-dessus)
        logger.warn(`[syncCalibration] Création auto-réseau (orphelin): ${name} ${chargerType} ${powerKw}kW`);
        await supabase.from("charging_networks").insert([
          {
            name: name,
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
  },

  analyzeNetworkPerformance: async () => ({ count: 0, realAvgPower: 0, recommendedLoss: 0, recommendedEfficiency: 0 }),

  saveEstimation: async (est: Omit<Estimation, "id" | "created_at">) => {
    const { start_time_snapshot, ...payload } = est;
    const fullPayload = { ...payload, start_time_snapshot };
    const { error } = await supabase.from("estimations").insert([fullPayload]);
    if (error) throw error;
  },

  getEstimations: async (): Promise<Estimation[]> => {
    const { data, error } = await supabase.from("estimations").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    return data || [];
  },

  deleteEstimation: async (id: string) => {
    const { error } = await supabase.from("estimations").delete().eq("id", id);
    if (error) throw error;
  },
};
