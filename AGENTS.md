# 🤖 Guide des Bonnes Pratiques & Directives de Développement (AGENTS.md)

Ce document rassemble les conventions d'architecture, règles de développement, contraintes de performance, de sécurité et d'ingénierie Rust destinées aux agents IA et aux développeurs intervenant sur le projet **Le Grimoire d'Osgild** (COF2).

---

## 1. 🎯 Vue d'Ensemble & Philosophie du Projet

- **Produit :** Application hybride Desktop (**Rust + Tauri v2**) et Web statique (**Vite / React 19 / Tailwind CSS + WebAssembly**) dédiée à la création, la gestion et la progression de personnages pour le jeu de rôle **Chroniques Oubliées Fantasy 2 (COF2)**.
- **Principes cardinaux :**
  1. **Fidélité stricte aux règles officielles COF2** : Le moteur de règles Rust (`crates/cof2-core`) est l'unique autorité de calcul (*Single Source of Truth*) pour les formules, profils, peuples, voies, armes et armures.
  2. **Offline-First & Autonomie Totale (Air-Gapped)** : L'application fonctionne à 100% hors-ligne (en convention, en déplacement, etc.). Aucune ressource critique ne dépend d'un CDN ou d'un réseau sortant (`connect-src 'none'`).
  3. **Sécurité et intégrité des fiches de héros** : Sauvegardes atomiques (`.tmp` $\to$ `rename`), validation stricte des fichiers importés, aucune corruption possible en cas de coupure de courant.
  4. **Performance & Réactivité** : Navigation instantanée, calculs de règles natifs en Rust ultra-rapides, et interface déclarative fluide.

---

## 2. 🏛️ Architecture & Découpage du Code (Cargo Workspace)

```text
COF2/
├── .vscode/                   # Configuration partagée VS Code (extensions, settings)
├── Cargo.toml                 # Workspace Cargo racine (profils dev légers, dépendances partagées)
├── docs/                      # Documentation technique
│   ├── DATA_MODELS.md         # Schéma V2 des fichiers JSON (src/data/) & guide d'audit
│   └── SECURITY.md            # Politique & Architecture de Sécurité (DevSecOps)
├── crates/
│   ├── cof2-core/             # Moteur de règles COF2 pur en Rust (ZÉRO dépendance UI/OS/Tauri)
│   │   ├── src/               # Modèles, compendium, portrait WebP, moteur modulaire (engine/{age,stats,grants,bonuses,combat,resources,rank_effects,scaling_die,languages,magic_items,progression})
│   │   └── tests/             # Tests d'intégration monobinaires (tests/integration_tests.rs -> tests/suite/)
│   ├── cof2-storage/          # Bibliothèque de persistance locale atomique (.tmp -> rename)
│   │   ├── src/               # Sauvegarde et chargement non-bloquants zéro-corruption
│   │   └── tests/             # Tests de persistance atomique
│   └── cof2-wasm/             # Façade WebAssembly (wasm-bindgen) exposant cof2-core pour la cible Web
├── deploy/                    # Configuration Nginx non-root, docker-compose et exemple Caddy
├── src-tauri/                 # Shell Desktop Tauri v2 (air-gapped, connect-src 'none')
│   ├── capabilities/          # Permissions granulaires (default.json)
│   ├── src/                   # Commandes IPC (commands/{mod,wizard,progression,io,books}.rs), builder tauri-specta (lib.rs, main.rs)
│   ├── tauri.conf.json        # Configuration Tauri v2 (sécurité CSP, fenêtres, bundle macOS/Linux)
│   ├── tauri.windows.conf.json # Surcharge Windows NSIS (productName 100 % ASCII, cible nsis)
│   └── Info.plist             # Déclaration des langues et localisation macOS (fr_FR)
├── src/
│   ├── bindings.ts            # Définitions TypeScript et fonctions IPC générées par tauri-specta
│   ├── platform/              # Adaptateurs bi-cibles (@platform) : tauri.ts (Desktop), web.ts + webFileIo.ts (Web WASM)
│   ├── config/                # Registre déclaratif des extensions et règles optionnelles (sourceBooks.ts)
│   ├── data/                  # Données statiques JSON (peoples, profiles, paths, deities, equipment, tables)
│   ├── engine/                # Pont Rust/Tauri (rustBridge.ts) et compendium modulaire (compendium/{data,historical,profiles,deities}.ts + barrel compendium.ts)
│   ├── hooks/                 # Hooks React (useComputedSheet.ts, useAppLifecycle.ts, useToast.ts, useWizardState.ts + wizard/, useLevelUpState.ts + levelUp/, useAppOptions.ts, useMediaQuery.ts)
│   ├── types/                 # Définitions TypeScript (cof2.ts -> rules.ts, compendium.ts, character.ts)
│   ├── utils/                 # Utilitaires (fileBridge Tauri v2, useCharacterHistory, weaponFactory, ageCategories, measurements, uiConstants)
│   ├── components/            # Composants React 19
│   │   ├── Navbar.tsx         # Barre supérieure d'actions
│   │   ├── ErrorBoundary.tsx  # Capture d'erreurs d'exécution
│   │   ├── sheet/             # Fiche interactive (découpée en onglets)
│   │   ├── wizard/            # Assistant pas-à-pas (découpé en étapes)
│   │   ├── modals/            # Fenêtres modales (LevelUpModal avec rollback, OptionsModal, etc.)
│   │   └── pdf/               # Gabarit A4 imprimable et export PDF natif
│   ├── App.tsx                # Composant racine orchestrateur
│   ├── main.tsx               # Point d'entrée React 19
│   ├── fonts.css              # Chargement WOFF2 exclusif des polices locales (Cinzel, Inter)
│   └── index.css              # Styles Tailwind CSS et directives @media print
├── .gitattributes             # Normalisation des fins de ligne (LF) & binaires cross-platform
├── .gitignore                 # Exclusion des builds, caches et fichiers système
├── biome.json                 # Configuration du linter et formateur Biome
└── vite.config.mts            # Configuration du bundler Vite (port 1420 déterministe pour Tauri)
```

