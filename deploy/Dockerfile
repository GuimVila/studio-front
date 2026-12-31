FROM node:22-bookworm AS build
WORKDIR /srv/web
ENV NUXT_TELEMETRY_DISABLED=1 NITRO_PRESET=node-server
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --ignore-scripts --no-fund --no-audit
COPY . .
RUN npm rebuild && npm run build
FROM node:22-bookworm-slim
WORKDIR /srv/web
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /srv/web/.output ./.output
USER node
ENTRYPOINT ["node",".output/server/index.mjs"]
