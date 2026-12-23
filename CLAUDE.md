# CLAUDE.md — EV Charge Tracker

## 1. Présentation

EV Charge Tracker est une PWA React qui enregistre les sessions de recharge d'un véhicule électrique, calcule leur coût réel (moteur de tarification par réseau, abonnements au prorata) et les économies par rapport à un véhicule thermique. Elle propose un dashboard statistique, un estimateur de coût et l'import de courbes de recharge Home Assistant (via webhooks N8N). Les données sont stockées dans Supabase, avec un accès limité par liste blanche et une connexion Google.

## 2. Stack technique

| Domaine    | Outil (version installée)                                                                      |
| ---------- | ---------------------------------------------------------------------------------------------- |
| UI         | React 19.2 + React DOM (composants fonctionnels et hooks)                                      |
| Build      | Vite 6.4, `@vitejs/plugin-react` 5.1                                                           |
| Langage    | TypeScript 5.8 (`strict`, `tsc --noEmit`, `moduleResolution: bundler`)                         |
| Styles     | Tailwind CSS **3.4** (`tailwind.config.js` + PostCSS/Autoprefixer, police Inter)               |
| Icônes     | lucide-react 0.562                                                                             |
| Graphiques | Recharts 3.7                                                                                   |
| Backend    | `@supabase/supabase-js` 2.120 : PostgreSQL, Auth Google OAuth, RLS                             |
| PWA        | Service worker **manuel** (`public/sw.js`) + `public/manifest.json` : pas de `vite-plugin-pwa` |
| Qualité    | ESLint 9 (config flat `eslint.config.js`, `typescript-eslint`), Prettier 3 (`.prettierignore`) |
| Paquets    | **npm** (`package-lock.json`), Node 22 (minimum de `supabase-js`, utilisé par la CI)           |

## 3. Commandes utiles

```bash
npm install            # sans --legacy-peer-deps, sinon react-is (peer de Recharts) est retiré du lockfile ; la CI fait npm ci --legacy-peer-deps
npm run dev            # serveur Vite sur http://localhost:3000 (host 0.0.0.0)
npm run build          # build de production (dist/)
npx vite preview       # prévisualiser le build (pas de script dédié)
npm run tsc            # vérification des types
npm run lint           # ESLint, --max-warnings 0 : un seul warning (ou eslint-disable inutile) fait échouer la CI
npm run format:check   # vérification Prettier
npm run fix            # format + lint:fix + tsc (à lancer avant de committer)
```

- Aucun script de test et aucune génération de types Supabase (voir §6).
- La CI (`.github/workflows/ci.yml`) enchaîne `format:check` → `tsc` → `lint` → scan Gitleaks → `build`. Le code doit passer les quatre.

## 4. Architecture

Pas de dossier `src/` : le code est à la racine.

```
App.tsx          # état global (useState), chargement des données, navigation, vues lazy-loadées
index.tsx        # montage React (StrictMode)
types.ts         # tous les types partagés (domaine en camelCase + types Db* en snake_case)
components/      # vues principales (Dashboard, SessionList, NetworkManager, EstimationCalculator, ChargingSettings…)
  dashboard/     #   widgets et cartes du dashboard (cards/)
  sessions/      #   carte, filtres, graphique de recharge
    form/        #     étapes et modèle du formulaire d'ajout (SessionStartStep, SessionEndStep, sessionFormModel)
    detail/      #     sections du détail d'une session (en-tête, tarifs, thermique, courbe…)
  networks/      #   réseaux, modale d'édition, onglets form/ (Config, Stats, Abonnements)
  estimation/    #   formulaire, résultat, historique
  settings/      #   paramètres véhicule et thermique
  Auth/          #   LoginView, UnauthorizedView
  ui/            #   composants génériques (Card, ToastContainer, RangeSlider, SortIcon…)
hooks/           # useAuth, useAuthorization, useToast, usePWAInstall, useN8nSessionAutofill, useSettingsAutosave, useSessionChargingCurve…
services/        # accès Supabase + logique métier pure (pricingEngine, estimationEngine, mappers, suggestionFilters, ids…)
.github/schema.sql  # schéma SQL de référence (tables, RLS, fonctions)
supabase/        # config.toml du CLI local (migrations/ vide)
public/          # manifest, sw.js, icônes (SVG + PNG 192/512, maskable, apple-touch-icon)
docs/screenshots/ # captures du README (hors de public/ pour ne pas alourdir le build)
```

