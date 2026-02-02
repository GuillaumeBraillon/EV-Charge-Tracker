
import { logger } from './logger';

export const FUEL_TYPES = [
    { id: 1, name: 'Gazole (Diesel)', field: 'gazole_prix', dateField: 'gazole_maj' },
    { id: 2, name: 'SP95', field: 'sp95_prix', dateField: 'sp95_maj' },
    { id: 6, name: 'SP98', field: 'sp98_prix', dateField: 'sp98_maj' },
    { id: 5, name: 'E10', field: 'e10_prix', dateField: 'e10_maj' },
    { id: 3, name: 'E85 (Ethanol)', field: 'e85_prix', dateField: 'e85_maj' },
    { id: 4, name: 'GPLc', field: 'gplc_prix', dateField: 'gplc_maj' },
];

const normalizePrice = (price: any): number | null => {
    let p = parseFloat(price);
    if (isNaN(p) || p <= 0) return null;
    
    // Correction d'échelle : certaines données sont en k€ (ex: 1599 pour 1.599€ ou 0.001599)
    if (p > 500) {
        p = p / 1000;
    } else if (p < 0.5) {
        p = p * 1000;
    }
    return p;
};

export const FuelService = {
    /**
     * Récupère le prix moyen ACTUEL en France.
     * Source: data.economie.gouv.fr (API v2.1) - Flux Instantané
     */
    getCurrentAveragePrice: async (fuelId: number): Promise<number | null> => {
        try {
            const fuelInfo = FUEL_TYPES.find(f => f.id === fuelId);
            if (!fuelInfo) return null;

            const baseUrl = 'https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/prix-des-carburants-en-france-flux-instantane-v2/records';
            
            // On demande uniquement les stations qui ont mis à jour leur prix récemment (7 derniers jours)
            const d = new Date();
            d.setDate(d.getDate() - 7);
            const dateSeuil = d.toISOString().split('T')[0];

            const params = new URLSearchParams({
                limit: '100', // Echantillon plus large
                select: fuelInfo.field,
                where: `${fuelInfo.field} > 0.5 AND ${fuelInfo.dateField} >= date'${dateSeuil}'`
            });

            const response = await fetch(`${baseUrl}?${params.toString()}`);
            if (!response.ok) throw new Error(`API Error ${response.status}`);

            const json = await response.json();
            
            if (!json.results || !Array.isArray(json.results) || json.results.length === 0) return null;

            let total = 0;
            let count = 0;

            json.results.forEach((record: any) => {
                const val = normalizePrice(record[fuelInfo.field]);
                if (val && val < 3.0 && val > 0.5) {
                    total += val;
                    count++;
                }
            });

            if (count === 0) return null;
            return Math.round((total / count) * 1000) / 1000;

        } catch (e) {
            logger.error('[FuelService] Erreur prix actuel', e);
            return null;
        }
    },

    /**
     * Récupère le prix moyen pour une DATE DONNÉE (Historique).
     * Source: data.economie.gouv.fr (API v2.1)
     * Stratégie : Recherche élargie (J-4 à J+4) puis sélection intelligente (J, puis J+1, J+2...)
     */
    getAveragePriceForDate: async (dateStr: string, fuelId: number): Promise<number | null> => {
        try {
            const todayStr = new Date().toISOString().split('T')[0];
            // Si la date demandée est dans le futur, on ne peut pas avoir de prix historique
            if (dateStr > todayStr) return null;

            const fuelInfo = FUEL_TYPES.find(f => f.id === fuelId);
            if (!fuelInfo) return null;

            const targetDate = new Date(dateStr);
            const year = targetDate.getFullYear();
            
            let datasetId = `prix-des-carburants-en-france-${year}`;
            
            // 1. Définir une fenêtre large pour ne faire qu'un seul appel API
            // On cherche de J-4 à J+4 pour être sûr d'avoir des données proches
            const dStart = new Date(targetDate); dStart.setDate(dStart.getDate() - 4);
            const dEnd = new Date(targetDate); dEnd.setDate(dEnd.getDate() + 4);
            
            const startIso = dStart.toISOString().split('T')[0];
            const endIso = dEnd.toISOString().split('T')[0];

            const baseUrl = `https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/${datasetId}/records`;
            
            // On récupère date et prix
            const whereClause = `${fuelInfo.field} > 0.5 AND ${fuelInfo.dateField} >= date'${startIso}' AND ${fuelInfo.dateField} <= date'${endIso}'`;

            const params = new URLSearchParams({
                limit: '100',
                select: `${fuelInfo.field}, ${fuelInfo.dateField}`,
                where: whereClause
            });

            let response = await fetch(`${baseUrl}?${params.toString()}`);
            
            // Fallback sur le flux instantané si le dataset annuel n'est pas trouvé (ex: année en cours)
            if (!response.ok && response.status === 404) {
                logger.warn(`[FuelService] Dataset ${datasetId} not found, trying flux-instantane-v2`);
                const fallbackUrl = `https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/prix-des-carburants-en-france-flux-instantane-v2/records`;
                response = await fetch(`${fallbackUrl}?${params.toString()}`);
            }

            if (!response.ok) return null;

            const json = await response.json();
            if (!json.results || json.results.length === 0) return null;

            // 2. Organiser les prix par jour
            const pricesByDay: Record<string, number[]> = {};

            json.results.forEach((record: any) => {
                const val = normalizePrice(record[fuelInfo.field]);
                const rawDate = record[fuelInfo.dateField]; // format ISO "2024-01-01T..."
                
                if (val && val < 3.0 && val > 0.5 && rawDate) {
                    const day = rawDate.split('T')[0];
                    if (!pricesByDay[day]) pricesByDay[day] = [];
                    pricesByDay[day].push(val);
                }
            });

            // Fonction helper pour calculer la moyenne d'un jour spécifique
            const getAvgForDay = (d: Date): number | null => {
                const dayStr = d.toISOString().split('T')[0];
                const prices = pricesByDay[dayStr];
                if (!prices || prices.length === 0) return null;
                return prices.reduce((a, b) => a + b, 0) / prices.length;
            };

            // 3. Logique de priorité : J -> J+1 -> J+2 -> J-1 -> J-2 ...
            // On préfère les jours suivants (J+1, J+2) car si le prix change, 
            // le prix de J+1 est souvent celui qui était affiché le soir de J ou le matin suivant.
            const offsetsToCheck = [0, 1, 2, -1, -2, 3, 4, -3, -4];

            for (const offset of offsetsToCheck) {
                const checkDate = new Date(targetDate);
                checkDate.setDate(checkDate.getDate() + offset);
                
                const avg = getAvgForDay(checkDate);
                if (avg !== null) {
                    const foundDateStr = checkDate.toISOString().split('T')[0];
                    logger.debug("fuel", `Prix trouvé pour ${dateStr} en utilisant les données du ${foundDateStr} (Offset: ${offset}j) : ${avg} €/L`);
                    return Math.round(avg * 1000) / 1000;
                }
            }

            logger.debug("fuel", `Aucun prix trouvé autour de ${dateStr} (+/- 4 jours)`);
            return null;

        } catch (e) {
            logger.warn(`[FuelService] Exception pour ${dateStr}`, e);
            return null;
        }
    }
};
