# Style cartoon et bruitages : plan

1. `src/effects.ts` (pur, testé) : ce qui vient de se passer entre deux états (lâcher, impact et sa nature, points, miettes).
2. `src/audio.ts` : bruitages Web Audio pilotés par ces événements ; bouton son.
3. `src/render/toon.ts` : matériau en aplats et contours ; `models.ts` : couleurs et personnages.
4. `src/render/fx.ts` : onomatopées, éclaboussures, nuages, ombres rondes.
5. Vérification dans le navigateur (bureau et téléphone simulé), relecture finale.
