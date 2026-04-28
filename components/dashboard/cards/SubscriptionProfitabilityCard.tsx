import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, BadgeCheck, CreditCard, ExternalLink, Gauge, Loader2, Star } from "lucide-react";
import { ChargingNetwork, ComputedSessionStats, SessionFilters, Subscription, UserSettings } from "../../../types";
import { avgPowerFromProfile, buildSlotComparisons, getSubscriptionPeriod, SubscriptionService } from "../../../services/subscriptionService";

interface SubscriptionProfitabilityCardProps {
  recentSessions: ComputedSessionStats[];
  networks: ChargingNetwork[];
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
  history: SubscriptionPeriodSnapshot[];
}

interface SubscriptionPeriodSnapshot {
  key: string;
  label: string;
  periodKwh: number;
  breakEvenKwh: number | null;
  isRentable: boolean | null;
}

const normalize = (value: string) => value.trim().toLowerCase();

const formatMoney = (value: number) => {
  const abs = Math.abs(value);
  return abs % 1 === 0 ? abs.toFixed(0) : abs.toFixed(2);
};

const formatKwh = (value: number) => {
  return value % 1 === 0 ? value.toFixed(0) : value.toFixed(1);
};

const parseDateOnly = (value: string): Date | null => {
  const day = value.split("T")[0];
  if (!day) return null;
  const [year, month, date] = day.split("-").map(Number);
  if ([year, month, date].some((v) => isNaN(v))) return null;
  return new Date(year, month - 1, date);
};

const addMonthsClamped = (date: Date, monthOffset: number): Date => {
  const anchorDay = date.getDate();
  const targetMonthStart = new Date(date.getFullYear(), date.getMonth() + monthOffset, 1);
  const lastDayOfTargetMonth = new Date(targetMonthStart.getFullYear(), targetMonthStart.getMonth() + 1, 0).getDate();
  return new Date(targetMonthStart.getFullYear(), targetMonthStart.getMonth(), Math.min(anchorDay, lastDayOfTargetMonth));
};

const getPeriodIndexForDate = (subscriptionStart: Date, targetDate: Date): number | null => {
  if (targetDate < subscriptionStart) return null;
  const rawMonthDiff = (targetDate.getFullYear() - subscriptionStart.getFullYear()) * 12 + (targetDate.getMonth() - subscriptionStart.getMonth());
  let periodIndex = rawMonthDiff;
  const candidateFrom = addMonthsClamped(subscriptionStart, periodIndex);
  if (targetDate < candidateFrom) periodIndex -= 1;
  return periodIndex >= 0 ? periodIndex : null;
};

const getPeriodByIndex = (subscriptionStart: Date, periodIndex: number): { from: Date; to: Date } => {
  const from = addMonthsClamped(subscriptionStart, periodIndex);
  const nextFrom = addMonthsClamped(subscriptionStart, periodIndex + 1);
  const to = new Date(nextFrom);
  to.setDate(to.getDate() - 1);
  return { from, to };
};

const formatPeriodLabel = (from: Date, to: Date): string => {
  return `${from.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })}→${to.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })}`;
};

