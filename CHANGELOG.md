# Changelog

## [Unreleased]

### Ajouté
- **Chargement conditionnel des packs d'extension sur Web WASM (Phase 2) (`scripts/generate-book-manifest.{mjs,d.mts}`, `src/data/book-manifest.json`, `crates/cof2-core/{Cargo.toml,src/{books,rules}.rs,tests/suite/books_test.rs}`, `crates/cof2-wasm/{Cargo.toml,src/{error,books,progression,wizard,lib}.rs}`, `src/engine/compendium/{packs/,data.ts,historical.ts,deities.ts,manifest.ts,useCompendiumVersion.ts}`, `src/engine/compendium.ts`, `src/platform/{types.ts,cof2-wasm.d.ts,tauri.ts,web.ts}`, `src/hooks/{useAppLifecycle,useAppOptions,useComputedSheet,useWizardState,useLevelUpState}.ts`, `src/hooks/levelUp/useLevelUpContext.ts`, `src/components/{sheet/CharacterSheetView,sheet/tabs/AbilitiesTab,pdf/PrintableCharacterSheet}.tsx`, `src/engine/__tests__/compendium.test.ts`, `vite.config.mts`, `.github/workflows/ci.yml`, `docs/{DATA_MODELS,SECURITY}.md`)** : ajout de `deityAliases` dans `book-manifest.json`, feature Cargo `embed-extensions` (active par défaut sur Desktop, désactivée sur `cof2-wasm`), `RulesDatabase::load_embedded_base()` + `merge_pack()` idempotent avec repli sur `book_manifest` dans `detect_required_books`, façade WASM `RwLock` exposant `register_book_pack` et `get_loaded_books`, chunks dynamiques `pack-compagnon` (`63,88 kB` gzip) et `pack-atlas` (`15,30 kB` gzip) chargés à la demande (hydratation `isHydrated`, import `.cof2` lecture seule, synchronisation inter-onglets), rafraîchissement réactif `useCompendiumVersion` et invalidation automatique du cache LRU `useComputedSheet`. Réduction du chargement initial Web WASM : `TOTAL initial JS+CSS` **313,99 → 242,82 kB gzip (-22,7 %)**, `data-paths` **153,67 → 89,43 kB gzip (-41,8 %)**, `.wasm` **546,48 → 480,23 kB gzip (-12,1 %)** — soit **-137,42 kB gzip** au boot, avec garde CI empêchant le préchargement de `pack-*.js`.

### Corrigé
- **Rattachement de Méphistère au Livre de base et reclassement d'alignement réservé à l'Atlas (`src/data/{base,atlas}/deities.json`, `src/data/book-manifest.json`, `src/engine/compendium/deities.ts`, `src/components/wizard/steps/Step4ReplacementSection.tsx`, `src/config/sourceBooks.ts`, `crates/cof2-core/tests/suite/books_test.rs`, `src/engine/__tests__/compendium.test.ts`, `docs/DATA_MODELS.md`)** : déplacement de *Méphistère* dans `base/deities.json` (32 divinités de base alignées sur les 32 Voies de Domaine du Compagnon, 20 divinités purement Atlas), suppression de la distinction `protective`/`evil` hors option Atlas `evilDeities` (afin qu'*Hellion* et *Méphistère* apparaissent bien en mode Livre de base seul et ne soient reclassés en maléfiques/discrètes que lorsque l'Atlas est actif), régénération de `book-manifest.json` et mise à jour des libellés et tests.

### Modifié
- **Réorganisation du compendium en packs par livre × entité/type (Phase 1) (`src/data/{base,compagnon,atlas}/`, `src/data/book-manifest.json`, `scripts/{generate-book-manifest,parse-rules}.mjs`, `package.json`, `crates/cof2-core/{src/{books,rules}.rs,tests/suite/{books_test,rules_calculation_test}.rs}`, `src/{types/{rules,compendium}.ts,config/sourceBooks.ts,engine/compendium/data.ts,engine/__tests__/compendium.test.ts}`, `src/components/wizard/steps/Step3Stats.tsx`, `src/hooks/wizard/{wizardHelpers,statPoolHelpers}.ts`, `vite.config.mts`, `tools/data-editor/`, `docs/DATA_MODELS.md`, `README.md`)** : découpage des 6 fichiers plats en packs `base/`, `compagnon/` et `atlas/` avec sous-dossier uniforme `paths/<type>.json`, ajout de `source` optionnel (injecté et validé depuis le dossier parent, étendu aux armures/armes), ajout du registre déclaratif `CONTENT_BOOKS` (`requiresBookCheck`), génération déterministe de `src/data/book-manifest.json` (`npm run data:manifest`) avec tests anti-dérive Rust et Vitest, et évolution de `tools/data-editor` (sélecteur de livre, vue globale lecture seule, onglet et formulaire `DeityForm`, snapshots de backup/restauration par pack et régénération automatique du manifeste).
- **Optimisations moteur, threading Tauri, cache React et durcissement CI/docs (`crates/cof2-core/src/engine/mod.rs`, `src-tauri/src/commands/{io,progression,books}.rs`, `src/hooks/{useComputedSheet,useAppLifecycle}.ts`, `src/hooks/__tests__/useComputedSheet.test.ts`, `.github/workflows/ci.yml`, `crates/cof2-wasm/Cargo.toml`, `package.json`, `README.md`, `Dockerfile`, `docs/SECURITY.md`)** : suppression de la double résolution des capacités dans `finalize_sheet`, passage en `async` + `spawn_blocking` des commandes CPU/I/O bloquantes (`encode_portrait_webp`, `validate_character`, `verify_book_challenge`, `get_unlocked_books`), canonicalisation récursive des objets imbriqués (en ignorant `undefined`) et court-circuit des `useMemo` lorsque `enabled === false` dans `useComputedSheet`, garde `lastPersistedRef` pour éviter les re-sérialisations `localStorage` inutiles dans `useAppLifecycle`, extension du budget bundle Web en CI (`vendor-react`, `vendor-icons`, `data-core-rules`, `index.css` et total initial JS+CSS gzip à `375 kB`), ajout de `engines.node >= 26`, mise à jour des prérequis `README.md` (Node 26+ / Rust `1.101.0`), actualisation du commentaire `wasm-opt` (`~540 kB gzip`) et documentation du choix sécurité de `apk upgrade --no-cache` dans le `Dockerfile`.
- **Remplacement de `zenwebp` par `image-webp 0.2.5` (`Cargo.toml`, `Cargo.lock`, `crates/cof2-core/{Cargo.toml,src/portrait.rs}`, `deny.toml`, `docs/{SECURITY,DATA_MODELS}.md`)** : migration de l'encodage WebP lossy (avec préservation du canal alpha via `ColorType::Rgba8` / compaction `Rgb8` et paliers de qualité `82..=15`) vers `image-webp` (`MIT OR Apache-2.0`, pure-Rust `#![forbid(unsafe_code)]`), suppression de l'exception de licence `AGPL-3.0-only` dans `deny.toml`, ajout d'un test d'encodage/décodage sur portrait détaillé `480×720` et mise à jour de `docs/SECURITY.md` et `docs/DATA_MODELS.md`.

## 0.9.25

### Ajouté
- **Durcissement CI/CD, supply chain et attestations SLSA (`.github/workflows/security.yml`, `.github/dependabot.yml`, `rust-toolchain.toml`, `.github/workflows/{release-desktop,docker-web}.yml`)** : ajout d'un workflow d'audit sécurité (`cargo-deny`, `npm audit --audit-level=high`, `gitleaks`, build + scan Trivy), configuration Dependabot hebdomadaire (`cargo`, `npm`, `github-actions`, `docker`), épinglage du toolchain Rust (`1.101.0`, `rustfmt`, `clippy`), ajout d'attestations de provenance `actions/attest-build-provenance` sur les releases Desktop et l'image Docker Web (avec scan Trivy post-push).
- **Validation pré-décodage des dimensions source des portraits (`crates/cof2-core/src/{portrait.rs,lib.rs}`, `crates/cof2-wasm/src/{portrait.rs,lib.rs}`, `src-tauri/src/commands/io.rs`, `src/platform/{cof2-wasm.d.ts,webFileIo.ts,web.ts}`, `src/utils/{portrait.ts,__tests__/portrait.test.ts}`)** : parseur d'en-têtes binaires en Rust pur (PNG, GIF, JPEG, WebP `VP8`/`VP8L`/`VP8X`, AVIF `ispe`) rejetant les images dépassant `8192×8192 px` ou `33 MP` avant tout décodage (Desktop et Web WASM), doublé d'un garde-fou post-`onload` côté frontend et de tests unitaires dédiés.

### Modifié
- **Montée de version `0.9.25` (`Cargo.toml`, `Cargo.lock`, `package.json`, `package-lock.json`, `CHANGELOG.md`)** : passage du workspace Rust et du package frontend en `0.9.25`.
- **Épinglage immuable, `deny.toml` v2 et durcissement déploiement (`.github/workflows/{ci,docker-web,release-desktop,security}.yml`, `Dockerfile`, `deny.toml`, `crates/*/Cargo.toml`, `src-tauri/Cargo.toml`, `deploy/{nginx.conf,Caddyfile.example,docker-compose.yml}`, `docs/SECURITY.md`)** : épinglage de toutes les GitHub Actions par SHA de commit complet, épinglage du `Dockerfile` par versions précises et digests OCI multi-arch (`rust:1.101.0-slim`, `node:26.15.1-slim`, `nginxinc/nginx-unprivileged:1.31.7-alpine`, `wasm-pack 0.15.2`), extension de `deny.toml` en v2 (`advisories`, `licenses` incluant `BSL-1.0`, `Apache-2.0 WITH LLVM-exception` et une exception temporaire `TODO` sur `zenwebp`, `bans` avec `allow-wildcard-paths = true` et `publish = false` sur les crates internes, `sources`), ajout de `Permissions-Policy`, HSTS (`Strict-Transport-Security`) et des limites de ressources Compose (`mem_limit`, `cpus`, `pids_limit`), et mise à jour de `docs/SECURITY.md` (statut « bonne foi » du Book Check, persistance `localStorage` Desktop, supply chain).
- **Suppression de la commande IPC d'écriture `sync_unlocked_books` (`src-tauri/src/{commands/{books.rs,mod.rs},lib.rs}`, `src/bindings.ts`, `src/platform/web.ts`, `src/hooks/useAppOptions.ts`)** : seul `verify_book_challenge` écrit désormais `unlocked-books.json` côté Desktop ; le frontend lit l'état en lecture seule via `getUnlockedBooks`.

