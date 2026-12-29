---
description: Invariants métier de progression/rollback COF2 (PV, choix de rang), règles évolutives par nombre de voies (rangs 3/4/5) et parité fiche interactive / PDF A4.
---

# COF2 — Progression, Rollback & Effets Évolutifs

## 1. Contrat PV de montée de niveau & Rollback
- **`level_up_hp_gains` hors CON** : `CharacterRecord.level_up_hp_gains` stocke uniquement les PV de base par niveau (`index 0 = PV base niveau 1` via `compute_level1_base_hp` : `2 × PV profil`, ou `PV principal + PV secondaire` pour un hybride de création), la CON étant ajoutée rétroactivement (`niveau × CON`) dans `resources.rs`.
- **Payload frontend** : `buildLevelUpConfirmPayload` (`src/hooks/levelUp/levelUpHelpers.ts`) doit toujours envoyer `levelUpHpResult.baseHp` dans `step.hpGain` — jamais `levelUpHpResult.hpGain` (qui inclut `conBonus` et sert uniquement à l'affichage).
- **Initialisation & troncature** : `commit_level_up_step` doit initialiser la base des niveaux précédents si `level_up_hp_gains` est vide (`seed_prior_hp_gains_if_empty`), et le rollback doit tronquer à `min(target_level, len - reverted_levels)`.

## 2. Contrat Delta des Choix au Rollback
- Tout champ de choix historisé dans `LevelProgressionStep` (`pathRankChoices`, `externalAbilityChoices`) ne doit contenir que le **delta ajouté ou modifié** à ce niveau (jamais la copie complète de l'état précédent).
- Lors du rollback (`revert_choices_from_steps`), ne jamais supprimer une clé qui reste présente dans les paliers conservés ou qui correspond à une capacité toujours acquise (`is_choice_key_for_owned_ability`).

## 3. Bonus Évolutifs (Rangs 3/4/5) & Parité Fiche / PDF A4
- Pour toute capacité évoluant selon le nombre de voies du profil atteintes aux rangs 3, 4 ou 5, utiliser les champs déclaratifs (`perProfileRank3/4/5`, `damagePerProfileRank5`, `critRangePerProfileRank4`, `profileRank5MinPathRank`, `dynamicEffects`) plutôt qu'un `atRank` plafonné à une seule voie.
- Tout badge de valeur résolue (`ComputedCharacterSheet.resolvedRankEffects`) calculé par Rust et affiché dans `AbilityRankItem.tsx` doit également être affiché sur la **fiche imprimable A4** (`PrintablePage2.tsx`) via `<ScalingDiceText variant="print" />` et intégré dans `estimatePathPrintChars` pour préserver le cadrage `266mm`.
