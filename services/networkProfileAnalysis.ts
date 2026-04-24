import { NetworkChargingProfile } from "../types";

export interface ChargingProfileAnalysis {
  peakPowerKw: number | null;
  slowdownStartPct: number | null;
  rampDownThresholdPct: number | null;
}

const getSortedProfile = (profile: NetworkChargingProfile[]): NetworkChargingProfile[] => [...profile].sort((a, b) => a.soc - b.soc);

export const analyzeChargingProfile = (profile: NetworkChargingProfile[]): ChargingProfileAnalysis => {
  if (profile.length < 1) {
    return {
      peakPowerKw: null,
      slowdownStartPct: null,
      rampDownThresholdPct: null,
    };
  }

  const sorted = getSortedProfile(profile);

  let peakPowerKw = 0;
  let peakIndex = 0;

  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].powerKw > peakPowerKw) {
      peakPowerKw = sorted[i].powerKw;
      peakIndex = i;
    }
  }

  if (peakPowerKw < 1) {
    return {
      peakPowerKw: null,
      slowdownStartPct: null,
      rampDownThresholdPct: null,
    };
  }

  const slowdownThresholdPower = peakPowerKw * 0.95;
  let slowdownStartPct: number | null = null;

  for (let i = peakIndex + 1; i < sorted.length; i++) {
    if (sorted[i].powerKw >= slowdownThresholdPower) continue;

    const window = sorted.slice(i, Math.min(i + 4, sorted.length));
    let belowThresholdCount = 0;

    for (const point of window) {
      if (point.powerKw < slowdownThresholdPower) {
        belowThresholdCount += 1;
      }
    }

    if (window.length >= 2 && belowThresholdCount >= Math.min(2, window.length)) {
      slowdownStartPct = Math.round(sorted[i].soc);
      break;
    }
  }

  const rampThresholdPower = peakPowerKw * 0.75;
  let rampDownThresholdPct: number | null = 100;

  for (let i = Math.floor(sorted.length * 0.3); i < sorted.length; i++) {
    const remaining = sorted.slice(i);
    if (remaining.length < 3) break;

    let allBelowThreshold = true;
    for (const point of remaining) {
      if (point.powerKw >= rampThresholdPower) {
        allBelowThreshold = false;
        break;
      }
    }

    if (allBelowThreshold) {
      rampDownThresholdPct = Math.round(sorted[i].soc);
      break;
    }
  }

  return {
    peakPowerKw: parseFloat(peakPowerKw.toFixed(3)),
    slowdownStartPct,
    rampDownThresholdPct,
  };
};
