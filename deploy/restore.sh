#!/bin/sh
# Brings a backup back. Run on the server, as root:
#   deploy/restore.sh test FILE      restores into a temporary database, shows what is in it and deletes it. The site keeps running.
#   deploy/restore.sh replace FILE   replaces the site's data. The current data is kept under another name.
set -eu
cd "$(dirname "$0")/.."
MODE=${1:-} FILE=${2:-}
case "$MODE" in test|replace) ;; *) sed -n '2,4p' "$0"; exit 1 ;; esac
[ -f "$FILE" ] || { echo "File not found: $FILE" >&2; exit 1; }

sql() { docker compose exec -T db psql -U postgres -qAt -v ON_ERROR_STOP=1 "$@"; }

drop_copy() { sql -c "drop database if exists lembra_restore"; }

drop_copy
trap drop_copy EXIT # client data must not stay behind, even if something fails
sql -c "create database lembra_restore owner lembra"
docker compose exec -T db pg_restore -U lembra -d lembra_restore --no-owner --exit-on-error < "$FILE"
echo "Restored. Records in this backup:"
sql -d lembra_restore -F ': ' -c "select 'brokers', count(*) from broker union all select 'people', count(*) from person union all select 'companies', count(*) from company"

if [ "$MODE" = test ]; then
	echo "Test finished. The site's data was not touched."
	exit 0
fi

OLD="lembra_before_$(date -u +%Y%m%d_%H%M%S)"
trap 'docker compose start app; drop_copy' EXIT # the site comes back even if something below fails
docker compose stop app
sql -1 -c "alter database lembra rename to $OLD" -c "alter database lembra_restore rename to lembra" # both or none
echo "Done. Everyone has to log in again. The previous data is in the database $OLD."
