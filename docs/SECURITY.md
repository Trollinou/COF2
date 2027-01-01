# 🛡️ Politique & Architecture de Sécurité (DevSecOps)

Ce document décrit les mesures de sécurité applicative, les règles de durcissement et les politiques de défense en profondeur implémentées dans le projet **Le Grimoire d'Osgild** (COF2).

---

## 1. 🌐 Politique de Sécurité de Contenu (CSP)

L'application web et desktop applique une Content Security Policy stricte via la balise `<meta>` dans `index.html` et `tools/data-editor/index.html` :

```html
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; object-src 'none'; base-uri 'self';">
```

### Principes appliqués :
- **`script-src 'self'`** : Aucun script inline (`'unsafe-inline'`) ni évaluation dynamique (`eval()`, `new Function()`) n'est autorisé. Tous les scripts sont regroupés et hachés par Vite. En cible Web uniquement (`VITE_TARGET=web`), le plugin `transformIndexHtml` de `vite.config.mts` ajoute `'wasm-unsafe-eval'` (nécessaire à `WebAssembly.instantiateStreaming`), tandis que la cible Desktop Tauri conserve `script-src 'self'` strict.
- **`object-src 'none'`** : Interdiction absolue d'exécuter des plugins obsolètes ou non sécurisés (Flash, Java, Silverlight, applets).
- **`base-uri 'self'`** : Prévention des attaques de type *Base-Tag Hijacking* (altération des URLs relatives de chargement des chunks ES modules).
- **`style-src 'self' 'unsafe-inline'`** : Autorisé uniquement pour les styles injectés dynamiquement par le moteur d'animation Tailwind CSS et les transitions UI.
- **`font-src 'self' data:`** : Polices d'écriture locales uniquement (`@fontsource/cinzel`, `@fontsource/inter`), garantissant un fonctionnement 100% hors-ligne.

---

## 2. 🖥️ Durcissement du Shell Desktop Tauri v2 (`src-tauri/`)

Conformément aux bonnes pratiques de sécurité Tauri v2 :

1. **Isolation IPC & Bac à Sable (`src-tauri/tauri.conf.json`)** :
   - `withGlobalTauri: false` : Aucune API globale Tauri n'est exposée sur `window` ; la WebView communique exclusivement via les imports explicites et typés (`src/bindings.ts` généré par `tauri-specta`).
   - **Politique CSP stricte (Air-Gapped)** : `connect-src 'none'`, `img-src 'self' data:`, `font-src 'self'`, `base-uri 'none'`, `form-action 'none'`, `frame-ancestors 'none'` — aucun trafic réseau sortant et aucune dépendance externe ne sont autorisés.

2. **Permissions Minimales (`src-tauri/capabilities/default.json`)** :
   - Les capacités accordées à la fenêtre principale sont restreintes au strict nécessaire (`core:event:allow-listen`, `core:event:allow-unlisten`, `core:webview:allow-print`), sans `core:default` ni accès direct au système de fichiers depuis le frontend JavaScript.

