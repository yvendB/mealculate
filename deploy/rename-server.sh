#!/bin/bash
# Used once, on the server that was set up under the old name: moves it to
# /opt/mealculate and renames the database. The old folder and the old volumes
# stay as they are, and if a step fails, the old version is started again.
#
#   sudo bash rename-server.sh mealculate.duckdns.org
set -euo pipefail

domain=${1:?Give the new domain}
old=/opt/whatfits
new=/opt/mealculate
compose_url=${COMPOSE_URL:-https://raw.githubusercontent.com/yvendB/mealculate/main/deploy/compose.yaml}

# So that no update runs at the same time.
exec 9> /run/whatfits
flock 9

# Everything that can go wrong without touching the running app comes first.
[ -d "$old" ] && [ ! -e "$new" ] || { echo "Expected $old and no $new"; exit 1; }
for volume in mealculate_pantry mealculate_certificates; do
  ! docker volume inspect "$volume" > /dev/null 2>&1 || { echo "$volume exists already"; exit 1; }
done
address() { getent ahostsv4 "$1" | awk 'NR == 1 { print $1 }'; }
old_domain=$(sed -n 's/^DOMAIN=//p' "$old/.env")
[ -n "$(address "$domain")" ] && [ "$(address "$domain")" = "$(address "$old_domain")" ] ||
  { echo "$domain does not point to the same address as $old_domain"; exit 1; }

undo() {
  trap - ERR
  echo 'That did not work. Starting the old version again.'
  (cd "$new" && docker compose down --volumes) || true
  rm -rf "$new"
  cd "$old" && docker compose up --detach --wait
  exit 1
}
trap undo ERR

mkdir "$new"
cp -p "$old/.env" "$new/.env"
sed -i "s/^DOMAIN=.*/DOMAIN=$domain/" "$new/.env"
curl -fsSL "$compose_url" -o "$new/compose.yaml"
sed 's/whatfits/mealculate/g; s/-fsS /-fsSL /' "$old/update.sh" > "$new/update.sh"
chmod +x "$new/update.sh"
cd "$new"
docker compose pull --quiet

cd "$old"
docker compose down
for volume in pantry certificates; do
  docker volume create --label com.docker.compose.project=mealculate \
    --label "com.docker.compose.volume=$volume" "mealculate_$volume" > /dev/null
  docker run --rm --volume "whatfits_$volume:/from:ro" --volume "mealculate_$volume:/to" \
    postgres:18 cp -a /from/. /to/
done

# A user cannot rename itself, so a second one does it and is removed again.
cd "$new"
docker compose up --detach --wait database
sql() { docker compose exec -T database psql --quiet --set ON_ERROR_STOP=1 --username "$1" --dbname postgres --command "$2"; }
sql whatfits 'CREATE ROLE renamer SUPERUSER LOGIN'
sql renamer 'ALTER DATABASE whatfits RENAME TO mealculate'
sql renamer 'ALTER ROLE whatfits RENAME TO mealculate'
sql mealculate 'DROP ROLE renamer'
docker compose up --detach --wait

trap - ERR
rm -f /etc/cron.d/whatfits
echo "*/5 * * * * root flock -n /run/mealculate $new/update.sh > /var/log/mealculate.log 2>&1" > /etc/cron.d/mealculate
echo "Done: https://$domain. When all is well, remove $old and the volumes whatfits_pantry and whatfits_certificates."
