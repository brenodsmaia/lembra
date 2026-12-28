#!/bin/sh
# Daily backup: saves the database here and in S3. Runs on the server, as root, through cron (docs/deploy-aws.md).
# Any error stops the script before the last line, so CloudWatch misses the signal and sends an email.
set -eu
umask 077 # only root can read the files
PATH="$PATH:/usr/local/bin:/snap/bin"
cd "$(dirname "$0")/.."

setting() { sed -n "s/^$1=//p" .env | tail -1 | tr -d '\r\042\047'; } # without quotes
FOLDER=${BACKUP_FOLDER:-/var/backups/lembra}
KEEP=7
FILE="$FOLDER/lembra-$(date -u +%Y%m%d-%H%M%S).dump"

mkdir -p "$FOLDER"
trap 'rm -f "$FILE.part"' EXIT
# Login sessions and email links stay out: a stolen backup must not let anyone in
docker compose exec -T db pg_dump -U postgres -Fc --exclude-table-data='spring_session*' --exclude-table-data=account_token lembra > "$FILE.part"
docker compose exec -T db pg_restore -f /dev/null < "$FILE.part" # reads it all, to refuse a damaged file
mv "$FILE.part" "$FILE"
ls -1t "$FOLDER"/lembra-*.dump | tail -n +$((KEEP + 1)) | xargs -r rm -f
echo "Saved $FILE ($(wc -c < "$FILE") bytes)"

BUCKET=$(setting BACKUP_BUCKET)
[ -n "$BUCKET" ] || { echo "BACKUP_BUCKET is empty in .env: there is NO copy outside this server" >&2; exit 1; }
AWS_REGION=$(setting AWS_REGION)
export AWS_REGION="${AWS_REGION:-sa-east-1}"
aws s3 cp --only-show-errors --sse AES256 "$FILE" "s3://$BUCKET/database/$(basename "$FILE")"
aws cloudwatch put-metric-data --namespace Lembra --metric-name BackupDone --value 1
echo "Copied to s3://$BUCKET/database/"
