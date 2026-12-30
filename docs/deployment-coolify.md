# Deploying Inventory & POS Platform on Coolify

This guide covers deploying the **Inventory & POS Operations Platform** (TanStack Start + Prisma 7 + Workbox PWA) on **Coolify v4+** using [Dockerfile.prod](../Dockerfile.prod) (recommended) or [docker-compose.prod.yml](../docker-compose.prod.yml), connected to **Supabase Cloud** and **Fleetbase**.

---

## Architecture Overview

- **Reverse Proxy & TLS**: Handled by Coolify's built-in Traefik/Caddy proxy (no extra proxy container is bundled).
- **App Container**: Runs a hardened multi-stage **Node 24 Alpine** image ([Dockerfile.prod](../Dockerfile.prod)) with `tini` as PID 1, non-root `appuser`, `curl` for healthchecks, and `scripts/prod-server.mjs` serving pre-compressed (`.br` / `.gz`) `dist/client` assets + `dist/server/server.js` SSR/API routes on port **`4000`**.
- **Startup Preflight & Fast Liveness**: `docker/entrypoint.sh` validates `DATABASE_URL` / `DIRECT_URL` at container boot (failing fast in `< 1s` with actionable diagnostics if missing), while `prod-server.mjs` handles `GET /api/health` directly in `< 1ms` and routes `GET /api/ready` through Prisma (`SELECT 1`).
- **Database & Auth (Supabase Cloud)**: Connects to PostgreSQL via `DIRECT_URL` first (falling back to `DATABASE_URL` when `DIRECT_URL` is unset), and Supabase Auth/Storage (`VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
- **Fleetbase Delivery Integration**: Server-side SDK (`@fleetbase/sdk`) configured via runtime-only `FLEETBASE_HOST` and `FLEETBASE_KEY`, plus inbound webhooks at `POST /api/webhooks/fleetbase` verified with `FLEETBASE_WEBHOOK_SECRET`.
- **Runtime Public Config + Dynamic CSP**: SSR injects `window.__APP_CONFIG__` on initial document load and dynamically computes `Content-Security-Policy` `connect-src` headers from `VITE_SUPABASE_URL` / `SUPABASE_URL` / `CSP_EXTRA_CONNECT_SRC`.

---

## 1. Prerequisites

1. **Coolify v4+** running on a VPS/server with Docker & Docker Compose v2+ (BuildKit enabled).
2. **Supabase Cloud Project** (with migrations & foundation seed data already applied):
   - Note your **Project URL** (`https://<project-ref>.supabase.co`), **Publishable/Anon Key**, and **Service Role Secret Key** (Project Settings -> API).
   - Note your **Transaction Pooler** connection string (`port 6543` with `?pgbouncer=true`) and **Direct** connection string (`port 5432`) from Project Settings -> Database -> Connect.
3. **Fleetbase Account / Instance**:
   - Note your `FLEETBASE_HOST` (e.g., `https://api.fleetbase.io`), live `FLEETBASE_KEY`, and webhook signing secret (`FLEETBASE_WEBHOOK_SECRET`).
4. **DNS Record**:
   - Point `pos.yourdomain.com` (A/AAAA record) to your Coolify server IP.

---

## 2. Generate Production Encryption Keys

Run this locally (or on your server) to generate two distinct 256-bit hex keys before configuring Coolify:

```bash
openssl rand -hex 32   # Use for INTEGRATION_ENCRYPTION_KEY
openssl rand -hex 32   # Use for BANKING_ENCRYPTION_KEY
```

> [!WARNING]
> Never reuse local `.env` or historical example keys in production. Store secrets only in Coolify's **Environment Variables** UI.

---

## 3. Create the Resource in Coolify

### Option A: Dockerfile Build Pack (Recommended — `/Dockerfile.prod`)

1. In Coolify, go to **Project -> Environment -> + New Resource**.
2. Choose **Git Repository** (Public or Private via GitHub App / Deploy Key) and select your branch.
3. Select **Build Pack**: **Dockerfile**.
4. Set **Dockerfile Location**: `/Dockerfile.prod`.
5. Under **Network -> Ports Exposes**: set **`4000`**.
6. Under **General -> Domains**:
   - Set `https://pos.yourdomain.com:4000` (Coolify terminates TLS on `:443` and proxies to container port `4000`).
7. Under **Healthcheck** (in Coolify UI):
   - `Dockerfile.prod` bundles `curl` and defines `HEALTHCHECK` against `http://127.0.0.1:4000/api/health`. In Coolify's Healthcheck settings, keep Path `/api/health` and Port `4000` (or rely on the image `HEALTHCHECK`).

### Option B: Docker Compose Build Pack (`/docker-compose.prod.yml`)

1. In Coolify, go to **Project -> Environment -> + New Resource** -> **Git Repository**.
2. Select **Build Pack**: **Docker Compose**.
3. Set **Docker Compose Location**: `/docker-compose.prod.yml`.
4. Under **Services -> `app` -> Domains**:
   - Set the domain with container port `4000`: `https://pos.yourdomain.com:4000`.
5. Under **Healthcheck**:
   - `docker-compose.prod.yml` already defines `curl -fsS --max-time 3 http://127.0.0.1:${PORT:-4000}/api/health`. Do not override the port away from `4000`.

> [!NOTE]
> `docker-compose.prod.yml` intentionally omits `container_name` and host `80`/`443` port bindings so Coolify can perform zero-downtime rolling updates and manage TLS certificates automatically. For local/VPS CLI runs, pass `--env-file .env.production`:
> `docker compose --env-file .env.production -f docker-compose.prod.yml up --build -d`

---

## 4. Configure Environment Variables in Coolify

In Coolify -> **Resource -> Environment Variables**, add the variables from [.env.production.example](../.env.production.example).

> [!IMPORTANT]
> **Runtime vs Build Variable Toggle in Coolify**
> `.dockerignore` excludes `.env` and `.env.production` from the image. Every secret (`DATABASE_URL`, `DIRECT_URL`, `SUPABASE_SERVICE_ROLE_KEY`, encryption keys) **must have Runtime enabled** (do **not** check *Build Variable* only). Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` need **Build + Runtime**.

### Required Variables

| Variable | Coolify Scope | Example Value | Notes |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | Runtime | `production` | Enforces prod CSP & HSTS |
| `HOST` | Runtime | `0.0.0.0` | Bind address inside container |
| `PORT` | Runtime | `4000` | Must match Coolify domain port (`:4000`) |
| `SHUTDOWN_TIMEOUT_MS` | Runtime | `15000` | Graceful shutdown drain timeout (ms) |
| `REQUEST_TIMEOUT_MS` | Runtime | `60000` | HTTP request timeout (ms) |
| `APP_URL` | Runtime | `https://pos.yourdomain.com` | Public HTTPS URL for auth redirects |
| `VITE_SUPABASE_URL` | **Build + Runtime** | `https://<project-ref>.supabase.co` | Public Supabase Cloud URL |
| `SUPABASE_URL` | Runtime | `https://<project-ref>.supabase.co` | Server-side fallback for public URL |
| `VITE_SUPABASE_KEY` | **Build + Runtime** | `sb_publishable_...` (or anon JWT) | Public Supabase client key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Runtime Only** | `sb_secret_...` (or service_role JWT) | Server-side admin secret — never check Build Variable |
| `DATABASE_URL` | **Runtime Only** | `postgresql://postgres.<ref>:<pw>@aws-0-<region>.pooler.supabase.com:6543/postgres?pgbouncer=true` | Fallback connection string used when `DIRECT_URL` is unset — must be enabled at Runtime |
| `DIRECT_URL` | **Runtime Only** | `postgresql://postgres:<pw>@db.<ref>.supabase.com:5432/postgres` | Primary runtime & migration PostgreSQL connection (`5432`) — prioritized over `DATABASE_URL` |
| `PG_SSL` | Runtime | `no-verify` | Recommended for Supabase Cloud with `pg` unless mounting Supabase CA cert |
| `PG_SSL_REJECT_UNAUTHORIZED` | Runtime | `false` | Matches `PG_SSL=no-verify` |
| `PG_POOL_MAX` | Runtime | `10` | Max Postgres pool connections per container |
| `PG_IDLE_TIMEOUT_MS` | Runtime | `30000` | Pool idle timeout (ms) |
| `PG_CONNECTION_TIMEOUT_MS` | Runtime | `5000` | Pool connect timeout (ms) |
| `INTEGRATION_ENCRYPTION_KEY` | **Runtime Only** | `<64-char-hex>` | AES-256-GCM key for sales channels |
| `INTEGRATION_ENCRYPTION_KEY_VERSION` | Runtime | `1` | Active key version |
| `BANKING_ENCRYPTION_KEY` | **Runtime Only** | `<64-char-hex>` | AES-256-GCM key for supplier banking details |
| `RUN_MIGRATIONS` | Runtime | `false` | Keep `false` (DB already migrated); set `true` only when shipping new Prisma migrations |
| `CSP_EXTRA_CONNECT_SRC` | Runtime | `""` | Optional comma/space-separated extra browser `connect-src` origins |

### Fleetbase Integration Variables

| Variable | Coolify Scope | Example Value | Notes |
| :--- | :--- | :--- | :--- |
| `FLEETBASE_HOST` | Runtime | `https://api.fleetbase.io` | Fleetbase API base URL |
| `FLEETBASE_KEY` | **Runtime Only** | `flb_live_...` | Server-side Fleetbase API key |
| `FLEETBASE_WEBHOOK_SECRET` | **Runtime Only** | `whsec_...` | Secret used to verify `POST /api/webhooks/fleetbase` |

> [!TIP]
> **Supabase Cloud SSL Note**: If you remove `?sslmode=require` from `DATABASE_URL` / `DIRECT_URL` and set `PG_SSL=no-verify` (with `PG_SSL_REJECT_UNAUTHORIZED=false`), `node-postgres` encrypts the connection with TLS without failing on Supabase's intermediate CA chain inside Alpine Linux. If you enforce `PG_SSL=require` + `PG_SSL_REJECT_UNAUTHORIZED=true`, mount Supabase's root CA certificate and pass `NODE_EXTRA_CA_CERTS`.

### Self-Hosted Supabase on Coolify (Internal Docker Network + HTTPS Gateway)

When running Coolify's self-hosted Supabase template on the same Coolify server:
1. **Attach Shared Docker Network**: In Coolify -> **Resource -> Network**, enable **Connect to Predefined Network** (`coolify`), or uncomment the `coolify` external network at the bottom of [docker-compose.prod.yml](../docker-compose.prod.yml), so the app container can resolve the Supabase DB/Supavisor container hostname directly.
2. **Disable Internal Postgres TLS**: Internal Docker Postgres/Supavisor containers typically do not serve TLS on the bridge network. Set `PG_SSL=disable` (Runtime Only) and ensure `DIRECT_URL` (primary runtime connection) points to the internal container hostname/port (e.g. `supabase-db:5432`). When `PG_SSL=disable`, conflicting `?sslmode=...` query params are automatically stripped.
3. **Public HTTPS Gateway Parity**: Set **both** `VITE_SUPABASE_URL` and `SUPABASE_URL` to your public HTTPS Kong URL (e.g. `https://supabasekong-....sslip.io`, no trailing slash) with **Build + Runtime** enabled so browser `window.__APP_CONFIG__`, server Auth requests, and CSP `connect-src` all match.
4. **Timeout Troubleshooting**: If Coolify logs show `[tenant-context-resolver] Control-plane resolution failed: Error: Connection terminated due to connection timeout`, verify that the app container is on the `coolify` network, `DIRECT_URL` uses the live Postgres container name and port (`5432`), and `PG_SSL=disable` is set.

---

## 5. Configure Supabase Cloud Auth & Fleetbase Webhooks

### Supabase Cloud Auth URLs
In **Supabase Dashboard -> Authentication -> URL Configuration**:
- **Site URL**: `https://pos.yourdomain.com`
- **Redirect URLs**:
  - `https://pos.yourdomain.com/**`
  - `https://pos.yourdomain.com/auth/reset-password`

### Fleetbase Inbound Webhook
In your **Fleetbase Dashboard -> Webhooks**:
- **Endpoint URL**: `https://pos.yourdomain.com/api/webhooks/fleetbase`
- **Signing Secret**: Copy into `FLEETBASE_WEBHOOK_SECRET` in Coolify.

---

## 6. Deploy & (If Needed) Bootstrap Super Admin

1. Click **Deploy** in Coolify.
   - Coolify builds `Dockerfile.prod` (`prisma:generate`, `vite build`, `build:sw`, `compress:assets`, `build:scripts`, `verify:pwa`) and starts `app` on port `4000`.
   - `docker/entrypoint.sh` runs the startup env preflight, checks `RUN_MIGRATIONS` (`false` skips `prisma migrate deploy`), and starts `node scripts/prod-server.mjs`.
2. **Only if your Supabase Cloud DB does not yet have a Super Admin user**, open Coolify's **Terminal** for the running `app` container and run:
   ```sh
   INITIAL_SUPER_ADMIN_EMAIL="admin@yourdomain.com" \
   INITIAL_SUPER_ADMIN_PASSWORD="YourStrongPassword123!" \
   node dist/scripts/bootstrap-super-admin.mjs
   ```
3. When shipping future schema changes, temporarily set `RUN_MIGRATIONS=true` in Coolify for that deploy (or run `./node_modules/.bin/prisma migrate deploy` from the Coolify Terminal), then set `RUN_MIGRATIONS=false` again.

---

## 7. Post-Deploy Verification

Run these checks from your workstation after Coolify marks the deployment healthy:

```bash
# 1. Liveness probe (expected: 200 JSON)
curl -fsS https://pos.yourdomain.com/api/health

# 2. Readiness probe including PostgreSQL check (expected: 200 JSON with db: "ok")
curl -fsS https://pos.yourdomain.com/api/ready

# 3. Pre-compressed static delivery & PWA Service Worker cache headers
curl -sI -H "Accept-Encoding: br" https://pos.yourdomain.com/manifest.webmanifest | grep -iE "content-encoding|content-type|cache-control"
curl -sI https://pos.yourdomain.com/sw.js | grep -iE "cache-control|service-worker-allowed|content-type"

# 4. Dynamic CSP & runtime config injection
curl -sD - -o /tmp/pos_home.html https://pos.yourdomain.com | grep -iE "content-security-policy|strict-transport-security"
grep -o "__app_config__.*" /tmp/pos_home.html | head -c 300
```

---

## 8. Troubleshooting

- **`[entrypoint] ERROR: Neither DATABASE_URL nor DIRECT_URL is configured at container runtime` / `Error: [Prisma] Neither DATABASE_URL nor DIRECT_URL is configured`**:
  `.dockerignore` prevents `.env` / `.env.production` from being baked into the image. In Coolify -> **Resource -> Environment Variables**, confirm `DATABASE_URL` (and `DIRECT_URL`) exist and are enabled for **Runtime** (not set as *Build Variable* only). Also verify Coolify's **Ports Exposes** / **Domain** port matches `4000`.
- **Healthcheck fails or rolls back**:
  `Dockerfile.prod` includes `curl` and exposes `/api/health` on port `4000`. Ensure Coolify's healthcheck port is `4000` (not `3000`) and path is `/api/health`.
- **`/api/ready` returns `503` with `self-signed certificate in certificate chain`**:
  Ensure `PG_SSL=no-verify` and `PG_SSL_REJECT_UNAUTHORIZED=false` in Coolify, and remove `?sslmode=require` from `DATABASE_URL` if `pg` overrides `ssl` options.
- **CSP blocks Supabase login or Realtime WebSockets**:
  Check the `Content-Security-Policy` response header. Ensure `VITE_SUPABASE_URL` is set to the exact `https://<project-ref>.supabase.co` origin (no trailing slash) and add any extra client API domains to `CSP_EXTRA_CONNECT_SRC`.
- **Fleetbase API calls fail with `Fleetbase API key is missing`**:
  Confirm `FLEETBASE_KEY` and `FLEETBASE_HOST` are set as runtime Environment Variables in Coolify and redeploy/restart the container.
- **Build fails during `pnpm install --frozen-lockfile`**:
  Ensure `pnpm-lock.yaml` is committed and up to date with `package.json`.
- **Service Worker serves stale UI after deploy**:
  Verify Coolify/Cloudflare is not overriding `/sw.js` caching (`Cache-Control` must remain `no-cache, no-store, must-revalidate`).
