#!/bin/sh
set -eu

# Ensure persistent data and rolling backup directories exist
mkdir -p /data /data/backups

if [ -f /data/bronchdash.db ] && [ "${AUTO_BACKUP_ON_START:-true}" = "true" ]; then
  BACKUP_FILE="/data/backups/bronchdash-$(date +%Y%m%d-%H%M%S).db"
  cp /data/bronchdash.db "$BACKUP_FILE"
  echo "[bronchdash] Saved pre-start SQLite backup: $BACKUP_FILE"
  ls -1t /data/backups/bronchdash-*.db 2>/dev/null | tail -n +8 | xargs -r rm -f
fi

echo "[bronchdash] Applying SQLite Prisma migrations..."
/opt/prisma-cli/node_modules/.bin/prisma migrate deploy --schema=./prisma/schema.prisma

if [ "${SEED_DEMO_DATA:-false}" = "true" ] && [ ! -f /data/.demo_seeded ]; then
  echo "[bronchdash] SEED_DEMO_DATA=true — loading initial 5-week de-identified demo dataset..."
  node ./dist/seed.cjs
  touch /data/.demo_seeded
fi

echo "[bronchdash] Starting server on port ${PORT:-3000}..."
exec node server.js
