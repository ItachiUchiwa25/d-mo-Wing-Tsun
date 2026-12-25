# Wing Tsun Loverval – application du club

Application mobile (PWA) du club, avec deux entrées :

- **Entrée professeur** : fiches élèves, appel, préparation des cours, techniques, matériel, stages, rappels, statistiques et messages aux élèves.
- **Entrée élève** : progression vers le grade suivant (90 h, stages compris), techniques du prochain grade et à revoir à la maison (avec vidéo), parcours (grades et stages), messages de Seb, demandes à Seb, inscription aux stages, coordonnées.

Elle s'installe sur le téléphone depuis le navigateur (« Ajouter à l'écran d'accueil »), marche sans internet (les données se synchronisent toutes seules au retour du réseau) et envoie des notifications.

Une maquette cliquable avec des élèves fictifs se trouve dans `maquette/index.html`.

## Ce qu'il y a dans le dépôt

| Dossier / fichier | Rôle |
| --- | --- |
| `public/` | L'application (HTML, CSS, JavaScript, icônes, service worker) |
| `public/firebase-config.js` | Les clés du projet Firebase, **à remplir** |
| `firestore.rules` | Qui peut lire et écrire quoi (chaque élève ne voit que sa fiche) |
| `functions/` | Notifications et rappels automatiques (assurance, cotisation, stages) |
| `firebase.json` | Configuration de l'hébergement Firebase |

## Mise en route (une seule fois, environ 30 minutes)

### 1. Créer le projet Firebase
1. Aller sur https://console.firebase.google.com avec un compte Google (celui du club ou de Seb) et créer un projet, par exemple `wing-tsun-loverval`.
2. **Authentication** > Commencer > activer **E-mail/Mot de passe**.
3. **Firestore Database** > Créer une base de données > emplacement `europe-west1` (Belgique) > mode production.
4. **Paramètres du projet** (roue dentée) > Vos applications > icône Web `</>` > enregistrer l'appli. Copier les valeurs de `firebaseConfig` dans `public/firebase-config.js`.
5. **Paramètres du projet** > Cloud Messaging > Certificats Web push > Générer une paire de clés. Copier la clé dans `VAPID_KEY` de `public/firebase-config.js`.
6. Mettre l'identifiant du projet dans `.firebaserc` à la place de `A_REMPLIR`.

### 2. Mettre l'appli en ligne
Sur un ordinateur avec Node.js 22 installé :

```bash
npm install -g firebase-tools
firebase login
cd functions && npm install && cd ..
firebase deploy
```

L'adresse de l'appli s'affiche à la fin (par exemple `https://wing-tsun-loverval.web.app`).

> Les notifications et les rappels automatiques (dossier `functions/`) demandent le forfait **Blaze** de Firebase (paiement à l'usage). Pour un club de cette taille, cela reste dans la partie gratuite, mais Google demande une carte. Sans Blaze, déployez seulement l'appli et les règles : `firebase deploy --only hosting,firestore`. Tout fonctionne alors, sauf les notifications.

### 2 bis. Ou mise en ligne automatique depuis GitHub (sans rien installer)
1. Console Firebase > roue dentée > **Paramètres du projet** > onglet **Comptes de service** > **Générer une nouvelle clé privée**. Un fichier `.json` se télécharge.
2. GitHub > le dépôt > **Settings** > **Secrets and variables** > **Actions** > **New repository secret**. Nom : `FIREBASE_SERVICE_ACCOUNT`. Valeur : tout le contenu du fichier `.json` (ouvrez-le avec le Bloc-notes, copiez tout).
3. GitHub > onglet **Actions** > « Mise en ligne Firebase » > **Run workflow**. Ensuite, chaque modification de `main` remet l'appli en ligne toute seule.
4. Supprimez le fichier `.json` de votre ordinateur : il donne accès au projet.

### 3. Créer le compte du professeur
1. Ouvrir l'appli, choisir **Entrée élève** > « Première fois ? Créer mon compte » et créer le compte de Seb **sans code**.
2. L'appli affiche un écran « Entrez votre code d'accès » avec un **identifiant**. Le copier.
3. Dans la console Firebase > Firestore > Démarrer une collection `users` > ID du document = cet identifiant > champ `role` (texte) = `prof`.
4. Recharger l'appli : vous arrivez dans l'espace professeur. Ensuite, passez toujours par **Entrée professeur**.
5. Pour ajouter Seb plus tard : Seb crée son compte de la même façon (sans code), vous envoie l'identifiant affiché, et vous le collez dans **Réglages > Ajouter un professeur**.

### 4. Inscrire les élèves
1. Seb crée la fiche de l'élève (nom, prénom, téléphone, adresse, e-mail).
2. La fiche affiche un **code d'accès** (ex. `K7QF-M2XA`). Seb le donne à l'élève.
3. L'élève ouvre l'appli > **Entrée élève** > « Créer mon compte avec mon code », puis ajoute l'appli à l'écran d'accueil et touche **Activer les notifications**.

Sur iPhone, les notifications ne marchent qu'une fois l'appli ajoutée à l'écran d'accueil (iOS 16.4 ou plus récent).

## Rappels automatiques
Chaque matin à 9h (heure belge), la fonction `rappelsQuotidiens` envoie à l'élève, dans ses messages et en notification :
- assurance et cotisation : 1 mois, 7 jours et le jour de l'échéance ;
- stages : J-30 à tous, J-7 à tous (relance ou mémo), J-1 aux inscrits, avec le lien Waze.

Seb peut couper les rappels d'un stage dans sa fiche.

Les jours de cours, les élèves attendus (selon leur formule) qui n'ont pas encore répondu reçoivent aussi « Tu viens au cours aujourd'hui ? » avec les boutons **Je viens** / **Je ne viens pas**. Rien n'est envoyé si Seb a bloqué la date (« Pas de cours ce jour-là ? » sur son Accueil, ou « Bloquer des dates » dans Cours & appel). Un cours en plus ajouté dans Cours & appel est annoncé comme les autres, sauf aux élèves qui ont un jour fixe. Après une pause de 7 jours bloqués ou plus, tous les élèves reçoivent « Les cours reprennent ! » le premier lundi non bloqué, à la place de la question du matin.

Salles : lundi F5 (1er étage) et jeudi F4 (rez-de-chaussée) au départ. La salle habituelle se règle dans Réglages (`config/club.salles`) ; pour une seule date, toucher le jour dans Cours & appel (`config/club.sallesDates`). L'élève voit la salle de son prochain cours. Centre fermé mais cours maintenu : toucher la date bloquée puis « Faire cours quand même, chez Seb » ; le rappel du matin annonce le changement de lieu.

## Cours privés
L'élève touche « Demander un cours privé » (Ma progression), sans choisir de date. Seb voit la demande sur son Accueil et propose la date, l'heure et le lieu, ou refuse. L'élève répond « Ça me va » ou « Pas possible ». Chaque étape prévient l'autre personne. Données : collection `prives` (voir `public/prive.js`). Ces heures ne comptent pas dans les heures du grade et aucun prix n'est affiché, en attendant la réponse de Seb.

## Règles du club intégrées
- 90 h de cours et de stage pour passer au grade suivant (modifiable dans Réglages).
- Un stage compte 5 h, coûte 45 € ; un passage de grade coûte 15 €.
