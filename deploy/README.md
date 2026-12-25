# Installer Pigeon City sur jsgame.fr

Ces instructions supposent un serveur Linux avec Caddy et un accès administrateur.
**Elles n'ont pas été essayées sur jsgame.fr** : adapter les chemins à l'organisation du serveur.

## Installation automatique

Copier sur le serveur un dossier contenant `jeu/` (le contenu de `dist/`), `main.mjs`, `pigeon-city.service`
et `installer.sh`, puis lancer `bash installer.sh`. Le script demande confirmation, rend le jeu public
(sans compte), sauvegarde Caddy et revient en arrière si une page existante change.

Les étapes à la main sont décrites ci-dessous.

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

Dans le bloc `jsgame.fr`, ajouter :

```
redir /pigeon-city /pigeon-city/
handle /pigeon-city/ws {
	reverse_proxy 127.0.0.1:8787
}
```

Caddy classe lui-même les directives : la place de ce bloc ne suffit pas. Si le site a un
`try_files` ou un `handle` qui attrape tout au premier niveau, ranger ces règles de fichiers
dans leur propre `handle { … }`, sinon la connexion au salon n'atteint jamais le serveur.

```sh
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
curl -si --http1.1 -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' \
  -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' -H 'Origin: https://jsgame.fr' \
  --max-time 3 https://jsgame.fr/pigeon-city/ws | head -1   # attendu : 101 Switching Protocols
```

La politique de sécurité actuelle du site (`connect-src 'self'`) autorise déjà cette connexion.

## 5. Vérifier

Ouvrir `https://jsgame.fr/pigeon-city/` sur deux appareils, créer un salon sur l'un,
le rejoindre avec le code sur l'autre.
