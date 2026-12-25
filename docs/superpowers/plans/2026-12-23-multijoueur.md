# Multijoueur : plan (étape 4 sur 4)

**Spec:** `docs/superpowers/specs/2026-12-22-jeu-pigeon-design.md` · Hébergement choisi par l'utilisateur : le serveur jsgame.fr.

- Salon avec un code à 4 lettres, 8 joueurs au plus. Le créateur lance la partie (5 minutes), classement, puis il peut relancer.
- Le serveur décide des impacts, des points et des réactions, avec les mêmes règles que le solo (`src/sim`). Le client fait voler son pigeon et envoie position et tirs.
- Acteurs et météo se calculent à partir de l'heure de la partie, donnée par le serveur ; le bouton de météo est inactif en salon.
- Serveur : Node.js + WebSocket (`server/`), à placer derrière le serveur web sous `/pigeon-city/ws`.
- Limite connue : la réserve de fientes reste comptée par le client ; le serveur ne limite que la cadence de tir.
