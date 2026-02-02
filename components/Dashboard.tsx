
// ... (imports remain the same)
import React, { useState, useMemo, useEffect } from 'react';
import { ComputedSessionStats, GlobalStats, UserSettings, ChargingNetwork } from '../types';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  AreaChart, Area, PieChart, Pie, Cell, Legend, LineChart, Line
} from 'recharts';
import { Euro, TrendingUp, BatteryCharging, Zap, MapPin, Plus, CreditCard, Clock, Wallet, ArrowRight, ExternalLink, Fuel, Loader2, PlayCircle, Award, PieChart as PieChartIcon, CalendarRange, Gauge, Lightbulb, Route, Trophy, CheckCircle2 } from 'lucide-react';
import { SessionFilters } from '../App';
import { SessionDetailModal } from './SessionDetailModal';
import { NetworkService } from '../services/networkService';
import { InfoTooltip } from './InfoTooltip';

// ... (Interface and helper components remain the same)

interface DashboardProps {
  stats: GlobalStats;
  settings: UserSettings;
  recentSessions: ComputedSessionStats[];
  networks: ChargingNetwork[];
  onAddSession: () => void;
  onViewHistory?: (filters: SessionFilters) => void;
  onEditSession: (session: ComputedSessionStats) => void;
  onDeleteSession: (id: string) => void;
  onFilterNetworks?: (networkName: string) => void;
  onEstimateNetwork?: (networkId: string, card?: string, time?: string) => void;
  hasActiveDraft?: boolean;
}

// Mini-component for Advice Box
const AdviceBox = ({ text, color = "amber" }: { text: string, color?: "amber" | "blue" | "emerald" }) => {
    const colors = {
        amber: "bg-amber-50 text-amber-800 border-amber-100",
        blue: "bg-blue-50 text-blue-800 border-blue-100",
        emerald: "bg-emerald-50 text-emerald-800 border-emerald-100"
    };
    return (
        <div className={`mt-4 p-3 rounded-xl border flex gap-3 items-start text-xs leading-relaxed ${colors[color]}`}>
            <Lightbulb className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{text}</span>
        </div>
    );
};

