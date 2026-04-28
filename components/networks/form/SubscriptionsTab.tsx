import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ChargingNetwork, ComputedSessionStats, Subscription } from "../../../types";
import { PlusCircle, Pencil, Trash2, Star, TrendingUp, Check, X, Loader2 } from "lucide-react";
import {
  SubscriptionService,
  getSubscriptionPeriod,
  buildSlotComparisons,
  syncSubscriptionCosts,
  avgPowerFromProfile,
} from "../../../services/subscriptionService";
import { logger } from "../../../services/logger";

interface SubscriptionsTabProps {
  networkName: string;
  networkForm: Partial<ChargingNetwork>;
  allSessions: ComputedSessionStats[];
  batteryCapacityKwh?: number;
}

const EMPTY_FORM = {
  payment_card: "",
  monthly_cost: "" as unknown as number,
  start_date: new Date().toISOString().split("T")[0],
  end_date: "" as string | null,
  notes: "" as string | null,
};

export const SubscriptionsTab: React.FC<SubscriptionsTabProps> = ({ networkName, networkForm, allSessions, batteryCapacityKwh }) => {
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_FORM });

  const subPaymentCards = useMemo(
    () => Array.from(new Set((networkForm.pricing_rules ?? []).filter((r) => r.is_subscription).flatMap((r) => r.payment_methods ?? []))),
    [networkForm.pricing_rules]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // Charge par cartes de paiement des règles is_subscription du réseau
      // → un abonnement Fulli créé sur SGA Automation apparaît aussi sur eborn
      const data =
        subPaymentCards.length > 0 ? await SubscriptionService.getByPaymentCards(subPaymentCards) : await SubscriptionService.getByNetworkName(networkName);
      setSubscriptions(data);
    } catch (err) {
      logger.error("SubscriptionsTab: chargement échoué", err);
    } finally {
      setLoading(false);
    }
  }, [networkName, subPaymentCards]);

  useEffect(() => {
    if (!networkName) return;
    void load();
  }, [networkName, load]);

  const openAdd = () => {
    setForm({ ...EMPTY_FORM });
    setEditingId(null);
    setShowForm(true);
  };

  const openEdit = (sub: Subscription) => {
    setForm({
      payment_card: sub.payment_card,
      monthly_cost: sub.monthly_cost,
      start_date: sub.start_date,
      end_date: sub.end_date ?? "",
      notes: sub.notes ?? "",
    });
    setEditingId(sub.id);
    setShowForm(true);
  };

  const cancelForm = () => {
    setShowForm(false);
    setEditingId(null);
  };

  const handleSave = async () => {
    if (!form.payment_card || !form.monthly_cost || !form.start_date) return;
    setSaving(true);
    try {
      const payload = {
        network_name: networkName,
        payment_card: form.payment_card,
        monthly_cost: Number(form.monthly_cost),
        start_date: form.start_date,
        end_date: form.end_date || null,
        notes: form.notes || null,
      };
      if (editingId) {
        await SubscriptionService.update(editingId, payload);
      } else {
        await SubscriptionService.add(payload);
      }
      const previousPaymentCard = editingId ? subscriptions.find((subscription) => subscription.id === editingId)?.payment_card : undefined;
      await syncSubscriptionCosts({ paymentCards: [previousPaymentCard ?? "", payload.payment_card] });
      await load();
      setShowForm(false);
      setEditingId(null);
    } catch (err) {
      logger.error("SubscriptionsTab: sauvegarde échouée", err);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setSaving(true);
    try {
      const paymentCard = subscriptions.find((subscription) => subscription.id === id)?.payment_card;
      await SubscriptionService.delete(id);
      await syncSubscriptionCosts({ paymentCards: paymentCard ? [paymentCard] : undefined });
      await load();
    } catch (err) {
      logger.error("SubscriptionsTab: suppression échouée", err);
    } finally {
      setSaving(false);
    }
  };

  const inputClass = "w-full p-2 bg-white border border-purple-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-purple-400 text-slate-700";

  const today = new Date().toISOString().split("T")[0];

  const sumSessionKwh = (sessions: ComputedSessionStats[]) => {
    let total = 0;
    for (const session of sessions) {
      total += session.kwhRecharged;
    }
    return total;
  };

  return (
    <div className="space-y-4 animate-in slide-in-from-right-4 duration-300">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
          <Star className="w-4 h-4" /> Abonnements
        </h4>
        <button
          type="button"
          onClick={openAdd}
          className="flex items-center gap-1.5 text-xs font-semibold text-purple-700 bg-purple-50 border border-purple-200 px-3 py-1.5 rounded-lg hover:bg-purple-100 transition-colors"
        >
          <PlusCircle className="w-3.5 h-3.5" />
          Ajouter
        </button>
      </div>

      {/* Info : lien avec les règles tarifaires */}
      {subPaymentCards.length === 0 && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
          Aucune règle tarifaire marquée "Abonnement" sur ce réseau. Configurez d'abord les règles dans l'onglet{" "}
          <span className="font-bold">Configuration</span>.
        </div>
      )}

      {/* Form inline */}
      {showForm && (
        <div className="bg-purple-50 border border-purple-200 rounded-xl p-4 space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold text-purple-700 uppercase mb-1">Carte de paiement</label>
              {subPaymentCards.length > 0 ? (
                <select value={form.payment_card} onChange={(e) => setForm((f) => ({ ...f, payment_card: e.target.value }))} className={inputClass}>
                  <option value="">— Sélectionner —</option>
                  {subPaymentCards.map((card) => (
                    <option key={card} value={card}>
                      {card}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  placeholder="Ex: IONITY Motion"
                  value={form.payment_card}
                  onChange={(e) => setForm((f) => ({ ...f, payment_card: e.target.value }))}
                  className={inputClass}
                />
              )}
            </div>
            <div>
              <label className="block text-[10px] font-bold text-purple-700 uppercase mb-1">Coût mensuel (€)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="Ex: 5.99"
                value={form.monthly_cost === ("" as unknown as number) ? "" : form.monthly_cost}
                onChange={(e) => setForm((f) => ({ ...f, monthly_cost: e.target.value as unknown as number }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-purple-700 uppercase mb-1">Date de souscription</label>
              <input type="date" value={form.start_date} onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))} className={inputClass} />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-purple-700 uppercase mb-1">Date de fin (vide = actif)</label>
              <input
                type="date"
                value={form.end_date ?? ""}
                onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value || null }))}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold text-purple-700 uppercase mb-1">Notes (optionnel)</label>
              <input
                type="text"
                placeholder="Ex: Promo première année"
                value={form.notes ?? ""}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={cancelForm}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              <X className="w-3.5 h-3.5 inline mr-1" />
              Annuler
            </button>
            <button
              type="button"
              disabled={saving || !form.payment_card || !form.monthly_cost || !form.start_date}
              onClick={handleSave}
              className="px-3 py-1.5 text-xs font-bold text-white bg-purple-600 rounded-lg hover:bg-purple-700 disabled:opacity-50 flex items-center gap-1"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              {editingId ? "Mettre à jour" : "Enregistrer"}
            </button>
          </div>
        </div>
      )}

      {/* List */}
      {loading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="w-5 h-5 animate-spin text-purple-400" />
        </div>
      ) : subscriptions.length === 0 ? (
        <div className="text-center py-8 border-2 border-dashed border-purple-100 rounded-xl text-slate-400 text-sm">Aucun abonnement configuré.</div>
      ) : (
        <div className="space-y-3">
          {subscriptions.map((sub) => {
            const isActive = !sub.end_date || sub.end_date >= today;
            const nominalPowerKw = Number(networkForm.power_kw ?? 0);
            const powerKw = avgPowerFromProfile(networkForm.charging_profile, 20, 80, nominalPowerKw);
            const refEnergyKwh = batteryCapacityKwh != null ? Math.round(((80 - 20) / 100) * batteryCapacityKwh) : null;

            const slotComparisons = buildSlotComparisons(
              networkForm.pricing_rules ?? [],
              sub.payment_card,
              sub.monthly_cost,
              powerKw,
              refEnergyKwh ?? undefined
            );

            // Pour la badge de rentabilité globale : utiliser le breakEven du slot le plus favorable
            const bestBreakEvenKwh = slotComparisons.reduce<number | null>((best, s) => {
              if (s.breakEvenKwh == null) return best;
              return best == null ? s.breakEvenKwh : Math.min(best, s.breakEvenKwh);
            }, null);

            const currentPeriod = isActive ? getSubscriptionPeriod(sub.start_date, today) : null;

            // Sessions liées directement à cet abonnement via subscription_id (UUID, robuste)
            const filterSessionsForPeriod = (period: { from: Date; to: Date }) =>
              allSessions.filter((s) => {
                const sessionDate = new Date(s.startTime.split("T")[0]);
                return s.subscriptionId === sub.id && sessionDate >= period.from && sessionDate <= period.to;
              });

            const periodSessions = currentPeriod ? filterSessionsForPeriod(currentPeriod) : [];
            const periodKwh = sumSessionKwh(periodSessions);
            const isRentable = bestBreakEvenKwh != null && periodKwh >= bestBreakEvenKwh;

            // Pour les abonnements résiliés : toutes les périodes du contrat (les plus récentes en premier)
            const historicalPeriods: Array<{ from: Date; to: Date }> = !isActive
              ? (() => {
                  const [sY, sM, sD] = sub.start_date.split("-").map(Number);
                  const endLimit = sub.end_date ? new Date(sub.end_date) : new Date();
                  const periods: Array<{ from: Date; to: Date }> = [];
                  for (let n = 0; n <= 120; n++) {
                    const from = new Date(sY, sM - 1 + n, sD);
                    if (from > endLimit) break;
                    const to = new Date(sY, sM + n, sD - 1);
                    periods.push({ from, to });
                  }
                  return [...periods].reverse();
                })()
              : [];

            return (
              <div
                key={sub.id}
                className={`bg-white rounded-xl border shadow-sm overflow-hidden ${isActive ? "border-purple-200" : "border-slate-200 opacity-60"}`}
              >
                {/* Header row */}
                <div className="flex items-center justify-between px-4 py-3 bg-purple-50/50 border-b border-purple-100/50">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-purple-100 text-purple-700 border border-purple-200 rounded text-xs font-bold">{sub.payment_card}</span>
                    <span className="text-sm font-bold text-purple-800">{sub.monthly_cost.toFixed(2)} €/mois</span>
                    {!isActive && <span className="text-[10px] text-slate-400 italic">Résilié le {sub.end_date}</span>}
                    {isActive && <span className="text-[10px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full font-bold">Actif</span>}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(sub)}
                      className="p-1.5 text-slate-400 hover:text-purple-600 transition-colors"
                      title="Modifier"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(sub.id)}
                      className="p-1.5 text-slate-400 hover:text-red-500 transition-colors"
                      title="Supprimer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Details */}
                <div className="px-4 py-3 space-y-2">
                  {/* Date de souscription */}
                  <div className="text-xs">
                    <span className="text-slate-400">Depuis </span>
                    <span className="font-semibold text-slate-700">{new Date(sub.start_date).toLocaleDateString()}</span>
                    {powerKw > 0 && slotComparisons.some((s) => s.subRule.elements.some((e) => e.type === "per_hour" || e.type === "per_minute")) && (
                      <span className="ml-2 text-[10px] text-slate-400 italic">
                        {refEnergyKwh != null
                          ? `Tarifs estimés pour ~${refEnergyKwh} kWh (20→80%)`
                          : `conversion €/h → €/kWh via ${powerKw.toFixed(1)} kW moy. calibrée`}
                      </span>
                    )}
                  </div>

                  {/* Tableau de comparaison par plage horaire */}
                  {slotComparisons.length > 0 && (
                    <div className="rounded-lg border border-slate-200 overflow-hidden text-[11px]">
                      <div className="grid grid-cols-4 bg-slate-50 border-b border-slate-200 font-bold text-slate-500 uppercase tracking-wide">
                        <div className="px-2 py-1.5">Plage</div>
                        <div className="px-2 py-1.5">Abonné</div>
                        <div className="px-2 py-1.5">Référence</div>
                        <div className="px-2 py-1.5">Rentable si</div>
                      </div>
                      {slotComparisons.map((slot, i) => (
                        <div key={i} className={`grid grid-cols-4 items-center ${i < slotComparisons.length - 1 ? "border-b border-slate-100" : ""}`}>
                          <div className="px-2 py-1.5 font-semibold text-slate-600 whitespace-nowrap">{slot.label}</div>
                          <div className="px-2 py-1.5 text-purple-700 font-bold">
                            {slot.subSessionFee != null && <div>{slot.subSessionFee.toFixed(2)} €/sess.</div>}
                            {slot.subEffectiveKwh != null && <div>{slot.subEffectiveKwh.toFixed(3)} €/kWh</div>}
                            {slot.subSessionFee == null && slot.subEffectiveKwh == null && <span className="text-slate-300">—</span>}
                          </div>
                          <div className="px-2 py-1.5 text-slate-600">
                            {slot.refRule == null ? (
                              <span className="text-slate-300 italic">Aucune</span>
                            ) : (
                              <>
                                {slot.refSessionFee != null && <div>{slot.refSessionFee.toFixed(2)} €/sess.</div>}
                                {slot.refEffectiveKwh != null && <div>{slot.refEffectiveKwh.toFixed(3)} €/kWh</div>}
                              </>
                            )}
                          </div>
                          <div className="px-2 py-1.5">
                            {slot.breakEvenKwh != null ? (
                              <span className="font-bold text-slate-800">&gt; {slot.breakEvenKwh} kWh/mois</span>
                            ) : slot.breakEvenSessions != null ? (
                              <div>
                                <span className="font-bold text-slate-800">&gt; {slot.breakEvenSessions} sess./mois</span>
                                <div className="text-[10px] text-green-700">(économie {slot.feeSavingPerSession!.toFixed(2)} €/sess.)</div>
                              </div>
                            ) : slot.feeSavingPerSession != null && slot.feeSavingPerSession <= 0 ? (
                              <span className="text-amber-600 italic text-[10px]">Frais sup. en abo</span>
                            ) : slot.subEffectiveKwh != null && slot.refEffectiveKwh != null ? (
                              <span className="text-amber-600 italic text-[10px]">Sans avantage kWh</span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Période courante (abonnement actif) */}
                  {isActive && currentPeriod && (
                    <div className="bg-slate-50 rounded-lg p-2 flex flex-wrap items-center gap-3">
                      <span className="text-[10px] text-slate-500">
                        Période :{" "}
                        <span className="font-semibold text-slate-700">
                          {currentPeriod.from.toLocaleDateString()} → {currentPeriod.to.toLocaleDateString()}
                        </span>
                      </span>
                      <div className="flex items-center gap-1">
                        <TrendingUp className="w-3 h-3 text-slate-400" />
                        <span className="text-[10px] text-slate-600">
                          <span className="font-bold text-slate-800">{periodKwh.toFixed(1)} kWh</span> rechargés
                          {bestBreakEvenKwh != null && <span className="text-slate-400"> / {bestBreakEvenKwh} kWh seuil</span>}
                        </span>
                      </div>
                      {bestBreakEvenKwh != null && (
                        <span
                          className={`ml-auto text-[11px] font-bold px-2 py-0.5 rounded-full ${
                            isRentable ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {isRentable ? "✓ Rentable" : `Manque ${(bestBreakEvenKwh - periodKwh).toFixed(1)} kWh`}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Historique des périodes (abonnement résilié) */}
                  {!isActive && historicalPeriods.length > 0 && (
                    <div className="space-y-1.5">
                      {historicalPeriods.map((period, i) => {
                        const pKwh = sumSessionKwh(filterSessionsForPeriod(period));
                        const pRentable = bestBreakEvenKwh != null && pKwh >= bestBreakEvenKwh;
                        return (
                          <div key={i} className="bg-slate-50 rounded-lg p-2 flex flex-wrap items-center gap-3">
                            <span className="text-[10px] font-semibold text-slate-700 whitespace-nowrap">
                              {period.from.toLocaleDateString()} → {period.to.toLocaleDateString()}
                            </span>
                            <div className="flex items-center gap-1">
                              <TrendingUp className="w-3 h-3 text-slate-400" />
                              <span className="text-[10px] text-slate-600">
                                <span className="font-bold text-slate-800">{pKwh.toFixed(1)} kWh</span>
                                {bestBreakEvenKwh != null && <span className="text-slate-400"> / {bestBreakEvenKwh} kWh seuil</span>}
                              </span>
                            </div>
                            {bestBreakEvenKwh != null && (
                              <span
                                className={`ml-auto text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                  pRentable ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"
                                }`}
                              >
                                {pRentable ? "✓ Rentable" : `Manque ${(bestBreakEvenKwh - pKwh).toFixed(1)} kWh`}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {sub.notes && <p className="text-[11px] text-slate-400 italic">{sub.notes}</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
