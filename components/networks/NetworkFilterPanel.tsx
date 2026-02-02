
import React from 'react';

interface NetworkFilterPanelProps {
    filters: { name?: string, charger_type?: 'AC'|'DC', power_kw?: number };
    onUpdate: (key: string, value: any) => void;
    onClose: () => void;
    onClear: () => void;
    uniqueNames: string[];
    uniquePowers: number[];
    resultCount: number;
    hasActiveFilters: boolean;
}

export const NetworkFilterPanel: React.FC<NetworkFilterPanelProps> = ({
    filters, onUpdate, onClose, onClear, uniqueNames, uniquePowers, resultCount, hasActiveFilters
}) => {
    return (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm animate-in slide-in-from-top-2">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">Réseau</label>
                    <select 
                        value={filters.name || ''}
                        onChange={(e) => onUpdate('name', e.target.value)}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 text-slate-700"
                    >
                        <option value="">Tous les réseaux</option>
                        {uniqueNames.map(n => <option key={n} value={n}>{n}</option>)}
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
                    {resultCount} résultats trouvés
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
