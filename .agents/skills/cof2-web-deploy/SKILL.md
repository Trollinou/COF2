---
name: cof2-web-deploy
description: >-
  Runbook de build, test smoke WebAssembly, validation Docker/Nginx/CSP et déploiement
  Caddy (Debian Trixie) pour la cible Web statique de Le Grimoire d'Osgild (COF2).
  À activer quand l'utilisateur demande de compiler, déboguer, conteneuriser ou déployer
  la version Web WASM (`cof2.egsoft.fr` ou test local Docker).
---

# Build & Déploiement Web WASM (Docker / Caddy)

## 1. Prérequis locaux (macOS)
- `rustup target add wasm32-unknown-unknown`
- `brew install wasm-pack`
- Pour tester Docker en local : installer et **laisser lancé** OrbStack (ou Colima / Docker Desktop) pendant les commandes `docker`. Sur Debian Trixie, Docker tourne en service système.

## 2. Build & test smoke du `.wasm`
1. `cargo check --target wasm32-unknown-unknown -p cof2-wasm`
2. `npm run build:web` (compile `crates/cof2-wasm` vers `src/platform/wasm-pkg/` puis bundle Vite vers `dist-web/`).
   - Note : `wasm-opt = false` dans `crates/cof2-wasm/Cargo.toml` évite le téléchargement fragile de `binaryen` en Docker/ARM64.
3. Vérifier l'isolation des bundles :
   - Aucun `@tauri-apps` / `__TAURI__` dans `dist-web/`.
   - `dist/index.html` conserve `script-src 'self';` ; `dist-web/index.html` contient `script-src 'self' 'wasm-unsafe-eval';`.
4. Test smoke Node directement sur le binaire compilé :
   ```bash
   node --input-type=module -e '
   import fs from "node:fs";
   import { initSync, sync_clock, create_default_character, compute_character, validate_character } from "./src/platform/wasm-pkg/cof2_wasm.js";
   initSync({ module: fs.readFileSync("./src/platform/wasm-pkg/cof2_wasm_bg.wasm") });
   sync_clock(Date.now());
   const c = JSON.parse(create_default_character());
   if (c.status !== "ok") throw new Error("create failed");
   const s = JSON.parse(compute_character(JSON.stringify(c.data)));
   if (s.status !== "ok") throw new Error("compute failed");
   const v = JSON.parse(validate_character(JSON.stringify(c.data)));
   if (v.status !== "ok") throw new Error("validate failed");
   console.log("WASM smoke OK:", c.data.id, c.data.updatedAt, "maxHp=", s.data.maxHp);
   '
   ```

## 3. Pièges Dockerfile & Nginx à vérifier
- **`Dockerfile`** : copier tous les membres workspace (`Cargo.toml`, `Cargo.lock`, `crates`, `src-tauri`, `src/data` pour `include_str!`) et respecter les noms exacts de config frontend (`index.html`, `tsconfig.json`, `vite.config.mts`).
- **`deploy/nginx.conf`** :
  - Toujours utiliser `include /etc/nginx/mime.types;` (ne jamais écrire `types { application/wasm wasm; }` seul dans `server {}`, ce qui écraserait HTML/JS/CSS/WOFF2).
  - Répéter les directives `add_header` de sécurité dans tout bloc `location` qui définit `Cache-Control` (Nginx n'hérite pas de `add_header`).
- **Vérification locale Docker** :
  ```bash
  docker compose -f deploy/docker-compose.yml up -d --build
  docker ps --filter name=cof2-web
  curl -sS -D - -o /dev/null http://127.0.0.1:8080/
  curl -sS -H "Accept-Encoding: gzip" -D - -o /dev/null http://127.0.0.1:8080/assets/<fichier>.wasm
  ```
  Vérifier : `cof2-web` `(healthy)`, `Content-Type: application/wasm`, `Content-Encoding: gzip`, `Cache-Control: no-cache` sur `index.html`, `immutable` sur `/assets/`, et CSP avec `'wasm-unsafe-eval'`.
  Arrêt local : `docker compose -f deploy/docker-compose.yml down`.

## 4. Déploiement & mise à jour sur Debian Trixie (OVH + Caddy)
1. DNS : entrée `A` (et `AAAA` si IPv6) de `cof2.egsoft.fr` vers le serveur (`dig +short cof2.egsoft.fr`).
2. Si Caddy tourne dans Docker : inspecter son réseau externe, décommenter `networks:` dans `deploy/docker-compose.yml`, commenter `ports:`, et utiliser `reverse_proxy cof2-web:8080` (`deploy/Caddyfile.example`). Sinon (Caddy système) : garder `127.0.0.1:8080:8080` et utiliser `reverse_proxy 127.0.0.1:8080`.
3. Déploiement / mise à jour :
   - **Image pré-compilée GHCR (recommandé)** : l'image `ghcr.io/trollinou/cof2-web:latest` (`linux/amd64,linux/arm64`) est publiée par `.github/workflows/docker-web.yml`. Sur le serveur, retirer/commenter le bloc `build:` de `deploy/docker-compose.yml` puis lancer :
     ```bash
     docker compose -f deploy/docker-compose.yml pull && docker compose -f deploy/docker-compose.yml up -d
     ```
   - **Build manuel depuis macOS Apple Silicon vers serveur `amd64`** : grâce à `--platform=$BUILDPLATFORM` dans `Dockerfile`, les stages Rust/Node compilent en natif :
     ```bash
     docker buildx build --platform linux/amd64 -t ghcr.io/trollinou/cof2-web:latest --push .
     ```
   - **Build sur le serveur** :
     ```bash
     git pull
     docker compose -f deploy/docker-compose.yml up -d --build
     ```
4. Contrôle final : `curl -sI https://cof2.egsoft.fr/`.

## 5. Impression PDF sous Safari macOS
- Si l'aperçu d'impression Safari ajoute des pages blanches sur une imprimante physique à marges fixes alors que le PDF exporté fait bien 2 pages propres, guider vers *PDF → Enregistrer au format PDF* (ou *A4 sans bordures* / échelle ~95 %).
