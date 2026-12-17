#!/bin/sh
set -e

trim_ws() {
  printf '%s' "$1" | tr -d '[:space:]'
}

if [ "${NODE_ENV:-production}" = "production" ] && [ "${SKIP_ENV_CHECK:-false}" != "true" ]; then
  db_url=$(trim_ws "${DATABASE_URL:-}")
  direct_url=$(trim_ws "${DIRECT_URL:-}")

  if [ -z "$db_url" ] && [ -z "$direct_url" ]; then
    cat >&2 <<'EOF'
[entrypoint] ERROR: Neither DATABASE_URL nor DIRECT_URL is configured at container runtime.
[entrypoint] If deploying on Coolify:
[entrypoint]   1. Open Resource -> Environment Variables.
[entrypoint]   2. Add DATABASE_URL (and optionally DIRECT_URL) with Runtime enabled (do NOT set as Build Variable only).
[entrypoint]   3. Redeploy the application.
EOF
    exit 1
  fi

  supa_url=$(trim_ws "${VITE_SUPABASE_URL:-${SUPABASE_URL:-}}")
  supa_key=$(trim_ws "${VITE_SUPABASE_KEY:-}")
  service_key=$(trim_ws "${SUPABASE_SERVICE_ROLE_KEY:-}")
  app_url=$(trim_ws "${APP_URL:-}")
  enc_key=$(trim_ws "${INTEGRATION_ENCRYPTION_KEY:-}")
  bank_key=$(trim_ws "${BANKING_ENCRYPTION_KEY:-}")
  support_secret=$(trim_ws "${SUPPORT_SESSION_SECRET:-}")
  fleetbase_webhook_secret=$(trim_ws "${FLEETBASE_WEBHOOK_SECRET:-}")

  if [ -z "$app_url" ]; then
    echo "[entrypoint] WARNING: APP_URL is not set; password reset redirects and host validation require APP_URL in production." >&2
  fi
  if [ -z "$supa_url" ]; then
    echo "[entrypoint] WARNING: Neither VITE_SUPABASE_URL nor SUPABASE_URL is set; Supabase Auth/API calls may fail." >&2
  else
    case "$supa_url" in
      http://*)
        echo "[entrypoint] WARNING: VITE_SUPABASE_URL/SUPABASE_URL starts with http://; production CSP requires https:// origins." >&2
        ;;
    esac
  fi
  if [ -z "$supa_key" ]; then
    echo "[entrypoint] WARNING: VITE_SUPABASE_KEY is not set; browser Supabase client initialization may fail." >&2
  fi
  if [ -z "$service_key" ]; then
    echo "[entrypoint] WARNING: SUPABASE_SERVICE_ROLE_KEY is not set; server-side auth/storage admin operations will fail." >&2
  fi
  if [ -z "$enc_key" ]; then
    echo "[entrypoint] WARNING: INTEGRATION_ENCRYPTION_KEY is not set; encrypted sales-channel credentials cannot be decrypted." >&2
  fi
  if [ -z "$bank_key" ]; then
    echo "[entrypoint] WARNING: BANKING_ENCRYPTION_KEY is not set; encrypted supplier/employee banking details cannot be read or stored." >&2
  fi
  if [ -z "$support_secret" ]; then
    echo "[entrypoint] WARNING: SUPPORT_SESSION_SECRET is not set; support sessions are disabled in production." >&2
  fi
  if [ -z "$fleetbase_webhook_secret" ]; then
    echo "[entrypoint] WARNING: FLEETBASE_WEBHOOK_SECRET is not set; inbound Fleetbase webhooks will fail closed." >&2
  fi
fi

case "${RUN_MIGRATIONS:-false}" in
  true|TRUE|1|yes|YES)
    if [ -z "$(trim_ws "${DIRECT_URL:-}")" ] && [ -z "$(trim_ws "${DATABASE_URL:-}")" ]; then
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
