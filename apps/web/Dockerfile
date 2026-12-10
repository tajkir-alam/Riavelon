# Build from the repository root: docker build -f apps/web/Dockerfile .
FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/core/package.json packages/core/
RUN pnpm install --frozen-lockfile --filter @riavelon/web...

FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/core packages/core
COPY apps/web apps/web
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_OUTPUT=standalone \
    AUTH_SECRET=build-time-placeholder-never-used-at-runtime \
    DATABASE_URL=postgres://build:build@127.0.0.1:5432/build
RUN pnpm --filter @riavelon/web build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN addgroup -S riavelon && adduser -S riavelon -G riavelon
COPY --from=build --chown=riavelon:riavelon /app/apps/web/.next/standalone ./
COPY --from=build --chown=riavelon:riavelon /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=riavelon:riavelon /app/apps/web/public ./apps/web/public
USER riavelon
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "apps/web/server.js"]