### Corrigé
- **Rejet fatal des imports JSON invalides et remontée des avertissements de migration (`crates/cof2-core/src/validation/`, `src-tauri/src/commands/io.rs`, `src/bindings.ts`, `src/platform/{webFileIo.ts,webFileIo.test.ts,web.ts}`, `src/utils/fileBridge.ts`, `src/hooks/useAppLifecycle.ts`, `src/App.tsx`)** : ajout de `ValidationResult.is_fatal` distinguant les JSON non-objets ou sans clé COF2 reconnaissable (rejetés sans écraser la fiche active ni polluer `localStorage`) des migrations légitimes retournées via `LoadedCharacterResult { sheet, warnings }` et affichées par toast.
- **Validation numérique strictement entière, bornes métier et arithmétique saturante (`crates/cof2-core/src/{validation/{mod,numbers,substructs}.rs,models.rs,engine/{stats,resources,bonuses,combat,magic_items,equipment}.rs}`, `crates/cof2-core/tests/suite/security_validation_test.rs`)** : découpage de `validation.rs` en sous-modules, rejet des flottants et nombres hors plage via `as_i64` + `try_from` (réinitialisation au défaut + avertissement), bornes métier calibrées (« MJ / High-Fantasy »), validation explicite des sous-structures (`weapons`, `armorCustomizations`, `magicItems`, `magicRules`, `progressionHistory`), plafonds anti-DoS des collections, passage en `saturating_*` dans le moteur (dont correction d'un overflow détecté dans `equipment.rs`) et ajout d'une suite de tests de sécurité dédiée.

## 0.9.24

### Modifié
- **Montée de version `0.9.24` (`Cargo.toml`, `Cargo.lock`, `package.json`, `package-lock.json`, `CHANGELOG.md`, `docs/SECURITY.md`)** : passage du workspace Rust et du package frontend en `0.9.24`.

### Corrigé
- **Migration rétrocompatible des anciennes fiches `.cof2` v1.0.0 (`crates/cof2-core/src/{validation.rs,engine/{wizard.rs,languages.rs,mod.rs}}`, `crates/cof2-core/tests/suite/migrated_rules_test.rs`)** : détection automatique de la méthode d'attribution des caractéristiques (`stat_array_preset` via `migrate_stat_array_preset` avec normalisation `"libre"` → `"achat"`, validation sur liste blanche et préservation de `None` si toutes les caractéristiques de base sont à `0`) doublée d'un repli défensif dans `validate_step_3_stats` (`resolve_effective_stat_array_preset`) ; migration des anciens champs de choix raciaux (`selectedRacialBonuses`/`selectedRacialMaluses` et singuliers) vers `racial_stat_choices` alignés sur `people.stat_choices` ; conversion de l'ancien champ `languages` au format chaîne séparée par `,`/`;` en liste de langues bonus (normalisation `"Sylvain"` → `"Sylvestre"`, retrait des langues automatiques `Commun` et `people.native_language()`, déduplication insensible à la casse) ; ajout de 3 tests de non-régression Rust.
- **Sélection des domaines d'origine sur la voie du Nephilim Rang 1 (`crates/cof2-core/src/engine/{diversity.rs,combat.rs,wizard.rs}`, `crates/cof2-core/tests/suite/migrated_rules_test.rs`, `src/utils/uiConstants.ts`, `src/components/{shared/HumanDiversitySelector.tsx,wizard/steps/Step7PathsSection.tsx,pdf/PrintableCenterColumn.tsx}`)** : extension de `has_human_diversity_rank1` à `voie-du-nephilim` et `people_id == "nephilim"` (y compris en cas de remplacement par *Voie du Mage* ou *Voie de Domaine*), libellés dédiés « Photosensible » dans la validation d'étape 4 (`diversity_ability_label`) et les notes situationnelles (`format_human_diversity_note_for_record`), ajout du helper frontend `isDiversityOriginPath` pour afficher le sélecteur et le résumé d'origine à l'étape 4, au bilan (étape 7), sur la fiche et sur le PDF A4 (modes Classique et Historique `+5`), sans modification du schéma `.cof2`, avec test de non-régression Rust.

## 0.9.23

### Modifié
- **Montée de version `0.9.23` (`Cargo.toml`, `Cargo.lock`, `package.json`, `package-lock.json`, `CHANGELOG.md`)** : passage du workspace Rust et du package frontend en `0.9.23`.

### Corrigé
- **Préservation de la voie de peuple lors d'un changement de profil dans l'Assistant (`crates/cof2-core/src/engine/{paths.rs,creation.rs,wizard.rs}`, `crates/cof2-core/tests/suite/migrated_rules_test.rs`, `src/components/wizard/steps/Step4Paths.tsx`)** : ajout de `is_valid_racial_path_for_people` et `is_valid_third_path_for_record` pour identifier la 3ᵉ voie (peuple, domaine de prêtre ou *Voie du Mage*) par appartenance explicite au lieu d'un filtrage par exclusion dans `select_profile_with_defaults`, `sanitize_wizard_paths`, `toggle_wizard_profile_path`, `validate_step_4_paths` et `Step4Paths.tsx` ; purge des voies orphelines d'un ancien profil (ex. `voie-de-l-artilleur` sur la fiche par défaut `humain`/`arquebusier` qui remplaçait `voie-de-l-humain`, masquait le sélecteur *Diversité* et bloquait l'étape 4) et ajout de 5 tests de non-régression Rust.

## 0.9.22

### Ajouté
- **Pool de badges interactif à l'étape 3 (`Polyvalent`, `Expert`, `Spécialiste`) (`src/hooks/wizard/{statPoolHelpers.ts,__tests__/statPoolHelpers.test.ts}`, `src/hooks/useWizardState.ts`, `src/components/wizard/{CharacterWizard.tsx,steps/{Step3Stats.tsx,Step3StatBadgePool.tsx}}`, `src-tauri/tauri.conf.json`)** : remplacement des menus déroulants des séries prédéfinies par un pool collant de 7 badges manipulables par glisser-déposer (Pointer Events + fantôme flottant + `dragDropEnabled: false` dans Tauri) et au clic (pose, remplacement, échange mutuel entre caractéristiques, retrait individuel `×` et bouton *Tout remettre dans le pool*), avec conservation des menus déroulants pour la méthode par achat (Atlas) et persistance en mémoire du placement partiel sans modification du format `.cof2`.

### Modifié
- **Déplacement des choix de modificateurs raciaux de l'étape 1 vers l'étape 3 et règle Humain stricte (`crates/cof2-core/src/engine/{stats.rs,wizard.rs,creation.rs}`, `crates/cof2-core/tests/suite/{migrated_rules_test.rs,historical_paths_test.rs}`, `src/components/wizard/steps/{Step1PeopleDetailPanel.tsx,Step3RacialModifiersCard.tsx}`)** : passage des modificateurs raciaux en lecture seule à l'étape 1, sélection en 1 clic par pilules à l'étape 3 (vides par défaut, sans repli implicite pendant la création, choix partiels hors ordre supportés), validation stricte du bonus Humain (`ANY_LOWEST`) verrouillée jusqu'à la répartition complète puis restreinte aux 2 plus faibles valeurs/rangs de **base** (ex-æquo inclus, indépendamment de l'âge variable Atlas), et enrichissement de `auto_assign_characteristic_array` pour choisir des modificateurs raciaux cohérents avec le profil.
- **Type de voie dédié `"mage"` (`PathType::Mage`) pour `voie-du-mage` (`src/data/paths.json`, `crates/cof2-core/src/{rules.rs,engine/{paths.rs,progression.rs}}`, `src/types/compendium.ts`, `src/engine/compendium/{data.ts,profiles.ts}`, `tools/data-editor/src/components/PathForm.tsx`, `docs/DATA_MODELS.md`, `crates/cof2-core/tests/suite/rules_calculation_test.rs`, `src/engine/__tests__/compendium.test.ts`)** : ajout de `PathType::Mage` (`"mage"`) en remplacement de `"domain"` sur `voie-du-mage` et de la valeur inutilisée `"generic"`, simplification de `is_domain_path` / `isDomainPath` sur `Domain` uniquement (`DOMAIN_PATHS` = 32 voies divines), alignement de `is_racial_replacement_path` / `isRacialReplacementPath` et `progression.rs` sur `Domain | Mage`, et assertions d'intégrité vérifiant que toute voie `Domain` possède une `deity`.
- **Montée de version `0.9.22` (`Cargo.toml`, `Cargo.lock`, `package.json`, `package-lock.json`, `CHANGELOG.md`)** : passage du workspace Rust et du package frontend en `0.9.22`.

### Corrigé
- **Validation de la Voie du Mage à l'étape 4 et contexte divin (`crates/cof2-core/src/engine/{paths.rs,equipment.rs}`, `crates/cof2-core/tests/suite/rules_calculation_test.rs`)** : alignement de `is_domain_path` sur le préfixe `voie-du-domaine-` afin que `voie-du-mage` ne soit plus traitée comme une voie de Domaine de Prêtre exigeant une divinité (ex. hybride Forgesort/Magicien) ; réutilisation de `is_domain_path` dans `resolve_deity_context` et test de non-régression dédié.
- **Position de défilement préservée lors de la sélection des langues à l'étape 6 (`src/hooks/{useComputedSheet.ts,useWizardState.ts,__tests__/useComputedSheet.test.ts}`)** : ajout de l'option `keepPreviousData` (`false` par défaut) dans `selectComputedSheetResult` et `useComputedSheet`, activée dans `useWizardState` pour éviter le démontage transitoire des étapes de l'assistant (et la remontée en haut de page) pendant le recalcul asynchrone du même personnage.
- **Libellé `"VOIE DU MAGE"` et exclusion de la voie de peuple remplacée sur la page 2 du PDF (`src/components/pdf/{PrintableCenterColumn.tsx,PrintableCharacterSheet.tsx,__tests__/PrintableCharacterSheet.test.ts}`)** : affichage de `"VOIE DU MAGE"` (au lieu de `"VOIE DE DOMAINE"`) pour `type === "mage"`, extraction de `getPrintableLearnedPaths` excluant de la page 2 la voie raciale remplacée (déjà affichée en page 1 sous `Voie du Mage` ou `Voie de Domaine`) lorsqu'elle n'est pas sélectionnée ni apprise au-delà du rang 1, passage de `rounded-[2px]` à la classe canonique `rounded-xs`, et ajout de 4 tests unitaires dédiés.

## 0.9.21

### Ajouté
- **Bonus permanents évolutifs selon le nombre de voies du profil aux rangs 3, 4 et 5 (`crates/cof2-core/src/{rules.rs,models.rs,engine/{bonuses.rs,combat.rs,companion.rs,stats.rs,resources.rs}}`, `src/data/paths.json`, `src/types/{rules.ts,compendium.ts}`, `src/bindings.ts`, `crates/cof2-core/tests/suite/rules_calculation_test.rs`)** : ajout de `perProfileRank3`/`perProfileRank4`/`perProfileRank5` et `condition: "heavyArmor"` (`DEF >= 6`) sur `ScalingBonusRule`, `profileRank5MinPathRank` sur `CompanionFormula`, `damagePerProfileRank5` et `critRangePerProfileRank4` sur `WeaponModifierRule`, prise en compte de `bonuses.pm > 0` même sans sort dans `resources.rs`, et câblage complet sur **Chamane** (*Esprit protecteur* R3), **Ensorceleur** (*Divination* R1), **Rôdeur** (*Tactiques de meute* R5 + *Loup* R1), **Chevalier** (*Armure sur mesure* R1 + réduction de moitié du malus d'armure), **Arquebusier** (*Poudre puissante* R3), **Sorcier** (*Armure d'os* R2), **Psionique** (*Perception héroïque* R4) et **Parangon** (*Technique mortelle* R4 et *Esprit vide* R1).
- **Badges dynamiques « Valeur actuelle » calculés par Rust sur la fiche et l'impression A4 (`crates/cof2-core/src/{rules.rs,models.rs,engine/{rank_effects.rs,bonuses.rs,mod.rs}}`, `src/data/paths.json`, `src/types/rules.ts`, `src/bindings.ts`, `src/components/sheet/tabs/AbilityRankItem.tsx`, `src/components/pdf/{PrintableCharacterSheet.tsx,PrintablePage2.tsx}`)** : ajout de `dynamicEffects: DynamicEffectRule[]` et `ComputedCharacterSheet.resolvedRankEffects` (clé `"{pathId}_{rank}"`) résolvant les valeurs effectives des 23 capacités temporaires/ponctuelles/narratives évolutives aux rangs 3, 4 et 5 (dont `excludeSelfPath`, `extraCountedPaths`, plafonds `maxValue`/`maxStat`, durées et dés évolutifs `d4°`) ainsi que les pastilles `Actuel :` des bonus permanents évolutifs ; rendu via `<ScalingDiceText>` dans `AbilityRankItem` et en pastilles compactes intégrées à `estimatePathPrintChars` dans `PrintablePage2`, avec correction du formatage des badges `perProfileRank3/4/5` et `heavyArmor`/`lightArmor`/`noShield`.

### Modifié
- **Montée de version `0.9.21` et documentation (`Cargo.toml`, `Cargo.lock`, `package.json`, `package-lock.json`, `CHANGELOG.md`, `docs/DATA_MODELS.md`, `AGENTS.md`)** : passage du workspace Rust et du package frontend en `0.9.21` et mise à jour des schémas documentaires (`ScalingBonusRule`, `WeaponModifierRule`, `DynamicEffectRule`, `CompanionFormula`, `resolvedRankEffects`, module `rank_effects`).

### Corrigé
- **Calcul des PV lors des montées de niveau, rollbacks et réparation des fiches existantes (`crates/cof2-core/src/{engine/{resources.rs,progression.rs,mod.rs},validation.rs}`, `src/hooks/levelUp/{levelUpHelpers.ts,__tests__/levelUpHelpers.test.ts}`, `crates/cof2-core/tests/suite/rules_calculation_test.rs`)** : extraction de `compute_level1_base_hp` (profil pur `2 × PV`, hybride `PV principal + PV secondaire`), initialisation de la base des niveaux antérieurs dans `seed_prior_hp_gains_if_empty` avant d'empiler un gain de montée, envoi de `levelUpHpResult.baseHp` (hors CON, éliminant le double comptage de la CON) depuis `buildLevelUpConfirmPayload`, correction de la troncature `level_up_hp_gains` au rollback selon le nombre de niveaux retirés, et réparation automatique des `levelUpHpGains` corrompus dans `validate_and_migrate_record`.
- **Préservation des choix de rang (`pathRankChoices`) au rollback (`src/hooks/levelUp/{levelUpHelpers.ts,__tests__/levelUpHelpers.test.ts}`, `crates/cof2-core/src/engine/progression.rs`, `crates/cof2-core/tests/suite/rules_calculation_test.rs`)** : envoi exclusif du delta `newPathRankChoices` dans `step.pathRankChoices`, filtrage des choix inchangés dans `commit_level_up_step` et garde `is_choice_key_for_owned_ability` dans `revert_choices_from_steps` pour ne jamais effacer un choix d'une capacité encore acquise (y compris sur d'anciennes sauvegardes).

## 0.9.20

### Ajouté
- **Support `grantsMana?: boolean` (défaut `true`) sur les capacités et emprunts externes (`crates/cof2-core/src/{rules.rs,engine/{grants.rs,stats.rs,mod.rs,progression.rs,wizard.rs}}`, `src/types/{compendium.ts,rules.ts}`, `crates/cof2-core/tests/suite/audit_errata_test.rs`)** : distinction entre sorts accordant +1 PM et sorts raciaux/empruntés sans gain de mana (suppression du double-comptage `+2 PM` sur `grantExternalAbility` + `isSpell`), et 3 nouveaux tests d'intégration Rust (unicité des IDs, migration `voie-de-l-expert`, calcul PM `grantsMana`).
- **7 armes officielles et compléments peuples/compagnons (`src/data/{equipment.json,peoples.json,paths.json}`)** : ajout de `Épieu`, `Lance de cavalerie`, `Pique`, `Trident`, `Couteaux de lancer`, `Javelot` et `Lance-pierre` (**45 armes au total**), ajout de `equipmentRules` / `sizeNotes` pour `demi-ogre`, `minotaure` et `ame-forgee`, et ajout/complétion des blocs `companions[]` sur `voie-du-cavalier` R1, `voie-de-l-ophidien` R5, `voie-du-wolfer` R4 et `voie-du-farfadet` R4.

