import { ChargingNetwork, UserSettings, VehicleChargingCurvePoint } from "../types";
import { calculatePriceForScenario } from "./pricingEngine";

const getCurveCoverage = (curve: Array<{ soc: number }>, startSoc: number, endSoc: number) => {
  if (!curve || curve.length === 0) {
    return {
      available: false,
      curveStartSoc: null,
      curveEndSoc: null,
      coveragePct: null,
      fullCoverage: false,
      partialCoverage: false,
    };
  }

  const sorted = [...curve].sort((left, right) => left.soc - right.soc);
  const curveStartSoc = sorted[0].soc;
  const curveEndSoc = sorted[sorted.length - 1].soc;
  const requestedSpan = Math.max(0, endSoc - startSoc);
  const overlapStart = Math.max(startSoc, curveStartSoc);
  const overlapEnd = Math.min(endSoc, curveEndSoc);
  const overlapSpan = Math.max(0, overlapEnd - overlapStart);
  const coveragePct = requestedSpan > 0 ? overlapSpan / requestedSpan : 0;
  const fullCoverage = startSoc >= curveStartSoc && endSoc <= curveEndSoc;
  const partialCoverage = overlapSpan > 0 && !fullCoverage;

  return {
    available: true,
    curveStartSoc,
    curveEndSoc,
    coveragePct,
    fullCoverage,
    partialCoverage,
  };
};

const interpolateCurvePower = (curve: VehicleChargingCurvePoint[], soc: number) => {
  if (curve.length === 0) return null;

  const sorted = [...curve].sort((left, right) => left.soc - right.soc);
  if (soc < sorted[0].soc || soc > sorted[sorted.length - 1].soc) return null;

  for (let index = 0; index < sorted.length; index++) {
    if (sorted[index].soc === soc) return sorted[index].powerKw;
    if (sorted[index].soc > soc) {
      const previous = sorted[index - 1];
      const next = sorted[index];
      if (!previous) return next.powerKw;
      const ratio = (soc - previous.soc) / (next.soc - previous.soc);
      return previous.powerKw + (next.powerKw - previous.powerKw) * ratio;
    }
  }

  return sorted[sorted.length - 1].powerKw;
};