// Custom Tooltip for Bar Chart
const CustomBarTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white p-3 border border-slate-200 shadow-xl rounded-xl text-xs z-50">
        <p className="font-bold text-slate-800 mb-2 border-b border-slate-100 pb-1">{label}</p>
        {payload.map((entry: any, index: number) => (
          <div key={index} className="flex items-center justify-between gap-4 mb-1">
            <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.fill }}></div>
                <span className="text-slate-500">{entry.name}</span>
            </div>
            <span className="font-bold" style={{ color: entry.fill }}>
              {Number(entry.value).toFixed(2)} €
            </span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

export const Dashboard: React.FC<DashboardProps> = ({ stats, settings, recentSessions, networks, onAddSession, onViewHistory, onEditSession, onDeleteSession, onFilterNetworks, onEstimateNetwork, hasActiveDraft }) => {
  
  // State for Detail Modal
  const [selectedSession, setSelectedSession] = useState<ComputedSessionStats | null>(null);

  // ... (All useMemo hooks remain identical)
  // --- 1. Monthly Evolution Logic ---
  const monthlyData = useMemo(() => {
      const data = new Map<string, { name: string, cost: number, savings: number, sortKey: number }>();
      
      recentSessions.forEach(s => {
          const date = new Date(s.start_time);
          const key = `${date.getFullYear()}-${date.getMonth()}`;
          const label = date.toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' }); 
          
          if (!data.has(key)) {
              data.set(key, { name: label, cost: 0, savings: 0, sortKey: date.getTime() });
          }
          
          const entry = data.get(key)!;
          entry.cost += s.cost_euro;
          entry.savings += s.savings_euro;
      });

      return Array.from(data.values()).sort((a, b) => a.sortKey - b.sortKey);
  }, [recentSessions]);

  // --- 2. Kilometric Ratio / Charging Speed Logic ---
  const efficiencyStats = useMemo(() => {
      const estimatedRange = stats.avg_conso_100km > 0 ? (settings.battery_capacity_kwh / stats.avg_conso_100km) * 100 : 0;
      const estimatedRange60 = estimatedRange * 0.6; 
      const costPer100km = stats.total_distance > 0 ? (stats.total_cost / stats.total_distance) * 100 : 0;

      const calculateSpeedStats = (type: 'AC' | 'DC') => {
          const typeSessions = recentSessions.filter(s => s.charger_type === type);
          const totalKwh = typeSessions.reduce((acc, s) => acc + s.kwh_recharged, 0);
          const totalHours = typeSessions.reduce((acc, s) => acc + (s.duration_minutes / 60), 0);
          
          const avgPower = totalHours > 0 ? totalKwh / totalHours : 0;
          const avgSpeedKmH = stats.avg_conso_100km > 0 ? (avgPower / (stats.avg_conso_100km / 100)) : 0;

          return { avgPower, avgSpeedKmH, count: typeSessions.length };
      };

      return {
          estimatedRange,
          estimatedRange60,
          costPer100km,
          ac: calculateSpeedStats('AC'),
          dc: calculateSpeedStats('DC')
      };
  }, [stats, recentSessions, settings]);

  // --- Savings Bar Logic ---
  const savingsBar = useMemo(() => {
      const totalThermal = stats.total_cost + stats.total_savings;
      if (totalThermal <= 0) return { pct: 0, color: 'bg-slate-300', text: '0%' };

      const pct = (stats.total_savings / totalThermal) * 100;
      
      let color = 'bg-slate-300';
      if (pct < 0) color = 'bg-red-500'; 
      else if (pct < 30) color = 'bg-amber-500'; 
      else if (pct < 60) color = 'bg-blue-500'; 
      else color = 'bg-emerald-500'; 

      const visualPct = Math.max(0, Math.min(100, pct));
      
      return { pct: visualPct, color, text: `${pct.toFixed(0)}%` };
  }, [stats]);

  // --- AC/DC Distribution Logic ---
  const acDcData = useMemo(() => {
    let ac = 0;
    let dc = 0;
    recentSessions.forEach(s => {
        if (s.charger_type === 'AC') ac += s.kwh_recharged;
        else dc += s.kwh_recharged;
    });
    const data = [];
    if (ac > 0) data.push({ name: 'AC (Lent)', value: ac, color: '#3b82f6' }); 
    if (dc > 0) data.push({ name: 'DC (Rapide)', value: dc, color: '#f59e0b' }); 
    return data;
  }, [recentSessions]);

  // --- Top Networks Logic ---
  const topNetworks = useMemo(() => {
    const map: Record<string, { count: number, kwh: number, cost: number }> = {};
    recentSessions.forEach(s => {
        const net = s.network || 'Autre';
        if (!map[net]) map[net] = { count: 0, kwh: 0, cost: 0 };
        map[net].count += 1;
        map[net].kwh += s.kwh_recharged;
        map[net].cost += s.cost_euro;
    });
    return Object.entries(map)
        .map(([name, data]) => ({ name, ...data }))
        .sort((a, b) => b.kwh - a.kwh) 
        .slice(0, 3); 
  }, [recentSessions]);

  // --- Identify User's known cards for prioritization ---
  const userKnownCards = useMemo(() => {
      return new Set(recentSessions.map(s => s.payment_card).filter(c => c && c.trim() !== ''));
  }, [recentSessions]);

  // --- Price Podium Logic (24H Optimization) ---
  const pricePodium = useMemo(() => {
    const acScenarios: { network: ChargingNetwork, pricePerKwh: number, label: string, paymentCard: string, time: string, isOptimized: boolean }[] = [];
    const dcScenarios: { network: ChargingNetwork, pricePerKwh: number, label: string, paymentCard: string, time: string, isOptimized: boolean }[] = [];

    const batterySize = settings.battery_capacity_kwh || 60;
    const targetKwh = batterySize * 0.6; 
    
    const maxAc = settings.vehicle_max_ac_power_kw || 11;
    const maxDc = settings.vehicle_max_dc_power_kw || 139;

    const now = new Date();
    const currentHourStr = `${now.getHours().toString().padStart(2,'0')}:${now.getMinutes().toString().padStart(2,'0')}`;

    networks.forEach(n => {
      if ((!n.pricing_rules || n.pricing_rules.length === 0) && n.name === 'Autre') return;

      const isAC = n.charger_type === 'AC';
      const stationPower = n.power_kw || (isAC ? 7 : 50);
      const vehicleLimit = isAC ? maxAc : maxDc;
      const effectivePower = Math.min(stationPower, vehicleLimit);
      
      const durationMinutes = effectivePower > 0 ? (targetKwh / effectivePower) * 60 : 0;
      if (durationMinutes === 0) return;

      const cardsToTest = new Set<string>(['']);
      n.pricing_rules.forEach(r => {
          if (r.payment_methods) r.payment_methods.forEach(pm => cardsToTest.add(pm));
      });
      userKnownCards.forEach(c => cardsToTest.add(c));

      const timePointsToTest = new Set<string>([now.toISOString()]); 
      n.pricing_rules.forEach(r => {
          if (r.time_range) {
              const [h, m] = r.time_range.start.split(':').map(Number);
              const t = new Date();
              t.setHours(h, m, 0, 0);
              timePointsToTest.add(t.toISOString());
          }
      });

      const validSims: { cost: number, ruleName: string, card: string, timeIso: string }[] = [];

      cardsToTest.forEach(card => {
          timePointsToTest.forEach(timeIso => {
              const sim = NetworkService.simulatePrice(n, targetKwh, durationMinutes, timeIso, card);
              if (sim.ruleName !== "Aucun tarif applicable") {
                  validSims.push({ ...sim, card, timeIso });
              }
          });
      });

      if (validSims.length === 0) return;

      validSims.sort((a, b) => {
          const aIsUserCard = userKnownCards.has(a.card);
          const bIsUserCard = userKnownCards.has(b.card);
          if (aIsUserCard && !bIsUserCard) return -1;
          if (!aIsUserCard && bIsUserCard) return 1;
          return a.cost - b.cost;
      });

      const bestSim = validSims[0];
      const bestDate = new Date(bestSim.timeIso);
      const bestTimeStr = `${bestDate.getHours().toString().padStart(2,'0')}:${bestDate.getMinutes().toString().padStart(2,'0')}`;
      
      const isTimeSensitive = n.pricing_rules.some(r => !!r.time_range);
      const isOptimized = isTimeSensitive && bestTimeStr !== currentHourStr;

      const pricePerKwh = bestSim.cost / targetKwh;
      if (bestSim.cost === Infinity) return;

      const item = { 
          network: n, 
          pricePerKwh, 
          label: bestSim.ruleName, 
          paymentCard: bestSim.card, 
          time: bestTimeStr,
          isOptimized: isOptimized
      };
      
      if (isAC) acScenarios.push(item);
      else dcScenarios.push(item);
    });

    return {
      ac: acScenarios.sort((a,b) => a.pricePerKwh - b.pricePerKwh).slice(0, 3),
      dc: dcScenarios.sort((a,b) => a.pricePerKwh - b.pricePerKwh).slice(0, 3),
      simulationKwh: targetKwh
    };
  }, [networks, settings, userKnownCards]);

  // --- Top Payment Cards Logic ---
  const topCards = useMemo(() => {
      const map: Record<string, { count: number, cost: number }> = {};
      recentSessions.forEach(s => {
          const card = s.payment_card && s.payment_card.trim() !== '' ? s.payment_card : 'Non précisé';
          if (!map[card]) map[card] = { count: 0, cost: 0 };
          map[card].count += 1;
          map[card].cost += s.cost_euro;
      });
      return Object.entries(map)
          .map(([name, data]) => ({ name, ...data }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 3);
  }, [recentSessions]);

  // --- Payment Method Analysis Logic ---
  const [selectedCard, setSelectedCard] = useState<string>('');
  const uniqueCards = useMemo(() => {
    return Array.from(new Set(recentSessions.map(s => s.payment_card).filter(c => c && c.trim() !== ''))).sort();
  }, [recentSessions]);

  useEffect(() => {
    if (!selectedCard && uniqueCards.length > 0) {
      setSelectedCard(uniqueCards[0]);
    }
  }, [uniqueCards, selectedCard]);

  const cardStats = useMemo(() => {
    if (!selectedCard) return null;
    const filtered = recentSessions.filter(s => s.payment_card === selectedCard);
    
    const count = filtered.length;
    const totalCost = filtered.reduce((acc, s) => acc + s.cost_euro, 0);
    const totalKwh = filtered.reduce((acc, s) => acc + s.kwh_recharged, 0);
    const totalDuration = filtered.reduce((acc, s) => acc + s.duration_minutes, 0);
    const totalSavings = filtered.reduce((acc, s) => acc + s.savings_euro, 0);
    
    const avgPricePerKwh = totalKwh > 0 ? totalCost / totalKwh : 0;
    const avgDuration = count > 0 ? totalDuration / count : 0;

    return {
      count,
      totalCost,
      totalKwh,
      totalSavings,
      avgPricePerKwh,
      avgDuration,
      topNetwork: filtered.length > 0 ? 
        Object.entries(filtered.reduce((acc, s) => { acc[s.network] = (acc[s.network]||0)+1; return acc; }, {} as Record<string, number>))
        .sort((a,b) => Number(b[1]) - Number(a[1]))[0][0] : '-'
    };
  }, [selectedCard, recentSessions]);

  const handleGoToHistory = () => {
    if (onViewHistory && selectedCard) {
        onViewHistory({ payment_card: selectedCard });
    }
  };

  const handleViewAllHistory = () => {
      if (onViewHistory) {
          onViewHistory({}); 
      }
  };

  const handleEstimateClick = (networkId: string, card: string, time: string) => {
      if (onEstimateNetwork) {
          onEstimateNetwork(networkId, card, time);
      }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      
      <SessionDetailModal 
          session={selectedSession}
          networks={networks}
          isOpen={!!selectedSession}
          onClose={() => setSelectedSession(null)}
          onEdit={(s) => { setSelectedSession(null); onEditSession(s); }}
          onDelete={(id) => { onDeleteSession(id); setSelectedSession(null); }}
      />

      <div className="flex flex-col gap-2">
        <h2 className="text-2xl font-bold text-slate-800">Tableau de bord</h2>
        <p className="text-slate-500">Synthèse de votre activité et de vos gains.</p>
      </div>

      {hasActiveDraft && (
          <div className="bg-gradient-to-r from-blue-500 to-indigo-600 rounded-2xl p-1 shadow-lg animate-in slide-in-from-top-4">
              <div className="bg-white rounded-xl p-4 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                      <div className="bg-blue-100 p-3 rounded-full text-blue-600 animate-pulse">
                          <BatteryCharging className="w-6 h-6" />
                      </div>
                      <div>
                          <h3 className="font-bold text-slate-800 text-lg">Recharge en cours...</h3>
                          <p className="text-sm text-slate-500">Vous avez une session non terminée.</p>
                      </div>
                  </div>
                  <button onClick={onAddSession} className="px-4 py-2 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 transition-colors flex items-center gap-2 shadow-md shadow-blue-200">
                      <PlayCircle className="w-5 h-5" /> Reprendre
                  </button>
              </div>
          </div>
      )}

      {/* Global Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* ... (Stat cards unchanged) ... */}
        {/* CARD 1 */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between relative overflow-hidden group">
          <div className="absolute right-0 top-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
            <Euro className="w-24 h-24 text-emerald-600" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500">Gain vs Thermique</p>
            <h3 className={`text-3xl font-bold mt-2 ${stats.total_savings >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                {stats.total_savings > 0 ? '+' : ''}{stats.total_savings} €
            </h3>
            <div className="mt-4">
                <div className="flex justify-between items-center text-[10px] mb-1">
                    <span className="text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1">
                        <TrendingUp className="w-3 h-3" /> Budget préservé
                    </span>
                    <span className={`font-bold ${savingsBar.pct >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                        {savingsBar.text}
                    </span>
                </div>
                <div 
                    className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden relative group/bar"
                    title={`Vous avez économisé ${savingsBar.text} de votre budget carburant théorique.`}
                >
                    <div 
                        className={`h-full ${savingsBar.color} transition-all duration-500`} 
                        style={{ width: `${savingsBar.pct}%` }}
                    ></div>
                </div>
            </div>
          </div>
          <AdviceBox text="Comparé au prix d'un véhicule thermique (paramétrable)." color="emerald" />
        </div>

        {/* CARD 2 */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between">
          <div>
            <p className="text-sm font-medium text-slate-500">Coût Total</p>
            <h3 className="text-3xl font-bold text-slate-900 mt-2">{stats.total_cost} €</h3>
          </div>
          <AdviceBox text="Comparez les tarifs des différents réseaux pour optimiser votre coût au kilomètre." color="blue" />
        </div>

        {/* CARD 3 */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between">
           <div>
            <div className="flex justify-between items-start">
                <div>
                    <p className="text-sm font-medium text-slate-500">Conso. Moyenne</p>
                    <h3 className="text-3xl font-bold text-blue-600 mt-2">{stats.avg_conso_100km} <span className="text-lg text-slate-400">kWh/100</span></h3>
                </div>
                <div className="bg-blue-50 p-2 rounded-lg text-blue-600">
                    <Gauge className="w-5 h-5" />
                </div>
            </div>
            
            <div className="mt-4 space-y-3">
                {/* 100% Range */}
                <div>
                    <div className="flex justify-between items-center text-[10px] mb-1">
                        <span className="text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1">
                            <BatteryCharging className="w-3 h-3" /> Autonomie 100%
                        </span>
                        <span className="font-bold text-slate-800">{efficiencyStats.estimatedRange.toFixed(0)} km</span>
                    </div>
                    <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                        <div className="h-full bg-blue-500 w-full"></div>
                    </div>
                </div>

                {/* 20-80% Range */}
                <div>
                    <div className="flex justify-between items-center text-[10px] mb-1">
                        <span className="text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1">
                            <Route className="w-3 h-3" /> Plage 20-80%
                        </span>
                        <span className="font-bold text-slate-800">{efficiencyStats.estimatedRange60.toFixed(0)} km</span>
                    </div>
                    <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden relative">
                        <div className="absolute left-[20%] w-[60%] h-full bg-indigo-500"></div>
                    </div>
                </div>

                <div className="flex justify-between items-center text-xs pt-1 border-t border-slate-50">
                    <span className="text-slate-500 flex items-center gap-1"><Euro className="w-3 h-3" /> Coût/100km</span>
                    <span className="font-bold text-slate-800">{efficiencyStats.costPer100km.toFixed(2)} €</span>
                </div>
            </div>
          </div>
        </div>

        {/* CARD 4 */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between">
           <div>
            <p className="text-sm font-medium text-slate-500 mb-4">Vitesse de récupération</p>
            <div className="flex justify-between gap-4">
                {/* AC Side */}
                <div className="flex-1 flex flex-col items-center border-r border-slate-100">
                    <div className="flex items-center gap-1.5 text-blue-600 mb-1">
                        <Zap className="w-4 h-4 fill-current" />
                        <span className="text-xs font-bold">AC</span>
                    </div>
                    <h3 className="text-xl font-bold text-slate-800">{efficiencyStats.ac.avgSpeedKmH.toFixed(0)} <span className="text-xs text-slate-400 font-normal">km/h</span></h3>
                    <div className="text-[10px] font-medium text-slate-500 bg-slate-50 px-1.5 py-0.5 rounded mt-1">
                        {efficiencyStats.ac.avgPower.toFixed(1)} kW
                    </div>
                </div>
                {/* DC Side */}
                <div className="flex-1 flex flex-col items-center">
                    <div className="flex items-center gap-1.5 text-amber-500 mb-1">
                        <Zap className="w-4 h-4 fill-current" />
                        <span className="text-xs font-bold">DC</span>
                    </div>
                    <h3 className="text-xl font-bold text-slate-800">{efficiencyStats.dc.avgSpeedKmH.toFixed(0)} <span className="text-xs text-slate-400 font-normal">km/h</span></h3>
                    <div className="text-[10px] font-medium text-slate-500 bg-slate-50 px-1.5 py-0.5 rounded mt-1">
                        {efficiencyStats.dc.avgPower.toFixed(1)} kW
                    </div>
                </div>
            </div>
          </div>
           <AdviceBox text="Moyenne réelle constatée sur vos sessions passées." color="amber" />
        </div>
      </div>

      {/* SECTION 2: Monthly Evolution & Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Monthly Evolution Chart */}
          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm lg:col-span-2">
            <h3 className="text-lg font-semibold text-slate-800 mb-6 flex items-center gap-2">
                <CalendarRange className="w-5 h-5 text-indigo-500" />
                Évolution Mensuelle
            </h3>
            <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyData} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 12}} dy={10} />
                    <YAxis yAxisId="left" orientation="left" axisLine={false} tickLine={false} tick={{fill: '#ef4444', fontSize: 12}} />
                    <YAxis yAxisId="right" orientation="right" axisLine={false} tickLine={false} tick={{fill: '#10b981', fontSize: 12}} />
                    <Tooltip cursor={{fill: '#f8fafc', opacity: 0.5}} content={<CustomBarTooltip />} />
                    <Legend iconType="circle" />
                    <Bar yAxisId="left" dataKey="cost" name="Dépenses (€)" fill="#ef4444" radius={[4, 4, 0, 0]} barSize={20} />
                    <Bar yAxisId="right" dataKey="savings" name="Économies (€)" fill="#10b981" radius={[4, 4, 0, 0]} barSize={20} />
                </BarChart>
                </ResponsiveContainer>
            </div>
            <AdviceBox text="L'hiver, la consommation augmente et l'autonomie baisse, ce qui peut réduire vos économies mensuelles." color="blue" />
          </div>

          {/* AC/DC Split */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col">
             <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2 mb-4">
                 <PieChartIcon className="w-4 h-4 text-slate-400" />
                 Répartition Énergétique
             </h3>
             <div className="flex items-center justify-center py-2 flex-1">
                 <div className="h-40 w-40 relative">
                     <ResponsiveContainer width="100%" height="100%">
                         <PieChart>
                             <Pie data={acDcData} cx="50%" cy="50%" innerRadius={50} outerRadius={70} paddingAngle={5} dataKey="value">
                                 {acDcData.map((entry, index) => (
                                     <Cell key={`cell-${index}`} fill={entry.color} strokeWidth={0} />
                                 ))}
                             </Pie>
                             <Tooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)', fontSize: '12px' }} formatter={(val: number) => `${val.toFixed(1)} kWh`} />
                         </PieChart>
                     </ResponsiveContainer>
                 </div>
             </div>
             <div className="flex justify-center gap-4 text-xs mb-2">
                 {acDcData.map((d) => (
                     <div key={d.name} className="flex items-center gap-1.5">
                         <div className="w-2 h-2 rounded-full" style={{ backgroundColor: d.color }}></div>
                         <span className="text-slate-600 font-medium">{d.name}</span>
                         <span className="font-bold text-slate-800">{((d.value / stats.total_kwh) * 100).toFixed(0)}%</span>
                     </div>
                 ))}
             </div>
             <AdviceBox text="Privilégiez la charge lente (AC) au quotidien pour préserver la santé de votre batterie." color="amber" />
          </div>
      </div>

      {/* SECTION 3: Price Podium (Now Full Width) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex items-center gap-2 bg-slate-50/50">
              <Trophy className="w-5 h-5 text-amber-500" />
              <div>
                  <h3 className="text-sm font-bold text-slate-800">Top Compétitivité (Optimisé 24h)</h3>
                  <p className="text-[10px] text-slate-500">Meilleur tarif jour/nuit pour une charge 20% → 80% ({pricePodium.simulationKwh.toFixed(1)} kWh).</p>
              </div>
          </div>
          <div className="p-0 flex flex-col sm:flex-row h-full">
              {/* Column AC */}
              <div className="flex-1 p-4 border-b sm:border-b-0 sm:border-r border-slate-100">
                  <h4 className="text-xs font-bold text-blue-600 uppercase tracking-wide mb-4 flex items-center gap-1.5">
                      <Zap className="w-3 h-3" /> Charge Lente (AC)
                  </h4>
                  <div className="space-y-3">
                      {pricePodium.ac.length === 0 ? (
                          <div className="text-xs text-slate-400 italic text-center py-4">Pas de données AC</div>
                      ) : (
                          pricePodium.ac.map((item, idx) => (
                              <div key={idx} onClick={() => handleEstimateClick(item.network.id, item.paymentCard, item.time)} className="flex items-center justify-between group cursor-pointer hover:bg-slate-50 p-1.5 -mx-1.5 rounded-lg transition-colors" title="Simuler ce tarif en détail">
                                  <div className="flex items-center gap-3">
                                      <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${idx === 0 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-500'}`}>{idx + 1}</div>
                                      <div>
                                          <span className="text-sm font-medium text-slate-700 block leading-tight flex items-center gap-1 group-hover:text-blue-600 transition-colors">{item.network.name} <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity text-slate-400" /></span>
                                          <span className="text-[10px] text-slate-400 font-medium">{item.network.power_kw} kW</span>
                                      </div>
                                  </div>
                                  <div className="flex flex-col items-end">
                                      <span className={`text-sm font-bold ${idx === 0 ? 'text-emerald-600' : 'text-slate-700'}`}>{item.pricePerKwh.toFixed(2)} €/kWh</span>
                                      <div className="flex items-center gap-1 justify-end flex-wrap">
                                        {item.isOptimized && <span className="text-[9px] bg-indigo-50 text-indigo-600 px-1 rounded font-bold border border-indigo-100">Dès {item.time}</span>}
                                        {item.paymentCard && <CreditCard className="w-3 h-3 text-slate-300" />}
                                        <span className="text-[9px] text-slate-400 max-w-[100px] truncate" title={item.label}>{item.label}</span>
                                      </div>
                                  </div>
                              </div>
                          ))
                      )}
                  </div>
              </div>
              
              {/* Column DC */}
              <div className="flex-1 p-4 bg-slate-50/30">
                  <h4 className="text-xs font-bold text-amber-600 uppercase tracking-wide mb-4 flex items-center gap-1.5">
                      <Zap className="w-3 h-3" /> Charge Rapide (DC)
                  </h4>
                  <div className="space-y-3">
                      {pricePodium.dc.length === 0 ? (
                          <div className="text-xs text-slate-400 italic text-center py-4">Pas de données DC</div>
                      ) : (
                          pricePodium.dc.map((item, idx) => (
                              <div key={idx} onClick={() => handleEstimateClick(item.network.id, item.paymentCard, item.time)} className="flex items-center justify-between group cursor-pointer hover:bg-white p-1.5 -mx-1.5 rounded-lg transition-colors" title="Simuler ce tarif en détail">
                                  <div className="flex items-center gap-3">
                                      <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${idx === 0 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-500'}`}>{idx + 1}</div>
                                      <div>
                                          <span className="text-sm font-medium text-slate-700 block leading-tight flex items-center gap-1 group-hover:text-blue-600 transition-colors">{item.network.name} <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity text-slate-400" /></span>
                                          <span className="text-[10px] text-slate-400 font-medium">{item.network.power_kw} kW</span>
                                      </div>
                                  </div>
                                  <div className="flex flex-col items-end">
                                      <span className={`text-sm font-bold ${idx === 0 ? 'text-emerald-600' : 'text-slate-700'}`}>{item.pricePerKwh.toFixed(2)} €/kWh</span>
                                       <div className="flex items-center gap-1 justify-end flex-wrap">
                                        {item.isOptimized && <span className="text-[9px] bg-indigo-50 text-indigo-600 px-1 rounded font-bold border border-indigo-100">Dès {item.time}</span>}
                                        {item.paymentCard && <CreditCard className="w-3 h-3 text-slate-300" />}
                                        <span className="text-[9px] text-slate-400 max-w-[100px] truncate" title={item.label}>{item.label}</span>
                                      </div>
                                  </div>
                              </div>
                          ))
                      )}
                  </div>
              </div>
          </div>
      </div>

      {/* SECTION 4: Split Layout (Grouped Left / Single Tall Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          
          {/* Left Column: Top Networks & Top Cards */}
          <div className="flex flex-col gap-6">
              
              {/* Top Networks Usage */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col">
                <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2 mb-4">
                    <Award className="w-4 h-4 text-blue-500" />
                    Réseaux les plus utilisés
                </h3>
                <div className="space-y-4 flex-1">
                    {topNetworks.map((net, idx) => (
                        <div 
                            key={net.name} 
                            onClick={() => { if (onFilterNetworks) onFilterNetworks(net.name); }}
                            className="relative cursor-pointer hover:bg-slate-50 p-1.5 rounded-lg transition-colors group"
                            title="Filtrer les réseaux par nom"
                        >
                            <div className="flex justify-between items-center text-xs mb-1 relative z-10">
                                <span className="font-bold text-slate-700 flex items-center gap-2">
                                    <span className="w-4 h-4 bg-slate-100 rounded-full flex items-center justify-center text-[9px] text-slate-500">{idx + 1}</span>
                                    {net.name}
                                    <ExternalLink className="w-3 h-3 text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                                </span>
                                <div className="flex gap-3">
                                    <span className="text-slate-500">{net.count} recharges</span>
                                    <span className="font-bold text-indigo-600">{net.kwh.toFixed(0)} kWh</span>
                                </div>
                            </div>
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                                <div className="h-full bg-indigo-500 rounded-full opacity-80" style={{ width: `${(net.kwh / stats.total_kwh) * 100}%` }}></div>
                            </div>
                        </div>
                    ))}
                    {topNetworks.length === 0 && <div className="text-xs text-slate-400 italic py-4 text-center">Aucun réseau identifié</div>}
                </div>
              </div>

              {/* Top Payment Cards */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col">
                <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2 mb-4">
                    <CreditCard className="w-4 h-4 text-blue-500" />
                    Top 3 Cartes de Paiement
                </h3>
                <div className="space-y-4 flex-1">
                    {topCards.map((card, idx) => (
                        <div 
                            key={card.name} 
                            onClick={() => onViewHistory && onViewHistory({ payment_card: card.name })}
                            className="relative cursor-pointer hover:bg-slate-50 p-1.5 rounded-lg transition-colors group"
                            title="Voir l'historique de cette carte"
                        >
                            <div className="flex justify-between items-center text-xs mb-1 relative z-10">
                                <span className="font-bold text-slate-700 flex items-center gap-2">
                                    <span className="w-4 h-4 bg-slate-100 rounded-full flex items-center justify-center text-[9px] text-slate-500">{idx + 1}</span>
                                    {card.name}
                                    <ArrowRight className="w-3 h-3 text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                                </span>
                                <div className="flex gap-3">
                                    <span className="text-slate-500">{card.count} recharges</span>
                                    <span className="font-bold text-blue-600">{card.cost.toFixed(0)} €</span>
                                </div>
                            </div>
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                                <div className="h-full bg-blue-500 rounded-full opacity-80" style={{ width: `${stats.total_cost > 0 ? (card.cost / stats.total_cost) * 100 : 0}%` }}></div>
                            </div>
                        </div>
                    ))}
                    {topCards.length === 0 && <div className="text-xs text-slate-400 italic py-2 text-center">Aucune carte utilisée</div>}
                </div>
              </div>

          </div>

          {/* Right Column: Recent Activity List (Tall) */}
          <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex flex-col h-full">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-sm font-bold text-slate-700">Dernières recharges</h3>
                <button onClick={handleViewAllHistory} className="text-xs font-bold text-blue-600 flex items-center gap-1 hover:bg-blue-50 px-2 py-1 rounded transition-colors">
                   Voir tout <ArrowRight className="w-3 h-3" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto pr-2 space-y-2 custom-scrollbar min-h-[400px] max-h-[800px]">
                {recentSessions.slice(0, 8).map(session => (
                  <div key={session.id} onClick={() => setSelectedSession(session)} className="flex items-center justify-between py-1 px-2 rounded-lg hover:bg-slate-50 transition-colors border border-transparent hover:border-slate-100 cursor-pointer group">
                    <div className="flex items-center gap-3">
                      <div className={`p-1.5 rounded-lg ${session.charger_type === 'DC' ? 'bg-amber-100 text-amber-600' : 'bg-blue-100 text-blue-600'}`}>
                        <Zap className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-medium text-slate-900 text-sm max-w-[150px] truncate group-hover:text-blue-600 transition-colors">{session.location}</p>
                        <p className="text-xs text-slate-500">{new Date(session.start_time).toLocaleDateString()}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-slate-900 text-sm">-{session.cost_euro.toFixed(2)} €</p>
                      <p className={`text-[10px] font-medium ${session.savings_euro >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                          {session.savings_euro > 0 ? '+' : ''}{session.savings_euro.toFixed(2)} €
                      </p>
                    </div>
                  </div>
                ))}
                {recentSessions.length === 0 && <div className="text-center text-slate-400 py-10">Aucune donnée</div>}
              </div>
          </div>
      </div>

      {/* Payment Method Analysis Card */}
      {uniqueCards.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row justify-between items-center gap-4">
                <div className="flex items-center gap-2">
                    <div className="bg-white p-2 rounded-lg border border-slate-200 text-blue-600 shadow-sm">
                        <Wallet className="w-5 h-5" />
                    </div>
                    <div>
                        <h3 className="font-bold text-slate-800 text-sm">Analyse par abonnement</h3>
                        <p className="text-xs text-slate-500">Statistiques filtrées par moyen de paiement</p>
                    </div>
                </div>
                <div className="relative w-full sm:w-64">
                    <select 
                        value={selectedCard}
                        onChange={(e) => setSelectedCard(e.target.value)}
                        className="w-full appearance-none pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 shadow-sm"
                    >
                        {uniqueCards.map(c => (
                            <option key={c} value={c}>{c}</option>
                        ))}
                    </select>
                    <CreditCard className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
            </div>

            {cardStats && (
                <div className="p-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-6 relative">
                    <div className="space-y-1">
                        <span className="text-[10px] uppercase font-bold text-slate-400">Utilisation</span>
                        <div className="flex items-baseline gap-2">
                            <span className="text-2xl font-bold text-slate-800">{cardStats.count}</span>
                            {onViewHistory && (
                                <button 
                                    onClick={handleGoToHistory}
                                    className="p-1 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                                    title={`Voir les ${cardStats.count} recharges`}
                                >
                                    <ExternalLink className="w-3 h-3" />
                                </button>
                            )}
                        </div>
                    </div>
                    
                    <div className="space-y-1">
                        <span className="text-[10px] uppercase font-bold text-slate-400">Coût Moyen</span>
                        <div className="flex items-baseline gap-1">
                            <span className="text-2xl font-bold text-blue-600">{cardStats.avgPricePerKwh.toFixed(2)}</span>
                            <span className="text-xs text-slate-500 font-medium">€/kWh</span>
                        </div>
                    </div>

                    <div className="space-y-1">
                        <span className="text-[10px] uppercase font-bold text-slate-400">Dépense Totale</span>
                        <div className="flex items-baseline gap-1">
                            <span className="text-2xl font-bold text-slate-800">{cardStats.totalCost.toFixed(0)}</span>
                            <span className="text-xs text-slate-500 font-medium">€</span>
                        </div>
                    </div>

                     <div className="space-y-1">
                         <span className="text-[10px] uppercase font-bold text-slate-400">Énergie</span>
                         <div className="flex items-baseline gap-1">
                            <span className="text-2xl font-bold text-slate-800">{cardStats.totalKwh.toFixed(0)}</span>
                            <span className="text-xs text-slate-500 font-medium">kWh</span>
                        </div>
                    </div>

                     <div className="space-y-1">
                        <span className="text-[10px] uppercase font-bold text-slate-400">Rentabilité</span>
                         <div className={`flex items-baseline gap-1 font-bold ${cardStats.totalSavings >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                            <span className="text-2xl">{cardStats.totalSavings > 0 ? '+' : ''}{cardStats.totalSavings.toFixed(0)}</span>
                            <span className="text-xs font-medium opacity-80">€</span>
                        </div>
                    </div>

                     <div className="space-y-1 hidden sm:block">
                        <span className="text-[10px] uppercase font-bold text-slate-400">Réseau favori</span>
                         <div className="flex items-center gap-1 font-semibold text-slate-700 mt-1 truncate" title={cardStats.topNetwork}>
                            <MapPin className="w-3 h-3 text-slate-400" />
                            {cardStats.topNetwork}
                        </div>
                    </div>
                </div>
            )}
        </div>
      )}
    </div>
  );
};
