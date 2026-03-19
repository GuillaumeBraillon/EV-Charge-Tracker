import { useMemo } from "react";
import { estimateMileage } from "../services/sessionCalculations";

interface Params {
  kwh: number;
  lastMileage: number;
  avgConso: number;
  enabled: boolean;
}

export function useMileageEstimation({ kwh, lastMileage, avgConso, enabled }: Params): number | null {
  return useMemo(() => {
    if (!enabled) return null;

    return estimateMileage(kwh, lastMileage, avgConso);
  }, [kwh, lastMileage, avgConso, enabled]);
}
