# 🎲 Le Grimoire d'Osgild — COF2 & Fiche de Héros

Application Desktop (**Rust + Tauri v2**) et Web (**Vite / React 19**) de création, de gestion et d'évolution de personnages pour le jeu de rôle **Chroniques Oubliées Fantasy 2 (COF2)**.

---

## 🌟 Fonctionnalités Principales

1. **Règles Officielles de COF2 Intégrées (Livre de Base & Compagnon)** :
   - **25 Peuples** complets (8 du Livre de Base + 17 du Compagnon) avec leurs modificateurs raciaux déclaratifs (`stats` fixes et `statChoices` au choix), contraintes morphologiques et Voies de peuple.
   - **19 Profils** répartis dans les 4 familles (Aventuriers, Combattants, Mages, Mystiques).
   - **231 Voies, Capacités & 52 Divinités** (Voies de profil, de peuple, de domaine divin, de prestige, génériques, d'origine géographique et professionnelles ; mode *Prêtre généraliste* ou *Prêtre spécialiste* avec arme sacrée et capacité divine ou Voie de Domaine) avec textes intégraux, modificateurs déclaratifs V2, compagnons dynamiques, types d'actions (A, L, G, M) et marqueurs de sorts (*).
   - Les **7 Caractéristiques de COF2** (AGI, CON, FOR, PER, INT, VOL, CHA) avec séries de valeurs officielles (*Polyvalent, Expert, Spécialiste*) et les options activables individuellement dans **Options** pour l'**Atlas** (*Méthode par achat*, *Voies supplémentaires de profil*, *Âge de départ variable*, *Divinités maléfiques ou discrètes*, *Voies d'historique*) et le **Compagnon** (*Peuples*, *Profils*, *Voies de prestige*, *Voies de domaines de prêtre*). Les extensions payantes se déverrouillent hors-ligne via un **Book Check** (2 questions tirées au sort dans l'ouvrage papier ou PDF, vérifiées par empreintes SHA-256 salées) ; les fiches `.cof2` existantes utilisant un ouvrage verrouillé restent consultables et imprimables en lecture seule.
   - Moteur de règles déterministe en Rust (`crates/cof2-core`) calculant fidèlement :
     - Points de Vie : `PV = (2 x PV famille) + CON` (et gain rétroactif par niveau).
     - Dés de Récupération (DR) : type de dé selon la famille et `[2 + CON]` (+1 pour les Mystiques).
     - Points de Chance (PC) : `[2 + CHA]` (+1 pour les Aventuriers).
     - Points de Mana (PM / PE) : `VOL + sorts appris`.
     - Initiative : `10 + PER`.
     - Défense : `10 + AGI effective + Armure + Bouclier` (avec plafond d'AGI max).
     - Attaques : Contact (`BAB + FOR`), Distance (`BAB + AGI`), Magique (`BAB + VOL`).

2. **Assistant de Création Guidé (Niveau 1)** :
   - Parcours pas-à-pas validé en 7 étapes : Peuple, Profil, Caractéristiques, Voies de départ, Équipement & Bourse (2d6 pa), Identité & Langues (avec contrôle des bornes d'âge et ajout automatique des unités `an/ans`, `m/cm`, `kg`), Bilan complet en lecture seule.
   - Verrouillage de la Fiche, de l'Aperçu PDF et de la montée de niveau tant que l'étape 7 (*Bilan*) n'est pas validée, avec reprise automatique dans l'Assistant si un personnage en cours de création est sauvegardé puis rechargé.

3. **Fiche de Personnage Interactive** :
   - Portrait optionnel du héros (import `.png`/`.jpg`/`.jpeg`/`.webp`/`.gif`/`.avif`, recadrage `2:3` avec zoom libre/glisser-déposer, compression WebP `<= 512 Ko` avec transparence préservée et stockage direct dans le `.cof2`) accessible depuis le bandeau héros et l'onglet *Biographie & Traits*.
   - Suivi en temps réel des PV, DR, PC et PM durant les parties.
   - Gestion des armes équipées, de l'armure, de l'inventaire et des pièces de monnaie (pa, po, pc).
   - Arbre des voies interactif permettant de débloquer ou consulter les capacités.

4. **Progression, Historique & Montée de Niveau Réversible** :
   - Modal dédié « **Niveau +** » calculant automatiquement le gain de PV et gérant l'allocation des **2 points de capacité** par niveau.
   - Mémorisation de l'historique complet des apprentissages par niveau (`LevelProgressionStep`) et possibilité de rétrogradation propre à un niveau antérieur sans corruption d'état.

5. **Génération & Export PDF Imprimable (Format A4)** :
   - Mise en page exacte en 2 pages A4 sur fond blanc (avec rendu automatique du portrait recadré `2:3` dans le cadre réservé), prête pour l'impression papier ou l'enregistrement en PDF haute fidélité via la boîte d'impression native du système (`window.print()`).

6. **Persistance Atomique, Menu Natif & Sécurité Sans Faille** :
   - Sauvegardes atomiques (`.tmp` $\to$ `rename`) garantissant zéro corruption en cas de coupure de courant.
   - Barre de menu native Tauri v2 (**Fichier** : *Nouveau* `Cmd/Ctrl+N`, *Charger...* `Cmd/Ctrl+O`, *Sauvegarder...* `Cmd/Ctrl+S`, *Imprimer / PDF...* `Cmd/Ctrl+P`, *Options* `Cmd/Ctrl+,` ; **Édition** : *Copier le JSON (sans portrait)* `Cmd/Ctrl+Shift+C`), bouton de copie VTT/Roll20 (avec estampillage automatique de `"editor": "Le Grimoire d'Osgild"` et de `"version"` à chaque sauvegarde ou export), barre de navigation adaptative et détection des modifications non sauvegardées avant tout nouveau personnage ou chargement.
   - 100% hors-ligne (Air-Gapped, `connect-src 'none'`), aucune ressource externe requise.

---

## 🚀 Lancement & Utilisation Rapide

### Prérequis
- [Node.js](https://nodejs.org/) (version 26 ou supérieure)
- [Rust](https://rustup.rs/) (toolchain `1.101.0`, épinglé via `rust-toolchain.toml`)

### 1. Lancer l'application en mode Desktop (Tauri v2)
```bash
npm run tauri:dev
```
Une fenêtre d'application native ultra-légère s'ouvrira directement sur votre écran.

### 2. Lancer l'application en mode Web (WebAssembly autonome)
```bash
npm run build:wasm
npm run dev:web
```
Ouvrez ensuite l'URL indiquée (par défaut `http://localhost:1420`).

### 3. Déployer le mode Web avec Docker & Caddy (Debian Trixie)
Le mode Web est **100 % statique** : le moteur `cof2-core` tourne en WebAssembly dans le navigateur de chaque visiteur (zéro stockage serveur, zéro authentification, import/export `.cof2` interopérable avec la version Desktop et sauvegarde automatique dans le `localStorage` du navigateur).

```bash
# Construire et démarrer localement le conteneur Nginx non-root durci
docker compose -f deploy/docker-compose.yml up -d --build
```
Une image multi-arch (`linux/amd64`, `linux/arm64`) est publiée automatiquement sur `ghcr.io/trollinou/cof2-web:latest` via GitHub Actions (`.github/workflows/docker-web.yml`) à chaque tag `v*` (ou déclenchement manuel `workflow_dispatch`) : sur le serveur, il suffit de retirer/commenter le bloc `build:` dans `deploy/docker-compose.yml` puis d'exécuter `docker compose -f deploy/docker-compose.yml pull && docker compose -f deploy/docker-compose.yml up -d` (sans recompiler). Grâce à `--platform=$BUILDPLATFORM` dans `Dockerfile`, un cross-build manuel `docker buildx build --platform linux/amd64` depuis un Mac Apple Silicon compile aussi en natif.

Un exemple de configuration reverse proxy HTTPS est fourni dans `deploy/Caddyfile.example` (et la configuration Nginx/CSP dans `deploy/nginx.conf`).

---

## 📦 Génération des Exécutables Autonomes (Windows, macOS & Linux)

Pour distribuer l'application sous forme d'installateurs natifs en local :

```bash
npm run tauri:build
```
Les installateurs natifs seront générés automatiquement :
- **macOS** : fichier `.dmg` dans `target/release/bundle/dmg/`.
- **Windows** : fichier installateur `.exe` (NSIS) dans `target/release/bundle/nsis/`.
- **Linux** : paquets `.deb`, `.rpm` et `.AppImage` dans `target/release/bundle/`.

Un workflow GitHub Actions dédié (`.github/workflows/release-desktop.yml`) permet également de compiler automatiquement les trois plateformes (**Windows x64**, **macOS Apple Silicon**, **Linux x64**) sans disposer de chaque OS en local :
- **Déclenchement manuel** (*Actions → Release Desktop → Run workflow*) : met à disposition les installateurs en *Artifacts* (conservés 14 jours).
- **Publication sur tag `v*`** (ex. `git tag v0.9.18 && git push origin v0.9.18`) : publie un brouillon de **GitHub Release** contenant tous les installateurs ainsi que leurs empreintes `SHA256SUMS.txt`.

---

## 📁 Architecture du Code (Cargo Workspace)

- `Cargo.toml` : Workspace racine Cargo liant les crates Rust avec profils `dev` allégés (`debug = 0` pour les dépendances) et profil `release` optimisé (`lto = true`, `codegen-units = 1`, `strip = true`, `panic = "abort"`).
- `crates/cof2-core/` : Moteur de règles pur en Rust (sans dépendance UI/OS/Tauri), embarquant statiquement le compendium JSON via `include_str!`.
- `crates/cof2-storage/` : Bibliothèque de persistance locale atomique (fichiers `.cof2` / `.json`).
- `crates/cof2-wasm/` : Façade WebAssembly (`wasm-bindgen`) exposant `cof2-core` pour la cible Web statique.
- `deploy/` : Configuration Nginx non-root (`nginx.conf`), `docker-compose.yml` durci et exemple Caddy (`Caddyfile.example`).
- `src-tauri/` : Shell desktop Tauri v2 avec commandes IPC, bindings typés (`tauri-specta`), gestion d'impression native et localisation système (français).
- `src/` : Interface utilisateur déclarative en React 19, TypeScript et Tailwind CSS.
  - `src/bindings.ts` : Contrats et fonctions IPC typées générées par `tauri-specta`.
  - `src/platform/` : Adaptateurs bi-cibles (`@platform`) : `tauri.ts` (Desktop) et `web.ts` / `webFileIo.ts` (Web WASM).
  - `src/data/` : Compendium officiel organisé en packs par livre (`base/`, `compagnon/`, `atlas/` avec `paths/<type>.json`) et `book-manifest.json`.
  - `src/config/` : Registre déclaratif des extensions et règles optionnelles (`sourceBooks.ts`).
  - `src/engine/` : Pont IPC Rust (`rustBridge.ts`) et compendium modulaire (`compendium/{data,historical,profiles,deities}.ts` via `compendium.ts`).
  - `src/hooks/` : Hooks métier et cycle de vie (`useComputedSheet.ts`, `useAppLifecycle.ts`, `useWizardState.ts` / `wizard/`, `useLevelUpState.ts` / `levelUp/`, `useAppOptions.ts`).
  - `src/utils/` : Pont fichiers Tauri (`fileBridge.ts`), historique undo/redo & `isDirty` $O(1)$ (`useCharacterHistory.ts`), fabrique d'armes (`weaponFactory.ts`), mensurations et âges.
  - `src/components/wizard/` : Assistant guidé pas-à-pas (`Step1Peoples` à `Step7Summary`).
  - `src/components/sheet/` : Fiche de personnage interactive.
  - `src/components/pdf/` : Gabarit A4 imprimable et exportable en PDF.
  - `src/components/modals/` : Modules de progression réversible (`LevelUpModal`), recadrage/aperçu de portrait WebP (`PortraitModal`), confirmation de sauvegarde (`UnsavedChangesModal`), préférences d'extensions/règles (`OptionsModal`) et vérification de possession d'ouvrages (`BookUnlockPanel`).
- `docs/DATA_MODELS.md` : Documentation exhaustive des modèles de données JSON.
- `docs/SECURITY.md` : Politique et architecture de sécurité DevSecOps.

---

## 🛠️ Assurance Qualité & Tests

```bash
# Linter Rust (Clippy strict)
cargo clippy --workspace --all-targets -- -D warnings

# Exécution des tests unitaires et d'intégration Rust
cargo test --workspace

# Exécution des tests unitaires frontend Vitest
npm test

# Linter frontend Biome
npm run lint

# Vérification du typage TypeScript et bundle de production
npm run build
```
