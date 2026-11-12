# syntax=docker/dockerfile:1.7
#
# Ontos read-only demonstration image.
#   runtime — `node dist/boot.js`          (the read-only web server)
#   init    — `node dist/db/bootstrap.js`  (migrate + seed Acme Corp workspace)

ARG NODE_IMAGE=node:24.11.1-bookworm-slim@sha256:48abc13a19400ca3985071e287bd405a1d99306770eb81d61202fb6b65cf0b57

FROM ${NODE_IMAGE} AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
ARG VITE_SOURCE_URL=https://github.com/piercepartners/ontos-demo
ARG VITE_SOURCE_COMMIT=
RUN npm run build

FROM ${NODE_IMAGE} AS base-runtime
ENV NODE_ENV=production \
    ONTOS_DEMO_READONLY=1 \
    PORT=3000
WORKDIR /app

RUN printf '{ "private": true, "type": "module" }\n' > package.json

COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/db/migrations ./db/migrations

USER node

FROM base-runtime AS init
CMD ["node", "dist/db/bootstrap.js"]

FROM base-runtime AS runtime
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["node", "dist/boot.js"]
