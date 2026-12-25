# Pigeon City (nom provisoire)

Étapes 1 et 2 : vol, tir, ville vivante et points dans un quartier d'essai.

Points : immeuble 5, arbre 10, monument 20, voiture 25, passant 50, chien 80. Le double si la cible bouge ; enchaînement jusqu'à ×3 ; une cible déjà touchée ne rapporte rien pendant 10 s.

```sh
npm install
npm run dev     # puis ouvrir l'adresse affichée
npm test
npm run build
```

| Action | Clavier AZERTY |
|---|---|
| Accélérer / freiner | Z / S ou flèches haut / bas |
| Tourner | Q / D ou flèches gauche / droite |
| Monter / descendre | Espace / Maj gauche |
| Lâcher | clic gauche ou E |

Sur téléphone : joystick à gauche (tourner, vitesse), boutons à droite (monter, descendre, lâcher). Portrait ou paysage.

Pour recharger, voler bas sur les miettes, près d'une fontaine ou au-dessus de la rivière (au nord).

Météo : soleil, vent, pluie, automne, neige, 40 s chacune. La flèche indique où le vent pousse les tirs. Toucher le nom de la météo (ou la touche M) passe à la suivante.

## Son

Bruitages synthétisés par le navigateur ; le bouton « Son » les coupe. Le son démarre au premier geste.

## Jouer à plusieurs

```sh
npm run build && npm run server   # dans un terminal
npm run dev                       # dans un autre
```

« Jouer à plusieurs » crée un salon à code (8 joueurs, parties de 5 minutes). Installation sur un serveur : `deploy/README.md`.
