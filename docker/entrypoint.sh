#!/bin/sh
set -e

case "${RUN_MIGRATIONS:-false}" in
  true|TRUE|1|yes|YES)
    if [ -z "${DIRECT_URL:-}" ] && [ -z "${DATABASE_URL:-}" ]; then
      echo "[entrypoint] ERROR: RUN_MIGRATIONS is enabled, but neither DIRECT_URL nor DATABASE_URL is set." >&2
      exit 1
    fi
    echo "[entrypoint] Running Prisma migrations (prisma migrate deploy)..."
    ./node_modules/.bin/prisma migrate deploy
    echo "[entrypoint] Migrations complete."
    ;;
  *)
    echo "[entrypoint] Skipping startup migrations (RUN_MIGRATIONS=${RUN_MIGRATIONS:-false})."
    ;;
esac

echo "[entrypoint] Starting application server..."
exec "$@"
