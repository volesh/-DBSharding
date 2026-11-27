#!/usr/bin/env bash
set -euo pipefail

BASE_URL="http://localhost:3000"
COUNT=20
OUT=""
ENDPOINT=""
ID=""
TODO_ID=""

usage() {
    cat <<EOF
Fire many parallel requests at one endpoint and record every response to a file.

Usage:
  $0 --endpoint=users --id=<userId> [options]
  $0 --endpoint=todos --id=<userId> --todo-id=<todoId> [options]

Options:
  --count=N     Number of parallel requests (default: $COUNT)
  --url=URL     Base URL of the app (default: $BASE_URL)
  --out=PATH    Output file (default: results/<endpoint>-<id>-<timestamp>.log)

Examples:
  $0 --endpoint=users --id=1
  $0 --endpoint=todos --id=1 --todo-id=3 --count=50
EOF
    exit 1
}

for arg in "$@"; do
    case "$arg" in
        --endpoint=*) ENDPOINT="${arg#*=}" ;;
        --id=*) ID="${arg#*=}" ;;
        --todo-id=*) TODO_ID="${arg#*=}" ;;
        --count=*) COUNT="${arg#*=}" ;;
        --url=*) BASE_URL="${arg#*=}" ;;
        --out=*) OUT="${arg#*=}" ;;
        -h|--help) usage ;;
        *) echo "Unknown argument: $arg" >&2; usage ;;
    esac
done

[ -z "$ENDPOINT" ] && { echo "Missing --endpoint (users or todos)" >&2; usage; }
[ -z "$ID" ] && { echo "Missing --id" >&2; usage; }

case "$ENDPOINT" in
    users)
        REQUEST_PATH="/users/$ID"
        ;;
    todos)
        [ -z "$TODO_ID" ] && { echo "Missing --todo-id (required for --endpoint=todos)" >&2; usage; }
        REQUEST_PATH="/todos/$ID/$TODO_ID"
        ;;
    *)
        echo "Unknown endpoint \"$ENDPOINT\" (use users or todos)" >&2
        usage
        ;;
esac

if [ -z "$OUT" ]; then
    OUT="results/${ENDPOINT}-${ID}-$(date +%Y%m%d-%H%M%S).log"
fi
mkdir -p "$(dirname "$OUT")"

URL="${BASE_URL}${REQUEST_PATH}"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

echo "Firing $COUNT parallel requests at $URL"

for i in $(seq 1 "$COUNT"); do
    (
        raw="$(curl -sS -m 10 -w '\nHTTP_STATUS:%{http_code}' "$URL" 2>&1)"
        status="${raw##*HTTP_STATUS:}"
        body="${raw%HTTP_STATUS:*}"
        printf 'req=%03d status=%s response=%s\n' "$i" "$status" "$body" > "$TMP_DIR/$(printf '%03d' "$i").log"
    ) &
done
wait

cat "$TMP_DIR"/*.log > "$OUT"

echo "Done. $COUNT responses written to $OUT"

if grep -q '"serverHost"' "$OUT" 2>/dev/null; then
    echo
    echo "Distribution by serverHost:"
    grep -o '"serverHost":"[^"]*"' "$OUT" | sort | uniq -c | sort -rn
fi
