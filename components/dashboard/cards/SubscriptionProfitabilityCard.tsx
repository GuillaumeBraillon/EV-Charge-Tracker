import React, { useMemo } from "react";
import { AlertTriangle, BadgeCheck, CreditCard, ExternalLink, Gauge, Star } from "lucide-react";
import { ChargingNetwork, ComputedSessionStats, SessionFilters, Subscription, UserSettings } from "../../../types";
import { normalizePaymentCard } from "../../../services/subscriptionService";
import { computeSubscriptionProfitability, SubscriptionPeriod, SubscriptionSavings } from "../../../services/subscriptionProfitability";
import { formatMoney, formatSignedMoney } from "../../../services/sessionCalculations";

interface SubscriptionProfitabilityCardProps {
  recentSessions: ComputedSessionStats[];
  networks: ChargingNetwork[];
  subscriptions: Subscription[];
  settings: UserSettings;
  onViewHistory?: (filters: SessionFilters) => void;
}

interface SubscriptionKpiRow {
  id: string;
  paymentCard: string;
  monthlyCost: number;
  periodKwh: number;
  periodLabel: string;
  breakEvenKwh: number | null;
  remainingKwh: number | null;
  progressPct: number | null;
  sessionCount: number;
  isRentable: boolean | null;
  isActive: boolean;
  referenceNetworkName: string | null;
  savings: SubscriptionSavings;
  history: SubscriptionPeriodSnapshot[];
}

interface SubscriptionPeriodSnapshot {
  key: string;
  label: string;
  periodKwh: number;
  breakEvenKwh: number | null;
  isRentable: boolean | null;
}

/** Nombre de périodes passées affichées sous chaque abonnement. */
const HISTORY_CHIPS = 3;

const formatKwh = (value: number) => {
  return value % 1 === 0 ? value.toFixed(0) : value.toFixed(1);
};

const formatPeriodLabel = ({ from, to }: SubscriptionPeriod): string => {
  return `${from.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })}→${to.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })}`;
};

