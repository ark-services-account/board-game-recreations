FROM caddy:2-alpine
ARG BUILD_ID=local
LABEL org.opencontainers.image.source="https://github.com/ark-services-account/board-game-recreations"
COPY Caddyfile /etc/caddy/Caddyfile
COPY index.html favicon.svg slump.svg island.svg /srv/
EXPOSE 8080
