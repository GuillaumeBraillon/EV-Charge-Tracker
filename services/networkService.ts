
import { supabase } from './supabaseClient';
import { ChargingNetwork, Estimation, UserSettings, ChargingSession, PricingRule } from '../types';

export const NetworkService = {
  // --- Networks ---
  getNetworks: async (): Promise<ChargingNetwork[]> => {
    const { data, error } = await supabase
      .from('charging_networks')
      .select('*')
      .order('name', { ascending: true })
      .order('power_kw', { ascending: false });

    if (error) throw error;
    
    // Ensure pricing_rules is an array if null in DB
    return (data || []).map(n => ({
        ...n,
        pricing_rules: n.pricing_rules || []
    }));
  },

  addNetwork: async (network: Omit<ChargingNetwork, 'id' | 'created_at'>): Promise<void> => {
    const { error } = await supabase
      .from('charging_networks')
      .insert([network]);
    if (error) throw error;
  },

  updateNetwork: async (id: string, network: Partial<ChargingNetwork>): Promise<void> => {
    const { error } = await supabase
      .from('charging_networks')
      .update(network)
      .eq('id', id);
    if (error) throw error;
  },

  deleteNetwork: async (id: string): Promise<void> => {
    // 1. D'abord supprimer les estimations liées
    const { error: estError } = await supabase
      .from('estimations')
      .delete()
      .eq('network_id', id);

    if (estError) throw new Error("Erreur lors du nettoyage des estimations liées.");

    // 2. Détacher les sessions (Set NULL pour respecter la FK si CASCADE n'est pas utilisé)
    try {
        await supabase
          .from('charging_sessions')
          .update({ network_id: null } as any)
          .eq('network_id', id);
    } catch (e) {
        console.warn("Avertissement détachement sessions:", e);
    }

    // 3. Supprimer le réseau
    const { data, error } = await supabase
      .from('charging_networks')
      .delete()
      .eq('id', id)
      .select();
      
    if (error) {
        if (error.code === '23503') throw new Error("Ce réseau est encore référencé par des sessions.");
        throw new Error(error.message);
    }
  },

  // --- Utility for Database Maintenance ---
  // Tente de lier les sessions orphelines (network_id null) à un réseau existant par le nom
  autoLinkSessionsToNetworks: async () => {
      const { data: networks } = await supabase.from('charging_networks').select('id, name');
      if(!networks) return;

      for(const n of networks) {
          // On update les sessions qui ont le même nom de réseau mais pas d'ID
          await supabase
            .from('charging_sessions')
            .update({ network_id: n.id } as any)
            .ilike('network', n.name) // Case insensitive match
            .is('network_id', null);
      }
  },

  // --- Estimations Engine (PURE RULES BASED) ---
  calculateEstimation: (
    network: ChargingNetwork, 
    period: 'DAY' | 'NIGHT', 
    settings: UserSettings,
    startSoc: number,
    endSoc: number,
    startTimeStr?: string, // "HH:MM"
    paymentCard?: string // e.g., "CB", "Fulli", "SoWatt"
  ) => {
    // 1. Determine Physics Parameters
    // Trust network data as soon as we have 1 sample
    const useProfilePhysics = (network.sample_count || 0) > 0;
    
    let rampThreshold = useProfilePhysics ? (network.ramp_down_threshold_pct || 80) : settings.ramp_down_threshold_pct;
    let lossFactor = useProfilePhysics ? (network.loss_factor || 0.1) : (network.charger_type === 'AC' ? 0.15 : settings.dc_loss_factor);
    
    // TWEAK: Default efficiency reduced to 0.80. 
    // SAFETY CAP: Even if DB says 0.9, we cap at 0.85 because 0.9 is often unrealistic for average DC speed.
    let effPreRamp = useProfilePhysics ? (network.efficiency_pre_ramp || 0.80) : 0.80;
    if (effPreRamp > 0.85) effPreRamp = 0.85;

    let effPostRamp = useProfilePhysics ? (network.efficiency_post_ramp || 0.4) : 0.40;

    if (network.charger_type === 'AC') {
        rampThreshold = 100;
        effPreRamp = 1.0; 
        effPostRamp = 1.0;
    }

    // 2. Power & Energy
    const stationNominalPower = network.power_kw;
    const vehicleMaxPower = network.charger_type === 'AC' 
        ? (settings.vehicle_max_ac_power_kw || 11) 
        : (settings.vehicle_max_dc_power_kw || 139);
    
    const effectiveMaxPowerKw = Math.min(stationNominalPower, vehicleMaxPower);
    const capacity = settings.battery_capacity_kwh;
    
    // Segment 1: Start -> Ramp
    const socPhase1 = Math.max(0, Math.min(endSoc, rampThreshold) - startSoc);
    const netEnergyPhase1 = capacity * (socPhase1 / 100);
    const grossEnergyPhase1 = netEnergyPhase1 / (1 - lossFactor);

    // Segment 2: Ramp -> End
    const socPhase2 = Math.max(0, endSoc - Math.max(startSoc, rampThreshold));
    const netEnergyPhase2 = capacity * (socPhase2 / 100);
    const grossEnergyPhase2 = netEnergyPhase2 / (1 - lossFactor);

    // 3. Duration
    const powerPhase1 = effectiveMaxPowerKw * effPreRamp;
    const powerPhase2 = effectiveMaxPowerKw * effPostRamp;

    const timePhase1Hours = powerPhase1 > 0 ? grossEnergyPhase1 / powerPhase1 : 0;
    const timePhase2Hours = powerPhase2 > 0 ? grossEnergyPhase2 / powerPhase2 : 0;
    
    // CHANGE: Overhead logic with Minimums
    let overheadToAddHours = settings.session_fixed_overhead_min / 60;
    if (useProfilePhysics && network.fixed_overhead_min !== undefined) {
        overheadToAddHours = network.fixed_overhead_min / 60;
    }
    // FORCE MINIMUM OVERHEAD: 4 min for DC (Handshake + Parking + Auth + Ramp-up)
    const minOverhead = network.charger_type === 'DC' ? (4/60) : (1/60);
    if (overheadToAddHours < minOverhead) overheadToAddHours = minOverhead;

    const totalDurationHours = timePhase1Hours + timePhase2Hours + overheadToAddHours;
    const durationMinutes = Math.round(totalDurationHours * 60);
    const grossKwhTotal = grossEnergyPhase1 + grossEnergyPhase2;
    
    let cost = 0;
    let appliedRuleName = "Tarif par défaut";

    // --- 4. Cost Calculation (RULES ONLY) ---
    if (network.pricing_rules && network.pricing_rules.length > 0) {
        // "Rule: Start time defines the rate for the whole session"
        const startH = startTimeStr ? parseInt(startTimeStr.split(':')[0]) : 12;
        const startM = startTimeStr ? parseInt(startTimeStr.split(':')[1]) : 0;
        const currentMin = startH * 60 + startM;

        let activeRule: PricingRule | null = null;
        
        const matchesTime = (rule: PricingRule) => {
             if (!rule.time_range) return true; // Applies all day
             const sH = parseInt(rule.time_range.start.split(':')[0]);
             const sM = parseInt(rule.time_range.start.split(':')[1]);
             const eH = parseInt(rule.time_range.end.split(':')[0]);
             const eM = parseInt(rule.time_range.end.split(':')[1]);
             const rangeStart = sH * 60 + sM;
             const rangeEnd = eH * 60 + eM;
             if (rangeEnd < rangeStart) { // Cross midnight
                 return (currentMin >= rangeStart || currentMin < rangeEnd);
             } else {
                 return (currentMin >= rangeStart && currentMin < rangeEnd);
             }
        };

        const matchesPayment = (rule: PricingRule) => {
            // If rule has NO payment methods, it matches everything (unless a specific one is found later)
            if (!rule.payment_methods || rule.payment_methods.length === 0) return true;
            // If rule HAS payment methods, it only matches if current card is in list
            if (paymentCard && rule.payment_methods.includes(paymentCard)) return true;
            return false;
        };

        const isSpecificPayment = (rule: PricingRule) => 
            rule.payment_methods && rule.payment_methods.length > 0;

        // Sort rules by specificity: Specific Payment > Specific Time
        const candidateRules = network.pricing_rules
            .filter(r => matchesPayment(r) && matchesTime(r))
            .sort((a, b) => {
                // Priority 1: Specific Payment
                const aPay = isSpecificPayment(a);
                const bPay = isSpecificPayment(b);
                if (aPay && !bPay) return -1;
                if (!aPay && bPay) return 1;

                // Priority 2: Specific Time
                const aTime = !!a.time_range;
                const bTime = !!b.time_range;
                if (aTime && !bTime) return -1;
                if (!aTime && bTime) return 1;

                return 0;
            });

        if (candidateRules.length > 0) {
            activeRule = candidateRules[0];
            appliedRuleName = activeRule.id; // Or a better label if available
        }

        if (activeRule) {
             let billedKwh = grossKwhTotal;
             let billedMinutes = durationMinutes;

             // Handle "Free Start Minutes" logic
             if (activeRule.free_start_minutes && activeRule.free_start_minutes > 0) {
                 const freeHours = activeRule.free_start_minutes / 60;
                 let freeKwh = 0;

                 if (freeHours <= timePhase1Hours) {
                    const avgGridPower1 = timePhase1Hours > 0 ? grossEnergyPhase1 / timePhase1Hours : 0;
                    freeKwh = freeHours * avgGridPower1;
                 } else {
                    const remainingFreeHours = freeHours - timePhase1Hours;
                    freeKwh += grossEnergyPhase1; 
                    const avgGridPower2 = timePhase2Hours > 0 ? grossEnergyPhase2 / timePhase2Hours : 0;
                    const effectiveFreePhase2 = Math.min(remainingFreeHours, timePhase2Hours);
                    freeKwh += effectiveFreePhase2 * avgGridPower2;
                 }

                 billedKwh = Math.max(0, billedKwh - freeKwh);
                 billedMinutes = Math.max(0, billedMinutes - activeRule.free_start_minutes);
             }

             const billedKwhRounded = Math.ceil(billedKwh);
             const billedMinutesRounded = Math.ceil(billedMinutes);

             activeRule.elements.forEach(el => {
                 const threshold = el.threshold_start || 0;
                 const price = el.price || 0;

                 if (el.type === 'session_fee') {
                     cost += price;
                 } else if (el.type === 'per_kwh') {
                     const chargeable = Math.max(0, billedKwhRounded - threshold);
                     cost += chargeable * price;
                 } else if (el.type === 'per_minute') {
                     const chargeable = Math.max(0, billedMinutesRounded - threshold);
                     cost += chargeable * price;
                 } else if (el.type === 'per_hour') {
                     const chargeable = Math.max(0, billedMinutesRounded - threshold);
                     cost += chargeable * (price / 60);
                 }
             });
        }
    }

    const costPerKwh = grossKwhTotal > 0 ? cost / grossKwhTotal : 0;

    return {
      duration_minutes: durationMinutes,
      cost_total: parseFloat(cost.toFixed(2)),
      cost_kwh: parseFloat(costPerKwh.toFixed(2)),
      gross_kwh: parseFloat(grossKwhTotal.toFixed(2)),
      applied_rule_name: appliedRuleName
    };
  },

  // --- Calibration Logic ---
  syncNetworkCalibration: async (settings: UserSettings) => {
    // 1. Fetch ALL valid sessions
    const { data: sessions, error: sessError } = await supabase
        .from('charging_sessions')
        .select('*')
        .gt('duration_minutes', 5)
        .gt('kwh_recharged', 1);

    if (sessError || !sessions) throw sessError;

    // 2. Group by Network Identity
    const groups: Record<string, ChargingSession[]> = {};
    sessions.forEach(s => {
        const name = (s.network || 'Autre').trim();
        const type = s.charger_type || 'DC'; 
        const power = s.power_kw || 0;
        const key = `${name}|${type}|${power}`;
        if (!groups[key]) groups[key] = [];
        groups[key].push(s);
    });

    const { data: existingNetworks } = await supabase.from('charging_networks').select('*');
    const processedNetworkIds = new Set<string>();

    // 3. Calibrate
    for (const key in groups) {
        const groupSessions = groups[key];
        const [name, type, powerStr] = key.split('|');
        const powerKw = parseFloat(powerStr);
        const chargerType = type as 'AC' | 'DC';
        
        let totalCost = 0; 
        let totalKwh = 0;
        groupSessions.forEach(s => { totalCost += s.cost_euro; totalKwh += s.kwh_recharged; });
        const avgCost = totalKwh > 0 ? totalCost / totalKwh : 0;

        const existing = existingNetworks?.find(n => 
            n.name.toLowerCase() === name.toLowerCase() && 
            n.charger_type === chargerType &&
            Math.abs(n.power_kw - powerKw) < 1 
        );

        const payload: Partial<ChargingNetwork> = {
            sample_count: groupSessions.length,
            average_cost_per_kwh: parseFloat(avgCost.toFixed(3)) 
        };

        if (existing) {
            await supabase.from('charging_networks').update(payload).eq('id', existing.id);
            processedNetworkIds.add(existing.id);
        } else {
            await supabase.from('charging_networks').insert([{
                name: name,
                charger_type: chargerType,
                power_kw: powerKw,
                color: '#94a3b8',
                notes: 'Auto-généré',
                pricing_rules: [], // Clean init
                ...payload
            }]);
        }
    }
  },

  analyzeNetworkPerformance: async () => ({ count: 0, realAvgPower: 0, recommendedLoss: 0, recommendedEfficiency: 0 }),
  
  saveEstimation: async (est: Omit<Estimation, 'id' | 'created_at'>) => { 
      const { start_time_snapshot, ...payload } = est;
      // Note: Re-enabling start_time_snapshot as per previous request if column exists
      const fullPayload = { ...payload, start_time_snapshot };
      
      const { error } = await supabase.from('estimations').insert([fullPayload]); 
      if (error) throw error;
  },
  
  getEstimations: async (): Promise<Estimation[]> => { 
      const { data, error } = await supabase.from('estimations').select('*').order('created_at', {ascending:false}); 
      if (error) throw error;
      return data || []; 
  },
  
  deleteEstimation: async (id: string) => { 
      const { error } = await supabase.from('estimations').delete().eq('id', id); 
      if (error) throw error;
  }
};