3. **Dialogues Natifs & Protection des Chemins (`src-tauri/src/commands/{io,progression}.rs`)** :
   - Les opérations d'ouverture et de sauvegarde (`save_character_file`, `load_character_file`, `pick_portrait_image_file`) ouvrent leurs sélecteurs de fichiers natifs côté Rust via `tauri_plugin_dialog::DialogExt` afin que la WebView ne transmette ni ne manipule jamais de chemins disque arbitraires.
   - **Presse-papiers en écriture seule (`copy_character_json_to_clipboard`)** : l'écriture dans le presse-papiers système passe exclusivement par la commande IPC Rust typée via `tauri-plugin-clipboard-manager` (`app.clipboard().write_text(...)`), **sans exposer aucune permission clipboard à la WebView** dans `src-tauri/capabilities/default.json`. La sérialisation omet systématiquement la clé `portrait` et tamponne `editor` à `APP_EDITOR`.
   - `pick_portrait_image_file` restreint la sélection aux extensions raster autorisées (`PORTRAIT_SOURCE_EXTENSIONS` : `png`, `jpg`, `jpeg`, `webp`, `gif`, `avif`, SVG interdit), ouvre le fichier directement sans TOCTOU (`File::open` + `metadata.is_file()`), lit au plus `10 Mio + 1` octet (`Read::take`), rejette les fichiers vides ou trop volumineux et valide les dimensions source **avant tout décodage** via le parseur d'en-têtes binaires en Rust pur `validate_source_image_bytes` (`<= 8192×8192 px` et `<= 33 MP`). Côté frontend (`src/utils/portrait.ts`), un second garde-fou post-`onload` applique les mêmes plafonds.
   - `encode_portrait_webp` valide les dimensions (`1..=720 px`), borne strictement la longueur base64 avant allocation (garde anti-DoS), compresse via `image-webp` (`MIT OR Apache-2.0`, pure-Rust `#![forbid(unsafe_code)]`, zéro `unsafe` C/`libwebp`) et garantit une Data URI WebP finale `<= 512 Kio`.
   - `sanitize_default_filename` (filtrage cross-platform des séparateurs `/` et `\`, des caractères interdits/de contrôle, des noms réservés Windows, et normalisation de l'extension `.cof2`/`.json`) et `validate_character_extension` (appliquée directement sur `&Path`) neutralisent toute injection de chemin avant toute opération disque.
   - `validate_character` applique un plafond strict de **10 Mo** (`MAX_CHARACTER_FILE_BYTES`) avant la désérialisation JSON.

---

## 3. 🧪 Validation & Assainissement des Données (`crates/cof2-core/src/validation/`)

La fonction `validate_and_migrate_record()` garantit l'intégrité et la résilience du moteur Rust face à des fichiers `.cof2` malformés, tronqués ou forgés :

1. **Distinction Erreur Fatale vs Migration avec Avertissements (`ValidationResult.is_fatal`)** :
   - Les entrées JSON non-objet (`null`, `[]`, primitives) et les objets ne contenant aucune clé COF2 reconnaissable (ex. `{}`, `package.json`) sont marqués `is_fatal: true, is_valid: false` : ils sont **rejetés** sans remplacer la fiche active (Desktop `load_character_file` retourne `IpcError::InvalidFormat`, Web `loadCharacterFileWeb` refuse avant calcul, et l'hydratation `localStorage` supprime la clé corrompue).
   - Les fiches COF2 légitimes mais incomplètes ou issues d'anciennes versions restent `is_fatal: false`, sont migrées et remontent leurs `warnings` à l'utilisateur (`LoadedCharacterResult { sheet, warnings }`).

2. **Protection contre l'Injection de Clés Réservées (`is_safe_key`)** :
   - Les clés réservées (`__proto__`, `constructor`, `prototype`) et les clés malformées sont formellement ignorées lors du traitement des dictionnaires dynamiques (`path_rank_choices`, `external_ability_choices`, `armor_customizations`).
   - Les bonus manuels de caractéristiques (`manual_stat_bonuses`) n'acceptent que les clés valides de `StatCode` (`FOR`, `AGI`, `CON`, `PER`, `INT`, `VOL`, `CHA`).

3. **Validation Numérique Stricte & Bornes Métier (`numbers.rs`, `substructs.rs`)** :
   - Seuls les entiers JSON stricts (`Value::as_i64` + `i32::try_from` / `u8::try_from` / `u16::try_from`) sont acceptés : tout flottant (`1.5`, `1.9`, `1e300`, `-1e300`, `NaN`) ou valeur hors borne métier est rejeté et réinitialisé à la valeur par défaut avec un avertissement explicite.
   - Bornes calibrées (« MJ / High-Fantasy ») : `level` `1..=20`, `rank` `1..=8`, `baseStats` `-5..=+20`, `manualStatBonuses` `-20..=+20`, `racialStatModifiers` `-10..=+10`, `currentHp` `-50..=+1000`, `maxHpBonus` `-500..=+1000`, `levelUpHpGains` / `hpGain` `1..=50`, `currentDr`/`currentPc` `0..=200`, `currentPm` `0..=500`, `bonusAttack`/`bonusDamage` et bonus d'objets magiques `-20..=+20`, `magicBonus` `-5..=+20`, `magicLevel` `-5..=+50`, `brulepesteThresholdOverride` `0..=100`, `PowerResource.bonus` `-50..=+200`, `SubstanceResistance.amount` `0..=100`, `intensity` `1..=10`, `coins` `0..=1 000 000`, quantités `0..=10 000`, charges baguettes `0..=999`, usages/jour `0..=100`.
   - Les sous-structures (`weapons.ammo`, `weapons.magicProperties`, `equippedArmorCustom`, `equippedShieldCustom`, `armorCustomizations`, `magicItems`, `magicRules`, `progressionHistory`) sont explicitement validées, et les collections sont plafonnées anti-DoS avec troncature et avertissement (`progressionHistory`/`levelUpHpGains` ≤ 20, listes courantes ≤ 100, inventaire/capacités/dictionnaires ≤ 500, sous-listes internes ≤ 50).
   - **Arithmétique saturante** : le moteur (`StatBlock::add`, `stats.rs`, `resources.rs`, `bonuses.rs`, `combat.rs`, `magic_items.rs`) emploie `saturating_add` / `saturating_sub` / `saturating_mul` afin d'éviter tout débordement arithmétique.

3. **Validation par Liste Blanche (Whitelisting)** :
   - `racial_stat_choices` (ainsi que les anciens champs `selectedRacialBonus*`/`selectedRacialMalus*`) et `attack_stat_used` sur les armes sont validés contre les codes officiels `StatCode`.
   - `stat_array_preset` est validé contre `"achat"` (avec normalisation de `"libre"`) et les identifiants officiels de `rules.characteristic_arrays`, ou déduit des caractéristiques de base non nulles lorsque le champ est absent ou vide.

4. **Validation Stricte du Portrait WebP (`migrate_portrait` / `validate_portrait_data_uri`)** :
   - Le champ optionnel `portrait` n'accepte que le préfixe exact `data:image/webp;base64,` (rejet strict de SVG, PNG, JPEG ou de tout autre format), une taille totale `<= 512 Kio`, un décodage base64 valide et la signature binaire `RIFF....WEBP` ; toute entrée non conforme est ignorée avec avertissement.

5. **Cohérence du Statut de Création (`migrate_creation_completed`)** :
   - Tout fichier importé présentant `level > 1` et `creationCompleted: false` est normalisé à `creationCompleted: true` avec avertissement afin d'empêcher la réouverture de l'Assistant de création sur un personnage déjà monté de niveau.

---

## 4. 🛠️ Sécurité de l'Éditeur de Données Local (`tools/data-editor/`)

Le serveur de développement autonome du Data Editor (`vite.config.mts` sur le port 5180) applique les défenses suivantes :

1. **Protection Anti-CSRF (Cross-Site Request Forgery)** :
   - Rejet automatique (`HTTP 403`) des requêtes portant un en-tête `Sec-Fetch-Site` différent de `same-origin` et `none`.
   - Validation exacte de l'URL `Origin` via `isAllowedLocalOrigin` : protocole `http:`, hôte dans la liste blanche (`localhost`, `127.0.0.1`, `[::1]`) et port strictement égal au port effectif du serveur Vite (5180 par défaut).

2. **Limitation de Taille de Requête (Anti-DoS / Memory Exhaustion)** :
   - Le corps des requêtes `POST /api/data/:filename` est plafonné à **10 Mo max**. Au-delà, la requête est rejetée avec un code `HTTP 413 Payload Too Large`.

3. **Sauvegardes Atomiques & Rotation Automatique** :
   - Sauvegarde dans un fichier temporaire (`${targetPath}.tmp`) puis renommage atomique pour éviter tout fichier corrompu en cas d'interruption.
   - Rotation automatique des backups (`.bak`) limitée à 15 versions par fichier source.

---

## 5. 💾 Persistance Locale & Sécurité I/O (`crates/cof2-storage` & `src-tauri`)

1. **Écriture Atomique & Résilience aux Collisions (`save_atomic` / `save_atomic_with_backup`)** :
   - Création d'un fichier temporaire unique dans le répertoire cible via `tempfile::NamedTempFile::new_in` (`O_EXCL`), évitant les collisions en écriture concurrente et garantissant la suppression automatique en cas d'erreur.
   - Sérialisation JSON streamée via `BufWriter` + `serde_json::to_writer_pretty`, synchronisation disque (`sync_all()`), persistance atomique (`persist_with_retry()` : retry borné sous `#[cfg(windows)]` sur `PermissionDenied` et codes OS NTFS `5`, `32`, `33` ; persistance directe sur Unix) et synchronisation du répertoire parent (`sync_parent_dir`).
   - Dans `save_atomic_with_backup`, ouverture directe du fichier existant sans TOCTOU (`try_exists()` supprimé), vérification `metadata.is_file()`, puis création atomique de la copie de secours `.bak` via `NamedTempFile` + `sync_all()` + `persist_with_retry` + `sync_parent_dir` avant d'écrire la nouvelle version.
2. **Protection Anti-DoS & Suppression du TOCTOU (`load` / `load_raw_json`)** :
   - Ouverture directe du fichier via `read_checked_bytes` sans pré-vérification `exists()`.
   - Rejet explicite des chemins qui ne pointent pas vers un fichier régulier (`!metadata.is_file()` $\to$ `ErrorKind::InvalidInput`).
   - Plafonnement strict à **10 Mo** (`MAX_CHARACTER_FILE_BYTES`) via contrôle des métadonnées puis lecture binaire bornée (`Read::take(MAX_CHARACTER_FILE_BYTES + 1)`) et vérification de taille sur octets bruts avant tout décodage UTF-8 (avec retrait du BOM UTF-8 et désérialisation directe via `serde_json::from_slice`).
   - Validation post-désérialisation (`validate_loaded_record`) vérifiant l'intégrité minimale (`id` non vide, `level >= 1`).
3. **Dialogues Natifs & Erreurs IPC Typées (`src-tauri/src/commands/{io,progression}.rs`)** :
   - Les commandes `save_character_file`, `load_character_file` et `pick_portrait_image_file` ouvrent directement les sélecteurs de fichiers natifs côté Rust (`tauri_plugin_dialog::DialogExt`), empêchant la WebView de fournir un chemin disque arbitraire en lecture ou en écriture.
   - `encode_portrait_webp` applique un contrôle de dimensions (`<= 720 px`), une borne base64 préalable anti-DoS et un plafond de sortie WebP de **512 Kio** (`MAX_PORTRAIT_DATA_URI_BYTES`).
   - Le paramètre `default_filename` transmis à `save_character_file` est assaini via `sanitize_default_filename` (séparateurs `/` et `\`, caractères interdits/de contrôle, noms réservés Windows, extension `.cof2`/`.json`) pour neutraliser toute tentative de *Path Traversal*.
   - L'extension du fichier sélectionné (`.cof2` ou `.json`) est vérifiée directement sur `&Path` via `validate_character_extension` avant tout accès disque, et `validate_character` rejette tout payload dépassant `MAX_CHARACTER_FILE_BYTES`.
   - Les dialogues natifs (`save_character_file`, `load_character_file`, `pick_portrait_image_file`) ainsi que les commandes IPC coûteuses en CPU ou en I/O (`encode_portrait_webp`, `validate_character`, `verify_book_challenge`, `get_unlocked_books`) sont exécutés hors du thread principal Tauri via `tauri::async_runtime::spawn_blocking`.
   - Les erreurs IPC retournées à la WebView utilisent l'enum typé `IpcError` (`tauri-specta`), évitant l'exposition de traces internes brutes.
   - La CSP Tauri (`src-tauri/tauri.conf.json`) applique en complément `connect-src 'none'`, `img-src 'self' data:`, `font-src 'self'`, `base-uri 'none'`, `form-action 'none'` et `frame-ancestors 'none'`.
4. **Persistance de Session Locale en Clair (`localStorage`)** :
   - Sur **Desktop** comme sur Web, la fiche active (notes et portrait inclus) est auto-sauvegardée en clair dans le `localStorage` du profil utilisateur (`cof2_active_character`, clé fixe versionnée par `CharacterRecord.version`) pour prévenir toute perte de saisie lors d'une fermeture. Toute entrée invalide ou marquée `is_fatal` est automatiquement supprimée au démarrage.

---

## 6. 🌍 Sécurité du Mode Web Statique (WebAssembly / Docker / Caddy)

1. **Exécution 100 % Client & Zéro État Serveur** :
   - Le moteur `cof2-core` est compilé en WebAssembly (`crates/cof2-wasm`, `default-features = false`, pack `base/` uniquement) et exécuté localement dans le navigateur de chaque visiteur. Les packs d'extensions (`pack-compagnon-*.js`, `pack-atlas-*.js`, `pack-couronne-*.js`) sont chargés à la demande via `import()` dynamique **same-origin** (compatible `script-src 'self'` et `connect-src 'none'`), fusionnés de manière idempotente via `register_book_pack` dans WASM et `mergeCompendiumPack` côté frontend ; `book-manifest.json` permet de détecter les ouvrages requis en lecture seule avant validation d'une fiche `.cof2` importée.
   - Aucune fiche de personnage n'est transmise ni stockée sur le serveur (zéro base de données, zéro authentification requise, isolation totale entre utilisateurs).
   - La persistance automatique optionnelle reste confinée au `localStorage` local (`cof2_active_character`, clé fixe versionnée par `CharacterRecord.version`), nettoyée automatiquement si les données sont invalides ou corrompues.
2. **Import / Export Navigateur Durci (`src/platform/webFileIo.ts` & `crates/cof2-wasm`)** :
   - Plafond strict de **10 Mo** (`MAX_CHARACTER_FILE_BYTES`) appliqué à la fois avant lecture côté JS (`file.size`) et dans `cof2-wasm::validate_character` avant désérialisation JSON.
   - Retrait du BOM UTF-8, validation et migration via `cof2_core::validate_and_migrate_record`, et erreurs typées alignées sur `IpcError`.
   - `pickPortraitImageFileWeb` filtre les extensions et types MIME autorisés (SVG refusé, `10 Mio` max), valide l'en-tête binaire et les dimensions (`<= 8192×8192 px`, `<= 33 MP`) via `cof2-wasm::validate_portrait_source_image` avant tout décodage, lit le fichier via `FileReader.readAsDataURL` (aucune URL `blob:`, compatible `img-src 'self' data:`) et compresse en WebP côté WASM (`encode_portrait_webp`).
3. **Politique CSP & Durcissement Conteneur (`deploy/nginx.conf`, `deploy/docker-compose.yml`, `deploy/Caddyfile.example`, `Dockerfile`)** :
   - En-têtes HTTP : `Content-Security-Policy` identique au mode Desktop à l'exception de `'wasm-unsafe-eval'` dans `script-src` (requis pour instancier le module WASM) et `connect-src 'self'`, accompagnés de `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` et `Permissions-Policy` restrictive (répétés dans les blocs `location` utilisant `add_header`). `deploy/Caddyfile.example` ajoute `Strict-Transport-Security` (HSTS).
   - Conteneur runtime `nginxinc/nginx-unprivileged` épinglé par version et digest multi-architecture (`linux/amd64`, `linux/arm64`), tout comme les stages `rust` et `node` du `Dockerfile` (`wasm-pack` versionné `0.15.2`). Le stage runtime exécute `apk upgrade --no-cache` sur l'image de base épinglée par digest afin d'appliquer les derniers correctifs CVE Alpine avant le retour à `USER 101` (arbitrage sécurité assumé face à la reproductibilité bit-à-bit).
   - Système de fichiers `read_only: true`, `tmpfs` dédiés, `cap_drop: [ALL]`, `security_opt: [no-new-privileges:true]`, et limites de ressources (`mem_limit: 128m`, `cpus: 0.5`, `pids_limit: 64`).

---

## 7. 🔐 Contrôle de Possession d'Ouvrages (« Book Check » — `crates/cof2-core/src/books.rs`)

   - 30 défis répartis sur les 3 suppléments (`Atlas`, `Compagnon`, `Couronne` — 10 questions chacun), hachés en SHA-256 salé côté `cof2-core` (aucune réponse en clair dans le dépôt ni dans le bundle).

1. **Aucun Secret en Clair dans le Dépôt ni les Binaires** :
   - Les 20 défis de vérification (10 **Atlas**, 10 **Compagnon**) stockent exclusivement leurs empreintes **SHA-256 salées** (`cof2-grimoire-bookcheck-v1:<question_id>:<normalized_answer>`) calculées par une implémentation FIPS 180-4 autonome en Rust pur (`crates/cof2-core/src/books/sha256.rs`, zéro dépendance externe, zéro `unsafe`).
   - Les questions transmises à l'interface (`get_book_challenge_questions`) n'exposent que `id` et `prompt`, jamais les empreintes attendues.
2. **Vérification Stricte côté Moteur (Desktop & WebAssembly)** :
   - `verify_book_challenge` (exposé en parité sur Tauri IPC `src-tauri/src/commands/books.rs` et `crates/cof2-wasm/src/books.rs`) exige au moins **2 réponses valides** correspondant à des questions **distinctes** issues du pool de l'ouvrage demandé (rejet des doublons, des identifiants inconnus et des réponses inter-ouvrages).
   - La normalisation préalable (`normalize_book_answer`) ignore la casse, les accents, les ligatures (`œ`/`æ`) et la ponctuation.
3. **Portée, Statut « Bonne Foi » & Mode Lecture Seule** :
   - Le Book Check constitue une **vérification hors-ligne de bonne foi** compatible avec `connect-src 'none'` (sans serveur de licences ni télémétrie) : il n'est **pas** un DRM ni une frontière de sécurité inviolable contre un utilisateur modifiant son poste ou son stockage local. Il n'empêche pas la lecture ou l'impression PDF des fiches `.cof2` existantes, mais bloque toute modification tant que l'ouvrage requis n'est pas déverrouillé.
   - En développement local uniquement, la variable `VITE_DEV_UNLOCK_BOOKS=true` (`npm run tauri:dev:unlocked`) déverrouille Atlas et Compagnon en mémoire sans modifier `cof2_unlocked_books` (`localStorage`) ni le fichier disque ; conditionnée par `import.meta.env.DEV`, cette branche est entièrement éliminée des bundles de production par Vite.
   - Sur Desktop Tauri, le déverrouillage est persisté atomiquement dans `app_config_dir()/unlocked-books.json` **exclusivement** par `verify_book_challenge` via `UnlockedBooksStorage` (`crates/cof2-storage`, plafond strict `MAX_UNLOCKED_BOOKS_FILE_BYTES` = 64 Ko, fusion monotone sans régression `true` → `false`). La commande IPC d'écriture directe `sync_unlocked_books` a été supprimée ; le frontend lit l'état via `get_unlocked_books`.

---

## 8. 📦 Chaîne de Publication & Supply Chain (CI/CD)

1. **Épinglage Immuable des Dépendances de Build** :
   - Toutes les GitHub Actions (`.github/workflows/*.yml`) sont épinglées par **SHA de commit complet** (40 caractères hexadécimaux) avec commentaire de version.
   - Le toolchain Rust est fixé via `rust-toolchain.toml` (`1.101.0`, `rustfmt` et `clippy`), utilisé automatiquement par `dtolnay/rust-toolchain`.
   - Les images Docker du `Dockerfile` sont épinglées par version précise et digest d'index multi-architecture (`@sha256:...`), et `wasm-pack` est installé avec `--version 0.15.2 --locked`.
   - `.github/dependabot.yml` maintient des mises à jour hebdomadaires pour **Cargo**, **npm**, **GitHub Actions** et **Docker**.

2. **Audits Continus (`.github/workflows/security.yml`)** :
   - Exécutés sur `pull_request`, `push` (`main`), chaque semaine (`cron`) et manuellement (`workflow_dispatch`) :
     - **`cargo-deny`** (`deny.toml` v2) : `advisories` (RustSec), `licenses`, `bans` (`wildcards = "deny"`, `multiple-versions = "warn"`) et `sources` (`crates.io` uniquement).
     - **`npm audit --audit-level=high`** sur `package-lock.json`.
     - **Scan de secrets** via `gitleaks/gitleaks-action`.
     - **Scan conteneur** via `aquasecurity/trivy-action` (`CRITICAL,HIGH`, `ignore-unfixed: true`) sur l'image Web buildée (et dans `.github/workflows/docker-web.yml` sur l'image multi-arch publiée).

3. **Provenance Cryptographique SLSA (`.github/workflows/release-desktop.yml` & `docker-web.yml`)** :
   - Les releases Desktop génèrent `SHA256SUMS.txt` puis des **GitHub Artifact Attestations** (`actions/attest-build-provenance`, vérifiables via `gh attestation verify`), sans clé privée à gérer.
   - L'image Docker Web publiée sur GHCR reçoit également une attestation de provenance (`push-to-registry: true`).
   - **Limite assumée** : les binaires Desktop Windows/macOS ne disposent pas actuellement de signature commerciale Authenticode ni de notarisation Apple Developer.
