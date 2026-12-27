FROM node:24-alpine
LABEL org.opencontainers.image.source="https://github.com/ark-services-account/board-game-recreations"
ENV NODE_ENV=production PORT=8080 ARK_REPORT_PORT=8081 DATABASE_PATH=/data/ark.sqlite
WORKDIR /app
RUN mkdir /data && chown node:node /data
COPY games/risk/package*.json games/risk/
RUN npm ci --prefix games/risk --omit=dev --no-audit --no-fund
COPY games/risk games/risk
COPY site/package*.json site/
RUN npm ci --prefix site --omit=dev --no-audit --no-fund
COPY site site
ARG BUILD_ID=local
ENV BUILD_SHA=$BUILD_ID
USER node
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s CMD wget -qO /dev/null http://127.0.0.1:8080/healthz || exit 1
CMD ["node","site/server.mjs"]
