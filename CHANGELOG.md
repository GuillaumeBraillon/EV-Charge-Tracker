# Journal des modifications (Changelog)

Toutes les modifications notables de ce projet seront documentées dans ce fichier.

Le format est basé sur [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
et ce projet respecte le [Versionnage Sémantique](https://semver.org/spec/v2.0.0.html).

---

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
