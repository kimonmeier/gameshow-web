# syntax=docker/dockerfile:1
# Server mit allen Spielen. Bauen und starten: siehe README, «Server mit Docker».

FROM node:24-slim AS bauen
WORKDIR /app
# Erst nur die Paketlisten: So bleibt die Installation im Zwischenspeicher, wenn sich nur Code ändert.
COPY package.json yarn.lock ./
COPY gameshow-sdk/package.json gameshow-sdk/
COPY gameshow-lib/package.json gameshow-lib/
COPY gameshow-cli/package.json gameshow-cli/bin.mjs gameshow-cli/
COPY gameshow-server/package.json gameshow-server/
COPY gameshow-client/package.json gameshow-client/
COPY gameshow-desktop/package.json gameshow-desktop/
COPY games/package.json games/
# Ohne Skripte, sonst lädt Electron sein ganzes Programm herunter.
RUN yarn install --frozen-lockfile --ignore-scripts --non-interactive
COPY gameshow-sdk gameshow-sdk
COPY gameshow-lib gameshow-lib
COPY gameshow-cli gameshow-cli
COPY gameshow-server gameshow-server
COPY games games
# Die Apps nehmen nur Spiele an, deren Schlüssel sie kennen. Er muss darum derselbe sein
# wie beim Bau der App. Er ist nur während dieses Schritts da und landet nicht im Image.
# Mit RELEASE=1 vertraut der Server nur den Schlüsseln aus trusted-keys.json, wie die App.
ARG RELEASE
RUN --mount=type=secret,id=gsgame_key,target=/app/.keys/dev.pem,required=true \
	if [ "$RELEASE" = 1 ]; then export GSGAME_KEY="$(cat .keys/dev.pem)"; fi && \
	yarn workspace gameshow-games run build && yarn workspace gameshow-server run build

FROM node:24-slim
LABEL org.opencontainers.image.source=https://github.com/kimonmeier/gameshow-web
WORKDIR /app
ENV NODE_ENV=production PORT=3001 DATA_DIR=/data GAMES_DIR=/app/spiele
COPY --from=bauen /app/gameshow-server/dist/index.mjs server.mjs
COPY --from=bauen /app/games/dist spiele
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --start-interval=2s \
	CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/api/hallo`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server.mjs"]
