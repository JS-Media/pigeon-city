# Jeu du pigeon : document de conception

« Pigeon City » est un nom provisoire.

## Intention

Un jeu dans le navigateur, en monde ouvert, drôle et immédiat, à partager entre amis : on est un pigeon dans une grande ville vivante et on lâche des fientes sur tout ce qui s'y trouve.
(Le « à partager entre amis » est une lecture de la demande, non corrigée à ce jour.)

## Objectifs

- Voler en 3D, caméra derrière le pigeon, et viser en hauteur.
- Ville vivante : piétons et voitures qui circulent et réagissent quand ils sont touchés.
- Cibles : personnes, voitures, arbres, monuments, bâtiments, etc.
- Points : plus la cible est petite, mobile ou rare, plus elle rapporte ; bonus d'enchaînement.
- Météo : soleil, pluie, vent (qui dévie le tir), feuilles d'automne, neige ; de l'eau (rivière, fontaines).
- Multijoueur.
- Mémoire limitée malgré le monde ouvert.

## Non-objectifs (première version)

- Rendu réaliste ou haut de gamme.
- Manette. (Le téléphone, d'abord exclu, a été ajouté à la demande de l'utilisateur : joystick et boutons tactiles.)
- Comptes, classement permanent, boutique, personnalisation.
- Une ville copiée d'un lieu réel.

## Ce qui serait un échec

- Le vol ou la visée sont désagréables.
- La ville paraît vide ou figée.
- Le jeu saccade sur un ordinateur portable récent.

## Contraintes

- Navigateur sur ordinateur (clavier et souris) et sur téléphone (tactile).
- Le multijoueur demande un serveur hébergé en ligne (hébergeur non choisi).

## Approches

| Approche | Avantage | Inconvénient |
|---|---|---|
| 2D vue de dessus | Rapide, léger | Plus de sensation de vol ni de hauteur |
| 3D low poly (**retenue**) | Sensation de vol, léger, faisable | Rendu simple |
| 3D cartoon haut de gamme ou réaliste | Plus beau | Plus long, plus lourd |

Choix de l'utilisateur : commencer en low poly. Le rendu (modèles, matériaux, lumière) reste séparé des règles du jeu pour pouvoir l'améliorer ensuite.

## Conception

### Jeu
- Un viseur au sol montre le point de chute, vent compris.
- La réserve de fientes est limitée ; elle se recharge en mangeant des miettes et en buvant aux fontaines.
- Les impacts laissent une tache sur la cible et affichent les points gagnés.

### Ville
- Rues, parc, rivière et quelques monuments inventés.
- Fabriquée par le code à partir d'un « numéro de départ » (graine) : même graine, même ville pour tous.
- Découpée en quartiers ; seuls les quartiers proches sont chargés et affichés.
- Les objets répétés sont dessinés en groupe (instanciation).

### Multijoueur
- Salon avec un code à partager, 8 joueurs au plus, parties de 5 minutes, classement en fin de partie.
- Le réseau transporte surtout les positions des joueurs, les tirs et les scores.
- La position des piétons et des voitures se calcule à partir de la graine et de l'heure de la partie, pour que tous les voient au même endroit sans les transmettre. Leurs réactions à un impact sont relayées par le serveur.

### Technique
- Three.js pour la 3D, petit serveur Node.js (WebSocket) pour les salons.
- Le jeu solo fonctionne sans serveur.

## Étapes de construction

1. Vol et tir.
2. Ville vivante et points.
3. Météo.
4. Multijoueur.

Chaque étape donne quelque chose de jouable.

## Laissé au réalisateur

Commandes exactes, réglages du vol et de la visée, barème des points, taille de la ville et des quartiers, choix des monuments inventés, sons et interface. Les modèles sont fabriqués par le code, ou tirés de bibliothèques libres de droits (licence à vérifier et à noter).
