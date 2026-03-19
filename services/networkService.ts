import { supabase } from "./supabaseClient";
import { ChargingNetwork, Estimation } from "../types";
import { logger } from "./logger";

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
