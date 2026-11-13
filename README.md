# Inventory & POS Operations Platform (TanStack Start + Local Supabase)

High-performance, enterprise-grade **Inventory & Point of Sale (POS)** starter built on **TanStack Start**, **Local Supabase**, **Prisma 7 (`@prisma/adapter-pg`)**, **Event-Driven Clean Architecture (EDA)**, **ClickHouse & Airtable Hybrid Design Tokens**, and **FullCalendar**.

---

## 🏗️ Architecture Matrix

```
┌────────────────────────────────────────────────────────────────────────┐
│                        TanStack Start (React 19)                       │
│  - File-Based Routing (TanStack Router)                                │
│  - Isomorphic Type-Safe Server Functions (createServerFn)              │
│  - Full SSR Hydration + CSR                                            │
│  - TanStack Query v5 + TanStack Table v8                               │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
    ┌───────────────────────────────┴───────────────────────────────┐
    ▼                                                               ▼
┌──────────────────────────────────────┐        ┌───────────────────────────────────┐
│       Clean Architecture Modules     │        │     Event-Driven Outbox (EDA)     │
│  src/modules/                        │        │  - In-Process Typed Event Bus     │
│  ├── auth/         (API/Queries)     │        │  - Prisma Transactional Outbox    │
│  ├── admin/        (API/Queries)     │        │  - Supabase Realtime Channels     │
│  ├── inventory/    (API/Queries)     │        └─────────────────┬─────────────────┘
│  ├── restaurant/   (API/Queries)     │                          │
│  ├── rbac/         (Guards/Queries)  │                          │
│  ├── sales-channels/ (Omnichannel)   │                          │
│  └── events/       (Calendar/Queries)│                          │
└───────────────────┬──────────────────┘                          │
                    │                                             │
                    └──────────────────────┬──────────────────────┘
                                           ▼
┌────────────────────────────────────────────────────────────────────────┐
│                    Prisma 7 ORM (prisma.config.ts)                     │
│  - Driver Adapter: @prisma/adapter-pg (pg.Pool)                        │
│  - Transaction-mode Pooler (PgBouncer): localhost:6543/inventory       │
│  - Direct Session Pooler (Migrations): localhost:5433/inventory        │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                        Local Supabase Services                         │
│  - Gateway / Dashboard: http://localhost:8001                          │
│  - Auth & Realtime Pub/Sub Channels                                   │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 🎨 Design System Hybrid

- **ClickHouse Influence**: High-density monospace tabular figures (`font-mono-numbers`), dark-first telemetry surfaces (`#0B0E14`, `#111622`), amber/yellow accents (`#FACC15`), and sharp geometric borders.
- **Airtable Influence**: Rich color-coded semantic pills (`AirtableBadge`) for order statuses, SKU categories, table occupancy, and shift tags, paired with spreadsheet view toggles (`ViewSwitcher`).

---

## 🔌 Connection Parameters

```env
# Local Supabase Gateway
VITE_SUPABASE_URL="http://localhost:8001"
VITE_SUPABASE_KEY="sb_publishable_9wvcGx0aYDRzN7cHKDBVFx_TNYxDAXp"

# Postgres Connection Pooler (PgBouncer)
DATABASE_URL="postgresql://postgres:a67ff0910bd113c20dc8d25515a92eb0@localhost:6543/inventory?pgbouncer=true"

# Postgres Direct Connection (Migrations)
DIRECT_URL="postgresql://postgres:a67ff0910bd113c20dc8d25515a92eb0@localhost:5433/inventory"
```

---

## 🚀 Getting Started

### 1. Install Dependencies
```bash
pnpm install
```

### 2. Generate Prisma Client
```bash
pnpm prisma:generate
```

### 3. Run Development Server
```bash
pnpm dev
```
Open [http://localhost:3000](http://localhost:3000) to access the platform.

### 4. Run Test Suite
```bash
pnpm test
```

### 5. Production Build
```bash
pnpm build
```

---

## 📦 Modules Overview

| Module | Route | Description |
| :--- | :--- | :--- |
| **Overview** | `/` | Operational telemetry, revenue metrics, live EDA outbox feed |
| **Inventory** | `/inventory` | Stock catalog, movements ledger, and supplier directory |
| **Restaurant & POS** | `/restaurant/pos` | Cashier terminal, floor tables plan, kitchen display system (KDS), menu catalog |
| **Calendar & Events**| `/events` | Multi-view FullCalendar (DayGrid, TimeGrid, List) for shifts and meetings |
| **RBAC** | `/rbac/roles` | System roles, permissions matrix, and route authorization guards |
| **Admin** | `/admin` | Infrastructure status, database pool metrics, and store preferences |
| **Auth** | `/auth/login` | Sign in, store registration, and password recovery scaffolds |
| **API Endpoints** | `/api/health`, `/api/events`, `/api/webhooks/supabase` | REST & Webhook handlers |

---

## 🛡️ Security & SEO

- **Security Headers**: Strict CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`.
- **Input Sanitization**: Recursive XSS defense and sanitization (`sanitizeString`, `sanitizeObject`).
- **Validation**: Strict Zod schemas synchronized with Prisma models.
- **SEO Ready**: `robots.txt`, dynamic metadata builder, and OpenGraph card generator.
