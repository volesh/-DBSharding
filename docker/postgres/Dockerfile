FROM postgres:16-alpine

COPY init-primary.sh /docker-entrypoint-initdb.d/01-init-primary.sh
COPY replica-entrypoint.sh /usr/local/bin/replica-entrypoint.sh

RUN chmod +x /docker-entrypoint-initdb.d/01-init-primary.sh /usr/local/bin/replica-entrypoint.sh
