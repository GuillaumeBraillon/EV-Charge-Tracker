import React from "react";
import { CreditCard, MessageSquare, RefreshCw, Zap } from "lucide-react";
import { N8nBadge } from "../../ui/N8nBadge";
import { RangeSlider } from "../../ui/RangeSlider";
import { N8nFeedbackMessage } from "../../N8nFeedbackMessage";
import { N8nBadgeStatus, N8nFeedback, SessionFormState, scrollFieldIntoView, sessionInputClass, sessionLabelClass } from "./sessionFormModel";

interface SessionEndStepProps {
  isActive: boolean;
  form: SessionFormState;
  setForm: React.Dispatch<React.SetStateAction<SessionFormState>>;
  onEndBatteryChange: (value: number) => void;
  onRefreshEndBattery: () => void;
  isFetchingEndSessionData: boolean;
  endBatteryBadge: N8nBadgeStatus;
  endBatteryFeedback: N8nFeedback | null;
  onVehicleKmChange: (value: string) => void;
  onRefreshVehicleKm: () => void;
  isFetchingStartSessionData: boolean;
  vehicleKmBadge: N8nBadgeStatus;
  vehicleKmFeedback: N8nFeedback | null;
}

/** Étape 2 du formulaire de session : batterie de fin, énergie, coût, durée, kilométrage et remarque. */
export const SessionEndStep: React.FC<SessionEndStepProps> = ({
  isActive,
  form,
  setForm,
  onEndBatteryChange,
  onRefreshEndBattery,
  isFetchingEndSessionData,
  endBatteryBadge,
  endBatteryFeedback,
  onVehicleKmChange,
  onRefreshVehicleKm,
  isFetchingStartSessionData,
  vehicleKmBadge,
  vehicleKmFeedback,
}) => {
  const inputClass = sessionInputClass;
  const labelClass = sessionLabelClass;

  return (
    <div className={`space-y-6 transition-all duration-300 ${isActive ? "opacity-100 translate-x-0" : "opacity-0 translate-x-full hidden"}`}>
      {/* Battery Slider End */}
      <div className="pt-2 pb-6">
        <div className="flex justify-end mb-2">
          <button
            type="button"
            onClick={onRefreshEndBattery}
            disabled={isFetchingEndSessionData}
            className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
            title="Rafraîchir la batterie de fin"
          >
            <RefreshCw className={`w-3 h-3 ${isFetchingEndSessionData ? "animate-spin" : ""}`} />
            Rafraîchir
          </button>
        </div>
        <RangeSlider
          label="Batterie Fin"
          labelAccessory={endBatteryBadge ? <N8nBadge status={endBatteryBadge} /> : null}
          value={form.endBatteryPercent}
          min={Math.min(100, form.startBatteryPercent + 1)} // La batterie de fin est toujours supérieure au départ
          onChange={onEndBatteryChange}
          variant="emerald"
        />
        {endBatteryFeedback && <N8nFeedbackMessage {...endBatteryFeedback} />}
      </div>

      {/* Grid Inputs */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="session-kwh" className={labelClass}>
            Énergie
          </label>
          <div className="relative">
            <Zap className="absolute left-3 top-3.5 w-5 h-5 text-amber-500" />
            <input
              type="number"
              id="session-kwh"
              step="any"
              min="0"
              placeholder="0"
              value={form.kwhRecharged}
              onChange={(e) => {
                setForm({ ...form, kwhRecharged: e.target.value });
              }}
              onFocus={scrollFieldIntoView}
              className={`${inputClass} pl-10`}
            />
            <span className="absolute right-3 top-1 text-slate-400 text-xs font-bold">kWh</span>
          </div>
        </div>
        <div>
          <label htmlFor="session-cost" className={labelClass}>
            Coût
          </label>
          <div className="relative">
            <CreditCard className="absolute left-3 top-3.5 w-5 h-5 text-slate-400" />
            <input
              type="number"
              id="session-cost"
              step="0.01"
              min="0"
              placeholder="0.00"
              value={form.sessionCostEur}
              onChange={(e) => setForm({ ...form, sessionCostEur: e.target.value })}
              onFocus={scrollFieldIntoView}
              className={`${inputClass} pl-10`}
            />
            <span className="absolute right-3 top-1 text-slate-400 text-xs font-bold">€</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="session-duration" className={labelClass}>
            Durée (min)
          </label>
          <input
            type="number"
            id="session-duration"
            min="1"
            placeholder="min"
            value={form.sessionDurationMin}
            onChange={(e) => {
              setForm({ ...form, sessionDurationMin: e.target.value });
            }}
            onFocus={scrollFieldIntoView}
            className={inputClass}
          />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1.5 ml-1">
            <label htmlFor="session-km" className={labelClass + " mb-0 ml-0"}>
              Kilométrage
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onRefreshVehicleKm}
                disabled={isFetchingStartSessionData}
                className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
                title="Rafraîchir le kilométrage"
              >
                <RefreshCw className={`w-3 h-3 ${isFetchingStartSessionData ? "animate-spin" : ""}`} />
                Rafraîchir
              </button>
              {vehicleKmBadge ? <N8nBadge status={vehicleKmBadge} /> : null}
            </div>
          </div>

          <input
            type="number"
            id="session-km"
            min="1"
            placeholder="Total"
            value={form.vehicleTotalKm}
            onChange={(e) => onVehicleKmChange(e.target.value)}
            onFocus={scrollFieldIntoView}
            className={inputClass}
          />
          {vehicleKmFeedback && <N8nFeedbackMessage {...vehicleKmFeedback} />}
        </div>
      </div>

      {/* Remarks */}
      <div>
        <label htmlFor="session-remarks" className={labelClass}>
          Remarque
        </label>
        <div className="relative">
          <MessageSquare className="absolute left-3 top-3.5 w-5 h-5 text-slate-300" />
          <textarea
            id="session-remarks"
            rows={2}
            value={form.remarks}
            onChange={(e) => setForm({ ...form, remarks: e.target.value })}
            onFocus={scrollFieldIntoView}
            className={`${inputClass} pl-10 resize-none`}
            placeholder="..."
          />
        </div>
      </div>
    </div>
  );
};