- **Navigation** : pas de routeur. `App.tsx` bascule entre les vues avec `currentView` (`"dashboard" | "list" | "networks" | "estimation" | "settings"`). Les vues sont chargées avec `React.lazy`.
- **État** : pas de Context, de Zustand ni de TanStack Query. `App.tsx` charge sessions, réseaux, réglages et abonnements (`loadData`) puis les transmet par props. Après une mutation, rappeler `loadData()`.
- **Brouillon** de session : stocké dans `localStorage`, uniquement via `services/sessionDraft.ts`.
- **Réglages** : la page Paramètres enregistre automatiquement via `hooks/useSettingsAutosave.ts`, qui n'envoie que les champs modifiés.
- **Suggestions** : les cartes et réseaux obsolètes (SoWatt) sont exclus via `services/suggestionFilters.ts`. N'écrivez pas de nouvelle liste en dur.
- **Identifiants client** (règles tarifaires, toasts…) : `generateId()` de `services/ids.ts`, jamais `Math.random()` ni `Date.now()`.

### Entités du domaine (`types.ts`)

- **ChargingSession** : une recharge (kWh, coût, carte, SOC, durée, km…). `subscriptionId` et `subscriptionCostShare` sont calculés par le service d'abonnement. `ComputedSessionStats` y ajoute les champs dérivés (consommation, économies, coût/kWh).
- **ChargingNetwork** : réseau/opérateur (nom + type AC/DC + puissance) avec ses `pricingRules`, ses paramètres physiques auto-calibrés et son `chargingProfile` éventuel issu de Home Assistant.
- **PricingRule** : `timeRange`, `days`, `paymentMethods`, `freeStartMinutes`, `isSubscription`, `elements` (types `session_fee`, `per_kwh`, `per_minute`, `per_hour`).
- **Subscription** : période d'abonnement liée à une **carte de paiement** (`paymentCard`), pas à un réseau. Elle couvre tous les réseaux utilisant cette carte. Table `subscriptions`.
- **UserSettings** : véhicule (batterie, courbe de charge max) et références thermiques.
- **Estimation** : historique des simulations (table `estimations`).

### Moteur de tarification et abonnements

- Calcul du prix : `services/pricingEngine.ts` (`calculatePriceForScenario`, `computeNetworkPriceUnified`). Le moteur sélectionne la règle applicable (plage horaire, moyen de paiement) puis applique ses `elements`.
- Règle `isSubscription: true` : l'UI (SessionCard, SessionDetailModal) affiche en priorité `refPerKwh`, le tarif de référence non abonné.
- Calculs de session : `services/sessionCalculations.ts` (`enrichSession`, `computeGlobalStats`, `findNetworkById`).
- Abonnements : `services/subscriptionService.ts`. `syncSubscriptionCosts({ paymentCards })` recalcule la répartition au prorata (jour local), n'écrit que les différences dans `subscription_id` et `subscription_cost_share`, et **lève une erreur** en cas d'échec. Les mutations renvoient `synced: false` quand ce recalcul a échoué : affichez alors un avertissement. La période mensuelle est glissante depuis `start_date`. Il est déjà appelé par `SessionService` (add/update/delete) et par le CRUD de `SubscriptionService`. Si vous ajoutez une mutation qui touche une carte ou un abonnement, appelez-le avec les cartes concernées. `syncAllSubscriptionCosts()` recalcule tout.

## 5. Conventions de code

**TypeScript**

