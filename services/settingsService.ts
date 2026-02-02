
import { supabase } from './supabaseClient';
import { UserSettings } from '../types';
import { logger } from './logger';

export const SettingsService = {
  getSettings: async (): Promise<UserSettings> => {
    const { data, error } = await supabase
      .from('user_settings')
      .select('*')
      .limit(1)
      .single();

    if (error) {
      logger.warn('Error fetching settings, using defaults', error);
      // Fallback defaults if DB is empty or error
      return {
        id: 'default',
        battery_capacity_kwh: 60,
        
        // Default Thermal Reference (Gazole generic)
        ref_consumption_l_100km: 6.0, 
        fuel_type_id: 1, // Gazole
        ref_fuel_price: 1.75, // Default price
        ref_ev_consumption_kwh_100km: 18.0, // Default EV consumption for calculation
        
        // Default Vehicle Limits
        vehicle_max_ac_power_kw: 11,
        vehicle_max_dc_power_kw: 139,
        
        // Global Defaults
        ramp_down_threshold_pct: 80,
        session_fixed_overhead_min: 3,
        ac_loss_factor: 0.10,
        dc_loss_factor: 0.10
      };
    }
    
    // Migration helper: if old data exists but new fields are missing
    const safeData = {
        ...data,
        ref_consumption_l_100km: data.ref_consumption_l_100km ?? 6.0,
        fuel_type_id: data.fuel_type_id ?? 1,
        ref_fuel_price: data.ref_fuel_price ?? 1.75,
        ref_ev_consumption_kwh_100km: data.ref_ev_consumption_kwh_100km ?? 18.0,
        vehicle_max_ac_power_kw: data.vehicle_max_ac_power_kw ?? 11,
        vehicle_max_dc_power_kw: data.vehicle_max_dc_power_kw ?? 139
    };

    return safeData;
  },

  updateSettings: async (id: string, settings: Partial<UserSettings>): Promise<void> => {
    // Check if ID exists, if 'default' (fallback mode), we need to insert instead
    if (id === 'default') {
       const { error } = await supabase.from('user_settings').insert([settings]);
       if (error) throw error;
    } else {
       const { error } = await supabase
        .from('user_settings')
        .update(settings)
        .eq('id', id);
       if (error) throw error;
    }
  }
};
