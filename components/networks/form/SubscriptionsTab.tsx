import React, { useMemo, useState } from "react";
import { ChargingNetwork, ComputedSessionStats, Subscription, SubscriptionForm } from "../../../types";
import { PlusCircle, Pencil, Trash2, Star, TrendingUp, Check, X, Loader2 } from "lucide-react";
import { SubscriptionService } from "../../../services/subscriptionService";
import { normalizeText } from "../../../services/normalize";
import { computeSubscriptionProfitability, SubscriptionPeriodStats } from "../../../services/subscriptionProfitability";
import { PeriodSavings } from "./PeriodSavings";
import { logger } from "../../../services/logger";
import { ToastActions } from "../../../hooks/useToast";
import { formatDate } from "../../../services/format";
import { toLocalDay } from "../../../services/timeUtils";
import { ConfirmModal } from "../../ConfirmModal";

interface SubscriptionsTabProps {
  networkName: string;
  networkForm: Partial<ChargingNetwork>;
  /** Réseau en cours d'édition : ses tarifs non enregistrés remplacent ceux de la liste */
  editNetworkId: string | null;
  networks: ChargingNetwork[];
  subscriptions: Subscription[];
  allSessions: ComputedSessionStats[];
  batteryCapacityKwh?: number;
  /** Recharge les données de l'application après une modification */
  onSubscriptionsChange: () => Promise<void>;
  toast?: ToastActions;
}

/** Saisie du formulaire : tout reste en texte jusqu'à l'enregistrement. */
interface SubscriptionFormState {
  paymentCard: string;
  monthlyCost: string;
  startDate: string;
  endDate: string;
  notes: string;
}

const createEmptyForm = (): SubscriptionFormState => ({ paymentCard: "", monthlyCost: "", startDate: toLocalDay(new Date()), endDate: "", notes: "" });

