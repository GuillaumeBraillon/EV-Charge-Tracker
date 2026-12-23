# Audit : EV Charge Tracker

Audit du 23 décembre 2026 sur la version 1.2.58, mis à jour après les corrections de la version 1.2.59. Ce document ne liste que ce qui reste à faire. Le détail des corrections est dans `CHANGELOG.md`.

## 1. Résumé

L'application est complète et bien structurée. Un constat critique et la plupart des constats importants et mineurs sont corrigés dans le code. **Elle sera prête pour la production une fois la version 1.2.59 déployée et l'authentification des webhooks N8N publiée** (I1).

Le constat I1 avait été sous-évalué : le workflow `Get CSV` permettait une injection SQL sans authentification. Cette faille était critique. Elle est corrigée et en ligne.

### Vérifications sur la version 1.2.59

| Vérification                          | Résultat                                                                                   |
| ------------------------------------- | ------------------------------------------------------------------------------------------ |
| Types, lint, format, build            | OK                                                                                         |
| `npm audit`                           | 0 alerte                                                                                   |
| Services (abonnements, prix, courbes) | OK, avec une base factice                                                                  |
| Interface dans Chrome (ordinateur)    | OK, avec une API factice : paramètres, sessions, abonnements, erreurs d'accès, déconnexion |
| Interface sur mobile                  | Non vérifiée                                                                               |
| Vraie base, vraie connexion Google    | Non vérifiées                                                                              |
| `release.yml` sur GitHub              | Non vérifié : ne s'exécute qu'après un push                                                |

## 2. État des fonctionnalités

- **Terminé** : sessions, réseaux et règles tarifaires, abonnements au prorata, dashboard, estimateur, import de courbes Home Assistant, prix du carburant, connexion Google avec liste blanche, installation PWA.
- **Incomplet** : règles tarifaires par jour (`days`) et pas de facturation (`stepSize`), présents dans les types mais ignorés par le moteur ; migrations Supabase (dossier vide).
- **Abandonné** : réseau SoWatt, retiré des suggestions seulement.

## 3. Points forts à garder

- RLS activée sur les 6 tables du schéma de référence, avec un trigger empêchant un utilisateur de s'autoriser lui-même.
- Logique métier dans des services séparés des composants, avec des fonctions pures.
- TypeScript strict sans `any`, vues chargées à la demande, Gitleaks en CI.

## 4. Reste à faire

Effort : S (moins d'une heure), M (une demi-journée), L (plus d'une journée).

### Important

#### I1. Publier l'authentification des webhooks N8N

- **Emplacement** : workflows `[EV Tracker] Get CSV` et `[EV Tracker] Get values`.
- **État** : la vérification du jeton est prête et testée, mais enregistrée en brouillon.
- **Conséquence** : tant qu'elle n'est pas publiée, toute personne connaissant les URL, visibles dans le JavaScript du site, peut lire le kilométrage, la batterie et l'historique de charge.
- **Correction** : déployer la version 1.2.59, **puis** publier les deux brouillons. Dans l'ordre inverse, l'application en ligne perdrait le pré-remplissage et l'import.
- **Effort** : S.

### Mineur

- **M16. Types plus stricts que la base (partiel).** Type de chargeur, puissance, pourcentages et durée sont déclarés obligatoires dans `types.ts`, alors que le schéma les autorise vides. Effort S.
- **M20. Nom du projet Supabase.** « EV tacker » dans `package.json` : à corriger seulement si c'est une faute et non son vrai nom. Effort S.
- **M22. Fichiers volumineux.** `AddSessionForm.tsx`, `NetworkManager.tsx` et `NetworkConfigTab.tsx` dépassent 500 lignes. À découper lors d'une prochaine évolution. Effort M.
- **M23. Consommation réécrite à chaque sauvegarde.** `services/sessionService.ts` (`syncStoredConsumptionValues`) relit toutes les sessions alors que l'application recalcule cette valeur à l'affichage. À supprimer si rien d'externe ne lit la colonne. Effort S.
- **M26. Calculs critiques sans tests.** Vitest suffirait pour les prix, le prorata, les économies et les courbes. C'est une nouvelle dépendance, donc à valider. Effort M.

## 5. À vérifier

- **Base réelle contre schéma** : comparer les tables, policies et triggers de production à `.github/schema.sql`. La conclusion sur la RLS vaut pour ce fichier uniquement.
- **Données déjà touchées** : lignes en double dans `user_settings`, sessions à 0 km, sessions en double, sessions couvertes sans part d'abonnement.
- **Colonne `consumption_kwh_100km`** : est-elle lue par N8N ou un autre outil ? Condition pour appliquer M23.
- **Prix du carburant** : `services/fuelService.ts` lit au plus 100 relevés sans tri. La moyenne est-elle représentative ?
- **Email avec majuscules** : la recherche de `useAuthorization.ts` respecte la casse, mais pas la policy SQL. Un email saisi avec des majuscules dans la liste blanche pourrait être refusé.

## 6. Décisions à conserver

- Les données sont partagées entre tous les utilisateurs autorisés.
- Pas de mode hors ligne, service worker sans cache.
- Un abonnement couvre une carte de paiement, pas un réseau. En cas de chevauchement sur une carte, le plus récent s'applique.
- « Coût total » et « Coût/100km » incluent l'abonnement.
- Un kilométrage à 0 signifie « inconnu ».
- SoWatt est exclu des suggestions, mais conservé dans l'historique.
- Pas de passage à Tailwind 4, à ESLint 10 ni aux règles React Compiler, et pas de framework de test, sans demande explicite.

## 7. Plan d'action

1. Déployer la version 1.2.59 et vérifier la connexion, un ajout de session et la release GitHub.
2. Publier les deux brouillons N8N, puis tester le pré-remplissage et un import (I1).
3. Recalculer une fois les courbes globales, depuis les Paramètres, et les parts d'abonnement.
4. Contrôler les données déjà touchées et comparer la base au schéma (section 5).
5. Décider pour les tests (M26), puis pour la consommation stockée (M23).
