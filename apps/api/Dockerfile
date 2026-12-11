# Build context: repository root.
FROM node:22-bookworm-slim
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter @rag/api...
COPY packages/shared packages/shared
COPY apps/api apps/api
WORKDIR /app/apps/api
ENV NODE_ENV=production MODEL_CACHE_DIR=/models
# tsx runs the TypeScript directly, including the shared package (kept as source).
CMD ["pnpm", "exec", "tsx", "src/index.ts"]
