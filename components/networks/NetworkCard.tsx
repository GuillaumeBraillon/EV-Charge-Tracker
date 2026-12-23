import React from "react";
import { ChargingNetwork } from "../../types";
import { Copy, Trash2, Banknote, Clock, CreditCard } from "lucide-react";

interface NetworkCardProps {
  network: ChargingNetwork;
  onClick: () => void;
  onDuplicate: (e: React.MouseEvent) => void;
  onDelete: (e: React.MouseEvent) => void;
}

export const NetworkCard: React.FC<NetworkCardProps> = ({ network, onClick, onDuplicate, onDelete }) => {
  return (
    <div
      onClick={onClick}
      className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 relative group active:scale-[0.98] transition-all hover:shadow-md cursor-pointer flex flex-col"
      style={{ borderLeft: `4px solid ${network.color || "#cbd5e1"}` }}
    >
      {/* Actions Absolute */}
      <div className="absolute top-4 right-4 flex gap-1 z-10 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
        <button
          onClick={onDuplicate}
          className="p-1.5 text-slate-400 hover:text-indigo-600 bg-slate-50 hover:bg-indigo-50 rounded-lg transition-colors"
          title="Dupliquer"
        >
          <Copy className="w-4 h-4" />
        </button>
        <button
          onClick={onDelete}
          className="p-1.5 text-slate-400 hover:text-red-600 bg-slate-50 hover:bg-red-50 rounded-lg transition-colors"
          title="Supprimer"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      <div className="mb-3 pr-16">
        <h3 className="font-bold text-slate-900 truncate text-lg">
          <button type="button" className="max-w-full truncate text-left">
            {network.name}
          </button>
        </h3>
        <div className="flex items-center gap-2 mt-1">
          <span
            className={`px-2 py-0.5 rounded text-xs font-bold ${network.chargerType === "DC" ? "bg-amber-100 text-amber-700" : "bg-blue-100 text-blue-700"}`}
          >
            {network.chargerType}
          </span>
          <span className="text-sm text-slate-500 font-medium">{network.powerKw} kW</span>
        </div>
      </div>

      <div className="flex-1 space-y-3">
        <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
          <p className="text-[10px] uppercase font-bold text-slate-400 mb-2 flex items-center justify-between">
            Règles Tarifaires
            <Banknote className="w-3 h-3" />
          </p>

          {!network.pricingRules || network.pricingRules.length === 0 ? (
            <div className="text-xs text-slate-400 italic">Gratuit ou Non défini</div>
          ) : (
            <div className="space-y-1.5">
              {network.pricingRules.map((rule, idx) => {
                const kwhPrice = rule.elements.find((e) => e.type === "per_kwh")?.price;
                const minPrice = rule.elements.find((e) => e.type === "per_minute")?.price;
                const sessionFee = rule.elements.find((e) => e.type === "session_fee")?.price;
                const paymentLabel = rule.paymentMethods?.length ? rule.paymentMethods.join(", ") : undefined;

                return (
                  <div key={idx} className="flex justify-between items-center gap-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Clock className="w-3 h-3 shrink-0 text-slate-400" />
                        <span className="text-slate-600 truncate" title={rule.timeRange ? `${rule.timeRange.start}-${rule.timeRange.end}` : "24/24"}>
                          {rule.timeRange ? `${rule.timeRange.start}-${rule.timeRange.end}` : "24/24"}
                        </span>
                      </div>
                      {paymentLabel && (
                        <div className="flex min-w-0 items-center gap-1.5">
                          <CreditCard className="w-3 h-3 shrink-0 text-slate-400" />
                          <span className="text-slate-500 truncate" title={paymentLabel}>
                            {paymentLabel}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="shrink-0 font-bold text-slate-700 flex gap-1">
                      {kwhPrice !== undefined && <span>{kwhPrice.toFixed(2)}€/kWh</span>}
                      {minPrice !== undefined && <span>{minPrice.toFixed(2)}€/min</span>}
                      {kwhPrice === undefined && minPrice === undefined && sessionFee === undefined && <span className="text-slate-400 font-normal">0€</span>}
                      {sessionFee && <span className="text-[10px] text-slate-400 font-normal self-end mb-0.5 ml-0.5">(+{sessionFee}€)</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 text-sm pt-1">
          <div>
            <p className="text-[10px] uppercase font-bold text-slate-400 mb-0.5">Fiabilité</p>
            <div className="flex items-center gap-1.5">
              <div
                className={`w-2 h-2 rounded-full ${network.sampleCount > 5 ? "bg-emerald-500" : network.sampleCount > 0 ? "bg-amber-400" : "bg-slate-300"}`}
              ></div>
              <span className="text-slate-700 font-medium">
                {network.sampleCount} <span className="text-[10px] font-normal text-slate-400">sess.</span>
              </span>
            </div>
          </div>
          <div>
            <p className="text-[10px] uppercase font-bold text-slate-400 mb-0.5">Coût Moy.</p>
            <div className="font-bold text-slate-900">{network.averageCostPerKwh ? `${network.averageCostPerKwh.toFixed(2)} €/kWh` : "-"}</div>
          </div>
        </div>
      </div>
    </div>
  );
};
