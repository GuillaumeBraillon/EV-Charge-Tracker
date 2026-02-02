
import React from 'react';
import { CreditCard, Filter, X } from 'lucide-react';
import { SessionFilters } from '../../App';

interface SessionFilterPanelProps {
    filters: SessionFilters;
    onUpdate: (key: keyof SessionFilters, value: any) => void;
    onClear: () => void;
    onClose: () => void;
    uniqueNetworks: string[];
    uniquePaymentMethods: string[];
    uniquePowers: number[];
    hasActiveFilters: boolean;
    resultCount: number;
}

export const SessionFilterPanel: React.FC<SessionFilterPanelProps> = ({
    filters, onUpdate, onClear, onClose, 
    uniqueNetworks, uniquePaymentMethods, uniquePowers, 
    hasActiveFilters, resultCount
}) => {
    return (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm animate-in slide-in-from-top-2">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">Réseau</label>
                    <select 
                    value={filters.network || ''}
                    onChange={(e) => onUpdate('network', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 text-slate-700"
                    >
                        <option value="">Tous les réseaux</option>
                        {uniqueNetworks.map(n => <option key={n} value={n}>{n}</option>)}
                    </select>
                </div>
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">Moyen de paiement</label>
                    <select 
                    value={filters.payment_card || ''}
                    onChange={(e) => onUpdate('payment_card', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 text-slate-700"
                    >
                        <option value="">Tous</option>
                        {uniquePaymentMethods.map(p => <option key={p} value={p}>{p}</option>)}
                    </select>
                </div>
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">Type de charge</label>
                    <select 
                    value={filters.charger_type || ''}
                    onChange={(e) => onUpdate('charger_type', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 text-slate-700"
                    >
                        <option value="">Tous</option>
                        <option value="AC">AC (Lent)</option>
                        <option value="DC">DC (Rapide)</option>
                    </select>
                </div>
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">Puissance (kW)</label>
                    <select 
                    value={filters.power_kw || ''}
                    onChange={(e) => onUpdate('power_kw', e.target.value ? Number(e.target.value) : '')}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 text-slate-700"
                    >
                        <option value="">Toutes puissances</option>
                        {uniquePowers.map(p => <option key={p} value={p}>{p} kW</option>)}
                    </select>
                </div>
            </div>
            <div className="flex justify-between items-center mt-4 pt-4 border-t border-slate-100">
                <span className="text-xs text-slate-400">
                    Critères actifs : {Object.keys(filters).length}
                </span>
                <div className="flex gap-2">
                    {hasActiveFilters && (
                        <button 
                        onClick={onClear}
                        className="px-3 py-1.5 text-xs font-semibold text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                        >
                            Réinitialiser
                        </button>
                    )}
                    <button 
                    onClick={onClose}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
                    >
                        Fermer
                    </button>
                </div>
            </div>
        </div>
    );
};

export const SessionActiveFiltersSummary: React.FC<{ filters: SessionFilters, onClear: () => void }> = ({ filters, onClear }) => (
    <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 flex items-center justify-between animate-in zoom-in-95">
        <div className="flex items-center gap-3">
            <div className="bg-blue-100 p-1.5 rounded-lg text-blue-600">
                <Filter className="w-4 h-4" />
            </div>
            <div className="flex flex-wrap gap-2">
                {filters.network && (
                    <span className="text-xs px-2 py-0.5 bg-white border border-blue-200 rounded text-blue-700 font-medium">
                        {filters.network}
                    </span>
                )}
                {filters.payment_card && (
                    <span className="text-xs px-2 py-0.5 bg-white border border-blue-200 rounded text-blue-700 font-medium flex items-center gap-1">
                        <CreditCard className="w-3 h-3" />
                        {filters.payment_card}
                    </span>
                )}
                {filters.charger_type && (
                    <span className="text-xs px-2 py-0.5 bg-white border border-blue-200 rounded text-blue-700 font-medium">
                        {filters.charger_type}
                    </span>
                )}
                {filters.power_kw && (
                    <span className="text-xs px-2 py-0.5 bg-white border border-blue-200 rounded text-blue-700 font-medium">
                        {filters.power_kw} kW
                    </span>
                )}
            </div>
        </div>
        <button 
            onClick={onClear}
            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
            title="Tout effacer"
        >
            <X className="w-4 h-4" />
        </button>
    </div>
);
