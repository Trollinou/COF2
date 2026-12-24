# syntax=docker/dockerfile:1.7

# ---------------------------------------------------------------------------
# Stage 1 — Compilation du moteur pur cof2-core en WebAssembly (wasm-pack)
# ---------------------------------------------------------------------------
FROM --platform=$BUILDPLATFORM rust:1-slim AS wasm-builder

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends pkg-config libssl-dev \
    && rm -rf /var/lib/apt/lists/* \
    && rustup target add wasm32-unknown-unknown \
    && cargo install wasm-pack --locked

COPY Cargo.toml Cargo.lock ./
COPY crates ./crates
COPY src-tauri ./src-tauri
COPY src/data ./src/data

RUN wasm-pack build crates/cof2-wasm --target web --release --out-dir /app/wasm-pkg

# ---------------------------------------------------------------------------
# Stage 2 — Build du frontend React 19 en mode Web (VITE_TARGET=web)
# ---------------------------------------------------------------------------
FROM --platform=$BUILDPLATFORM node:22-slim AS web-builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html tsconfig.json vite.config.mts tailwind.config.js postcss.config.cjs ./
COPY public ./public
COPY src ./src
COPY --from=wasm-builder /app/wasm-pkg ./src/platform/wasm-pkg

RUN npm run build:web:bundle

# ---------------------------------------------------------------------------
# Stage 3 — Image runtime Nginx non-root (100 % statique, zéro état serveur)
# ---------------------------------------------------------------------------
FROM nginxinc/nginx-unprivileged:1-alpine AS runtime

COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=web-builder /app/dist-web /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8080/ >/dev/null || exit 1