export const SubscriptionsTab: React.FC<SubscriptionsTabProps> = ({
  networkName,
  networkForm,
  editNetworkId,
  networks,
  subscriptions,
  allSessions,
  batteryCapacityKwh,
  onSubscriptionsChange,
  toast,
}) => {
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<SubscriptionFormState>(createEmptyForm);
  const [subscriptionToDelete, setSubscriptionToDelete] = useState<Subscription | null>(null);

  const subPaymentCards = useMemo(
    () => Array.from(new Set((networkForm.pricingRules ?? []).filter((r) => r.isSubscription).flatMap((r) => r.paymentMethods ?? []))),
    [networkForm.pricingRules]
  );
  const normalizedSubPaymentCards = useMemo(() => new Set(subPaymentCards.map(normalizeText)), [subPaymentCards]);

  // Abonnements des cartes acceptées par les tarifs abonnés du réseau
  // → un abonnement Fulli créé sur SGA Automation apparaît aussi sur eborn.
  // Sans tarif abonné : repli sur le nom du réseau de création (couverture historique).
  const networkSubscriptions = useMemo(() => {
    const normalizedName = normalizeText(networkName);
    return subscriptions
      .filter((sub) =>
        normalizedSubPaymentCards.size > 0 ? normalizedSubPaymentCards.has(normalizeText(sub.paymentCard)) : normalizeText(sub.networkName) === normalizedName
      )
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  }, [networkName, normalizedSubPaymentCards, subscriptions]);

  // Le réseau en cours d'édition est pris avec ses tarifs non enregistrés
  const effectiveNetworks = useMemo(
    () => (editNetworkId ? networks.map((network) => (network.id === editNetworkId ? { ...network, ...networkForm, id: network.id } : network)) : networks),
    [editNetworkId, networkForm, networks]
  );

  const profitabilities = useMemo(
    () =>
      networkSubscriptions.map((subscription) =>
        computeSubscriptionProfitability({ subscription, sessions: allSessions, networks: effectiveNetworks, batteryCapacityKwh })
      ),
    [allSessions, batteryCapacityKwh, effectiveNetworks, networkSubscriptions]
  );

  const openAdd = () => {
    setForm(createEmptyForm());
    setEditingId(null);
    setShowForm(true);
  };

  const openEdit = (sub: Subscription) => {
    setForm({
      paymentCard: sub.paymentCard,
      monthlyCost: String(sub.monthlyCost),
      startDate: sub.startDate,
      endDate: sub.endDate ?? "",
      notes: sub.notes ?? "",
    });
    setEditingId(sub.id);
    setShowForm(true);
  };

  const cancelForm = () => {
    setShowForm(false);
    setEditingId(null);
  };

  const canSave = Boolean(form.paymentCard) && Number(form.monthlyCost) > 0 && Boolean(form.startDate) && (!form.endDate || form.endDate >= form.startDate);

  /** Résultat d'une modification enregistrée, en signalant un recalcul des coûts échoué. */
  const notifyResult = (synced: boolean, message: string) => {
    if (synced) toast?.success(message);
    else toast?.warning(`${message} La répartition des coûts n'a pas pu être recalculée : relancez-la depuis le détail d'une session.`);
  };

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      const payload: SubscriptionForm = {
        networkName: networkName,
        paymentCard: form.paymentCard,
        monthlyCost: Number(form.monthlyCost),
        startDate: form.startDate,
        endDate: form.endDate || null,
        notes: form.notes || null,
      };
      // Le service recalcule la répartition des coûts (ancienne et nouvelle carte)
      const { synced } = editingId ? await SubscriptionService.update(editingId, payload) : await SubscriptionService.add(payload);
      await onSubscriptionsChange();
      setShowForm(false);
      setEditingId(null);
      notifyResult(synced, editingId ? "Abonnement mis à jour." : "Abonnement ajouté.");
    } catch (err) {
      logger.error("SubscriptionsTab: sauvegarde échouée", err);
      toast?.error("Impossible d'enregistrer l'abonnement.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!subscriptionToDelete) return;
    setSaving(true);
    try {
      const { synced } = await SubscriptionService.delete(subscriptionToDelete.id);
      await onSubscriptionsChange();
      notifyResult(synced, "Abonnement supprimé.");
    } catch (err) {
      logger.error("SubscriptionsTab: suppression échouée", err);
      toast?.error("Impossible de supprimer l'abonnement.");
    } finally {
      setSaving(false);
      setSubscriptionToDelete(null);
    }
  };

  const inputClass = "w-full p-2 bg-white border border-purple-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-purple-400 text-slate-700";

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
              <label htmlFor="subscription-card" className="block text-[10px] font-bold text-purple-700 uppercase mb-1">
                Carte de paiement
              </label>
              {subPaymentCards.length > 0 ? (
                <select
                  id="subscription-card"
                  value={form.paymentCard}
                  onChange={(e) => setForm((f) => ({ ...f, paymentCard: e.target.value }))}
                  className={inputClass}
                >
                  <option value="">— Sélectionner —</option>
                  {subPaymentCards.map((card) => (
                    <option key={card} value={card}>
                      {card}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="subscription-card"
                  type="text"
                  placeholder="Ex: IONITY Motion"
                  value={form.paymentCard}
                  onChange={(e) => setForm((f) => ({ ...f, paymentCard: e.target.value }))}
                  className={inputClass}
                />
              )}
            </div>
            <div>
              <label htmlFor="subscription-cost" className="block text-[10px] font-bold text-purple-700 uppercase mb-1">
                Coût mensuel (€)
              </label>
              <input
                id="subscription-cost"
                type="number"
                step="0.01"
                min="0"
                placeholder="Ex: 5.99"
                value={form.monthlyCost}
                onChange={(e) => setForm((f) => ({ ...f, monthlyCost: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="subscription-start" className="block text-[10px] font-bold text-purple-700 uppercase mb-1">
                Date de souscription
              </label>
              <input
                id="subscription-start"
                type="date"
                value={form.startDate}
                onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="subscription-end" className="block text-[10px] font-bold text-purple-700 uppercase mb-1">
                Date de fin (vide = actif)
              </label>
              <input
                id="subscription-end"
                type="date"
                value={form.endDate}
                min={form.startDate}
                onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="subscription-notes" className="block text-[10px] font-bold text-purple-700 uppercase mb-1">
                Notes (optionnel)
              </label>
              <input
                id="subscription-notes"
                type="text"
                placeholder="Ex: Promo première année"
                value={form.notes}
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
              disabled={saving || !canSave}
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
      {networkSubscriptions.length === 0 ? (
        <div className="text-center py-8 border-2 border-dashed border-purple-100 rounded-xl text-slate-400 text-sm">Aucun abonnement configuré.</div>
      ) : (
        <div className="space-y-3">
          {profitabilities.map((profitability) => {
            const {
              subscription: sub,
              isActive,
              slots: slotComparisons,
              breakEvenKwh: bestBreakEvenKwh,
              referenceNetwork,
              referencePowerKw: powerKw,
              referenceEnergyKwh: refEnergyKwh,
            } = profitability;
            const currentStats = isActive ? profitability.current : null;
            // Abonnement résilié : toutes les périodes du contrat, la plus récente en premier
            const historicalStats: SubscriptionPeriodStats[] = !isActive && profitability.current ? [profitability.current, ...profitability.history] : [];

            return (
              <div
                key={sub.id}
                className={`bg-white rounded-xl border shadow-sm overflow-hidden ${isActive ? "border-purple-200" : "border-slate-200 opacity-60"}`}
              >
                {/* Header row */}
                <div className="flex items-center justify-between px-4 py-3 bg-purple-50/50 border-b border-purple-100/50">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-purple-100 text-purple-700 border border-purple-200 rounded text-xs font-bold">{sub.paymentCard}</span>
                    <span className="text-sm font-bold text-purple-800">{sub.monthlyCost.toFixed(2)} €/mois</span>
                    {!isActive && <span className="text-[10px] text-slate-400 italic">Résilié le {sub.endDate}</span>}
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
                      onClick={() => setSubscriptionToDelete(sub)}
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
                    <span className="font-semibold text-slate-700">{formatDate(sub.startDate)}</span>
                    {powerKw > 0 && slotComparisons.some((s) => s.subRule.elements.some((e) => e.type === "per_hour" || e.type === "per_minute")) && (
                      <span className="ml-2 text-[10px] text-slate-400 italic">
                        {refEnergyKwh != null
                          ? `Tarifs estimés pour ~${refEnergyKwh} kWh (20→80%)`
                          : `conversion €/h → €/kWh via ${powerKw.toFixed(1)} kW moy. calibrée`}
                      </span>
                    )}
                  </div>

                  {referenceNetwork && (
                    <div className="text-[10px] text-slate-400">
                      Tarifs de référence : <span className="font-semibold text-slate-600">{referenceNetwork.name}</span>
                      {referenceNetwork.id !== editNetworkId && " (réseau le plus utilisé avec cet abonnement)"}
                    </div>
                  )}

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
                  {currentStats && (
                    <div className="bg-slate-50 rounded-lg p-2 flex flex-wrap items-center gap-3">
                      <span className="text-[10px] text-slate-500">
                        Période :{" "}
                        <span className="font-semibold text-slate-700">
                          {formatDate(currentStats.period.from)} → {formatDate(currentStats.period.to)}
                        </span>
                      </span>
                      <div className="flex items-center gap-1">
                        <TrendingUp className="w-3 h-3 text-slate-400" />
                        <span className="text-[10px] text-slate-600">
                          <span className="font-bold text-slate-800">{currentStats.periodKwh.toFixed(1)} kWh</span> rechargés
                          {bestBreakEvenKwh != null && <span className="text-slate-400"> / {bestBreakEvenKwh} kWh seuil</span>}
                        </span>
                      </div>
                      {bestBreakEvenKwh != null && (
                        <span
                          className={`ml-auto text-[11px] font-bold px-2 py-0.5 rounded-full ${
                            currentStats.isRentable ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {currentStats.isRentable ? "✓ Rentable" : `Manque ${(currentStats.remainingKwh ?? 0).toFixed(1)} kWh`}
                        </span>
                      )}
                      <PeriodSavings stats={currentStats} />
                    </div>
                  )}

                  {/* Historique des périodes (abonnement résilié) */}
                  {historicalStats.length > 0 && (
                    <div className="space-y-1.5">
                      {historicalStats.map((stats, i) => {
                        const { period, periodKwh: pKwh } = stats;
                        const pRentable = stats.isRentable === true;
                        return (
                          <div key={i} className="bg-slate-50 rounded-lg p-2 flex flex-wrap items-center gap-3">
                            <span className="text-[10px] font-semibold text-slate-700 whitespace-nowrap">
                              {formatDate(period.from)} → {formatDate(period.to)}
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
                                {pRentable ? "✓ Rentable" : `Manque ${(stats.remainingKwh ?? 0).toFixed(1)} kWh`}
                              </span>
                            )}
                            <PeriodSavings stats={stats} />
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

      <ConfirmModal
        isOpen={!!subscriptionToDelete}
        onClose={() => setSubscriptionToDelete(null)}
        onConfirm={handleDelete}
        title="Supprimer cet abonnement ?"
        message={`L'abonnement « ${subscriptionToDelete?.paymentCard ?? ""} » sera supprimé définitivement et son coût sera retiré des sessions associées. Pour un abonnement résilié, indiquez plutôt une date de fin.`}
        confirmLabel="Supprimer"
        variant="danger"
        isLoading={saving}
      />
    </div>
  );
};
