
import React from 'react';
import { ChargingNetwork, UserSettings, PricingRule } from '../../types';
import { Calculator, CreditCard, BatteryCharging, BadgeCheck, ExternalLink, Clock, Zap, ArrowRight, MousePointerClick, Hourglass } from 'lucide-react';
import { RangeSlider } from '../ui/RangeSlider';

interface EstimationFormProps {
    networks: ChargingNetwork[];
    settings: UserSettings;
    selectedNetworkId: string;
    onNetworkChange: (id: string) => void;
    currentNetwork?: ChargingNetwork;
    onManageNetwork?: (id: string) => void;
    
    selectedCard: string;
    onCardChange: (card: string) => void;
    availableCards: string[];
    isSubscriptionPrice: boolean;

    startPercent: number;
    endPercent: number;
    onStartChange: (val: number) => void;
    onEndChange: (val: number) => void;

    startTime: string;
    onTimeChange: (val: string) => void;
    hasTimeRules: boolean;
}

export const EstimationForm: React.FC<EstimationFormProps> = ({
    networks, settings, 
    selectedNetworkId, onNetworkChange, currentNetwork, onManageNetwork,
    selectedCard, onCardChange, availableCards, isSubscriptionPrice,
    startPercent, endPercent, onStartChange, onEndChange,
    startTime, onTimeChange, hasTimeRules
}) => {
    
    const batteryCapacity = settings?.battery_capacity_kwh || 60;

    // Helper to generate DETAILED price string
    const getRuleSummary = (rule: PricingRule) => {
        const parts: string[] = [];

        // 1. Gratuité initiale
        if (rule.free_start_minutes && rule.free_start_minutes > 0) {
            parts.push(`Gratuit ${rule.free_start_minutes}min`);
        }

        // 2. Éléments de prix
        rule.elements.forEach(e => {
            const p = e.price;
            if (p > 0) {
                const pStr = p % 1 === 0 ? p.toFixed(0) : p.toFixed(2);
                let suffix = '';

                // Gestion des seuils (ex: "Après 20kWh")
                if (e.threshold_start && e.threshold_start > 0) {
                    if (e.type === 'per_kwh') {
                        suffix = ` (> ${e.threshold_start} kWh)`;
                    } else if (e.type === 'per_minute' || e.type === 'per_hour') {
                        const t = e.threshold_start;
                        const tStr = t >= 60 ? `${Math.floor(t/60)}h${t%60 > 0 ? t%60 : ''}` : `${t}min`;
                        suffix = ` (> ${tStr})`;
                    }
                }

                if (e.type === 'per_kwh') parts.push(`${pStr}€/kWh${suffix}`);
                else if (e.type === 'per_minute') parts.push(`${pStr}€/min${suffix}`);
                else if (e.type === 'per_hour') parts.push(`${pStr}€/h${suffix}`);
                else if (e.type === 'session_fee') parts.push(`${pStr}€ fix`);
            }
        });
        
        return parts.length > 0 ? parts.join(' + ') : (parts.length === 0 && (!rule.free_start_minutes) ? 'Gratuit' : parts.join(' + '));
    };

    const handleRuleClick = (rule: PricingRule) => {
        // 1. Set Time if applicable
        if (rule.time_range) {
            onTimeChange(rule.time_range.start);
        }

        // 2. Set Card if specific card is required and not already selected
        if (rule.payment_methods && rule.payment_methods.length > 0) {
            // Check if current card matches one of the rule's methods
            const currentMatch = rule.payment_methods.includes(selectedCard);
            if (!currentMatch) {
                onCardChange(rule.payment_methods[0]);
            }
        } else if (availableCards.length > 0 && !selectedCard) {
            // If rule is generic but we have cards, usually generic rules apply to "No Card" or "Any Card".
            // Reset card to allow default pricing
            onCardChange('');
        }
    };

    return (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm h-fit">
            <h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2">
                <Calculator className="w-5 h-5 text-blue-600" /> Paramètres
            </h3>
            
            <div className="space-y-8">
                {/* Network Selection */}
                <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">Réseau de recharge</label>
                    <select 
                        value={selectedNetworkId} 
                        onChange={e => onNetworkChange(e.target.value)}
                        className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-700 font-medium"
                    >
                        <option value="">-- Sélectionner un réseau --</option>
                        {networks.map(n => (
                        <option key={n.id} value={n.id}>{n.name} ({n.power_kw} kW)</option>
                        ))}
                    </select>
                    
                    {currentNetwork && (
                        <div className="mt-3">
                            <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-100 flex items-center justify-between text-sm mb-3">
                                <span className="font-bold text-slate-700 flex items-center gap-2">
                                    {currentNetwork.name}
                                    {onManageNetwork && (
                                        <button 
                                            onClick={() => onManageNetwork(currentNetwork.id)}
                                            className="p-1 hover:bg-blue-100 rounded-lg text-blue-600 transition-colors"
                                            title="Modifier les règles tarifaires"
                                        >
                                            <ExternalLink className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </span>
                                <span className={`px-2 py-1 rounded text-xs font-bold ${currentNetwork.charger_type === 'DC' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'}`}>
                                    {currentNetwork.charger_type} {currentNetwork.power_kw} kW
                                </span>
                            </div>

                            {/* RULES LIST (Clickable) */}
                            {currentNetwork.pricing_rules && currentNetwork.pricing_rules.length > 0 ? (
                                <div className="space-y-2">
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider ml-1 flex items-center gap-1">
                                        <MousePointerClick className="w-3 h-3" />
                                        Cliquez pour appliquer un tarif :
                                    </p>
                                    <div className="grid grid-cols-1 gap-2 max-h-[200px] overflow-y-auto pr-1 custom-scrollbar">
                                        {currentNetwork.pricing_rules.map((rule, idx) => (
                                            <button
                                                key={rule.id || idx}
                                                type="button"
                                                onClick={() => handleRuleClick(rule)}
                                                className="group w-full text-left p-2.5 rounded-lg border border-slate-200 hover:border-blue-300 hover:bg-blue-50 transition-all flex flex-col gap-1.5 relative bg-white"
                                            >
                                                {/* Line 1: Conditions (Time) + Arrow + Price */}
                                                <div className="flex justify-between items-start w-full">
                                                    <div className="flex flex-col gap-1 flex-1">
                                                        <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                                                            {rule.time_range ? (
                                                                <span className="flex items-center gap-1 bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded border border-indigo-100 whitespace-nowrap">
                                                                    <Clock className="w-3 h-3" />
                                                                    {rule.time_range.start}-{rule.time_range.end}
                                                                </span>
                                                            ) : (
                                                                <span className="flex items-center gap-1 bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded whitespace-nowrap">24/24</span>
                                                            )}
                                                            <ArrowRight className="w-3 h-3 text-slate-300 group-hover:text-blue-400 shrink-0" />
                                                            <span className="text-emerald-600 leading-tight">{getRuleSummary(rule)}</span>
                                                        </div>
                                                    </div>
                                                </div>
                                                
                                                {/* Line 2: Payment Methods & Badges */}
                                                {(rule.payment_methods?.length > 0 || rule.is_subscription) && (
                                                    <div className="flex flex-wrap gap-1 mt-0.5 pl-0.5">
                                                        {rule.payment_methods?.slice(0,3).map(pm => (
                                                            <span key={pm} className="text-[9px] text-slate-500 bg-slate-50 px-1 py-0.5 rounded border border-slate-100 flex items-center gap-1">
                                                                <CreditCard className="w-2.5 h-2.5" /> {pm}
                                                            </span>
                                                        ))}
                                                        {rule.payment_methods?.length > 3 && <span className="text-[9px] text-slate-400">...</span>}
                                                        {rule.is_subscription && (
                                                            <span className="text-[9px] text-purple-600 bg-purple-50 px-1 py-0.5 rounded border border-purple-100 font-bold flex items-center gap-1">
                                                                <BadgeCheck className="w-2.5 h-2.5" /> Abonnement
                                                            </span>
                                                        )}
                                                    </div>
                                                )}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            ) : (
                                <div className="text-xs text-slate-400 italic text-center p-2 border border-dashed border-slate-200 rounded-lg">
                                    Aucune règle définie (0€)
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Payment Card Selection */}
                <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2 flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-slate-400" />
                        Carte / Abonnement
                    </label>
                    <div className="relative">
                        <select 
                            value={selectedCard}
                            onChange={e => onCardChange(e.target.value)}
                            className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-700 font-medium appearance-none"
                        >
                            <option value="">(Aucune / Défaut)</option>
                            {/* Force render selected card if not in available options (imported from history) */}
                            {selectedCard && !availableCards.includes(selectedCard) && (
                                <option value={selectedCard}>{selectedCard}</option>
                            )}
                            {availableCards.map(c => (
                                <option key={c} value={c}>{c}</option>
                            ))}
                        </select>
                        <div className="absolute inset-y-0 right-0 flex items-center px-3 pointer-events-none text-slate-500">
                            <svg className="w-4 h-4 fill-current" viewBox="0 0 20 20"><path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" fillRule="evenodd"></path></svg>
                        </div>
                    </div>
                    <div className="flex items-center justify-between mt-1">
                        <p className="text-[10px] text-slate-400 ml-1">
                            Sélectionnez une carte pour voir si un tarif préférentiel s'applique.
                            {availableCards.length === 0 && selectedNetworkId && " (Aucune carte configurée sur ce réseau)"}
                        </p>
                        {isSubscriptionPrice && (
                            <span className="text-[10px] bg-purple-100 text-purple-700 border border-purple-200 px-1.5 py-0.5 rounded font-bold animate-in fade-in flex items-center gap-1">
                                <BadgeCheck className="w-3 h-3" /> Tarif Abonnement
                            </span>
                        )}
                    </div>
                </div>

                {/* Battery Controls Section */}
                <div>
                    <div className="flex justify-between items-center mb-4">
                        <div className="flex items-center gap-2">
                            <label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                                <BatteryCharging className="w-4 h-4 text-emerald-600" />
                                Charge de la batterie
                            </label>
                            <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">
                                +{endPercent - startPercent}%
                            </span>
                        </div>
                        <span className="text-xs font-bold text-slate-400 bg-slate-100 px-2 py-1 rounded hidden sm:inline-block">
                            Capacité: {batteryCapacity} kWh
                        </span>
                    </div>

                    {/* Steppers Control using the reusable RangeSlider */}
                    <div className="grid grid-cols-2 gap-4 md:gap-8">
                        <RangeSlider 
                            label="Départ"
                            value={startPercent}
                            onChange={onStartChange}
                            variant="slate"
                        />
                        <RangeSlider 
                            label="Cible"
                            value={endPercent}
                            onChange={onEndChange}
                            variant="emerald"
                        />
                    </div>
                </div>

                {/* Time Slot Input (Conditionally Visible) */}
                {hasTimeRules && (
                    <div className="animate-in fade-in slide-in-from-top-4">
                        <label className="block text-sm font-medium text-slate-700 mb-2">Heure de début de charge</label>
                        <input 
                            type="time" 
                            value={startTime}
                            onChange={(e) => onTimeChange(e.target.value)}
                            className="w-full p-4 text-xl font-bold bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-center text-slate-900 shadow-sm"
                        />
                        <div className="text-xs text-slate-500 mt-2 text-center">
                            Ce réseau applique des tarifs différents selon l'heure.
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
