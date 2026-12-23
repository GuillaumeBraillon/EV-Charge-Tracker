import React from "react";
import { UserSettings } from "../../types";
import { numberInputValue } from "../../services/format";
import { FUEL_TYPES } from "../../services/fuelService";
import { Fuel, ExternalLink, Info } from "lucide-react";

const InfoBox = ({ children }: { children?: React.ReactNode }) => (
  <div className="mt-1.5 flex gap-2 items-start text-[11px] text-slate-500 bg-slate-50 p-2 rounded border border-slate-100 leading-snug">
    <Info className="w-3.5 h-3.5 text-blue-500 mt-0.5 shrink-0" />
    <div className="opacity-90">{children}</div>
  </div>
);

interface ThermalSettingsSectionProps {
  settings: UserSettings;
  onUpdate: (field: keyof UserSettings, value: number) => void;
}

export const ThermalSettingsSection: React.FC<ThermalSettingsSectionProps> = ({ settings, onUpdate }) => {
  const inputClass = "w-full p-1.5 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-slate-700 text-xs";
  const labelClass = "block text-[10px] font-bold text-slate-500 mb-0.5 ml-1 uppercase tracking-wide";
  const sectionClass = "bg-white rounded-2xl shadow-sm border border-slate-200 p-3";

  return (
    <div className={sectionClass}>
      <div className="flex items-center gap-2 mb-2 border-b border-slate-100 pb-2">
        <div className="bg-amber-100 p-1 rounded-lg text-amber-600">
          <Fuel className="w-4 h-4" />
        </div>
        <h3 className="text-sm font-bold text-slate-800">Comparatif Thermique & Historique</h3>
      </div>
      <div className="bg-amber-50/50 p-2 rounded-xl border border-amber-100">
        <div className="space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
            <div>
              <div className="flex justify-between items-center mb-0.5">
                <label htmlFor="ref-thermal-consumption" className={labelClass}>
                  Conso. Thermique (L/100)
                </label>
                <a
                  href="https://www.fiches-auto.fr/consommation"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[9px] text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1 transition-colors"
                  title="Consulter les moyennes sur fiches-auto.fr"
                >
                  <ExternalLink className="w-3 h-3" />
                  Info
                </a>
              </div>
              <input
                id="ref-thermal-consumption"
                type="number"
                step="0.1"
                value={numberInputValue(settings.refConsumptionL100km)}
                onChange={(e) => onUpdate("refConsumptionL100km", parseFloat(e.target.value))}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="ref-ev-consumption" className={labelClass}>
                Conso. EV Réf. (kWh/100)
              </label>
              <input
                id="ref-ev-consumption"
                type="number"
                step="0.1"
                value={numberInputValue(settings.refEvConsumptionKwh100km)}
                onChange={(e) => onUpdate("refEvConsumptionKwh100km", parseFloat(e.target.value))}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="fuel-type" className={labelClass}>
                Type de Carburant
              </label>
              <select id="fuel-type" value={settings.fuelTypeId || 1} onChange={(e) => onUpdate("fuelTypeId", parseInt(e.target.value))} className={inputClass}>
                {FUEL_TYPES.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ref-fuel-price" className={labelClass}>
                Prix Référence Actuel (€/L)
              </label>
              <input
                id="ref-fuel-price"
                type="number"
                step="0.001"
                value={numberInputValue(settings.refFuelPrice)}
                onChange={(e) => onUpdate("refFuelPrice", parseFloat(e.target.value))}
                className={inputClass}
              />
              <div className="mt-0.5 text-[9px] text-slate-400">Prix par défaut si l'historique officiel est manquant.</div>
            </div>
          </div>
          <InfoBox>Sert à estimer l'autonomie gagnée lors d'une recharge pour calculer l'économie réalisée (Energy-based).</InfoBox>
        </div>
      </div>
    </div>
  );
};
