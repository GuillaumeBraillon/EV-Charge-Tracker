import React from "react";
import { MapPin, RefreshCw, X } from "lucide-react";
import { ChargingNetwork } from "../../../types";
import { networkDisplayLabel } from "../../../services/sessionCalculations";
import { N8nBadge } from "../../ui/N8nBadge";
import { RangeSlider } from "../../ui/RangeSlider";
import { N8nFeedbackMessage } from "../../N8nFeedbackMessage";
import { N8nBadgeStatus, N8nFeedback, SessionFormState, scrollFieldIntoView, sessionInputClass, sessionLabelClass } from "./sessionFormModel";

interface SessionStartStepProps {
  isActive: boolean;
  form: SessionFormState;
  setForm: React.Dispatch<React.SetStateAction<SessionFormState>>;
  autofilled: boolean;
  existingLocations: string[];
  existingPaymentMethods: string[];
  networks: ChargingNetwork[];
  networkInput: string;
  setNetworkInput: (value: string) => void;
  networkInputRef: React.RefObject<HTMLInputElement | null>;
  quickNetworkObjects: ChargingNetwork[];
  quickCards: string[];
  quickPowerChips: number[];
  onStartTimeChange: (value: string) => void;
  onLocationChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onNetworkInputChange: (label: string) => void;
  onStartBatteryChange: (value: number) => void;
  onRefreshStartBattery: () => void;
  isFetchingStartSessionData: boolean;
  startBatteryBadge: N8nBadgeStatus;
  startBatteryFeedback: N8nFeedback | null;
}

