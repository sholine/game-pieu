# Pieu !

Jeu de course de pions aux cartes, en ligne, à 4 ou 6 joueurs par équipes de 2. Chacun joue sur son téléphone, sa tablette ou son ordinateur, sans installation ni compte.

- Une partie se rejoint avec un lien ou un code à 4 lettres.
- L'ordinateur prend les places libres, au niveau normal ou difficile.
- Un joueur déconnecté retrouve sa place avec le même code et le même prénom.

Les règles complètes sont dans [REGLES.md](REGLES.md).

## Essayer sans rien installer

Ouvrez `essai/index.html` dans un navigateur. Vous jouez seul avec l'ordinateur aux autres places, sans réseau entre joueurs.

## Installer le jeu en ligne

Le jeu s'héberge gratuitement sur Google Apps Script. Seule la personne qui l'installe a besoin d'un compte Google.

1. Sur [script.google.com](https://script.google.com), créez un nouveau projet.
2. Remplacez le contenu de `Code.gs` par celui du fichier `Code.gs` de ce dépôt.
3. Ajoutez un fichier HTML nommé `index` (Google ajoute « .html ») et collez-y le contenu de `index.html`, à la racine de ce dépôt.
4. Enregistrez, puis choisissez **Déployer > Nouveau déploiement > Application Web** :
   - Exécuter en tant que : **Moi**
   - Qui a accès : **Tout le monde**
5. Validez les autorisations si Google les demande.
6. Ouvrez le lien qui se termine par `/exec`, créez une partie et envoyez le code aux autres joueurs.

> Ne collez pas `essai/index.html` dans Apps Script : cette version ne fonctionne pas en réseau.

## Mettre à jour

1. Remplacez le contenu des fichiers modifiés dans Apps Script et enregistrez.
2. Allez dans **Déployer > Gérer les déploiements**, cliquez sur le crayon et choisissez **Nouvelle version**.

Le lien reste le même. « Nouveau déploiement » créerait un autre lien.

## Fichiers

| Fichier | Rôle |
|---|---|
| `Code.gs` | Règles du jeu, joueurs ordinateur et serveur |
| `index.html` | Interface : accueil, plateau, cartes |
| `essai/index.html` | Version solo autonome |
| `REGLES.md` | Règles du jeu |
| `LICENSE`, `NOTICE` | Licence et mention de la source |

## Modifier le jeu

- Les règles sont toutes dans la fonction `creerMoteur()` de `Code.gs`. Le serveur la recopie dans la page : une règle ne se change qu'à cet endroit.
- N'écrivez pas de commentaire `//` dans `creerMoteur()` ni dans les scripts de `index.html` ; utilisez `/* */`.
- `essai/index.html` contient sa propre copie du code. Une modification des autres fichiers n'y est pas reportée automatiquement.

## Données et confidentialité

- Les parties (prénoms, cartes, position des pions) sont enregistrées dans les propriétés du projet Apps Script de l'hébergeur, qui peut les consulter.
- Les parties inactives depuis plus de 7 jours sont supprimées à la création d'une nouvelle partie.
- Une personne qui connaît le code d'une partie et le prénom d'un joueur peut prendre sa place.
- Les polices sont chargées depuis Google Fonts.

## Licence

Copyright 2026 Nicolas Tricot. Distribué sous [licence Apache 2.0](LICENSE).

Vous pouvez utiliser, modifier et redistribuer ce jeu, y compris commercialement. Si vous le redistribuez, vous devez notamment :

- joindre le texte de la licence ;
- conserver les mentions de copyright et celles du fichier [NOTICE](NOTICE), qui cite la source ;
- signaler les fichiers que vous avez modifiés.

Ce résumé ne remplace pas le texte de la licence.

## Origine

Pieu ! s'inspire du Tac-Tik et de la famille du Tock. C'est un projet indépendant, sans lien avec l'éditeur du Tac-Tik ni approbation de sa part. Les noms cités appartiennent à leurs propriétaires.
