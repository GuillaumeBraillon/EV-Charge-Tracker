# EV Charge Tracker

> Application web PWA de suivi des sessions de recharge pour véhicules électriques — analyse tarifaire, gestion des abonnements et comparaison thermique/électrique.

![Version](https://img.shields.io/badge/version-1.2.1-blue) ![React](https://img.shields.io/badge/React-19-61dafb) ![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178c6) ![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ecf8e)

---

## Fonctionnalités principales

- **Historique de recharge** : enregistrement de chaque session (réseau, kWh, coût, carte, trajet).
- **Moteur de tarification** : simulation du coût réseau par règles flexibles (`session_fee`, `per_kwh`, `per_minute`, plages horaires, carte de paiement).
- **Gestion des abonnements** : suivi des abonnements (IONITY Motion, Fulli…), prorata mensuel glissant, seuil de rentabilité, historique des périodes résiliées.
- **Analyse tarifaire** : décomposition Prix Réel (\u26a1 Électricité + \u2605 Abonnement), Prix Réseau au seuil, badge rentabilité.
- **Comparaison thermique** : économies vs carburant avec prix historique snapshot.
- **Courbes de recharge** : import Home Assistant (CSV/JSON), calibration du profil réseau.
- **Estimateur** : simulation du coût d'une future session avec historique.
- **Dashboard** : évolution mensuelle, top réseaux, analyse carte de paiement, budget période.
- **PWA** : installable, service worker, offline-ready.

---

## Stack technique

| Catégorie     | Technologie             |
| ------------- | ----------------------- |
| Framework     | React 19 + Vite 6       |
| Langage       | TypeScript 5.8 (strict) |
| Styles        | Tailwind CSS 3          |
| Icônes        | Lucide React            |
| Graphiques    | Recharts 3              |
| Backend / BDD | Supabase (PostgreSQL)   |
| PWA           | vite-plugin-pwa         |

---

## Lancer en local

**Prérequis :** Node.js ≥ 18

```bash
# Installer les dépendances
npm install

# Lancer le serveur de développement
npm run dev

# Build de production
npm run build

# Vérification TypeScript + lint + format
npm run fix
```

### Variables d'environnement

Créer un fichier `.env.local` à la racine :

```env
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-key>
```

---

## Architecture

```
src/
├── components/
│   ├── dashboard/       # Widgets statistiques
│   ├── networks/        # Gestion réseaux + onglets Config / Stats / Abonnements
│   ├── sessions/        # Carte session, filtres, graphique recharge
│   ├── estimation/      # Formulaire + historique estimations
│   ├── settings/        # Paramètres véhicule et thermique
│   └── ui/              # Composants génériques (Card, Toast, etc.)
├── services/
│   ├── sessionService.ts
│   ├── networkService.ts
│   ├── subscriptionService.ts
│   ├── settingsService.ts
│   ├── pricingEngine.ts
│   └── mappers.ts
├── hooks/
├── types.ts
└── App.tsx
```

---

## Schema de base de données

Voir [`.github/schema.sql`](.github/schema.sql) pour le schéma complet.

---

## Changelog

Voir [CHANGELOG.md](CHANGELOG.md).
