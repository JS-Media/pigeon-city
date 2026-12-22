# Ville vivante et points : plan (étape 2 sur 4)

**Spec:** `docs/superpowers/specs/2026-12-22-jeu-pigeon-design.md` · Réalisation : dans la session, tests d'abord, relecture finale.

## Tâches

1. **Circulation** (`src/sim/traffic.ts`) : piétons, chiens et voitures suivent des boucles. La position ne dépend que de l'heure de la partie (même résultat pour tous les joueurs, comme le demande la spec). Aucun acteur ne traverse un immeuble, un arbre, le monument ou une fontaine.
2. **Points** (`src/sim/score.ts`) : immeuble 5, arbre 10, monument 20, voiture 25, passant 50, chien 80 ; ×2 si la cible roule ou marche. Enchaînement : impacts réussis à moins de 6 s d'écart, +0,5 par impact, plafonné à ×3 ; un tir dans le vide le casse. Une même cible ne rapporte plus rien pendant 10 s.
3. **Règles** (`src/sim/game.ts`) : un passant touché s'arrête 3 s, une voiture 2 s, un chien 1,5 s, puis repart de là où il était.
4. **Affichage** : acteurs animés et réactions, taches qui suivent la cible, score, enchaînement et « +points » à l'écran. Décor fusionné en un seul maillage et un maillage par acteur, pour les téléphones.

## Points à surveiller

- Toucher deux fois une cible déjà arrêtée : ni nouveaux points ni arrêt prolongé.
- Tache sur une cible qui roule : elle la suit.
- Toit ou mur d'immeuble : compte une fois, pas en boucle.
