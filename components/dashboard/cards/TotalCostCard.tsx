
import React from 'react';
import { GlobalStats } from '../../../types';
import { AdviceBox } from '../DashboardShared';

interface TotalCostCardProps {
    stats: GlobalStats;
}

export const TotalCostCard: React.FC<TotalCostCardProps> = ({ stats }) => {
    return (
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between h-full">
            <div>
                <p className="text-sm font-medium text-slate-500">Coût Total</p>
                <h3 className="text-3xl font-bold text-slate-900 mt-2">{stats.total_cost} €</h3>
            </div>
            <AdviceBox text="Comparez les tarifs des différents réseaux pour optimiser votre coût au kilomètre." color="blue" />
        </div>
    );
};
