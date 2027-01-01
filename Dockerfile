# syntax=docker/dockerfile:1.7

# ---------------------------------------------------------------------------
# Stage 1 — Compilation du moteur pur cof2-core en WebAssembly (wasm-pack)
# ---------------------------------------------------------------------------
FROM --platform=$BUILDPLATFORM rust:1.101.0-slim@sha256:80ef3a39857119e38e07dec5b547e64e0834a0454a94786fd3b4addf82d18f97 AS wasm-builder

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends pkg-config libssl-dev \
    && rm -rf /var/lib/apt/lists/* \
    && rustup target add wasm32-unknown-unknown \
    && cargo install wasm-pack --version 0.15.2 --locked

COPY Cargo.toml Cargo.lock ./
COPY crates ./crates
COPY src-tauri ./src-tauri
COPY src/data ./src/data

RUN wasm-pack build crates/cof2-wasm --target web --release --out-dir /app/wasm-pkg

# ---------------------------------------------------------------------------
# Stage 2 — Build du frontend React 19 en mode Web (VITE_TARGET=web)
# ---------------------------------------------------------------------------
FROM --platform=$BUILDPLATFORM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS web-builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html tsconfig.json vite.config.mts ./
COPY public ./public
COPY src ./src
COPY --from=wasm-builder /app/wasm-pkg ./src/platform/wasm-pkg

RUN npm run build:web:bundle

# ---------------------------------------------------------------------------
# Stage 3 — Image runtime Nginx non-root (100 % statique, zéro état serveur)
# ---------------------------------------------------------------------------
FROM nginxinc/nginx-unprivileged:1.31.7-alpine@sha256:b5047b9b76845eac124358373c6852377c52e4b05834a47647e955dd91cb8f1e AS runtime

USER root
# Arbitrage sécurité assumé : applique les derniers correctifs CVE Alpine sur
# l'image de base épinglée par digest (au prix de la reproductibilité bit-à-bit).
RUN apk upgrade --no-cache
USER 101

COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=web-builder /app/dist-web /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8080/ >/dev/null || exit 1
