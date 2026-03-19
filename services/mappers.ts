import { ChargingSession } from "../types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const mapSessionFromDb = (dbRecord): ChargingSession => {
  return {
    id: dbRecord.id,
    createdAt: dbRecord.created_at,
    networkId: dbRecord.network_id,
    startTime: dbRecord.start_time,
    location: dbRecord.location,
    paymentCard: dbRecord.payment_card,
    network: dbRecord.network,
    chargerType: dbRecord.charger_type,
    powerKw: dbRecord.power_kw,
    percentStart: dbRecord.percent_start,
    percentEnd: dbRecord.percent_end,
    kwhRecharged: dbRecord.kwh_recharged,
    costEuro: dbRecord.cost_euro,
    mileageKm: dbRecord.mileage_km,
    durationMinutes: dbRecord.duration_minutes,
    remarks: dbRecord.remarks,
    // Calculated or Optional
    percentDiff: undefined, // Usually calculated later
    historicalFuelPrice: dbRecord.historical_fuel_price,
    consumptionKwh100km: dbRecord.consumption_kwh_100km,
  };
};

export const mapSessionToDb = (session: Partial<ChargingSession>) => {
  return {
    // id is usually not sent for inserts, but needed for updates
    // created_at is handled by DB defaults usually
    network_id: session.networkId,
    start_time: session.startTime,
    location: session.location,
    payment_card: session.paymentCard,
    network: session.network,
    charger_type: session.chargerType,
    power_kw: session.powerKw,
    percent_start: session.percentStart,
    percent_end: session.percentEnd,
    kwh_recharged: session.kwhRecharged,
    cost_euro: session.costEuro,
    mileage_km: session.mileageKm,
    duration_minutes: session.durationMinutes,
    remarks: session.remarks,
    historical_fuel_price: session.historicalFuelPrice,
    consumption_kwh_100km: session.consumptionKwh100km,
  };
};
