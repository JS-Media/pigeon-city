# Installer Pigeon City sur jsgame.fr

Ces instructions supposent un serveur Linux avec Caddy et un accès administrateur.
**Elles n'ont pas été essayées sur jsgame.fr** : adapter les chemins à l'organisation du serveur.

## 1. Construire (sur une machine avec Node.js 22)

```sh
npm ci
npm run build   # dist/ = le jeu, dist-server/main.js = le serveur de salons
```

## 2. Copier

| Fichier | Destination sur le serveur |
|---|---|
| contenu de `dist/` | dossier web servi sous `https://jsgame.fr/pigeon-city/` |
| `dist-server/main.js` | `/opt/pigeon-city/main.mjs` |
| `deploy/pigeon-city.service` | `/etc/systemd/system/pigeon-city.service` |

Le serveur demande Node.js 22 (`node --version`).

## 3. Démarrer le serveur de salons

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now pigeon-city
curl http://127.0.0.1:8787/health   # doit répondre « pigeon-city »
```

## 4. Caddy

Dans le bloc `jsgame.fr`, **avant** la règle qui sert les fichiers :

```
redir /pigeon-city /pigeon-city/
reverse_proxy /pigeon-city/ws 127.0.0.1:8787
```

Puis `sudo systemctl reload caddy`. La politique de sécurité actuelle du site
(`connect-src 'self'`) autorise déjà cette connexion.

## 5. Vérifier

Ouvrir `https://jsgame.fr/pigeon-city/` sur deux appareils, créer un salon sur l'un,
le rejoindre avec le code sur l'autre.
