
import React, { useState, useEffect, useMemo } from 'react';
import { ChargingNetwork, UserSettings, Estimation, ComputedSessionStats } from '../types';
import { NetworkService } from '../services/networkService';
import { ConfirmModal } from './ConfirmModal';
import { logger } from '../services/logger';

// Imported Sub-components
import { EstimationForm } from './estimation/EstimationForm';
import { EstimationResult } from './estimation/EstimationResult';
import { EstimationHistory } from './estimation/EstimationHistory';

interface EstimationCalculatorProps {
    networks: ChargingNetwork[];
    settings: UserSettings;
    sessions: ComputedSessionStats[];
    onManageNetwork?: (networkId: string) => void;
    initialNetworkId?: string | null;
    initialPaymentCard?: string | null;
    initialStartTime?: string | null; 
    initialStartPercent?: number | null;
    initialEndPercent?: number | null;
}

export const EstimationCalculator: React.FC<EstimationCalculatorProps> = ({ 
    networks, settings, sessions, onManageNetwork, 
    initialNetworkId, initialPaymentCard, initialStartTime,
    initialStartPercent, initialEndPercent 
}) => {
  const [selectedNetworkId, setSelectedNetworkId] = useState<string>('');
  const [estimations, setEstimations] = useState<Estimation[]>([]);
  const [selectedCard, setSelectedCard] = useState<string>('');

  const [loadingHistory, setLoadingHistory] = useState(true);
  const [saving, setSaving] = useState(false);
  
  const [startPercent, setStartPercent] = useState<number>(20);
  const [endPercent, setEndPercent] = useState<number>(80);
  
  const [period, setPeriod] = useState<'DAY' | 'NIGHT'>('DAY');
  const [startTime, setStartTime] = useState<string>('18:00');
  
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  
  const [result, setResult] = useState<{
      duration_minutes: number, 
      duration_min?: number,
      duration_max?: number,
      cost_total: number, 
      cost_min?: number,
      cost_max?: number,
      cost_kwh: number, 
      gross_kwh: number,
      gross_kwh_min?: number,
      gross_kwh_max?: number,
      applied_rule_name?: string
      is_subscription?: boolean
  } | null>(null);

  const batteryCapacity = settings?.battery_capacity_kwh || 60;
  const netKwhToCharge = Math.max(0, parseFloat((((endPercent - startPercent) / 100) * batteryCapacity).toFixed(2)));

  // Pre-select values if initial props are provided
  useEffect(() => {
      if (initialNetworkId) {
          setSelectedNetworkId(initialNetworkId);
      }
      
      if (initialPaymentCard !== undefined && initialPaymentCard !== null) {
          setSelectedCard(initialPaymentCard);
      }
      
      if (initialStartTime) {
          setStartTime(initialStartTime);
      }

      if (initialStartPercent !== undefined && initialStartPercent !== null) {
          setStartPercent(initialStartPercent);
      }

      if (initialEndPercent !== undefined && initialEndPercent !== null) {
          setEndPercent(initialEndPercent);
      }
      
      if (initialNetworkId || initialStartTime || (initialStartPercent && initialEndPercent)) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
      }

  }, [initialNetworkId, initialPaymentCard, initialStartTime, initialStartPercent, initialEndPercent]);

  // Filter available cards based on selected network configuration
  const availableCards = useMemo(() => {
    const targetNetworks = selectedNetworkId 
        ? networks.filter(n => n.id === selectedNetworkId)
        : networks;

    const cards = new Set<string>();
    targetNetworks.forEach(n => {
        n.pricing_rules.forEach(r => {
            if (r.payment_methods && Array.isArray(r.payment_methods)) {
                r.payment_methods.forEach(pm => {
                    if (pm && pm.trim()) cards.add(pm.trim());
                });
            }
        });
    });
    return Array.from(cards).sort();
  }, [networks, selectedNetworkId]);

  // Handle Card Selection Logic (Reset invalid or Auto-select first available)
  useEffect(() => {
      if (initialNetworkId && selectedNetworkId === initialNetworkId) {
          // Exception: If the user navigated from history with a specific card, keep it
          // even if it's not in the network's rule list (could be an unlisted card)
          if (initialPaymentCard && selectedCard === initialPaymentCard) {
              return;
          }
      }
      
      // Normal validation logic
      if (selectedCard && !availableCards.includes(selectedCard)) {
          // If the card is not available for this network, clear it
          // Unless it was explicitly passed as initial prop (double check)
          if (selectedCard !== initialPaymentCard) {
              setSelectedCard('');
          }
      }
      else if (!selectedCard && availableCards.length > 0 && !initialNetworkId) {
          // Auto-select first card only if not loading a specific state
          setSelectedCard(availableCards[0]);
      }
  }, [availableCards, selectedCard, initialNetworkId, initialPaymentCard, selectedNetworkId]);

  // Auto-update Period based on Time
  useEffect(() => {
      if (startTime) {
          const hour = parseInt(startTime.split(':')[0], 10);
          if (hour >= 6 && hour < 22) setPeriod('DAY');
          else setPeriod('NIGHT');
      }
  }, [startTime]);

  useEffect(() => {
    const loadHistory = async () => {
        try {
            const ests = await NetworkService.getEstimations();
            setEstimations(ests);
        } catch (e) {
            logger.error(e);
        } finally {
            setLoadingHistory(false);
        }
    };
    loadHistory();
  }, []);

  useEffect(() => {
    if (selectedNetworkId && settings) {
      const network = networks.find(n => n.id === selectedNetworkId);
      if (network) {
        const res = NetworkService.calculateEstimation(
          network, 
          period, 
          settings,
          startPercent,
          endPercent,
          startTime,
          selectedCard
        );
        setResult(res);
      }
    } else {
      setResult(null);
    }
  }, [selectedNetworkId, startPercent, endPercent, period, startTime, selectedCard, networks, settings]);

  const handleSave = async () => {
    if (!result || !selectedNetworkId) return;
    
    setSaving(true);
    const network = networks.find(n => n.id === selectedNetworkId);
    
    try {
      const safeGrossKwh = isFinite(Number(result.gross_kwh)) ? Number(result.gross_kwh) : (netKwhToCharge || 0);
      const safeDuration = isFinite(Number(result.duration_minutes)) ? Number(result.duration_minutes) : 0;
      const safeCostTotal = isFinite(Number(result.cost_total)) ? Number(result.cost_total) : 0;
      const safeCostKwh = isFinite(Number(result.cost_kwh)) ? Number(result.cost_kwh) : 0;

      await NetworkService.saveEstimation({
        network_id: selectedNetworkId,
        network_name_snapshot: network?.name || 'Inconnu',
        kwh_requested: safeGrossKwh, 
        start_percent: startPercent, 
        end_percent: endPercent,     
        period,
        start_time_snapshot: startTime,
        payment_card: selectedCard,
        duration_minutes: safeDuration,
        cost_total: safeCostTotal,
        cost_kwh: safeCostKwh
      });
      
      const updatedList = await NetworkService.getEstimations();
      setEstimations(updatedList);
      
    } catch (e: any) {
      logger.error('Save failed:', e);
      setSaveError(`Erreur lors de la sauvegarde: ${e.message || 'Erreur inconnue'}`);
    } finally {
      setSaving(false);
    }
  };

  const handleLoad = (est: Estimation) => {
    setSelectedNetworkId(est.network_id);
    setPeriod(est.period);
    if(est.start_time_snapshot) setStartTime(est.start_time_snapshot);
    if(est.payment_card) setSelectedCard(est.payment_card);

    if (est.start_percent !== undefined && est.end_percent !== undefined) {
      setStartPercent(est.start_percent);
      setEndPercent(est.end_percent);
    } else {
      if (batteryCapacity > 0) {
        const neededPercentDiff = (est.kwh_requested / batteryCapacity) * 100;
        let newStart = 20;
        let newEnd = newStart + neededPercentDiff;
        if (newEnd > 100) {
          newEnd = 100;
          newStart = 100 - neededPercentDiff;
        }
        setStartPercent(Math.max(0, Math.round(newStart)));
        setEndPercent(Math.min(100, Math.round(newEnd)));
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id: string) => {
    if (deleteConfirmId === id) {
      try {
        await NetworkService.deleteEstimation(id);
        const updatedList = await NetworkService.getEstimations();
        setEstimations(updatedList);
        setDeleteConfirmId(null);
      } catch (e) {
        logger.error("Erreur lors de la suppression", e);
      }
    } else {
      setDeleteConfirmId(id);
      setTimeout(() => {
        setDeleteConfirmId(prev => (prev === id ? null : prev));
      }, 3000);
    }
  };

  const updateStart = (newValue: number) => {
    const val = Math.max(0, Math.min(newValue, endPercent - 1)); 
    setStartPercent(val);
  };

  const updateEnd = (newValue: number) => {
    const val = Math.min(100, Math.max(newValue, startPercent + 1));
    setEndPercent(val);
  };
  
  const currentNetwork = networks.find(n => n.id === selectedNetworkId);
  const hasTimeRules = currentNetwork ? currentNetwork.pricing_rules.some(r => !!r.time_range) : false;
  const sampleCount = currentNetwork?.sample_count || 0;

  return (
    <div className="">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 mb-6">
          <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-bold text-slate-800">Calculateur & Estimation</h2>
            <p className="text-slate-500">Estimez le coût selon le niveau de batterie.</p>
          </div>
      </div>

      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-12">
            
            {/* 1. INPUT FORM */}
            <EstimationForm 
                networks={networks}
                settings={settings}
                selectedNetworkId={selectedNetworkId}
                onNetworkChange={setSelectedNetworkId}
                currentNetwork={currentNetwork}
                onManageNetwork={onManageNetwork}
                selectedCard={selectedCard}
                onCardChange={setSelectedCard}
                availableCards={availableCards}
                isSubscriptionPrice={!!result?.is_subscription}
                startPercent={startPercent}
                endPercent={endPercent}
                onStartChange={updateStart}
                onEndChange={updateEnd}
                startTime={startTime}
                onTimeChange={setStartTime}
                hasTimeRules={hasTimeRules}
            />

            {/* 2. RESULT CARD */}
            <EstimationResult 
                result={result}
                sampleCount={sampleCount}
                onSave={handleSave}
                saving={saving}
            />
        </div>

        {/* 3. HISTORY TABLE */}
        <EstimationHistory 
            estimations={estimations}
            loading={loadingHistory}
            onLoad={handleLoad}
            onDelete={handleDelete}
            deleteConfirmId={deleteConfirmId}
        />
      </div>

      <ConfirmModal
        isOpen={!!saveError}
        onClose={() => setSaveError(null)}
        onConfirm={() => setSaveError(null)}
        title="Erreur"
        message={saveError}
        confirmLabel="Fermer"
        cancelLabel={null}
        variant="danger"
      />
    </div>
  );
};
