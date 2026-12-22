# Espace Caisse

Gestion des inscriptions, encaissements, décaissements et badges pour plusieurs entités.
React, TypeScript, Firebase (Authentication, Firestore, Functions), Cloudflare Pages.

## Essayer sans Firebase

    npm install
    npm run demo

Compte de démo : `direction` / `demo1234`. Ajoutez `?vide` à l'adresse pour voir la première utilisation.

## Mise en ligne

### 1. Firebase (une seule fois)
1. Passer le projet `caisse-ef66f` au forfait Blaze (obligatoire pour les Functions). Créer aussi une alerte de budget.
2. Authentication : activer **Adresse e-mail/Mot de passe**. Dans Settings > User actions, décocher la création de compte par les utilisateurs.
3. Firestore : créer la base en mode production, région `europe-west1`. La région ne peut plus être changée.
4. Project settings > Your apps : ajouter une application Web.
5. Sur votre ordinateur :

        npm install -g firebase-tools
        npm install
        npm --prefix functions install
        firebase login
        firebase functions:secrets:set CLE_INSTALLATION
        npm run deploy:firebase

`CLE_INSTALLATION` est une phrase longue que vous choisissez. Elle sert une fois, à créer le premier compte.

### 2. Cloudflare Pages
- Commande : `npm run build`, dossier : `dist`, variable `NODE_VERSION` = `22`.
- Variables : celles de `.env.example`.

### 3. Premier compte
Ouvrir `https://votre-adresse/#/installation`, saisir la clé, puis suivre les cinq étapes.

### 4. Sauvegardes
Firestore ne sauvegarde pas tout seul. À faire avant de saisir de vraies données :

    gcloud firestore backups schedules create --project=caisse-ef66f --database='(default)' --recurrence=daily --retention=14d

## Sécurité
- Le navigateur ne peut rien écrire directement. Toutes les écritures passent par la fonction `api`, qui vérifie l'accès, l'entité, les montants et les références.
- Un paiement n'est jamais supprimé, il est annulé avec un motif. Chaque action est notée dans `journal`.
- Garder ce dépôt privé.

## Organisation
- `shared/` : règles de calcul et actions, utilisées par le serveur, les tests et la démo
- `functions/` : fonction serveur
- `src/` : application
- `tests/` : `npm test`
