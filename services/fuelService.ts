
export const FUEL_TYPES = [
    { id: 1, name: 'Gazole (Diesel)', odsField: 'price_gazole', govField: 'gazole_prix' },
    { id: 2, name: 'SP95', odsField: 'price_sp95', govField: 'sp95_prix' },
    { id: 6, name: 'SP98', odsField: 'price_sp98', govField: 'sp98_prix' },
    { id: 5, name: 'E10', odsField: 'price_e10', govField: 'e10_prix' },
    { id: 3, name: 'E85 (Ethanol)', odsField: 'price_e85', govField: 'e85_prix' },
    { id: 4, name: 'GPLc', odsField: 'price_gplc', govField: 'gplc_prix' },
];

const normalizePrice = (price: any): number | null => {
    let p = parseFloat(price);
    if (isNaN(p) || p <= 0) return null;
    
    // Correction d'échelle : certaines données ODS sont en k€ (ex: 0.001599 pour 1.599€)
    // Si le prix est < 0.5 (impossible pour 1L de carburant), on multiplie par 1000
    if (p < 0.5) {
        p = p * 1000;
    }
    return p;
};

export const FuelService = {
    /**
     * Récupère le prix moyen ACTUEL en France.
     * Source: data.economie.gouv.fr (API v2.1) - Source officielle temps réel
     */
    getCurrentAveragePrice: async (fuelId: number): Promise<number | null> => {
        try {
            const fuelInfo = FUEL_TYPES.find(f => f.id === fuelId);
            if (!fuelInfo) return null;

            // URL API V2.1 du gouvernement
            const baseUrl = 'https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/prix-des-carburants-en-france-flux-instantane-v2/records';
            
            const params = new URLSearchParams({
                limit: '100', // Echantillon de 100 stations
                select: fuelInfo.govField,
                where: `${fuelInfo.govField} > 0.5` // Filtre basique pour éviter les erreurs/nulls
            });

            const response = await fetch(`${baseUrl}?${params.toString()}`);
            if (!response.ok) throw new Error(`API Error ${response.status}`);

            const json = await response.json();
            
            // Structure API v2.1 : { total_count: X, results: [...] }
            if (!json.results || !Array.isArray(json.results) || json.results.length === 0) return null;

            let total = 0;
            let count = 0;

            json.results.forEach((record: any) => {
                // Sur v2.1, les champs sont directement dans l'objet record
                const val = normalizePrice(record[fuelInfo.govField]);
                if (val) {
                    total += val;
                    count++;
                }
            });

            if (count === 0) return null;
            return Math.round((total / count) * 1000) / 1000;

        } catch (e) {
            console.error('[FuelService] Erreur prix actuel', e);
            return null;
        }
    },

    /**
     * Récupère le prix moyen pour une DATE DONNÉE.
     * Source: public.opendatasoft.com (API v1.0) - Dataset Historique J-1
     * Utilise une fenêtre de recherche pour trouver la donnée la plus proche si la date exacte manque.
     */
    getAveragePriceForDate: async (dateStr: string, fuelId: number): Promise<number | null> => {
        try {
            const todayStr = new Date().toISOString().split('T')[0];
            // Si la date est dans le futur, on arrête tout de suite (API ne saura pas)
            if (dateStr > todayStr) {
                console.warn(`[FuelService] Date future ${dateStr}, impossible de récupérer l'historique.`);
                return null;
            }

            const fuelInfo = FUEL_TYPES.find(f => f.id === fuelId);
            if (!fuelInfo) return null;

            // Calcul fenêtre [Target - 7 jours] à [Target]
            // Cela permet de récupérer le prix du vendredi si la charge est un dimanche par exemple
            const targetDate = new Date(dateStr);
            const startDate = new Date(targetDate);
            startDate.setDate(targetDate.getDate() - 7);
            const startDateStr = startDate.toISOString().split('T')[0];

            const baseUrl = 'https://public.opendatasoft.com/api/records/1.0/search/';
            
            // Requête plage de date ET prix > 0
            const query = `${fuelInfo.odsField} > 0 AND date_maj:[${startDateStr} TO ${dateStr}]`;

            const params = new URLSearchParams({
                dataset: 'prix-des-carburants-j-1',
                q: query,
                rows: '100', // Assez large pour avoir un échantillon représentatif
                sort: '-date_maj', // Le plus récent en premier
            });

            const response = await fetch(`${baseUrl}?${params.toString()}`);
            
            if (!response.ok) {
                console.warn(`[FuelService] API History Error: ${response.status}`);
                return null;
            }

            const json = await response.json();
            if (!json.records || json.records.length === 0) return null;

            // On prend la date la plus récente trouvée dans la fenêtre (record[0] car tri décroissant)
            const bestDate = json.records[0].fields.date_maj;
            
            // On ne garde que les relevés de cette date précise pour faire la moyenne
            // (On évite de mélanger des prix distants de plusieurs jours)
            const relevantRecords = json.records.filter((r: any) => r.fields.date_maj === bestDate);

            let total = 0;
            let count = 0;

            relevantRecords.forEach((record: any) => {
                const val = normalizePrice(record.fields[fuelInfo.odsField]);
                if (val) {
                    total += val;
                    count++;
                }
            });

            if (count === 0) return null;
            const avg = Math.round((total / count) * 1000) / 1000;
            
            console.log(`[FuelService] Prix trouvé pour ${dateStr} (basé sur relevés du ${bestDate}) : ${avg} €/L`);
            return avg;

        } catch (e) {
            console.warn(`[FuelService] Pas de données pour ${dateStr}`, e);
            return null;
        }
    }
};
