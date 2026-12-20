FROM golang:1.27.5-alpine@sha256:8a75a689dd0c842764e6df05ff6d8a06fd2c2824f3668352f747bef28e6b39fa AS build
WORKDIR /build
COPY main.go .
# Rebuild the stable Caddy release with the security fixes absent from its official binary.
RUN go mod init securetech-edge \
    && go get github.com/caddyserver/caddy/v2@v2.11.9 \
        github.com/klauspost/compress@v1.20.2 golang.org/x/net@v0.64.0 \
    && go mod tidy \
    && CGO_ENABLED=0 go build -trimpath -ldflags='-s -w' -o /out/caddy .

FROM caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0
USER root
RUN apk upgrade --no-cache \
    && mkdir -p /data/caddy /config/caddy \
    && chown -R 10001:10001 /data /config
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /out/caddy /usr/bin/caddy
USER 10001:10001
EXPOSE 8080 8443
