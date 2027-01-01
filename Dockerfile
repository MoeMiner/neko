FROM golang:1.26-alpine AS builder
WORKDIR /build
COPY go.mod go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod go mod download
COPY internal/ internal/
COPY main.go store.go ./
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /neko . && mkdir /empty-data

FROM scratch
WORKDIR /app
COPY --from=builder /neko ./
COPY --from=builder --chown=65532:65532 /empty-data/ ./data/
COPY web/dist/ ./web/dist/
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/app/neko"]
