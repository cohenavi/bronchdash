#!/bin/sh
set -eu

# Ensure persistent data directory exists
mkdir -p /data

echo "[bronchdash] Applying SQLite Prisma migrations..."
/opt/prisma-cli/node_modules/.bin/prisma migrate deploy --schema=./prisma/schema.prisma

if [ "${SEED_DEMO_DATA:-false}" = "true" ] && [ ! -f /data/.demo_seeded ]; then
  echo "[bronchdash] SEED_DEMO_DATA=true — loading initial 5-week de-identified demo dataset..."
  node ./dist/seed.cjs
  touch /data/.demo_seeded
fi

echo "[bronchdash] Starting server on port ${PORT:-3000}..."
exec node server.js