const estimateCurveDrivenDuration = (
  networkCurve: VehicleChargingCurvePoint[],
  globalCurve: VehicleChargingCurvePoint[],
  startSoc: number,
  endSoc: number,
  capacityKwh: number,
  lossFactor: number,
  effectiveMaxPowerKw: number,
  fallbackPowerForSoc: (soc: number) => number
) => {
  let durationHours = 0;
  let usedNetworkCurve = false;
  let usedGlobalCurve = false;
  let curveCoveredSegments = 0;
  const totalSegments = Math.max(0, endSoc - startSoc);
  let usedFallbackSegments = 0;

  for (let soc = startSoc; soc < endSoc; soc += 1) {
    const segmentSoc = soc + 0.5;
    const networkPower = interpolateCurvePower(networkCurve, segmentSoc);
    const globalPower = interpolateCurvePower(globalCurve, segmentSoc);

    let selectedPowerKw: number | null = null;
    if (networkPower != null) {
      selectedPowerKw = Math.min(networkPower, effectiveMaxPowerKw);
      usedNetworkCurve = true;
      curveCoveredSegments += 1;
    } else if (globalPower != null) {
      selectedPowerKw = Math.min(globalPower, effectiveMaxPowerKw);
      usedGlobalCurve = true;
      curveCoveredSegments += 1;
    } else {
      selectedPowerKw = fallbackPowerForSoc(segmentSoc);
      usedFallbackSegments += 1;
    }

    if (selectedPowerKw <= 0) {
      continue;
    }

    const netEnergyKwh = capacityKwh / 100;
    const grossEnergyKwh = netEnergyKwh / (1 - lossFactor);
    durationHours += grossEnergyKwh / selectedPowerKw;
  }

  return {
    durationHours,
    usedNetworkCurve,
    usedGlobalCurve,
    fullCoverage: totalSegments > 0 && usedFallbackSegments === 0,
    partialCoverage: curveCoveredSegments > 0 && usedFallbackSegments > 0,
    coveragePct: totalSegments > 0 ? curveCoveredSegments / totalSegments : 0,
    usedFallbackSegments,
  };
};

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
  const globalCurve = network.charger_type === "AC" ? settings.charging_curve_ac : settings.charging_curve_dc;
  const networkCurve = (network.charging_profile ?? []).map((point) => ({
    soc: point.soc,
    powerKw: point.powerKw,
  }));
  const networkCoverage = getCurveCoverage(networkCurve, startSoc, endSoc);
  const globalCoverage = getCurveCoverage(globalCurve, startSoc, endSoc);

  const socPhase1 = Math.max(0, Math.min(endSoc, rampThreshold) - startSoc);
  const netEnergyPhase1 = capacity * (socPhase1 / 100);
  const grossEnergyPhase1 = netEnergyPhase1 / (1 - lossFactor);

  const socPhase2 = Math.max(0, endSoc - Math.max(startSoc, rampThreshold));
  const netEnergyPhase2 = capacity * (socPhase2 / 100);
  const grossEnergyPhase2 = netEnergyPhase2 / (1 - lossFactor);

  const powerPhase1 = effectiveMaxPowerKw * effPreRamp;
  const powerPhase2 = effectiveMaxPowerKw * effPostRamp;
  const fallbackPowerForSoc = (soc: number) => (soc < rampThreshold ? powerPhase1 : powerPhase2);

  const curveDuration = estimateCurveDrivenDuration(
    networkCurve,
    globalCurve,
    startSoc,
    endSoc,
    capacity,
    lossFactor,
    effectiveMaxPowerKw,
    fallbackPowerForSoc
  );

  let overheadToAddHours = 0;
  if (useProfilePhysics && network.fixed_overhead_min != null) {
    overheadToAddHours = network.fixed_overhead_min / 60;
  } else {
    overheadToAddHours = settings.session_fixed_overhead_min / 60;
    let minOverhead = 1 / 60;
    if (isFastDC) minOverhead = 4 / 60;
    if (overheadToAddHours < minOverhead) overheadToAddHours = minOverhead;
  }

  const totalDurationHours = curveDuration.durationHours + overheadToAddHours;
  const durationMinutes = Math.round(totalDurationHours * 60);
  const grossKwhTotal = grossEnergyPhase1 + grossEnergyPhase2;

  const haFullCoverage = haCalibrated && networkCoverage.fullCoverage;
  const haPartialCoverage = haCalibrated && (networkCoverage.partialCoverage || (networkCoverage.fullCoverage === false && curveDuration.usedGlobalCurve));
  const usedGlobalCurve = curveDuration.usedGlobalCurve || (!networkCoverage.available && globalCoverage.available);
  const globalFullCoverage = !networkCoverage.available && globalCoverage.fullCoverage;
  const globalPartialCoverage = !networkCoverage.available && globalCoverage.partialCoverage;

  let variancePct = 0.1;
  if (haFullCoverage) variancePct = 0.03;
  else if (haPartialCoverage) variancePct = 0.06;
  else if (globalFullCoverage) variancePct = 0.05;
  else if (globalPartialCoverage || usedGlobalCurve) variancePct = 0.08;
  else if (haCalibrated) variancePct = 0.07;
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
    ha_full_coverage: haFullCoverage,
    ha_partial_coverage: haPartialCoverage,
    ha_coverage_pct: networkCoverage.coveragePct != null ? Math.round(networkCoverage.coveragePct * 100) : null,
    ha_profile_start_soc: networkCoverage.curveStartSoc,
    ha_profile_end_soc: networkCoverage.curveEndSoc,
    used_global_curve: usedGlobalCurve,
    global_curve_full_coverage: globalFullCoverage,
    global_curve_partial_coverage: globalPartialCoverage || (!haFullCoverage && usedGlobalCurve),
    global_curve_coverage_pct: globalCoverage.coveragePct != null ? Math.round(globalCoverage.coveragePct * 100) : null,
    global_curve_start_soc: globalCoverage.curveStartSoc,
    global_curve_end_soc: globalCoverage.curveEndSoc,
  };
};
