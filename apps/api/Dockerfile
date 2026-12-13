FROM node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498 AS base
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
WORKDIR /app
ENV HUSKY=0

FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml turbo.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/database/package.json packages/database/
COPY packages/shared/package.json packages/shared/
RUN echo "shamefully-hoist=true" >> .npmrc \
  && pnpm install --frozen-lockfile --filter @vh/api...

FROM deps AS builder
COPY apps/api ./apps/api
COPY packages/database ./packages/database
COPY packages/shared ./packages/shared
COPY docker/api-entrypoint.sh ./docker/api-entrypoint.sh
RUN pnpm --filter @vh/shared build
RUN pnpm --filter @vh/database build
RUN pnpm --filter @vh/api build

FROM node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498 AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV TZ=UTC
ENV HUSKY=0
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate

COPY --from=builder --chown=node:node /app/package.json /app/pnpm-workspace.yaml /app/.npmrc ./
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/apps/api/package.json ./apps/api/
COPY --from=builder --chown=node:node /app/apps/api/dist ./apps/api/dist
COPY --from=builder --chown=node:node /app/apps/api/node_modules ./apps/api/node_modules
# Only the compiled database package (migrations are bundled in dist) — never src/ or a
# local .env that `pnpm env:sync` may have written into packages/database. node_modules
# holds pnpm's workspace symlinks (@vh/shared, typeorm, pg) that dist/migrate.js resolves.
COPY --from=builder --chown=node:node /app/packages/database/package.json ./packages/database/
COPY --from=builder --chown=node:node /app/packages/database/dist ./packages/database/dist
COPY --from=builder --chown=node:node /app/packages/database/node_modules ./packages/database/node_modules
COPY --from=builder --chown=node:node /app/packages/shared ./packages/shared
COPY --from=builder --chown=node:node /app/docker/api-entrypoint.sh ./entrypoint.sh
RUN chmod +x ./entrypoint.sh && chown node:node ./entrypoint.sh

USER node
WORKDIR /app/apps/api
EXPOSE 3001
CMD ["/app/entrypoint.sh"]
