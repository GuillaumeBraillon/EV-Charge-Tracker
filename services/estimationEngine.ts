import { ChargingNetwork, UserSettings } from "../types";
import { calculatePriceForScenario } from "./pricingEngine";

export const calculateEstimation = (
  network: ChargingNetwork,
  settings: UserSettings,
  startSoc: number,
  endSoc: number,
  startTimeStr?: string,
  paymentCard?: string,
  haCalibrationOverride?: boolean
) => {
  const haCalibrated = haCalibrationOverride ?? network.ha_calibrated === true;
  const useProfilePhysics = (network.sample_count || 0) > 0 || haCalibrated;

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

  const stationNominalPower = network.power_kw;
  const vehicleMaxPower = network.charger_type === "AC" ? settings.vehicle_max_ac_power_kw || 11 : settings.vehicle_max_dc_power_kw || 139;
  const effectiveMaxPowerKw = Math.min(stationNominalPower, vehicleMaxPower);
  const capacity = settings.battery_capacity_kwh;

  const socPhase1 = Math.max(0, Math.min(endSoc, rampThreshold) - startSoc);
  const netEnergyPhase1 = capacity * (socPhase1 / 100);
  const grossEnergyPhase1 = netEnergyPhase1 / (1 - lossFactor);

  const socPhase2 = Math.max(0, endSoc - Math.max(startSoc, rampThreshold));
  const netEnergyPhase2 = capacity * (socPhase2 / 100);
  const grossEnergyPhase2 = netEnergyPhase2 / (1 - lossFactor);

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

  let variancePct = 0.1;
  if (haCalibrated) variancePct = 0.03;
  else if ((network.sample_count || 0) > 5) variancePct = 0.04;
  else if ((network.sample_count || 0) > 2) variancePct = 0.07;

  const minDuration = Math.floor(durationMinutes * (1 - variancePct));
  const maxDuration = Math.ceil(durationMinutes * (1 + variancePct));
  const minKwh = grossKwhTotal * (1 - variancePct);
  const maxKwh = grossKwhTotal * (1 + variancePct);

  const standard = calculatePriceForScenario(grossKwhTotal, durationMinutes, network.pricing_rules, startTimeStr, paymentCard);
  const optimistic = calculatePriceForScenario(minKwh, minDuration, network.pricing_rules, startTimeStr, paymentCard);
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
    calibrated_from_ha: haCalibrated,
  };
};
