import { ChargingSession, ComputedSessionStats, GlobalStats } from '../types';

const BATTERY_CAPACITY_KWH = 60;
const REF_COST_100KM = 10.85;

// Raw data from user import
const RAW_DATA = [
  { start_time: '2025-08-01T19:33:00', location: 'Carrefour Vénissieux', payment_card: 'CB', network: 'Carrefour Energies', charger_type: 'AC', power_kw: 22, percent_start: 90, percent_end: 93, kwh_recharged: 2.25, cost_euro: 0.00, mileage_km: 12, duration_minutes: 14, remarks: '' },
  { start_time: '2025-08-02T18:50:00', location: 'Carrefour Vénissieux', payment_card: 'CB', network: 'Carrefour Energies', charger_type: 'AC', power_kw: 22, percent_start: 87, percent_end: 96, kwh_recharged: 6.59, cost_euro: 0.00, mileage_km: 75, duration_minutes: 42, remarks: '' },
  { start_time: '2025-08-04T14:02:00', location: 'Eborn Villard de Lans', payment_card: 'SoWatt', network: 'eBorn', charger_type: 'AC', power_kw: 22, percent_start: 53, percent_end: 83, kwh_recharged: 21.10, cost_euro: 9.94, mileage_km: 211, duration_minutes: 126, remarks: '' },
  { start_time: '2025-08-08T15:36:00', location: 'MG Lyon', payment_card: 'SoWatt', network: 'DC', charger_type: 'DC', power_kw: 120, percent_start: 39, percent_end: 100, kwh_recharged: 45.05, cost_euro: 0.00, mileage_km: 394, duration_minutes: 75, remarks: 'Offert par commercial MG' },
  { start_time: '2025-08-10T10:25:00', location: 'Mornas village', payment_card: 'SoWatt', network: 'IONITY', charger_type: 'DC', power_kw: 300, percent_start: 54, percent_end: 85, kwh_recharged: 22.14, cost_euro: 14.17, mileage_km: 590, duration_minutes: 21, remarks: '' },
  { start_time: '2025-08-11T12:14:00', location: 'Carrefour Ollioules', payment_card: 'CB', network: 'Carrefour Energies', charger_type: 'AC', power_kw: 22, percent_start: 28, percent_end: 47, kwh_recharged: 12.16, cost_euro: 0.88, mileage_km: 794, duration_minutes: 82, remarks: 'Charge coupé en cours' },
  { start_time: '2025-08-11T13:42:00', location: 'Carrefour Ollioules', payment_card: 'SoWatt', network: 'Carrefour Energies', charger_type: 'DC', power_kw: 300, percent_start: 47, percent_end: 84, kwh_recharged: 24.85, cost_euro: 15.56, mileage_km: 794, duration_minutes: 20, remarks: '' },
  { start_time: '2025-08-16T18:49:00', location: 'Carrefour Ollioules', payment_card: 'SoWatt', network: 'Carrefour Energies', charger_type: 'DC', power_kw: 300, percent_start: 51, percent_end: 97, kwh_recharged: 34.61, cost_euro: 21.68, mileage_km: 908, duration_minutes: 47, remarks: '' },
  { start_time: '2025-08-16T21:30:00', location: 'Mornas village', payment_card: 'SoWatt', network: 'IONITY', charger_type: 'DC', power_kw: 350, percent_start: 36, percent_end: 95, kwh_recharged: 42.14, cost_euro: 26.65, mileage_km: 1094, duration_minutes: 43, remarks: '' },
  { start_time: '2025-08-23T12:10:00', location: 'Total Garibaldi', payment_card: 'SoWatt', network: 'TotalEnergies', charger_type: 'DC', power_kw: 300, percent_start: 14, percent_end: 83, kwh_recharged: 46.88, cost_euro: 29.35, mileage_km: 1350, duration_minutes: 30, remarks: '' },
  { start_time: '2025-08-25T15:13:00', location: 'Eni Crest', payment_card: 'SoWatt (Cadeau)', network: 'Eni', charger_type: 'DC', power_kw: 110, percent_start: 29, percent_end: 82, kwh_recharged: 35.88, cost_euro: 22.61, mileage_km: 1542, duration_minutes: 27, remarks: 'Jamais débité 22,61 €' },
  { start_time: '2025-08-29T10:18:00', location: 'Camping le Cousteau', payment_card: 'Fulli', network: 'Autre', charger_type: 'AC', power_kw: 22, percent_start: 41, percent_end: 68, kwh_recharged: 17.49, cost_euro: 8.64, mileage_km: 1711, duration_minutes: 103, remarks: '' },
  { start_time: '2025-08-30T11:55:00', location: 'Camping le Cousteau', payment_card: 'Fulli', network: 'Autre', charger_type: 'AC', power_kw: 22, percent_start: 27, percent_end: 62, kwh_recharged: 23.25, cost_euro: 11.52, mileage_km: 1884, duration_minutes: 136, remarks: '' },
  { start_time: '2025-08-31T15:50:00', location: 'Izivia robin', payment_card: 'IZIVIA Access', network: 'Izivia', charger_type: 'DC', power_kw: 24, percent_start: 20, percent_end: 83, kwh_recharged: 40.80, cost_euro: 10.70, mileage_km: 2040, duration_minutes: 106, remarks: '' },
  { start_time: '2025-09-13T19:52:00', location: 'Carrefour Vénissieux', payment_card: 'CB', network: 'Carrefour Energies', charger_type: 'AC', power_kw: 22, percent_start: 77, percent_end: 92, kwh_recharged: 9.85, cost_euro: 0.00, mileage_km: 2068, duration_minutes: 59, remarks: '' },
  { start_time: '2025-10-04T16:45:00', location: 'MG Lyon', payment_card: 'SoWatt (Cadeau)', network: 'SoWatt', charger_type: 'DC', power_kw: 120, percent_start: 13, percent_end: 98, kwh_recharged: 59.15, cost_euro: 31.94, mileage_km: 2308, duration_minutes: 82, remarks: 'En deux fois coupé a 96%' },
  { start_time: '2025-10-24T18:38:00', location: 'MG Lyon', payment_card: 'SoWatt (Cadeau)', network: 'SoWatt', charger_type: 'DC', power_kw: 120, percent_start: 19, percent_end: 83, kwh_recharged: 43.50, cost_euro: 23.63, mileage_km: 2538, duration_minutes: 30, remarks: '' },
  { start_time: '2025-10-31T09:44:00', location: 'Super u Marignier', payment_card: 'SoWatt (Cadeau)', network: 'SoWatt', charger_type: 'DC', power_kw: 200, percent_start: 13, percent_end: 100, kwh_recharged: 59.97, cost_euro: 32.38, mileage_km: 2745, duration_minutes: 80, remarks: '' },
  { start_time: '2025-11-08T17:20:00', location: 'MG Lyon', payment_card: 'SoWatt (Cadeau)', network: 'SoWatt', charger_type: 'DC', power_kw: 120, percent_start: 16, percent_end: 84, kwh_recharged: 45.59, cost_euro: 24.62, mileage_km: 3016, duration_minutes: 34, remarks: '' },
  { start_time: '2025-11-15T17:23:00', location: 'Carrefour Vénissieux', payment_card: 'CB', network: 'Carrefour Energies', charger_type: 'AC', power_kw: 22, percent_start: 76, percent_end: 91, kwh_recharged: 10.13, cost_euro: 0.00, mileage_km: 3051, duration_minutes: 59, remarks: '' },
  { start_time: '2025-11-29T12:29:00', location: 'Mg Lyon', payment_card: 'SoWatt (Cadeau)', network: 'SoWatt', charger_type: 'DC', power_kw: 120, percent_start: 53, percent_end: 93, kwh_recharged: 29.18, cost_euro: 15.76, mileage_km: 3148, duration_minutes: 37, remarks: 'Recharge partager, 2 voitures sur la borne.' },
  { start_time: '2025-11-29T13:24:00', location: 'Carrefour Vénissieux', payment_card: 'CB', network: 'Carrefour Energies', charger_type: 'AC', power_kw: 22, percent_start: 92, percent_end: 100, kwh_recharged: 4.77, cost_euro: 0.00, mileage_km: 3150, duration_minutes: 38, remarks: '' },
  { start_time: '2025-12-13T14:08:00', location: 'Mg Lyon', payment_card: 'SoWatt (Cadeau)', network: 'SoWatt', charger_type: 'DC', power_kw: 120, percent_start: 35, percent_end: 87, kwh_recharged: 36.31, cost_euro: 19.61, mileage_km: 3356, duration_minutes: 32, remarks: '' },
  { start_time: '2025-12-20T14:35:00', location: 'Mc Donald\'s Voiron', payment_card: 'IZIVIA Access', network: 'Izivia', charger_type: 'DC', power_kw: 150, percent_start: 33, percent_end: 77, kwh_recharged: 29.84, cost_euro: 10.50, mileage_km: 3530, duration_minutes: 19, remarks: '' }
];

