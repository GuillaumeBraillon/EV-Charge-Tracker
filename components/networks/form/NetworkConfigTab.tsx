import React, { useState } from "react";
import { ChargingNetwork, NetworkForm, PricingElement, PricingElementType, PricingRule } from "../../../types";
import { generateId } from "../../../services/ids";
import { Banknote, Clock, CreditCard, Download, Keyboard, PlusCircle, Sparkles, TimerOff, X, GripVertical, Copy, Trash2, Hourglass } from "lucide-react";
import { formatDuration } from "../../../services/format";

interface NetworkConfigTabProps {
  networkForm: NetworkForm;
  setNetworkForm: React.Dispatch<React.SetStateAction<NetworkForm>>;
  networks: ChargingNetwork[];
  onImportRequest: (sourceId: string) => void;
  networkPaymentHistory: Record<string, string[]>;
}

export const NetworkConfigTab: React.FC<NetworkConfigTabProps> = ({ networkForm, setNetworkForm, networks, onImportRequest, networkPaymentHistory }) => {
  // Local state for tags logic within the form
  const [tagInputs, setTagInputs] = useState<Record<number, string>>({});

  const inputClass = "w-full p-2.5 bg-white border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 text-slate-700";
  const labelClass = "block text-xs font-semibold text-slate-500 mb-1 ml-1";

  const currentNetworkSuggestions = networkPaymentHistory[networkForm.name || ""] || [];

  // --- RULES LOGIC (Moved here to isolate it from Manager) ---
  // Toutes les mises à jour sont immuables : les règles du formulaire peuvent partager
  // leurs références avec la liste des réseaux, il ne faut jamais les modifier sur place.
  const updateRule = (idx: number, updater: (rule: PricingRule) => PricingRule) =>
    setNetworkForm((prev) => ({ ...prev, pricingRules: (prev.pricingRules || []).map((rule, i) => (i === idx ? updater(rule) : rule)) }));

  const addRule = (isTimed: boolean) => {
    setNetworkForm((prev) => ({
      ...prev,
      pricingRules: [
        ...(prev.pricingRules || []),
        {
          id: generateId(),
          timeRange: isTimed ? { start: "22:00", end: "06:00" } : undefined,
          freeStartMinutes: 0,
          paymentMethods: [],
          elements: [],
          isSubscription: false,
        },
      ],
    }));
  };

  const duplicateRule = (idx: number) => {
    const ruleToCopy = (networkForm.pricingRules || [])[idx];
    const newRule = {
      ...ruleToCopy,
      id: generateId(),
      timeRange: ruleToCopy.timeRange ? { ...ruleToCopy.timeRange } : undefined,
      elements: ruleToCopy.elements.map((e) => ({ ...e })),
      paymentMethods: [...(ruleToCopy.paymentMethods || [])],
    };
    setNetworkForm((prev) => ({ ...prev, pricingRules: [...(prev.pricingRules || []), newRule] }));
  };

  const removeRule = (idx: number) => setNetworkForm((prev) => ({ ...prev, pricingRules: (prev.pricingRules || []).filter((_, i) => i !== idx) }));

  const updateRuleField = <K extends keyof PricingRule>(idx: number, field: K, value: PricingRule[K]) =>
    updateRule(idx, (rule) => ({ ...rule, [field]: value }));

  const updateRuleTime = (idx: number, type: "start" | "end", value: string) =>
    updateRule(idx, (rule) => ({ ...rule, timeRange: { ...(rule.timeRange ?? { start: "00:00", end: "23:59" }), [type]: value } }));

  const addRuleElement = (idx: number, type: PricingElementType) => updateRule(idx, (rule) => ({ ...rule, elements: [...rule.elements, { type, price: 0 }] }));

  const removeRuleElement = (rIdx: number, elIdx: number) => updateRule(rIdx, (rule) => ({ ...rule, elements: rule.elements.filter((_, i) => i !== elIdx) }));

  const updateRuleElement = <K extends keyof PricingElement>(rIdx: number, elIdx: number, field: K, value: PricingElement[K]) =>
    updateRule(rIdx, (rule) => ({ ...rule, elements: rule.elements.map((el, i) => (i === elIdx ? { ...el, [field]: value } : el)) }));

  // --- TAG LOGIC ---
  const addPaymentMethodToRule = (ruleIdx: number, card: string) => {
    if (!card) return;
    const currentMethods = (networkForm.pricingRules || [])[ruleIdx]?.paymentMethods || [];
    if (!currentMethods.includes(card)) {
      updateRule(ruleIdx, (rule) => ({ ...rule, paymentMethods: [...(rule.paymentMethods || []), card] }));
    }
  };

  const removePaymentMethodFromRule = (ruleIdx: number, card: string) =>
    updateRule(ruleIdx, (rule) => ({ ...rule, paymentMethods: (rule.paymentMethods || []).filter((c) => c !== card) }));

  const handleTagInputKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const val = tagInputs[idx]?.trim();
      if (val) {
        addPaymentMethodToRule(idx, val);
        setTagInputs((prev) => ({ ...prev, [idx]: "" }));
      }
    }
  };

  const handleManualAddClick = (idx: number) => {
    const val = tagInputs[idx]?.trim();
    if (val) {
      addPaymentMethodToRule(idx, val);
      setTagInputs((prev) => ({ ...prev, [idx]: "" }));
    }
  };

  return (
    <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
      {/* Section General */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-2">
          <Banknote className="w-4 h-4" /> Informations Générales
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="network-name" className={labelClass}>
              Nom du réseau
            </label>
            <input
              id="network-name"
              required
              type="text"
              value={networkForm.name}
              onChange={(e) => setNetworkForm({ ...networkForm, name: e.target.value })}
              className={inputClass}
              placeholder="Ex: Ionity, Tesla..."
            />
          </div>
          <div>
            <label htmlFor="network-type" className={labelClass}>
              Type
            </label>
            <select
              id="network-type"
              value={networkForm.chargerType}
              onChange={(e) => setNetworkForm({ ...networkForm, chargerType: e.target.value as "AC" | "DC" })}
              className={inputClass}
            >
              <option value="DC">DC (Rapide)</option>
              <option value="AC">AC (Lent)</option>
            </select>
          </div>
          <div>
            <label htmlFor="network-power" className={labelClass}>
              Puissance (kW)
            </label>
            <input
              id="network-power"
              required
              type="number"
              step="0.1"
              value={networkForm.powerKw}
              onChange={(e) => setNetworkForm({ ...networkForm, powerKw: Number(e.target.value) })}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="network-color" className={labelClass}>
              Couleur
            </label>
            <div className="flex gap-2">
              <input
                id="network-color"
                type="color"
                value={networkForm.color}
                onChange={(e) => setNetworkForm({ ...networkForm, color: e.target.value })}
                className="h-9 w-12 rounded cursor-pointer border shadow-sm"
              />
              <input
                type="text"
                aria-label="Code couleur"
                value={networkForm.color}
                onChange={(e) => setNetworkForm({ ...networkForm, color: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label htmlFor="network-notes" className={labelClass}>
              Notes
            </label>
            <input
              id="network-notes"
              type="text"
              value={networkForm.notes}
              onChange={(e) => setNetworkForm({ ...networkForm, notes: e.target.value })}
              className={inputClass}
            />
          </div>
        </div>
      </div>

      {/* Section Pricing */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
            <Clock className="w-4 h-4" /> Règles de Tarification
          </h4>
          {/* Import From other network */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-slate-400 font-medium">Importer :</span>
            <div className="relative">
              <select
                className="appearance-none bg-white border border-slate-200 rounded-lg text-xs pl-2 pr-6 py-1 text-slate-600 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                onChange={(e) => {
                  onImportRequest(e.target.value);
                  e.target.value = ""; // Reset
                }}
              >
                <option value="">-- Choisir un réseau --</option>
                {networks
                  .filter((n) => n.name !== networkForm.name)
                  .map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name} ({n.powerKw}kW)
                    </option>
                  ))}
              </select>
              <Download className="w-3 h-3 text-slate-400 absolute right-2 top-1.5 pointer-events-none" />
            </div>
          </div>
        </div>

        {(!networkForm.pricingRules || networkForm.pricingRules.length === 0) && (
          <div className="text-center py-8 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50 text-slate-400">
            Aucune règle définie. Le coût sera de 0€.
          </div>
        )}

        {(networkForm.pricingRules || []).map((rule, ruleIdx) => (
          <div key={rule.id || ruleIdx} className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden group">
            <div className="bg-slate-50 p-3 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={`p-1.5 rounded-lg border ${rule.timeRange ? "bg-white border-slate-200" : "bg-blue-100 border-blue-200"}`}>
                  <Clock className={`w-4 h-4 ${rule.timeRange ? "text-slate-400" : "text-blue-600"}`} />
                </div>
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wide flex items-center gap-2">
                    {rule.timeRange ? "Condition Horaire" : "Règle par défaut"}
                    {rule.paymentMethods && rule.paymentMethods.length > 0 && (
                      <span className="bg-slate-200 text-slate-800 px-1.5 py-0.5 rounded text-[10px] font-normal normal-case">
                        {rule.paymentMethods.length} carte(s)
                      </span>
                    )}
                    {rule.isSubscription && (
                      <span className="bg-purple-100 text-purple-700 border border-purple-200 px-1.5 py-0.5 rounded text-[10px] font-bold">Abonnement</span>
                    )}
                  </span>

                  {rule.timeRange && (
                    <div className="flex items-center gap-2 mt-1">
                      <input
                        type="time"
                        value={rule.timeRange.start}
                        onChange={(e) => updateRuleTime(ruleIdx, "start", e.target.value)}
                        className="bg-white border border-slate-200 rounded px-2 py-0.5 text-xs w-24 text-center font-medium shadow-sm text-slate-700"
                      />
                      <span className="text-slate-400 text-xs">à</span>
                      <input
                        type="time"
                        value={rule.timeRange.end}
                        onChange={(e) => updateRuleTime(ruleIdx, "end", e.target.value)}
                        className="bg-white border border-slate-200 rounded px-2 py-0.5 text-xs w-24 text-center font-medium shadow-sm text-slate-700"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => duplicateRule(ruleIdx)}
                  className="text-slate-400 hover:text-blue-600 p-2 transition-colors"
                  title="Dupliquer la règle"
                >
                  <Copy className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Supprimer la règle"
                  onClick={() => removeRule(ruleIdx)}
                  className="text-slate-400 hover:text-red-500 p-2 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 space-y-4">
              {/* Payment Methods Input - TAG STYLE */}
              <div className="flex items-start gap-3">
                <div className="w-full">
                  <label htmlFor={`network-rule-card-${ruleIdx}`} className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">
                    Cartes / Abonnements acceptés (Optionnel)
                  </label>

                  {/* Tag Container */}
                  <div className="flex flex-wrap gap-2 p-2 bg-slate-50 border border-slate-200 rounded-lg min-h-[42px] relative focus-within:ring-1 focus-within:ring-blue-500 focus-within:border-blue-500 transition-shadow">
                    <CreditCard className="w-4 h-4 text-slate-400 absolute left-2 top-3" />

                    <div className="flex flex-wrap gap-1.5 ml-6 items-center w-full">
                      {/* Active Tags */}
                      {rule.paymentMethods &&
                        rule.paymentMethods.map((pm, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 bg-blue-100 text-blue-700 border border-blue-200 rounded text-[11px] font-semibold flex items-center gap-1"
                          >
                            {pm}
                            <button
                              type="button"
                              aria-label={`Retirer ${pm}`}
                              onClick={() => removePaymentMethodFromRule(ruleIdx, pm)}
                              className="hover:text-blue-900"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}

                      {/* Input Field for new tags */}
                      <input
                        id={`network-rule-card-${ruleIdx}`}
                        type="text"
                        list="all-payment-methods"
                        placeholder={rule.paymentMethods?.length ? "" : "Ajouter carte..."}
                        value={tagInputs[ruleIdx] || ""}
                        onChange={(e) => setTagInputs((prev) => ({ ...prev, [ruleIdx]: e.target.value }))}
                        onKeyDown={(e) => handleTagInputKeyDown(ruleIdx, e)}
                        className="bg-transparent text-xs font-medium outline-none min-w-[120px] flex-1 text-slate-700 placeholder:text-slate-400"
                      />
                    </div>
                    {/* Manual Add Button (Visible Help) */}
                    {tagInputs[ruleIdx] && (
                      <button
                        type="button"
                        aria-label="Ajouter la carte"
                        onClick={() => handleManualAddClick(ruleIdx)}
                        className="absolute right-2 top-2 p-1 text-blue-600 hover:bg-blue-100 rounded"
                      >
                        <PlusCircle className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Help Text */}
                  <div className="flex justify-between items-center mt-1">
                    <span className="text-[9px] text-slate-400 flex items-center gap-1">
                      <Keyboard className="w-3 h-3" /> Entrée pour ajouter, croix pour retirer.
                    </span>

                    {/* SUBSCRIPTION TOGGLE */}
                    <label className="flex items-center gap-1.5 cursor-pointer group/sub">
                      <input
                        type="checkbox"
                        checked={!!rule.isSubscription}
                        onChange={(e) => updateRuleField(ruleIdx, "isSubscription", e.target.checked)}
                        className="w-3.5 h-3.5 rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                      />
                      <span
                        className={`text-[10px] font-bold uppercase transition-colors ${rule.isSubscription ? "text-purple-600" : "text-slate-400 group-hover/sub:text-slate-600"}`}
                      >
                        Tarif lié à un abonnement
                      </span>
                    </label>
                  </div>

                  {/* SUBSCRIPTION FIELDS supprimés : gérés dans l'onglet Abonnements */}

                  {/* SUGGESTIONS BASED ON HISTORY */}
                  {currentNetworkSuggestions.length > 0 && (
                    <div className="mt-2 flex items-center gap-2 animate-in fade-in">
                      <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
                      <span className="text-[10px] text-slate-500">Détectés sur ce réseau :</span>
                      <div className="flex flex-wrap gap-1.5">
                        {currentNetworkSuggestions
                          .filter((s) => !(rule.paymentMethods || []).includes(s))
                          .map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => addPaymentMethodToRule(ruleIdx, s)}
                              className="px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-100 rounded text-[10px] hover:bg-amber-100 transition-colors"
                            >
                              + {s}
                            </button>
                          ))}
                        {currentNetworkSuggestions.every((s) => (rule.paymentMethods || []).includes(s)) && (
                          <span className="text-[10px] text-slate-300 italic">Tous ajoutés</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Free Start Input - RENDU CONDITIONNEL & STYLE UNIFIÉ */}
              {(rule.freeStartMinutes || 0) > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-sm bg-emerald-50 p-2 rounded-lg border border-emerald-100 relative group/el animate-in fade-in slide-in-from-top-1">
                  <TimerOff className="w-4 h-4 text-emerald-600 ml-1" />
                  <span className="text-xs font-bold text-emerald-800 uppercase mr-2">Gratuité début</span>

                  <div className="flex items-center">
                    <input
                      type="number"
                      min="1"
                      value={rule.freeStartMinutes}
                      onChange={(e) => updateRuleField(ruleIdx, "freeStartMinutes", Number(e.target.value))}
                      className="w-16 bg-white border border-emerald-200 rounded-l px-2 py-1.5 text-xs font-bold text-emerald-900 focus:outline-none focus:border-emerald-500 text-right"
                    />
                    <div className="bg-emerald-100/50 border border-l-0 border-emerald-200 px-2 py-1.5 rounded-r text-xs text-emerald-700 font-medium">min</div>
                  </div>

                  <span className="text-[10px] text-emerald-600/70 ml-2 italic hidden sm:inline">Les kWh chargés pendant ce délai ne seront pas facturés.</span>

                  <div className="flex-1"></div>
                  <button
                    type="button"
                    onClick={() => updateRuleField(ruleIdx, "freeStartMinutes", 0)}
                    className="text-emerald-400 hover:text-red-500 p-1 transition-colors"
                    title="Supprimer la gratuité"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="space-y-3 pl-1">
                {rule.elements.map((el, elIdx) => (
                  <div key={elIdx} className="flex flex-wrap items-center gap-2 text-sm bg-slate-50 p-2 rounded-lg border border-slate-100 relative group/el">
                    <GripVertical className="w-4 h-4 text-slate-300 cursor-grab" />
                    <select
                      value={el.type}
                      onChange={(e) => updateRuleElement(ruleIdx, elIdx, "type", e.target.value as PricingElementType)}
                      className="bg-white border border-slate-200 rounded px-2 py-1.5 text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-500 shadow-sm"
                    >
                      <option value="per_kwh">Coût / kWh</option>
                      <option value="per_minute">Coût / Minute</option>
                      <option value="per_hour">Coût / Heure</option>
                      <option value="session_fee">Frais Fixe (Session)</option>
                    </select>
                    <div className="flex items-center">
                      <input
                        type="number"
                        step="0.001"
                        value={el.price}
                        onChange={(e) => updateRuleElement(ruleIdx, elIdx, "price", Number(e.target.value))}
                        className="w-20 bg-white border border-slate-200 rounded-l px-2 py-1.5 text-xs font-bold text-slate-800 text-right focus:outline-none focus:border-blue-500"
                        placeholder="0.00"
                      />
                      <div className="bg-slate-100 border border-l-0 border-slate-200 px-2 py-1.5 rounded-r text-xs text-slate-500">€</div>
                    </div>

                    {el.type !== "session_fee" && (
                      <div className="flex items-center gap-1 pl-3 border-l border-slate-200 ml-1">
                        <span className="text-[10px] font-medium text-slate-500 uppercase">
                          {el.type === "per_minute" ? "Gratuit durant :" : el.type === "per_kwh" ? "Après (kWh)" : "Seuil"}
                        </span>
                        <div className="relative flex items-center">
                          <input
                            type="number"
                            value={el.thresholdStart || 0}
                            onChange={(e) => updateRuleElement(ruleIdx, elIdx, "thresholdStart", Number(e.target.value))}
                            className="w-16 bg-white border border-slate-200 rounded px-1 py-1 text-xs text-center font-medium focus:outline-none focus:border-blue-500 text-slate-700"
                          />
                          <span className="text-[10px] text-slate-400 ml-1">{el.type === "per_kwh" ? "kWh" : "min"}</span>
                        </div>
                        {el.type === "per_minute" && (el.thresholdStart || 0) > 60 && (
                          <div className="flex items-center gap-1 ml-1 text-[10px] text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100">
                            <Hourglass className="w-3 h-3" />
                            {formatDuration(el.thresholdStart || 0)}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex-1"></div>
                    <button
                      type="button"
                      aria-label="Supprimer cet élément de prix"
                      onClick={() => removeRuleElement(ruleIdx, elIdx)}
                      className="text-slate-300 hover:text-red-400 p-1"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex gap-2 pt-2 border-t border-dashed border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide self-center mr-1">Ajouter :</span>
                <button
                  type="button"
                  onClick={() => addRuleElement(ruleIdx, "per_kwh")}
                  className="px-2 py-1 bg-white border border-slate-200 rounded hover:bg-slate-50 text-[10px] font-medium text-slate-600 transition-colors"
                >
                  + kWh
                </button>
                <button
                  type="button"
                  onClick={() => addRuleElement(ruleIdx, "per_minute")}
                  className="px-2 py-1 bg-white border border-slate-200 rounded hover:bg-slate-50 text-[10px] font-medium text-slate-600 transition-colors"
                >
                  + Minute
                </button>
                <button
                  type="button"
                  onClick={() => addRuleElement(ruleIdx, "session_fee")}
                  className="px-2 py-1 bg-white border border-slate-200 rounded hover:bg-slate-50 text-[10px] font-medium text-slate-600 transition-colors"
                >
                  + Forfait
                </button>

                {/* BOUTON AJOUT GRATUITÉ (si pas déjà présent) */}
                {(!rule.freeStartMinutes || rule.freeStartMinutes <= 0) && (
                  <button
                    type="button"
                    onClick={() => updateRuleField(ruleIdx, "freeStartMinutes", 30)}
                    className="px-2 py-1 bg-emerald-50 border border-emerald-100 rounded hover:bg-emerald-100 text-[10px] font-medium text-emerald-700 transition-colors flex items-center gap-1"
                  >
                    <TimerOff className="w-3 h-3" />+ Gratuité
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}

        <div className="grid grid-cols-2 gap-4 pt-2">
          <button
            type="button"
            onClick={() => addRule(false)}
            className="py-3 border-2 border-dashed border-slate-300 rounded-xl text-slate-500 hover:border-blue-400 hover:text-blue-600 hover:bg-blue-50 transition-all flex flex-col items-center justify-center gap-1 bg-white"
          >
            <span className="font-bold text-sm">+ Règle Standard</span>
            <span className="text-[10px]">S'applique tout le temps</span>
          </button>
          <button
            type="button"
            onClick={() => addRule(true)}
            className="py-3 border-2 border-dashed border-slate-300 rounded-xl text-slate-500 hover:border-indigo-400 hover:text-indigo-600 hover:bg-indigo-50 transition-all flex flex-col items-center justify-center gap-1 bg-white"
          >
            <span className="font-bold text-sm">+ Règle Horaire</span>
            <span className="text-[10px]">Heures creuses, nuit...</span>
          </button>
        </div>
      </div>
    </div>
  );
};
