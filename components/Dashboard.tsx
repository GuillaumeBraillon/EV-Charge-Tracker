
import React from 'react';
import { ComputedSessionStats, GlobalStats } from '../types';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  AreaChart, Area
} from 'recharts';
import { Euro, TrendingUp, BatteryCharging, Zap, MapPin, Plus } from 'lucide-react';

interface DashboardProps {
  stats: GlobalStats;
  recentSessions: ComputedSessionStats[];
  onAddSession: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ stats, recentSessions, onAddSession }) => {
  
  // Prepare data for chart: Last 10 sessions reversed (chronological)
  const chartData = [...recentSessions]
    .slice(0, 10)
    .reverse()
    .map(s => ({
      date: new Date(s.start_time).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }),
      cout: s.cost_euro,
      economie: s.savings_euro > 0 ? s.savings_euro : 0
    }));

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
          <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-bold text-slate-800">Tableau de bord</h2>
            <p className="text-slate-500">Vue d'ensemble de vos recharges et économies.</p>
          </div>
          
          <button 
            onClick={onAddSession}
            className="w-full md:w-auto px-6 py-3 bg-blue-600 text-white font-bold rounded-xl shadow-lg shadow-blue-600/20 hover:bg-blue-700 hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-2"
          >
             <Plus className="w-5 h-5" />
             Démarrer une recharge
          </button>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between relative overflow-hidden group">
          <div className="absolute right-0 top-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
            <Euro className="w-24 h-24 text-emerald-600" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500">Économies Totales</p>
            <h3 className={`text-3xl font-bold mt-2 ${stats.total_savings >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                {stats.total_savings > 0 ? '+' : ''}{stats.total_savings} €
            </h3>
          </div>
          <div className="mt-4 flex items-center text-xs text-emerald-700 font-medium bg-emerald-50 w-fit px-2 py-1 rounded-full">
            <TrendingUp className="w-3 h-3 mr-1" />
            vs Thermique
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between">
          <div>
            <p className="text-sm font-medium text-slate-500">Coût Total</p>
            <h3 className="text-3xl font-bold text-slate-900 mt-2">{stats.total_cost} €</h3>
          </div>
          <div className="mt-4 text-xs text-slate-400">
            Pour {stats.total_distance.toLocaleString()} km
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between">
           <div>
            <p className="text-sm font-medium text-slate-500">Conso. Moyenne</p>
            <h3 className="text-3xl font-bold text-blue-600 mt-2">{stats.avg_conso_100km} <span className="text-lg text-slate-400">kWh/100</span></h3>
          </div>
          <div className="mt-4 text-xs text-slate-400">
            Moyenne estimée
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between">
           <div>
            <p className="text-sm font-medium text-slate-500">Énergie Rechargée</p>
            <h3 className="text-3xl font-bold text-indigo-600 mt-2">{stats.total_kwh} <span className="text-lg text-slate-400">kWh</span></h3>
          </div>
           <div className="mt-4 text-xs text-slate-400">
            {stats.total_sessions} sessions
          </div>
        </div>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Cost vs Savings Chart */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
          <h3 className="text-lg font-semibold text-slate-800 mb-6">Coût vs Économies (10 dernières)</h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 12}} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 12}} />
                <Tooltip 
                  cursor={{fill: '#f8fafc'}}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                />
                <Bar dataKey="cout" name="Coût (€)" fill="#ef4444" radius={[4, 4, 0, 0]} barSize={20} />
                <Bar dataKey="economie" name="Économie (€)" fill="#10b981" radius={[4, 4, 0, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Activity List (Mini) */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col">
          <h3 className="text-lg font-semibold text-slate-800 mb-4">Dernières recharges</h3>
          <div className="flex-1 overflow-y-auto pr-2 space-y-4 max-h-[250px] custom-scrollbar">
            {recentSessions.slice(0, 5).map(session => (
              <div key={session.id} className="flex items-center justify-between p-3 rounded-xl hover:bg-slate-50 transition-colors border border-transparent hover:border-slate-100">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg ${session.charger_type === 'DC' ? 'bg-amber-100 text-amber-600' : 'bg-blue-100 text-blue-600'}`}>
                    <Zap className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-medium text-slate-900 text-sm">{session.location}</p>
                    <p className="text-xs text-slate-500">{new Date(session.start_time).toLocaleDateString()}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-bold text-slate-900 text-sm">-{session.cost_euro.toFixed(2)} €</p>
                  <p className={`text-xs font-medium ${session.savings_euro >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                      {session.savings_euro > 0 ? '+' : ''}{session.savings_euro.toFixed(2)} €
                  </p>
                </div>
              </div>
            ))}
            {recentSessions.length === 0 && (
              <div className="text-center text-slate-400 py-10">Aucune donnée</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