let idCounter = 1;
const generateId = () => (idCounter++).toString();

// Initialize MOCK_DATA
const MOCK_DATA: ChargingSession[] = RAW_DATA.map(d => ({
  ...d,
  id: generateId(),
  charger_type: d.charger_type as 'AC' | 'DC'
}));

// Helper to calculate derived stats
const enrichSession = (session: ChargingSession, prevSession: ChargingSession | null): ComputedSessionStats => {
  const distance = prevSession ? session.mileage_km - prevSession.mileage_km : 0;
  
  // Consumption logic: 
  // Calculate battery % used since last charge
  let percent_consumed_driving = 0;
  if (prevSession) {
    percent_consumed_driving = prevSession.percent_end - session.percent_start;
    // Handle edge case if user didn't charge to full or negative logic (simplified)
    if (percent_consumed_driving < 0) percent_consumed_driving = 0; 
  }

  const kwhConsumedEstimated = (percent_consumed_driving / 100) * BATTERY_CAPACITY_KWH;
  const conso100 = distance > 0 ? (kwhConsumedEstimated / distance) * 100 : 0;

  const savings = (distance / 100) * REF_COST_100KM - session.cost_euro;

  return {
    ...session,
    percent_diff: session.percent_end - session.percent_start,
    distance_since_last: distance,
    consumption_kwh_100km: parseFloat(conso100.toFixed(1)),
    savings_euro: parseFloat(savings.toFixed(2)),
    cost_per_kwh: session.kwh_recharged > 0 ? parseFloat((session.cost_euro / session.kwh_recharged).toFixed(2)) : 0
  };
};

