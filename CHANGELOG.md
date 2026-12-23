# Journal des modifications (Changelog)

Toutes les modifications notables de ce projet seront documentées dans ce fichier.

Le format est basé sur [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
et ce projet respecte le [Versionnage Sémantique](https://semver.org/spec/v2.0.0.html).

---

## [1.2.59] - 2026-12-23

Corrections issues de l'audit complet (`AUDIT.md`).

### 🔒 Sécurité

- **Webhooks N8N** : l'application envoie le jeton de session Supabase. Les workflows peuvent ainsi vérifier la liste blanche avant de répondre.
- **Déconnexion** : l'email et un bouton « Se déconnecter » sont accessibles à tout utilisateur connecté, sur ordinateur et mobile.
- **Dépendances** : `es-toolkit` et `semver` mis à jour (`npm audit` : 0 alerte).
- **Release** : `release.yml` attend la réussite de la CI.

### 🐛 Corrections

- **Paramètres** : seuls les champs modifiés sont enregistrés, y compris en quittant la page. Une erreur de lecture n'est plus remplacée par des valeurs par défaut, et un champ vidé n'est plus enregistré.
- **Abonnements** : le recalcul n'écrit que les différences, utilise le jour local et signale ses échecs. La suppression demande une confirmation.
- **Sessions** : saisie validée avant l'envoi, plus de doublon après l'échec d'un calcul secondaire. La duplication repart de la date du jour, sans kilométrage. Une session à 0 km n'est plus prise pour un relevé du compteur.
- **Économies** : le coût thermique n'est plus reconstitué sans la part d'abonnement. « Coût total » et « Coût/100km » incluent l'abonnement, avec la mention « dont X € d'abonnement ».
- **Courbes de recharge** : la courbe du véhicule ne gonfle plus à chaque import, la suppression de celle d'un réseau est effective et celle d'une session demande une confirmation.
- **Tarifs** : la carte exacte est prioritaire sur une correspondance partielle. Un réseau sans tarif applicable affiche « - » au lieu de 0 €/kWh.
- **Estimation** : le réglage « Perte AC » est pris en compte.
- **Pré-remplissage N8N** : plus d'appel à chaque frappe à l'étape 2.
- **Erreurs** : écran avec bouton « Réessayer » si l'autorisation ou le chargement échoue.
- **Dashboard** : la période glissante part d'aujourd'hui, le filtre « Non précisé » fonctionne et « Recharge en cours » n'apparaît que si une saisie a commencé.

### ✨ Accessibilité

- Champs reliés à leurs libellés, cartes utilisables au clavier, focus géré dans les modales et notifications annoncées aux lecteurs d'écran.

### 🛠 Architecture

- Nouveaux fichiers : `useSettingsAutosave`, `sessionDraft`, `ErrorView` et `FullScreenLoader`.
- Captures du README déplacées de `public/` vers `docs/screenshots/` (environ 1,2 Mo de moins par build). Police Inter chargée par `<link>`.

## [1.2.58] - 2026-12-08

### 🧹 Nettoyage & Refactor

- **Calibration des réseaux** : suppression de la gestion des sessions « orphelines » (sans `network_id`) dans `networkCalibration.ts` : clé de regroupement `orphan|…`, recherche d'un réseau par son nom et création automatique d'un réseau, cette dernière déjà inatteignable. `network_id` est `NOT NULL` en base (vérifié en production : 93 sessions, aucune sans réseau). Les sessions sont désormais regroupées directement par `network_id`.

## [1.2.57] - 2026-12-07

### 🐛 Corrections

- **Release automatique** : `release.yml` vérifie séparément le tag et la release. Si le tag existe déjà (poussé à la main) mais pas la release, celle-ci est quand même publiée. Avant, la release était ignorée, comme pour les versions 1.2.55 et 1.2.56, créées ensuite à la main.

## [1.2.56] - 2026-12-07

### 🛠 Architecture

- Types de lignes Supabase centralisés : `DbSessionRecord`, `DbNetworkRecord`, `DbSubscriptionRecord`, `DbEstimationRecord` et `DbSettingsRecord` quittent `mappers.ts` pour être exportés depuis `types.ts`, comme l'indique CLAUDE.md.
- `networkCalibration.ts` dérive ses records des types `Db*` avec `Pick` au lieu de les redéfinir à la main.

## [1.2.55] - 2026-12-07

### 🧹 Nettoyage & Refactor

- **Typage et lint** : suppression des 4 directives `eslint-disable` évitables et des 2 `as any` (déstructuration avec préfixe `_`, type `Navigator & { standalone?: boolean }` pour iOS, mise à jour Supabase sans conversion forcée).

## [1.2.54] - 2026-12-07

### 🧹 Nettoyage & Refactor

- **Pré-remplissage N8N** : les appels de début et de fin de session partagent le délai d'attente (`requestWithTimeout`, erreur dédiée en cas de dépassement), les messages sous les champs (`fieldFeedback`, `noValueFeedback`) et la règle « champ non personnalisé » (`canAutofill`). Comportement et messages inchangés.

## [1.2.53] - 2026-12-07

### 🧹 Nettoyage & Refactor

- **Modale commune** : le composant `ui/Modal` remplace les quatre squelettes de fenêtre recopiés (nouvelle recharge, détail d'une recharge, édition d'un réseau, confirmation), avec des niveaux de superposition nommés et un fond identique.

### ✨ Nouveautés

- **Touche Échap** : elle ferme la fenêtre ouverte. Avec une confirmation par-dessus une autre fenêtre, seule la confirmation se ferme. Les fenêtres sont aussi annoncées comme dialogues aux lecteurs d'écran (`role="dialog"`).

## [1.2.52] - 2026-12-07

### 🧹 Nettoyage & Refactor

- **Tri des listes partagé** : le hook `useSortedList` et le composant `ui/SortMenu` remplacent la logique de tri et le menu « Trier » recopiés dans la liste des sessions et la liste des réseaux.

## [1.2.51] - 2026-12-07

### 🧹 Nettoyage & Refactor

- **Valeurs par défaut nommées** : nouveau module `services/defaults.ts` (`DEFAULT_BATTERY_CAPACITY_KWH` = 60, `DEFAULT_CHARGER_POWER_KW` = 50, `DEFAULT_RAMP_DOWN_THRESHOLD_PCT` = 80). Il remplace les nombres écrits en dur dans le podium des prix, l'estimation, le formulaire de session, la calibration, le moteur d'estimation et les réglages par défaut.

## [1.2.50] - 2026-12-07

### 🧹 Nettoyage & Refactor

- **Comparaison des libellés** : nouveau module `services/normalize.ts` (`normalizeText` : sans espaces autour, sans distinction de casse). Il remplace `normalizePaymentCard` et une dizaine de `trim().toLowerCase()` recopiés pour comparer cartes de paiement, noms de réseaux et lieux (moteur de tarification, abonnements, filtres de suggestions, formulaire de session, liste des sessions, calibration).
- Les comparaisons qui ne retiraient pas les espaces (lieu d'une visite précédente, libellé de réseau, nom de réseau dans la calibration) les ignorent désormais aussi.

## [1.2.49] - 2026-12-07

### 🧹 Nettoyage & Refactor

- **Heures partagées** : nouveau module `services/timeUtils.ts` (`parseTimeToMinutes`, `toTimeOfDay`, `toLocalTime`, `toLocalDay`). Il remplace les découpages manuels de « HH:MM » du moteur de tarification, du podium des prix, de l'historique et du résultat d'estimation.

### 🐛 Corrections

- **Moteur de tarification** : une heure de début passée au format « HH:MM » n'était pas reconnue (expression régulière mal échappée) et le prix était calculé comme à midi. Sans effet aujourd'hui, car tous les appels passent une date ISO, mais corrigé.

## [1.2.48] - 2026-12-07

### 🧹 Nettoyage & Refactor

- **Formats d'affichage partagés** : nouveau module `services/format.ts` (`formatMoney`, `formatSignedMoney`, `formatKwh`, `formatDuration`, `formatDate`, `formatDayMonth`, `formatTime`). Il remplace 6 copies de `formatMoney`, `sessionDetailFormat.ts` et les calculs d'heures et de minutes recopiés dans une dizaine de composants.
- **Affichage harmonisé** : les durées s'écrivent partout « 1h05 » ou « 45 min » (au lieu de « 1h 5m », « 1h5 » ou « 45min » selon l'écran), et les dates et heures en français. Une date « AAAA-MM-JJ » (début d'abonnement) est lue comme un jour local, et non à minuit UTC.

## [1.2.47] - 2026-12-07

### 🧹 Nettoyage & Refactor

- **Actions de la page Paramètres regroupées** : les boutons (prix du carburant, consommation moyenne, calibration des réseaux, courbes globales) et la mise à jour complète utilisent les mêmes étapes, réunies dans le hook `useSettingsActions`, qui remplace `useBulkSettingsUpdate` et les quatre fonctions dupliquées de `ChargingSettings`.

### 🐛 Corrections

- **Mise à jour complète** : si une étape échoue, un message « Mise à jour partielle » indique laquelle. Auparavant, l'échec était ignoré et l'app annonçait que tout avait réussi.

## [1.2.46] - 2026-12-07

### 🐛 Corrections

- **Erreurs visibles** :
  - si le chargement des données échoue au démarrage, un message le signale au lieu d'afficher une application vide ;
  - dans le détail d'une session, l'échec du recalcul de la part d'abonnement ou de la récupération du prix du carburant s'affiche, de même que l'absence de prix pour la date.
- **`useToast`** : l'objet `toast` garde la même référence d'un rendu à l'autre et peut servir de dépendance de hook.

## [1.2.45] - 2026-12-07

### ✨ Nouveautés

- **Économie réelle des abonnements** : le dashboard, l'onglet Abonnements d'un réseau et le détail d'une session affichent désormais ce que l'abonnement a réellement fait gagner sur la période. Pour chaque recharge, l'app calcule le prix sans abonnement (tarifs non abonnés du réseau) moins le prix payé, puis compare le total au coût mensuel (économie nette).

### 🐛 Corrections

- **Rentabilité des abonnements cohérente partout** : les trois vues utilisent un seul calcul (`services/subscriptionProfitability.ts`) et affichent le même seuil. Auparavant :
  - le détail d'une session comparait l'abonnement au tarif au kWh le moins cher du réseau, toutes plages horaires confondues, et ignorait les frais à la minute, à l'heure ou par session : son seuil était beaucoup trop élevé ;
  - le dashboard et l'onglet Abonnements ne comptaient pas les recharges du dernier jour de la période ;
  - le dashboard retrouvait le réseau par son nom, l'onglet prenait le réseau ouvert : une même carte pouvait afficher deux seuils différents.
- **Réseau de référence** : le seuil est calculé sur les tarifs du réseau où l'abonnement a été le plus utilisé (identifié par son UUID), indiqué à l'écran.
- **Historique des abonnements résiliés** : les périodes suivent le même découpage que la répartition des coûts, y compris pour un abonnement commencé un 29, 30 ou 31.
- **Carte de paiement** : une carte saisie avec une espace en trop est reconnue dans le calcul du seuil.
- **Modification de la carte d'un abonnement** : la répartition des coûts est recalculée pour l'ancienne carte comme pour la nouvelle.
- **Onglet Abonnements** : un enregistrement ou une suppression qui échoue affiche maintenant un message.

### 🛠 Architecture

- Les abonnements chargés par `App.tsx` sont transmis en props : le dashboard, l'onglet Abonnements et le détail d'une session ne les rechargent plus depuis Supabase. Suppression de `useSubscriptionBreakEven` et de `SubscriptionService.getById`, `getByNetworkName` et `getByPaymentCards`.

## [1.2.44] - 2026-12-07

### 🐛 Corrections

- **CI réparée (Gitleaks)** : le checkout récupère désormais tout l'historique (`fetch-depth: 0`). Avec un seul commit, Gitleaks ne trouvait pas la plage de commits poussée et l'étape échouait, ce qui empêchait aussi le build de s'exécuter. L'entrée `args`, que l'action ne reconnaît pas et ignorait, est supprimée.
- **Actions en Node 24** : `actions/checkout` v7, `actions/setup-node` v7, `gitleaks/gitleaks-action` v3 et `softprops/action-gh-release` v3, à la place des versions Node 20 dépréciées sur GitHub Actions.

## [1.2.43] - 2026-12-07

### 🧹 Nettoyage & Refactor

- **Logger simplifié** : suppression de `logger.debug`, `logger.group` et `logger.isDebugEnabled`, jamais appelés, ainsi que de la variable `VITE_ENABLE_DEBUG_LOGS`, qui n'avait donc aucun effet. Restent `logger.log` et `logger.warn` (actifs en développement) et `logger.error` (toujours actif). README et CLAUDE.md sont mis à jour.

## [1.2.42] - 2026-12-07

### 🧹 Nettoyage & Refactor

- **Code mort supprimé** :
  - composant `DataTable` et hook `useNetwork`, jamais importés ;
  - fonctions `estimateMileage` (la consommation se calcule à partir du kilométrage réel entre deux sessions), `calculateProfitabilityComparisons` (doublon de `buildSlotComparisons`), `normalizeStoredCurve` et le tooltip `CustomBarTooltip` ;
  - objets `estimationEngine` et `pricingEngine`, jamais utilisés : on importe directement les fonctions ;
  - prop `resultCount` de `SessionFilterPanel`, jamais lue.
- **CLAUDE.md** : recommande `findNetworkById` à la place de `useNetwork`, qui n'existe plus.

## [1.2.41] - 2026-12-07

### 🐛 Corrections

- **Estimation : informations manquantes affichées** : le résultat d'une estimation lisait des champs en snake_case (`duration_min`, `cost_min`, `applied_rule_name`, `calibrated_from_ha`…) alors que le moteur renvoie du camelCase. Ces champs restaient toujours vides : fourchettes min/max de durée, d'énergie et de coût, nom du tarif appliqué, badge de fiabilité « Courbe HA » / « Courbe globale » et détails de couverture SOC. Ils s'affichent désormais.
- **Typage** : `calculateEstimation` renvoie explicitement le type partagé `EstimationResult` (`types.ts`), utilisé aussi pour l'état d'`EstimationCalculator` et les props du composant de résultat, ce qui remplace deux types déclarés à la main.

## [1.2.40] - 2026-12-07

### 🧹 Nettoyage & Refactor

- **Instructions IA centralisées** : `CLAUDE.md` devient l'unique source d'instructions pour les assistants IA (stack, commandes, architecture, conventions, Supabase, PWA, règles). Il remplace `.github/copilot-instructions.md`, supprimé, en suivant ce que le code applique réellement.
- **README à jour** : version, Node.js ≥ 22, typage strict, mode hors ligne non pris en charge, éléments de tarif `per_hour`.

## [1.2.39] - 2026-12-07

### ⚙️ Améliorations

- **CI en Node 22** : le workflow de CI passe de Node 20 (fin de vie depuis avril 2026) à Node 22, la version minimale requise par `@supabase/supabase-js`.

## [1.2.38] - 2026-12-07

### ⚙️ Améliorations

- **ESLint 9** : passage d'ESLint 8 (plus maintenu) à ESLint 9.39 avec la configuration « flat » (`eslint.config.js`), qui remplace `.eslintrc.cjs` et `.eslintignore`. Le paquet `typescript-eslint` remplace `@typescript-eslint/parser` et `@typescript-eslint/eslint-plugin`, et `eslint-plugin-react-hooks` passe en v7. Les règles appliquées ne changent pas. `npm audit` ne signale plus aucune vulnérabilité.
- **`.prettierignore`** : exclut les fichiers locaux du CLI Supabase (`supabase/.temp`) de `format:check`.

## [1.2.37] - 2026-12-07

### 🧹 Nettoyage & Refactor

- **Code mort supprimé dans le formulaire de session** : la prop `lastSession` et la ref associée étaient mises à jour mais jamais lues.
- **Calcul du prix réseau d'une carte de session** : `useSessionCalculation` ne dépend plus que des champs effectivement utilisés, sans désactiver la règle `react-hooks/exhaustive-deps`.

## [1.2.36] - 2026-12-07

### 🧹 Nettoyage & Refactor

- **Formatage** : `EstimationResult.tsx` et `NetworkCard.tsx` sont reformatés avec Prettier. Ils faisaient échouer l'étape `format:check` de la CI depuis la version 1.2.20.

## [1.2.35] - 2026-12-07

### 🐛 Corrections

- **Champ « Réseau » de la nouvelle recharge** : vider le champ (au clavier ou avec la croix) ne fait plus réapparaître aussitôt un réseau. La sélection automatique d'un réseau selon le type de borne et la puissance ne se déclenche plus que lorsque ceux-ci sont modifiés.

## [1.2.34] - 2026-12-07

### 🛠 Architecture

- **SessionDetailModal découpé** (752 → 177 lignes) : chaque section du détail d'une session a son composant dans `sessions/detail/` (en-tête, aperçu, analyse tarifaire, rentabilité de l'abonnement, comparatif thermique, courbe de recharge, pied). La gestion de la courbe de recharge et le seuil de rentabilité de l'abonnement sont extraits dans les hooks `useSessionChargingCurve` et `useSubscriptionBreakEven`. Le comportement fonctionnel ne change pas.

## [1.2.33] - 2026-12-07

### 🛠 Architecture

- **AddSessionForm découpé** (1 355 → 562 lignes) : la logique d'auto-remplissage Home Assistant / N8N est extraite dans le hook `useN8nSessionAutofill`, les deux étapes du formulaire dans `sessions/form/SessionStartStep` et `SessionEndStep`, et le modèle du formulaire (type, valeurs par défaut, styles) dans `sessions/form/sessionFormModel.ts`. Le comportement fonctionnel ne change pas.

## [1.2.32] - 2026-12-07

### 🔐 Sécurité

- **Supabase à jour** : `@supabase/supabase-js` passe de 2.39.7 (version figée depuis le prototype initial) à `^2.120.0`, dans la même version majeure. `npm audit --omit=dev` ne signale plus aucune vulnérabilité dans les dépendances embarquées dans l'application.

## [1.2.31] - 2026-12-07

### 🧹 Nettoyage & Refactor

- **Identifiants générés côté client** : les règles tarifaires et les toasts utilisent désormais un utilitaire commun, `generateId()` (`services/ids.ts`), basé sur `crypto.randomUUID()`, avec une solution de repli hors HTTPS. Il remplace `Math.random().toString(36).substr(…)` (déprécié) et `Date.now()`, qui pouvait produire des doublons.

## [1.2.30] - 2026-12-07

### 🧹 Nettoyage & Refactor

- **Restes du prototype Google AI Studio supprimés** : injection inutilisée de `GEMINI_API_KEY` dans `vite.config.ts`, fichier `metadata.json`.
- **Service worker en double supprimé** : le `sw.js` à la racine n'était pas utilisé. Seul `public/sw.js` est servi et copié dans le build.

## [1.2.29] - 2026-12-07

### 🐛 Corrections

- **Enregistrement sans paramètres chargés** : si les paramètres du véhicule n'ont pas pu être chargés, l'enregistrement d'une session affiche un message clair au lieu de transmettre une valeur nulle aux calculs.

## [1.2.28] - 2026-12-07

### 🐛 Corrections

- **Icônes de l'application** : les fichiers `icon-192.png` et `icon-512.png`, corrompus, sont régénérés à partir de `icon.svg`. Ajout d'une icône `maskable` à fond plein pour Android et d'une icône `apple-touch-icon.png` (180×180) pour iOS, qui n'accepte pas le SVG. Le manifest déclare chaque icône avec sa taille et son usage réels.

## [1.2.27] - 2026-12-07

### 🧹 Nettoyage & Refactor

- **Typage des formulaires** : les types `NetworkForm` et `SavedEstimationInput` omettaient un champ inexistant (`created_at`) au lieu de `createdAt`. `NetworkManager` et `NetworkEditModal` réutilisent désormais `NetworkForm`.
- **Interfaces dupliquées supprimées** : `ComputeNetworkPriceParams` et `ComputeNetworkPriceResult`, inutilisées dans `networkService.ts`. Seules celles de `pricingEngine.ts` restent.

## [1.2.26] - 2026-12-07

### 🧹 Nettoyage & Refactor

- **Exclusion de SoWatt centralisée** : la liste des cartes et réseaux obsolètes exclus des suggestions est regroupée dans `services/suggestionFilters.ts`, au lieu d'être copiée dans `App`, `SessionList` et `AddSessionForm`. Le comportement fonctionnel ne change pas.

## [1.2.25] - 2026-12-07

### 🔐 Sécurité

- **Dépendances** : `npm audit fix` passe de 17 vulnérabilités (1 critique, 4 hautes, 12 modérées) à 5 modérées. Mises à jour sans rupture, notamment de `vite`, `ws` (embarqué par Supabase), `cross-spawn`, `brace-expansion`, `source-map-js` et `@typescript-eslint/*`. Les 5 restantes sont liées à ESLint 8 et demandent une migration vers une version majeure.

## [1.2.24] - 2026-12-07

### 🐛 Corrections

- **Édition des tarifs annulée** : annuler la modification d'un réseau ne laisse plus les règles tarifaires modifiées dans la liste. Le formulaire travaille désormais sur une copie profonde des règles, et toutes les mises à jour sont immuables.
- **Gratuité au démarrage** : le bouton « 30 min offertes » et le champ de durée de gratuité modifiaient un champ mal nommé (`free_start_minutes`) et restaient sans effet. Ils mettent maintenant à jour `freeStartMinutes`, qui est bien enregistré.
- **Seuil de déclenchement des éléments de prix** : la saisie du seuil (`thresholdStart`) est de nouveau prise en compte et enregistrée.

## [1.2.23] - 2026-12-07

### 🧹 Nettoyage & Refactor

- **Icône de tri des réseaux** : `NetworkManager` utilise le composant partagé `ui/SortIcon` au lieu d'une copie définie dans son corps, sans modification du comportement fonctionnel.

## [1.2.22] - 2026-12-07

### 🛠 Architecture

- **TypeScript strict activé** : ajout de `strict` dans `tsconfig.json` et correction des six erreurs révélées (formateur d'infobulle du graphique AC/DC, moyens de paiement optionnels dans le formulaire d'estimation, typage du formulaire de réseau, enregistrements de l'API carburant), sans modification du comportement fonctionnel.

## [1.2.21] - 2026-10-29

### ✨ Nouveautés

- **Tarifs des réseaux plus lisibles** : affichage de la plage horaire et du moyen de paiement sur la même ligne que le prix.

## [1.2.20] - 2026-10-29

### ✨ Nouveautés

- **Historique des estimations enrichi** : affichage du début et de la fin estimés, de la puissance de la borne, du pourcentage rechargé et du prix unitaire sous le coût total.
- **Réseaux suggérés plus pertinents** : classement des chips selon l'utilisation réelle et la récence, exclusion de SoWatt des suggestions, et choix du réseau complet depuis la liste après sélection d'un chip.
- **Carte de paiement préremplie** : proposition de la carte utilisée lors de la dernière session sur le réseau choisi, ou de l'unique carte configurée dans ses tarifs.
- **Évolution mensuelle clarifiée** : dépenses d'électricité et économies comparées sur une même échelle, avec le pourcentage d'économies dans l'infobulle.

### 🐛 Corrections

- **Moyens de paiement obsolètes masqués** : retrait de SoWatt et de ses variantes des suggestions de cartes et des filtres.
- **Fin de charge estimée** : calcul à partir de l'heure de début choisie dans le formulaire.
- **Type des statistiques du formulaire** : suppression d'une propriété `stats` inutilisée qui acceptait un type incompatible avec sa valeur nullable.

## [1.2.19] - 2026-09-03

### 🛠 Architecture

- **AddSessionForm découpé** : extraction de l'en-tête du modal, de la barre d'actions et de l'affichage des retours N8N dans des composants dédiés, sans modification du comportement fonctionnel.

## [1.2.18] - 2026-09-03

### 🔒 Sécurité

- **Accès Supabase sécurisé** : activation effective de la RLS, suppression des policies publiques permissives, restriction des grants `anon` et contrôle des accès par whitelist pour l'espace partagé de la voiture.
- **Whitelist protégée** : les utilisateurs authentifiés peuvent uniquement gérer leur propre profil et ne peuvent pas modifier le champ `is_allowed`.

### ⚙️ Maintenance

- **Correctifs de dépendances** : mise à jour du lockfile après exécution de `npm audit fix`.

## [1.2.17] - 2026-09-03

### 🐛 Corrections

- **Chargement Tailwind conforme à la production** : suppression du CDN `cdn.tailwindcss.com` au profit de l'intégration PostCSS locale.
- **Dimensions Recharts stabilisées** : ajout de dimensions explicites et de contraintes de largeur minimale sur les graphiques du tableau de bord pour éviter les avertissements `width(-1)` et `height(-1)` au premier rendu.
- **Contrats N8N typés** : distinction des réponses `startSession` et `endSession`, avec des champs de batterie et indicateurs toujours correctement définis.
- **Dépendances React Hooks corrigées** : suppression de la dépendance implicite à l'objet `form` dans l'effet de résolution du réseau.

### ⚙️ Améliorations

- **Chargement différé des écrans** : les vues Dashboard, Historique, Réseaux, Estimation, Paramètres et la modale d'ajout sont désormais chargées à la demande.
- **Découpage du bundle** : séparation des dépendances React, Recharts et Supabase en chunks dédiés pour améliorer le chargement initial et la mise en cache.
- **Données navigateurs actualisées** : mise à jour de `caniuse-lite` et `baseline-browser-mapping` pour maintenir Browserslist à jour.

## [1.2.16] - 2026-08-08

### ✨ Nouveautés

- **Import de courbe proposé après l'enregistrement** : après la création d'une nouvelle recharge sans courbe, l'application propose d'importer immédiatement les données de puissance et de SOC via N8N.
- **Import CSV Home Assistant unifié** : l'import d'un fichier CSV suit désormais le même pipeline de validation, sauvegarde et calibration que l'import N8N.

### 🐛 Corrections

- **Recharge préservée si l'import de courbe échoue** : une réponse N8N vide, invalide ou sans points exploitables ne bloque plus l'enregistrement de la session. L'import est signalé comme une opération secondaire via une notification.
- **Brouillon supprimé après sauvegarde** : le brouillon de session ne peut plus être recréé pendant la confirmation d'import N8N, ce qui supprime l'alerte erronée « Recharge en cours... » sur le tableau de bord.
- **Erreurs N8N explicites** : les réponses vides, JSON invalides et erreurs HTTP affichent maintenant un message compréhensible au lieu d'une erreur technique de parsing.

### 🛠 Architecture

- **Source unique Home Assistant/N8N** : création de `HomeAssistantService`, qui centralise les appels `startSession`, `endSession` et l'import de courbe N8N, ainsi que l'import CSV Home Assistant.
- **Protocole et données unifiés** : la construction des requêtes, le parsing des réponses, la validation des mesures, les logs et la persistance des courbes sont partagés par tous les parcours de l'application.

## [1.2.15] - 2026-08-03

### ✨ Nouveautés

- **Sélection rapide de borne dans AddSessionForm** : ajout de chips rapides pour le type de borne et la puissance, afin d’accélérer la saisie et améliorer le confort d’utilisation.
- **Alignement avec les filtres de sessions** : les chips de puissance utilisent désormais les mêmes valeurs que celles déjà proposées dans le filtre “Puissance (kW)”, pour garantir une cohérence globale dans l’application.

### 🐛 Corrections

- **Préservation des valeurs modifiées manuellement** : le type de borne et la puissance saisis à la main sont désormais conservés lors de l’enregistrement d’une session.
- **Association correcte au réseau existant** : la logique de sélection privilégie maintenant le réseau existant correspondant au type et à la puissance sélectionnés, évitant les mauvaises correspondances et les doublons.

## [1.2.14] - 2026-07-20

### 🐛 Corrections

- **Valeurs décimales N8N sur sliders batterie** : les pourcentages `startBatteryPercent` et `endBatteryPercent` sont désormais arrondis à l'entier (clampés entre 0 et 100) avant injection dans les sliders, pour éviter les erreurs liées aux décimales non autorisées.

## [1.2.13] - 2026-07-13

### ✨ Nouveautés

- **Récupération N8N par champ dans AddSessionForm** : l'écran de saisie applique désormais une logique claire par donnée métier (`Batterie Départ`, `Batterie Fin`, `Kilométrage`) avec badges et messages contextualisés au bon champ.
- **Boutons refresh locaux par input** : ajout d'un bouton `Refresh` directement sur chaque champ alimenté par N8N (Batterie Départ, Batterie Fin, Kilométrage) pour forcer une nouvelle récupération sans dépendre d'un contrôle global.
- **Suppression du bouton global "Forcer N8N"** : simplification de l'UX pour éviter la confusion entre action globale et action ciblée.

### 🐛 Corrections

- **Payload N8N aligné sur le format réel** : parsing prioritaire des clés explicites (`vehicleTotalKm`, `startBatteryPercent`, `endBatteryPercent`) avec fallback robuste, afin d'éviter les ambiguïtés d'extraction.
- **Mise à jour de `vehicleTotalKm` depuis `endSession`** : le refresh de l'étape de fin peut désormais aussi appliquer le kilométrage si la donnée est présente dans la réponse.
- **Messages métier explicites** : remplacement des libellés techniques (`startSession`, `endSession`) par des messages orientés champ (ex. `Donnée Batterie Fin récupérée depuis N8N.`).

### ⚙️ Améliorations

- **Auto-récupération conservée à l'arrivée sur les étapes** : les fetch automatiques restent actifs à l'ouverture de chaque page, et les actions manuelles viennent en complément.
- **Feedbacks séparés par champ** : séparation des états de feedback pour éviter les messages croisés (ex. message Batterie Départ affiché sous Kilométrage).
- **Gestion d'erreurs plus lisible** : distinction explicite entre webhook non configuré, N8N inaccessible (réseau/CORS), timeout, erreur HTTP et donnée absente/invalide.

## [1.2.12] - 2026-06-12

### 🔄 Refactor global

- Migration globale du frontend vers la convention camelCase.
- Remplacement des clés snake_case par camelCase dans l’ensemble du frontend (ex : power_kw → powerKw, charger_type → chargerType, pricing_rules → pricingRules, sample_count → sampleCount, battery_capacity_kwh → batteryCapacityKwh, payment_card → paymentCard, start_time_snapshot → startTimeSnapshot, etc.).
- Mise à jour de nombreux composants, hooks et services pour s’aligner sur le nouveau modèle de données.
- Harmonisation des usages de Session, Network et Subscription côté UI.
- Consolidation de la couche mappers pour la conversion DB (snake_case) ↔ frontend (camelCase).

### 🐛 Corrections

- Correction de la source de uniquePaymentMethods pour éviter les incohérences de cartes de paiement.
- Passage correct de batteryCapacityKwh dans NetworkManager et ses composants enfants.
- Ajustement des dépendances dans AddSessionForm pour éviter des effets obsolètes.
- Correction des payloads de création de réseau alignés avec le nouveau modèle camelCase.

### ✨ Nouveautés

- **Multi-tenancy via Supabase RLS** : Sécurisation complète des données par utilisateur. Chaque utilisateur ne voit et ne modifie que ses propres sessions, réseaux, abonnements et paramètres.
- **Refactoring CamelCase Global** : Uniformisation de toute la base de code frontend vers la convention `camelCase`, avec une couche de mapping (`mappers.ts`) centralisée pour la communication avec la base de données (toujours en `snake_case`).

### 🛠 Architecture

- **Mappers Centralisés** : Introduction de `services/mappers.ts` pour isoler les transformations de données entre l'UI et la BDD.
- **Services Renforcés** : Tous les services API intègrent désormais le mapping systématique et le support natif du multi-tenant.

---

## [1.2.11] - 2026-05-16

### ✨ Nouveautés

- **Auto-remplissage du SOC fin de recharge via N8N** : lors du passage à l'étape 2 du formulaire, un appel est envoyé au webhook `VITE_HA_WEBHOOK_GETVALUES_URL` avec `value=endSession`. Si N8N retourne un champ `endBatteryPercent`, le slider "Batterie Fin" est pré-rempli automatiquement avec badge de confirmation (succès / manquant), à l'identique du comportement existant pour `startBatteryPercent`.
- **Calcul automatique de la durée de session** : lors du passage à l'étape 2, si le champ durée est vide, il est pré-rempli automatiquement par différence entre `startTime` et l'heure courante (arrondi à la minute), sans appel réseau.

### 🐛 Corrections

- **`consumption_kwh_100km` null après saisie incorrecte** : le calcul de consommation retourne `null` lorsque le delta SOC entre la fin de la session précédente et le début de la session courante est négatif ou inférieur à 3% (seuil `MIN_SOC_DELTA_PCT`). Ce comportement est intentionnel — corriger les valeurs de SOC dans le formulaire "Modifier" suffit à recalculer la consommation.

### ⚙️ Améliorations

- Le badge N8N "manquant" sur `endBatteryPercent` s'affiche dès que N8N a répondu sans fournir de valeur utilisable (clé absente, nulle ou invalide), et non plus uniquement si la clé est présente avec une valeur nulle.

---

## [1.2.10] - 2026-04-28

### ✨ Nouveautés

- **Cartes de paiement issues des abonnements** : `uniquePaymentMethods` fusionne désormais les cartes extraites de l'historique des sessions et celles définies dans la table `subscriptions` (via `SubscriptionService.getAll()`). Une carte d'abonnement est ainsi proposée dès la première session, sans attendre qu'elle apparaisse dans l'historique.
- **Tri des cartes de paiement par fréquence d'utilisation** : les cartes les plus souvent utilisées apparaissent en premier dans l'autocomplete et les chips rapides. À égalité (ou pour les cartes sans session), tri alphabétique sans casse en fallback — corrige le classement erroné de "eBorn" en fin de liste.

### 🐛 Corrections

- Correction de `SubscriptionService.getByPaymentCards([])` qui retournait un tableau vide sur un appel avec tableau vide : remplacé par `SubscriptionService.getAll()` pour charger tous les abonnements.

### 🧹 Nettoyage & Refactor

- Ajout de `SubscriptionService.getAll()` dans `subscriptionService.ts` : requête directe sans filtre sur `payment_card`.
- `loadData()` dans `App.tsx` charge désormais les abonnements en parallèle (`Promise.all`) et alimente `savedSubscriptions`.

## [1.2.9] - 2026-04-28

- **Vision actionnable par abonnement actif** : pour chaque abonnement actif, la carte affiche le nombre de sessions sur la période mensuelle en cours, les kWh cumulés, le seuil de rentabilité estimé, le reste à parcourir en kWh, et un accès direct à l'historique filtré par carte.

### ⚙️ Améliorations

## [1.2.8] - 2026-04-24

- **Lecture plus claire de la courbe de charge** : l'onglet statistiques réseau distingue maintenant `Début ralentissement` et `Seuil durable (75% pic)` avec deux repères séparés sur le graphe SOC → puissance.

## [1.2.7] - 2026-04-24

- **Version visible dans l'interface** : l'application affiche désormais `vX.Y.Z` dans son shell desktop et mobile, alimenté automatiquement depuis `package.json` au build.
- **Workflow CI GitHub** : ajout de `.github/workflows/ci.yml` pour exécuter automatiquement installation, vérification du format, TypeScript, lint et build sur `push` et `pull_request`.

## [1.2.6] - 2026-04-24

### ⚙️ Améliorations

- **Périodes d'abonnement plus robustes** : `getSubscriptionPeriod()` n'utilise plus de boucle de 10 ans. Le calcul est désormais arithmétique, plus fiable, et gère correctement les mois courts / fins de mois.
- **Nettoyage final des agrégations** : suppression des derniers `reduce()` du code applicatif au profit de boucles explicites dans les services coeur, le parsing et plusieurs composants dashboard.

### 🧹 Nettoyage & Refactor

- **Audit de fin de lot** : l'état d'avancement dans `audit app.md` a été mis à jour ; la seule réserve restante côté audit est la pagination Supabase réelle si l'historique grossit fortement.

### 🔐 Sécurité

- Externalisation des variables d'environnement Supabase : `services/supabaseClient.ts` utilise désormais `import.meta.env.VITE_SUPABASE_URL` et `import.meta.env.VITE_SUPABASE_ANON_KEY` (ajout de la référence de types Vite et vérification runtime).
- Ajout de `.env` et `.env.local` dans `.gitignore` pour éviter de committer des secrets.

### 🛑 Avant push

- Important : si `.env.local` est déjà commité dans le dépôt, le retirer (`git rm --cached .env.local`) avant de pousser en production.

## [1.2.6] - 2026-04-28

### 🐛 Corrections

- **`threshold_start` ignoré dans le calcul tarifaire** : les éléments `per_minute` / `per_hour` assortis d'un seuil (ex : `threshold_start: 600` = gratuit les 600 premières minutes) n'étaient pas pris en compte lors de l'estimation. La durée estimée de la recharge (calculée depuis `refEnergyKwh` et la puissance du réseau) est désormais comparée au seuil : si la durée < seuil, le coût est 0 ; si la durée > seuil, seule la fraction dépassante est facturée. Exemple eBorn nuit : 101 min de charge < 600 min → `0.05 €/min` annulé → tarif Fulli nuit = 0.40 €/kWh (et non 0.536).
- **Absence de comparaison entre plages horaires et "Toute la journée"** : quand une règle abonnement a une plage spécifique (ex : 20:00–08:00) mais qu'aucune règle de référence n'existe pour cette même plage, le tableau n'affichait aucune comparaison. `buildSlotComparisons` utilise désormais la règle de référence "Toute la journée" (`time_range: null`) comme fallback, permettant de comparer Fulli nuit et Fulli jour contre le tarif CB standard.

### 🧹 Nettoyage & Refactor

- `services/subscriptionService.ts` : `elementToEffectivePerKwh(element, powerKw, estimatedEnergyKwh?)` et `extractEffectivePerKwh(rule, powerKw, estimatedEnergyKwh?)` acceptent désormais l'énergie estimée pour la gestion des seuils. `buildSlotComparisons` expose un 5e paramètre optionnel `estimatedEnergyKwh` et un `fallbackRefRule` pour le matching sans plage exacte.
- `components/networks/form/SubscriptionsTab.tsx` : `refEnergyKwh` (calculé depuis `battery_capacity_kwh`) est transmis à `buildSlotComparisons`.

---

## [1.2.5] - 2026-04-22

### ⚙️ Améliorations

- **Label de référence énergétique dans l'onglet Abonnements** : l'indication de conversion affiche désormais `Tarifs estimés pour ~36 kWh (20→80%)` (calculé depuis la capacité batterie nette configurée dans les paramètres) au lieu de l'ancienne mention technique `conversion €/h → €/kWh via 100.0 kW moy. calibrée`. Si `battery_capacity_kwh` n'est pas disponible, le fallback technique est conservé.

### 🧹 Nettoyage & Refactor

- Propagation de `battery_capacity_kwh` (depuis `UserSettings`) via la chaîne `App.tsx` → `NetworkManager` → `NetworkEditModal` → `SubscriptionsTab` en prop optionnelle `batteryCapacityKwh?: number`.

---

## [1.2.4] - 2026-04-21

### ✨ Nouveautés

- **Comparaison tarifaire par plage horaire** : l'onglet _Abonnements_ affiche désormais un tableau de comparaison ligne par ligne entre chaque règle abonné et la règle de référence correspondante (même `time_range`). Pour IZIVIA Standard, la plage jour et la plage nuit sont analysées séparément.
- **Conversion automatique `per_hour` / `per_minute` → €/kWh** : les tarifs horaires et à la minute sont convertis en équivalent €/kWh estimé à la puissance nominale du réseau (ex : 5 €/h ÷ 24 kW = 0.208 €/kWh), avec mention de la puissance de référence dans l'UI.
- **Seuil de rentabilité en sessions** : quand deux plages ont le même tarif kWh mais des frais fixes différents (`session_fee`), le seuil est exprimé en nombre de sessions mensuelles plutôt qu'en kWh (ex : `> 5 sess./mois` avec économie de `1.00 €/sess.`).
- **Colonne "Rentable si"** unifiée : chaque ligne du tableau affiche selon le cas — seuil en kWh/mois, seuil en sessions/mois avec l'économie par session, "Frais sup. en abo" ou "Sans avantage kWh".

### 🐛 Corrections

- **Doublons dans la liste d'abonnements** : quand une même carte de paiement (ex : "IZIVIA Standard") apparaissait dans plusieurs règles `is_subscription` (plages jour et nuit), `subPaymentCards` la contenait en double → `getByPaymentCards` remontait l'abonnement dupliqué → 2 entrées identiques affichées. Corrigé par déduplication via `Set`.

### 🧹 Nettoyage & Refactor

- `services/subscriptionService.ts` : nouvelles fonctions exportées `elementToEffectivePerKwh`, `extractEffectivePerKwh`, `extractSessionFee`, `formatTimeRange`, `buildSlotComparisons` + interface `SlotComparison` (avec `breakEvenKwh`, `breakEvenSessions`, `feeSavingPerSession`).
- `components/networks/form/SubscriptionsTab.tsx` : remplacement de l'ancienne section "Dates & tarification" par le tableau multi-plages ; `bestBreakEvenKwh` (minimum parmi les slots) pilote les badges de rentabilité de la période.

---

## [1.2.3] - 2026-04-21

### ✨ Nouveautés

- **Autofill N8N au démarrage d'une session** : `AddSessionForm` interroge désormais `VITE_HA_WEBHOOK_GETVALUES_URL` avec `time=<UTC ISO>` et `value=startSession` pour récupérer automatiquement `vehicleTotalKm` et `startBatteryPercent` à l'ouverture d'une nouvelle recharge.
- **Parsing webhook robuste** : le formulaire accepte des réponses JSON ou texte, gère les nombres en `string` ou `number`, détecte la présence de clés nulles, et applique les valeurs seulement si l'utilisateur n'a pas déjà repris la main sur le champ.
- **Badges visuels N8N dans le formulaire** : ajout d'un composant réutilisable `N8nBadge` avec trois états `loading`, `success` et `missing` (logo barré si N8N n'a trouvé aucune valeur), affiché sur `Batterie Départ` et `Kilométrage`.
- **`RangeSlider` extensible** : ajout de `labelAccessory` pour afficher de petits badges ou indicateurs directement dans le header du slider, sans dupliquer le markup dans chaque écran.
- **Panneau "Actions & Synchronisation"** : nouveau composant `ActionsPanel` dans les paramètres, regroupant recalcul conso EV, récupération du prix carburant, synchronisation de l'historique carburant, recalibration réseau et reconstruction des courbes globales.
- **Action globale "Tout mettre à jour"** : ajout d'un flux groupé qui enchaîne calcul de conso EV, prix carburant, sync historique, recalibration des réseaux et reconstruction des courbes globales du véhicule.

### ⚙️ Améliorations

- **Auto-save des paramètres** : `ChargingSettings` enregistre désormais automatiquement les réglages avec debounce, affiche un état `Enregistrement...` puis un badge `Enregistré`, et supprime le bouton manuel de sauvegarde.
- **Recalibration réseau après CRUD session** : `App.tsx` déclenche maintenant `syncNetworkCalibration(userSettings)` après ajout et suppression d'une session pour garder les paramètres physiques cohérents avec l'historique courant.
- **Préservation des saisies utilisateur** : les valeurs N8N ne remplacent plus un kilométrage ou un SOC de départ déjà modifié manuellement ; les badges sont réinitialisés dès qu'un champ ou l'heure de début change.

### 🧹 Nettoyage & Refactor

- **Réorganisation des paramètres** : séparation plus nette entre `ThermalSettingsSection`, `VehicleSettingsSection` et `ActionsPanel` pour alléger `ChargingSettings` et clarifier les responsabilités UI.
- **Fiabilisation de `npm run fix`** : suppression des warnings ESLint restants sur `SessionDetailModal`, `GlobalChargingCurvesCard`, `SubscriptionsTab` et alignement des composants associés (`NetworkEditModal`, `SubscriptionTab`, typage `import.meta.env`).

## [1.2.2] - 2026-04-20

### 📝 Documentation

- **README.md** entièrement réécrit : badges version/stack, liste des fonctionnalités, tableau stack technique, commandes dev, variables d'environnement, arborescence du projet, lien vers schema.sql et CHANGELOG.
- **`.github/copilot-instructions.md`** mis à jour : entités `Subscription` + `SubscriptionService` ajoutées, section _Gestion des Abonnements_ (UUID, prorata, portée multi-réseau), moteur de tarification enrichi (`is_subscription`, `refPerKwh`), anti-pattern UUID ajouté, commande `npm run fix`.
- **`.github/schema.sql`** mis à jour : table `subscriptions` complète avec RLS, colonnes `subscription_cost_share` et `subscription_id` sur `charging_sessions`.

---

## [1.2.1] - 2026-04-20

### ✨ Nouveautés

- **Lien abonnement par UUID** : chaque session stocke désormais `subscription_id` (UUID FK vers `subscriptions`). Toutes les lookups utilisent cet UUID — plus aucune comparaison de texte sur `payment_card` ou `network_name`.
- **Carte de paiement comme clé de répartition** : le coût mensuel est réparti sur _toutes_ les sessions utilisant la carte liée à l'abonnement, tous réseaux confondus (ex : carte Fulli couvre IONITY, eBorn, SGA Automation…).
- **Abonnements visibles sur tous les réseaux** : l'onglet _Abonnements_ charge par `payment_card` (insensible à la casse), donc un abonnement Fulli créé sur SGA Automation apparaît aussi sur eBorn et les autres réseaux compatibles.
- **Estimation SessionCard enrichie** : quand la règle simulée est un abonnement (`is_subscription`), le badge _Estimé_ affiche le tarif au seuil de rentabilité (`refPerKwh`) au lieu du tarif abonné brut.
- **Script SQL de synchronisation globale** : le recalcul complet de `subscription_id` + `subscription_cost_share` peut être exécuté directement dans l'éditeur SQL Supabase sans passer par l'application.

### 🗄️ Migration SQL requise

```sql
-- Clé étrangère vers l'abonnement (remplace la comparaison texte)
ALTER TABLE charging_sessions
  ADD COLUMN IF NOT EXISTS subscription_id UUID REFERENCES subscriptions(id) ON DELETE SET NULL;
```

**Script de synchronisation complète (à exécuter après migration ou pour un recalcul global) :**

```sql
-- 1. Reset
UPDATE charging_sessions
SET subscription_cost_share = NULL,
    subscription_id         = NULL;

-- 2. Calcul et attribution
WITH matches AS (
  SELECT
    cs.id            AS session_id,
    cs.kwh_recharged,
    s.id             AS subscription_id,
    s.monthly_cost,
    CASE
      WHEN EXTRACT(day  FROM cs.start_time::date) >= EXTRACT(day  FROM s.start_date::date)
      THEN (EXTRACT(year  FROM cs.start_time::date) - EXTRACT(year  FROM s.start_date::date))::int * 12
         + (EXTRACT(month FROM cs.start_time::date) - EXTRACT(month FROM s.start_date::date))::int
      ELSE (EXTRACT(year  FROM cs.start_time::date) - EXTRACT(year  FROM s.start_date::date))::int * 12
         + (EXTRACT(month FROM cs.start_time::date) - EXTRACT(month FROM s.start_date::date))::int - 1
    END AS period_idx
  FROM charging_sessions cs
  JOIN subscriptions s ON cs.payment_card ILIKE s.payment_card
  WHERE cs.start_time::date >= s.start_date::date
    AND (s.end_date IS NULL OR cs.start_time::date <= s.end_date::date)
),
totals AS (
  SELECT subscription_id, period_idx, SUM(kwh_recharged) AS total_kwh
  FROM matches
  GROUP BY subscription_id, period_idx
)
UPDATE charging_sessions cs
SET subscription_id         = m.subscription_id,
    subscription_cost_share = ROUND((m.kwh_recharged / t.total_kwh * m.monthly_cost)::numeric, 4)
FROM matches m
JOIN totals t USING (subscription_id, period_idx)
WHERE cs.id = m.session_id;
```

### 🧹 Nettoyage & Refactor

- `types.ts` : `subscriptionId?: string | null` ajouté à `ChargingSession`.
- `services/mappers.ts` : lecture de `subscription_id` → `subscriptionId`.
- `services/subscriptionService.ts` : `SubscriptionService.getById(id)` + `getByPaymentCards(cards[])` (ilike via `.or()`) ; `syncAllSubscriptionCosts` écrit `subscription_id` et remet à null les deux colonnes au reset.
- `components/SessionDetailModal.tsx` : `useEffect` abonnement utilise `session.subscriptionId` → `getById()` (fini la comparaison texte + date).
- `components/networks/form/SubscriptionsTab.tsx` : `filterSessionsForPeriod` filtre par `s.subscriptionId === sub.id`.
- `components/sessions/SessionCard.tsx` : badge _Estimé_ affiche `refPerKwh` (seuil) quand `isSubscription`, avec tooltip précisant le tarif abonné d'origine.

---

## [1.2.0] - 2026-04-19

### ✨ Nouveautés

- **Onglet Abonnements dédié** : chaque réseau possède un onglet _Abonnements_ (visible uniquement en mode édition) avec un CRUD complet : ajout, modification et suppression de périodes d'abonnement historisées (carte de paiement, coût mensuel, dates de début/fin, notes optionnelles).
- **Abonnement lié au nom du réseau** (et non à un ID de borne) : un abonnement couvre automatiquement toutes les variantes de puissance d'un même opérateur (ex : IONITY 350 kW, 200 kW, 50 kW).
- **Historique contractuel** : les abonnements sont persistés dans une table `subscriptions` dédiée (une ligne = une période contractuelle), permettant de tracer l'évolution des tarifs dans le temps indépendamment des règles de tarification.
- **Répartition prorata du coût mensuel** : pour chaque période mensuelle glissante (ex : 14 avr → 13 mai), le coût d'abonnement est réparti sur toutes les sessions de la période au prorata des kWh rechargés et persisté dans `subscription_cost_share`.
- **Historique de rentabilité (abonnements résiliés)** : l'onglet _Abonnements_ affiche toutes les périodes passées d'un contrat résilié, chacune avec ses kWh et son badge _Rentable / Manque X kWh_.
- **Coût total réel** : les calculs d'économie et de `costPerKwh` intègrent désormais la part d'abonnement pour refléter le coût économique réel de chaque session.
- **Synchronisation manuelle** : bouton de recalcul des quotes-parts dans l'_Analyse tarifaire_ de la modal session (icône violette à côté du titre).
- **Synchronisation automatique** : après chaque CRUD session, abonnement ou mise à jour réseau, toutes les parts sont recalculées.

### 📊 Analyse tarifaire enrichie (SessionDetailModal)

- **Prix Réel** : décomposé en `⚡ Électricité X.XXX €/kWh` + `★ Abonnement +X.XXX €/kWh`.
- **Prix Réseau** : enrichi avec les informations d'abonnement si la session est couverte :
  - coût mensuel, badge _Rentable / Manque X kWh_ (couleur verte/orange)
  - kWh rechargés ce mois (déduits de la quote-part stockée)
  - seuil de rentabilité en kWh, tarif effectif au seuil

### 🗄️ Migration SQL requise

```sql
-- Colonne de répartition sur les sessions
ALTER TABLE charging_sessions ADD COLUMN IF NOT EXISTS subscription_cost_share NUMERIC DEFAULT NULL;

-- Table des abonnements (network_name remplace network_id pour couvrir toutes les variantes)
CREATE TABLE IF NOT EXISTS subscriptions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  network_name TEXT NOT NULL,
  payment_card TEXT NOT NULL,
  monthly_cost NUMERIC NOT NULL,
  start_date   DATE NOT NULL,
  end_date     DATE DEFAULT NULL,
  notes        TEXT DEFAULT NULL
);

-- RLS
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can manage subscriptions" ON subscriptions FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Anon users can manage subscriptions" ON subscriptions FOR ALL TO anon USING (true) WITH CHECK (true);
```

### 🧹 Nettoyage & Refactor

- `services/subscriptionService.ts` (nouveau) : `getSubscriptionPeriod`, `computeBreakEvenKwh`, `extractPerKwhPrice`, `findReferencePerKwh`, `syncAllSubscriptionCosts` + `SubscriptionService` CRUD via table `subscriptions`. Précision de stockage des quotes-parts portée à 4 décimales.
- `types.ts` : interface `Subscription` avec `network_name` (pas `network_id`) ; `subscriptionCostShare` sur `ChargingSession`.
- `services/mappers.ts` : lecture de `subscription_cost_share` depuis `DbSessionRecord`.
- `services/sessionCalculations.ts` : `enrichSession` utilise `totalSessionCost = sessionCostEur + subscriptionCostShare`.
- `components/networks/form/SubscriptionsTab.tsx` (nouveau) : CRUD + analyse de rentabilité, agrège les sessions de toutes les variantes de puissance du réseau.
- `components/networks/NetworkEditModal.tsx` : 3ème onglet _Abonnements_ (mode édition uniquement), prop `allSessions` ajoutée.
- `components/networks/form/NetworkConfigTab.tsx` : suppression des anciens champs subscription de `PricingRule`.
- `components/networks/form/NetworkStatsTab.tsx` : suppression de l'ancienne section seuil de rentabilité.
- `components/SessionDetailModal.tsx` : décomposition Prix Réel, détail break-even dans Prix Réseau, bouton synchro abonnement.

---

## [1.1.4] - 2026-04-19

### 🐛 Corrections

- **Courbe de charge globale — puissance irréaliste à 100% SOC** : le lissage par max de voisinage était appliqué à chaque appel de `mergeMaxChargingCurve`, provoquant une dérive cumulative vers le haut (ex: ~25 kW à 100% SOC au lieu de ~6 kW). `mergeMaxChargingCurve` conserve désormais uniquement le max brut par bucket SOC, sans aucun lissage.
- **Courbe crénelée après suppression du lissage intermédiaire** : les sessions couvrant des plages SOC différentes laissaient des creux alternés dans la courbe agrégée. Résolu par l'ajout d'une nouvelle fonction `smoothChargingCurve()`, appliquée une seule et unique fois sur la courbe finale (après l'ensemble des merges).
- **`charging_points` stockés en string JSON non parsés** : lors du recalcul des courbes globales, les `charging_points` sérialisés en chaîne (format Home Assistant via N8N) n'étaient pas désérialisés, produisant une courbe vide. Corrigé via `normalizeChargingPoints` qui gère les deux formats (tableau ou string JSON).

### 🧹 Nettoyage & Refactor

- **Dédoublonnage de `normalizeChargingPoints`** : la fonction était dupliquée (`normalizeStoredChargingPoints` dans `settingsService.ts` et `normalizeChargingPoints` dans `mappers.ts`). La version de `mappers.ts` est désormais exportée et réutilisée dans `settingsService.ts`.
- Nouvelle fonction exportée `smoothChargingCurve(curve, windowSize = 2)` dans `settingsService.ts`.

---

## [1.1.3] - 2026-04-14

### ✨ Nouveautés

- **Import Home Assistant via webhook N8N** : ajout d'un import direct depuis le détail de session (sans fichier CSV local) via une URL configurable (`VITE_HA_WEBHOOK_URL`) avec paramètres `from` / `to` en UTC.
- **Import JSON HA natif** : prise en charge du format JSON retourné par N8N/Home Assistant (`entity_id`, `state`, `time` ou `last_changed`) avec transformation vers le format interne `ChargingPoint[]`.
- **Réutilisation du pipeline d'import** : l'import N8N et l'import CSV passent désormais par la même logique métier (validation des points, sauvegarde session, mise à jour courbe globale véhicule, calibration réseau).
- **Courbe de profil réseau dans la modale Réseaux** : ajout d'un graphique SOC → puissance basé sur `charging_networks.charging_profile` dans l'onglet `Analyse & Calibration`.

### 🐛 Corrections

- **Filtrage des points hors charge** : suppression des mesures `_power` positives ou nulles lors du parsing HA (seules les puissances négatives sont conservées côté source, puis converties en kW positifs).
- **Suppression des points incomplets** : exclusion des points contenant SOC sans puissance (ou inversement) pour éviter les segments incohérents dans les courbes.
- **Fenêtre temporelle webhook fiabilisée** : ajout d'un buffer en fin de plage (`to + 3 min`) pour récupérer les dernières mesures de fin de charge.
- **Traçabilité des imports N8N** : journalisation de l'URL appelée (`requestUrl`) et de la fenêtre `from`/`to` pour faciliter le debug.
- **Sauvegarde robuste du profil réseau** : `charging_profile` est désormais persisté même si l'extraction complète des paramètres physiques n'aboutit pas (profil sparse ou calibration partielle).

## [1.1.2] - 2026-04-08

### ✨ Nouveautés

- **Historique de sessions compacté** : la liste d'historique utilise désormais des cartes horizontales plus denses, mieux adaptées à un volume important de recharges.
- **Carte session réorganisée** : la partie droite a été restructurée en blocs métier plus lisibles (`Recharge`, `Vehicule`, `VS Thermique`, `Coût`) pour rapprocher les informations à comparer et supprimer les ambiguïtés d'affichage.
- **Bloc véhicule enrichi** : ajout dans la carte d'historique de la distance parcourue depuis la recharge précédente et de la consommation `kWh/100`, déjà visibles dans la modale de détail.

### 🐛 Corrections

- **Débordements mobiles supprimés** : les badges et blocs secondaires de la carte d'historique, notamment `VS Thermique`, s'adaptent désormais correctement aux petits écrans sans dépassement horizontal.

## [1.1.1] - 2026-04-08

### 🐛 Corrections

- **Consommation kWh/100 erronée** : la formule basée sur `kwhRecharged / distance` était trompeuse en cas de recharge partielle ou préventive (ex : 4,4 kWh rechargés n'est pas l'énergie consommée sur le trajet). Retour à la méthode delta SOC × capacité batterie, qui mesure l'énergie réellement consommée en roulant.
- **Valeur gelée en base** : `getSessions` privilégiait la valeur `consumption_kwh_100km` stockée en base plutôt que le résultat de `enrichSession`, gelant les anciennes valeurs incorrectes même après correction de la formule. La consommation est désormais toujours recalculée à la volée.
- **Valeurs aberrantes filtrées** : ajout d'un seuil minimal de 3 % de delta SOC pour considérer la mesure fiable (en dessous, l'arrondi à l'entier du SOC introduit trop de bruit). La consommation retourne `null` si les données sont insuffisantes, plutôt qu'une valeur trompeuse.

### 🗑️ Suppressions

- Suppression de la pré-estimation automatique du kilométrage (`useMileageEstimation`, état `mileageManual`, badge "Auto/Recalculer") dans `AddSessionForm` — source d'erreurs de saisie difficiles à détecter.
- Suppression du hook `hooks/useMileageEstimation.ts` devenu inutilisé.
- Le champ kilométrage est maintenant toujours vide à la création d'une session (hors mode édition), forçant une saisie manuelle explicite.

## [1.1.0] - 2026-04-07

### ✨ Nouveautés

- **Bouton "Calibrer le réseau"** dans la modal de session : pour toute session ayant déjà une courbe HA importée, un bouton permet de déclencher manuellement la calibration physique du réseau lié (sans avoir à ré-importer un CSV).
- **Profil de recharge consolidé par réseau** (`charging_profile` JSONB sur `charging_networks`) : `applyPhysicsToNetwork` récupère désormais toutes les sessions HA du réseau depuis Supabase, fusionne leurs courbes SOC→puissance par bucket entier, et dérive les paramètres physiques via une moyenne pondérée par nombre de mesures.
- Nouvelle fonction exportée `consolidateSessionPoints(allSessionPoints)` dans `networkCalibration.ts` — pure, testable indépendamment.
- Ajout du type `NetworkChargingProfile` dans `types.ts` et du champ `charging_profile?: NetworkChargingProfile[]` sur `ChargingNetwork`.

### 🧹 Nettoyage & Refactor

- `applyPhysicsToNetwork` : signature simplifiée — suppression du paramètre `points`, la fonction récupère elle-même toutes les courbes du réseau.
- `extractPhysicsFromChargingPoints` (session unique) remplacée par `extractPhysicsFromProfile` (privée) qui opère sur le profil consolidé.

### 🗄️ Migrations SQL requises

```sql
ALTER TABLE charging_networks ADD COLUMN IF NOT EXISTS ha_calibrated BOOLEAN DEFAULT FALSE;
ALTER TABLE charging_networks ADD COLUMN IF NOT EXISTS charging_profile JSONB DEFAULT NULL;
```

## [1.0.8] - 2026-03-26

### 🐛 Corrections

- Correction du formulaire de session : en mode édition, `vehicleTotalKm` déjà saisi n’est plus réestimé automatiquement à chaque ouverture.
- Correction de la cohérence de recalcul des consommations après suppression d’une session.
- Correction d’un risque de divergence entre les consommations stockées en base et les consommations recalculées à l’affichage.

### 🧹 Nettoyage & Refactor

- Unification de l’ordre de référence des sessions dans `SessionService` (`vehicleTotalKm`, puis `startTime`, puis `id`) pour tous les recalculs métier.
- Resynchronisation centralisée de `consumption_kwh_100km` après ajout, modification et suppression d’une session.
- Suppression de la source de vérité réseau en texte dans `AddSessionForm` : le formulaire repose désormais sur `chargingNetworkId` pour l’état métier et les brouillons.
- Alignement de `DbSessionRecord.network_id` avec le schéma DB actuel en champ obligatoire.

## [1.0.7] - 2026-03-26

### ✨ Nouveautés

- Ajout d’un cache des prix carburant historiques dans `fuelService` pour éviter les appels redondants par date.
- Ajout d’un tri par kilométrage total véhicule dans `SessionList`.
- Ajout d’un bouton `Nouveau` dans la vue historique des sessions.
- Ajout d’un composant réutilisable `FilterPanelCard` pour unifier les panneaux de filtres.

### 🐛 Corrections

- Alignement complet de l’application sur `network_id` comme source de vérité, sans dépendance à une colonne `network` texte.
- Correction de la calibration réseau pour utiliser le schéma réel de `charging_sessions`.
- Correction du typage des erreurs dans `EstimationCalculator` avec gestion sûre des `catch` en `unknown`.
- Correction des filtres et affichages réseau pour résoudre les noms via `charging_networks`.
- Alignement de `NetworkService.deleteNetwork` avec la règle métier empêchant la suppression d’un réseau encore lié à des sessions.

### 🧹 Nettoyage & Refactor

- Typage explicite du mapping DB des sessions avec `DbSessionRecord` dans `mappers.ts`.
- Renommage métier des champs de session côté application pour lever les ambiguïtés (`chargingNetworkId`, `chargerPowerKw`, `sessionCostEur`, `vehicleTotalKm`, `sessionDurationMin`, etc.).
- Extraction du hook `useEstimationHistory` pour gérer le chargement et le CRUD de l’historique des estimations.
- Extraction du hook `useSyncHistory` pour isoler la synchronisation d’historique dans les réglages.
- Optimisation de `SessionList` avec `useMemo` sur les listes dérivées et stabilisation des mises à jour de filtres.
- Optimisation légère du dashboard avec constante dédiée pour l’activité récente et mémoïsation de la liste affichée.
- Affichage permanent des panneaux de filtres sur desktop dans les vues sessions et réseaux, avec suppression des boutons `Fermer` devenus inutiles.
- Mise à jour de `.github/schema.sql` pour refléter le schéma cible et les index retenus après nettoyage.

## [1.0.6] - 2026-03-19

### 🐛 Corrections

- Correction du bug `payment_card` → `paymentCard` dans `PricePodium` qui faussait le calcul des cartes connues.
- Remplacement des `.single()` par `.limit(1)` dans `sessionService` — suppression des erreurs 406 lors de la modification d'une session.
- Suppression du double `loadData()` dans `handleSaveSession`.
- Suppression du bloc dupliqué pour la session suivante dans `updateSession`.

### 🧹 Nettoyage & Refactor

- Suppression complète de `period` (DAY/NIGHT) — colonne DB, types, état et affichage dans `EstimationHistory`.
- Suppression des fichiers morts `MonthlyCharts.tsx` et `TopStats.tsx`.
- Conversion de `calculateTheoreticalNetworkPrice` en `useMemo` dans `SessionDetailModal`.
- Suppression du code mort : `findMatchingNetwork`, `analyzeNetworkPerformance`.
- `catch` typés correctement dans `NetworkManager` — suppression des accès non typés sur `err`.
- Simplification du rendu conditionnel dans `EstimationHistory` — suppression du `<></>` vide.
- `README.md` nettoyé — suppression de la référence Gemini API.

## [1.0.5] - 2026-03-19

✨ Nouveautés

- Introduction d’un moteur de calcul dédié :
- pricingEngine pour la facturation
- estimationEngine pour les estimations
- networkCalibration pour l’auto-calibration basée sur l’historique des sessions
- Ajout d’un service de calibration réseau permettant d’ajuster automatiquement les paramètres à partir des données réelles.
- Passage des UserSettings dans toute la logique des sessions pour des calculs cohérents et contextualisés.
- Extraction du composant NetworkEditModal pour une meilleure réutilisabilité et séparation des responsabilités.
- Améliorations UX dans AddSessionForm :
- scroll automatique sur focus (mobile)
- meilleure gestion pause / annulation
- auto-save des brouillons
- calcul des champs dérivés avant soumission

🐛 Corrections

- Correction des imports dupliqués dans App.tsx (Loader2, ConfirmModal, ToastContainer, LoginView, UnauthorizedView, logger).
- Amélioration de la robustesse des requêtes Supabase (gestion explicite des erreurs, résultats sous forme de tableaux).
- Correction de la résolution des réseaux via networkId (suppression du parsing fragile basé sur le label).
- Stabilisation des calculs dépendant de la dernière session via useRef (lastSessionRef).
- Correction de comportements liés aux inputs contrôlés/non contrôlés dans AddSessionForm.
- Meilleure gestion des erreurs dans sessionCalculations et NetworkService.

🧹 Nettoyage & refactor

- Réorganisation complète des imports dans App.tsx (groupés par type : tiers, UI, services, types, hooks).
- Suppression de la logique inline de pricing / estimation / calibration dans networkService au profit de services dédiés.
- Simplification de NetworkService avec une API plus claire et focalisée.
- Consolidation des states dans App (networkContext, estimationContext) et optimisation avec useMemo.
- Refactor du flux de sauvegarde et synchronisation des sessions.
- Suppression de la modale d’erreur globale bloquante.
- Refactor de SessionService :
- calcul et persistance de la consommation
- gestion des sessions précédente / suivante
- suppression de l’ancien trigger d’auto-calibration
- Refactor de AddSessionForm :
- extraction de toLocalISOString
- simplification des dépendances
- suppression de existingPowers et uniquePowers
- Refactor de NetworkManager :
- remplacement du modal inline par NetworkEditModal
- optimisation des sessions liées avec useMemo
- suppression de code dupliqué (tabButtonClass)
- Remplacement des console.log par un logger centralisé.

## [1.0.4] - 2026-03-19

### ✨ Nouveautés

- Extraction de l’estimation du kilométrage dans un hook réutilisable (`useMileageEstimation`) et un estimateur pur.
- Unification du calcul des prix réseau via `computeNetworkPriceUnified` dans `services/networkService.ts`.
- Persistance de la consommation calculée (`consumption_kwh_100km`) dans la base de données.
- Mise à jour des composants pour utiliser le nouveau hook et la fonction unifiée de calcul des prix.

### 🐛 Corrections

- Calcul sécurisé avec vérifications pour la consommation moyenne.
- Correction du stockage et recalcul de la consommation lors de l’insertion ou mise à jour des sessions.
- Recalcule de la session immédiatement suivante pour garantir la cohérence des données stockées.
- Ajout de logs d’erreur pour le suivi des problèmes liés à la consommation.
- Affichage sécurisé dans `SessionDetailModal` pour la consommation pouvant être nulle.

### 🧹 Nettoyage & refactor

- Refactorisation de `SessionService` pour intégrer le calcul et la persistance de la consommation.
- Améliorations UI dans `AddSessionForm` : utilisation du nouveau hook, parsing numérique pour le kilométrage, meilleures dépendances d’effet et gestion manuelle du toggle.
- Remplacement de l’ancien wrapper `simulatePrice` par la nouvelle fonction unifiée dans les composants `PricePodium` et `SessionDetailModal`.

Ces modifications assurent une cohérence dans les calculs de prix à travers l’application, stockent la consommation dérivée pour plus de fiabilité, et centralisent l’estimation du kilométrage pour la réutilisation et la testabilité.

## [1.0.3] - 2026-03-19

### ✨ Nouveautés

- Amélioration de la détection des brouillons : validation renforcée pour vérifier la présence de données significatives avant restauration.
- Ajout d’une estimation automatique du kilométrage basée sur :
  - l’énergie rechargée (kWh)
  - le dernier kilométrage connu
  - la consommation moyenne (`stats.avgConso100km`)
- Introduction d’un hook réutilisable `useMileageEstimation` pour centraliser la logique d’estimation.
- Ajout d’un mode manuel pour le kilométrage (`mileageManual`) :
  - toute modification utilisateur désactive le calcul automatique
  - possibilité de revenir en mode auto via l’UI
- Transmission des `stats` globales au formulaire d’ajout (`AddSessionModal`) pour un calcul cohérent et centralisé.

### 🐛 Corrections

- Correction d’un comportement incohérent où la durée ou la puissance pouvaient influencer le kilométrage.
- Correction de l’écrasement du kilométrage manuel lors des modifications de l’énergie.
- Initialisation du kilométrage par défaut alignée sur la dernière session (suppression du +200 km arbitraire).

### 🧹 Nettoyage & refactor

- Suppression du composant obsolète `GlobalStatsCards` (refactor UI).
- Ajustements mineurs UI :
  - amélioration du positionnement des inputs
  - ajustement des `step`
  - amélioration des labels et de la lisibilité
- Réinitialisation correcte du mode manuel lors du chargement ou nettoyage des brouillons.

## [1.0.2] - 2026-03-12

### ✨ Nouveautés

- Correction d'un alignement d'interface : la taille du champ "Capacité Batterie" a été unifiée avec les autres inputs.
- Ajout d'une nouvelle métrique de statistiques : `avgSavingsPct` (moyenne par recharge) affichée dans le tableau de bord.
- Affichage clarifié des économies : affichage simultané du pourcentage pondéré global et de la moyenne par session.
- Améliorations TypeScript & ESLint : centralisation de `SessionFilters`, typage précis du `CustomBarTooltip`, suppression des `@ts-expect-error` et correction d'expressions problématiques.
- Nettoyage : logs de débogage temporaires (export JSON pour vérification) ajoutés puis retirés.
- Build & qualité : exécution de `npm run fix` et `npm run build` — corrections appliquées, build réussi (avertissement de taille de chunk non bloquant).

### 🐛 Corrections

- Ajustements de style et corrections mineures dans plusieurs composants (`SessionCard`, `RecentActivity`, etc.).

## [1.0.1] - 2026-02-05

### 🐛 Corrections

- Correction de l'ordre de déclaration des hooks React (useEffect après useCallback)
- Résolution des warnings ESLint et TypeScript

## [1.0.0] - 2026-02-05

### 🎉 Version initiale

- **Première release officielle** après la phase de conception et prototypage via AI Studio (aistudio.google.com)
- Migration du développement vers VSCode pour un workflow professionnel
- Application complète et fonctionnelle de suivi de sessions de recharge pour véhicules électriques
- Base de code stable prête pour les futures itérations

**Note :** À partir de cette version, le développement se poursuit via VSCode avec un contrôle de version Git complet.
