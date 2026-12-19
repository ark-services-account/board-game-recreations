FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ARG BASE_PATH=/
RUN BASE_PATH=$BASE_PATH npm run build

FROM node:24-alpine
ARG BUILD_ID=local
ARG BASE_PATH=/
LABEL org.opencontainers.image.source="https://github.com/ark-services-account/board-game-recreations"
ENV NODE_ENV=production PORT=8080 DATABASE_PATH=/data/market-floor.sqlite BUILD_SHA=$BUILD_ID BASE_PATH=$BASE_PATH
WORKDIR /app
RUN mkdir /data && chown node:node /data
COPY --from=build /app/dist ./dist
COPY --from=build /app/src/bot.ts /app/src/game.ts /app/src/news.ts /app/src/track.ts /app/src/store.ts /app/src/server.ts /app/src/shared.ts ./src/
USER node
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s CMD wget -qO /dev/null http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "src/server.ts"]
