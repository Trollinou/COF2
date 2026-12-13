---
name: cof2-qa-trace-commit
description: >-
  Procédure de validation QA, synchronisation des bindings TypeScript, mise à jour
  de la traçabilité documentaire (CHANGELOG.md, docs/DATA_MODELS.md, AGENTS.md) et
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
4. `npm test`, `npm run lint`, `npm run build`

## 3. Traçabilité documentaire
1. `CHANGELOG.md` : ajouter les entrées sous `## [Unreleased]` (`### Ajouté` / `### Modifié` / `### Corrigé`) en citant les fichiers concernés entre parenthèses.
2. `docs/DATA_MODELS.md` : mettre à jour si un champ persisté (`CharacterRecord`, `LevelProgressionStep`, `ComputedCharacterSheet`) ou un schéma `src/data/*.json` évolue.
3. `AGENTS.md` : mettre à jour uniquement en cas d'évolution d'architecture ou de convention moteur (rester sous 24 Ko).

## 4. Commit local
1. Contrôler `git status -s` (aucun artefact non suivi).
2. Stager les fichiers suivis/attendus et créer un commit local au format Conventional Commits (`feat(...)`, `fix(...)`, `refactor(...)`) sans `git push` sauf demande explicite.
3. Vérifier `git status -s` vide et `git log -n 1 --oneline`.
