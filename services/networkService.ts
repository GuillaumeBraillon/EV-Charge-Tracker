import { supabase } from "./supabaseClient";
import { ChargingNetwork, Estimation } from "../types";
import { mapEstimationFromDb, mapEstimationToDb, mapNetworkFromDb, mapNetworkToDb } from "./mappers";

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

    return (data || []).map(mapNetworkFromDb);
  },

  addNetwork: async (network: Omit<ChargingNetwork, "id" | "createdAt">): Promise<ChargingNetwork> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = session?.user?.id;

    const dbPayload = mapNetworkToDb({ ...network, userId });
    const { data, error } = await supabase.from("charging_networks").insert([dbPayload]).select().single();
    if (error) throw error;
    return mapNetworkFromDb(data);
  },

  updateNetwork: async (id: string, network: Partial<ChargingNetwork>): Promise<void> => {
    const dbPayload = mapNetworkToDb(network);
    // Remove undefined
    const cleanedPayload = Object.fromEntries(Object.entries(dbPayload).filter(([_, v]) => v !== undefined));
    const { error } = await supabase.from("charging_networks").update(cleanedPayload).eq("id", id);
    if (error) throw error;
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

  saveEstimation: async (est: Omit<Estimation, "id" | "createdAt">) => {
    // Get current user session
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = session?.user?.id;

    const dbPayload = mapEstimationToDb({ ...est, userId });
    const { error } = await supabase.from("estimations").insert([dbPayload]);
    if (error) throw error;
  },

  getEstimations: async (): Promise<Estimation[]> => {
    const { data, error } = await supabase.from("estimations").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    return (data || []).map(mapEstimationFromDb);
  },

  deleteEstimation: async (id: string) => {
    const { error } = await supabase.from("estimations").delete().eq("id", id);
    if (error) throw error;
  },
};
