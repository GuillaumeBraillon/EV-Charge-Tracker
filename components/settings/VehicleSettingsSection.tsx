import React from "react";
import { UserSettings } from "../../types";
import { numberInputValue } from "../../services/format";
import { Car, ExternalLink, Settings2, AlertTriangle, HelpCircle, ChevronDown, ChevronUp } from "lucide-react";

interface VehicleSettingsSectionProps {
  settings: UserSettings;
  onUpdate: (field: keyof UserSettings, value: number) => void;
}

export const VehicleSettingsSection: React.FC<VehicleSettingsSectionProps> = ({ settings, onUpdate }) => {
  const inputClass = "w-full p-2 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-slate-700 text-sm";
  const labelClass = "block text-[11px] font-bold text-slate-500 mb-1 ml-1 uppercase tracking-wide";
  const sectionClass = "bg-white rounded-2xl shadow-sm border border-slate-200 p-5";
  const [isAdvancedOpen, setIsAdvancedOpen] = React.useState(false);

  return (
    <div className={sectionClass}>
      <div className="flex items-center gap-3 mb-5 border-b border-slate-100 pb-3">
        <div className="bg-slate-100 p-1.5 rounded-lg text-slate-600">
          <Car className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-base font-bold text-slate-800">Véhicule & Calibration</h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Courbe globale AC: {settings.chargingCurveAc.length} points · Courbe globale DC: {settings.chargingCurveDc.length} points
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="md:col-span-1">
          {/* GUIDE EV-DATABASE */}
          <div className="mb-6 bg-indigo-50 border border-indigo-100 rounded-xl p-4">
            <h4 className="text-sm font-bold text-indigo-900 flex items-center gap-2 mb-3">
              <HelpCircle className="w-4 h-4 text-indigo-600" />
              Où trouver les données techniques ?
            </h4>
            <div className="text-xs text-indigo-800 space-y-2 leading-relaxed">
              <p>Pour obtenir des valeurs précises, nous recommandons le site de référence :</p>
              <a
                href="https://ev-database.org/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-bold text-indigo-700 underline hover:text-indigo-900 mb-2"
              >
                <ExternalLink className="w-3 h-3" /> Accéder à ev-database.org
              </a>
              <ol className="list-decimal pl-4 space-y-1.5 marker:font-bold marker:text-indigo-400">
                <li>
                  Recherchez votre véhicule (ex: <em>MGS5</em>).
                </li>
                <li>
                  Dans la catégorie <strong>Battery</strong>, notez la valeur <strong>Useable Capacity</strong> (Capacité Utile) et non "Nominal".
                </li>
                <li>
                  Cliquez sur <em>"Click here for all charging information"</em> en bas de la section Battery.
                </li>
                <li>
                  Relevez le <strong>Max. Power</strong> (Type 2) pour la puissance AC.
                </li>
                <li>
                  Relevez le <strong>Max. Power</strong> (CCS Combo 2) pour la puissance DC.
                </li>
              </ol>
            </div>
          </div>
        </div>

        <div className="md:col-span-1">
          {/* PRIMARY SPECS */}
          <div className="grid grid-cols-1 gap-6">
            {/* Battery Capacity */}
            <div>
              <label htmlFor="batteryCapacityKwh" className={labelClass}>
                Capacité Batterie (Nette)
              </label>
              <div className="relative">
                <input
                  id="batteryCapacityKwh"
                  name="batteryCapacityKwh"
                  type="number"
                  step="0.1"
                  value={numberInputValue(settings.batteryCapacityKwh)}
                  onChange={(e) => onUpdate("batteryCapacityKwh", parseFloat(e.target.value))}
                  className={inputClass}
                />
                <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-bold">kWh</span>
              </div>
              <div className="mt-1.5 text-[10px] text-slate-400 leading-tight">Valeur "Useable Capacity" sur EV-Database (ex: 62.1 pour MGS5).</div>
            </div>
            {/* Vehicle Hardware Limits */}
            <div>
              <label htmlFor="vehicleMaxAcPowerKw" className={labelClass}>
                Puissance Max AC
              </label>
              <div className="relative">
                <input
                  id="vehicleMaxAcPowerKw"
                  name="vehicleMaxAcPowerKw"
                  type="number"
                  step="1"
                  value={numberInputValue(settings.vehicleMaxAcPowerKw)}
                  onChange={(e) => onUpdate("vehicleMaxAcPowerKw", parseFloat(e.target.value))}
                  className={inputClass}
                />
                <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-bold">kW</span>
              </div>
              <div className="mt-1.5 text-[10px] text-slate-400 leading-tight">Charge lente (Type 2).</div>
            </div>
            <div>
              <label htmlFor="vehicleMaxDcPowerKw" className={labelClass}>
                Puissance Max DC
              </label>
              <div className="relative">
                <input
                  id="vehicleMaxDcPowerKw"
                  name="vehicleMaxDcPowerKw"
                  type="number"
                  step="1"
                  value={numberInputValue(settings.vehicleMaxDcPowerKw)}
                  onChange={(e) => onUpdate("vehicleMaxDcPowerKw", parseFloat(e.target.value))}
                  className={inputClass}
                />
                <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-bold">kW</span>
              </div>
              <div className="mt-1.5 text-[10px] text-slate-400 leading-tight">Charge rapide (CCS).</div>
            </div>
          </div>
        </div>
      </div>
      {/* ADVANCED / FALLBACK SECTION (collapsible) */}
      <div className="bg-slate-50 rounded-xl border border-slate-200">
        <div className="p-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings2 className="w-4 h-4 text-slate-500" />
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide">Paramètres Avancés (Valeurs par défaut)</h4>
          </div>
          <button
            name="toggle_advanced"
            type="button"
            onClick={() => setIsAdvancedOpen((s) => !s)}
            aria-expanded={isAdvancedOpen}
            className="p-2 rounded hover:bg-slate-100 transition-colors"
            title={isAdvancedOpen ? "Réduire" : "Afficher"}
          >
            {isAdvancedOpen ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
          </button>
        </div>

        {isAdvancedOpen && (
          <div className="p-4 border-t border-slate-100">
            <div className="mb-4 text-[11px] text-slate-500 leading-relaxed bg-white p-3 rounded-lg border border-slate-100 flex gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div>
                Ces valeurs sont utilisées <strong>uniquement</strong> pour simuler le coût sur des réseaux inconnus ou sans historique.
                <br />
                <span className="opacity-75">
                  Dès que vous avez enregistré des sessions réelles, l'application calcule automatiquement l'efficacité spécifique de chaque réseau. Il est
                  recommandé de ne pas modifier ces valeurs.
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
              <div>
                <label htmlFor="acLossFactor" className={labelClass}>
                  Perte AC (Coeff.)
                </label>
                <input
                  id="acLossFactor"
                  name="acLossFactor"
                  type="number"
                  step="0.01"
                  value={numberInputValue(settings.acLossFactor)}
                  onChange={(e) => onUpdate("acLossFactor", parseFloat(e.target.value))}
                  className={`${inputClass} text-slate-500`}
                />
              </div>
              <div>
                <label htmlFor="dcLossFactor" className={labelClass}>
                  Perte DC (Coeff.)
                </label>
                <input
                  id="dcLossFactor"
                  name="dcLossFactor"
                  type="number"
                  step="0.01"
                  value={numberInputValue(settings.dcLossFactor)}
                  onChange={(e) => onUpdate("dcLossFactor", parseFloat(e.target.value))}
                  className={`${inputClass} text-slate-500`}
                />
              </div>
              <div>
                <label htmlFor="sessionFixedOverheadMin" className={labelClass}>
                  Overhead (min)
                </label>
                <input
                  id="sessionFixedOverheadMin"
                  name="sessionFixedOverheadMin"
                  type="number"
                  value={numberInputValue(settings.sessionFixedOverheadMin)}
                  onChange={(e) => onUpdate("sessionFixedOverheadMin", parseFloat(e.target.value))}
                  className={`${inputClass} text-slate-500`}
                />
              </div>
              <div>
                <label htmlFor="rampDownThresholdPct" className={labelClass}>
                  Seuil Ralent. (%)
                </label>
                <input
                  id="rampDownThresholdPct"
                  name="rampDownThresholdPct"
                  type="number"
                  value={numberInputValue(settings.rampDownThresholdPct)}
                  onChange={(e) => onUpdate("rampDownThresholdPct", parseFloat(e.target.value))}
                  className={`${inputClass} text-slate-500`}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
