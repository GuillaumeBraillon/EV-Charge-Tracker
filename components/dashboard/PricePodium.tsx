import React, { useMemo } from "react";
import { UserSettings, ChargingNetwork, ComputedSessionStats } from "../../types";
import { Trophy, Zap, ArrowRight, CreditCard } from "lucide-react";
import { computeNetworkPriceUnified } from "@/services/pricingEngine";
import { parseTimeToMinutes } from "../../services/timeUtils";
import { DEFAULT_BATTERY_CAPACITY_KWH, DEFAULT_VEHICLE_MAX_AC_POWER_KW, DEFAULT_VEHICLE_MAX_DC_POWER_KW } from "../../services/defaults";

interface PricePodiumProps {
  networks: ChargingNetwork[];
  settings: UserSettings;
  recentSessions: ComputedSessionStats[];
  onEstimateNetwork?: (chargingNetworkId: string, card?: string, time?: string) => void;
}

export const PricePodium: React.FC<PricePodiumProps> = ({ networks, settings, recentSessions, onEstimateNetwork }) => {
  // --- Identify User's known cards for prioritization ---
  const userKnownCards = useMemo(() => {
    return new Set(recentSessions.map((s) => s.paymentCard).filter((c) => c && c.trim() !== ""));
  }, [recentSessions]);

  // --- Price Podium Logic (24H Optimization) ---
  const pricePodium = useMemo(() => {
    const acScenarios: { network: ChargingNetwork; pricePerKwh: number; label: string; paymentCard: string; time: string; isOptimized: boolean }[] = [];
    const dcScenarios: { network: ChargingNetwork; pricePerKwh: number; label: string; paymentCard: string; time: string; isOptimized: boolean }[] = [];

    const batterySize = settings.batteryCapacityKwh || DEFAULT_BATTERY_CAPACITY_KWH;
    const targetKwh = batterySize * 0.6;

    const maxAc = settings.vehicleMaxAcPowerKw || DEFAULT_VEHICLE_MAX_AC_POWER_KW;
    const maxDc = settings.vehicleMaxDcPowerKw || DEFAULT_VEHICLE_MAX_DC_POWER_KW;

    const now = new Date();
    const currentHourStr = `${now.getHours().toString().padStart(2, "0")}:${now.getMinutes().toString().padStart(2, "0")}`;

    networks.forEach((n) => {
      if ((!n.pricingRules || n.pricingRules.length === 0) && n.name === "Autre") return;

      const isAC = n.chargerType === "AC";
      const stationPower = n.powerKw || (isAC ? 7 : 50);
      const vehicleLimit = isAC ? maxAc : maxDc;
      const effectivePower = Math.min(stationPower, vehicleLimit);

      const durationMinutes = effectivePower > 0 ? (targetKwh / effectivePower) * 60 : 0;
      if (durationMinutes === 0) return;

      const cardsToTest = new Set<string>([""]);
      n.pricingRules.forEach((r) => {
        if (r.paymentMethods) r.paymentMethods.forEach((pm) => cardsToTest.add(pm));
      });
      userKnownCards.forEach((c) => cardsToTest.add(c));

      const timePointsToTest = new Set<string>([now.toISOString()]);
      n.pricingRules.forEach((r) => {
        if (r.timeRange) {
          const startMinutes = parseTimeToMinutes(r.timeRange.start);
          if (startMinutes === null) return;
          const t = new Date();
          t.setHours(Math.floor(startMinutes / 60), startMinutes % 60, 0, 0);
          timePointsToTest.add(t.toISOString());
        }
      });

      const validSims: { cost: number; ruleName: string; card: string; timeIso: string }[] = [];

      cardsToTest.forEach((card) => {
        timePointsToTest.forEach((timeIso) => {
          const sim = computeNetworkPriceUnified({
            network: n,
            kwh: targetKwh,
            durationMinutes,
            startTime: timeIso,
            paymentCard: card || undefined,
          });
          if (sim.ruleName !== "Aucun tarif applicable") {
            validSims.push({ cost: sim.cost, ruleName: sim.ruleName, card, timeIso });
          }
        });
      });

      if (validSims.length === 0) return;

      validSims.sort((a, b) => {
        const aIsUserCard = userKnownCards.has(a.card);
        const bIsUserCard = userKnownCards.has(b.card);
        if (aIsUserCard && !bIsUserCard) return -1;
        if (!aIsUserCard && bIsUserCard) return 1;
        return a.cost - b.cost;
      });

      const bestSim = validSims[0];
      const bestDate = new Date(bestSim.timeIso);
      const bestTimeStr = `${bestDate.getHours().toString().padStart(2, "0")}:${bestDate.getMinutes().toString().padStart(2, "0")}`;

      const isTimeSensitive = n.pricingRules.some((r) => !!r.timeRange);
      const isOptimized = isTimeSensitive && bestTimeStr !== currentHourStr;

      const pricePerKwh = bestSim.cost / targetKwh;
      if (bestSim.cost === Infinity) return;

      const item = {
        network: n,
        pricePerKwh,
        label: bestSim.ruleName,
        paymentCard: bestSim.card,
        time: bestTimeStr,
        isOptimized: isOptimized,
      };

      if (isAC) acScenarios.push(item);
      else dcScenarios.push(item);
    });

    return {
      ac: acScenarios.sort((a, b) => a.pricePerKwh - b.pricePerKwh).slice(0, 3),
      dc: dcScenarios.sort((a, b) => a.pricePerKwh - b.pricePerKwh).slice(0, 3),
      simulationKwh: targetKwh,
    };
  }, [networks, settings, userKnownCards]);

  const handleEstimateClick = (chargingNetworkId: string, card: string, time: string) => {
    if (onEstimateNetwork) {
      onEstimateNetwork(chargingNetworkId, card, time);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col overflow-hidden">
      <div className="p-4 border-b border-slate-100 flex items-center gap-2 bg-slate-50/50">
        <Trophy className="w-5 h-5 text-amber-500" />
        <div>
          <h3 className="text-sm font-bold text-slate-800">Top Compétitivité</h3>
          <p className="text-[10px] text-slate-500">Meilleur tarif jour/nuit pour une charge 20% → 80% ({pricePodium.simulationKwh.toFixed(1)} kWh).</p>
        </div>
      </div>
      <div className="p-0 flex flex-col sm:flex-row h-full">
        {/* Column AC */}
        <div className="flex-1 p-4 border-b sm:border-b-0 sm:border-r border-slate-100">
          <h4 className="text-xs font-bold text-blue-600 uppercase tracking-wide mb-4 flex items-center gap-1.5">
            <Zap className="w-3 h-3" /> Charge Lente (AC)
          </h4>
          <div className="space-y-3">
            {pricePodium.ac.length === 0 ? (
              <div className="text-xs text-slate-400 italic text-center py-4">Pas de données AC</div>
            ) : (
              pricePodium.ac.map((item, idx) => (
                <div
                  key={idx}
                  onClick={() => handleEstimateClick(item.network.id, item.paymentCard, item.time)}
                  className="flex items-center justify-between group cursor-pointer hover:bg-slate-50 p-1.5 -mx-1.5 rounded-lg transition-colors"
                  title="Simuler ce tarif en détail"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${idx === 0 ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-500"}`}
                    >
                      {idx + 1}
                    </div>
                    <div>
                      <span className="text-sm font-medium text-slate-700 leading-tight flex items-center gap-1 group-hover:text-blue-600 transition-colors">
                        <button type="button">{item.network.name}</button>{" "}
                        <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity text-slate-400" />
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium">{item.network.powerKw} kW</span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end">
                    <span className={`text-sm font-bold ${idx === 0 ? "text-emerald-600" : "text-slate-700"}`}>
                      {item.pricePerKwh % 1 === 0 ? item.pricePerKwh.toFixed(0) : item.pricePerKwh.toFixed(2)} €/kWh
                    </span>
                    <div className="flex items-center gap-1 justify-end flex-wrap">
                      {item.isOptimized && (
                        <span className="text-[9px] bg-indigo-50 text-indigo-600 px-1 rounded font-bold border border-indigo-100">Dès {item.time}</span>
                      )}
                      {item.paymentCard && <CreditCard className="w-3 h-3 text-slate-300" />}
                      <span className="text-[9px] text-slate-400 max-w-[250px] truncate" title={item.label}>
                        {item.label}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Column DC */}
        <div className="flex-1 p-4 bg-slate-50/30">
          <h4 className="text-xs font-bold text-amber-600 uppercase tracking-wide mb-4 flex items-center gap-1.5">
            <Zap className="w-3 h-3" /> Charge Rapide (DC)
          </h4>
          <div className="space-y-3">
            {pricePodium.dc.length === 0 ? (
              <div className="text-xs text-slate-400 italic text-center py-4">Pas de données DC</div>
            ) : (
              pricePodium.dc.map((item, idx) => (
                <div
                  key={idx}
                  onClick={() => handleEstimateClick(item.network.id, item.paymentCard, item.time)}
                  className="flex items-center justify-between group cursor-pointer hover:bg-white p-1.5 -mx-1.5 rounded-lg transition-colors"
                  title="Simuler ce tarif en détail"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${idx === 0 ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-500"}`}
                    >
                      {idx + 1}
                    </div>
                    <div>
                      <span className="text-sm font-medium text-slate-700 leading-tight flex items-center gap-1 group-hover:text-blue-600 transition-colors">
                        <button type="button">{item.network.name}</button>{" "}
                        <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity text-slate-400" />
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium">{item.network.powerKw} kW</span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end">
                    <span className={`text-sm font-bold ${idx === 0 ? "text-emerald-600" : "text-slate-700"}`}>
                      {item.pricePerKwh % 1 === 0 ? item.pricePerKwh.toFixed(0) : item.pricePerKwh.toFixed(2)} €/kWh
                    </span>
                    <div className="flex items-center gap-1 justify-end flex-wrap">
                      {item.isOptimized && (
                        <span className="text-[9px] bg-indigo-50 text-indigo-600 px-1 rounded font-bold border border-indigo-100">Dès {item.time}</span>
                      )}
                      {item.paymentCard && <CreditCard className="w-3 h-3 text-slate-300" />}
                      <span className="text-[9px] text-slate-400 max-w-[250px] truncate" title={item.label}>
                        {item.label}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
