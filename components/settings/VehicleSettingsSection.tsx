import React from "react";
import { UserSettings } from "../../types";
import { Car, ExternalLink, Settings2, AlertTriangle, HelpCircle, Activity } from "lucide-react";

interface VehicleSettingsSectionProps {
  settings: UserSettings;
  onUpdate: (field: keyof UserSettings, value: number) => void;
  onCalibrationRequest: () => void;
  isCalibrating: boolean;
}

export const VehicleSettingsSection: React.FC<VehicleSettingsSectionProps> = ({ settings, onUpdate, onCalibrationRequest, isCalibrating }) => {
  const inputClass = "w-full p-2 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-slate-700 text-sm";
  const labelClass = "block text-[11px] font-bold text-slate-500 mb-1 ml-1 uppercase tracking-wide";
  const sectionClass = "bg-white rounded-2xl shadow-sm border border-slate-200 p-5";

  return (
    <div className={sectionClass}>
      <div className="flex items-center justify-between mb-5 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-3">
          <div className="bg-slate-100 p-1.5 rounded-lg text-slate-600">
            <Car className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-800">Véhicule & Calibration</h3>
        </div>

        {/* BOUTON RECALIBRATION */}
        <button
          type="button"
          onClick={onCalibrationRequest}
          disabled={isCalibrating}
          className="text-xs font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg border border-indigo-100 flex items-center gap-2 transition-colors"
        >
          <Activity className={`w-3.5 h-3.5 ${isCalibrating ? "animate-spin" : ""}`} />
          {isCalibrating ? "Calcul..." : "Recalibrer Réseaux"}
        </button>
      </div>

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

      <div className="space-y-6">
        {/* PRIMARY SPECS */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Battery Capacity */}
          <div className="md:col-span-1">
            <label className={labelClass}>Capacité Batterie (Nette)</label>
            <div className="relative">
              <input
                type="number"
                step="0.1"
                value={settings.battery_capacity_kwh}
                onChange={(e) => onUpdate("battery_capacity_kwh", parseFloat(e.target.value))}
                className={`${inputClass} font-bold text-lg`}
              />
              <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-bold">kWh</span>
            </div>
            <div className="mt-1.5 text-[10px] text-slate-400 leading-tight">Valeur "Useable Capacity" sur EV-Database (ex: 62.1 pour MGS5).</div>
          </div>

          {/* Vehicle Hardware Limits */}
          <div className="md:col-span-2 grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Puissance Max AC</label>
              <div className="relative">
                <input
                  type="number"
                  step="1"
                  value={settings.vehicle_max_ac_power_kw}
                  onChange={(e) => onUpdate("vehicle_max_ac_power_kw", parseFloat(e.target.value))}
                  className={inputClass}
                />
                <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-bold">kW</span>
              </div>
              <div className="mt-1.5 text-[10px] text-slate-400 leading-tight">Charge lente (Type 2).</div>
            </div>
            <div>
              <label className={labelClass}>Puissance Max DC</label>
              <div className="relative">
                <input
                  type="number"
                  step="1"
                  value={settings.vehicle_max_dc_power_kw}
                  onChange={(e) => onUpdate("vehicle_max_dc_power_kw", parseFloat(e.target.value))}
                  className={inputClass}
                />
                <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-bold">kW</span>
              </div>
              <div className="mt-1.5 text-[10px] text-slate-400 leading-tight">Charge rapide (CCS).</div>
            </div>
          </div>
        </div>

        {/* ADVANCED / FALLBACK SECTION */}
        <div className="bg-slate-50 rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 mb-3">
            <Settings2 className="w-4 h-4 text-slate-500" />
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide">Paramètres Avancés (Valeurs par défaut)</h4>
          </div>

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

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className={labelClass}>Perte AC (Coeff.)</label>
              <input
                type="number"
                step="0.01"
                value={settings.ac_loss_factor}
                onChange={(e) => onUpdate("ac_loss_factor", parseFloat(e.target.value))}
                className={`${inputClass} text-slate-500`}
              />
            </div>
            <div>
              <label className={labelClass}>Perte DC (Coeff.)</label>
              <input
                type="number"
                step="0.01"
                value={settings.dc_loss_factor}
                onChange={(e) => onUpdate("dc_loss_factor", parseFloat(e.target.value))}
                className={`${inputClass} text-slate-500`}
              />
            </div>
            <div>
              <label className={labelClass}>Overhead (min)</label>
              <input
                type="number"
                value={settings.session_fixed_overhead_min}
                onChange={(e) => onUpdate("session_fixed_overhead_min", parseFloat(e.target.value))}
                className={`${inputClass} text-slate-500`}
              />
            </div>
            <div>
              <label className={labelClass}>Seuil Ralent. (%)</label>
              <input
                type="number"
                value={settings.ramp_down_threshold_pct}
                onChange={(e) => onUpdate("ramp_down_threshold_pct", parseFloat(e.target.value))}
                className={`${inputClass} text-slate-500`}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
