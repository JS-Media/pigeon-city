#!/usr/bin/env bash
# Installe Pigeon City sur jsgame.fr, ouvert à tous (sans compte). À lancer sur le serveur,
# depuis le dossier qui contient jeu/, main.mjs et pigeon-city.service.
set -euo pipefail
cd "$(dirname "$0")"

CADDYFILE=${CADDYFILE:-/etc/caddy/Caddyfile}
WEB=${WEB:-/var/www/pigeon-city}       # à part de /var/www/jeux : publier.py n'y touche pas
JEUX=${JEUX:-/var/www/jeux}
APP=${APP:-/opt/pigeon-city}
UNIT=${UNIT:-/etc/systemd/system/pigeon-city.service}
SITE=${SITE:-https://jsgame.fr}
CURL=(curl -sk --noproxy '*' --max-time 10 --resolve jsgame.fr:443:127.0.0.1)

die() { echo "ARRÊT : $*" >&2; exit 1; }

[ -f main.mjs ] && [ -f jeu/index.html ] && [ -f pigeon-city.service ] || die "fichiers du jeu introuvables"
node=$(command -v node) || die "Node.js introuvable"
case "$(readlink -f "$node")" in /home/*) die "Node.js est installé dans /home, le service ne pourra pas le lire";; esac
grep -qx 'jsgame.fr {' "$CADDYFILE" || die "bloc « jsgame.fr { » introuvable dans $CADDYFILE"
sudo caddy validate --config "$CADDYFILE" --adapter caddyfile >/dev/null 2>&1 || die "la configuration Caddy actuelle est déjà invalide"

echo "Ceci met Pigeon City EN LIGNE sur $SITE/pigeon-city/, accessible à tout le monde sans compte."
read -r -p "Mettre en ligne ? (oui/non) " reponse
[ "$reponse" = oui ] || die "rien n'a été modifié"

# État des pages existantes, pour comparer après.
etat() {
  for p in / $(cd "$JEUX" && ls -d */ 2>/dev/null | grep -v '^pigeon-city/' | sed 's|^|/|'); do
    echo "$p $("${CURL[@]}" -o /dev/null -w '%{http_code}' "$SITE$p")"
  done
}
avant=$(etat)

sudo mkdir -p "$WEB" "$APP"
sudo cp -r jeu/. "$WEB/"
sudo cp main.mjs "$APP/main.mjs"
sudo chmod -R a+rX "$WEB" "$APP"
sudo cp pigeon-city.service "$UNIT"
sudo systemctl daemon-reload
sudo systemctl enable pigeon-city
sudo systemctl restart pigeon-city
for _ in 1 2 3 4 5 6 7 8 9 10; do
  [ "$(curl -s --noproxy '*' http://127.0.0.1:8787/health || true)" = pigeon-city ] && break
  sleep 1
done
[ "$(curl -s --noproxy '*' http://127.0.0.1:8787/health || true)" = pigeon-city ] \
  || die "le serveur de salons ne répond pas (sudo journalctl -u pigeon-city). Caddy n'a pas été touché."

sauvegarde="$CADDYFILE.avant-pigeon-$(date +%Y%m%d-%H%M%S)"
sudo cp -p "$CADDYFILE" "$sauvegarde"
echo "Sauvegarde de Caddy : $sauvegarde"
restaurer() {
  sudo cp -p "$sauvegarde" "$CADDYFILE"
  sudo systemctl reload caddy || true
  die "$* (ancienne configuration Caddy remise)"
}

if ! grep -q 'pigeon-city' "$CADDYFILE"; then
  nouveau=$(mktemp)
  awk -v web="$WEB" '{ print } $0 == "jsgame.fr {" {
    print "\t# Pigeon City : public, sans compte"
    print "\tredir /pigeon-city /pigeon-city/"
    print "\thandle /pigeon-city/ws {"
    print "\t\treverse_proxy 127.0.0.1:8787"
    print "\t}"
    print "\thandle_path /pigeon-city/* {"
    print "\t\troot * " web
    print "\t\tfile_server"
    print "\t}"
  }' "$CADDYFILE" > "$nouveau"
  sudo cp "$nouveau" "$CADDYFILE"   # cp garde les droits du fichier existant
  rm -f "$nouveau"
fi
sudo caddy validate --config "$CADDYFILE" --adapter caddyfile >/dev/null 2>&1 || restaurer "configuration refusée par Caddy"
sudo systemctl reload caddy || restaurer "Caddy n'a pas pu recharger"
sleep 2

apres=$(etat)
[ "$avant" = "$apres" ] || { diff <(echo "$avant") <(echo "$apres") || true; restaurer "des pages existantes ont changé"; }
code=$("${CURL[@]}" -o /dev/null -w '%{http_code}' "$SITE/pigeon-city/")
[ "$code" = 200 ] || restaurer "la page du jeu répond $code"
ws=$("${CURL[@]}" --http1.1 -i --max-time 3 -H 'Connection: Upgrade' -H 'Upgrade: websocket' \
  -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' \
  -H 'Origin: https://jsgame.fr' "$SITE/pigeon-city/ws" | head -1 || true)
case "$ws" in *101*) ;; *) restaurer "la connexion aux salons échoue : $ws";; esac

echo "C'est en ligne : $SITE/pigeon-city/  (les autres pages répondent comme avant)"
