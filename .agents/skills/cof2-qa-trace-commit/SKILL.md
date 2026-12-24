---
name: cof2-qa-trace-commit
description: >-
  Procédure de validation QA, synchronisation des bindings TypeScript, mise à jour
  de la traçabilité documentaire (CHANGELOG.md, docs/DATA_MODELS.md, docs/SECURITY.md, AGENTS.md, README.md) et
  commit local Conventional Commits pour le projet COF2. À activer quand l'utilisateur
  demande de vérifier, tracer, documenter ou commiter des modifications.
---

# QA, Traçabilité & Commit COF2

## 1. Synchronisation des bindings (si un type `#[derive(Type)]` a changé)
1. Exécuter `cargo run -p cof2-desktop -- --export-bindings`.
2. Contrôler `git diff src/bindings.ts` pour vérifier que seules les modifications attendues apparaissent.

## 2. Vérifications QA
1. `cargo test --workspace`
2. `cargo clippy -p cof2-core --lib -- -W clippy::perf -W clippy::unwrap_used -W clippy::expect_used -W clippy::cognitive_complexity -W clippy::too_many_lines -W clippy::too_many_arguments -W clippy::redundant_clone -W clippy::needless_pass_by_value` (0 warning)
3. `cargo clippy -p cof2-core --all-targets -- -W clippy::perf -W clippy::redundant_clone -W clippy::needless_pass_by_value` (0 warning)
4. Si un autre crate Rust est modifié (ex. `cof2-storage`, `cof2-wasm`, `cof2-desktop`) : `cargo clippy -p <crate> --all-targets -- -D warnings` (0 warning)
5. Si `cof2-core` ou `cof2-wasm` est modifié : `cargo check --target wasm32-unknown-unknown -p cof2-wasm` (0 warning)
6. `npm test`, `npm run lint` (0 erreur / 0 avertissement ; ne jamais lancer `biome lint --write --unsafe` sur `src/index.css`), `npm run build`
7. Si `src/platform/`, `crates/cof2-wasm/`, `vite.config.mts` ou `index.html` est modifié : `npm run build:web` (et vérifier que `dist/index.html` garde `script-src 'self';` tandis que `dist-web/index.html` contient `'wasm-unsafe-eval'`).

## 3. Traçabilité documentaire
1. `CHANGELOG.md` : ajouter les entrées sous `## [Unreleased]` (`### Ajouté` / `### Modifié` / `### Corrigé`) en citant les fichiers concernés entre parenthèses.
2. `docs/DATA_MODELS.md` : mettre à jour si un champ persisté (`CharacterRecord`, `LevelProgressionStep`, `ComputedCharacterSheet`) ou un schéma `src/data/*.json` évolue.
3. `docs/SECURITY.md` : mettre à jour en cas de changement CSP, capabilities Tauri, commandes IPC, `validation.rs`, persistance/I/O (`cof2-storage`) ou sécurité Data Editor.
4. `AGENTS.md` : mettre à jour uniquement en cas d'évolution d'architecture, de convention moteur ou de contrat stockage (rester sous 24 Ko).
5. `README.md` : mettre à jour uniquement si la structure publique (*Architecture du Code*) ou les fonctionnalités visibles ont évolué.

## 4. Commit local
1. Contrôler `git status --ignored -s`, `git diff --stat` et `wc -c AGENTS.md` (< 24 000 octets). Vérifier qu'aucun artefact généré (`dist/`, `dist-web/`, `src/platform/wasm-pkg/`, `target/`, `node_modules/`, `.DS_Store`, `*.bak`) n'est stagé et inspecter `Cargo.lock` / `package-lock.json` si modifiés.
2. Stager les fichiers suivis/attendus et créer un commit local en anglais au format Conventional Commits (`<type>(<scope>): <résumé impératif>` avec liste à puces des changements clés et docs mis à jour : `feat(...)`, `fix(...)`, `refactor(...)`) sans `git push` sauf demande explicite.
3. Vérifier `git status -s` vide et `git log -n 1 --oneline`.