export const SubscriptionProfitabilityCard: React.FC<SubscriptionProfitabilityCardProps> = ({ recentSessions, networks, settings, onViewHistory }) => {
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [loading, setLoading] = useState(false);

  const subscriptionSessions = useMemo(() => {
    return recentSessions.filter((session) => !!session.subscriptionId);
  }, [recentSessions]);

  const paymentCards = useMemo(() => {
    return Array.from(new Set(subscriptionSessions.map((session) => session.paymentCard).filter((card): card is string => !!card && card.trim().length > 0)));
  }, [subscriptionSessions]);

  useEffect(() => {
    let isMounted = true;

    const load = async () => {
      if (paymentCards.length === 0) {
        setSubscriptions([]);
        return;
      }

      setLoading(true);
      try {
        const data = await SubscriptionService.getByPaymentCards(paymentCards);
        if (isMounted) setSubscriptions(data);
      } catch {
        if (isMounted) setSubscriptions([]);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    load();

    return () => {
      isMounted = false;
    };
  }, [paymentCards]);

  const rows = useMemo<SubscriptionKpiRow[]>(() => {
    if (subscriptions.length === 0) return [];

    const today = new Date();
    const todayStr = today.toISOString().split("T")[0] ?? "";
    if (!todayStr) return [];

    const estimatedEnergyKwh = Math.round(((80 - 20) / 100) * settings.battery_capacity_kwh);

    return subscriptions
      .map((sub) => {
        const isActive = !sub.end_date || sub.end_date >= todayStr;
        const referenceDateStr = isActive ? todayStr : (sub.end_date ?? todayStr);
        const period = getSubscriptionPeriod(sub.start_date, referenceDateStr);
        if (!period) return null;

        const periodStart = period.from.getTime();
        const periodEnd = period.to.getTime();

        const periodSessions = subscriptionSessions.filter((session) => {
          if (session.subscriptionId !== sub.id) return false;
          const sessionTime = new Date(session.startTime).getTime();
          return sessionTime >= periodStart && sessionTime <= periodEnd;
        });

        const periodKwh = periodSessions.reduce((sum, session) => sum + (session.kwhRecharged || 0), 0);
        const sessionCount = periodSessions.length;
        const periodLabel = formatPeriodLabel(period.from, period.to);

        let history: SubscriptionPeriodSnapshot[] = [];

        const linkedNetwork = networks.find((network) => normalize(network.name) === normalize(sub.network_name));
        if (!linkedNetwork) {
          return {
            id: sub.id,
            paymentCard: sub.payment_card,
            monthlyCost: sub.monthly_cost,
            periodKwh,
            periodLabel,
            breakEvenKwh: null,
            remainingKwh: null,
            progressPct: null,
            sessionCount,
            isRentable: null,
            isActive,
            history,
          };
        }

        const nominalPowerKw = Number(linkedNetwork.power_kw ?? 0);
        const powerKw = avgPowerFromProfile(linkedNetwork.charging_profile, 20, 80, nominalPowerKw);

        const slots = buildSlotComparisons(
          linkedNetwork.pricing_rules ?? [],
          sub.payment_card,
          sub.monthly_cost,
          powerKw,
          estimatedEnergyKwh > 0 ? estimatedEnergyKwh : undefined
        );

        const breakEvenCandidates = slots.map((slot) => slot.breakEvenKwh).filter((value): value is number => value != null && value > 0);
        const breakEvenKwh = breakEvenCandidates.length > 0 ? Math.min(...breakEvenCandidates) : null;
        const progressPct = breakEvenKwh != null && breakEvenKwh > 0 ? Math.min(100, (periodKwh / breakEvenKwh) * 100) : null;
        const isRentable = breakEvenKwh != null ? periodKwh >= breakEvenKwh : null;
        const remainingKwh = breakEvenKwh != null ? Math.max(0, breakEvenKwh - periodKwh) : null;

        const subscriptionStart = parseDateOnly(sub.start_date);
        const referenceDate = parseDateOnly(referenceDateStr);
        if (subscriptionStart && referenceDate) {
          const currentPeriodIndex = getPeriodIndexForDate(subscriptionStart, referenceDate);
          if (currentPeriodIndex != null) {
            for (let idx = currentPeriodIndex - 1; idx >= 0 && history.length < 3; idx -= 1) {
              const prevPeriod = getPeriodByIndex(subscriptionStart, idx);
              if (prevPeriod.to.getTime() >= period.from.getTime()) continue;

              let previousKwh = 0;
              for (const session of subscriptionSessions) {
                if (session.subscriptionId !== sub.id) continue;
                const sessionTime = new Date(session.startTime).getTime();
                if (sessionTime >= prevPeriod.from.getTime() && sessionTime <= prevPeriod.to.getTime()) {
                  previousKwh += session.kwhRecharged || 0;
                }
              }

              history.push({
                key: `${sub.id}-${idx}`,
                label: formatPeriodLabel(prevPeriod.from, prevPeriod.to),
                periodKwh: previousKwh,
                breakEvenKwh,
                isRentable: breakEvenKwh != null ? previousKwh >= breakEvenKwh : null,
              });
            }
            history = [...history].reverse();
          }
        }

        return {
          id: sub.id,
          paymentCard: sub.payment_card,
          monthlyCost: sub.monthly_cost,
          periodKwh,
          periodLabel,
          breakEvenKwh,
          remainingKwh,
          progressPct,
          sessionCount,
          isRentable,
          isActive,
          history,
        };
      })
      .filter((row): row is SubscriptionKpiRow => row !== null)
      .sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        const aPct = a.progressPct ?? -1;
        const bPct = b.progressPct ?? -1;
        return bPct - aPct;
      });
  }, [networks, settings.battery_capacity_kwh, subscriptionSessions, subscriptions]);

  const aggregate = useMemo(() => {
    const activeRows = rows.filter((row) => row.isActive);
    const quantifiable = activeRows.filter((row) => row.breakEvenKwh != null && row.breakEvenKwh > 0);
    const activeMonthlyCost = activeRows.reduce((sum, row) => sum + row.monthlyCost, 0);
    const totalBreakEven = quantifiable.reduce((sum, row) => sum + (row.breakEvenKwh ?? 0), 0);
    const totalPeriodKwh = quantifiable.reduce((sum, row) => sum + row.periodKwh, 0);
    const progressPct = totalBreakEven > 0 ? Math.min(100, (totalPeriodKwh / totalBreakEven) * 100) : null;
    const rentableCount = activeRows.filter((row) => row.isRentable === true).length;
    const missingKwh = quantifiable.reduce((sum, row) => sum + (row.remainingKwh ?? 0), 0);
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

      {loading ? (
        <div className="p-6 flex items-center justify-center text-slate-500 gap-2 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" /> Chargement des abonnements...
        </div>
      ) : aggregate.totalCount === 0 ? (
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
