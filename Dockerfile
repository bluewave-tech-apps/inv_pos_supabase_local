# syntax=docker/dockerfile:1.7
# Multi-stage production Dockerfile for TanStack Start + Workbox PWA + Prisma 7 (Port 3000)
FROM node:24-alpine AS base
RUN apk add --no-cache libc6-compat
ENV PNPM_HOME="/pnpm" \
    PATH="/pnpm:$PATH" \
    pnpm_config_store_dir="/pnpm/store"
RUN --mount=type=cache,id=npm,target=/root/.npm \
    npm install -g pnpm@10.26.1 && pnpm config set store-dir /pnpm/store

FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --prefer-offline --store-dir /pnpm/store

FROM base AS prod-deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --prod --frozen-lockfile --prefer-offline --store-dir /pnpm/store

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json prisma.config.ts ./
COPY prisma/schema.prisma ./prisma/schema.prisma
RUN pnpm run prisma:generate

COPY . .
ARG VITE_SUPABASE_URL=""
ARG VITE_SUPABASE_KEY=""
ARG BUILD_NODE_MAX_OLD_SPACE_SIZE=3072
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL \
    VITE_SUPABASE_KEY=$VITE_SUPABASE_KEY \
    NODE_OPTIONS="--max-old-space-size=${BUILD_NODE_MAX_OLD_SPACE_SIZE}"
RUN --mount=type=cache,id=vite,target=/app/node_modules/.vite \
    pnpm run build && pnpm run verify:pwa
RUN sed -i 's/\r$//' /app/docker/entrypoint.sh && chmod 755 /app/docker/entrypoint.sh

FROM node:24-alpine AS runner
LABEL org.opencontainers.image.title="inv-pos-supabase-local" \
      org.opencontainers.image.description="Inventory & POS Platform (TanStack Start + Prisma 7 + Workbox PWA)"
RUN apk add --no-cache tini libc6-compat
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    HOME=/tmp \
    XDG_CACHE_HOME=/tmp/.cache \
    NODE_OPTIONS="--max-old-space-size=768"

RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --from=builder --chown=appuser:appgroup /app/package.json ./
COPY --from=builder --chown=appuser:appgroup /app/prisma.config.ts ./
COPY --from=builder --chown=appuser:appgroup /app/prisma ./prisma
COPY --from=prod-deps --chown=appuser:appgroup /app/node_modules ./node_modules
COPY --from=builder --chown=appuser:appgroup /app/dist ./dist
COPY --from=builder --chown=appuser:appgroup /app/scripts/prod-server.mjs ./scripts/prod-server.mjs
COPY --from=builder --chown=appuser:appgroup --chmod=755 /app/docker/entrypoint.sh ./docker/entrypoint.sh

USER appuser
EXPOSE 3000
STOPSIGNAL SIGTERM

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["/sbin/tini", "--", "/app/docker/entrypoint.sh"]
CMD ["node", "scripts/prod-server.mjs"]