export const SessionService = {
  getSessions: async (): Promise<ComputedSessionStats[]> => {
    // Simulate API delay
    await new Promise(resolve => setTimeout(resolve, 300));
    
    // Sort by mileage then date to handle same-mileage sessions (like 11/08 entries)
    const sorted = [...MOCK_DATA].sort((a, b) => {
      if (a.mileage_km !== b.mileage_km) return a.mileage_km - b.mileage_km;
      return new Date(a.start_time).getTime() - new Date(b.start_time).getTime();
    });
    
    const enriched: ComputedSessionStats[] = [];
    for (let i = 0; i < sorted.length; i++) {
      const prev = i > 0 ? sorted[i - 1] : null;
      enriched.push(enrichSession(sorted[i], prev));
    }
    
    // Return descending for UI (newest first)
    return enriched.reverse();
  },

  addSession: async (session: Omit<ChargingSession, 'id'>): Promise<void> => {
    await new Promise(resolve => setTimeout(resolve, 300));
    const newId = generateId();
    MOCK_DATA.push({ ...session, id: newId });
  },

  getStats: (sessions: ComputedSessionStats[]): GlobalStats => {
    const total_kwh = sessions.reduce((acc, s) => acc + s.kwh_recharged, 0);
    const total_cost = sessions.reduce((acc, s) => acc + s.cost_euro, 0);
    const total_sessions = sessions.length;
    
    // Filter out sessions where distance is 0 (first session) for accurate averages
    const validDrivingSessions = sessions.filter(s => s.distance_since_last > 0);
    const total_distance = validDrivingSessions.reduce((acc, s) => acc + s.distance_since_last, 0);
    const total_savings = validDrivingSessions.reduce((acc, s) => acc + s.savings_euro, 0);
    
    // Average consumption weighted by distance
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