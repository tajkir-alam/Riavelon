# Build from the repository root: docker build -f apps/worker/Dockerfile .
# The Playwright base image ships Chromium and its system libraries, used to render designs and videos.
FROM mcr.microsoft.com/playwright:v1.65.2-noble AS base
RUN corepack enable
WORKDIR /app

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/core/package.json packages/core/
RUN pnpm install --frozen-lockfile --filter @riavelon/worker...
COPY packages/core packages/core
COPY apps/worker apps/worker
RUN pnpm --filter @riavelon/worker build \
 && pnpm --filter @riavelon/worker deploy --prod --legacy /out

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production \
    MIGRATIONS_DIR=/app/drizzle \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
COPY --from=build --chown=pwuser:pwuser /out/node_modules ./node_modules
COPY --from=build --chown=pwuser:pwuser /out/package.json ./package.json
COPY --from=build --chown=pwuser:pwuser /app/apps/worker/dist ./dist
COPY --from=build --chown=pwuser:pwuser /app/packages/core/drizzle ./drizzle
USER pwuser
CMD ["node", "--enable-source-maps", "dist/main.js"]
