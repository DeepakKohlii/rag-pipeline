# Build context: repository root.
FROM node:22-bookworm-slim
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter @rag/web...
COPY packages/shared packages/shared
COPY apps/web apps/web
WORKDIR /app/apps/web
# The /api rewrite target is fixed at build time.
ARG API_URL=http://api:4000
ENV API_URL=$API_URL NEXT_TELEMETRY_DISABLED=1
RUN pnpm build
ENV NODE_ENV=production
CMD ["pnpm", "start", "-p", "3000"]
