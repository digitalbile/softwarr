# syntax=docker/dockerfile:1@sha256:572cebbc2b15e6f84c077742952674889cb63cd5e9b80abdffcbe587b6f19183

# The web and Go stages run on the build machine's own platform. Go
# cross-compiles for the target, so multi-arch builds skip emulation.
FROM --platform=$BUILDPLATFORM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM --platform=$BUILDPLATFORM golang:1.27-alpine@sha256:5f45016684b61f62471a0fb44e9f5db16a4583df2cd2897c8e601123415c124d AS build
ARG VERSION=dev
ARG TARGETOS TARGETARCH
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
COPY --from=web /src/web/dist ./web/dist
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH go build -trimpath -ldflags "-s -w -X main.version=${VERSION}" -o /out/softwarr ./cmd/softwarr

FROM alpine:3.25@sha256:deacde40308b959536d03736c06b3d40e090189155a25fe244ec5c606cf9dc2e
RUN apk add --no-cache su-exec ca-certificates tzdata
COPY --from=build /out/softwarr /app/softwarr
COPY docker/softwarr-wrapper.sh /usr/local/bin/softwarr
COPY docker/entrypoint.sh /entrypoint.sh
RUN chmod 0755 /usr/local/bin/softwarr /entrypoint.sh
ENV SOFTWARR_DATA_DIR=/config PUID=1000 PGID=1000 UMASK=022
EXPOSE 7979
VOLUME /config
ENTRYPOINT ["/entrypoint.sh"]
