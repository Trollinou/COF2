---
description: Contraintes de mises à jour Rust/Tauri/Specta/Node, conventions Tailwind CSS v4 et invariants d'impression PDF A4 / typographie pour COF2.
---

# COF2 — Mises à jour, Tailwind v4 & Rendu PDF A4

## 1. Dépendances Rust / Tauri / Specta / Node
- **Specta épinglé** : conserver `specta = "=2.0.0-rc.22"`, `tauri-specta = "=2.0.0-rc.21"` et `specta-typescript = "0.0.9"` jusqu'à la sortie de Specta `2.0.0` stable. Les RC ultérieures (`rc.29` / `rc.30` / `specta-serde 0.0.16`) rendent optionnels les champs `#[serde(default)]` (ou scindent chaque struct en `*_Serialize` / `*_Deserialize`), retirent `export_str` et suppriment `export type Result` de `src/bindings.ts`.
- **Parité Tauri** : toujours aligner `@tauri-apps/api` et `@tauri-apps/cli` sur le même `major.minor` que la crate Rust `tauri` dans `src-tauri/Cargo.toml` (sinon `npm run tauri:dev` échoue au démarrage avec une erreur de version mismatch).
- **Parité Node.js 26 LTS** : maintenir Node `26` aligné entre le poste local, `Dockerfile` (`node:26-slim`) et `.github/workflows/ci.yml` (`node-version: 26`).

## 2. Tailwind CSS v4 (`@tailwindcss/vite`, CSS-first)
- **Configuration CSS-first** : `tailwind.config.js` et `postcss.config.cjs` sont supprimés. La configuration vit dans `@import "tailwindcss";` + `@theme` dans `src/index.css` et `tools/data-editor/src/index.css`, avec le plugin `tailwindcss()` dans `vite.config.mts` et `tools/data-editor/vite.config.mts`.
- **Classes statiques uniquement** : toute classe utilitaire calculée dynamiquement (ex. `src/utils/printDensity.ts`) doit être écrite en littéral complet pour que le scanner Tailwind v4 la conserve dans le bundle.
- **Cibles minimales obligatoires** : Tailwind v4 (`@property`, `color-mix()`) impose `chrome111`, `firefox128` et `safari16.4` dans `vite.config.mts`, ainsi que `"minimumSystemVersion": "13.3"` dans `src-tauri/tauri.conf.json`.

## 3. Fiche PDF A4, Typographie & Safari / WKWebView
- **Pagination 2 pages sous WKWebView macOS** : `wry` force déjà les marges `NSPrintInfo` à `0` sur macOS, et `WKWebView` applique un facteur d'échelle d'impression d'environ `×1,055`. Conserver `.print-page` à `height: 266mm; max-height: 266mm;` en `@media print` (avec `min-h-0` sur la grille `flex-1` de Page 1) pour garantir exactement 2 pages A4.
- **Netteté & polices locales** : conserver `-webkit-font-smoothing: auto; -moz-osx-font-smoothing: auto;` sur `.print-page` (`@media print` et `@media screen`), `text-stone-900` pour les descriptions de rangs, et toutes les variantes `.woff2` utilisées (`Cinzel` 500–900, `Inter` 400–800 et `400 italic`) dans `src/fonts.css`.
- **Densité adaptative & Markdown inline** : `src/utils/printDensity.ts` adapte la taille par voie selon sa longueur réelle (seuils Page 2 calibrés : `1300/1800/2120/2650/3200` car. pour éviter la troncature sur les voies denses comme *Voie des Explosifs*). `ScalingDiceText` découpe systématiquement le texte via `tokenizeRuleMarkdown` (`src/utils/ruleText.ts`) pour rendre `*italique*` en `<em>` et déséchapper `\*` (`dos**`, `** Attaquer...`).
- **Plancher de police Safari** : l'option *Safari → Réglages → Avancé → Accessibilité → « Ne jamais utiliser de tailles de police inférieures à »* est incontournable en CSS pur. `PrintableCharacterSheet.tsx` la détecte via une sonde `no-print` de `6.5px` (`> 7.5px`) et affiche un bandeau d'avertissement.
- **Ordre des indicateurs de combat** : conserver l'ordre `Dé évolutif → Initiative → Défense` dans `CombatDefensesCard.tsx` et `PrintableCenterColumn.tsx`.