- Mode **`strict` activé** dans `tsconfig.json` : `npm run tsc` doit passer sans erreur. Types explicites aux frontières, gestion de `null`/`undefined`, pas de `any` (`no-explicit-any` en warn, donc bloquant en CI). Préférez `unknown` + garde de type.
- Variables inutilisées : préfixez-les par `_` pour les ignorer.
- Props : `interface XxxProps` (convention suivie partout).
- Types de domaine en **camelCase**. Le snake_case est réservé aux types `Db*` et à la conversion dans `services/mappers.ts` (`mapXxxFromDb` / `mapXxxToDb`). Ne faites jamais remonter de champ snake_case dans les composants.

**React**

- Composants fonctionnels `const Xxx: React.FC<XxxProps> = (…) => …` avec **export nommé** (aucun `export default`).
- Un composant par fichier : **ne jamais définir un sous-composant dans le corps d'un composant parent**. Extrayez-le dans son propre fichier (`components/<feature>/` ou `components/ui/`).
- Respectez `react-hooks/rules-of-hooks` et `exhaustive-deps`. Mémoïsez avec `useMemo`/`useCallback` quand une valeur est passée en dépendance.
- État immuable : ne modifiez jamais un objet ou un tableau issu du state ou des props (copiez avant, ex. `structuredClone` ou spread à chaque niveau). Les formulaires d'édition partagent souvent leurs références avec les listes affichées.
- Une logique d'état volumineuse (appels réseau, plusieurs états liés) va dans un hook de `hooks/`. Un composant qui dépasse quelques centaines de lignes se découpe en sections dans `components/<feature>/`.
- Gérez toujours les états `loading` et `error`. Loader : `Loader2` de lucide avec `animate-spin`.

**Imports et style**

- Imports relatifs (majoritaires). L'alias `@/*` → racine existe mais reste peu utilisé.
- Lucide : imports nommés (`import { Plus, X } from "lucide-react"`).
- Recharts : utilisé directement dans les composants de graphique (`dashboard/cards/*Chart*`, `sessions/SessionChargingChart`, `networks/NetworkChargingProfileChart`). Les tooltips partagés sont dans `dashboard/DashboardShared.tsx`.
- Prettier : guillemets doubles, point-virgule, `trailingComma: es5`, **printWidth 160**, indentation de 2 espaces, LF.
- `no-console` : utilisez `logger` (`services/logger.ts`), pas `console.log`.

**Tailwind**

- v3, classes utilitaires directement dans le JSX. Aucune couleur personnalisée : palette par défaut (bleu `#2563eb` = `blue-600` pour la couleur principale). Thème clair uniquement.
- Le `content` de Tailwind scanne seulement `index.html`, `index.tsx`, `App.tsx`, `components/**` et `hooks/**`. Les classes écrites ailleurs, par exemple dans `services/`, ne seront **pas générées**.

**Langue**