---

## 3. ⚙️ Règles & Bonnes Pratiques par Domaine

### A. Moteur de Règles Rust (`crates/cof2-core`)

1. **Isolation Métier Absolue** :
   - Le crate `cof2-core` doit rester une bibliothèque Rust pure, **sans aucune dépendance à Tauri, au Webview, au DOM, à React ou au système d'exploitation**.
   - Ne jamais importer de crate UI ou de couche réseau dans `crates/cof2-core`.
2. **Compendium Embarqué Statique & Indexation** :
   - Les données du compendium (`peoples.json`, `profiles.json`, `equipment.json`, etc.) sont intégrées au binaire via `include_str!` dans `RulesDatabase::load_embedded()` (avec accès partagé `OnceLock` via `RulesDatabase::global()`), validées dès le chargement par des enums Serde stricts (`PathType`, `ArmorItemType`, `ShieldPermission`, `BonusTarget`, etc.) et pré-indexées de manière déterministe en `O(1)` (`armor_rank`, `deity_aliases`, `deity_domain_paths`, `path_owner_profile`).
   - Les constantes `APP_VERSION` (`env!("CARGO_PKG_VERSION")`) et `APP_EDITOR` (`"Le Grimoire d'Osgild"`) exposées par `cof2-core` constituent les références uniques de version et d'éditeur (tamponnées à la sauvegarde/export).
3. **Immuabilité & Calcul Rétroactif** :
   - `RulesEngine::compute_sheet(&record, &rules)` calcule à la volée une structure `ComputedCharacterSheet` sans muter l'enregistrement original.
   - Respect strict des formules officielles COF2 :
     - $\text{PV} = (2 \times \text{PV famille}) + \text{CON} + (\text{Niveau} - 1) \times (\text{PV niveau} + \text{CON})$.
     - $\text{DR} = 2 + \text{CON}$ (+1 pour la famille Mystiques).
     - $\text{PC} = 2 + \text{CHA}$ (+1 pour la famille Aventuriers).
     - $\text{PM} = \text{VOL} + \text{sorts appris}$ (ou $\text{PE}$ pour les Psioniques).
     - $\text{Initiative} = 10 + \text{PER}$.
     - $\text{Défense} = 10 + \text{AGI effective} + \text{Armure} + \text{Bouclier} + \text{Bonus taille}$.