### Modifié
- **Montée de version `0.9.20` (`Cargo.toml`, `Cargo.lock`, `package.json`, `package-lock.json`, `CHANGELOG.md`)** : passage du workspace Rust et du package frontend en `0.9.20`.
- **Synchronisation des données JSON avec les éditions révisées COF2 (`src/data/{tables.json,equipment.json,profiles.json,deities.json,paths.json}`, `src/engine/__tests__/compendium.test.ts`, `docs/DATA_MODELS.md`)** : mise à jour des jets 5–20 de `idealsAndFlaws` (`LDB - L1C1`), stats/portées/prix LDB des armes (`arbalete-poing`, `arbalete-legere`, `lance`, `vivelame`, `mousquet`, `dague`, `hachette`, `epee-batarde` et prix manquants ; `marteau-guerre`/`hache-armes`/`masse-armes` conservés à l'identique), nettoyages `druide`/`arquebusier` et compléments `parangon`/`psionique`, symboles `denora` (`Une main`)/`guardal` (`Un bouclier`) et alignement `hellion` (`evil` → 30 protectrices / 22 maléfiques), 6 fiches compagnons (`Familier`, `Petit compagnon`, `Démon`, `Zombie`, `Loup` lycanthrope, `Garde personnel`) + stats du `Worg`, 14 précisions textuelles et suppression des 20 renvois de pages dans `paths.json` ; mise à jour de `docs/DATA_MODELS.md` (`+5 discrétion`, `grantsMana`, compteurs divinités).

### Corrigé
- **Collision d'ID `voie-de-l-expert` et drapeaux d'actions/sorts (`src/data/paths.json`, `crates/cof2-core/src/{engine/paths.rs,validation.rs}`, `crates/cof2-core/tests/suite/rules_calculation_test.rs`, `src/components/{wizard/steps/Step4Paths.tsx,modals/LevelUpPathCard.tsx,shared/HistoricalRankExtrasSelector.tsx}`)** : renommage de la voie professionnelle Atlas en `voie-de-l-expert-professionnel` (*VOIE DE L'EXPERT PROFESSIONNEL*) avec migration rétrocompatible dans `validate_and_migrate_record` (conservation de `voie-de-l-expert` pour la voie de prestige LDB), correction des 47 rangs `(A)` des voies de domaines Compagnon en `Attaque`, `voie-de-l-archer` R4/R5 en `Limitée`, correction des 17 rangs `isSpell`/`grantsMana`, replacement des notes (`assassin`, `pagne`, `primitif`, `tueur-a-gages`, `ombres`, `golem`, `magie-destructrice`) et titres/coquilles (`Transe de guérison`, `Cri`, `Sort illusoire`, `piège`, `VOL.`, `avant`).
- **Verrouillage de l'Assistant de création dès le niveau 2+ et protection des voies acquises (`crates/cof2-core/src/engine/creation.rs`, `crates/cof2-core/src/validation.rs`, `crates/cof2-core/tests/suite/migrated_rules_test.rs`, `src/App.tsx`, `src/components/Navbar.tsx`, `src/hooks/useAppLifecycle.ts`, `src/hooks/wizard/useWizardValidation.ts`)** : désactivation du bouton *Assistant* dès `level > 1` (avec info-bulle renvoyant vers la rétrogradation au niveau 1 via *Niveau +*, re-déblocage automatique après rétrogradation), désactivation de *Niveau +* depuis l'onglet *Assistant*, redirection automatique vers la *Fiche* en cas de *Rétablir* (Redo) ou de chargement d'un personnage niveau 2+, garde no-op dans `sanitize_wizard_paths` et `useWizardValidation` pour ne jamais tronquer les voies/capacités de niveau 2+, normalisation de `creationCompleted: false` vers `true` avec avertissement dans `migrate_creation_completed` (`validation.rs`), et 2 tests de non-régression Rust.
- **Bonus d'attaque et statistiques résolues des compagnons et familiers sur la fiche PDF / imprimable (`src/components/pdf/PrintableCharacterSheet.tsx`, `src/components/pdf/PrintablePage2.tsx`, `src/components/pdf/PrintableCenterColumn.tsx`)** : transmission de `stats.companions` à `PrintablePage2`, résolution par `(pathId, rank, name)` des `PV`, `DEF`, `Init` et du bonus d'attaque (valeur calculée + formule d'origine, ou formule brute avant acquisition, ex. `Morsure [+4 (Attaque magique du rôdeur) • DM 1d4+2]`) pour l'ensemble des compagnons, familiers, montures, invocations et formes animales (Page 1 voie raciale et Page 2 voies de profil/prestige/historiques).

## 0.9.19

### Ajouté
- **Règle projet de mises à jour, Tailwind v4 & rendu PDF A4 (`.agents/rules/cof2-upgrades-and-pdf.md`)** : consignation des contraintes d'épinglage Specta, de parité Tauri/Node.js 26 LTS, de configuration Tailwind CSS v4 CSS-first et des invariants d'impression PDF A4 sous Safari/`WKWebView`.
- **Identifiant d'éditeur `"editor"` dans `.cof2` & copie JSON sans portrait pour VTT / Roll20 (`crates/cof2-core`, `crates/cof2-storage`, `crates/cof2-wasm`, `src-tauri`, `src/`)** :
  - Ajout de la constante `APP_EDITOR = "Le Grimoire d'Osgild"` et du champ racine `CharacterRecord.editor` (rétrocompatible via `#[serde(default = "default_editor")]`, ajouté à `NON_MECHANICAL_KEYS`), systématiquement tamponné à la création, à la migration, à la sauvegarde disque (Desktop & Web) et à la copie presse-papiers ; le champ `version` est également actualisé sur `APP_VERSION` (`__APP_VERSION__`) à chaque sauvegarde `.cof2` et copie presse-papiers (`stamp_export_metadata` / `with_export_metadata`).
  - Ajout de `serialize_character_for_clipboard` (JSON compact sur une ligne, `editor` tamponné, clé `portrait` omise) exposé en Desktop via `copy_character_json_to_clipboard` (`tauri-plugin-clipboard-manager` en écriture seule côté Rust, aucune permission JS dans `capabilities/default.json`) et en Web via `cof2-wasm` + `copyTextToClipboardWeb` (`navigator.clipboard.writeText` avec repli DOM).
  - Ajout du bouton icône compact dans `Navbar` (à côté de « Sauver », coche verte temporaire + toast `JSON du personnage copié (sans portrait)`, actif uniquement une fois la création validée y compris sur fiche verrouillée, sans modifier `isDirty`) et de l'entrée `Édition > Copier le JSON (sans portrait)` (`Cmd/Ctrl+Shift+C`).
- **Workflow GitHub Actions de build & release Desktop multi-plateformes (`.github/workflows/release-desktop.yml`, `README.md`)** : compilation en matrice des installateurs natifs pour Windows x64 (`.exe` NSIS avec fusion automatique de `src-tauri/tauri.windows.conf.json`), macOS Apple Silicon (`.dmg`) et Linux x64 (`.deb`, `.rpm`, `.AppImage` avec `NO_STRIP=true` et `APPIMAGE_EXTRACT_AND_RUN=1`), publication en *Artifacts* téléchargeables (14 jours) sur déclenchement manuel (`workflow_dispatch`) et création atomique d'un brouillon de GitHub Release accompagné de `SHA256SUMS.txt` sur tag `v*`.

### Modifié
- **Déclenchement du workflow Docker Web uniquement sur les tags `v*` et `workflow_dispatch` (`.github/workflows/docker-web.yml`, `README.md`)** : suppression du déclencheur `push` sur `main` pour éviter les doubles builds parallèles lors d'un `push` combiné `main` + tag, et ajout de `flavor: latest=auto` dans `docker/metadata-action@v6` afin de publier `:latest` sur chaque tag semver stable (et lors d'un `workflow_dispatch` sur `main`).
- **Montée de version `0.9.19` (`Cargo.toml`, `Cargo.lock`, `package.json`, `package-lock.json`, `README.md`, `AGENTS.md`, `docs/DATA_MODELS.md`, `docs/SECURITY.md`)** : passage du workspace Rust et du package frontend en `0.9.19` et mise à jour de la traçabilité documentaire.
- **Mise à jour des GitHub Actions vers les versions majeures natives Node.js 24 (`.github/workflows/{ci,docker-web,release-desktop}.yml`)** : montée de `actions/checkout` (`v4 → v7`), `actions/setup-node` (`v4 → v7`), `actions/upload-artifact` (`v4 → v7`), `actions/download-artifact` (`v4 → v8`), `softprops/action-gh-release` (`v2 → v3`), `docker/setup-buildx-action` (`v3 → v4`), `docker/login-action` (`v3 → v4`), `docker/metadata-action` (`v5 → v6`) et `docker/build-push-action` (`v6 → v7`) pour éliminer les avertissements de dépréciation Node.js 20.

### Corrigé
- **Validation de montée de niveau bloquée tant que des points restent à dépenser (`src/components/modals/LevelUpModal.tsx`, `src/hooks/useLevelUpState.ts`)** : désactivation du bouton *Valider le Niveau* (avec info-bulle explicative) et garde dans `handleConfirm` lorsque `pointsToSpend > 0`.
- **Barre de navigation adaptative (`src/components/Navbar.tsx`, `src/components/NavbarMobileMenu.tsx`)** : suppression des largeurs fixes (`w-[100px] xl:w-28`) qui débordaient de la fenêtre Desktop par défaut (`1300×900`, min `1024×700`) et des tablettes en paysage ; affichage complet en largeurs automatiques dès `1 180 px`, bascule de `Nouveau`/`Ouvrir`/`Sauver` en icônes `w-8 h-8` avec info-bulles sur `1 024–1 179 px`, logo seul et libellé court `PDF` sur tablette portrait (`768–1 023 px`), et menu déroulant accessible (`NavbarMobileMenu`) sous `768 px` (fermeture au clic extérieur et `Échap`).
- **Aplatissement des paquets Linux dans la GitHub Release Desktop (`.github/workflows/release-desktop.yml`)** : déplacement de tous les artefacts téléchargés (dont les sous-dossiers `deb/`, `rpm/` et `appimage/`) vers `release-flat/` avant le calcul de `SHA256SUMS.txt` et le téléversement via `softprops/action-gh-release@v3`.

## 0.9.18

### Corrigé
- **Affichage des pièces de platine (`pp`) sur l'aperçu PDF, l'impression A4 et le bilan de création (`src/components/pdf/PrintableVitalsColumn.tsx`, `src/components/wizard/steps/Step7Summary.tsx`)** : ajout conditionnel des pièces de platine (`PP` en bleu platine `text-sky-800`) en tête de ligne (`PP PO PA PC`) dans l'encart *PIÈCES & BOURSE* lorsque `pp > 0` sur une seule ligne compacte (`text-[7.5px]` / unités `text-[6.5px]`, hauteur inchangée ; rendu `PO PA PC` inchangé quand `pp <= 0`), et harmonisation de la bourse dans `Step7Summary` par ordre décroissant `pp • po • pa • pc` (`pa` toujours affiché, `pp`/`po`/`pc` si `> 0`).

### Modifié
- **Montée de version `0.9.18` (`Cargo.toml`, `Cargo.lock`, `package.json`, `package-lock.json`)** : passage du workspace Rust et du package frontend en `0.9.18`.

## 0.9.17

### Ajouté
- **Portrait du héros : import, recadrage `2:3`, compression WebP pure-Rust et persistance `.cof2`** :
  - **Moteur & validation Rust (`Cargo.toml`, `crates/cof2-core/{Cargo.toml,src/portrait.rs,src/models.rs,src/validation.rs,src/lib.rs,src/engine/creation.rs}`, `crates/cof2-core/tests/suite/{migrated_rules_test,rules_calculation_test}.rs`, `crates/cof2-storage/tests/suite/storage_atomic_test.rs`)** : ajout du champ optionnel `CharacterRecord.portrait` (`#[serde(default, skip_serializing_if = "Option::is_none")]`), encodage lossy WebP pure-Rust via `zenwebp` `0.5` (compatible `wasm32`, ratio canonique `2:3` `480×720 px`, préservation du canal alpha RGBA ou compaction RGB8 si opaque, paliers de qualité `82 → 22` garantissant `<= 512 Kio`), validation stricte (`data:image/webp;base64,`, signature binaire `RIFF....WEBP`, rejet SVG/non-WebP/hors-borne) dans `validate_and_migrate_record`, et helpers partagés `PORTRAIT_SOURCE_EXTENSIONS` / `source_image_mime_for_extension` / `encode_source_image_data_uri`.
  - **Parité IPC Desktop & WebAssembly (`src-tauri/src/{lib.rs,commands/{io,mod}.rs}`, `crates/cof2-wasm/src/{lib.rs,portrait.rs}`, `src/bindings.ts`, `src/platform/{cof2-wasm.d.ts,web.ts,webFileIo.ts}`, `src/engine/rustBridge.ts`, `src/hooks/useComputedSheet.ts`)** : ajout de `encode_portrait_webp` (Tauri + WASM) et de `pick_portrait_image_file` (dialogue natif OS `tauri_plugin_dialog` filtré `.png`/`.jpg`/`.jpeg`/`.webp`/`.gif`/`.avif` sous Desktop Tauri pour pallier `WKWebView` macOS, `pickPortraitImageFileWeb` côté Web avec lecture `FileReader.readAsDataURL` sans `blob:` compatible CSP `img-src 'self' data:`), et ajout de `"portrait"` à `NON_MECHANICAL_KEYS` dans `useComputedSheet`.
  - **Interface & fiche PDF A4 (`src/utils/{portrait.ts,portrait.test.ts}`, `src/hooks/usePortraitManager.ts`, `src/components/modals/PortraitModal.tsx`, `src/components/sheet/{HeroBanner,CharacterSheetView}.tsx`, `src/components/sheet/tabs/{PortraitSection,BioTab}.tsx`, `src/components/pdf/PrintableLeftColumn.tsx`)** : modale d'aperçu (`Changer` / `Supprimer` / `Fermer`) et de recadrage `2:3` (glisser-déposer, zoom libre molette/curseur/`+/-`, boutons *Remplir*, *Tout afficher* et *Centrer*, transparence sur fond damier), miniature cliquable `aspect-[2/3]` à gauche du nom dans `HeroBanner`, bloc dédié avec glisser-déposer dans `BioTab`, prise en charge de `isReadOnly`, et affichage `object-cover object-center` hors flux flex (`absolute inset-0`) dans le cadre PDF réservé.

### Modifié
- **Montée de version `0.9.17`, budget WASM CI et traçabilité (`Cargo.toml`, `Cargo.lock`, `package.json`, `package-lock.json`, `.github/workflows/ci.yml`, `docs/DATA_MODELS.md`, `docs/SECURITY.md`, `AGENTS.md`, `README.md`)** : passage en `0.9.17`, relèvement du budget `*.wasm` CI de `650` à `760 kB` gzip suite à l'intégration de `zenwebp` (~`691 kB` gzip, soit `+205 kB`), et mise à jour de la documentation d'architecture, de modèles de données et de sécurité.

## 0.9.16

### Modifié
- **Uniformité typographique et netteté de la fiche PDF (`src/fonts.css`, `src/index.css`)** : embarquement local des variantes `.woff2` manquantes (`Cinzel` `900`, `Inter` `400 italic`, `Inter` `800`) et passage de `.print-page` en `-webkit-font-smoothing: auto; -moz-osx-font-smoothing: auto;` (écran et impression) pour un rendu net et homogène entre Tauri, Safari et Chrome.
- **Densité adaptative par carte de voie et contraste `text-stone-900` (`src/utils/printDensity.ts`, `src/components/pdf/{PrintablePage2,PrintableCenterColumn}.tsx`)** : calcul automatique de la taille de police et de l'interlignage par voie selon sa longueur réelle (`8.5px` → `5.8px` en page 2 avec seuils calibrés à `1300/1800/2120/2650/3200` car., `8px` → `6.8px` en page 1 *Voie du Peuple*), passage des descriptions en `text-stone-900` et correction `rounded-2xs` → `rounded-[2px]`.

### Corrigé
- **Rendu Markdown inline des capacités (`src/utils/ruleText.ts`, `src/utils/__tests__/ruleText.test.ts`, `src/components/shared/ScalingDiceText.tsx`)** : conversion des `*italiques*` en `<em>` et déséchappement des `\*` (`dos**`, `** Attaquer...`) sans altérer les expressions arithmétiques (`2 * 3`) ni la résolution `d4°`, couvert par 5 nouveaux tests Vitest.
- **Détection du plancher de police navigateur (`src/components/pdf/PrintableCharacterSheet.tsx`)** : ajout d'une sonde invisible `no-print` (`6.5px`) affichant un bandeau d'avertissement ambré si Safari ou Chrome impose une taille de police minimale (`> 7.5px`).
- **Runbook Web WASM (`.agents/skills/cof2-web-deploy/SKILL.md`)** : mise à jour de la note `Dockerfile` après suppression de `postcss.config.cjs`.

## 0.9.15

### Modifié
- **Migration vers Tailwind CSS v4.3 (`@tailwindcss/vite`) et bascule Node.js 26 LTS (`package.json`, `vite.config.mts`, `tools/data-editor/vite.config.mts`, `src/index.css`, `tools/data-editor/src/index.css`, `Dockerfile`, `.github/workflows/{ci,docker-web}.yml`, `src-tauri/tauri.conf.json`, `src/components/**`, `tools/data-editor/src/**`)** : remplacement de `tailwindcss` v3 / `postcss` / `autoprefixer` par `tailwindcss` `^4.3.5` et `@tailwindcss/vite` `^4.3.5`, suppression de `tailwind.config.js` et `postcss.config.cjs`, passage en configuration CSS-first (`@import "tailwindcss";`, `@theme`, restauration de `cursor: pointer` sur les boutons actifs), migration des utilitaires v3→v4 (`shrink-0`, `shadow-xs`/`shadow-sm`, `rounded-sm`, `backdrop-blur-xs`, `bg-linear-to-*`), relèvement des cibles à `chrome111` / `firefox128` / `safari16.4` et macOS `13.3`, et alignement de la CI et du `Dockerfile` sur Node.js 26 LTS.
- **Mise à jour Tauri 2.13 et dépendances Rust/npm (`src-tauri/Cargo.toml`, `Cargo.lock`, `src-tauri/gen/schemas/*.json`, `package.json`, `package-lock.json`)** : montée de `tauri` (`2.13.1`), `tauri-build` (`2.8.1`), `tauri-plugin-dialog` (`2.9.0`), `serde` (`1.0.230`), `serde_json` (`1.0.157`), `thiserror` (`2.0.24`), `wasm-bindgen` (`0.2.131`) et alignement de `@tauri-apps/api` (`2.13.0`) et `@tauri-apps/cli` (`2.13.1`), avec nettoyage `npm prune`.

### Corrigé
- **Lisibilité du dé évolutif et ordre *Dé évolutif → Initiative → Défense* (`src/components/sheet/CombatDefensesCard.tsx`, `src/components/pdf/PrintableCenterColumn.tsx`)** : rééquilibrage de la grille `CombatDefensesCard` (`minmax(0,1fr) / minmax(0,1fr) / minmax(0,1.25fr)`), affichage complet sans troncature des libellés (`DÉ ÉVOLUTIF`, `INITIATIVE`, `DÉFENSE`), icône `Info` en coin supérieur droit avec popover ancré à `left-0`, et harmonisation de l'ordre `Dé évolutif → Initiative → Défense` dans l'aperçu PDF et l'impression.
- **Pagination A4 en 2 pages sous `WKWebView` macOS (`src/index.css`, `src/components/pdf/{PrintablePage1,PrintableLeftColumn,PrintableCenterColumn}.tsx`, `AGENTS.md`)** : calibrage de `.print-page` en `@media print` de `284mm` à `266mm` pour compenser le facteur d'échelle d'impression `WKWebView` (~5,5 %) sans déborder sur 4 pages, ajout de `min-h-0` sur la grille Page 1 et assouplissement des planchers extensibles (`Portrait` `18mm`, `Rappels`/`Équipement` `16mm`).

## 0.9.14

### Corrigé
- **Cache, déduplication et garde d'hydratation de `useComputedSheet` (`src/hooks/useComputedSheet.ts`, `src/hooks/__tests__/useComputedSheet.test.ts`, `src/App.tsx`, `src/components/sheet/CharacterSheetView.tsx`, `src/components/pdf/PrintableCharacterSheet.tsx`, `AGENTS.md`)** : empreinte mécanique calculée par exclusion (`NON_MECHANICAL_KEYS`, incluant désormais `progressionHistory` et tout futur champ mécanique par défaut) avec normalisation JS ↔ Rust et tri alphabétique des clés ; sélection stricte par clé mécanique (`selectComputedSheetResult`) ; déduplication des promesses en cours (`fetchComputedSheetDeduplicated`) ; propriétaire unique dans `App.tsx` avec garde d'hydratation (`enabled = isHydrated`) ; maintien visuel sans clignotement dans `CharacterSheetView` (auto-clamp strictement basé sur `freshStats`) et aucun fallback obsolète pour l'auto-print PDF. Ajout de 4 tests Vitest dédiés.
- **Déterminisme et résolution `O(1)` des compagnons (`crates/cof2-core/src/engine/companion.rs`)** : remplacement de `rules.profiles.values().find(...)` (ordre `HashMap` non stable) par `resolve_owner_profile` (profil principal, puis secondaire si hybride incluant `optional_paths`, puis index pré-calculé `rules.path_owner_profile`), comptage dédupliqué des voies au rang 5 et ajout de 2 tests unitaires (voie principale, optionnelle, hybride, externe et mise à l'échelle de la *Monture géante*).
- **Sécurité anti-CSRF, typecheck et QA du Data Editor (`tools/data-editor/vite.config.mts`, `tools/data-editor/tsconfig.json`, `tools/data-editor/src/vite-env.d.ts`, `tools/data-editor/src/**`)** : remplacement de `origin.includes(host)` par une validation stricte d'URL (`isAllowedLocalOrigin` sur `http://localhost|127.0.0.1|[::1]:<port>`), rejet `HTTP 403` si `Sec-Fetch-Site` diffère de `same-origin`/`none`, ajout de `vite/client`, correction de `include` (`vite.config.mts`) et élimination de tous les diagnostics Biome (`any`, non-null assertions `!`, `isNaN` global, imports inutilisés, `useExhaustiveDependencies`).
- **Accessibilité (`biome.json`, `src/components/**`, `tools/data-editor/src/components/**`)** : réactivation de **100 % des règles Biome `a11y` recommandées** (dont `noLabelWithoutControl`, `useButtonType`, `useAriaPropsSupportedByRole`), association `useId()` + `htmlFor`/`id` sur tous les champs de formulaire, remplacement des titres de groupes sans contrôle unique par `<span>`, backdrops accessibles (`<button type="button">`) et `aria-labelledby` dans `OptionsModal`, `MagicItemModal` et `WeaponEditorModal`, en-tête bouton `aria-expanded` dans `LevelUpPathCard`, pastilles décoratives `aria-hidden` dans `Navbar` et ajout de `type="button"` sur 59 boutons.

### Ajouté
- **Workflow CI GitHub Actions sur PR et `main` (`.github/workflows/ci.yml`, `package.json`)** : 4 jobs parallèles (`frontend`, `rust-core` avec Clippy strict `-D warnings`, `web-wasm` avec contrôle du budget bundle gzip `index-*.js <= 53 kB`, `data-paths-*.js <= 185 kB`, `*.wasm <= 650 kB` publié dans `$GITHUB_STEP_SUMMARY`, et `rust-tauri`), ainsi que les scripts `format:check`, `format:write`, `lint:data`, `typecheck:data` et `lint` en `--error-on-warnings`.

### Modifié
- **Lazy-loading des modales et onglets secondaires (`src/App.tsx`, `src/components/sheet/CharacterSheetView.tsx`, `src/components/sheet/tabs/{InventoryTab,CombatTab}.tsx`, `crates/cof2-wasm/Cargo.toml`)** : passage en `React.lazy` + `<Suspense>` pour `OptionsModal`, `InventoryTab`, `BioTab`, `MagicItemModal`, `ArmorCustomizerPanel` et `WeaponEditorModal` (chunk d'entrée `index-*.js` réduit de 48,00 kB à 38,29 kB gzip) et documentation explicite de `wasm-opt = false`.
- **Découpage modulaire des 4 principaux monolithes TSX et formatage global (`src/components/sheet/tabs/{MagicItemModal,CombatTab}.tsx`, `src/components/sheet/tabs/{magicItem,combat}/*`, `tools/data-editor/src/components/{ModifiersBuilder,PeopleForm}.tsx`, `tools/data-editor/src/components/{modifiers,people}/*`, `crates/cof2-core/src/engine/creation.rs`)** : découpage en 14 sous-modules focalisés (`MagicItemModal` 998 → 251 L, `CombatTab` 711 → 262 L, `ModifiersBuilder` 1 346 → 508 L, `PeopleForm` 1 087 → 208 L), extraction de `default_starting_paths` dans `creation.rs` (seuil `clippy::too_many_lines`), et passe globale `cargo fmt --all` + Biome Format.

## 0.9.13

### Ajouté
- **Calcul, traçabilité et annotation du dé évolutif (`d4°`) de bout en bout** :
  - **Moteur Rust & règles (`crates/cof2-core/src/{rules,models}.rs`, `crates/cof2-core/src/engine/{scaling_die,bonuses,mod}.rs`, `crates/cof2-core/tests/suite/rules_calculation_test.rs`, `src/data/paths.json`, `src/types/{rules,compendium,character}.ts`, `src/bindings.ts`)** : calcul centralisé du dé évolutif dans `ComputedCharacterSheet.scalingDie` (`ScalingDieInfo` avec `#[serde(default)]`, paliers `1-5: d4` → `15+: d12`, cran max `5: 2d6`, sources actives et prochain palier), ajout de `BonusTarget::ScalingDieStep` activé sur *Voie du Demi-elfe — Rang 3 (Capacité d'apprentissage)* (`+1` cran jusqu'à `2d6`), et drapeau `scalingDieTargetIndexed` sur les 5 capacités indexées sur la cible ou un allié (*Puissance de l'esprit*, *Banquet*, *Coup de foudre*, *Agrandissement*, *Inversion de la gravité*).
  - **Fiche interactive, PDF A4 & montée de niveau (`src/utils/scalingDie.ts`, `src/utils/__tests__/scalingDie.test.ts`, `src/components/shared/ScalingDiceText.tsx`, `src/components/sheet/{CombatDefensesCard,CompanionCard}.tsx`, `src/components/sheet/tabs/{AbilityRankItem,AbilitiesTab,CombatTab,InventoryTab}.tsx`, `src/components/pdf/{PrintableCenterColumn,PrintablePage2,PrintableCharacterSheet}.tsx`, `src/hooks/useLevelUpState.ts`, `src/components/modals/{LevelUpModal,LevelUpPathCard}.tsx`)** : case dédiée *Dé évolutif* alignée avec *Initiative* et *Défense* (popover de traçabilité sur la fiche `50/25/25 %`, bloc compact sur le PDF A4 `22/22/56 %`), composant `ScalingDiceText` (masqué en `d4`, badge inline `[2d8]` à l'écran et `(2d8)` en impression dès `d6+`, multiples résolus directement en `2d6`), encart de changement de palier et prévisualisation live dans `LevelUpModal`.
  - **Documentation (`docs/DATA_MODELS.md`, `AGENTS.md`)** : documentation de `scalingDieStep`, `scalingDieTargetIndexed`, `ComputedCharacterSheet.scalingDie` et du module `engine/scaling_die.rs`.

## 0.9.12

### Corrigé
- **Persistance durcie du déverrouillage *Book Check* (Web & Desktop Tauri)** :
  - **Modèle & stockage atomique (`crates/cof2-core/src/{books.rs,lib.rs}`, `crates/cof2-storage/src/lib.rs`, `crates/cof2-storage/tests/suite/storage_atomic_test.rs`)** : ajout de `UnlockedBooksState` (`merge`, `unlock`, `has_any`) et de `UnlockedBooksStorage` (`MAX_UNLOCKED_BOOKS_FILE_BYTES` = 64 Ko, `write_atomic_with` / `read_checked_bytes_with_limit` factorisés avec `CharacterStorage`) garantissant une fusion monotone sans régression `true` → `false`.
  - **IPC Desktop & parité Web (`src-tauri/src/commands/{books.rs,mod.rs}`, `src-tauri/src/lib.rs`, `src/bindings.ts`, `src/platform/web.ts`)** : sauvegarde immédiate et atomique dans `app_config_dir()/unlocked-books.json` lors de `verify_book_challenge`, ajout de `get_unlocked_books` et `sync_unlocked_books` (migration automatique depuis `localStorage` sur Desktop, fusion monotone côté Web).
  - **Durcissement Frontend (`src/config/sourceBooks.ts`, `src/config/__tests__/sourceBooks.test.ts`, `src/hooks/useAppOptions.ts`, `docs/DATA_MODELS.md`, `docs/SECURITY.md`, `AGENTS.md`)** : suppression de la réécriture automatique à vide de `cof2_unlocked_books` au montage, écriture synchrone monotone dans `unlockBook`, ajout de `mergeUnlockedBooks` et synchronisation temps réel inter-onglets via l'événement `storage` (sans impacter `npm run tauri:dev:unlocked`).

### Ajouté
- **Script de développement `npm run tauri:dev:unlocked` (`package.json`, `src/hooks/useAppOptions.ts`, `src/vite-env.d.ts`, `AGENTS.md`, `docs/SECURITY.md`)** : déverrouillage en mémoire des ouvrages **Atlas** et **Compagnon** pendant `tauri dev` via `VITE_DEV_UNLOCK_BOOKS=true`, sans écrire dans `cof2_unlocked_books` (`localStorage`) et éliminé des builds de production par `import.meta.env.DEV`.

## 0.9.11

### Ajouté
- **Affichage des bonus de dégâts magiques et des objets magiques sur l'aperçu et le PDF (`src/components/sheet/tabs/equipmentLabels.ts`, `src/components/sheet/tabs/CombatTab.tsx`, `src/components/pdf/PrintableCenterColumn.tsx`, `src/components/sheet/tabs/__tests__/equipmentLabels.test.ts`)** :
  - Ajout des helpers `formatWeaponElementalSuffix`, `formatWeaponSecondaryNotes`, `formatArmorCustomizationSummary` et `formatMagicItemForPrint` (couverts par 10 tests unitaires).
  - Affichage du suffixe élémentaire (`+ 1d4° Feu`, etc.) dans les dégâts des armes magiques sur `CombatTab` (aperçu) et dans le tableau `ARMES & ATTAQUES` du PDF, accompagné des propriétés secondaires (`keen`, `bane`, `parrying`, `custom`).
  - Enrichissement de l'encadré `ÉQUIPEMENT & INVENTAIRE` du PDF avec le résumé de personnalisation d'armure/bouclier et la liste complète des `magicItems` (équipés en premier, non équipés marqués `[rangé]`, avec charges, fréquences, sorts de grimoire et quantités), avec ajustement dynamique des lignes pointillées.

### Corrigé
- **Persistance par identifiant et calcul du bonus magique d'armure/bouclier (`crates/cof2-core/src/{models,validation}.rs`, `crates/cof2-core/src/engine/{magic_items,equipment,creation}.rs`, `crates/cof2-core/tests/suite/{magic_equipment,rules_calculation_test}.rs`, `crates/cof2-storage/tests/suite/storage_atomic_test.rs`, `crates/cof2-wasm/src/lib.rs`, `src/bindings.ts`, `src/hooks/useComputedSheet.ts`, `src/components/sheet/CombatDefensesCard.tsx`, `src/components/sheet/tabs/{ArmorCustomizerPanel,CombatTab}.tsx`, `docs/DATA_MODELS.md`)** :
  - Ajout de `armorCustomizations` (`HashMap<String, ArmorCustomization>`) afin de conserver les personnalisations d'armure/bouclier lors des changements dans les listes déroulantes, avec boutons explicites *Réinitialiser / Annuler / Enregistrer* dans `ArmorCustomizerPanel`.
  - Mise en évidence violette de `+ Magie(+X)` et `+ Parade(+Y)` dans `CombatDefensesCard` et reconstruction du binaire WASM (`src/platform/wasm-pkg/`) afin que le bonus magique d'armure s'applique correctement à la Défense en mode Web.

## 0.9.10

### Ajouté
- **Personnalisation d'équipement et objets magiques LDB / Compagnon (hors Durium)** :
  - **Modèles & moteur Rust (`crates/cof2-core/src/{models,rules,books,validation}.rs`, `crates/cof2-core/src/engine/{magic_items,mod,stats,combat,resources,equipment,creation,progression,wizard}.rs`, `crates/cof2-core/tests/suite/magic_equipment.rs`)** :
    - Tiers exclusifs (`standard` / `quality` / `magic`) sur armes et armures (`standard` / `magic` sur boucliers), prise en main polyvalente (`wieldMode`), bonus de qualité (`+1 ATQ` ou `+1 DM` arme, `-1` malus armure), bonus magiques et propriétés LDB doublables (*Affûtée*, *Élément*, *Fléau*, *Parade*, *Action libre*, *Défense RD 2 / Défense sup. RD 4* exclusives, *Mobile*, *Natation*, *Ombre*, *Protection*, *Résistance à la magie*, *Résistance [substance] X*, libre).
    - Gestion des 9 catégories d'objets magiques (`MagicItem` : *Défense* avec `replacesArmorDef`, *Puissance carac.*, *Puissance ressource PV/DR/PC/PM*, *Sceptre*, *Compétence*, *Pouvoir*, *Baguette*, *Grimoire*, *Consommable*) avec calcul automatique du niveau de magie, de la valeur estimée (`po`/`pa`) et des plafonds LDB (niveaux 1–20).
    - Moteur de non-cumul `top-k` (`1` en *Classique / Low Fantasy*, `2` en *High Fantasy*), cumul des bonus indirects (stats magiques intégrées dans `magicBonusStats`), exception officielle *Parade*, règles armes à distance / projectiles (qualité & magie + portée bonifiée), réduction d'encombrement armure même supplantée, option LDB *RD critiques bouclier/armure*, alertes d'emplacements (max 2 anneaux, conflit anneaux + mains) et de propriétés, et **Brûlepeste en bandeau d'alerte + note situationnelle uniquement** (attaques inchangées).
    - Ajout de `Coins.pp` (pièces de platine), désérialisation rétrocompatible dans `validation.rs`, champs `price` / `two_handed_damage` sur `ArmorStatic` / `WeaponStatic` et détection `Atlas` dans `books::detect_required_books` pour `high_fantasy` / `low_fantasy`.
  - **Catalogue, bindings & options (`src/data/equipment.json`, `src/types/{compendium,character}.ts`, `src/engine/compendium/data.ts`, `src/bindings.ts`, `src/config/sourceBooks.ts`, `src/hooks/{useAppOptions,useComputedSheet}.ts`, `src/utils/weaponFactory.ts`, `src/components/modals/OptionsModal.tsx`, `src/App.tsx`)** :
    - Ajout du catalogue `adventurerGear` (13 articles de matériel d'aventurier + 6 montures/véhicules LDB).
    - Régénération de `src/bindings.ts` via `--export-bindings` et mise à jour du fingerprint `useComputedSheet` (`equippedArmorCustom`, `equippedShieldCustom`, `magicItems`, `magicRules`).
    - Ajout dans *Options* des règles LDB (`baseRules` : `shieldOverflowCritRd`, `brulepeste`, `brulepesteThresholdOverride`) et du cadre de magie Atlas (`atlasRules.magicSetting` verrouillé derrière *Atlas*).
  - **Interface Fiche & Export PDF A4 (`src/components/sheet/{CharacterSheetView,CharacteristicsCard,CombatDefensesCard}.tsx`, `src/components/sheet/tabs/{CombatTab,InventoryTab,ArmorCustomizerPanel,WeaponEditorModal,MagicSummaryBanner,MagicItemModal,equipmentLabels}.tsx|.ts`, `src/components/pdf/{PrintableCharacterSheet,PrintableCenterColumn}.tsx`)** :
    - Édition d'armure/bouclier (`ArmorCustomizerPanel`) et d'armes (`WeaponEditorModal`) dans *Armes & Armures*.
    - Bourse 4 colonnes (`pp`, `po`, `pa`, `pc`), bandeau `MagicSummaryBanner`, liste d'objets magiques avec compteurs charges/utilisations/quantités, modale `MagicItemModal` (avec sélecteur exclusif *Défense RD 2 / Sup. RD 4*) et ajout rapide catalogue LDB dans *Équipement & Bourse*.
    - Affichage des bonus magiques / *Parade* / sceptre / alerte Brûlepeste dans les cartes de la fiche et adaptation de la page 1 imprimable A4.
  - **Tests (`crates/cof2-core/tests/suite/magic_equipment.rs`, `src/config/__tests__/sourceBooks.test.ts`, `src/hooks/__tests__/useComputedSheet.test.ts`)** : couverture des calculs de magie, non-cumuls, projectiles, emplacements, Brûlepeste, migration rétrocompatible, options LDB/Atlas et empreinte mécanique.

### Modifié
- **Suppression du bouton de reverrouillage manuel des ouvrages (`src/components/modals/OptionsModal.tsx`, `src/hooks/useAppOptions.ts`, `src/App.tsx`)** : retrait du cadenas de reverrouillage et du callback `lockBook` afin d'éviter toute perte accidentelle du déverrouillage *Book Check* (le bouton « Tout désactiver » reste disponible pour désactiver temporairement les règles d'Atlas ou de Compagnon).

## 0.9.9

### Ajouté
- **Verrouillage des extensions Atlas & Compagnon par « Book Check » et mode lecture seule** :
  - **Moteur Rust (`crates/cof2-core/src/{books.rs,books/sha256.rs,rules.rs,models.rs,engine/mod.rs,lib.rs}`, `crates/cof2-core/tests/suite/books_test.rs`)** : implémentation SHA-256 FIPS 180-4 autonome sans dépendance externe, 10 défis salés par ouvrage (`atlas` / `compagnon`) sans aucune réponse en clair dans le dépôt ni les binaires, normalisation tolérante (casse, accents, ligatures `œ`/`æ`, ponctuation/espaces), vérification stricte `verify_book_challenge` (2 questions distinctes requises du même ouvrage) et détection `detect_required_books` exposée sur `ComputedCharacterSheet.requiredBooks` (avec désérialisation de `source` sur `PeopleStatic` et `ProfileStatic`, sans faux positif sur `voie-du-mage`).
  - **Parité IPC Desktop & WebAssembly (`src-tauri/src/commands/books.rs`, `src-tauri/src/{commands/mod.rs,lib.rs}`, `src/bindings.ts`, `crates/cof2-wasm/src/{books.rs,lib.rs}`, `src/platform/{cof2-wasm.d.ts,web.ts}`)** : exposition des commandes `get_book_challenge_questions` et `verify_book_challenge` sur Tauri et `cof2-wasm`, régénération de `src/bindings.ts` et test `book_challenge_round_trip`.
  - **Options & Déverrouillage UI (`src/config/sourceBooks.ts`, `src/config/__tests__/sourceBooks.test.ts`, `src/hooks/useAppOptions.ts`, `src/components/modals/{BookUnlockPanel.tsx,OptionsModal.tsx}`)** : persistance `cof2_unlocked_books` en `localStorage`, neutralisation des options tant que l'ouvrage est verrouillé, tirage aléatoire de 2 questions avec bouton « Changer de questions », erreurs inline par champ et reverrouillage manuel par ouvrage.
  - **Mode lecture seule intégral sur fiches verrouillées (`src/App.tsx`, `src/components/Navbar.tsx`, `src/components/sheet/CharacterSheetView.tsx`, `src/components/wizard/CharacterWizard.tsx`)** : blocage complet des modifications (ressources, auto-clamp, undo/redo, assistant, montée de niveau) pour toute fiche `.cof2` utilisant un ouvrage verrouillé, avec bandeau `no-print` menant directement au déverrouillage. La consultation et l'impression PDF restent pleinement accessibles.
- **Publication Docker GHCR multi-arch & cross-build natif (`Dockerfile`, `.github/workflows/docker-web.yml`, `deploy/docker-compose.yml`, `README.md`, `.agents/skills/cof2-web-deploy/SKILL.md`)** :
  - Ajout de `--platform=$BUILDPLATFORM` sur les stages `wasm-builder` et `web-builder` de `Dockerfile` (compilation native rapide sur Apple Silicon, seul le stage Nginx final ciblant `$TARGETPLATFORM`).
  - Ajout du workflow GitHub Actions `.github/workflows/docker-web.yml` construisant et publiant `ghcr.io/trollinou/cof2-web` (`linux/amd64,linux/arm64`, cache GHA) sur `push main`, tags `v*` et `workflow_dispatch`.
  - Référencement de `image: ghcr.io/trollinou/cof2-web:latest` dans `deploy/docker-compose.yml` pour permettre le déploiement sans compilation (`docker compose pull && docker compose up -d`).
- **Double cible Desktop Tauri + Web statique WebAssembly (Docker / Caddy / Debian Trixie)** :
  - **Nouveau crate `crates/cof2-wasm`** (`wasm-bindgen`, `cdylib`/`rlib`) exposant les 23 commandes métier pures de `cof2-core` avec des enveloppes JSON strictement alignées sur `Result<T, IpcError>` (limite 10 Mo, retrait BOM UTF-8, zéro `.unwrap()` en production, tests unitaires natifs) et `sync_clock(now_ms: f64)`.
  - **Horloge UTC compatible `wasm32` (`crates/cof2-core/src/engine/creation.rs`, `crates/cof2-core/src/lib.rs`, `crates/cof2-wasm/src/lib.rs`, `src/platform/web.ts`, `src/platform/cof2-wasm.d.ts`)** : conservation de `SystemTime::now()` hors `wasm32`, et remplacement sous `wasm32` par une horloge atomique synchronisée via `Date.now()` (`set_wasm_clock_millis` / `sync_clock`) afin d'éviter le panic `unreachable` au démarrage WebAssembly.
  - **Couche d'abstraction Frontend (`src/platform/`)** : sélection à la compilation Vite via l'alias `@platform` (`VITE_TARGET=tauri|web`) entre `tauri.ts` (Desktop inchangé, `src/bindings.ts` intact) et `web.ts` + `webFileIo.ts` (chargement paresseux du `.wasm`, export `Blob`, import `<input type="file">` borné à 10 Mo avec gestion d'annulation, `window.print()`).
  - **CSP conditionnelle Web WASM (`vite.config.mts`)** : ajout du plugin `cof2-web-wasm-csp` (`transformIndexHtml`) autorisant `'wasm-unsafe-eval'` uniquement sur `VITE_TARGET=web` (`dist-web/index.html`) tout en préservant `script-src 'self'` strict sur la cible Desktop (`dist/index.html`).
  - **Robustesse `localStorage` (`src/hooks/useAppLifecycle.ts`)** : nettoyage automatique des entrées corrompues à l'hydratation et flush immédiat sur `pagehide` / `visibilitychange`.
  - **Packaging Docker & Caddy** : ajout de `.dockerignore`, `Dockerfile` multi-stage (`rust:1-slim` + `node:22-slim` + `nginxinc/nginx-unprivileged:1-alpine`), `deploy/nginx.conf` (MIME `application/wasm` via `mime.types`, gzip, cache immuable, CSP avec `'wasm-unsafe-eval'`), `deploy/docker-compose.yml` durci (`read_only`, `cap_drop: ALL`, `no-new-privileges`) et `deploy/Caddyfile.example`.
  - **Tests & Configuration** : ajout de `src/platform/webFileIo.test.ts`, scripts npm `build:wasm` / `dev:web` / `build:web` / `build:web:bundle` / `preview:web`, mise à jour de `vite.config.mts`, `tsconfig.json`, `biome.json`, `.gitignore`, `AGENTS.md`, `docs/SECURITY.md` et `README.md`.
- **Filtrage par caractéristiques dans l'assistant de création (Étapes 1 & 2)** :
  - **Peuples (`Step1Peoples.tsx`, `WizardStatFilterBar.tsx`, `wizardHelpers.ts`, `useWizardState.ts`, `CharacterWizard.tsx`)** : ajout d'une barre de puces cliquables à cycle tri-état (`neutre` → `+bonus` → `-malus` → `neutre`) et prise en charge dans la recherche texte des modificateurs fixes et au choix (`+FOR`, `-INT`, `−FOR`, `+choix`, `-choix`, codes nus `AGI` ou multi-critères `"+AGI -FOR"` sans faux positifs sur les descriptions).
  - **Profils (`Step2Profiles.tsx`, `WizardStatFilterBar.tsx`, `wizardHelpers.ts`)** : ajout d'une barre de puces multi-sélection sur les caractéristiques clés (`primaryStats`) et prise en charge des jetons `+CARAC` ou codes nus dans la barre de recherche.
  - **Tests unitaires (`src/hooks/wizard/__tests__/wizardHelpers.test.ts`)** : couverture de `peopleHasStatModifier`, `filterPeoplesList` et `filterProfilesList`.

### Corrigé
- **Pagination A4 `@media print` et densité Page 2 (`src/index.css`, `src/components/pdf/PrintablePage1.tsx`, `src/components/pdf/PrintablePage2.tsx`, `src/components/pdf/PrintableCharacterSheet.tsx`)** :
  - Neutralisation des conteneurs `flex` à l'impression (`display: block`, `overflow: visible`), `@page { size: A4 portrait; margin: 5mm; }`, `.print-page` cadrée à `max-width: 199mm; height: 284mm;` avec saut de page placé uniquement entre la page 1 et la page 2 (`.print-page + .print-page`).
  - Passages des cadres externes de Page 1/Page 2 en `h-full max-h-full` et de la grille 3×2 en `flex-1 min-h-0`, resserrement typographique des rangs de Page 2 (`justify-start`, `text-[6.5px] leading-[1.12]`, encart compagnon `text-[6px] leading-[1.08]`) et ajout d'une astuce Safari dans le bandeau `.no-print` pour les imprimantes physiques à marges fixes.

## 0.9.8

### Ajouté
- **Skill workspace QA & traçabilité (`cof2-qa-trace-commit`) et garde-fous `AGENTS.md`** :
  - Création de `.agents/skills/cof2-qa-trace-commit/SKILL.md` formalisant la procédure complète de validation QA (`cargo test --workspace`, `cargo clippy` strict, `npm test`, `npm run lint`, `npm run build`), synchronisation conditionnelle de `src/bindings.ts`, mise à jour documentaire et commit local Conventional Commits.
  - Ajout dans `AGENTS.md` de la section 3A.5 (*Déterminisme, Version Unique & Garde-fous Performance* : constante `APP_VERSION`, index déterministes `RulesDatabase`, chemins légers vs `compute_sheet`, contrat rollback `previousHalfHpPending`) et de la commande `cargo clippy -p cof2-core --lib` stricte (0 warning) en section 4.
- **Règle optionnelle « Voies d'historique » (Atlas d'Osgild) & Malus d'armure officiel** :
  - **Configuration & Compendium (`src/config/sourceBooks.ts`, `src/data/paths.json`)** : ajout de l'option `atlasRules.historicalPaths` dans *Options > Atlas* et intégration des **17 voies d'historique** de l'Atlas (9 voies d'origine géographique `historical_geo` : *Cités, Campagnes, Montagnes, Côtes, Forêts, Terres sauvages, Nomade, Monde souterrain, Grand froid* ; 8 voies professionnelles `historical_pro` : *Homme d'armes, Érudit, Expert, Courtisan, Nanti, Homme du peuple, Miséreux, Solitaire*), portant le compendium à **231 voies** (132 Base, 77 Compagnon, 22 Atlas).
  - **Moteur Rust (`crates/cof2-core`) & Bindings (`src/bindings.ts`)** :
    - Mode strict création niveau 1 (1 voie de peuple ou remplacement + 1 origine géographique + 1 voie professionnelle + 1 voie de profil ; hybridation désactivée au niveau 1 et disponible dès le niveau 2 ; plafond global de 6 voies hors peuple).
    - Coût fixe de **1 PC par rang** sur les voies d'historique sans plafond de rang par niveau (y compris avec l'option *Âge de départ variable*), calcul des PV à la montée de niveau (`4 PV` si 100 % historique ou moyenne avec la famille de l'autre capacité + arrondi alterné tracé via `half_hp_pending`), et blocage de l'ouverture de nouvelles voies d'historique après le niveau 1.
    - Adaptations raciales : *Humain* (bonus unique `+5` métier/passe-temps via `historicalTradeBonus`), *Elfe sylvain* (*Cités* et *Campagnes* interdites, *Lumière des étoiles* adaptée en `+5` survie sur le terrain d'origine, alias cosmétique *Elfe sauvage* via `wildElfAlias`), y compris pour le *Demi-elfe*.
    - Automatisation complète des capacités historiques : *Formation martiale* (maîtrise des armes respectant la limite morphologique des petits peuples ou `+3` anti-désarmement), *Campagnes* R3/R4 (`+1 ATQ` sur le tag `"outil"`, réduction de moitié du malus d'armure), *Érudit* (`+1` langue/rang, alphabétisation, 2 domaines distincts, compagnon *Novice*), *Expert* (métier, talent spécial R3 avec rollback via `path_rank_choices`, choix de caractéristique R5), *Courtisan* R5 (`grantExternalAbility` avec `allowedFamilies: ["Aventuriers"]` et rollback via `external_ability_choices`), *Nanti* R4 (compagnon *Garde du corps*), *Homme du peuple* R1 (`+1 DR` au rang 4), *Miséreux* R2/R4 (`+3 Init`, `+3 PV`), et *Bonus communautaire* (`+3` tests sociaux).
    - **Malus d'armure officiel** : calcul de `baseArmorPenalty` (DEF de l'armure équipée) et `armorPenalty` (réduit par *Seconde peau* et divisé par 2 arrondi à l'inférieur par *Campagnes R4*, sans altérer `maxAgi` ni les pénalités de lancement de sorts).
  - **Interface React 19 & Tests** : intégration dans l'assistant de création (`Step3Profiles`, `Step5HistoricalSection`, `Step5RacialSection`, `AgeBonusCapabilitiesPanel`), `LevelUpModal`, la fiche interactive (`CombatTab`, `AbilitiesTab`), l'export PDF A4 (`PrintableCenterColumn`, `PrintablePage2`), et ajout des tests (`historical_paths_test.rs`, `sourceBooks.test.ts`, `compendium.test.ts`).

- **Prêtre généraliste / spécialiste & registre complet des 52 divinités (`src/data/deities.json`, `src/data/equipment.json`, `src/data/paths.json`, `src/config/sourceBooks.ts`, `crates/cof2-core/`, `src/bindings.ts`, `src/engine/compendium.ts`, `src/components/`)** :
  - Création de `src/data/deities.json` regroupant les **52 divinités** (31 protectrices/neutres du Livre de Base + 21 maléfiques/discrètes de l'Atlas avec domaine, symbole, arme sacrée, `domainPathId` Compagnon et `divineAbility`).
  - Ajout d'une 4e règle optionnelle Atlas dédiée `evilDeities` (*« Divinités maléfiques ou discrètes »*) dans `src/config/sourceBooks.ts` et `OptionsModal.tsx`.
  - Implémentation de la règle officielle **Prêtre généraliste / spécialiste** : articulation automatique entre *Voie de Domaine* (Compagnon actif sur les divinités avec domaine) et *Capacité divine* (conservation de la Voie de peuple + maîtrise de l'arme sacrée + substitution d'une capacité de voie de profil, obligatoire à la création pour un rang 1 et en priorité stricte sur le premier rang `R` acquis sur une voie de profil en montée de niveau ou via Âge variable, réversible au rollback).
  - Ajout du champ rétrocompatible `divineAbilityReplacedPathId` sur `CharacterRecord` et `LevelProgressionStep`, substitution mécanique complète dans `compute_sheet` (`stats.rs`, `resources.rs`, `grants.rs`, `companion.rs`, `combat.rs`, `progression.rs`, `wizard.rs`) et affichage dans le Wizard (`PriestSpecialistPanel.tsx`, `WizardProfilePathCard.tsx`, `AgeBonusCapabilitiesPanel.tsx`), la montée de niveau (`useLevelUpState.ts`, `LevelUpPathCard.tsx`), la fiche (`BioTab.tsx`, `AbilitiesTab.tsx`, `AbilityRankItem.tsx`) et l'export PDF (`PrintablePage2.tsx`).
  - Ajout des 6 armes sacrées manquantes dans `src/data/equipment.json` (`gourdin`, `fleau`, `fleau-deux-mains`, `faux`, `masse-deux-mains`, et `stylet` avec `damageStat: null` sans FOR aux DM selon `BASE - Armes.md`) et alignement de `sacredWeaponIds` dans `src/data/paths.json` (Basile le Gourmand, Céres, Morn).
- **Exclusion mutuelle Voie des soins ↔ Voie de la corruption & filtrage Atlas en montée de niveau (`crates/cof2-core/src/engine/{paths,creation,wizard,progression}.rs`, `src/engine/compendium.ts`, `Step5Paths.tsx`, `WizardProfilePathCard.tsx`, `AgeBonusCapabilitiesPanel.tsx`, `App.tsx`, `useLevelUpState.ts`, `LevelUpModal.tsx`, `LevelUpPathCard.tsx`)** :
  - Verrouillage strict de l'exclusion mutuelle `voie-des-soins` ↔ `voie-de-la-corruption` dans le moteur Rust (bascule wizard, validation étape 4, montée de niveau) et grisé/verrouillage explicite dans l'interface (Wizard, Âge variable, Montée de niveau et Hybrides), sans restreindre les autres voies.
  - Respect de l'option Atlas `optionalPaths` dans la modale de montée de niveau (`LevelUpModal`) tout en préservant les voies optionnelles déjà acquises sur la fiche.
- **Tests automatisés** : ajout de `test_priest_soins_and_corruption_mutual_exclusion`, `test_deities_database_integrity_and_stylet_no_str_damage` et `test_priest_specialist_divine_ability_creation_levelup_and_rollback` dans `crates/cof2-core/tests/suite/migrated_rules_test.rs`, création de `src/engine/__tests__/compendium.test.ts` et mise à jour de `src/config/__tests__/sourceBooks.test.ts`.
- **Traçabilité de la source des voies & édition des voies optionnelles (`src/types/{rules,compendium}.ts`, `crates/cof2-core/src/rules.rs`, `src/data/paths.json`, `tools/data-editor/`, `docs/DATA_MODELS.md`)** :
  - Ajout du type `PathSource = BookSource | 'atlas'` (`'base' | 'compagnon' | 'atlas'`) sur `PathData` et `pub source: Option<String>` sur `PathStatic` côté Rust.
  - Renseignement explicite du champ `"source"` sur les 214 voies de `src/data/paths.json` : **132 `base`** (dont `voie-du-mage` et les 54 voies de prestige du Livre de Base), **77 `compagnon`** (17 peuples du Compagnon + `voie-du-demi-elfe`, 25 voies des 5 profils du Compagnon, 32 voies de domaine divin `voie-du-domaine-*` et les 2 voies de prestige `voie-de-l-entite` / `voie-des-mutations`) et **5 `atlas`** (`voie-des-arcanes-exhumes`, `voie-des-arcanes-oublies`, `voie-des-arcanes-perdus`, `voie-des-arcanes-obscurs`, `voie-de-la-corruption`).
  - Intégration dans le Data Editor : badge d'ouvrage source et sélecteur **Ouvrage Source** dans `PathForm.tsx`, affichage et filtrage par source (`atlas`, `compagnon`, `base`, `prestige`) dans la barre latérale (`App.tsx`), et section dédiée **Voies Optionnelles (Atlas / Variantes)** pour consulter/éditer `optionalPaths` dans `ProfileForm.tsx`.
- **Affichage de la tranche d'âge & répercussions (`HeroBanner.tsx`, `CharacteristicsCard.tsx`, `BioTab.tsx`, `Step7Summary.tsx`, `PrintableLeftColumn.tsx`, `ageCategories.ts`, `crates/cof2-core/src/engine/age.rs`)** :
  - Affichage systématique de la tranche d'âge (`Très jeune`, `Jeune`, `Mûr`, `Vénérable`) et de ses répercussions lorsque l'option Atlas est utilisée (rien en mode standard) sur le Bilan Étape 7, l'en-tête `HeroBanner.tsx`, l'onglet `BioTab.tsx`, le détail `Âge` de `CharacteristicsCard.tsx` (info-bulle et pied de carte) et la fiche PDF A4 (`<âge> (<Tranche>)`).
- **Enrichissement et renommage de « RAPPELS & MODIFICATEURS » (`crates/cof2-core/src/{rules.rs, engine/combat.rs, engine/mod.rs}`, `AbilitiesTab.tsx`, `PrintableCenterColumn.tsx`)** :
  - Renommage de la zone `RAPPELS TACTIQUES` en `RAPPELS & MODIFICATEURS` (PDF, avec nombre de lignes pointillées adaptatif) et `Rappels & Modificateurs actifs` (Fiche interactive).
  - Enrichissement de `situational_notes` côté Rust avec les répercussions d'âge non neutres, les contraintes morphologiques du peuple (`equipmentRules.summary` lorsqu'aucun `sizeNotes` n'est déjà défini), les substitutions de caractéristiques actives, le critique étendu et les modificateurs d'armes notés, le malus de magie en armure sur les sorts acquis, la note d'alphabétisation (`INT`) et la divinité choisie (`Nom (Domaine) • Arme • Symbole`), couverts par `test_enriched_situational_notes_all_sources`.
- **Règle optionnelle « Âge de départ variable » (Atlas) (`crates/cof2-core/`, `src/bindings.ts`, `src/config/sourceBooks.ts`, `src/utils/ageCategories.ts`, `src/components/wizard/steps/`)** :
  - Activation individuelle via la case `variableStartingAge` dans *Options > Atlas & Règles Optionnelles* (désactivée par défaut).
  - Ajout des champs optionnels rétrocompatibles `startingAgeCategory` (`tres_jeune | jeune | mur | venerable`) et `veryYoungBonus` (`pc | dr`) sur `CharacterRecord`, ainsi que `ageBonusStats`, `ageBonusPc` et `ageBonusDr` sur `ComputedCharacterSheet`.
  - Application dans `cof2-core` (`engine/age.rs`, `stats.rs`, `resources.rs`, `progression.rs`, `creation.rs`, `wizard.rs`) : *Très jeune* (`-1 INT`, `+1 PC` ou `+1 DR`), *Jeune* (neutre), *Mûr* (`+2 pts capacité` rang 2 max, `-1 AGI`), *Vénérable* (`+4 pts capacité` rang 3 max, `-1 AGI`, `-1 CON`), cumulables avec le rang 2 gratuit des Mages tout en conservant l'accès aux nouveaux rangs 3 verrouillé jusqu'au niveau 3 lors des montées de niveau.
  - Calcul de tranches d'âge disjointes sans chevauchement depuis `startingAge` et `lifeExpectancy` (`⅓` / `⅔`, bornées par l'espérance de vie) et contrôle bloquant à l'Étape 6 en mode variable comme en mode standard (`Step2Identity.tsx`, `wizard.rs`).
  - Intégration dans l'Assistant : sélecteur de catégorie et choix `+1 PC / +1 DR` à l'Étape 1 (`Step1VariableAgeSelector.tsx`), rappel des malus à l'Étape 3 (`Step4Stats.tsx`), panneau d'allocation des points bonus à l'Étape 4 (`AgeBonusCapabilitiesPanel.tsx`, `MageBonusRank2Panel.tsx`, `Step5Paths.tsx`) avec ouverture de voies supplémentaires du profil, et synchronisation à l'Étape 6 (`Step2Identity.tsx`).
- **Ajout automatique des unités sur les mensurations (`src/utils/measurements.ts`, `Step2Identity.tsx`, `BioTab.tsx`, `Step7Summary.tsx`, `PrintableLeftColumn.tsx`)** :
  - Formatage automatique à la sortie de champ (`onBlur`) et filet de sécurité à l'affichage (Bilan Étape 7 et PDF A4) pour l'âge (`an`/`ans`), le poids (`kg`/`g`), et la taille (`cm` pour les valeurs `< 1 m` ou entiers `> 3` adaptés aux petits peuples comme Fée/Lutin/Gnome, `m` pour `1–3 m` et notation `1m75`).
- **Tests automatisés** : ajout de `test_variable_starting_age_modifiers_and_resources`, `test_variable_starting_age_wizard_validation_and_progression` et `test_age_bounds_and_step6_age_validation` dans `crates/cof2-core/tests/suite/rules_calculation_test.rs`, ainsi que `src/utils/__tests__/ageCategories.test.ts` et `src/utils/__tests__/measurements.test.ts`.
- **Fenêtre globale « Options & Extensions » (`src/config/sourceBooks.ts`, `src/hooks/useAppOptions.ts`, `src/components/modals/OptionsModal.tsx`, `src/App.tsx`, `src/components/Navbar.tsx`, `src-tauri/src/lib.rs`)** :
  - Persistance globale dans `localStorage` (`cof2_app_options`), initialisée sur le **Livre de Base uniquement** au premier lancement.
  - Section **Extensions** : *Livre de Base (COF2)* toujours actif + interrupteur *Compagnon* contrôlant les 17 peuples du Compagnon, les 5 profils du Compagnon (y compris dans les menus d'hybridation), la 4e voie culturelle du Demi-elfe (`voie-du-demi-elfe`) et la *Voie de Domaine* du Prêtre (le mode *Profil Hybride* reste toujours disponible).
  - Section **Atlas & Règles Optionnelles** : activation individuelle par règle (`pointBuy` pour la *Méthode par achat* à l'Étape 3, `optionalPaths` pour les *Voies supplémentaires de profil* à l'Étape 4).
  - Trois points d'accès : bouton engrenage dans `Navbar.tsx`, pilule cliquable `Sources` dans l'en-tête de `CharacterWizard.tsx`, et entrée native `Fichier > Options` (`CmdOrCtrl+,`) dans le menu Tauri (`src-tauri/src/lib.rs`).
  - Conservation non destructive des fiches existantes : si un personnage chargé utilise un élément d'une extension ou règle désactivée, sa sélection reste intacte avec un bandeau d'avertissement discret permettant d'ouvrir *Options*.
  - Tests unitaires associés dans `src/config/__tests__/sourceBooks.test.ts`.
- **Badges unifiés & parité Data Editor (`src/components/shared/SourceBadge.tsx`, `tools/data-editor/`)** :
  - Affichage du badge ambre `Compagnon` sur les peuples, profils et options du Compagnon (et suffixe `[Compagnon]` dans les sélecteurs `<select>` d'hybridation de `Step3Profiles.tsx` et `LevelUpHybridSection.tsx`), badge bleu ciel `Atlas` sur les règles Atlas, et **aucun badge** sur les éléments du Livre de Base.
  - Ajout du sélecteur `Ouvrage Source` (`base` / `compagnon`) dans `tools/data-editor/src/components/ProfileForm.tsx` et indicateur `• Compagnon` dans la barre latérale (`tools/data-editor/src/App.tsx`).

### Modifié

- **Optimisation, durcissement et séparation du packaging Tauri v2 (`src-tauri/`, `AGENTS.md`, `docs/SECURITY.md`)** :
  - **Packaging macOS / Windows & build (`src-tauri/tauri.conf.json`, `src-tauri/tauri.windows.conf.json`, `src-tauri/Cargo.toml`)** : passage de `productName` en apostrophe ASCII (`"Le Grimoire d'Osgild"`), ajout de `mainBinaryName: "cof2-desktop"`, suppression de `"version"` en dur (héritée du workspace Cargo), ajout de `category: "Game"` et `macOS.minimumSystemVersion: "11.0"`, création de la surcharge `tauri.windows.conf.json` (`productName: "Le Grimoire Osgild"`, cible unique `nsis` évitant le cassage des macros NSIS), et réduction de `[lib] crate-type` à `["rlib"]`.
  - **Sécurité CSP, capacités & validation IPC (`src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`, `src-tauri/src/commands/`)** : ajout de `base-uri 'none'; form-action 'none'; frame-ancestors 'none';` à la CSP, remplacement de `core:default` par les permissions minimales (`core:event:allow-listen`, `core:event:allow-unlisten`, `core:webview:allow-print`), plafonnement de `validate_character` à `MAX_CHARACTER_FILE_BYTES`, et durcissement cross-platform de `sanitize_default_filename` (séparateurs `/` et `\`, caractères interdits/de contrôle, noms réservés Windows, extension `.cof2`/`.json`).
  - **Concurrence, bindings & découpage modulaire (`src-tauri/src/{commands/,lib.rs,main.rs}`)** : partage de `RulesDatabase::global()` (`&'static RulesDatabase`) dans `AppState`, exécution complète de `load_character_file` (dialogue + I/O + migration + `compute_sheet`) dans un unique `spawn_blocking`, paramètres `&str` sur les commandes synchrones, découpage de `commands.rs` en `commands/{mod,wizard,progression,io}.rs`, génération des bindings en mémoire (`export_str`) ancrée sur `CARGO_MANIFEST_DIR` avec `--export-bindings` actif en release, journalisation des erreurs `emit_to`, conversion du test `export_typescript_bindings` en vérification lecture seule et ajout des tests unitaires (`validate_character_rejects_oversized_payload`, `sanitize_default_filename`).

- **Optimisation, fiabilisation et découpage modulaire du frontend React (`src/`, `biome.json`)** :
  - **Cache IPC LRU & empreinte mécanique (`src/hooks/useComputedSheet.ts`, `src/engine/rustBridge.ts`, `src/utils/fileBridge.ts`)** : ajout d'un cache LRU partagé (`MAX_COMPUTED_CACHE = 8`) et de `seedComputedSheetCache` alimenté directement par `loadCharacterFile`, `applyLevelUpAsync` et `rollbackLevelAsync`, dépendances explicites dans `useMemo` (ignorant les champs narratifs) et garde d'identité `activeStats.record.id === character.id`.
  - **Suivi `isDirty` en $O(1)$ (`src/utils/useCharacterHistory.ts`, `src/App.tsx`)** : remplacement de la comparaison par `JSON.stringify` (`serializeComparable`) par `savedPresent` + action `MARK_SAVED`, correction du plafond exact de 30 entrées (`slice(-(MAX_HISTORY - 1))`) et extension du filtre clavier (`SELECT`, `contentEditable`).
  - **Compendium & hot paths (`src/engine/compendium/`, `AbilitiesTab.tsx`, `CharacterSheetView.tsx`, `useWizardState.ts`, `src/utils/weaponFactory.ts`)** : précalculs `O(1)` (`DOMAIN_PATHS`, `PROTECTIVE_DEITIES`, `EVIL_DEITIES`, `PATH_RANKS_MAP`, `Set` dans `getMageCreationRank2Ability`, lookup unique dans `isHistoricalPath`, paramètre `precomputedDivineInfo` dans `getEffectivePathRank`, suppression du code mort `createEmptyStatRecord`), `acquiredSet` dans `AbilitiesTab.tsx`, rendu conditionnel de l'onglet actif dans `CharacterSheetView.tsx`, validation wizard debouncée (`80 ms`), factorisation de `createWeaponInstance` (`crypto.randomUUID()`) et de `formatIpcError` dans `rustBridge.ts`.
  - **Découpage modulaire (< 400 lignes) & réalignement Wizard** : scission de `src/engine/compendium.ts` en `compendium/{data,historical,profiles,deities}.ts` (avec barrel rétrocompatible), extraction de `hooks/levelUp/{useLevelUpContext,useLevelUpLanguages,levelUpHelpers}.ts`, `hooks/wizard/{useWizardValidation,wizardHelpers}.ts`, `hooks/{useAppLifecycle,useToast}.ts`, et renommage des étapes du Wizard (`Step2Profiles` à `Step6Identity`) pour correspondre à l'ordre réel du parcours.
  - **Migration Biome & tests (`biome.json`, `src/**/__tests__/`)** : migration vers `"preset": "recommended"` (override `noImportantStyles` ciblé sur `src/index.css` pour `@media print`) atteignant **0 erreur / 0 avertissement** sur 93 fichiers, et ajout de 7 tests unitaires (`useComputedSheet.test.ts`, `useCharacterHistory.test.ts`, `compendium.test.ts` — 41 tests Vitest au total).

- **Tri alphabétique français des peuples et des profils (`src/engine/compendium.ts`, `src/engine/__tests__/compendium.test.ts`)** :
  - Tri dynamique de `PEOPLES` et `PROFILES` au chargement via `localeCompare('fr', { sensitivity: 'base' })`, indépendamment de l'ouvrage d'origine (`base` / `compagnon`) et de la famille, appliqué à tous les sélecteurs de l'application (`Step1Peoples`, `Step3Profiles`, hybridation, `ExternalAbilitySelector`) tout en conservant les fichiers `src/data/peoples.json` et `src/data/profiles.json` groupés par ouvrage.
  - Ajout des tests unitaires vérifiant l'ordre alphabétique français et l'intégrité des tableaux dans `src/engine/__tests__/compendium.test.ts`.

- **Découpage granulaire des options Compagnon & réorganisation du panneau Options (`src/config/sourceBooks.ts`, `src/hooks/useAppOptions.ts`, `src/components/modals/OptionsModal.tsx`, `src/components/modals/PrestigePathSelector.tsx`, `src/components/modals/LevelUpModal.tsx`, `src/components/modals/LevelUpHybridSection.tsx`, `src/components/wizard/`, `src/engine/compendium.ts`)** :
  - Réorganisation de `OptionsModal.tsx` : carte *Livre de Base (COF2) — Toujours actif* en tête, section **Atlas & Règles Optionnelles**, puis section **Compagnon** placée après Atlas, chacune équipée d'un bouton *Tout activer / Tout désactiver*.
  - Remplacement du flag global Compagnon par 4 options indépendantes dans `AppOptions.compagnonRules` : `peoples` (17 peuples du Compagnon + voie propre du Demi-elfe), `profiles` (5 profils du Compagnon à la création et en hybridation), `prestigePaths` (voies de prestige `compagnon` — *Voie de l'entité* et *Voie des mutations* — filtrées dans `PrestigePathSelector.tsx` avec badge `Compagnon`, les 54 voies de prestige du Livre de Base restant toujours actives) et `priestDomains` (Voies de Domaine du Prêtre spécialiste + Méphistère dans `getAvailableDeities`).
  - Migration rétrocompatible automatique du `localStorage` (`enabledExtensions: ['compagnon']` → 4 options Compagnon activées), format compact `Base + Atlas [(n/4)] + Compagnon [(m/4)]` dans l'en-tête du Wizard, et mise à jour des tests unitaires (`sourceBooks.test.ts`, `compendium.test.ts`).

- **Réorganisation de l'Étape 4 du Wizard (`Step5Paths.tsx`, `Step5ReplacementSection.tsx`)** : remontée du bloc de choix de 3e voie (*Voie de peuple / Prêtre généraliste ou spécialiste / Voie du Mage*) en tout début de l'Étape 4 pour tous les profils.
- **Voies optionnelles du Prêtre (`src/data/profiles.json`)** : retrait des 6 voies de Sorcier de `pretre.optionalPaths` pour ne conserver que `"voie-de-la-corruption"`.
- **Assistant de création (`useWizardState.ts`, `Step1Peoples.tsx`, `Step1PeopleDetailPanel.tsx`, `Step3Profiles.tsx`, `Step3ProfileDetailPanel.tsx`, `Step4Stats.tsx`, `Step5Paths.tsx`, `Step5ReplacementSection.tsx`, `Step5RacialSection.tsx`)** :
  - Suppression du filtre redondant `Tous / Base / Comp.` dans `Step1Peoples.tsx` et du badge `Livre des Règles` dans `Step1PeopleDetailPanel.tsx` au profit du filtrage global par extensions actives.
  - Extraction de `Step3ProfileDetailPanel.tsx` depuis `Step3Profiles.tsx` et mise à jour dynamique du compteur `Tous (N)` selon les profils actifs.
  - Sélection automatique de la voie raciale pour un Prêtre hors Compagnon à l'Étape 4 afin d'éviter tout blocage lorsque la *Voie de Domaine* est masquée.

- **Centralisation des règles de familles de profils (`src/data/tables.json`, `src/data/profiles.json`, `crates/cof2-core/`, `src/`, `tools/data-editor/`, `docs/DATA_MODELS.md`)** :
  - Déplacement des attributs par famille (`hpPerLevel`, `hd`, `bonusPC`, `bonusDR`, `hasMageBonus`, `canUseVoieDuMage`) dans `tables.json#profileFamilies` et suppression de ces champs redondants dans `profiles.json`.
  - Conservation des seules surcharges explicites par profil (`hpPerLevel: 4` et `canUseVoieDuMage: false` sur `primaliste` et `psionique`) et passage de `family` à `null` sur `psionique` (`isFamilySelectable: true`).
  - Ajout de `FamilyRulesTable` et des helpers de résolution dans `RulesDatabase` (`crates/cof2-core/src/rules.rs`) ainsi que des équivalents TypeScript (`src/engine/compendium.ts`) et de l'édition dédiée dans `tools/data-editor` (`ProfileForm.tsx`, `TablesForm.tsx`).
- **Suppression du champ décoratif `symbol` des voies (`src/data/paths.json`, `src/`, `tools/data-editor/`, `scripts/parse-rules.mjs`, `docs/DATA_MODELS.md`)** :
  - Retrait du champ `symbol` sur les 214 voies de `paths.json`, du type `PathData`, de la puce décorative dans `WizardProfilePathCard.tsx`, de `tools/data-editor` et de `scripts/parse-rules.mjs` (conservation de `symbolDesc` pour les voies de domaine).
- **Optimisation, typage fort et découpage du moteur Rust `cof2-core` (`crates/cof2-core/`, `src-tauri/src/commands.rs`, `src/bindings.ts`)** :
  - Export de la constante unique `APP_VERSION` (`env!("CARGO_PKG_VERSION")`) depuis `crates/cof2-core/src/lib.rs`, utilisée comme version par défaut dans `models.rs`, `creation.rs` et `validation.rs`.
  - Typage fort par enums Serde dans `rules.rs` (`ShieldPermission`, `ArmorItemType`, `PathType`, `RacialStatOption`, `BonusTarget`, `SubstitutionTarget`, `BonusCondition`, `WeaponFilter`, `CapRule`, `DamageStatOverride`), pré-tri numérique de `at_rank`/`at_level`, singleton `RulesDatabase::global()` (`OnceLock`) et index déterministes `O(1)` (`armor_rank`, `deity_aliases`, `deity_domain_paths`, `path_owner_profile`).
  - Optimisations du chemin chaud : `Copy` sur `ProfileFamily`/`Coins`/`AttackBonuses`, `ComputeContext<'a>` + résolution en 1 passe `resolve_abilities_and_grants` (`grants.rs`), comptage `spell_count` en Passe 1 (`stats.rs` $\to$ `resources.rs`), zéro allocation dans `bonuses.rs`, pré-filtrage rapide `WeaponProficiencyContext` et tests `O(1)` d'armures/boucliers (`equipment.rs`), chemins légers pour `validate_step_6_identity` (`wizard.rs`) et `calculate_level_up_hp_gain` (`progression.rs`), passage par référence `&Value` de `validate_and_migrate_record`, et découpage modulaire complet (0 warning Clippy strict).
  - Ajout de 5 tests de non-régression dans `crates/cof2-core/tests/suite/migrated_rules_test.rs`.
- **Optimisation et durcissement de la persistance locale `cof2-storage` (`crates/cof2-storage/`, `Cargo.lock`)** :
  - Sérialisation JSON streamée bufferisée (`BufWriter` + `serde_json::to_writer_pretty`) dans `save_atomic` sans allocation intermédiaire de chaîne, et retrait de la dépendance directe inutilisée `serde` dans `crates/cof2-storage/Cargo.toml`.
  - Lecture binaire pré-allouée (`read_checked_bytes` + `serde_json::from_slice`) avec prise en charge transparente du BOM UTF-8 (`strip_utf8_bom`).
  - Ciblage OS de `persist_with_retry` : retry borné sur verrous transitoires NTFS (`PermissionDenied` et codes OS `5`, `32`, `33`) restreint à `#[cfg(windows)]` sans `unreachable!()`, et persistance directe sans latence sur non-Windows.
  - Extension de la couverture de tests (`3` tests unitaires dans `src/lib.rs` et `15` tests d'intégration dans `tests/suite/storage_atomic_test.rs`, couvrant `load_raw_json`, BOM UTF-8, rejet de répertoire, dossiers imbriqués, rotation `.bak` sur 3 sauvegardes et écritures concurrentes avec backup, sans écriture dans le CWD).

### Corrigé

- **Navigation et validation de l'Assistant de création (`src/components/wizard/CharacterWizard.tsx`, `src/App.tsx`, `src/hooks/wizard/wizardHelpers.ts`, `src/hooks/wizard/__tests__/wizardHelpers.test.ts`)** :
  - Retour automatique et instantané en haut de page (`top: 0`, `behavior: 'instant'`) via `useLayoutEffect` à chaque changement d'étape de l'Assistant (avec déplacement du focus clavier sans défilement sur le conteneur racine) ainsi qu'à l'ouverture de la Fiche après « Ouvrir la Fiche ».
  - Ajout des champs manquants (`playerName`, `sex`, `age`, `height`, `weight`, `level`, `expertProfession`, `expertSpecialTalent`) dans `buildWizardValidationKey` pour relancer correctement la validation Rust de l'étape 6 (et des choix historiques de l'étape 4) lors de la saisie, accompagné des tests unitaires Vitest dans `wizardHelpers.test.ts`.

- **Fiabilité & UX du frontend (`src/hooks/`, `src/components/`, `src/App.tsx`)** :
  - Ajout des champs mécaniques manquants à `getMechanicalFingerprint` dans `useComputedSheet.ts` (`divineAbilityReplacedPathId`, `useHistoricalPaths`, `startingAgeCategory`, `veryYoungBonus`, `age`, `wildElfAlias`, `expertProfession`, `expertSpecialTalent`).
  - Correction de la classification des voies optionnelles (Atlas) via `isPathInProfilePool` dans `AbilitiesTab.tsx` et `PrintableCharacterSheet.tsx`.
  - Remplacement du `setTimeout(..., 150)` de l'export PDF par un déclenchement déterministe `autoPrint` (double `requestAnimationFrame` une fois `stats` prêt), ajout de la gestion d'erreurs à l'hydratation / création / écoute `menu-action`, et ajout de `key={character.id}` sur `CharacterSheetView`.
  - Réordonnancement et correction des dépendances du `useEffect` d'auto-clamp dans `CharacterSheetView.tsx`, correction de la branche morte `detectStatArrayPreset` et des closures périmées de `sanitizeWizardPathsCharacter` dans `useWizardValidation.ts`, et remplacement des 10 appels bloquants `alert()` / `window.confirm()` dans `LevelUpModal.tsx` / `useLevelUpState.ts` par un bandeau d'alerte inline et une confirmation de rétrogradation en 2 temps avec verrou `isSubmitting`.

- **Atomicité du `.bak` et sécurité de lecture dans `cof2-storage` (`crates/cof2-storage/src/lib.rs`)** :
  - Suppression du TOCTOU (`try_exists()` + `fs::copy()`) dans `save_atomic_with_backup` au profit d'une ouverture directe suivie d'une copie atomique via `NamedTempFile` (`io::copy` $\to$ `sync_all()` $\to$ `persist_with_retry` $\to$ `sync_parent_dir`).
  - Contrôle strict `metadata.is_file()` à l'ouverture (rejet des répertoires/fichiers spéciaux avec `ErrorKind::InvalidInput`) et contrôle de la limite `MAX_CHARACTER_FILE_BYTES` sur octets bruts avant tout décodage UTF-8 (évite une fausse erreur `InvalidData` sur coupure multi-octets).
- **Arme sacrée du Prêtre dans `equipmentOptions` (`crates/cof2-core/src/engine/equipment.rs`)** : résolution du contexte de divinité (`resolve_deity_context`) dans `get_allowed_weapons_for_record` afin d'inclure les armes sacrées dérogatoires dans `sheet.equipment_options.allowed_weapons`.
- **Montée de niveau & Rollback (`crates/cof2-core/src/engine/progression.rs`, `crates/cof2-core/src/models.rs`, `src/hooks/useLevelUpState.ts`, `src/bindings.ts`)** :
  - Préservation des armes enrichies (`computed.record.weapons` : `attack_stat_used` / `attack_stat_source`) lors de `apply_level_up` et `rollback_to_level`.
  - Mémorisation et restauration exacte de `half_hp_pending` au rollback via le champ rétrocompatible `LevelProgressionStep.previousHalfHpPending`.
  - Remplacement des recherches non déterministes sur `HashMap::values().find` par des index déterministes (`path_owner_profile`, `deity_domain_paths`).

- **Configuration Vite du Data Editor (`tools/data-editor/vite.config.mts`)** : remplacement de `__dirname` par `import.meta.dirname` et passage de `Plugin` en import de type (`type Plugin`) pour assurer la compatibilité avec `configLoader: 'native'` sans avertissement.
- **Affichage de l'alphabétisation & lisibilité de « RAPPELS & MODIFICATEURS » (`crates/cof2-core/src/engine/combat.rs`, `src/components/pdf/PrintableLeftColumn.tsx`, `src/components/pdf/PrintableCenterColumn.tsx`)** :
  - Retrait du statut d'alphabétisation et de la note `INT -2` des `situational_notes` du moteur Rust (`combat.rs`) et affichage direct de `(lecture hésitante)` (`INT 0`), `(illettré)` (`INT < 0`) et de l'éventuelle note `INT -2` avec **Langues** dans **DESCRIPTION & TRAITS** (`PrintableLeftColumn.tsx`).
  - Passage de **RAPPELS & MODIFICATEURS** (`PrintableCenterColumn.tsx`) à une information par ligne (`space-y-0.5`) avec nombre de lignes pointillées adaptatif (`Math.max(1, 5 - stats.situationalNotes.length)`).
- **Dé de récupération du Primaliste (`src/data/profiles.json`, `src/data/tables.json`)** : aligné sur la famille `Mages` (`d6` au lieu de `d8`) tout en conservant `4 PV/niv` conformément au *Compagnon*.
- **Voie du mage pour le Psionique-Mage (`crates/cof2-core/src/engine/paths.rs`, `src/engine/compendium.ts`)** : accès interdit conformément au *Compagnon* tout en conservant le bonus de capacité rang 2 à la création de la famille `Mages`.
- **Affichage dynamique du Psionique (`Step3Profiles.tsx`, `HeroBanner.tsx`, `Step7VitalsAndStats.tsx`, `Step7Summary.tsx`, `LevelUpHybridSection.tsx`)** : suppression de l'affichage erroné `Mystiques` / `d8` avant sélection et correction des libellés des boutons de choix de famille.

## 0.9.7

### Ajouté

- **Sélection du familier / compagnon acquis (`crates/cof2-core/src/engine/companion.rs`, `src/components/`)** :
  - Ajout d'un sélecteur de familier dans `LevelUpPathCard.tsx` lorsque le rang d'une voie propose plusieurs compagnons (`pathRankChoices`).
  - Filtrage du compagnon actif dans `resolve_character_companions` (Rust) ainsi que dans l'affichage des rangs (`AbilityRankItem.tsx`, `PrintableCenterColumn.tsx`, `PrintablePage2.tsx`).

### Modifié

- **Refonte et ergonomie de la Page 1 de la fiche PDF (`src/components/pdf/`)** :
  - Découpage en grille 5 colonnes (`PrintablePage1.tsx`) : Colonne 1 (`2/5`, pleine hauteur) et Colonnes 2+3 (`3/5` avec zones fusionnées et zone centrale scindée `2/5` | `1/5`).
  - Colonne 1 (`PrintableLeftColumn.tsx`) : titre du jeu, cadre vide « Portrait », nom du joueur aligné à gauche après `Joueur :`, caractéristiques (ordre `FOR`, `AGI`, `CON`, `PER`, `INT`, `VOL`, `CHA`), bloc `IDENTITÉ & PROFIL` avec en-tête ambre et une information par ligne (`Peuple`, `Famille`, `Profil`, `Idéal héroïque`, `Travers`), bloc `DESCRIPTION & TRAITS` avec en-tête ambre, grille 2 colonnes et traits physiques sur plusieurs lignes (`line-clamp-3`), et tableau des attaques.
  - Colonne 2 & zones fusionnées (`PrintableCenterColumn.tsx`) : en-tête fusionné Nom + Niveau, voie du peuple/domaine harmonisée avec le style des cartes de la page 2 (bandeau centré sur deux lignes, séparateurs `divide-y`), Initiative & Défense, Armes & Attaques séparées (*Armes de contact* et *Armes à distance*, 2 lignes minimum chacune), bloc `RAPPELS TACTIQUES` toujours affiché dans le style d'`ÉQUIPEMENT & INVENTAIRE` avec lignes pointillées pour ajouts manuscrits, et zone Équipement extensible avec lignes vierges.
  - Colonne 3 (`PrintableVitalsColumn.tsx`) : Points de vigueur et Points de mana/d'Égo avec `MAX` + case vide `COURANT`, Points de chance, Dés de récupération enrichis de 12 losanges (2×6), et bourse (`PO`, `PA`, `PC`).

## 0.9.6

### Ajouté

- **Enrichissement du contrat `ComputedCharacterSheet` (`crates/cof2-core/src/models.rs`, `src/bindings.ts`)** :
  - Calcul et exposition directe côté Rust de `capability_points`, `equipment_options`, `external_grants`, `resolved_human_diversity` et `armor_spell_costs` (`compute_armor_spell_costs`).
- **Profil de production Rust (`Cargo.toml`)** :
  - Ajout du bloc `[profile.release]` (`lto = true`, `codegen-units = 1`, `strip = true`, `panic = "abort"`) et mise à jour de `thiserror` vers `2.0`.
- **Hooks & chargement de polices WOFF2 (`src/`)** :
  - Ajout des hooks `useMediaQuery` (`src/hooks/useMediaQuery.ts`) et `useLevelUpState` (`src/hooks/useLevelUpState.ts`).
  - Chargement exclusif des polices `.woff2` via `src/fonts.css` (`Cinzel` 500–800, `Inter` 400–700).
- **Déport des dernières règles de cohérence du Wizard (`crates/cof2-core/src/engine/creation.rs`, `src-tauri/src/commands.rs`)** :
  - Ajout de `sanitize_wizard_paths`, `select_profile_with_defaults`, `toggle_wizard_profile_path` et `auto_assign_characteristic_array` côté Rust (avec test d'intégration `test_wizard_coherence_functions`), exposés via `tauri-specta`.
  - Ajout du flag CLI `--export-bindings` sur `cof2-desktop` (`src-tauri/src/lib.rs`) pour régénérer `src/bindings.ts` sans ouvrir de fenêtre graphique.

### Modifié

- **Réduction des appels IPC React** :
  - Filtrage de `useComputedSheet` (`src/hooks/useComputedSheet.ts`) par empreinte mécanique (`getMechanicalFingerprint`) afin d'éviter les recalculs Rust sur les éditions purement narratives.
  - Suppression des `useEffect` IPC redondants dans `CharacterSheetView`, `CombatTab`, `AbilitiesTab`, `Step6Equipment`, `Step7Summary`, `PrintablePage1`, `ExternalAbilitySelector` et `HumanDiversitySelector` au profit de la lecture directe de `ComputedCharacterSheet`.
- **Optimisation du moteur Rust (`crates/cof2-core`)** :
  - Emprunts zéro-allocation (`'a`) sur `RulesDatabase` en Passe 1 (`bonuses.rs`, `stats.rs`).
  - Validation de l'assistant de création en un seul passage dans `validate_wizard_state` (`wizard.rs`).
  - Déduplication de `format_human_diversity_note` dans `combat.rs`.
- **Historique, détection de modifications & langues COF2** :
  - Coalescence des éditions rapides (< 500 ms) non structurelles dans `useCharacterHistory.ts` (`COALESCE_WINDOW_MS`), avec test dédié dans `useCharacterHistory.test.ts`.
  - Comparaison `isDirty` ignorant `updatedAt` via `serializeComparable` et sérialisation `localStorage` différée dans `App.tsx`.
  - Alignement de `OFFICIAL_LANGUAGES` sur les 11 langues officielles COF2 et normalisation de `"Noir parlé"` via `isSameLanguage` (`src/utils/uiConstants.ts`, `crates/cof2-core/src/engine/languages.rs`).
- **Modularité UI (`<= 400` lignes) & montage responsive unique** :
  - Montage conditionnel unique de `CombatDefensesCard` et `AbilitiesTab` selon `useMediaQuery('(min-width: 1536px)')` dans `CharacterSheetView.tsx`.
  - Découpage des composants volumineux et extraction de `WizardProfilePathCard`, `Step7VitalsAndStats`, `Step7PathsSection`, `Step1PeopleDetailPanel`, `PrintableLeftColumn`, `PrintableCenterColumn` et `AbilityRankItem`.
- **Unification complète des types Rust ↔ TypeScript (`src/bindings.ts`)** :
  - Introduction de `StatBlock` (struct à 7 champs garantis avec rétrocompatibilité JSON `.cof2`) et des enums typés `WeaponCategory` (`contact` | `distance`) et `EnergyType` (`PM` | `PE`) dans `crates/cof2-core/src/models.rs`.
  - Ré-export direct des types générés dans `src/types/character.ts` et `src/types/rules.ts`, suppression des couches de conversion dans `src/engine/rustBridge.ts`, et nettoyage de `src/hooks/useWizardState.ts`.
- **Documentation de sécurité (`docs/SECURITY.md`)** :
  - Alignement complet sur l'architecture Tauri v2 (`src-tauri/`), la validation Rust (`crates/cof2-core/src/validation.rs`) et la persistance atomique (`persist_with_retry`).

### Corrigé

- **Diversité humaine (`crates/cof2-core/src/engine/creation.rs`)** :
  - Réinitialisation automatique de `human_diversity` lors d'un changement de peuple dans `apply_racial_defaults` lorsque le personnage ne possède pas le rang 1 requis.
- **Tests unitaires `src-tauri` sous Windows (`src-tauri/Cargo.toml`, `src-tauri/src/main.rs`)** :
  - Déplacement des tests unitaires vers la cible binaire `src-tauri/src/main.rs` (`[lib] test = false`) afin de lier le manifeste Windows ComCtl32 v6 généré par `tauri-build`.
- **Persistance atomique sous Windows (`crates/cof2-storage/src/lib.rs`)** :
  - Ajout de `persist_with_retry` (jusqu'à 6 tentatives avec backoff exponentiel sur `ErrorKind::PermissionDenied`) pour absorber les verrous transitoires NTFS lors de remplacements concurrents (`test_concurrent_atomic_saves`).

### Supprimé

- **Allègement du bundle & des dépendances (`package.json`, `src/main.tsx`)** :
  - Suppression des dépendances npm inutilisées (`@tauri-apps/plugin-dialog`, `@tauri-apps/plugin-fs`, `clsx`, `tailwind-merge`) et abandon du chargement des fichiers `.woff` hérités (-195 Ko sur les polices).

## 0.9.5

### Ajouté

- **Portage intégral de la logique métier COF2 vers Rust (`crates/cof2-core`)** :
  - Validation et migration de fiches (`validation.rs` : `validate_and_migrate_record`, `ValidationResult`), avec migration automatique des fichiers `.cof2`/`.json` chargés via `CharacterStorage::load_raw_json` (`crates/cof2-storage`).
  - Création de personnage, point-buy et détection de tableaux de caractéristiques (`engine/creation.rs` : `default_character_record`, `blank_wizard_character_record`, `apply_racial_defaults`, `evaluate_point_buy_stats`, `detect_characteristic_array_preset`).
  - Diversité Humaine (`engine/diversity.rs` : `resolve_human_diversity`, `is_human_diversity_valid`, `has_human_diversity_rank1`, `format_human_diversity_note`).
  - Équipement, maîtrises, dotation par défaut et calcul des armes équipées (`engine/equipment.rs` : `get_equipment_options`, `get_default_equipment_for_profile`, `sanitize_character_equipment`, `compute_weapons_info`).
  - Résolution des statistiques de compagnons (`engine/companion.rs`) intégrée directement dans `ComputedCharacterSheet.companions`.
  - Règles de progression, prérequis de prestige, hybridation, calcul des PV de montée de niveau, coût en PM d'incantation en armure et dons externes (`engine/progression.rs`, `engine/paths.rs`, `engine/grants.rs`).
  - Validation métier de l'Assistant de Création (`engine/wizard.rs` : `validate_wizard_step`, `get_max_unlocked_wizard_step`, `validate_wizard_state`).
- **Commandes IPC Tauri (`src-tauri/src/commands.rs`, `src/bindings.ts`)** : exposition via `tauri-specta` de toutes les nouvelles commandes métier et régénération automatique des bindings TypeScript.
- **Tests d'intégration Rust (`crates/cof2-core/tests/suite/migrated_rules_test.rs`)** : couverture des modules migrés (35 tests Rust passants).

### Modifié

- **Architecture « Pure Dumb UI » & Shell Tauri exclusif** :
  - `useComputedSheet.ts`, `rustBridge.ts`, `fileBridge.ts`, `App.tsx`, `useWizardState.ts`, `LevelUpModal.tsx` et les composants de fiche/wizard consomment exclusivement les commandes IPC Rust.
  - `src/engine/compendium.ts` est conservé en lecture seule statique sur `src/data/*.json` pour un affichage synchrone de l'interface (Option A), accompagné des constantes UI dans `src/utils/uiConstants.ts`.
  - Mise à jour de `AGENTS.md` et `docs/DATA_MODELS.md`.

### Supprimé

- **Suppression complète du repli Web et des modules métier TypeScript dupliqués** :
  - Suppression de `statsFallback.ts`, `characterFactory.ts`, `equipmentRules.ts`, `progressionRules.ts`, `pathHelpers.ts`, `rulesEngine.ts`, `characterValidation.ts`, `humanDiversity.ts`, `languageUtils.ts`, `wizardValidation.ts` et des 6 suites Vitest correspondantes migrées vers Rust.

## 0.9.0

### Ajouté

- **Voies supplémentaires de l'Atlas (`regles/ATLAS - Voie supplementaire.md`)** :
  - Ajout de 5 nouvelles voies dans `src/data/paths.json` : *Voie des Arcanes Exhumés* (Magicien, avec compagnon *Chien de garde* au rang 4), *Voie des Arcanes Oubliés* (Magicien), *Voie des Arcanes Perdus* (Magicien), *Voie des Arcanes Obscurs* (Sorcier) et *Voie de la Corruption* (Prêtre maléfique).
  - Ajout du champ optionnel `optionalPaths` sur `ProfileData` (`src/data/profiles.json`, `src/types/cof2.ts`) pour `magicien`, `sorcier` et `pretre` (en remplacement d'une des 5 voies habituelles dès le niveau 1).
  - Prise en charge dans `rulesEngine.ts` (`getProfileAllPoolPathIds`, `isPathInProfilePool`, `getMageCreationRank2Ability`, `getAccessiblePathsForLevelUp`, `canCharacterAdoptHybridPath`), l'assistant de création (`Step5Paths`, `CharacterWizard`, `wizardValidation`) et la montée de niveau (`LevelUpModal`).
  - Mise à jour de `docs/DATA_MODELS.md` et ajout de tests unitaires dans `src/engine/__tests__/rulesEngine.test.ts`.

### Modifié

- **Renommage de l'application en « Le Grimoire d'Osgild » (`eu.gagnon.OsgildApp`)** :
  - Mise à jour de `productName`, `identifier` (`eu.gagnon.OsgildApp`) et du titre de fenêtre (`COF2 — Le Grimoire d'Osgild`) dans `src-tauri/tauri.conf.json`.
  - Mise à jour du menu macOS dans `src-tauri/src/lib.rs` et de la description des permissions dans `src-tauri/capabilities/default.json`.
  - Mise à jour du titre HTML dans `index.html` et du nom affiché dans la barre de navigation (`src/components/Navbar.tsx`).
  - Mise à jour de la documentation (`README.md`, `AGENTS.md`, `docs/SECURITY.md`, `docs/DATA_MODELS.md`).

### Corrigé

- **Compilation et packaging Windows (`src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json`)** :
  - Ajout de `#[cfg_attr(not(target_os = "macos"), allow(unused_mut))]` sur `menu_builder` dans `build_app_menu` (`src-tauri/src/lib.rs`) pour supprimer l'avertissement `unused_mut` hors macOS.
  - Remplacement de l'apostrophe ASCII (`'`) par l'apostrophe typographique (`’`) dans `productName` (`"Le Grimoire d’Osgild"`, `src-tauri/tauri.conf.json`) afin d'éviter le cassage des macros NSIS (`IsShortcutTarget` / `NSISCOMCALL`) lors de `npm run tauri:build`.

## 0.8.6

### Ajouté

- **Refonte de l'Assistant de Création (`CharacterWizard`, `wizardValidation.ts`)** :
  - Nouvel enchaînement en 7 étapes : **Peuple → Profil → Caractéristiques → Voies → Équipement → Identité & Langues → Bilan**.
  - Initialisation vierge via `createBlankWizardCharacter()` (aucun peuple, profil, méthode de caractéristiques, voie de profil, divinité ou sexe présélectionné).
  - Contrôles bloquants par étape (`validateWizardStep`, `getMaxUnlockedWizardStep`) avec verrouillage des étapes futures dans le stepper et affichage de la raison du blocage.
  - Tests unitaires dans `src/engine/__tests__/wizardValidation.test.ts`.
- **Capacité de rang 2 bonus des Mages (niveau 1)** :
  - Prise en charge de la règle officielle COF2 pour tous les profils de la famille des Mages (`Magicien`, `Sorcier`, `Ensorceleur`, `Forgesort`, `Primaliste`), le `Psionique` ayant choisi la famille `Mages`, ainsi que les personnages hybrides concernés.
  - Nouveau composant `MageBonusRank2Panel` dans l'étape 5 (`Step5Paths`) pour choisir gratuitement dès la création une capacité de rang 2 dans l'une des deux voies de profil ou le rang 2 de la *Voie du Mage* (*Maîtrise de la magie*), avec validation dans `CharacterWizard` et nettoyage automatique en cas de changement de profil ou de famille.
  - Moteur `rulesEngine.ts` : ajout de `hasMageCreationBonus()`, `canUseVoieDuMage()`, `getMageCreationRank2Ability()`, et prise en compte du point bonus de départ dans `calculateCapabilityPoints()`.
  - Tests Vitest associés dans `src/engine/__tests__/rulesEngine.test.ts`.

### Modifié

- **Refonte des écrans de l'Assistant de Création** :
  - **Peuple (`Step1Peoples`)** : ajout des badges de modificateurs raciaux (bonus en émeraude puis malus en rouge) sur la liste des peuples ; suppression des présélections sur les choix raciaux et l'héritage du Demi-elfe.
  - **Profil (`Step3Profiles`)** : suppression de la présélection de famille pour le Psionique.
  - **Caractéristiques (`Step4Stats`)** : séparation des modificateurs raciaux en deux lignes distinctes (Bonus / Malus) et validation de la répartition complète (dont méthode par achat).
  - **Voies (`Step5Paths`, `RankChoiceSelector`)** : aucune voie de profil ni divinité présélectionnée ; choix explicite requis pour les options de rang (`requireExplicitChoice`).
  - **Identité & Langues (`Step2Identity`, `LanguageSelectorPanel`)** : verrouillage automatique du sexe pour les Lutins (`Farfadet` → Masculin, `Fée` → Féminin), réorganisation de `Taille` et `Poids` avec labels `Défaut` alignés à droite, boutons `1d20` séparés pour Idéal et Travers, et intégration du sélecteur de langues/talents avec blocage quand tous les emplacements sont utilisés (`enforceSlotLimit`).
  - **Bilan (`Step7Summary`)** : écran 100 % lecture seule affichant les 4 panels (PV, DR, PC, Défense) avec détail des formules, peuple et modificateurs, profil(s), caractéristiques détaillées, voies et rangs sans description, équipement et bourse.
- **Revue UX de la Fiche de personnage, Assistant et Montée de niveau** :
  - **Voies & Capacités (`AbilitiesTab`, `CharacterSheetView`, `App`)** : suppression du déblocage/retrait libre des capacités et du bouton redondant « Gérer la progression » ; affichage en lecture seule des rangs (`Acquise ✓` / `Non acquise`), des options de rang (`RankChoiceSelector`) et des capacités externes (`ExternalAbilitySelector`).
  - **Biographie & Traits (`BioTab`)** : passage en lecture seule de la voie de peuple du Demi-elfe et du sacerdoce/domaine du Prêtre ; suppression des suggestions de noms et du bouton de réapplication des mensurations (reportés dans l'assistant).
  - **Assistant de création (`Step2Identity`, `Step5Paths`)** : ajout des suggestions de noms typiques cliquables et du bouton `↺ Réappliquer les mensurations du peuple` à l'étape 2 ; intégration de `RankChoiceSelector` et `ExternalAbilitySelector` à l'étape 5.
  - **Montée de niveau (`LevelUpModal`, `LevelUpPathCard`)** : intégration des choix d'options de rang (`pathRankChoices`) et de capacités externes (`externalAbilityChoices`) en brouillon avec calcul en direct et sauvegarde à la validation.
- Remplacement du choix « Saisie libre » par la **Méthode par achat** (règle avancée de l'Atlas) à l'étape 4 de l'assistant de création (`Step4Stats`, `CharacterWizard`) :
  - Base de `0` pour les 7 caractéristiques avec un budget initial de **7 points** (`+1` : 1 pt, `+2` : 2 pts, `+3` : 4 pts, `+4` : 6 pts).
  - Jusqu'à **2 caractéristiques faibles à `-1`**, accordant chacune **+1 point** supplémentaire au budget (jusqu'à 9 points).
  - Affichage en temps réel des points restants, du compteur de faiblesses (`X / 2 max`), du barème, bouton de réinitialisation à `0`, et répartition automatique profil (`+3 / +2 / +1`).
  - Rétrocompatibilité conservée pour les fiches existantes ayant `statArrayPreset: 'libre'`.
- Moteur `rulesEngine.ts` : ajout de `POINT_BUY_COSTS` et `evaluatePointBuyStats()`, et mise à jour de `detectCharacteristicArrayPreset()` pour retourner `'achat'`.
- Tests Vitest : ajout de cas de test pour `evaluatePointBuyStats()` dans `src/engine/__tests__/rulesEngine.test.ts` (exemples Helga Martellame, Kamshaka et cas invalides).

### Documentation

- `README.md`, `CHANGELOG.md` et `docs/DATA_MODELS.md` : documentation de la méthode par achat (Atlas) et de `statArrayPreset: 'achat'`.

### Corrigé

- `CharacterSheetView` : correction de la surbrillance simultanée de l'onglet précédent et de l'onglet « Voies & Capacités » sur écrans `< 2xl`.
- `save_character_file` / `CharacterWeaponInstance` : ajout de `#[serde(default)]` sur `bonus_attack` et `bonus_damage` dans `crates/cof2-core/src/models.rs` et initialisation explicite (`bonusAttack: 0`, `bonusDamage: 0`) à la création d'armes (`rulesEngine.ts`, `CharacterWizard.tsx`, `CharacterSheetView.tsx`).
- `InventoryTab` : affichage des pièces dans l'ordre officiel **Or (po) → Argent (pa) → Cuivre (pc)**.
- `paths.json` & `rulesEngine.ts` : ajout du bonus de DEF (+2) sur *Petit compagnon* (Voie des animaux R2) et des bonus de *Familier* (+2 DEF, +2 Initiative, Voie de la magie universelle R2), avec gestion du non-cumul de DEF via `nonStackingGroup`.

## 0.8.5

### Ajouté

- Capacités externes avec **remplacement si déjà possédée** (`grantExternalAbility.defaultAbility` / `replacementAbilities`), résolues par `resolveExternalGrants()`.
  - Farfadet R2 « Langage des animaux » : si déjà possédée, choix d'une capacité de rôdeur ou de druide de rang 1.
  - Farfadet R3 « Invisibilité » : si déjà possédée, choix entre Télékinésie et Confusion.
- Composant `ExternalAbilitySelector` (onglet Capacités), extrait de `AbilitiesTab`.
- Tests Vitest `externalGrants.test.ts`.
- Stockage unitaire des caractéristiques (`baseStats`, `racialStatModifiers`, `manualStatBonuses`) et décomposition complète (`baseStats`, `racialBonusStats`, `pathBonusStats`, `manualBonusStats`, `otherBonusStats`, `finalStats`) dans le moteur TypeScript et Rust (`cof2-core`).
- Affichage détaillé des caractéristiques (`TOTAL` + 3 petites cases `Init.`, `Peuple`/`RAC.`, `Autres`/`AUT.`) dans `CharacteristicsCard`, `Step4Stats` et `PrintableCharacterSheet`, avec alignement vertical strict et boutons `+`/`-` empilés verticalement.

### Corrigé

- `LevelUpModal` : mise à jour des jauges courantes (`currentHp`, `currentDr`, `currentPc`, `currentPm`) selon l'écart entre anciens et nouveaux maximums lors de la validation d'une montée de niveau.

### Documentation

- `docs/DATA_MODELS.md` : section « Capacité externe & remplacement » et section « Modélisation & Décomposition Unitaire des Caractéristiques ».