- Identifiants en anglais. Commentaires en français ou en anglais.
- **Interface utilisateur en français**, textes écrits directement dans les composants (pas d'i18n).
- Messages de commit et CHANGELOG en français.

## 6. Supabase

- **Client unique** : `services/supabaseClient.ts`. Il lève une erreur si une variable d'environnement manque.
- **Accès aux données** : uniquement via `services/*` (`SessionService`, `NetworkService`, `SubscriptionService`, `SettingsService`, `networkCalibration`, `estimationEngine`…). **N'importez jamais `supabaseClient` dans un composant.** Seuls les hooks d'auth (`useAuth`, `useAuthorization`) l'importent directement.
- **Tables** : `charging_sessions`, `charging_networks`, `subscriptions`, `estimations`, `user_settings`, `authorized_users`.
- **Types** : aucun type généré. Les types `Db*` sont écrits à la main dans `types.ts` et mappés dans `mappers.ts`. Si vous modifiez le schéma, mettez à jour `Db*`, les mappers et le type de domaine.
- **Schéma et RLS** : la source de référence est `.github/schema.sql`, car `supabase/migrations/` est vide. RLS est activé sur toutes les tables, avec des policies basées sur `public.is_authorized_user()` (liste blanche `authorized_users.is_allowed`, modifiable uniquement côté admin grâce à un trigger). Toute nouvelle table doit activer RLS avec ces policies.
- **Auth** : Google OAuth (`signInWithOAuth`), puis vérification de la liste blanche (`useAuthorization`), sinon `UnauthorizedView`.
- **Identité** : les liaisons utilisent les UUID (`chargingNetworkId`, `subscriptionId`). Ne comparez jamais des réseaux par leur nom dans un calcul (passez par `findNetworkById`). Le nom ne sert qu'à l'affichage. Exception existante : la couverture d'un abonnement est déterminée par la carte de paiement (`ilike` sur `payment_card`).
- **Variables d'environnement** (`.env.local`, jamais commité, pas de `.env.example`) :
  - `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (obligatoires)
  - `VITE_HA_WEBHOOK_URL`, `VITE_HA_WEBHOOK_GETVALUES_URL` (webhooks N8N / Home Assistant, optionnels). Ces URL sont publiques dans le build : passez par `homeAssistantService.ts`, qui envoie le jeton de session Supabase, à vérifier côté N8N
  - Ne lisez jamais et ne recopiez jamais les valeurs de `.env.local`. La CI exécute Gitleaks.

## 7. PWA

- Manifest : `public/manifest.json`. Le service worker est enregistré par un script inline dans `index.html` (`./sw.js`).
- `public/sw.js` est en **Network Only** (`skipWaiting` + `clients.claim`, aucun cache). Il existe seulement pour rendre l'app installable. L'app dépend du réseau : **aucun mode hors ligne**, ne présupposez aucune donnée en cache.
- Icônes : `icon.svg` (favicon), `icon-192.png` / `icon-512.png` (`any`), `icon-maskable-512.png` (fond plein, contenu dans la zone de sécurité de 80 %), `apple-touch-icon.png` 180×180 (fond plein, iOS ignore le SVG). Si le logo change, régénérez les quatre PNG.
- Si vous ajoutez du cache, prévoyez une stratégie d'invalidation : les mises à jour sont aujourd'hui immédiates car il n'y a pas de cache.
- L'installation est gérée par `hooks/usePWAInstall.ts` (`beforeinstallprompt`, détection iOS et standalone).

## 8. Tests

Aucun test ni framework de test (ni Vitest, ni Testing Library, ni Playwright). La validation passe par `npm run fix` (format + lint + types) puis `npm run build`. N'ajoutez pas de framework de test sans le demander.

## 9. Règles à respecter / à éviter

**À faire**

- Encadrez les appels Supabase et réseau de `try/catch`. Tracez avec `logger.error`, informez l'utilisateur avec `toast.success/error/warning` (`useToast`, exposé depuis `App.tsx`). Les confirmations passent par `ConfirmModal`.
- Faites passer `npm run fix` et `npm run build` avant de livrer.
- À chaque changement livré : ajoutez la section `## [x.y.z] - AAAA-MM-JJ` en tête de `CHANGELOG.md` (format Keep a Changelog, en français, rubriques `### ✨ Nouveautés` / `### 🐛 Corrections` / `### 🛠 Architecture` / `### 🧹 Nettoyage & Refactor`…) et incrémentez `package.json`. Des hooks Git locaux (non versionnés, `.git/hooks/`) s'en chargent en partie : `pre-commit` aligne `package.json` sur la première version du CHANGELOG, `post-commit` crée le tag annoté `vX.Y.Z` en local. Le workflow `release.yml` crée le tag (s'il n'existe pas) et la release GitHub après la réussite de la CI sur `main`.

**À éviter**

- ❌ Appeler `supabase` depuis un composant.
- ❌ Définir un composant dans le corps d'un autre.
- ❌ Ignorer les états `loading` / `error`.
- ❌ Identifier un réseau ou un abonnement par son nom au lieu de son UUID.
- ❌ Laisser du snake_case hors des types `Db*` et de `mappers.ts`.
- ❌ Utiliser `any`, `console.log`, ou laisser des warnings ESLint (la CI échoue).
- ❌ Migrer Tailwind vers v4, passer à ESLint 10 (bloqué par `eslint-plugin-react` 7.37) ou activer le preset `recommended` de `react-hooks` 7 (règles React Compiler, 28 erreurs actuellement) sans demande explicite.