4. **Traçabilité & Réversibilité des Montées de Niveau (Rollback)** :
   - Chaque passage de niveau doit consigner une étape `LevelProgressionStep` dans `progression_history` (PV obtenus, capacités apprises, voies débloquées, choix de sous-options, bonus de caractéristiques, `previous_half_hp_pending`).
   - Le moteur fournit `apply_level_up` pour progresser et `rollback_to_level` pour annuler proprement les apprentissages supérieurs (y compris l'état `half_hp_pending`) et rétrograder un héros à un niveau antérieur sans corruption d'état.
5. **Déterminisme, Version Unique & Garde-fous Performance** :
   - **Version unique** : ne jamais hardcoder de numéro de version (`"0.8.5"`, `"1.0.0"`, …) dans les constructeurs ou migrations Rust ; toujours utiliser `cof2_core::APP_VERSION`.
   - **Déterminisme strict** : interdiction d'utiliser `HashMap::values().find(...)` pour une décision métier (ordre `RandomState` aléatoire) ; utiliser `*_order` ou les index pré-calculés de `RulesDatabase` (`armor_rank`, `deity_aliases`, `deity_domain_paths`, `path_owner_profile`).
   - **Chemins légers** : ne jamais appeler `RulesEngine::compute_sheet` en entier lorsqu'une seule donnée dérivée suffit (ex. `stats::compute_stats` pour la CON dans `calculate_level_up_hp_gain` ou l'INT dans la validation d'étape 6).
   - **Contrat rollback UI ↔ Rust** : `useLevelUpState.ts` mute `baseCharForRust` avant `applyLevelUpAsync` ; tout état pré-montée devant être restauré par `rollback_to_level` (ex. `halfHpPending`) doit être transmis dans `LevelProgressionStep` côté frontend (avec repli sur l'état `record` côté Rust).
6. **Compatibilité WebAssembly (`wasm32-unknown-unknown`) & Parité `cof2-wasm`** :
   - Ne jamais introduire d'appel système OS non gaté (`std::time::SystemTime::now()`, `std::fs`, `std::net`, `std::thread`, `std::process`, `std::env`) dans `crates/cof2-core`. Tout accès à l'horloge doit passer par `generate_character_id_and_timestamp()` (`SystemTime::now()` hors `wasm32`, horloge atomique `set_wasm_clock_millis` synchronisée via `cof2_wasm::sync_clock(Date.now())` sous `wasm32`).
   - Toute nouvelle commande métier ajoutée dans `src-tauri/src/commands/` doit être exposée en miroir dans `crates/cof2-wasm`, déclarée dans `src/platform/cof2-wasm.d.ts` et implémentée dans `src/platform/web.ts` (garanti par `PlatformCommands`).
   - L'accès à `RulesDatabase::global()` dans `cof2-wasm` doit passer par le helper `rules()` (retourne `WasmIpcError::Rules`, zéro `.unwrap()` / `.expect()`).

---

### B. Directives d'Ingénierie Rust & Gestion de l'Empreinte Disque

1. **Profils de Compilation (`dev` légers & `release` optimisé)** :
   - Dans le `Cargo.toml` racine, désactiver systématiquement les symboles de débogage pour les dépendances externes en développement afin d'éviter l'explosion de `target/debug/deps`, et activer l'optimisation binaire maximale en release :
     ```toml
     [profile.dev.package."*"]
     debug = 0

     [profile.dev]
     debug = 1

     [profile.release]
     lto = true
     codegen-units = 1
     strip = true
     panic = "abort"
     ```
2. **Structuration Stricte des Tests d'Intégration (Monobinaire)** :
   - Ne **jamais** placer de fichiers `.rs` autonomes multiples directement à la racine de `tests/`.
   - Regrouper systématiquement les suites de tests d'intégration dans un sous-dossier (ex: `tests/suite/`) rattaché à un unique point d'entrée `tests/integration_tests.rs`.
   - Objectif : éviter la multiplication des binaires de tests liés et diviser par 5 à 10 le poids de compilation.
   - Pour `src-tauri`, les tests unitaires sont rattachés à `src-tauri/src/main.rs` (`[lib] test = false`) afin de lier la ressource Windows ComCtl32 v6 générée par `tauri-build` sur la cible `--bin`.

---

### C. Persistance Locale & Sécurité I/O (`crates/cof2-storage`)

1. **Sauvegardes Atomiques (Zéro Corruption)** :
   - Lors de la sauvegarde d'un fichier `.cof2`, sérialiser en streaming via `BufWriter` + `serde_json::to_writer_pretty` dans un fichier temporaire unique (`tempfile::NamedTempFile::new_in` avec `O_EXCL` et nettoyage RAII en cas d'erreur), forcer la synchronisation disque (`sync_all()`), puis persister atomiquement (`persist_with_retry` : retry borné sous `#[cfg(windows)]` jusqu'à 6 tentatives avec backoff exponentiel sur `PermissionDenied` et codes NTFS `5 | 32 | 33`, persistance directe sans latence sur Unix) suivi de `sync_parent_dir`.
   - Lors d'un écrasement depuis l'application desktop (`save_atomic_with_backup`), ouvrir directement le fichier cible (`File::open`, sans `try_exists()` TOCTOU), vérifier `metadata.is_file()`, puis créer de manière atomique la copie de secours `<nom>.cof2.bak` via `NamedTempFile` + `sync_all()` + `persist_with_retry` + `sync_parent_dir` avant d'écrire la nouvelle version.
2. **Sécurité I/O & Validation** :
   - Validation d'extension (`.cof2` / `.json`) côté Rust (`validate_character_extension`) avant toute opération disque dans `src-tauri/src/commands/io.rs`, et plafonnement à `MAX_CHARACTER_FILE_BYTES` dans `validate_character` (`src-tauri/src/commands/progression.rs`).
   - Lecture sécurisée (`read_checked_bytes`) avec ouverture directe sans check TOCTOU (`exists()`), rejet des fichiers non réguliers (`!metadata.is_file()`), plafonnement à **10 Mo** (`MAX_CHARACTER_FILE_BYTES`) contrôlé sur octets bruts avant tout décodage UTF-8, retrait du BOM UTF-8 (`strip_utf8_bom`) et désérialisation directe par `serde_json::from_slice`.
3. **Aucune Dépendance Réseau** :
   - La persistance s'effectue exclusivement sur le système de fichiers local.

---

### D. Shell Desktop Tauri v2 & Localisation Système (`src-tauri`)

1. **Sécurité Air-Gapped & Bac à Sable** :
   - Maintenir une politique CSP étanche : `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'none'; media-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none';`.
   - Capacités minimales dans `src-tauri/capabilities/default.json` (`core:event:allow-listen`, `core:event:allow-unlisten`, `core:webview:allow-print`), sans `core:default` ni accès disque JS.
   - Télémétrie désactivée, aucun updater réseau non sollicité.
2. **Contrats Typés Stricts (`tauri-specta`) & Dialogues Côté Rust** :
   - Toutes les commandes IPC Rust (`compute_character`, `apply_level_up_character`, `rollback_character_level`, `save_character_file`, `load_character_file`, `copy_character_json_to_clipboard` [écriture seule via `tauri-plugin-clipboard-manager`, sans permission JS], `pick_portrait_image_file`, `encode_portrait_webp`, `print_character_sheet`, commandes wizard) doivent être annotées avec `#[specta::specta]` pour exporter `src/bindings.ts` en mémoire via `export_str` (ou via `cargo run -p cof2-desktop -- --export-bindings`) et retourner des erreurs typées (`IpcError`). Le test `export_typescript_bindings` vérifie cette synchronisation en lecture seule pendant `cargo test`.
   - Dans `src-tauri/src/lib.rs`, enregistrer chaque commande dans `tauri_specta::collect_commands!` par son **chemin de sous-module d'origine** (`commands::wizard::...`, `commands::progression::...`, `commands::io::...`) et jamais via un ré-export `pub use` de `commands/mod.rs` (les macros `#[tauri::command]` et `#[specta::specta]` génèrent des items cachés non ré-exportés).
   - Les types partagés (`CharacterRecord`, `ComputedCharacterSheet`, `StatBlock`, `WeaponCategory`, `EnergyType`) sont ré-exportés directement depuis `src/bindings.ts` sans double définition ni couche de conversion manuelle.
   - Les dialogues de fichiers natifs (`save_character_file`, `load_character_file`) sont pilotés côté Rust via `tauri_plugin_dialog::DialogExt` afin que la WebView ne transmette jamais de chemins disque arbitraires.
3. **Impression Native & Localisation OS (macOS & Windows)** :
   - L'impression délègue à la méthode native `window.print()` (`tauri::WebviewWindow`) avec la permission `"core:webview:allow-print"`.
   - **macOS** : `src-tauri/Info.plist` déclare obligatoirement `CFBundleDevelopmentRegion = fr_FR`, `CFBundleLocalizations = ["fr", "fr_FR", "en"]` et `CFBundleAllowMixedLocalizations = true`. Initialisation de `AppleLanguages` pour le mode dev.
   - **Windows** : Injection de `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--lang=fr-FR"`, `mainBinaryName: "cof2-desktop"` dans `tauri.conf.json`, et surcharge dédiée `src-tauri/tauri.windows.conf.json` (`productName: "Le Grimoire Osgild"`, cible `nsis` et `languages`).
   - **Contrainte `productName` Windows / NSIS** : ne **jamais** placer d'apostrophe ASCII `'` (ni de caractère typographique Unicode `’`) dans `productName` de `src-tauri/tauri.windows.conf.json` — l'apostrophe ASCII casse les macros NSIS (`IsShortcutTarget` / `NSISCOMCALL`) lors de `npm run tauri:build`, et l'apostrophe Unicode pollue les chemins d'installation et le nom `-setup.exe`. Conserver `"Le Grimoire d'Osgild"` uniquement dans `tauri.conf.json` (macOS/Linux) et le titre de fenêtre.

---

### E. Frontend React 19 ("Dumb UI")

1. **Interface Déclarative Pure** :
   - Le frontend consomme exclusivement `ComputedCharacterSheet` et les commandes métier retournées par le moteur Rust (`cof2-core`) via l'alias de compilation `@platform` (`src/platform/tauri.ts` en mode Desktop, `src/platform/web.ts` en mode Web WASM via `VITE_TARGET=web`), `useComputedSheet` (`src/hooks/useComputedSheet.ts`, doté d'un cache LRU partagé alimenté via `seedComputedSheetCache` lors des chargements et montées de niveau), `rustBridge.ts` (`src/engine/rustBridge.ts`) et les types de `src/bindings.ts` (sans réécriture des règles en TypeScript).
   - **Synchronisation `CharacterRecord` ↔ `useComputedSheet`** : l'empreinte mécanique fonctionne par exclusion (`NON_MECHANICAL_KEYS` dans `src/hooks/useComputedSheet.ts`). Tout nouveau champ ajouté sur `CharacterRecord` est considéré mécanique par défaut ; seuls les champs purement narratifs ou de ressources courantes doivent être ajoutés à `NON_MECHANICAL_KEYS` (ne jamais utiliser `eslint-disable`, ignoré par Biome). Toute commande IPC renvoyant un `ComputedCharacterSheet` complet doit pré-alimenter le cache via `seedComputedSheetCache` (avec garde `sheet?.record` pour les mocks de tests).
   - **Isolation `@platform` & `localStorage`** : importer la valeur `commands` exclusivement depuis `@platform` (jamais depuis `src/bindings.ts`, réservé à `src/platform/tauri.ts` et aux `import type`). Garder l'alias `@cof2-wasm` confiné à `VITE_TARGET=web` avec `src/platform/cof2-wasm.d.ts` commité afin de ne jamais casser `npm run build` (Desktop) sans `wasm-pack`. Conserver une clé `localStorage` fixe (`cof2_active_character`, jamais `__APP_VERSION__` dans le nom de clé — la version vit dans `CharacterRecord.version` et passe par `validateCharacter`), avec nettoyage si corrompue et flush sur `pagehide` / `visibilitychange`. Le déverrouillage *Book Check* utilise la clé distincte `cof2_unlocked_books` (merge monotone, sync inter-onglets, et `app_config_dir()/unlocked-books.json` en Desktop via `UnlockedBooksStorage` ; hashes salés uniquement côté `cof2-core`, zéro réponse en clair).
   - Le suivi des modifications non sauvegardées (`isDirty`) s'effectue en $O(1)$ via `useCharacterHistory` (`src/utils/useCharacterHistory.ts`, action `MARK_SAVED`).
   - **Voies de profil & Atlas** : toujours utiliser `isPathInProfilePool(profile, pathId)` (jamais `profile.paths.includes(pathId)` seul) afin d'inclure les `optionalPaths`.
   - **UX Desktop Tauri & Impression** : interdiction d'`alert()` et `window.confirm()` bloquants dans la WebView (utiliser un bandeau inline ou une confirmation UI dédiée) ; déclencher l'impression PDF de façon déterministe (double `requestAnimationFrame` une fois `stats` prêt, jamais de `setTimeout` fixe).
2. **Modularité & Mémoïsation** :
   - Fichiers sous **300 à 400 lignes maximum**.
   - Découpage par étape de wizard (`Step1Peoples.tsx`, etc.) et par onglet de fiche (`CombatTab.tsx`, `AbilitiesTab.tsx`, etc.).
   - Utilisation systématique de `useMemo` pour les sélections dérivées.
   - **Biome v2 (`npm run lint` = 0 avertissement)** : ne jamais exécuter `biome lint --write --unsafe` sur `src/index.css` (les `!important` de `@media print` sont intentionnels et encadrés par l'override dédié dans `biome.json`).
3. **Gabarit A4 et Impression (`@media print`)** :
   - Respect strict du format 210mm x 297mm en 2 pages pour la fiche officielle.
   - Classe utilitaire `no-print` sur tous les contrôles d'interface interactive.
   - **Invariants `@media print` (anti pages blanches)** : neutraliser les ancêtres `flex` (`display: block !important; overflow: visible !important;`), utiliser `@page { size: A4 portrait; margin: 5mm; }`, cadrer `.print-page` à `height: 266mm; max-height: 266mm;` (cadres internes en `h-full` / `flex-1 min-h-0`), et poser le saut de page **uniquement** entre les pages (`.print-page + .print-page { break-before: page }`, jamais `break-after: page` ni `break-inside: avoid`).
   - **CSP Web WASM** : ne jamais ajouter `'wasm-unsafe-eval'` directement dans `index.html` (la cible Desktop conserve `script-src 'self'` strict) ; laisser le plugin Vite `cof2-web-wasm-csp` (`transformIndexHtml`) l'injecter uniquement lorsque `VITE_TARGET=web`.

---

## 4. 🧪 Stratégie de Tests & Assurance Qualité (QA)

- Toute modification de règle ou de modèle doit être validée par les suites de tests automatisés :
  - **Tests Rust** : `cargo test --workspace` (moteur de calcul, montée de niveau réversible, persistance atomique, export des bindings).
  - **Linting Rust strict (`cof2-core`)** : `cargo clippy -p cof2-core --lib -- -W clippy::perf -W clippy::unwrap_used -W clippy::expect_used -W clippy::cognitive_complexity -W clippy::too_many_lines -W clippy::too_many_arguments -W clippy::redundant_clone -W clippy::needless_pass_by_value` (0 warning requis).
  - **Tests Frontend Vitest** : `npm test` (validation et migration de fiches, historique UI, helpers).
  - **Linting Frontend Biome** : `npm run lint` (`biome lint src`).
  - **Validation de typage et compilation** : `npm run build` (`tsc && vite build`).

---

## 5. 🛠️ Commandes Clés du Projet

| Commande | Action |
| :--- | :--- |
| `npm run tauri:dev` | Lance l'application desktop Tauri v2 en mode développement |
| `npm run tauri:dev:unlocked` | Lance `tauri dev` avec Atlas et Compagnon déverrouillés en mémoire (dev-only) |
| `cargo test --workspace` | Exécute l'intégralité des tests unitaires et d'intégration Rust |
| `npm test` | Exécute la suite de tests unitaires Vitest |
| `npm run lint` | Vérifie la qualité et les règles React/TS via Biome |
| `npm run build` | Vérifie les types (`tsc`) et génère le bundle de production Vite Desktop (`dist/`) |
| `npm run build:wasm` | Compile `crates/cof2-wasm` via `wasm-pack` vers `src/platform/wasm-pkg/` |
| `npm run build:web` | Compile WASM + bundle Vite Web statique (`dist-web/`) |
| `npm run dev:web` | Lance le serveur Vite en mode Web WASM (`VITE_TARGET=web`) |
| `npm run preview:web` | Prévisualise le bundle Web statique `dist-web/` |
| `npm run tauri:build` | Génère les installateurs et paquets natifs de production (macOS / Windows / Linux) |
| `npm run dev` | Lance le serveur Vite en mode développement web autonome |
| `npm run data:editor` | Lance l'éditeur de données autonome pour `src/data/*.json` |