export const SubscriptionProfitabilityCard: React.FC<SubscriptionProfitabilityCardProps> = ({
  recentSessions,
  networks,
  subscriptions,
  settings,
  onViewHistory,
}) => {
  const subscriptionSessions = useMemo(() => {
    return recentSessions.filter((session) => !!session.subscriptionId);
  }, [recentSessions]);

  const usedCards = useMemo(
    () => new Set(subscriptionSessions.map((session) => normalizePaymentCard(session.paymentCard)).filter(Boolean)),
    [subscriptionSessions]
  );

  const rows = useMemo<SubscriptionKpiRow[]>(() => {
    return subscriptions
      .filter((sub) => usedCards.has(normalizePaymentCard(sub.paymentCard)))
      .map((sub): SubscriptionKpiRow | null => {
        const profitability = computeSubscriptionProfitability({
          subscription: sub,
          sessions: subscriptionSessions,
          networks,
          batteryCapacityKwh: settings.batteryCapacityKwh,
        });
        const { current, breakEvenKwh } = profitability;
        if (!current) return null;

        return {
          id: sub.id,
          paymentCard: sub.paymentCard,
          monthlyCost: sub.monthlyCost,
          periodKwh: current.periodKwh,
          periodLabel: formatPeriodLabel(current.period),
          breakEvenKwh,
          remainingKwh: current.remainingKwh,
          progressPct: current.progressPct,
          sessionCount: current.sessionCount,
          isRentable: current.isRentable,
          isActive: profitability.isActive,
          referenceNetworkName: profitability.referenceNetwork?.name ?? null,
          savings: current.savings,
          history: profitability.history
            .slice(0, HISTORY_CHIPS)
            .reverse()
            .map((stats) => ({
              key: `${sub.id}-${stats.period.from.getTime()}`,
              label: formatPeriodLabel(stats.period),
              periodKwh: stats.periodKwh,
              breakEvenKwh,
              isRentable: stats.isRentable,
            })),
        };
      })
      .filter((row): row is SubscriptionKpiRow => row !== null)
      .sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        const aPct = a.progressPct ?? -1;
        const bPct = b.progressPct ?? -1;
        return bPct - aPct;
      });
  }, [networks, settings.batteryCapacityKwh, subscriptionSessions, subscriptions, usedCards]);

  const aggregate = useMemo(() => {
    const activeRows = rows.filter((row) => row.isActive);
    const quantifiable = activeRows.filter((row) => row.breakEvenKwh != null && row.breakEvenKwh > 0);
    const activeMonthlyCost = activeRows.reduce((sum, row) => sum + row.monthlyCost, 0);
    const totalBreakEven = quantifiable.reduce((sum, row) => sum + (row.breakEvenKwh ?? 0), 0);
    const totalPeriodKwh = quantifiable.reduce((sum, row) => sum + row.periodKwh, 0);
    const progressPct = totalBreakEven > 0 ? Math.min(100, (totalPeriodKwh / totalBreakEven) * 100) : null;
    const rentableCount = activeRows.filter((row) => row.isRentable === true).length;
    const missingKwh = quantifiable.reduce((sum, row) => sum + (row.remainingKwh ?? 0), 0);
    const grossSavings = activeRows.reduce((sum, row) => sum + row.savings.grossSavingsEur, 0);
    const netSavings = grossSavings - activeMonthlyCost;
    let historicalClosed = 0;
    let historicalRentable = 0;

    for (const row of rows) {
      for (const period of row.history) {
        if (period.isRentable == null) continue;
        historicalClosed += 1;
        if (period.isRentable) historicalRentable += 1;
      }
    }

    return {
      activeCount: activeRows.length,
      totalCount: rows.length,
      quantifiableCount: quantifiable.length,
      rentableCount,
      activeMonthlyCost,
      sessionsCount: subscriptionSessions.length,
      totalBreakEven,
      totalPeriodKwh,
      progressPct,
      missingKwh,
      historicalClosed,
      historicalRentable,
      grossSavings,
      netSavings,
    };
  }, [rows, subscriptionSessions.length]);

  const titleStatus = useMemo(() => {
    if (aggregate.activeCount === 0) {
      return { label: "Aucun abonnement actif", tone: "text-slate-600", badgeClass: "bg-slate-100 text-slate-700" };
    }

    if (aggregate.quantifiableCount === 0) {
      return { label: "Rentabilité non quantifiable", tone: "text-amber-700", badgeClass: "bg-amber-100 text-amber-700" };
    }

    if (aggregate.rentableCount === aggregate.quantifiableCount) {
      return { label: "Seuil atteint", tone: "text-emerald-700", badgeClass: "bg-emerald-100 text-emerald-700" };
    }

    return { label: "Objectif en cours", tone: "text-amber-700", badgeClass: "bg-amber-100 text-amber-700" };
  }, [aggregate.activeCount, aggregate.quantifiableCount, aggregate.rentableCount]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="p-4 border-b border-slate-100 bg-slate-50/60 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="bg-white p-2 rounded-lg border border-slate-200 text-purple-600 shadow-sm">
            <Star className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-800 text-sm">KPI Rentabilité Abonnements</h3>
            <p className="text-xs text-slate-500">Progression du mois en cours vers le seuil de rentabilité.</p>
          </div>
        </div>
        <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${titleStatus.badgeClass}`}>{titleStatus.label}</span>
      </div>

      {aggregate.totalCount === 0 ? (
        <div className="p-6 text-sm text-slate-500">Aucune session liée à un abonnement pour le moment.</div>
      ) : (
        <div className="p-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Abo actifs</p>
              <p className="text-2xl font-bold text-slate-800 mt-1">{aggregate.activeCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Abo total</p>
              <p className="text-2xl font-bold text-slate-800 mt-1">{aggregate.totalCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Rentables</p>
              <p className={`text-2xl font-bold mt-1 ${aggregate.rentableCount > 0 ? "text-emerald-600" : "text-slate-700"}`}>{aggregate.rentableCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Sessions abo</p>
              <p className="text-2xl font-bold text-slate-800 mt-1">{aggregate.sessionsCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Coût abo actifs</p>
              <p className="text-2xl font-bold text-slate-800 mt-1">{formatMoney(aggregate.activeMonthlyCost)}€</p>
              <p className="mt-1 text-[10px] text-slate-500">Somme des abonnements actifs réellement utilisés ici.</p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-xs font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1">
                <Gauge className="w-3.5 h-3.5" /> Progression cumulée vers le seuil
              </p>
              <p className={`text-xs font-bold ${titleStatus.tone}`}>{aggregate.progressPct != null ? `${aggregate.progressPct.toFixed(0)}%` : "N/A"}</p>
            </div>
            <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${aggregate.progressPct != null && aggregate.progressPct >= 100 ? "bg-emerald-500" : "bg-amber-500"}`}
                style={{ width: `${aggregate.progressPct ?? 0}%` }}
              ></div>
            </div>
            <div className="mt-2 text-xs text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>{formatKwh(aggregate.totalPeriodKwh)} kWh réalisés</span>
              <span>seuil {formatKwh(aggregate.totalBreakEven)} kWh</span>
              {aggregate.missingKwh > 0 && <span className="text-amber-700 font-semibold">reste {formatKwh(aggregate.missingKwh)} kWh</span>}
            </div>

            {aggregate.activeCount > 0 && (
              <div className="mt-2 text-xs text-slate-600">
                Économie réelle ce mois : <span className="font-bold text-slate-800">{formatSignedMoney(aggregate.grossSavings)} €</span> pour{" "}
                {formatMoney(aggregate.activeMonthlyCost)} € d&apos;abonnement, soit{" "}
                <span className={`font-bold ${aggregate.netSavings >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                  {formatSignedMoney(aggregate.netSavings)} € net
                </span>
                .
              </div>
            )}

            {aggregate.historicalClosed > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-600">
                Historique clôturé: <span className="font-bold text-slate-800">{aggregate.historicalRentable}</span> période(s) rentable(s) sur{" "}
                <span className="font-bold text-slate-800">{aggregate.historicalClosed}</span>.
              </div>
            )}
          </div>

          <div className="space-y-2">
            {rows.slice(0, 4).map((row) => (
              <div key={row.id} className="rounded-xl border border-slate-200 p-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-3.5 h-3.5 text-slate-400" />
                    <p className="text-sm font-bold text-slate-800 truncate">{row.paymentCard}</p>
                    {!row.isActive && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600">Résilié</span>}
                    {row.isRentable === true && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 inline-flex items-center gap-1">
                        <BadgeCheck className="w-3 h-3" /> Rentable
                      </span>
                    )}
                    {row.isRentable === false && row.isActive && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 inline-flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> En cours
                      </span>
                    )}
                    {row.isRentable === false && !row.isActive && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 inline-flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> Non rentable
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 flex flex-wrap gap-x-3 gap-y-1">
                    <span>
                      {row.isActive ? "abo" : "ancien abo"} {formatMoney(row.monthlyCost)} €/mois
                    </span>
                    <span>{row.sessionCount} session(s)</span>
                    <span>
                      {formatKwh(row.periodKwh)} kWh ({row.periodLabel})
                    </span>
                    {row.breakEvenKwh != null ? <span>seuil {formatKwh(row.breakEvenKwh)} kWh</span> : <span>seuil non calculable</span>}
                    {row.referenceNetworkName && <span>tarifs {row.referenceNetworkName}</span>}
                    {row.savings.isRentable != null && (
                      <span className={`font-semibold ${row.savings.netSavingsEur >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                        économie {formatSignedMoney(row.savings.grossSavingsEur)} € ({formatSignedMoney(row.savings.netSavingsEur)} € net)
                      </span>
                    )}
                    {row.remainingKwh != null && row.remainingKwh > 0 && row.isActive && (
                      <span className="font-semibold text-amber-700">reste {formatKwh(row.remainingKwh)} kWh</span>
                    )}
                    {row.remainingKwh != null && row.remainingKwh > 0 && !row.isActive && (
                      <span className="font-semibold text-rose-700">manque {formatKwh(row.remainingKwh)} kWh (période clôturée)</span>
                    )}
                  </div>

                  {row.history.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {row.history.map((snapshot) => (
                        <span
                          key={snapshot.key}
                          className={`text-[10px] px-2 py-1 rounded-full border ${
                            snapshot.isRentable === true
                              ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                              : snapshot.isRentable === false
                                ? "bg-amber-50 border-amber-200 text-amber-700"
                                : "bg-slate-50 border-slate-200 text-slate-600"
                          }`}
                          title={
                            snapshot.breakEvenKwh != null
                              ? `${snapshot.label}: ${formatKwh(snapshot.periodKwh)} kWh / seuil ${formatKwh(snapshot.breakEvenKwh)} kWh`
                              : `${snapshot.label}: seuil non calculable`
                          }
                        >
                          {snapshot.label} · {formatKwh(snapshot.periodKwh)}/{snapshot.breakEvenKwh != null ? formatKwh(snapshot.breakEvenKwh) : "—"} kWh{" "}
                          {snapshot.isRentable === true ? "✓" : snapshot.isRentable === false ? "✗" : "?"}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                {onViewHistory && (
                  <button
                    type="button"
                    onClick={() => onViewHistory({ paymentCard: row.paymentCard })}
                    className="shrink-0 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1"
                    title={`Voir les sessions ${row.paymentCard}`}
                  >
                    <ExternalLink className="w-3 h-3" /> Historique
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
