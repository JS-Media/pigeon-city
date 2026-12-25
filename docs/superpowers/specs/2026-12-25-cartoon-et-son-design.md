# Style cartoon et bruitages

**But :** un jeu plus drôle et plus lisible sur petit écran. Demandé par l'utilisateur : style « très cartoon » (choix 3) et du son.

**Image :** contours noirs, couleurs vives, ombrage en aplats, pigeon et passants à grosses têtes et grands yeux, gros splotch avec onomatopée et éclaboussures, nuages.
**Son :** bruitages synthétisés par le navigateur (ailes, vent, pluie, lâcher, splotch, klaxon, aboiement, cri, points, miettes), bouton pour couper, choix mémorisé. Pas de musique ni de fichiers.
**Téléphone :** sans ombres calculées, remplacées par des ombres rondes, pour rester fluide.

## Approches
- Contours par coque noire autour de chaque forme (retenu : peu coûteux, net sur des formes simples).
- Détection des bords en post-traitement : trop lourd sur téléphone.
- Sons enregistrés : plus réalistes, mais fichiers à charger et licences à suivre.
