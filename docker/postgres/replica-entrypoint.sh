#!/bin/sh
set -e

if [ -z "$POSTGRES_PRIMARY_HOST" ]; then
    echo "POSTGRES_PRIMARY_HOST is required"
    exit 1
fi

until pg_isready -h "$POSTGRES_PRIMARY_HOST" -p "${POSTGRES_PRIMARY_PORT:-5432}" -U "$POSTGRES_REPLICATION_USER"; do
    echo "Waiting for primary database at ${POSTGRES_PRIMARY_HOST}:${POSTGRES_PRIMARY_PORT:-5432}"
    sleep 2
done

if [ ! -s "$PGDATA/PG_VERSION" ]; then
    rm -rf "$PGDATA"/*

    export PGPASSWORD="$POSTGRES_REPLICATION_PASSWORD"
    pg_basebackup \
        -h "$POSTGRES_PRIMARY_HOST" \
        -p "${POSTGRES_PRIMARY_PORT:-5432}" \
        -D "$PGDATA" \
        -U "$POSTGRES_REPLICATION_USER" \
        -Fp \
        -Xs \
        -P \
        -R

    chown -R postgres:postgres "$PGDATA"
    chmod 700 "$PGDATA"
fi

exec docker-entrypoint.sh postgres \
    -c hot_standby=on \
    -c listen_addresses='*'
