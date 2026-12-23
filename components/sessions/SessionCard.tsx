import React from "react";
import { ComputedSessionStats, ChargingNetwork } from "../../types";
import { useSessionCalculation } from "../../hooks/useSessionCalculation";
import { getSessionNetworkName } from "../../services/sessionCalculations";
import { formatDate, formatMoney, formatTime } from "../../services/format";
import { findReferencePerKwh } from "../../services/subscriptionService";
import { Copy, CreditCard, Zap, Battery, Gauge, Clock, Fuel, PiggyBank, TrendingDown, Info, Activity } from "lucide-react";

interface SessionCardProps {
  session: ComputedSessionStats;
  networks: ChargingNetwork[];
  onSelect: (session: ComputedSessionStats) => void;
  onDuplicate?: (e: React.MouseEvent, session: ComputedSessionStats) => void;
}

export const SessionCard: React.FC<SessionCardProps> = ({ session, networks, onSelect, onDuplicate }) => {
  // Prix réseau simulé via networkId — aucun matching par nom
  const { networkPriceResult, hasDrift } = useSessionCalculation(session, networks);
  const networkName = getSessionNetworkName(session, networks);

  const thermalCost = session.thermalCostEur;
  const savingsPct = thermalCost > 0 ? Math.round((session.savingsEuro / thermalCost) * 100) : null;

  return (
    <div
      onClick={() => onSelect(session)}
      className="bg-white rounded-2xl px-4 py-4 shadow-sm border border-slate-200 relative group active:scale-[0.99] transition-all hover:shadow-md cursor-pointer"
    >
      <div className="flex flex-col xl:flex-row xl:items-center gap-4 xl:gap-6">
        <div className="min-w-0 xl:w-[24%] pr-8 xl:pr-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-bold text-slate-900 truncate" title={session.location}>
                {/* Le clic remonte à la carte ; le bouton la rend accessible au clavier */}
                <button type="button" className="max-w-full truncate text-left">
                  {session.location}
                </button>
              </h3>
              <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                {formatDate(session.startTime)} <span className="opacity-50">•</span>
                {formatTime(session.startTime)}
              </p>
            </div>

            {onDuplicate && (
              <button
                onClick={(e) => onDuplicate(e, session)}
                className="xl:hidden p-1.5 text-slate-300 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                title="Dupliquer"
              >
                <Copy className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2 mt-3">
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${session.chargerType === "DC" ? "bg-amber-50 text-amber-700 border-amber-100" : "bg-blue-50 text-blue-700 border-blue-100"}`}
            >
              {session.chargerType} {session.chargerPowerKw}kW
            </span>
            <span className="bg-slate-50 border border-slate-100 text-slate-600 px-2 py-0.5 rounded text-[10px] font-semibold">{networkName}</span>
            {session.paymentCard && (
              <span className="bg-slate-50 border border-slate-100 text-slate-500 px-2 py-0.5 rounded text-[10px] font-medium flex items-center gap-1">
                <CreditCard className="w-3 h-3" /> {session.paymentCard}
              </span>
            )}
            {(session.chargingPoints?.length ?? 0) > 0 && (
              <span
                className="bg-sky-50 border border-sky-100 text-sky-600 px-2 py-0.5 rounded text-[10px] font-medium flex items-center gap-1"
                title="Courbe de recharge Home Assistant disponible"
              >
                <Activity className="w-3 h-3" /> Courbe HA
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[minmax(0,1.1fr)_minmax(280px,0.9fr)] gap-3 border-t xl:border-t-0 xl:border-l border-slate-100 pt-4 xl:pt-0 xl:pl-6 xl:flex-1">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 min-w-0">
              <div className="flex flex-col gap-1 min-[480px]:flex-row min-[480px]:items-center min-[480px]:justify-between">
                <div className="text-[10px] uppercase tracking-wide font-bold text-slate-400 shrink-0">Recharge</div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 min-w-0">
                  <span className="inline-flex items-center gap-1 font-bold text-slate-800">
                    <Zap className="w-3.5 h-3.5 text-amber-500 fill-current shrink-0" /> {session.kwhRecharged} kWh
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Battery className="w-3.5 h-3.5 shrink-0" /> {session.startBatteryPercent}% → {session.endBatteryPercent}%
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 shrink-0" /> {session.sessionDurationMin} min
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 min-w-0">
              <div className="flex flex-col gap-1 min-[480px]:flex-row min-[480px]:items-center min-[480px]:justify-between">
                <div className="text-[10px] uppercase tracking-wide font-bold text-slate-400 shrink-0">Véhicule</div>
                <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700 font-semibold min-w-0">
                  <span className="inline-flex items-center gap-1">
                    <Gauge className="w-3.5 h-3.5 shrink-0" />
                    <span>{session.vehicleTotalKm} km</span>
                  </span>
                  {session.distanceSinceLast > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-100 px-1.5 py-0.5 rounded">
                      +{session.distanceSinceLast.toLocaleString()} km
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                    <Activity className="w-3 h-3 shrink-0 text-blue-600" />
                    {session.consumptionKwh100km != null ? session.consumptionKwh100km : "-"} kWh/100
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 min-w-0">
              <div className="flex flex-col gap-1.5 min-w-0 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-[10px] uppercase tracking-wide font-bold text-slate-400 shrink-0">VS Thermique</div>

                <div className="flex flex-wrap items-center gap-1.5 min-w-0 sm:justify-end">
                  <div
                    className={`inline-flex max-w-full items-center gap-1 px-2 py-0.5 rounded border text-[11px] ${session.savingsEuro >= 0 ? "bg-emerald-100 border-emerald-200 text-emerald-700" : "bg-red-100 border-red-200 text-red-700"}`}
                    title={`Comparé au thermique (coût équivalent : ${formatMoney(thermalCost)} €)`}
                  >
                    {session.savingsEuro >= 0 ? <PiggyBank className="w-3 h-3 shrink-0" /> : <TrendingDown className="w-3 h-3 shrink-0" />}
                    <span className="font-bold truncate">
                      {session.savingsEuro >= 0 ? "Éco." : "Perte"} {formatMoney(session.savingsEuro)} €
                      {savingsPct !== null && <span className="ml-1 opacity-75">({savingsPct}%)</span>}
                    </span>
                  </div>

                  <div className="inline-flex items-center gap-1 text-[11px] text-slate-500 bg-white border border-slate-200 px-2 py-0.5 rounded shrink-0">
                    <Fuel className="w-3.5 h-3.5 shrink-0" /> {session.thermalPriceSnapshot?.toFixed(3)} €/L
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-3 min-w-0 md:h-full">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-[10px] uppercase tracking-wide font-bold text-slate-400 mb-2">Coût réel</div>
                <div className="font-bold text-lg text-slate-900">{formatMoney(session.sessionCostEur)} €</div>
                <div
                  className="text-[10px] font-bold text-slate-600 bg-white border border-slate-200 px-1.5 py-0.5 rounded inline-flex mt-1"
                  title="Tarif unitaire réellement payé"
                >
                  Payé {session.costPerKwh > 0 ? `${session.costPerKwh.toFixed(2)}` : "0"} €/kWh
                </div>
              </div>

              <div className="min-w-0 flex-1 xl:text-right">
                <div className="text-[10px] uppercase tracking-wide font-bold text-slate-400 mb-2">Coût estimé réseau</div>
                {networkPriceResult != null ? (
                  <>
                    <div className="font-bold text-lg text-slate-800">{formatMoney(networkPriceResult.estimatedCost)} €</div>
                    {networkPriceResult?.pricePerKwh !== null &&
                      networkPriceResult?.pricePerKwh !== undefined &&
                      (() => {
                        const isSubRule = networkPriceResult.isSubscription;
                        const refPerKwh = isSubRule ? findReferencePerKwh(networkPriceResult.network.pricingRules) : null;
                        const displayPrice = refPerKwh ?? networkPriceResult.pricePerKwh;
                        return (
                          <div
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded inline-flex mt-1 ${hasDrift && !isSubRule ? "text-amber-700 bg-amber-50 border border-amber-200" : "text-slate-600 bg-white border border-slate-200"}`}
                            title={
                              isSubRule && refPerKwh !== null
                                ? `Prix au seuil de rentabilité de l'abonnement — tarif abo : ${networkPriceResult.pricePerKwh.toFixed(3)} €/kWh`
                                : `Tarif officiel du réseau simulé (${networkPriceResult.network.name} ${networkPriceResult.network.chargerType} ${networkPriceResult.network.powerKw}kW) — ${networkPriceResult.ruleName}`
                            }
                          >
                            Estimé {displayPrice.toFixed(3)} €/kWh
                          </div>
                        );
                      })()}
                  </>
                ) : (
                  <div className="text-xs text-slate-400">Aucune estimation réseau disponible</div>
                )}
              </div>

              {onDuplicate && (
                <button
                  onClick={(e) => onDuplicate(e, session)}
                  className="hidden xl:inline-flex items-center gap-1 self-start p-1.5 text-slate-300 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                  title="Dupliquer"
                >
                  <Copy className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="mt-1 flex w-full justify-end gap-1 text-[10px] text-slate-400">
              {networkPriceResult ? (
                <>
                  <Info className="w-3 h-3" /> {networkPriceResult.ruleName}
                </>
              ) : (
                "Aucun tarif réseau simulé"
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
