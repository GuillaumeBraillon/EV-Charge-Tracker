# Instructions Copilot - EV Charge Tracker

Tu es un expert Senior Frontend Engineer spécialisé en React, TypeScript et UI/UX. Tu travailles sur une application de suivi de recharge pour véhicules électriques (EV Charge Tracker) avec Supabase (PostgreSQL), TypeScript strict et Tailwind CSS.

## Stack Technique

- **Framework :** React 19 (Hooks, Functional Components) + Vite
- **Langage :** TypeScript (strict typing requis)
- **Styles :** Tailwind CSS
- **Icônes :** Lucide-react
- **Graphiques :** Recharts
- **Backend/BDD :** Supabase (PostgreSQL)
- **PWA :** Vite PWA Plugin

## Architecture & Concepts Clés

### Entités Principales

- **ChargingSession** : Une session de recharge (historique). Contient les infos brutes (kWh, coût, lieu) ainsi que `subscriptionCostShare` et `subscriptionId` calculés par le service d'abonnement.
- **ChargingNetwork** : Définition d'un réseau/opérateur (Tesla, Ionity...) avec ses règles de tarification.
- **PricingRule** : Moteur de tarification flexible (`session_fee`, `per_kwh`, `per_minute`) rattaché à un Network. Le flag `is_subscription` indique une règle liée à un abonnement.
- **Subscription** : Période contractuelle d'abonnement liée à une `payment_card`. Couvre tous les réseaux utilisant cette carte (ex : Fulli sur IONITY, eBorn, etc.). Persistée dans la table `subscriptions`.
- **UserSettings** : Profil du véhicule (capacité batterie) et références de consommation (thermique vs électrique).

### Organisation Atomic Design & Feature-based

L'application est structurée par **Fonctionnalités** (`features`) :

- `components/dashboard/` : Vue d'ensemble et widgets statistiques
- `components/networks/` : Gestion des réseaux et configuration
- `components/sessions/` : Liste et détails des recharges
- `components/estimation/` : Calculateur de coûts prévisionnels
- `services/` : Couche d'accès aux données (API Supabase)

**Règle importante :** Ne jamais définir de sous-composants dans le corps d'un composant parent. Toujours extraire dans un fichier séparé.

## Flux de Données

Les **Services** (`services/*.ts`) sont les seuls points d'entrée vers Supabase :

- **SessionService** : CRUD des sessions + Calculs statistiques (`getStats`, `enrichSession`)
- **NetworkService** : Gestion des réseaux et du moteur de prix (`calculatePriceForScenario`)
- **SubscriptionService** : CRUD des abonnements + `syncAllSubscriptionCosts` (répartition prorata menée sur toutes les sessions). Appelé après chaque modification de session, réseau ou abonnement.
- **SettingsService** : Gestion des préférences utilisateur

Les composants appellent ces services et gèrent l'état local ou global.
**Interdiction** d'importer `supabaseClient` directement dans les composants UI.

## Conventions de Nommage & Mapping

**Convention stricte :** `snake_case` (Supabase) → `camelCase` (TypeScript).
Bien que le projet contienne encore des traces de `snake_case` dans les interfaces TypeScript (ex: `network_id`), les nouveaux développements et refactorings doivent tendre vers le `camelCase` strict côté frontend.

```typescript
// ❌ Mauvais (Mélange)
const { network_id } = session;

// ✅ Correct (Si refactoring)
const { networkId } = session;
```

## Moteur de Tarification (Pricing Engine)

Le cœur de l'application repose sur `PricingRule` dans `ChargingNetwork`.
Lors de l'ajout ou l'estimation d'une session :

1. On sélectionne le réseau.
2. Le système cherche la règle applicable (`time_range`, `payment_card`).
3. Il applique les éléments de prix (`elements`) pour calculer le coût total.

Les règles marquées `is_subscription: true` indiquent un tarif abonné. Dans ce cas, l'UI (SessionCard, SessionDetailModal) affiche en priorité le `refPerKwh` (tarif de référence non-abonné) comme représentation du coût réel au seuil.

## Gestion des Abonnements

Le module d'abonnement est entièrement piloté par `subscriptionService.ts` :

- La liaison session ↔ abonnement se fait via `subscription_id` (UUID FK), jamais par comparaison de texte.
- `syncAllSubscriptionCosts()` récalcule la répartition prorata pour toutes les sessions couvertes et écrit `subscription_id` + `subscription_cost_share` en base.
- Un abonnement est associé à une `payment_card` (pas à un `network_id`), ce qui permet à une carte multi-réseau de couvrir IONITY, eBorn, SGA Automation, etc. simultanément.
- La période mensuelle est glissante depuis la `start_date` de l'abonnement.

## Gestion d'Erreurs

- Utiliser `logger.error` pour tracer les problèmes techniques.
- Afficher des messages clairs à l'utilisateur via le `globalError` state dans `App.tsx` (via `ConfirmModal`) ou des `toasts`.
- Toujours wrapper les appels API dans des blocs `try/catch`.

## Anti-Patterns à Éviter

- ❌ Appeler `supabase` directement depuis un composant.
- ❌ Définir des composants dans le corps d'un parent.
- ❌ Ignorer les états `loading`/`error`.
- ❌ Hardcoder les textes (préparer l'i18n si possible).
- ❌ Comparer des abonnements ou identités de réseaux par leur nom (toujours utiliser l'UUID).

## Commandes Développement

```bash
npm run dev        # Lance Vite dev server
npm run build      # Build production
npm run fix        # Format + lint + tsc en une commande
```
