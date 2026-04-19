import { supabase } from "./supabaseClient";
import { ChargingNetwork, Estimation } from "../types";
import { logger } from "./logger";
import { syncAllSubscriptionCosts } from "./subscriptionService";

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

  addNetwork: async (network: Omit<ChargingNetwork, "id" | "created_at">): Promise<ChargingNetwork> => {
    const { data, error } = await supabase.from("charging_networks").insert([network]).select().single();
    if (error) throw error;
    return {
      ...data,
      pricing_rules: Array.isArray(data.pricing_rules) ? data.pricing_rules : [],
    };
  },

  updateNetwork: async (id: string, network: Partial<ChargingNetwork>): Promise<void> => {
    const { error } = await supabase.from("charging_networks").update(network).eq("id", id);
    if (error) throw error;
    try {
      await syncAllSubscriptionCosts();
    } catch (subErr) {
      logger.warn("updateNetwork: subscription sync failed", subErr);
    }
  },

  deleteNetwork: async (id: string): Promise<void> => {
    const { count: linkedSessionCount, error: countError } = await supabase
      .from("charging_sessions")
      .select("id", { count: "exact", head: true })
      .eq("network_id", id);

    if (countError) throw new Error(countError.message);
    if ((linkedSessionCount ?? 0) > 0) {
      throw new Error("Impossible de supprimer ce reseau tant que des sessions de recharge lui sont rattachees.");
    }

    const { error: estError } = await supabase.from("estimations").delete().eq("network_id", id);
    if (estError) throw new Error("Erreur lors du nettoyage des estimations liées.");

    const { error } = await supabase.from("charging_networks").delete().eq("id", id);
    if (error) throw new Error(error.message);
  },

  autoLinkSessionsToNetworks: async () => {
    logger.warn("autoLinkSessionsToNetworks est obsolete: l'application repose desormais uniquement sur charging_sessions.network_id.");
  },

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
