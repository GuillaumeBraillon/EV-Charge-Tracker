# EV Charge Tracker

> Application web PWA de suivi des sessions de recharge pour véhicules électriques — analyse tarifaire, gestion des abonnements et comparaison thermique/électrique.

![Version](https://img.shields.io/badge/version-1.2.59-blue) ![React](https://img.shields.io/badge/React-19-61dafb) ![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178c6) ![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ecf8e)

---

## Fonctionnalités principales

- **Historique de recharge** : enregistrement de chaque session (réseau, kWh, coût, carte, trajet).

![Historique](https://raw.githubusercontent.com/GuillaumeBraillon/EV-Charge-Tracker/main/docs/screenshots/EV-Charge-Tracker-Historique.png)

- **Moteur de tarification** : simulation du coût réseau par règles flexibles (`session_fee`, `per_kwh`, `per_minute`, `per_hour`, plages horaires, carte de paiement).

- **Gestion des abonnements** : suivi des abonnements (IONITY Motion, Fulli…), prorata mensuel glissant, seuil de rentabilité, historique des périodes résiliées.

![Abonnements / Réseaux](https://raw.githubusercontent.com/GuillaumeBraillon/EV-Charge-Tracker/main/docs/screenshots/EV-Charge-Tracker-Reseaux.png)

- **Analyse tarifaire** : décomposition Prix Réel (⚡ Électricité + ★ Abonnement), Prix Réseau au seuil, badge rentabilité.

- **Comparaison thermique** : économies vs carburant avec prix historique snapshot.

- **Courbes de recharge** : import Home Assistant (CSV/JSON), calibration du profil réseau.

- **Intégration N8N / Home Assistant** : auto-remplissage du SOC (début/fin) via webhooks et synchronisation des données de recharge.

- **Estimateur** : simulation du coût d'une future session avec historique.

![Estimation](https://raw.githubusercontent.com/GuillaumeBraillon/EV-Charge-Tracker/main/docs/screenshots/EV-Charge-Tracker-Estimation.png)

- **Dashboard** : évolution mensuelle, top réseaux, analyse carte de paiement, budget période, rentabilité abonnements.

![Dashboard Desktop](https://raw.githubusercontent.com/GuillaumeBraillon/EV-Charge-Tracker/main/docs/screenshots/EV-Charge-Tracker-Dashboard-Desktop.png)
![Dashboard Mobile](https://raw.githubusercontent.com/GuillaumeBraillon/EV-Charge-Tracker/main/docs/screenshots/EV-Charge-Tracker-Dashboard-Mobile.png)

- **PWA** : installable sur mobile et desktop via service worker.

---

## Stack technique

### Frontend

- React 19 : Framework UI moderne avec Hooks
- TypeScript : Typage strict (`strict` activé)
- Vite : Build tool ultra-rapide (~1s hot reload)
- Tailwind CSS : Design system utilitaire
- Lucide React : Bibliothèque d'icônes modernes
- Recharts : Graphiques interactifs

### Backend & Infrastructure

- Supabase : Backend-as-a-Service (PostgreSQL + Auth + Storage)
- PostgreSQL : Base de données relationnelle
- Row Level Security : Sécurité native au niveau DB

### Automatisation & intégrations

- N8N / Home Assistant : Synchronisation SOC et données de recharge
- Webhooks : Intégration temps réel pour sessions de charge

### Hébergement & CI/CD

- GitHub Actions : CI/CD automatisé

### Outils de développement

- ESLint : Linter JavaScript/TypeScript
- PostCSS : Processeur CSS pour Tailwind

### PWA

- Service Worker manuel : Mode installable mobile & desktop

---

## 🔧 Architecture fonctionnelle

- **Gestion des sessions de recharge** : stockage des charges AC/DC avec calcul de coût réel
- **Moteur tarifaire dynamique** : prise en charge session fee, kWh, minute, heure, plages horaires
- **Gestion des abonnements** : IONITY Motion, Fulli et calcul de rentabilité
- **Analyse économique** : comparaison coût électrique vs thermique
- **Estimation de recharge** : simulation avant session
- **Dashboards analytiques** : évolution mensuelle et optimisation des coûts
- **Import de données véhicule** : SOC via Home Assistant / N8N
- **PWA installable** : utilisation mobile et desktop (connexion réseau requise, pas de mode hors ligne)

---

## 🤖 AI Readiness Score

Score global : 8/10

📊 Détail de l’évaluation

- 🧱 Structuration des données (LLM-ready) : 8.5/10
- 🧩 Séparation des responsabilités : 9/10
- 🔌 Compatibilité API / tool calling : 7.5/10
- 🤖 Intégration IA native actuelle : 6/10
- 📚 Extensibilité vers RAG / agents : 8/10

---

## 🤖 Historique de conception

### Phase 1 : Conception et prototypage (février 2026)

Le projet EV Charge Tracker a initialement été conçu et prototypé via Google AI Studio, permettant une première exploration rapide des fonctionnalités et du modèle de données.

### Phase 2 : Développement assisté IA (depuis migration VS Code)

Le développement principal a ensuite été réalisé dans VS Code avec une approche hybride d’assistance par IA :

- GitHub Copilot Pro (VS Code) : assistance principale au développement, avec sélection de modèles selon les besoins et les coûts :
  GPT-5.3-Codex, Claude Sonnet 4.6, Gemini 3 Flash, GPT-5.4, GPT-5.4 mini, GPT-5 mini
- OpenAI Codex (VS Code) : utilisation avec GPT-5.5 via forfait gratuit pour génération et refactorisation de code
- Claude (Anthropic) : utilisation de Sonnet 4.6 via forfait gratuit pour raisonnement, architecture et refactorisation complexe
- Gemini (Google) : utilisation de Gemini 3.5 Flash et 3.1 Pro via forfait gratuit pour assistance alternative et vérification de solutions

Cette approche multi-modèles permet d’optimiser la qualité du code, la vitesse de développement et la diversité des suggestions architecturales.

---

## Lancer en local

**Prérequis :** Node.js ≥ 22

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

# Optionnel : Intégration N8N / Home Assistant
VITE_HA_WEBHOOK_URL=https://<n8n-url>/webhook/...
VITE_HA_WEBHOOK_GETVALUES_URL=https://<n8n-url>/webhook/...
```

---

## Architecture

```
.
├── components/          # Composants React par domaine (dashboard, networks, sessions...)
│   ├── dashboard/       # Widgets statistiques
│   ├── networks/        # Gestion réseaux + onglets Config / Stats / Abonnements
│   ├── sessions/        # Carte session, filtres, graphique recharge
│   ├── estimation/      # Formulaire + historique estimations
│   ├── settings/        # Paramètres véhicule et thermique
│   └── ui/              # Composants génériques (Card, Toast, etc.)
├── services/            # Logique métier et appels Supabase
│   ├── sessionService.ts
│   ├── networkService.ts
│   ├── subscriptionService.ts
│   ├── settingsService.ts
│   ├── pricingEngine.ts
│   └── mappers.ts
├── hooks/               # Hooks personnalisés
├── types.ts             # Interfaces TypeScript partagées
├── App.tsx              # Point d'entrée principal
└── index.tsx            # Montage de l'application
```

## Schema de base de données

Voir [`.github/schema.sql`](.github/schema.sql) pour le schéma complet.

---

## Changelog

Voir [CHANGELOG.md](CHANGELOG.md).
