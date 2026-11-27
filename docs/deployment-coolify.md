# Deploying Inventory & POS Platform on Coolify (Docker Compose)

This guide covers deploying the **Inventory & POS Operations Platform** (TanStack Start + Prisma 7 + Supabase + Workbox PWA) on a **Coolify** server using `docker-compose.yml`, connected to a separate Supabase instance (either Coolify's one-click Supabase service or Supabase Cloud).

---

## Architecture Overview

- **Reverse Proxy & TLS**: Handled by Coolify's built-in Traefik/Caddy proxy (no extra Caddy container is included in `docker-compose.yml`).
- **App Container**: Runs a hardened multi-stage Node 22 Alpine image (`Dockerfile`) with `tini` as PID 1, non-root `appuser`, and a dedicated Node.js production HTTP server (`scripts/prod-server.mjs`) serving `dist/client` + `dist/server/server.js` on port `3000`.
- **Database & Auth**: Connects externally to PostgreSQL (`DATABASE_URL` pooled + `DIRECT_URL` direct) and Supabase (`VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
- **Runtime Public Config + Dynamic CSP**: SSR injects `window.__APP_CONFIG__` on initial document load and dynamically computes `Content-Security-Policy` `connect-src` headers from `VITE_SUPABASE_URL` / `SUPABASE_URL` / `CSP_EXTRA_CONNECT_SRC`, so one image can be promoted across staging and production without rebuilding.

---

## 1. Prerequisites

1. **Coolify v4+** running on a VPS/server with Docker & Docker Compose v2+.
2. **External Supabase Instance** ready:
   - **Option A (Self-hosted on Coolify)**: Deploy Coolify's Supabase one-click service and expose its Kong API gateway on HTTPS (e.g., `https://supabase.yourdomain.com`).
   - **Option B (Supabase Cloud)**: Create a Supabase project and note its Project URL, Anon/Publishable Key, Service Role Key, and Pooled + Direct Postgres connection strings.
3. **DNS Records**:
   - Point `pos.yourdomain.com` (or your chosen app domain) to your Coolify server IP.

---

## 2. Create the Resource in Coolify

1. In Coolify, go to **Project -> Environment -> + New Resource**.
2. Choose **Git Repository** (Public or Private via GitHub App / Deploy Key).
3. Select **Build Pack**: **Docker Compose**.
4. Set **Docker Compose Location**: `/docker-compose.yml` (the repository root `docker-compose.yml`).
5. Under **Domains / Services**:
   - Configure the domain for the `app` service: `https://pos.yourdomain.com:3000` (Coolify proxies HTTPS `:443` to container port `3000`).
   - Ensure **Healthcheck** in Coolify UI (if overridden) points to `GET /api/health` on port `3000`.

> [!NOTE]
> `docker-compose.yml` intentionally omits `container_name` and host `80`/`443` port bindings so Coolify can perform zero-downtime rolling updates and manage TLS certificates automatically.

---

## 3. Configure Environment Variables

In Coolify -> **Environment Variables**, add the variables defined in `.env.production.example`:

### Required Variables
| Variable | Purpose | Notes |
| :--- | :--- | :--- |
| `APP_URL` | Public HTTPS URL (`https://pos.yourdomain.com`) | Used for auth password reset redirects |
| `VITE_SUPABASE_URL` | Public Supabase URL (`https://supabase.yourdomain.com`) | Safe to set as both **Build** & **Runtime** variable |
| `VITE_SUPABASE_KEY` | Supabase anon/publishable key | Safe to set as both **Build** & **Runtime** variable |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role secret | Runtime only (server-side only, never exposed to browser) |
| `DATABASE_URL` | Pooled PostgreSQL URI (port `6543`) | Used by Prisma runtime (`@prisma/adapter-pg`) |
| `DIRECT_URL` | Direct PostgreSQL URI (port `5432`/`5433`) | Used by `prisma migrate deploy` |
| `INTEGRATION_ENCRYPTION_KEY` | 64-char hex AES-256-GCM key (`openssl rand -hex 32`) | Protects sales-channel credentials |
| `BANKING_ENCRYPTION_KEY` | 64-char hex key (`openssl rand -hex 32`) | Protects supplier banking details |

### Optional / Conditional Variables
- `RUN_MIGRATIONS`: Set to `"true"` for the **first deploy** (or when shipping schema migrations), then optionally revert to `"false"` for routine restarts.
- `PG_SSL`: Set to `"require"` for managed/cloud Postgres, or `"no-verify"` if connecting to a self-signed internal TLS database.
- `CSP_EXTRA_CONNECT_SRC`: Space- or comma-separated extra API origins (e.g., `https://api.fleetbase.io`).

### Co-located Self-Hosted Supabase on the Same Coolify Host
If Supabase runs on the same Coolify server and shares the `coolify` Docker network, you may uncomment the `networks:` block at the bottom of `docker-compose.yml`. Note that browser requests (Auth login, Realtime WebSockets) must still use the **public** HTTPS `VITE_SUPABASE_URL`.

---

## 4. Configure Supabase Auth & Storage

In your Supabase Dashboard -> **Authentication -> URL Configuration**:
- **Site URL**: `https://pos.yourdomain.com`
- **Redirect URLs**:
  - `https://pos.yourdomain.com/**`
  - `https://pos.yourdomain.com/auth/reset-password`

If using Inventory / Fulfillment storage buckets, run the bucket setup scripts or ensure the corresponding buckets exist in your Supabase Storage.

---

## 5. First-Time Deploy, Migrations & Super Admin Bootstrap

1. Set `RUN_MIGRATIONS=true` in Coolify Environment Variables for the initial deploy.
2. Click **Deploy** in Coolify.
   - `docker/entrypoint.sh` executes `./node_modules/.bin/prisma migrate deploy` before starting `node scripts/prod-server.mjs`.
   - If any migration fails, the container exits non-zero and Coolify aborts routing traffic.
3. Once healthy, open Coolify's **Terminal** for the running `app` container and bootstrap the initial Super Administrator:
   ```sh
   INITIAL_SUPER_ADMIN_EMAIL="admin@yourdomain.com" \
   INITIAL_SUPER_ADMIN_PASSWORD="YourStrongPassword123!" \
   node dist/scripts/bootstrap-super-admin.mjs
   ```
4. (Optional) Change `RUN_MIGRATIONS` back to `false` in Coolify if you prefer explicit migration windows on future releases.

---

## 6. Post-Deploy Verification

Run these checks from your workstation after Coolify marks the deployment healthy:

```bash
# 1. Liveness probe (expected: 200 JSON)
curl -fsS https://pos.yourdomain.com/api/health

# 2. Readiness probe including PostgreSQL check (expected: 200 JSON with db: "ok")
curl -fsS https://pos.yourdomain.com/api/ready

# 3. PWA Service Worker cache headers (expected: no-cache, no-store, must-revalidate + Service-Worker-Allowed: /)
curl -sI https://pos.yourdomain.com/sw.js | grep -iE "cache-control|service-worker-allowed|content-type"

# 4. Web App Manifest
curl -sI https://pos.yourdomain.com/manifest.webmanifest | grep -iE "content-type|cache-control"

# 5. Dynamic CSP & runtime config injection
curl -sD - -o /tmp/pos_home.html https://pos.yourdomain.com | grep -iE "content-security-policy|strict-transport-security"
grep -o "__app_config__.*" /tmp/pos_home.html | head -c 300
```

---

## 7. Troubleshooting

- **CSP blocks Supabase login or Realtime WebSockets**:
  Check `Content-Security-Policy` response header. Ensure `VITE_SUPABASE_URL` is set to the exact `https://...` origin your browser accesses (without a trailing slash mismatch) and add any extra API domains to `CSP_EXTRA_CONNECT_SRC`.
- **`/api/ready` returns `503` while `/api/health` returns `200`**:
  The Node server is up, but PostgreSQL is unreachable or SSL failed. Verify `DATABASE_URL`, firewall/network access from Coolify to Postgres, and `PG_SSL` (`require` vs `no-verify`).
- **Build fails during `pnpm install --frozen-lockfile`**:
  Ensure `pnpm-lock.yaml` is committed and up to date with `package.json`.
- **Service Worker serves stale UI after deploy**:
  Verify Coolify/Cloudflare is not overriding `/sw.js` caching (`Cache-Control` must remain `no-cache, no-store, must-revalidate`).
