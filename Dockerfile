# syntax=docker/dockerfile:1
# One image: the TypeType SABR engine with its test page, and TypeType-Token with its browser.
ARG SERVER_REV=9bbe9f1efaed4013a732baefb64572082bc618af
ARG PLAYER_REV=5247c8dda4ae8b0a4e6a3b24fc92827c724ecf44
ARG TOKEN_REV=1ca1c18b7e06c7e834e4e93bfab64941e91181c5

FROM --platform=$BUILDPLATFORM golang:1.27.5-alpine3.25 AS engine
ARG TARGETOS
ARG TARGETARCH
ARG SERVER_REV
ADD https://github.com/TypeType-Video/TypeType-Server.git#${SERVER_REV} /src
WORKDIR /src
COPY engine/cmd/sabr-test/ ./cmd/sabr-test/
RUN go mod download
RUN go test ./cmd/sabr-test ./internal/sabr
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH go build -trimpath -ldflags "-s -w" -o /out/sabr-test ./cmd/sabr-test

FROM --platform=$BUILDPLATFORM oven/bun:1.4.5-slim AS web
ARG PLAYER_REV
ADD https://github.com/TypeType-Video/TypeType-Player.git#${PLAYER_REV} /player
WORKDIR /web
COPY web/ ./
RUN printf '{"compilerOptions":{"paths":{"@typetype/mse":["../player/src/index.ts"]}}}' > tsconfig.json \
	&& bun build app.ts --target browser --format esm --minify --outfile /out/app.js \
	&& cp index.html style.css favicon.svg /out/

# The token stages and the runner follow TypeType-Token's own Dockerfile.
FROM --platform=$BUILDPLATFORM oven/bun:1.4.5-slim AS token-builder
ARG TOKEN_REV
ADD https://github.com/TypeType-Video/TypeType-Token.git#${TOKEN_REV} /token
WORKDIR /app
RUN cp /token/package.json /token/bun.lock ./
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
RUN bun install --frozen-lockfile
RUN cp -R /token/src ./src && cp /token/docker-entrypoint.sh ./
RUN bun build src/index.ts --outfile dist/index.js --target bun --external playwright

FROM oven/bun:1.4.5-slim AS token-deps
WORKDIR /app
COPY --from=token-builder /app/package.json /app/bun.lock ./
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
RUN bun install --frozen-lockfile --production

FROM mcr.microsoft.com/playwright:v1.66.0-noble@sha256:34fd38488e4367bb217f88795119f8f07eb2822ee8684d7f24d3430945319bbe AS runner
ARG TOKEN_REV
ARG BUILD_VERSION=1.7.0-dev
ARG BUILD_REVISION=${TOKEN_REV}
ARG BUILD_TIME=unknown
RUN apt-get update \
	&& DEBIAN_FRONTEND=noninteractive apt-get upgrade -y \
	&& apt-get purge -y gstreamer1.0-plugins-bad libgstreamer-plugins-bad1.0-0 \
	&& apt-get autoremove -y \
	&& rm -rf /var/lib/apt/lists/* /usr/lib/node_modules
WORKDIR /app
COPY --from=oven/bun:1.4.5-slim /usr/local/bin/bun /usr/local/bin/bun
COPY --from=token-deps /app/node_modules ./node_modules
COPY --from=token-builder /app/dist ./dist
COPY --from=token-builder /app/src/vendor ./dist/vendor
COPY --from=engine /out/sabr-test ./sabr-test
COPY --from=web /out ./web
COPY --chmod=755 entrypoint.sh ./entrypoint.sh
EXPOSE 8090
ENV NODE_ENV=production
ENV TYPE_TYPE_BUILD_VERSION=$BUILD_VERSION
ENV TYPE_TYPE_BUILD_REVISION=$BUILD_REVISION
ENV TYPE_TYPE_BUILD_TIME=$BUILD_TIME
ENV YOUTUBE_REMOTE_LOGIN_HEADLESS=false
ENV YOUTUBE_REMOTE_LOGIN_DISABLE_AUTOMATION_CONTROLLED=true
CMD ["./entrypoint.sh"]
