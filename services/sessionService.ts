
import { supabase } from './supabaseClient';
import { SettingsService } from './settingsService';
import { NetworkService } from './networkService';
import { ChargingSession, ComputedSessionStats, GlobalStats, UserSettings } from '../types';

// Helper to calculate derived stats with dynamic settings
const enrichSession = (
  session: ChargingSession, 
  prevSession: ChargingSession | null, 
  settings: UserSettings
): ComputedSessionStats => {
  const distance = prevSession ? session.mileage_km - prevSession.mileage_km : 0;
  
  // Consumption logic: 
  // Calculate battery % used since last charge
  let percent_consumed_driving = 0;
  if (prevSession) {
    percent_consumed_driving = prevSession.percent_end - session.percent_start;
    // Handle edge case if user didn't charge to full or negative logic
    if (percent_consumed_driving < 0) percent_consumed_driving = 0; 
  }

  // Use dynamic battery capacity from settings
  const kwhConsumedEstimated = (percent_consumed_driving / 100) * settings.battery_capacity_kwh;
  const conso100 = distance > 0 ? (kwhConsumedEstimated / distance) * 100 : 0;

  // Use dynamic reference cost from settings
  const savings = (distance / 100) * settings.ref_cost_100km - session.cost_euro;

  return {
    ...session,
    percent_diff: session.percent_end - session.percent_start,
    distance_since_last: distance,
    consumption_kwh_100km: parseFloat(conso100.toFixed(1)),
    savings_euro: parseFloat(savings.toFixed(2)),
    cost_per_kwh: session.kwh_recharged > 0 ? parseFloat((session.cost_euro / session.kwh_recharged).toFixed(2)) : 0
  };
};

// Helper for background calibration
const triggerCalibration = async () => {
    try {
        const settings = await SettingsService.getSettings();
        await NetworkService.syncNetworkCalibration(settings);
    } catch (e) {
        console.error("Auto-calibration failed", e);
    }
};

// Remove computed fields before sending to DB
const cleanPayload = (data: Partial<ComputedSessionStats>) => {
  // Destructure to separate DB fields from computed fields
  // Also remove 'id' and 'created_at' to be safe during updates/inserts if they are passed in body
  const { 
    id, 
    created_at, 
    distance_since_last,
    consumption_kwh_100km,
    savings_euro,
    cost_per_kwh,
    percent_diff,
    ...dbFields 
  } = data;
  return dbFields;
};

export const SessionService = {
  getSessions: async (): Promise<ComputedSessionStats[]> => {
    // 1. Fetch Settings first
    const settings = await SettingsService.getSettings();

    // 2. Fetch Sessions
    const { data, error } = await supabase
      .from('charging_sessions')
      .select('*')
      .order('start_time', { ascending: true });

    if (error) {
      console.error('Error fetching sessions:', error);
      throw error;
    }

    if (!data) return [];

    const rawSessions = data as ChargingSession[];

    // Sort by mileage then date
    const sorted = [...rawSessions].sort((a, b) => {
      if (a.mileage_km !== b.mileage_km) return a.mileage_km - b.mileage_km;
      return new Date(a.start_time).getTime() - new Date(b.start_time).getTime();
    });
    
    const enriched: ComputedSessionStats[] = [];
    for (let i = 0; i < sorted.length; i++) {
      const prev = i > 0 ? sorted[i - 1] : null;
      // Pass settings to helper
      enriched.push(enrichSession(sorted[i], prev, settings));
    }
    
    return enriched.reverse();
  },

  addSession: async (session: Omit<ChargingSession, 'id'>): Promise<void> => {
    const cleaned = cleanPayload(session as any);
    const { error } = await supabase
      .from('charging_sessions')
      .insert([cleaned]);

    if (error) {
      console.error('Error adding session:', error);
      throw error;
    }

    await triggerCalibration();
  },

  updateSession: async (id: string, session: Partial<ChargingSession>): Promise<void> => {
    const cleaned = cleanPayload(session as any);
    const { error } = await supabase
      .from('charging_sessions')
      .update(cleaned)
      .eq('id', id);

    if (error) {
      console.error('Error updating session:', error);
      throw error;
    }

    await triggerCalibration();
  },

  deleteSession: async (id: string): Promise<void> => {
    const { error } = await supabase
      .from('charging_sessions')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Error deleting session:', error);
      throw error;
    }

    await triggerCalibration();
  },

  getStats: (sessions: ComputedSessionStats[]): GlobalStats => {
    const total_kwh = sessions.reduce((acc, s) => acc + s.kwh_recharged, 0);
    const total_cost = sessions.reduce((acc, s) => acc + s.cost_euro, 0);
    const total_sessions = sessions.length;
    
    const validDrivingSessions = sessions.filter(s => s.distance_since_last > 0);
    const total_distance = validDrivingSessions.reduce((acc, s) => acc + s.distance_since_last, 0);
    const total_savings = validDrivingSessions.reduce((acc, s) => acc + s.savings_euro, 0);
    
    let total_consumed_kwh = 0;
    
    validDrivingSessions.forEach(s => {
       const consumption = s.consumption_kwh_100km * s.distance_since_last / 100;
       total_consumed_kwh += consumption;
    });

    const avg_conso_100km = total_distance > 0 
      ? (total_consumed_kwh / total_distance) * 100
      : 0;

    return {
      total_kwh: parseFloat(total_kwh.toFixed(1)),
      total_cost: parseFloat(total_cost.toFixed(2)),
      avg_conso_100km: parseFloat(avg_conso_100km.toFixed(1)),
      total_savings: parseFloat(total_savings.toFixed(2)),
      total_sessions,
      total_distance
    };
  }
};
