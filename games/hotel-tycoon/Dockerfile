# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/game-data/package.json packages/game-data/
COPY packages/engine/package.json packages/engine/
COPY apps/server/package.json apps/server/
COPY web/package.json web/
RUN npm ci --no-audit --no-fund
COPY . .
ARG BASE_PATH=/
RUN BASE_PATH=$BASE_PATH npm run build -w packages/game-data \
  && npm run build -w packages/engine \
  && npm run build -w @hotel-tycoon/web \
  && npm run build -w @hotel-tycoon/server

FROM node:22-bookworm-slim
WORKDIR /app
ARG BASE_PATH=/
LABEL org.opencontainers.image.source="https://github.com/ark-services-account/board-game-recreations"
ENV NODE_ENV=production PORT=8080 BASE_PATH=$BASE_PATH
COPY --from=build /app/package.json ./
COPY --from=build /app/tsconfig.base.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages ./packages
COPY --from=build /app/apps ./apps
COPY --from=build /app/web/dist ./web/dist
ARG BUILD_ID=local
ENV BUILD_SHA=$BUILD_ID
USER node
EXPOSE 8080
CMD ["node", "apps/server/start.mjs"]