
import { supabase } from './supabaseClient';
import { UserSettings } from '../types';

export const SettingsService = {
  getSettings: async (): Promise<UserSettings> => {
    const { data, error } = await supabase
      .from('user_settings')
      .select('*')
      .limit(1)
      .single();

    if (error) {
      console.warn('Error fetching settings, using defaults', error);
      // Fallback defaults if DB is empty or error
      return {
        id: 'default',
        battery_capacity_kwh: 60,
        ref_cost_100km: 10.85,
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
    return data;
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