/** Étape 1 du formulaire de session : date, lieu, réseau, carte, borne et batterie de départ. */
export const SessionStartStep: React.FC<SessionStartStepProps> = ({
  isActive,
  form,
  setForm,
  autofilled,
  existingLocations,
  existingPaymentMethods,
  networks,
  networkInput,
  setNetworkInput,
  networkInputRef,
  quickNetworkObjects,
  quickCards,
  quickPowerChips,
  onStartTimeChange,
  onLocationChange,
  onNetworkInputChange,
  onStartBatteryChange,
  onRefreshStartBattery,
  isFetchingStartSessionData,
  startBatteryBadge,
  startBatteryFeedback,
}) => {
  const inputClass = sessionInputClass;
  const labelClass = sessionLabelClass;

  return (
    <div className={`space-y-6 transition-all duration-300 ${isActive ? "opacity-100 translate-x-0" : "opacity-0 -translate-x-full hidden"}`}>
      {/* Date & Time */}
      <div>
        <label htmlFor="session-start" className={labelClass}>
          Date & Heure début
        </label>
        <input
          id="session-start"
          type="datetime-local"
          value={form.startTime}
          onChange={(e) => onStartTimeChange(e.target.value)}
          onFocus={scrollFieldIntoView}
          className={inputClass}
        />
      </div>

      {/* Location */}
      <div className="relative">
        <label htmlFor="session-location" className={labelClass}>
          Lieu
          {autofilled && <span className="ml-2 text-blue-600 animate-pulse text-[10px] bg-blue-50 px-1.5 py-0.5 rounded">Auto-complété</span>}
        </label>
        <div className="relative">
          <MapPin className="absolute left-3 top-3.5 w-5 h-5 text-slate-400 pointer-events-none" />
          <input
            id="session-location"
            type="text"
            list="locs"
            placeholder="Ex: Aire de Mornas..."
            value={form.location}
            onChange={onLocationChange}
            onFocus={scrollFieldIntoView}
            className={`${inputClass} pl-10 pr-10`}
            autoComplete="off"
          />
          {form.location && (
            <button
              type="button"
              onClick={() => setForm({ ...form, location: "" })}
              aria-label="Effacer le lieu"
              className="absolute right-3 top-3.5 text-slate-300 hover:text-slate-500 p-1 rounded-full transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <datalist id="locs">
            {existingLocations.map((l, i) => (
              <option key={i} value={l} />
            ))}
          </datalist>
        </div>
      </div>

      {/* Network & Card Group */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="session-network" className={labelClass}>
            Réseau
          </label>
          <div className="relative">
            <input
              ref={networkInputRef}
              type="text"
              id="session-network"
              list="nets"
              placeholder="Tesla..."
              value={networkInput}
              onChange={(e) => onNetworkInputChange(e.target.value)}
              onFocus={scrollFieldIntoView}
              className={`${inputClass} pr-10`}
            />
            {networkInput && (
              <button
                type="button"
                aria-label="Effacer le réseau"
                onClick={() => {
                  setNetworkInput("");
                  setForm({ ...form, chargingNetworkId: undefined });
                }}
                className="absolute right-2 top-3.5 text-slate-300 hover:text-slate-500 p-1 rounded-full transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          {/* Datalist : affiche "Nom - TYPE PWkW" comme valeur sélectionnable */}
          <datalist id="nets">
            {networks.map((n) => (
              <option key={n.id} value={networkDisplayLabel(n)} />
            ))}
          </datalist>
          {/* Quick Chips : sélectionne le réseau ET stocke chargingNetworkId */}
          <div className="flex flex-wrap gap-1.5 mt-2">
            {quickNetworkObjects.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  setNetworkInput(n.name);
                  setForm((prev) => ({ ...prev, chargingNetworkId: undefined }));
                  requestAnimationFrame(() => {
                    const input = networkInputRef.current;
                    input?.focus();
                    try {
                      input?.showPicker();
                    } catch {
                      // Le focus reste actif si le navigateur ne permet pas d'ouvrir la liste par programmation.
                    }
                  });
                }}
                className="text-[10px] bg-slate-50 border border-slate-200 px-2 py-1 rounded-full text-slate-600 active:bg-blue-100"
              >
                {n.name}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label htmlFor="session-card" className={labelClass}>
            Carte Paiement
          </label>
          <div className="relative">
            <input
              type="text"
              id="session-card"
              list="cards"
              placeholder="Carte..."
              value={form.paymentCard}
              onChange={(e) => setForm({ ...form, paymentCard: e.target.value })}
              onFocus={scrollFieldIntoView}
              className={`${inputClass} pr-10`}
            />
            {form.paymentCard && (
              <button
                type="button"
                onClick={() => setForm({ ...form, paymentCard: "" })}
                aria-label="Effacer la carte"
                className="absolute right-2 top-3.5 text-slate-300 hover:text-slate-500 p-1 rounded-full transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <datalist id="cards">
            {existingPaymentMethods.map((c, i) => (
              <option key={i} value={c} />
            ))}
          </datalist>
          {/* Quick Chips */}
          <div className="flex flex-wrap gap-1.5 mt-2">
            {quickCards.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setForm({ ...form, paymentCard: c })}
                className="text-[10px] bg-slate-50 border border-slate-200 px-2 py-1 rounded-full text-slate-600 active:bg-blue-100"
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Charger Tech */}
      <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
        <label htmlFor="session-power" className={labelClass}>
          Type de borne & Puissance
        </label>
        <div className="flex gap-4 items-center">
          <div className="flex bg-white p-1 rounded-xl border border-slate-200 shadow-sm">
            <button
              type="button"
              onClick={() => setForm({ ...form, chargerType: "AC" })}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${form.chargerType === "AC" ? "bg-blue-600 text-white shadow" : "text-slate-500 hover:bg-slate-50"}`}
            >
              AC
            </button>
            <button
              type="button"
              onClick={() => setForm({ ...form, chargerType: "DC" })}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${form.chargerType === "DC" ? "bg-amber-500 text-white shadow" : "text-slate-500 hover:bg-slate-50"}`}
            >
              DC
            </button>
          </div>
          <div className="relative flex-1">
            <input
              type="number"
              id="session-power"
              placeholder="Puissance"
              value={form.chargerPowerKw}
              onChange={(e) => {
                const value = e.target.value;
                setForm({ ...form, chargerPowerKw: value === "" ? 0 : parseFloat(value) });
              }}
              onFocus={scrollFieldIntoView}
              className={`${inputClass} text-center font-bold`}
            />
            <span className="absolute right-3 top-1 text-slate-400 text-xs font-medium">kW</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 mt-3">
          {quickPowerChips.map((power) => (
            <button
              key={power}
              type="button"
              onClick={() => setForm({ ...form, chargerPowerKw: power })}
              className={`text-[11px] font-semibold px-2.5 py-1.5 rounded-full border transition-all ${
                form.chargerPowerKw === power
                  ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {power} kW
            </button>
          ))}
        </div>
      </div>

      {/* Battery Slider */}
      <div className="pt-2 pb-4">
        <div className="flex justify-end mb-2">
          <button
            type="button"
            onClick={onRefreshStartBattery}
            disabled={isFetchingStartSessionData}
            className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
            title="Rafraîchir la batterie de départ"
          >
            <RefreshCw className={`w-3 h-3 ${isFetchingStartSessionData ? "animate-spin" : ""}`} />
            Rafraîchir
          </button>
        </div>
        <RangeSlider
          label="Batterie Départ"
          labelAccessory={startBatteryBadge ? <N8nBadge status={startBatteryBadge} /> : null}
          value={form.startBatteryPercent}
          onChange={onStartBatteryChange}
          variant="slate"
        />
        {startBatteryFeedback && <N8nFeedbackMessage {...startBatteryFeedback} />}
      </div>
    </div>
  );
};
