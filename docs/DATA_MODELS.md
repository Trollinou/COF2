# 📚 Documentation des Modèles de Données JSON (Schéma V2 — Le Grimoire d'Osgild / COF2)

Ce guide documente de manière exhaustive la structure du compendium statique organisé en **packs par livre** dans `src/data/<livre>/` (`base/`, `compagnon/`, `atlas/`, `couronne/`) ainsi que le manifeste déterministe [`src/data/book-manifest.json`](file:///Users/etienne/Developments/COF2/src/data/book-manifest.json) (Version 2 déclarative).

> **Organisation des packs (`src/data/<livre>/`) & règle `source` :**
> - `src/data/base/` : `peoples.json`, `profiles.json`, `deities.json`, `equipment.json`, `tables.json` et `paths/{racial,profile,prestige,mage}.json`.
> - `src/data/compagnon/` : `peoples.json`, `profiles.json` et `paths/{racial,profile,prestige,domain}.json`.
> - `src/data/atlas/` : `deities.json` et `paths/{profile,historical_geo,historical_pro}.json`.
> - `src/data/couronne/` : `peoples.json` (6 peuples : `automaton` + 5 variantes `supersededBy` → Compagnon) et `paths/racial.json` (6 voies raciales).
> - Chaque dossier livre peut omettre les fichiers vides ; les voies suivent toujours la convention uniforme `paths/<type>.json`.
> - Le champ `source` (`"base" | "compagnon" | "atlas" | "couronne"`) est optionnel dans les JSON (y compris `armors` et `weapons`) : Rust (`RulesDatabase::load_embedded`), le frontend (`src/engine/compendium/data.ts`) et `scripts/generate-book-manifest.mjs` l'injectent automatiquement depuis le dossier parent et rejettent toute divergence ou tout identifiant dupliqué.
> - `src/data/book-manifest.json` (régénéré via `npm run data:manifest` et par `tools/data-editor` à chaque sauvegarde/restauration) indexe chaque `id` vers son livre source ainsi que `deityAliases` (id, nom affiché et `domainPathId` en minuscules) ; des tests bloquants Rust et Vitest vérifient l'absence de dérive.
> - **Chargement conditionnel Web WASM (Phase 2)** : sur Desktop Tauri (`feature = "embed-extensions"` active par défaut), tous les packs restent embarqués hors-ligne. Sur Web WASM (`default-features = false` dans `cof2-wasm`), seul `base/` et `book-manifest.json` sont embarqués au démarrage ; les extensions `compagnon`, `atlas` et `couronne` sont chargées à la demande en chunks ES `import()` (`pack-compagnon`, `pack-atlas`, `pack-couronne`) puis injectées dans JS (`mergeCompendiumPack`) et dans WASM (`register_book_pack`, idempotent) — sans duplication JS/WASM.

---

## 🔗 Vue d'Ensemble & Relations entre les Fichiers

```mermaid
erDiagram
    PEOPLES ||--o| PATHS : "racialPathId"
    PEOPLES ||--o{ PATHS : "selectableRacialPaths[]"
    PROFILES ||--|{ PATHS : "paths[] (5 voies)"
    DEITIES ||--o| PATHS : "domainPathId / divineAbility.sourcePathId"
    DEITIES ||--|{ EQUIPMENT_WEAPONS : "sacredWeaponIds[]"
    PROFILES ||--o| EQUIPMENT_ARMORS : "maxArmorId / defaultEquipment.armorId"
    PROFILES ||--o| EQUIPMENT_ARMORS : "defaultEquipment.shieldId"
    PROFILES ||--|{ EQUIPMENT_WEAPONS : "defaultEquipment.defaultWeaponIds[]"
    PATHS ||--o{ EQUIPMENT_WEAPONS : "sacredWeaponIds[] / weaponModifiers[]"
    PATHS ||--|{ ACTION_RANKS : "ranks[] (5 rgs)"
    ACTION_RANKS ||--o| RANK_MODIFIERS : "modifiers (V2 unifié)"
    ACTION_RANKS ||--o{ COMPANIONS : "companions[] (formules dynamiques)"
```

| Fichier (par pack `src/data/<livre>/`) | Rôle dans le moteur | Type TypeScript associé ([`src/types/cof2.ts`](file:///Users/etienne/Developments/COF2/src/types/cof2.ts)) |
| :--- | :--- | :--- |
| `equipment.json` (`base/` + suppléments optionnels) | Hiérarchie d'armures, armures/boucliers (`source?`), armes (`source?`) avec tags déclaratifs et kit de départ | `ArmorItem`, `WeaponItem`, `WeaponTag` |
| `peoples.json` | Peuples jouables, modificateurs raciaux, référence `racialPathId` et contraintes morphologiques | `PeopleData`, `PeopleEquipmentRules` |
| `profiles.json` | Profils de héros, dés de vie, règles de maîtrise d'équipement, pénalités d'armure de sort et voies associées | `ProfileData`, `ProfileEquipmentRule`, `ProfileWeaponRules` |
| `paths/<type>.json` | Voies découpées uniformément par type (`racial`, `profile`, `prestige`, `domain`, `mage`, `historical_geo`, `historical_pro`), prérequis, rangs, `modifiers` V2 et compagnons | `PathData`, `ActionRank`, `RankModifiers`, `CompanionStatBlock` |
| `deities.json` | Registre des 52 divinités (Livre de Base & Atlas), armes sacrées, voies de domaine Compagnon et capacités divines | `DeityData`, `DivineAbilityDef` |
| `base/tables.json` | Tables aléatoires et référentiels d'aide à la création (idéaux, travers, coûts des caractéristiques) | `TablesData` |
| [`book-manifest.json`](file:///Users/etienne/Developments/COF2/src/data/book-manifest.json) | Index déterministe `id -> livre` pour toutes les collections (régénéré via `npm run data:manifest`) | — |

---

## 1. 🛡️ `src/data/equipment.json`

Le fichier [`src/data/equipment.json`](file:///c:/Users/egagnon/Personnel/Dev/COF2/src/data/equipment.json) est un objet JSON racine contenant **5 clés principales** :

```json
{
  "armorHierarchy": ["tissus", "cuir-simple", "..."],
  "armors": [ ... ],
  "weapons": [ ... ],
  "startingAdventurerKit": [ ... ],
  "adventurerGear": [ ... ]
}
```

- `adventurerGear` (`AdventurerGearItem[]`) : catalogue officiel LDB de matériel d'aventurier et de montures/véhicules (`id`, `name`, `price`, `category: "materiel" | "monture"`, `notes?`) utilisé pour l'ajout rapide dans l'inventaire.
- Côté Rust (`crates/cof2-core/src/rules.rs`), `ArmorStatic` expose `price` et `WeaponStatic` expose `price` et `two_handed_damage` pour le calcul des prix de qualité et des DM polyvalents à 2 mains.

### 1.1. `armorHierarchy` (`string[]`)
Liste ordonnée des identifiants d'armures de la plus légère à la plus lourde.
> **Important :** Lorsqu'un profil définit `maxArmorId: "cuir-renforce"`, le moteur autorise automatiquement toutes les armures situées avant ou à cet index dans `armorHierarchy`.

### 1.2. `armors` (`ArmorItem[]`)

| Champ | Type | Requis | Description & Règles de remplissage |
| :--- | :--- | :---: | :--- |
| `id` | `string` | ✅ | Identifiant unique en `kebab-case` (ex: `"chemise-mailles"`, `"petit-bouclier"`). |
| `name` | `string` | ✅ | Nom affiché dans l'interface (ex: `"Chemise de mailles"`). |
| `def` | `number` | ✅ | Bonus de Défense octroyé par l'armure ou le bouclier (ex: `4`). |
| `maxAgi` | `number \| null` | ✅ | Bonus maximal d'AGI applicable à la DEF avec cette pièce. Mettre `null` s'il n'y a aucune limite (ex: boucliers, vêtements). |
| `price` | `string` | ✅ | Prix formaté avec devise (`"pa"`, `"po"`, `"pc"` ou `"—"`). |
| `type` | `"armor" \| "shield"` | ✅ | Distingue une armure corporelle (`"armor"`) d'un bouclier (`"shield"`). |
| `equivalentArmorId` | `string` | ❌ | Identifiant de l'armure de référence dans `armorHierarchy` pour vérifier l'autorisation de port par profil (ex: `"cuir-simple"` pour la `"cotte-ecorce"`). |
| `restrictedToPeopleIds` | `string[]` | ❌ | Liste d'identifiants de peuples auxquels cette armure est réservée (ex: `["satyre"]` pour `"cotte-ecorce"`). |
| `notes` | `string` | ❌ | Notes ou règles spéciales affichées sous le sélecteur et injectées dans les notes situationnelles (ex: `"Pas de malus en natation, mais doit être réparée après chaque combat ou perd 1 en DEF."`). |

### 1.3. `weapons` (`WeaponItem[]`)

| Champ | Type | Requis | Description & Règles de remplissage |
| :--- | :--- | :---: | :--- |
| `id` | `string` | ✅ | Identifiant unique en `kebab-case` (ex: `"epee-longue"`, `"arc-court"`). |
| `name` | `string` | ✅ | Nom complet de l'arme (ex: `"Épée longue"`). |
| `category` | `"contact" \| "distance"` | ✅ | Catégorie d'attaque principale (`"contact"` utilise FOR par défaut, `"distance"` utilise AGI). |
| `damage` | `string` | ✅ | Formule de dés de dommages affichée (ex: `"1d8"`, `"2d4"`, `"1d6"`). |
| `twoHandedDamage` | `string` | ❌ | Formule de dommages lorsque l'arme est maniée à 2 mains (pour les armes ayant le tag `"polyvalente"`, ex: `"1d10"` sur l'épée bâtarde). |
| `maxDamageDice` | `number` | ✅ | Valeur maximale d'un dé de base (ex: `8` pour `1d8`, `4` pour `2d4`, `12` pour `1d12` ou `2d6`). Utilisé par le moteur pour vérifier les plafonds de profils et de peuples de petite taille. |
| `damageType` | `"T" \| "P" \| "C" \| "T/P" \| "C/P"` | ✅ | Type de dégâts : **T**ranchant, **P**erforant, **C**ontondant. |
| `hands` | `1 \| 2` | ✅ | Nombre de mains requis en usage normal (`1` ou `2`). |
| `critMin` | `number` | ✅ | Seuil minimal naturel sur le d20 pour déclencher un coup critique (`20` par défaut, `19` pour rapière/vivelame, `18` pour kriss). |
| `tags` | `WeaponTag[]` | ✅ | Tags déclaratifs de l'arme utilisés par les profils et les voies. Valeurs possibles : `'legere'`, `'lancer'`, `'allonge'`, `'deux-mains'`, `'polyvalente'`, `'epee'`, `'sabre'`, `'hache'`, `'marteau'`, `'masse'`, `'lance'`, `'baton'`, `'arc'`, `'arbalete'`, `'poudre'`, `'fronde'`, `'mains-nues'`, `'escrime'`, `'duelliste'`, `'danseur'`, `'outil'`. |
| `range` | `string` | ❌ | Portée affichée pour les armes à distance ou lançables (ex: `"30 m"`, `"Contact (ou 10 m)"`). |
| `throwRange` | `string` | ❌ | Portée de lancer explicite pour une arme de contact ayant le tag `"lancer"` (ex: `"10 m"`). |
| `smallRaceReplacementId` | `string` | ❌ | Identifiant de l'arme de remplacement automatique lors de l'attribution de l'équipement de départ à un peuple de petite taille (ex: `"epee-courte"` sur `"rapiere"`). |
| `attackStat` | `StatCode` | ❌ | Caractéristique d'attaque par défaut spécifique à l'arme (ex: `"AGI"` pour `fouet` et `fouet-de-guerre`, au lieu de `"FOR"` pour une arme de contact). |
| `damageStat` | `StatCode \| null` | ❌ | Caractéristique ajoutée aux DM (remplace la règle par défaut `"FOR"` au contact / aucune à distance). Mettre `null` pour n'ajouter aucun modificateur (ex: `fouet`, `fouet-de-guerre`, `stylet`) ou `"AGI"` (ex: `tribaton`). |
| `price` | `string` | ❌ | Prix de l'arme (ex: `"5 pa"`, `"12 po"`). |
| `notes` | `string` | ❌ | Propriétés textuelles affichées en rappel (ex: `"Critique 19-20, arme d'escrime et légère"`). |

#### Exemple complet (`WeaponItem` V2)
```json
{
  "id": "rapiere",
  "name": "Rapière",
  "category": "contact",
  "damage": "1d6",
  "maxDamageDice": 6,
  "damageType": "P",
  "hands": 1,
  "critMin": 19,
  "tags": ["legere", "epee", "escrime", "duelliste"],
  "smallRaceReplacementId": "epee-courte",
  "price": "5 pa",
  "notes": "Critique 19-20, arme d'escrime et légère"
}
```

---

## 2. 🧝 `src/data/peoples.json`

Le fichier [`src/data/peoples.json`](file:///c:/Users/egagnon/Personnel/Dev/COF2/src/data/peoples.json) contient un tableau `PeopleData[]` décrivant chaque peuple jouable. La voie raciale n'est jamais dupliquée dans `peoples.json` : elle est référencée via `racialPathId` et stockée dans [`paths.json`](file:///c:/Users/egagnon/Personnel/Dev/COF2/src/data/paths.json).

### 2.1. Structure d'un Peuple (`PeopleData`)

| Champ | Type | Requis | Description & Règles de remplissage |
| :--- | :--- | :---: | :--- |
| `id` | `string` | ✅ | Identifiant unique en `kebab-case` (ex: `"elfe-sylvain"`, `"ame-forgee"`). |
| `name` | `string` | ✅ | Nom affiché (ex: `"Elfe sylvain"`). |
| `source` | `"base" \| "compagnon" \| "couronne"` | ✅ | Indique l'ouvrage d'origine du peuple. Pilote le filtrage via *Options* (par livre) et l'affichage du badge source (aucun badge pour `"base"`). |
| `canonicalId` | `string` | ❌ | Identifiant canonique partagé entre révisions d'un même peuple (ex. `demi-ogre`, `farfadet`, `fee`, `gobelin`, `kobold`). |
| `supersededBy` | `{ book: BookSource, id: string }` | ❌ | Désigne la révision plus récente remplaçant ce peuple à la création (masquée si le livre cible est actif) et proposant la conversion opt-in (`upgrade_character_people_revision`). |
| `maxStats` | `Partial<Record<StatCode, number>>` | ❌ | Plafond de caractéristique totale **à la création uniquement** (`base + racialMod <= maxCap` dans `validate_step_3_stats` et `auto_assign_characteristic_array` ; non appliqué dans `stats.rs` après la création). Utilisé pour `fee`/`fee-couronne` (`FOR: -2`) et `farfadet`/`lutin-couronne` (`FOR: -1`). |
| `fixedSex` | `"Masculin" \| "Féminin" \| "Asexué"` | ❌ | Genre imposé au peuple (verrouillé dans `apply_racial_defaults`, validé à l'étape 6, normalisé par `upgrade_people_revision` et appliqué en lecture seule dans `Step6Identity` / `BioTab`). `"Asexué"` est réservé aux peuples qui le déclarent (`automaton`). |
| `description` | `string` | ✅ | Texte d'ambiance / lore du peuple. |
| `stats` | `Partial<Record<StatCode, number>>` | ❌ | Modificateurs raciaux **fixes** de caractéristiques (sans répétition).<br>• Ex (Elfe haut) : `{ "FOR": -1 }`<br>• Ex (Minotaure) : `{ "FOR": 2, "VOL": 1, "INT": -2, "CHA": -2 }`<br>• Ex (Fée) : `{ "AGI": 1, "CHA": 1, "CON": -1, "FOR": -2 }` |
| `statChoices` | `RacialStatChoice[]` | ❌ | Choix raciaux de caractéristiques de type **« OU »** (`{ value: number, options: (StatCode \| 'ANY_LOWEST')[] }`).<br>• Choix bonus (+1) : `[{ "value": 1, "options": ["INT", "CHA"] }]`<br>• Choix bonus & malus : `[{ "value": 1, "options": ["PER", "CHA"] }, { "value": -1, "options": ["FOR", "CON"] }]`<br>• Humain : `[{ "value": 1, "options": ["ANY_LOWEST"] }]` |
| `startingAge` | `string` | ✅ | Âge initial indicatif (ex: `"20 ans"`). |
| `lifeExpectancy` | `string` | ✅ | Espérance de vie indicative (ex: `"80 ans"`). |
| `heightRange` | `string` | ✅ | Fourchette de taille (ex: `"1,50 m à 2,00 m"`). |
| `weightRange` | `string` | ✅ | Fourchette de poids (ex: `"50 kg à 100 kg"`). |
| `physicalTraits` | `string` | ✅ | Description physique typique pré-remplie sur la fiche. |
| `defaultLanguages` | `string` | ✅ | Langues de départ du peuple (ex: `"Commun, Sylvestre"`). |
| `interpretationTip` | `string` | ✅ | Conseil de roleplay affiché dans l'étape 1 du Wizard. |
| `racialPathId` | `string \| null` | ✅ | Identifiant de la voie de peuple dans `paths.json` (ex: `"voie-du-nain"`), ou `null` pour le Demi-elfe qui utilise `selectableRacialPaths`. |
| `selectableRacialPaths` | `string[]` | ❌ | Uniquement pour les peuples pouvant choisir leur voie culturelle (ex: Demi-elfe : `["voie-de-l-humain", "voie-de-l-elfe-haut", "voie-de-l-elfe-sylvain", "voie-du-demi-elfe"]`). |
| `equipmentRules` | `PeopleEquipmentRules` | ❌ | Contraintes et bonus morphologiques liés à la taille du peuple. |

#### Exemples d'encodage des modificateurs raciaux (`stats` & `statChoices`)
```json
// 1. Peuple avec modificateurs fixes uniquement (ex: Minotaure)
"stats": {
  "FOR": 2,
  "VOL": 1,
  "INT": -2,
  "CHA": -2
}

// 2. Peuple avec modificateurs fixes ET choix "OU" (ex: Frouïn)
"stats": {
  "CON": 1,
  "FOR": -1,
  "CHA": -1
},
"statChoices": [
  { "value": 1, "options": ["AGI", "PER"] }
]

// 3. Peuple avec uniquement des choix "OU" (ex: Demi-elfe)
"statChoices": [
  { "value": 1, "options": ["PER", "CHA"] },
  { "value": -1, "options": ["FOR", "CON"] }
]
```

### 2.2. Sous-objet `equipmentRules` (`PeopleEquipmentRules`)

| Champ | Type | Description |
| :--- | :--- | :--- |
| `forbiddenWeaponIds` | `string[]` | Liste d'IDs d'armes totalement interdites au peuple (ex: `["rapiere", "arc-long"]` pour les petites tailles). |
| `maxDamageDice` | `number` | Dé de dégâts maximal autorisé (ex: `10` interdit les armes `1d12`/`2d6` aux Halfelins/Gnomes ; `6` limite les Fées/Farfadets à `1d6` max). |
| `maxOneHandedDamageDice` | `number` | Dé maximal maniable à 1 main pour les très petites tailles (ex: `4` pour Fées et Farfadets : toute arme `> 1d4` doit être tenue à 2 mains). |
| `twoHandedMinDamageDice` | `number` | Seuil de dé à partir duquel une arme à 1 main doit être maniée à 2 mains (ex: `8` : les armes à `1d8` ou `1d10` requièrent 2 mains). |
| `twoHandedWeaponIds` | `string[]` | Liste explicite d'armes devant être maniées à 2 mains par ce peuple (ex: Nain : `["epee-batarde"]`). |
| `sizeDefenseBonus` | `number` | Bonus passif inné à la Défense lié à la très petite taille (ex: `2` pour Farfadet et Fée). |
| `sizeNotes` | `string[]` | Rappels tactiques de taille ajoutés aux notes situationnelles du personnage (ex: `["Très petite taille : +2 DEF inné, +5 discrétion"]`). |
| `preferredArmorId` | `string` | Armure culturelle équipée par défaut à la place de l'armure standard du profil si ce dernier autorise ce palier d'armure (ex: `"cotte-ecorce"` pour le Satyre). |
| `summary` | `string` | Texte explicatif affiché en alerte dans l'onglet Combat. |

---

## 3. ⚔️ `src/data/profiles.json`

Le fichier [`src/data/profiles.json`](file:///c:/Users/egagnon/Personnel/Dev/COF2/src/data/profiles.json) contient un tableau `ProfileData[]` représentant les 19 profils officiels (14 du Livre de Base + 5 du Compagnon).

### 3.1. Structure d'un Profil (`ProfileData`)

| Champ | Type | Requis | Description & Règles de remplissage |
| :--- | :--- | :---: | :--- |
| `id` | `string` | ✅ | Identifiant unique en `kebab-case` sans accent (ex: `"pretre"`, `"rodeur"`, `"forgesort"`). |
| `name` | `string` | ✅ | Nom affiché (ex: `"Prêtre"`, `"Rôdeur"`). |
| `source` | `"base" \| "compagnon"` | ✅ | Source du profil (`"base"` ou `"compagnon"`). Pilote le filtrage via *Options > Compagnon > Profils*, le badge `Compagnon` et le suffixe `[Compagnon]` dans les menus d'hybridation. |
| `family` | `"Combattants" \| "Aventuriers" \| "Mystiques" \| "Mages" \| null` | ✅ | Famille de profil déterminant les PV/DR/PC par défaut, les bonus de création Mage et l'éligibilité aux voies de prestige (`null` pour le **Psionique**, qui choisit sa famille à la création). |
| `isFamilySelectable` | `boolean` | ❌ | `true` uniquement pour le **Psionique** qui choisit sa famille à la création. |
| `hpPerLevel` | `number` | ❌ | Surcharge optionnelle des PV gagnés par niveau (sinon hérités de `tables.json#profileFamilies`) : ex. `4` pour le **Primaliste** et le **Psionique**. |
| `canUseVoieDuMage` | `boolean` | ❌ | Surcharge optionnelle d'accès à la *Voie du mage* (sinon hérité de `tables.json#profileFamilies`) : `false` pour le **Primaliste** et le **Psionique**. |
| `tagline` | `string` | ✅ | Phrase d'accroche courte affichée sur la carte du profil. |
| `description` | `string` | ✅ | Description détaillée du profil et de son rôle en groupe. |
| `weaponsAndArmor` | `string` | ✅ | Description textuelle de la maîtrise d'armes et d'armures. |
| `startingEquipment` | `string` | ✅ | Description textuelle de l'équipement de départ. |
| `paths` | `string[]` | ✅ | Tableau contenant **exactement 5 identifiants** de voies de profil présentes dans `paths.json`. |
| `optionalPaths` | `string[]` | ❌ | Voies supplémentaires (Atlas) pouvant remplacer une des 5 voies habituelles dès le niveau 1 (ex: `magicien`, `sorcier`, `pretre` maléfique), activées individuellement via la règle Atlas dans *Options*. |
| `equipmentRules` | `ProfileEquipmentRule` | ✅ | Règles déclaratives de maîtrise d'armures, de boucliers, de magie en armure et d'armes. |
| `defaultEquipment` | `ProfileDefaultEquipment` | ✅ | Équipement attribué automatiquement à la sélection du profil. |

### 3.2. Sous-objet `equipmentRules` (`ProfileEquipmentRule`)

```json
"equipmentRules": {
  "maxArmorId": "chemise-mailles",
  "maxSpellcastingArmorDef": 2,
  "shieldPermission": "any",
  "summaryArmor": "Chemise de mailles max (DEF +4)",
  "summaryShield": "Tous les boucliers",
  "summaryWeapons": "Armes à 1 main et armes à distance",
  "weaponRules": {
    "maxHands": 1,
    "forbidPowder": true
  }
}
```

- `maxArmorId` (`string | null`) : ID de l'armure maximale autorisée dans `armorHierarchy`, ou `null` si aucune armure n'est permise (ex: Magicien, Moine).
- `maxSpellcastingArmorDef` (`number | null`) :
  - `null` : Peut lancer des sorts en **n'importe quelle armure** sans pénalité de PM (ex: Prêtre).
  - `3` : Peut lancer des sorts jusqu'au cuir renforcé (DEF +3) sans pénalité (ex: Barde).
  - `2` : Peut lancer des sorts jusqu'au cuir simple (DEF +2) sans pénalité (ex: Druide, Forgesort).
  - `0` : Toute armure applique une pénalité en PM égale à son bonus de DEF (ex: Magicien, Ensorceleur, Sorcier).
- `shieldPermission` (`"none" | "small" | "any"`) :
  - `"none"` : Aucun bouclier autorisé
  - `"small"` : Petit bouclier uniquement (`"petit-bouclier"`)
  - `"any"` : Petit et grand bouclier autorisés
- `weaponRules` (`ProfileWeaponRules`) — toutes les clés sont optionnelles et combinables :
  - `allowedCategories`: `["contact"]` (interdit les armes à distance, ex: Chevalier)
  - `allowedDamageTypes`: `["C"]` (autorise uniquement les armes contondantes, ex: Prêtre)
  - `forbidPowder`: `true` (interdit les armes avec le tag `"poudre"`)
  - `forbidCrossbows`: `true` (interdit les armes avec le tag `"arbalete"`)
  - `forbidImprovedCrit`: `true` (interdit les armes dont `critMin < 20`, ex: Psionique)
  - `forbiddenTags`: `WeaponTag[]` (interdit toute arme possédant l'un de ces tags, ex: `["arc", "arbalete", "poudre", "fronde"]` pour le Parangon qui n'accepte à distance que les armes de jet `"lancer"`)
  - `maxHands`: `1` (interdit toutes les armes à 2 mains, ex: Barde, Ensorceleur)
  - `maxHandsMelee`: `1` (interdit les armes de contact à 2 mains tout en autorisant les armes à distance à 2 mains et `allowedExceptionWeaponIds`, ex: Prêtre, Rôdeur)
  - `explicitAllowedWeaponIds`: `string[]` (liste blanche stricte d'IDs d'armes, ex: Magicien, Druide)
  - `maxDamageDice`: `number` (plafond de dé de dégâts, ex: `6` pour le Voleur)
  - `allowedExceptionWeaponIds`: `string[]` (exceptions autorisées malgré `maxDamageDice` ou `maxHandsMelee`, ex: `["rapiere", "arc-court"]` pour le Voleur, `["baton", "baton-ferre"]` pour le Prêtre)

---

## 4. 🌟 `src/data/paths.json`

Le fichier [`src/data/paths.json`](file:///c:/Users/egagnon/Personnel/Dev/COF2/src/data/paths.json) regroupe les **231 voies** du jeu sous forme d'un tableau `PathData[]`.

### 4.1. En-tête d'une Voie (`PathData`)

| Champ | Type | Requis | Description & Règles de remplissage |
| :--- | :--- | :---: | :--- |
| `id` | `string` | ✅ | Identifiant unique en `kebab-case` commençant par `"voie-"` (ex: `"voie-du-bouclier"`, `"voie-du-domaine-arcanna"`). |
| `name` | `string` | ✅ | Nom complet de la voie (ex: `"Voie du bouclier"`). |
| `type` | `"profile" \| "racial" \| "domain" \| "prestige" \| "mage" \| "historical_geo" \| "historical_pro"` | ✅ | Catégorie mécanique de la voie :<br>• `"profile"` : Voie standard d'un profil (rangs 1 à 5)<br>• `"racial"` : Voie de peuple (rangs 1 à 5)<br>• `"domain"` : Voie de domaine divin de Prêtre (rangs 1 à 5)<br>• `"prestige"` : Voie de prestige de haut niveau (rangs 4 à 8, ou 3 à 7 pour Familier fantastique)<br>• `"mage"` : Voie de remplacement de peuple réservée à la famille des Mages (`"voie-du-mage"`)<br>• `"historical_geo"` : Voie d'origine géographique de l'Atlas (rangs 1 à 5)<br>• `"historical_pro"` : Voie professionnelle de l'Atlas (rangs 1 à 5) |
| `source` | `"base" \| "compagnon" \| "atlas"` (`PathSource`) | ❌ | Ouvrage d'origine de la voie :<br>• `"base"` : Livre de Base (132 voies, dont `voie-du-mage` et les 54 voies de prestige du LDB)<br>• `"compagnon"` : Le Compagnon (77 voies activables par catégorie dans *Options > Compagnon* — *Peuples*, *Profils*, *Voies de prestige*, *Voies de domaines de prêtre* : 17 peuples + `voie-du-demi-elfe`, 5 profils, 32 domaines divins `voie-du-domaine-*`, 2 voies de prestige `voie-de-l-entite` et `voie-des-mutations`)<br>• `"atlas"` : Atlas d'Osgild (22 voies optionnelles : 4 voies d'Arcanes, `voie-de-la-corruption`, 9 voies d'origine géographique et 8 voies professionnelles activées via `appOptions.atlasRules.historicalPaths`) |
| `owner` | `string` | ❌ | Nom du profil, du peuple ou de la famille propriétaire. |
| `familyRestriction` | `ProfileFamily \| "All"` | ❌ | Pour les voies de `"prestige"` : restreint l'accès à une famille de profils ou `"All"`. |
| `prerequisites` | `PrestigePrerequisites` | ❌ | Prérequis déclaratifs pour les voies de `"prestige"` : `{ minLevel: number, allowedFamilies?: ProfileFamily[] \| 'All', minProfilePathsAtRank?: { count: number, rank: number } }`. |
| `deity` | `string` | ❌ | **Requis si `type === "domain"`** : Nom de la divinité (ex: `"Axënder"`). |
| `domainTitle` | `string` | ❌ | **Requis si `type === "domain"`** : Titre du domaine (ex: `"Dieu de l'honneur et de la guerre"`). |
| `symbolDesc` | `string` | ❌ | **Requis si `type === "domain"`** : Description du symbole sacré. |
| `sacredWeapon` | `string` | ❌ | **Requis si `type === "domain"`** : Nom textuel de l'arme sacrée. |
| `sacredWeaponIds` | `string[]` | ❌ | **Requis si `type === "domain"`** : Liste explicite des IDs d'armes dans `equipment.json` correspondant à l'arme sacrée du dieu (ex: `["epee-longue"]`). |
| `ranks` | `ActionRank[]` | ✅ | Tableau des **5 capacités** de la voie. |

---

### 4.2. Structure d'un Rang de Capacité (`ActionRank`)

| Champ | Type | Requis | Description & Règles de remplissage |
| :--- | :--- | :---: | :--- |
| `rank` | `number` | ✅ | Numéro du rang (`1` à `5` pour les voies classiques ; `4` à `8` ou `3` à `7` pour les voies de prestige). |
| `title` | `string` | ✅ | Titre propre de la capacité (sans les sigles `(L)`, `(A)`, `*` qui sont portés par les booléens ci-dessous). |
| `actionType` | `"Action" \| "Limitée" \| "Attaque" \| "Mouvement" \| "Gratuite"` | ✅ | Type d'action principal affiché sur le badge. |
| `isSpell` | `boolean` | ✅ | `true` si la capacité est un **sort** (`*` dans les règles). Chaque sort acquis augmente le total de PM/PE de +1 et consomme des PM/PE (sauf si `grantsMana: false`). |
| `grantsMana` | `boolean` | ❌ | `false` si le sort ne confère aucun point de mana (défaut : `true`). |
| `isLimited` | `boolean` | ✅ | `true` si la capacité nécessite une action **Limitée (L)**. |
| `isAttack` | `boolean` | ✅ | `true` si la capacité est une action d'**Attaque (A)**. |
| `isMovement` | `boolean` | ✅ | `true` si la capacité est une action de **Mouvement (M)**. |
| `isFreeAction` | `boolean` | ✅ | `true` si la capacité est une action **Gratuite (G)**. |
| `isPassive` | `boolean` | ✅ | `true` si la capacité est purement passive (aucune action requise). |
| `scalingDieTargetIndexed` | `boolean` | ❌ | `true` si le dé évolutif `d4°` de la capacité est indexé sur le niveau/NC de la cible ou d'un allié plutôt que sur le PJ (reste affiché en `d4°` brut). |
| `description` | `string` | ✅ | Texte complet des règles de la capacité. |
| `modifiers` | `RankModifiers` | ❌ | Objet déclaratif V2 permettant au moteur d'appliquer automatiquement tous les bonus de la capacité (voir section 4.3). |
| `companions` | `CompanionStatBlock[]` | ❌ | Cartes de créatures, familiers, montures ou invocations associées à ce rang (voir section 4.4). |

---

### 4.3. Le Bloc `modifiers` V2 (`RankModifiers`) — Automatisation du Moteur

Le bloc `modifiers` unifié en V2 remplace toutes les anciennes propriétés fragmentées par un modèle déclaratif composable.

#### A. Bonus de caractéristiques (`stats`)
Ajoute un bonus permanent à une ou plusieurs caractéristiques :
```json
"modifiers": {
  "stats": { "FOR": 1, "CON": 1 }
}
```

#### B. Tableau unifié de bonus scalaires et conditionnels (`bonuses: ScalingBonusRule[]`)
Chaque règle de `bonuses` cible une statistique dérivée (`target`) et peut combiner une valeur fixe (`flat`), un ratio par rang dans la voie (`perRank`), un ratio par niveau de personnage (`perLevel`), des paliers de rang (`atRank`), des paliers de niveau (`atLevel`), une caractéristique (`stat`), un plafond (`cap`) et une condition d'équipement (`condition`) :

| Clé de `ScalingBonusRule` | Valeurs possibles | Exemple d'usage |
| :--- | :--- | :--- |
| `target` | `'defense'`, `'hp'`, `'initiative'`, `'pc'`, `'dr'`, `'pm'`, `'damageReduction'`, `'atkContact'`, `'atkDistance'`, `'atkMagic'`, `'dmContact'`, `'dmDistance'`, `'dmMagic'`, `'critRange'`, `'scalingDieStep'` | Statistique dérivée à modifier (`scalingDieStep` augmente le cran du dé évolutif `d4°`, ex. *Capacité d'apprentissage* du Demi-elfe). |
| `flat` | `number` | Bonus fixe (ex: `flat: 2`). |
| `stat` | `StatCode` | Ajoute le modificateur d'une caractéristique (ex: `stat: "CHA"` pour *Dentelles et rapière* ou `stat: "VOL"` pour *Ki*). |
| `perRank` | `number` | Multiplié par le nombre de rangs acquis dans cette voie (ex: `perRank: 1` pour `+1 PV par rang dans la voie`). |
| `perLevel` | `number` | Multiplié par le niveau du personnage (ex: `perLevel: 1` pour `+1 PV par niveau`). |
| `perProfileRank3` | `number` | Multiplié par le nombre de voies du profil propriétaire (principales + optionnelles) atteintes au rang 3+ (ex: *Esprit vide* du Parangon). |
| `perProfileRank4` | `number` | Multiplié par le nombre de voies du profil propriétaire atteintes au rang 4+ (ex: *Armure d'os* du Sorcier, *Perception héroïque* du Psionique). |
| `perProfileRank5` | `number` | Multiplié par le nombre de voies du profil propriétaire atteintes au rang 5+ (ex: *Esprit protecteur* du Chamane, *Divination* de l'Ensorceleur, *Tactiques de meute* du Rôdeur). |
| `atRank` | `Record<string, number>` | Valeur évoluant par palier de rang dans la voie (ex: `{ "1": 1, "3": 2, "5": 3 }`). |
| `atLevel` | `Record<string, number>` | Valeur évoluant par palier de niveau du personnage (ex: `{ "4": 2, "10": 3 }`). |
| `cap` | `'rank' \| number` | Plafonne le bonus au rang atteint dans la voie (`"rank"`) ou à un nombre fixe. |
| `condition` | `'noArmor' \| 'noShield' \| 'lightArmor' \| 'heavyArmor'` | Condition d'équipement requise pour activer le bonus (`noArmor`: DEF armure = 0 ; `lightArmor`: DEF armure <= 3 ; `heavyArmor`: DEF armure >= 6, ex. `plaques`/`plaque-complete`). |
| `nonStackingGroup` | `string` | Identifiant de groupe de non-cumul : pour un même `(target, nonStackingGroup)`, seul le bonus le plus élevé est appliqué (ex: `"familier_defense"` entre *Petit compagnon* et *Familier*). |
| `note` | `string` | Libellé de source affiché pour `damageReduction` (ex: `"sauf fer froid"`) ou `scalingDieStep` (ex: `"Capacité d'apprentissage"`). |

**Exemples concrets de `bonuses` :**
```json
// 1. Dentelles et rapière (Voie de la séduction R2) : +CHA en DEF sans armure, max rang dans la voie
"bonuses": [
  { "target": "defense", "stat": "CHA", "condition": "noArmor", "cap": "rank" }
]

// 2. Fils du roc (Voie du nain R4) : RD 2, passe à RD 3 au niveau 10
"bonuses": [
  { "target": "damageReduction", "flat": 2, "atLevel": { "10": 3 } }
]

// 3. Robustesse (Voie de la résistance R1) : +2 PV + 1 PV par rang dans la voie
"bonuses": [
  { "target": "hp", "flat": 2, "perRank": 1 }
]
```

#### C. Modificateurs et Maîtrises d'Armes Spécifiques (`weaponModifiers: WeaponModifierRule[]`)
Permet d'accorder la maîtrise (`grantProficiency`), un bonus d'attaque (`attackBonus`), un bonus de dégâts (`damageBonus`, `damagePerProfileRank5`), une caractéristique aux dégâts (`damageStatBonus`) ou une augmentation de plage de critique (`critRangeBonus`, `critRangePerProfileRank4`) à un ensemble d'armes ciblées par `tags`, `weaponIds` ou `category`. Les champs `damagePerProfileRank5` et `critRangePerProfileRank4` sont résolus par `cof2-core` selon le nombre de voies du profil propriétaire au rang 5+ ou 4+ (ex. *Poudre puissante* de l'Arquebusier, *Technique mortelle* du Parangon).

```json
// Voie du nain R2 (Armes de prédilection) : maîtrise +1 ATQ / +1 DM avec haches et marteaux
"weaponModifiers": [
  {
    "tags": ["hache", "marteau"],
    "grantProficiency": true,
    "attackBonus": 1,
    "damageBonus": 1,
    "note": "+1 ATQ et +1 DM avec haches et marteaux"
  }
]
```

```json
// Voie de l'elfe sylvain R3 (Archer émérite) : critique +1 aux arcs et maîtrise de l'arc court
"weaponModifiers": [
  {
    "tags": ["arc"],
    "critRangeBonus": 1,
    "note": "+1d4° DM en cas de critique à l'arc"
  },
  {
    "weaponIds": ["arc-court"],
    "grantProficiency": true
  }
]
```

#### D. Emprunt de Capacités Inter-Profils (`grantExternalAbility: ExternalAbilityGrantRule`)
Encode les capacités permettant au joueur de choisir une capacité issue d'un autre profil (ex: *Instinct guerrier* du Demi-orc, *Talent pour la magie* du Haut-elfe, *Adaptabilité* de l'Humain, *Voie du touche-à-tout*). L'onglet Capacités génère automatiquement un sélecteur interactif et le moteur applique les modificateurs et sorts de la capacité empruntée !

```json
"grantExternalAbility": {
  "allowedProfiles": ["barbare", "guerrier"],
  "maxRank": 1,
  "label": "Capacité de Barbare ou Guerrier (Rang 1)"
}
```
- `allowedProfiles` *(optionnel)* : tableau d'IDs de profils (`["magicien", "ensorceleur"]`) ou `"any"` (tous les profils).
- `allowedFamilies` *(optionnel)* : tableau de familles de profils (`["Aventuriers"]`) ou `"All"` (ex: *Voie du courtisan* R5).
- `maxRank` : rang maximal autorisé pour la capacité empruntée (`1`, `2`, `3`, etc.).
- `alternativeMaxRankNoArmor` *(optionnel)* : rang maximal autorisé si le personnage ne porte aucune armure (ex: `2` pour *Art mystique* du Moine).
- `ignoreArmorPenalty` *(optionnel)* : `true` si le sort emprunté ignore le malus d'armure aux PM (ex: *Touche-à-tout* R6 et R7).
- `grantsMana` *(optionnel)* : `false` si le sort emprunté ne rapporte aucun point de mana (ex: *Poudre de fée*, *Magie sauvage*, *Invisibilité* du Farfadet). Défaut : `true`.
- `maxFreeSpellArmorId` *(optionnel)* : identifiant de l'armure maximale permettant de lancer le sort emprunté sans pénalité d'armure (ex: `"cuir-renforce"`).
- `count` *(optionnel)* : nombre de capacités pouvant être empruntées (par défaut `1`).
- `label` *(optionnel)* : intitulé affiché au-dessus du sélecteur dans l'onglet Capacités.

#### E. Substitutions de Caractéristiques (`statSubstitutions`)
Permet de remplacer la caractéristique normalement utilisée pour l'attaque au contact, l'attaque à distance ou la Défense si la caractéristique de remplacement est plus élevée, avec support optionnel de `fallbackDefenseBonus` (ex: *Peau de pierre* de la Voie du pagne) :

```json
"statSubstitutions": [
  {
    "target": "defense",
    "replacementStat": "CON",
    "baseStat": "AGI",
    "sourceName": "Peau de pierre",
    "fallbackDefenseBonus": {
      "flat": 1,
      "atRank": { "4": 2 }
    }
  }
]
```

#### F. Choix Interactifs de Rang (`choiceOptions`)
Permet à l'utilisateur de choisir entre plusieurs options sur sa fiche (ex: +1 INT ou +1 CHA). Le champ `modifiers` est optionnel pour les choix purement descriptifs (ex: talent spécial de *Voie de l'expert* R3) :

```json
"choiceOptions": [
  {
    "id": "int",
    "label": "+1 INT",
    "modifiers": { "stats": { "INT": 1 } }
  },
  {
    "id": "cha",
    "label": "+1 CHA",
    "modifiers": { "stats": { "CHA": 1 } }
  }
]
```

---

#### Capacité externe & remplacement (`grantExternalAbility`)

Un rang peut accorder une capacité d'une autre voie. Deux modes :

- **Choix libre** (`allowedProfiles`, `maxRank`) : le joueur choisit toujours la capacité (ex: Demi-orc R2).
- **Remplacement si déjà possédée** : ajouter `defaultAbility: { pathId, rank }` (capacité accordée d'office). Si le personnage la possède déjà (acquise ou empruntée par un autre rang), le joueur doit choisir une capacité de remplacement : soit parmi `replacementAbilities` (liste explicite), soit parmi les rangs <= `maxRank` des voies de `allowedProfiles`, hors capacités déjà possédées. Résolu par `resolveExternalGrants()`; le choix est stocké dans `externalAbilityChoices["{pathId}_{rank}"]`.

```json
"grantExternalAbility": {
  "allowedProfiles": "any", "maxRank": 3,
  "defaultAbility": { "pathId": "voie-de-la-magie-universelle", "rank": 3 },
  "replacementAbilities": [
    { "pathId": "voie-de-l-air", "rank": 3 },
    { "pathId": "voie-de-l-envouteur", "rank": 3 }
  ]
}
```

#### Choix d'origine & gagne-pain « Diversité » (`humanDiversity`)

Le rang 1 de `voie-de-l-humain` (**Diversité**) utilise un champ structuré dédié `humanDiversity` (`HumanDiversityChoice`) sur `CharacterRecord` / `CharacterSheet` (au choix du joueur, sans tirage aléatoire) :
- `originId` : identifiant de l'origine (`"montagnard"`, `"citadin"`, `"campagnard"`, `"riverain"`, `"sauvage"`, `"nomade"`, ou `"custom"` pour une origine définie avec le MJ).
- `customOriginName`, `customDomain1`, `customDomain2` : renseignés lorsque `originId === "custom"`.
- `replacedDomainIndex` (`0` ou `1`) et `replacementTrade` : permettent de remplacer l'un des deux domaines d'origine par une origine sociale ou un gagne-pain hors profil (jamais applicable aux tests de combat).
- `historicalTradeBonus` *(mode Voies d'historique)* : intitulé du métier ou passe-temps bénéficiant du bonus unique `+5` lorsque `originId === "historical"`.
- Résolu par `resolveHumanDiversity()` dans [`humanDiversity.ts`](file:///Users/etienne/Developments/COF2/src/utils/humanDiversity.ts) et reflété dynamiquement dans les `situationalNotes` côté Rust et TypeScript.

#### G. Effets Dynamiques Calculés (`dynamicEffects: DynamicEffectRule[]`)
Permet de déclarer les valeurs effectives des sorts temporaires, soins/dégâts ponctuels ou compteurs narratifs évolutifs aux rangs 3, 4 et 5 (ex. *Attaque sournoise*, *Armure de mana*, *Récupération mineure/majeure*, *Arme à répétition*). Résolu côté Rust (`engine/rank_effects.rs`) dans `ComputedCharacterSheet.resolvedRankEffects: Record<string, string[]>` (indexé par `"{pathId}_{rank}"`, incluant aussi les pastilles `Actuel :` des bonus permanents évolutifs) et affiché dans `AbilityRankItem.tsx` et `PrintablePage2.tsx` via `<ScalingDiceText>`.

- Champs clés : `label`, `unit`, `valuePrefix?`, `suffix?`, `base?`, `atRank?`, `perRank?`, `perLevel?`, `perProfileRank3/4/5?`, `excludeSelfPath?` (*« dans une autre voie »*), `extraCountedPaths?` (ex. `["voie-du-mage"]`), `stat?`, `maxValue?`/`maxStat?`, `dicePrefix?`, `bonusStat?`/`bonusLevel?`, `durationStat?`/`durationUnit?`, `hideIfZero?`.

### 4.4. Compagnons, Familiers & Invocations (`companions: CompanionStatBlock[]`)

Chaque compagnon peut inclure des formules déclaratives (`defenseFormula`, `hpFormula`, `initiativeFormula`, `attacks[].attackFormula`) évaluées dynamiquement par le moteur Rust (`crates/cof2-core/src/engine/companion.rs`) et affichées via [`CompanionCard.tsx`](file:///Users/etienne/Developments/COF2/src/components/sheet/CompanionCard.tsx).

**Champs reconnus pour `CompanionFormula` :**
- `base?: number` — Valeur fixe de base.
- `perLevel?: number` — Multiplicateur appliqué au niveau du personnage (ne pas utiliser `perHeroLevel`).
- `perRank?: number` — Multiplicateur appliqué au rang maximal atteint dans la voie (ne pas utiliser `perRankInPath`).
- `perProfileRank5?: number` — Multiplicateur appliqué au nombre de voies du profil (propriétaire de la voie ou profil du personnage) atteintes au rang 5 (minimum 1, ex. masse `M` de la Monture géante).
- `profileRank5MinPathRank?: number` — Rang minimal requis dans la voie porteuse avant d'activer `perProfileRank5` (ex. `5` pour le *Loup* de `voie-du-compagnon-animal`).
- `stat?: StatCode` — Ajoute la caractéristique finale du personnage (`FOR`, `AGI`, `CON`, `PER`, `INT`, `VOL`, `CHA`).
- `heroStatRef?: 'initiative' | 'magicAttack' | 'contactAttack' | 'distanceAttack' | 'defense'` — Référence une statistique dérivée du personnage.
- `offset?: number` — Décalage additif fixe (positif ou négatif).

```json
"companions": [
  {
    "name": "Worg",
    "category": "Monture carnivore",
    "defense": "17",
    "defenseFormula": { "base": 17 },
    "hp": "Niv. du gobelin × 5",
    "hpFormula": { "base": 0, "perLevel": 5 },
    "initiative": "Init. du gobelin",
    "initiativeFormula": { "heroStatRef": "initiative", "offset": 0 },
    "attacks": [
      {
        "name": "Morsure (G)",
        "attackBonus": "Attaque magique + 2",
        "attackFormula": { "heroStatRef": "magicAttack", "offset": 2 },
        "damage": "1d4°+5"
      }
    ],
    "specialFeatures": [
      "En selle, le gobelin peut ordonner 1 attaque de morsure gratuite par round."
    ]
  }
]
```

---

## 5. 🎲 `src/data/tables.json`

Le fichier [`src/data/tables.json`](file:///c:/Users/egagnon/Personnel/Dev/COF2/src/data/tables.json) regroupe les tables d'aide à la création :
- `profileFamilies` : Table des règles par défaut des 4 familles (`Aventuriers`, `Combattants`, `Mages`, `Mystiques`), contenant pour chacune : `hpPerLevel`, `hd`, `bonusPC`, `bonusDR`, `hasMageBonus` (capacité de rang 2 offerte au niveau 1) et `canUseVoieDuMage` (accès à la *Voie du mage* en remplacement de la voie de peuple).
- `characteristicArrays` : Les 3 séries de valeurs standards officielles (*Polyvalent*, *Expert*, *Spécialiste*) avec `id`, `name`, `values` et `description`.
  > **Note d'intégration :** Le choix de série est persisté dans `CharacterSheet.statArrayPreset` (`'polyvalent' | 'expert' | 'specialiste' | 'achat'`, avec rétrocompatibilité pour `'libre'`) et détecté automatiquement via `detectCharacteristicArrayPreset(baseStats)` si absent. En mode `'achat'` (méthode par achat de l'Atlas : budget de 7 points, barème `+1`: 1, `+2`: 2, `+3`: 4, `+4`: 6, et jusqu'à 2 faiblesses à `-1` offrant chacune `+1` point supplémentaire), la validité est évaluée par `evaluatePointBuyStats(baseStats)`.
- `ideals` : Liste des 20 idéaux héroïques avec `id`, `name`, `description` et `example`.
- `flaws` : Liste des 20 travers avec `id`, `name` et `description`.
- `startingEquipmentNote` : Texte de rappel sur l'équipement gratuit au niveau 1.

---

## 6. 🧬 Modélisation & Décomposition Unitaire des Caractéristiques

Afin de garantir une traçabilité totale et une reconstruction déterministe à tout moment, le modèle du personnage (`CharacterSheet` / `CharacterRecord`) et les résultats dérivés (`ComputedCharacterStats` / `ComputedCharacterSheet`) décomposent chaque caractéristique (`FOR`, `AGI`, `CON`, `PER`, `INT`, `VOL`, `CHA`) en éléments unitaires distincts :

$$\text{Total (finalStats)} = \text{Valeur Initiale (baseStats)} + \text{Modificateur Peuple (racialBonusStats)} + \text{Autres Modificateurs (otherBonusStats)}$$

où $\text{otherBonusStats} = \text{pathBonusStats (capacités de voies)} + \text{manualBonusStats (ajustements manuels)} + \text{ageBonusStats (âge variable)} + \text{magicBonusStats (objets de puissance magiques)}$.

### 6.1. Stockage Unitaire Persistant (`CharacterSheet` / `CharacterRecord`)
- `baseStats: Record<StatCode, number>` : Valeurs initiales choisies lors de la création (issue d'une série officielle *Polyvalent*, *Expert*, *Spécialiste* ou saisie *Libre*).
- `racialStatChoices?: StatCode[]` : Choix dynamiques de caractéristiques effectués pour le peuple (ex: bonus ou malus au choix du Demi-elfe, Frouïn, etc.).
- `racialStatModifiers?: Record<StatCode, number>` : Dictionnaire persistant et synchronisé des modificateurs de peuple unitaires calculé par `computeRacialStatModifiers`.
- `manualStatBonuses?: Partial<Record<StatCode, number>>` : Ajustements manuels libres appliqués par le joueur via les boutons `+` / `-` de la fiche.
- `acquiredAbilities`, `pathRankChoices`, `externalAbilityChoices` : Voies et rangs acquis traçant les augmentations de caractéristiques issues des voies (ex: rang 4 ou rang 5 de certaines voies).

### 6.2. Décomposition Dérivée (`ComputedCharacterStats` / `ComputedCharacterSheet`)
Le moteur calcule et expose les 5 blocs unitaires pour chaque caractéristique :
1. `baseStats` : Valeur initiale brute.
2. `racialBonusStats` : Modificateur de peuple effectif (fixes + choix dynamiques).
3. `pathBonusStats` : Bonus passifs cumulés des voies.
4. `manualBonusStats` : Bonus ou malus manuels.
5. `otherBonusStats` : Somme de `pathBonusStats + manualBonusStats`.
6. `finalStats` : Total final calculé.

### 6.3. Affichage dans la Fiche de Personnage
Dans l'interface interactive ([`CharacteristicsCard.tsx`](file:///c:/Users/egagnon/Personnel/Dev/COF2/src/components/sheet/CharacteristicsCard.tsx)), l'étape 4 du wizard ([`Step4Stats.tsx`](file:///c:/Users/egagnon/Personnel/Dev/COF2/src/components/wizard/steps/Step4Stats.tsx)) et la fiche A4 imprimable ([`PrintableCharacterSheet.tsx`](file:///c:/Users/egagnon/Personnel/Dev/COF2/src/components/pdf/PrintableCharacterSheet.tsx)), chaque caractéristique présente :
- Une **grande case principale `TOTAL`** mettant en valeur le score effectif de jeu.
- **3 cases de détail réduites** disposées à côté :
  - **`Init.`** : Valeur initiale de base.
  - **`Peuple` / `RAC.`** : Modificateur racial.
  - **`Autres` / `AUT.`** : Autres modificateurs (voies et ajustements manuels, avec infobulle détaillée dans l'UI).

---

## 7. 🔍 Méthodologie d'Audit & Arbre de Décision pour l'Encodage d'une Capacité

Lorsque vous ajoutez ou vérifiez une capacité dans `paths.json`, suivez cet arbre de décision pour déterminer comment encoder ses effets mécaniques dans `modifiers` :

1. **La capacité augmente-t-elle définitivement une caractéristique (`FOR`, `AGI`, `CON`, `PER`, `INT`, `VOL`, `CHA`) ?**
   - Fixe -> `modifiers.stats: { "FOR": 1 }`
   - Au choix du joueur -> `modifiers.choiceOptions`
2. **La capacité donne-t-elle un bonus passif chiffré (`DEF`, `PV`, `Init`, `PC`, `DR`, `PM`, `RD`, `ATQ`, `DM`, `Crit`) ?**
   - Ajouter une entrée dans `modifiers.bonuses` (`ScalingBonusRule`).
   - Si le bonus dépend du rang dans la voie -> utiliser `perRank` ou `atRank`.
   - Si le bonus dépend du niveau du héros -> utiliser `perLevel` ou `atLevel`.
   - Si le bonus dépend du port d'armure -> utiliser `condition: "noArmor"` ou `"lightArmor"`.
3. **La capacité s'applique-t-elle uniquement à certaines armes (maîtrise, bonus d'ATQ/DM, critique 19-20) ?**
   - Ajouter une entrée dans `modifiers.weaponModifiers` (`WeaponModifierRule`) en ciblant `tags`, `weaponIds` ou `category`.
4. **La capacité permet-elle d'apprendre une capacité d'un autre profil ?**
   - Ajouter `modifiers.grantExternalAbility` (`allowedProfiles`, `maxRank`, `label`).
5. **La capacité permet-elle d'utiliser une autre caractéristique pour l'attaque, la Défense, les PC ou les PM ?**
   - Attaque / Défense -> `modifiers.statSubstitutions`
   - Points de Chance (PC) -> `modifiers.luckStatReplacement`
   - Points de Mana (PM) -> `modifiers.manaStatReplacement`
6. **La capacité invoque-t-elle ou accorde-t-elle un compagnon / familier / monture avec des statistiques ?**
   - Ajouter une entrée dans `rank.companions` avec ses formules `defenseFormula`, `hpFormula`, `initiativeFormula`, `attackFormula`.
7. **La capacité accorde-t-elle un bonus situationnel (ex: `+3 aux tests de discrétion`, `vision dans le noir`) ?**
   - Ajouter un résumé concis dans `modifiers.situationalNotes` pour qu'il apparaisse dans les rappels tactiques de la fiche.

### 6.1. ⚠️ Pièges Fréquents & Règles d'Or d'Encodage (Retours d'Audit)

- **Pas de bonus de caractéristique systématique au Rang 4 :** Contrairement à certaines éditions précédentes, toutes les voies n'accordent pas `+1` à une caractéristique au rang 4. N'encodez `modifiers.stats` (ou `choiceOptions`) **que si le texte de la capacité mentionne explicitement** une augmentation de caractéristique (ex: *"Il augmente sa valeur de [STAT] de +1"*). Les sorts ou attaques de rang 4 (*Foudre*, *Tempête de mana*, *Danse macabre*, etc.) ne doivent pas contenir de `modifiers.stats`.
- **Distinguer bonus passif permanent et effet actif/temporaire :** Ne placez dans `modifiers.bonuses` que les bonus **permanents** (ou dépendant uniquement du port d'armure/bouclier : `noArmor`, `lightArmor`, `noShield`). Les bonus temporaires liés à une action limitée, un sort, une posture ou une situation de combat (ex: *Charge*, *En joue*, *Frappe chirurgicale*, *Bouclier de la foi*) doivent figurer dans `modifiers.situationalNotes` et **jamais** dans `modifiers.bonuses`.
- **Centraliser les progressions par paliers sur le rang d'origine :** Lorsqu'une capacité de rang 1, 2 ou 3 indique *"Ce bonus passe à +2 au rang 3 et +3 au rang 5"* (ou *"+1 par rang dans la voie"*), encodez la progression avec `atRank` (ex: `"atRank": { "1": 1, "3": 2, "5": 3 }`) ou `perRank` **uniquement sur le rang d'origine**, et n'ajoutez jamais de `flat: 1` parasite sur les rangs ultérieurs de la voie.
- **Ne pas dédoubler `critRange` global et `weaponModifiers.critRangeBonus` :** Si une capacité augmente la plage de critique uniquement pour certaines armes (ex: arcs, armes d'escrime, armes à 1 main), utilisez exclusivement `weaponModifiers: [{ ..., "critRangeBonus": 1 }]` sans ajouter `bonuses: [{ "target": "critRange", "flat": 1 }]`.

---

## 7. ✅ Checklist de Validation après Modification d'un JSON

1. **Unicité des `id`** : Tous les `id` doivent être en `kebab-case`, sans caractères accentués ni espaces.
2. **Cohérence des clés étrangères** :
   - Chaque ID dans `profile.paths`, `profile.optionalPaths` et `people.racialPathId` doit exister dans `paths.json`.
   - Chaque ID d'arme dans `defaultWeaponIds`, `explicitAllowedWeaponIds`, `sacredWeaponIds` ou `weaponModifiers.weaponIds` doit exister dans `equipment.json`.
3. **Exécution des tests unitaires et du build** :
   ```bash
   npm test
   npm run build
   ```

---

## 8. 🛠️ Éditeur de Données Interne (`tools/data-editor/`)

Pour faciliter la maintenance, l'ajout et l'audit sans avoir à manipuler manuellement des centaines de lignes de JSON, un outil autonome de développement est disponible dans `tools/data-editor/`.

### 8.1. Lancement
```bash
npm run data:editor
```
Le serveur local Vite démarre sur `http://localhost:5180` avec ouverture automatique dans le navigateur.

### 8.2. Fonctionnalités Clés
- **Master-Detail ergonomique** : Navigation et recherche instantanée par type (`Voies`, `Profils`, `Peuples`, `Armures`, `Armes`, `Tables`).
- **Édition directe & sécurisée** : Lecture et écriture atomique dans `src/data/*.json`.
- **Sauvegarde automatique (`.bak`)** : Chaque écriture génère une copie horodatée dans `src/data/backups/` avec possibilité de restauration en 1 clic.
- **Tableau de Bord d'Audit relationnel** : Détecte immédiatement les erreurs de clés étrangères (voies introuvables, armes orphelines, IDs dupliqués) avec lien direct de correction.

---

## 9. 🗣️ Langues Maîtrisées, Alphabétisation & Talents Secondaires

Le moteur Rust (`crates/cof2-core`) calcule automatiquement les langues de départ, les emplacements bonus et l'alphabétisation dans `ComputedCharacterSheet.languagesInfo` (`LanguageSummary`) :

- **Référentiel des langues** : `Commun`, `Sylvestre`, `Runique`, `Noir parlé`, `Draconique`, `Abyssal`, `Célestien`, `Argotien`, `Profond`, `Aquarien`, `Ophidien`.
- **Langues automatiques (`automaticLanguages`)** :
  - `Commun` (sauf si `INT ≤ -2`, où le personnage ne parle que sa langue natale et quelques mots de commun) ;
  - Langue maternelle du peuple (dérivée de `peoples.json` hors `Commun`) ;
  - `Argotien` si la capacité *Voie de l'assassin R1* (`voie-de-l-assassin`) est acquise.
- **Alphabétisation (`literacy`)** : `illiterate` (`INT < 0`), `hesitant` (`INT = 0`), `literate` (`INT > 0` ou *Voie de la noblesse R1*).
- **Emplacements bonus (`bonusLanguageSlots`)** :
  - `max(0, INT)` + `1` (*Voie de la noblesse R1*, Chevalier) + `rang - 1` (*Voie du diplomate R2–R5*, Caravanier *Polyglotte*).
  - **Coût de l'Argotien (`argotienSlotCost`)** : `1` emplacement pour `voleur`, `barde` ou *Voie de l'assassin R1*, sinon `2` emplacements.
  - **Talents secondaires (`secondaryTalents: string[]`)** : option MJ permettant de remplacer 1 langue bonus par un talent secondaire / loisir (`+3` sur les tests concernés).
- **Montée de niveau & Rollback** : `LevelProgressionStep` trace `languagesLearned`, `secondaryTalentsLearned`, `pathRankChoices`, `externalAbilityChoices` et `previousHalfHpPending` afin d'appliquer et d'annuler proprement les apprentissages et l'état de demi-PV en attente par niveau.

---

## 10. ⛪ `src/data/deities.json` (Divinités, Voies de Domaine & Capacités Divines)

Le fichier `src/data/<livre>/deities.json` répertorie les **52 divinités** officielles utilisées par les **Prêtres spécialistes** (`DeityData[]`) : **32 divinités** dans `base/deities.json` (sans distinction d'alignement en Livre de base seul, dont *Hellion* et *Méphistère*, alignées sur les 32 Voies de Domaine du Compagnon) et **20 nouvelles divinités** maléfiques/discrètes dans `atlas/deities.json` (lorsque l'option Atlas `evilDeities` est active, *Hellion* et *Méphistère* sont reclassés avec ces 20 divinités pour former les 30 protectrices/neutres + 22 maléfiques/discrètes) :

| Champ | Type | Requis | Description & Règles de remplissage |
| :--- | :--- | :---: | :--- |
| `id` | `string` | ✅ | Identifiant unique en `kebab-case` (ex: `"arcanna"`, `"khalima"`). |
| `name` | `string` | ✅ | Nom affiché de la divinité (stocké dans `CharacterRecord.deity`). |
| `domainTitle` | `string` | ✅ | Titre / sphère d'influence (ex: `"Déesse de la magie blanche"`). |
| `symbolDesc` | `string` | ✅ | Description du symbole sacré (ex: `"Une étoile"`). |
| `sacredWeapon` | `string` | ✅ | Libellé de l'arme sacrée affichée sur la fiche et le PDF. |
| `sacredWeaponIds` | `string[]` | ✅ | Identifiants d'armes dans `equipment.json` automatiquement maîtrisés par le prêtre spécialiste. |
| `source` | `"base" \| "atlas"` | ✅ | Source de la divinité (`"base"` ou `"atlas"` pour les divinités maléfiques/discrètes). |
| `alignmentGroup` | `"protective" \| "evil"` | ✅ | Catégorie d'affichage dans le sélecteur de divinité. |
| `domainPathId` | `string \| null` | ✅ | Identifiant de la `Voie de Domaine` du Compagnon (`voie-du-domaine-*`), ou `null` pour les divinités sans voie de domaine dédiée. |
| `divineAbility` | `DivineAbilityDef` | ✅ | Référence de la capacité divine de prêtre spécialiste : `{ sourcePathId: string \| null, rank: number, customRank?: ActionRank }` (utilise `customRank` pour les règles spéciales comme *Agag*). |

- **Articulation Domaine vs Capacité divine :** Lorsque l'option *Compagnon > Voies de domaines de prêtre* est active et que `domainPathId` est renseigné, la divinité octroie sa *Voie de Domaine* (en remplacement de la voie de peuple). Sinon, le prêtre conserve sa voie de peuple et substitue une capacité de profil du rang correspondant (`CharacterRecord.divineAbilityReplacedPathId`) par `divineAbility` via `get_effective_rank` (`crates/cof2-core/src/engine/paths.rs`).

---

## 11. 🧭 Options Atlas : Voies d'historique & Malus d'armure

Lorsque l'option `appOptions.atlasRules.historicalPaths` ([`sourceBooks.ts`](file:///Users/etienne/Developments/COF2/src/config/sourceBooks.ts)) est activée :
- **`CharacterRecord`** persiste `useHistoricalPaths?: boolean | null`, `wildElfAlias?: boolean | null` (alias cosmétique *Elfe sauvage*), `expertProfession?: string | null`, `expertSpecialTalent?: string | null` et `humanDiversity.historicalTradeBonus?: string | null` (`originId === "historical"`).
- **`LevelProgressionStep`** trace `externalAbilityChoices?: Partial<{ [key in string]: AcquiredAbility }>` et `previousHalfHpPending?: boolean | null` pour permettre un rollback complet des capacités externes empruntées (ex: *Voie du courtisan* R5) et du report de demi-PV des hybrides (`halfHpPending`).
- **Validation stricte du compendium (`crates/cof2-core/src/rules.rs`)** : au chargement (`RulesDatabase::load_embedded()` / `RulesDatabase::global()`), les champs clés du compendium JSON (`type`, `category`, `shieldPermission`, `target`, `condition`, `weaponFilter`, `cap`, `damageStat`, `atRank`/`atLevel`) sont validés via des enums Serde stricts et des tables numériques pré-triées.
- **`ComputedCharacterSheet`** expose `isHistoricalMode?: boolean`, `baseArmorPenalty?: number` (DEF de l'armure portée selon les règles officielles) et `armorPenalty?: number` (malus effectif aux tests d'AGI/CON après réductions par *Seconde peau* et division par 2 arrondie à l'inférieur par *Campagnes R4*).

---

## 12. 🔐 Détection des Ouvrages Requis & Déverrouillage (`ExtensionBookId`)

- **`ComputedCharacterSheet.requiredBooks?: ExtensionBookId[]`** (`"atlas" | "compagnon"`, ordre canonique) est calculé par `detect_required_books` dans [`crates/cof2-core/src/books.rs`](file:///Users/etienne/Developments/COF2/crates/cof2-core/src/books.rs) :
  - **Atlas (`"atlas"`)** : `statArrayPreset` valant `"achat"` ou `"libre"`, `startingAgeCategory` renseigné, `useHistoricalPaths === true`, divinité résolue avec `source === "atlas"`, ou toute voie référencée (`selectedPathIds`, `acquiredAbilities`, `externalAbilityChoices`, `progressionHistory`) ayant `source === "atlas"`.
  - **Compagnon (`"compagnon"`)** : peuple (`peopleId`), profil principal (`profileId`), profil secondaire hybride (`secondaryProfileId`) ou toute voie référencée ayant `source === "compagnon"` (sans faux positif sur `voie-du-mage`, dont `source === "base"`).
- **Source des peuples et profils (`crates/cof2-core/src/rules.rs`)** : `PeopleStatic` et `ProfileStatic` désérialisent désormais le champ `#[serde(default)] pub source: Option<String>`.
- **Persistance locale du déverrouillage (`UnlockedBooksState`)** : côté Web, la clé `localStorage` `cof2_unlocked_books` (`UnlockedBooks = Record<ExtensionBookId, boolean>`) est stockée séparément de `cof2_app_options` (`src/config/sourceBooks.ts`) avec écriture monotone (`mergeUnlockedBooks`, jamais `true` → `false`) et synchronisation inter-onglets (`storage`). Côté Desktop Tauri, l'état est en outre persisté atomiquement sur disque dans `app_config_dir()/unlocked-books.json` (`UnlockedBooksStorage` dans `crates/cof2-storage`) avec migration automatique depuis `localStorage`. Lorsqu'un ouvrage est verrouillé, `sanitizeOptionsForUnlocks` force toutes ses règles à `false` dans les options effectives.

---

## 13. ✨ Personnalisation d'Équipement & Objets Magiques (`magic_items.rs`)

- **Champs persistés sur `CharacterRecord`** (tous `#[serde(default)]` pour rétrocompatibilité totale des fichiers `.cof2`) :
  - `equippedArmorCustom?: ArmorCustomization | null` & `equippedShieldCustom?: ArmorCustomization | null` (`customName`, `tier: "standard" | "quality" | "magic"`, `magicBonus`, `properties: DefenseMagicProperty[]`, `identified`, `notes`).
  - `armorCustomizations?: Partial<{ [key in string]: ArmorCustomization }>` (`HashMap<String, ArmorCustomization>` côté Rust, `#[serde(default)]`) : dictionnaire persistant indexé par identifiant d'armure/bouclier afin de conserver les personnalisations lors des changements dans les listes déroulantes ; synchronisé avec `equippedArmorCustom` / `equippedShieldCustom` par `sanitize_character_equipment` et `validation.rs`.
  - `magicItems: MagicItem[]` (`id`, `name`, `slot: EquipmentSlot`, `equipped`, `identified`, `magicLevelOverride?`, `notes?`, `effect: MagicItemEffect` couvrant `defense` avec `replacesArmorDef`, `power_stat`, `power_resource`, `scepter`, `skill`, `power_ability`, `wand`, `grimoire`, `consumable`).
  - `magicRules?: MagicRulesConfig | null` (`setting: "classic" | "high_fantasy" | "low_fantasy"`, `shieldOverflowCritRd`, `brulepeste`, `brulepesteThresholdOverride?`). Un `setting` différent de `"classic"` déclenche la détection `Atlas` dans `detect_required_books`.
  - `coins.pp` : pièces de platine ajoutées à `Coins` (défaut `0`).
- **Champs persistés sur `CharacterWeaponInstance`** : `isEquipped` (défaut `true`), `wieldMode: "one_hand" | "two_hands"`, `tier`, `qualityTarget: "attack" | "damage"`, `magicBonus`, `magicProperties: WeaponMagicProperty[]`, `ammo: WeaponAmmoConfig`, `identified` (défaut `true`), `notes?`.
- **Champs calculés sur `ComputedCharacterSheet` & `ComputedWeaponInfo`** :
  - `magicBonusStats`, `magicBonusDefense`, `parryingBonusDefense`, `magicBonusHp`, `magicBonusDr`, `magicBonusPc`, `magicBonusPm`, `magicBonusAttackMagic`, `magicBonusDamageMagic`, `magicSummary` (`MagicEquipmentSummary` : `setting`, `maxStack`, `totalMagicLevel`, `recommendedTotalLimit`, `recommendedMajorItemCap`, `supersededBonuses`, `slotWarnings`, `propertyWarnings`, `shieldOverflowCritRd`, `brulepestePenalty`, niveaux de magie et prix estimés par objet).
  - Sur chaque arme : `effectiveDamage`, `effectiveRange`, `extraDamageNotes`, `magicLevel`, `estimatedPrice`, `qualityLabel`.
- **Règle Brûlepeste** : purement informative (bandeau d'alerte + note situationnelle dans `situationalNotes`, sans soustraction automatique sur les attaques ou caractéristiques).

---

### 6.9. Dé évolutif (`ComputedCharacterSheet.scalingDie`)

- **`ComputedCharacterSheet.scalingDie?: ScalingDieInfo`** (`#[serde(default)]`, calculé par `crates/cof2-core/src/engine/scaling_die.rs`) :
  - `label` (`"d4"`..`"d12"` ou `"2d6"`), `diceCount`, `diceSides`, `baseStep` (`0..=4`), `baseLabel`, `tierRange` (`"1-5"`, `"6-8"`, `"9-11"`, `"12-14"`, `"15+"`), `bonusSteps`, `effectiveStep` (`0..=5`), `bonusSources: ScalingDieBonusSource[]` (`{ label, steps }`), `nextTierLevel?: number | null`, `nextTierLabel?: string | null`.
  - Paliers de base : `1-5: d4`, `6-8: d6`, `9-11: d8`, `12-14: d10`, `15+: d12`. Les bonus `BonusTarget::ScalingDieStep` (ex. *Voie du Demi-elfe — Rang 3*, `+1` cran) décalent la catégorie jusqu'à `2d6` (cran `5`).
  - Les rangs marqués `scalingDieTargetIndexed: true` dans `paths.json` conservent la notation brute `d4°` dans l'UI et l'export PDF (dé indexé sur le niveau/NC de la cible ou d'un allié).

---

## 14. 🖼️ Portrait du Héros (`CharacterRecord.portrait`)

- **Champ persisté sur `CharacterRecord`** (`#[serde(default, skip_serializing_if = "Option::is_none")]`, 100 % rétro-compatible avec les fiches `.cof2` antérieures) :
  - `portrait?: string | null` : Data URI WebP au format strict `data:image/webp;base64,...` contenant le portrait recadré au ratio canonique **`2:3` (`480 × 720 px`)**.
  - La transparence (**canal alpha RGBA**) est préservée lorsque l'image contient des pixels non opaques ; une image entièrement opaque est compactée en RGB8 avant encodage lossy WebP (`image-webp`).
  - L'encodage abaisse automatiquement la qualité par paliers (`82 → 22`) afin de garantir une Data URI finale **`<= 512 Kio`** (`MAX_PORTRAIT_DATA_URI_BYTES`).
- **Validation & sécurité (`crates/cof2-core/src/{portrait,validation}.rs`)** :
  - `migrate_portrait` ignore les valeurs absentes/`null`/vides sans avertissement, mais rejette avec un warning toute entrée invalide (préfixe différent de `data:image/webp;base64,` dont SVG/PNG/JPEG, base64 corrompu, signature binaire `RIFF....WEBP` absente ou taille `> 512 Kio`).
  - Les images sources importées (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.avif`, SVG interdit) sont plafonnées à **`10 Mio`** (`MAX_PORTRAIT_SOURCE_BYTES`).
- **Côté frontend** : `"portrait"` est déclaré dans `NON_MECHANICAL_KEYS` (`src/hooks/useComputedSheet.ts`) afin de ne déclencher aucun recalcul du moteur de règles lors du changement de portrait.

---

## 15. 🏷️ Identifiant d'Éditeur (`CharacterRecord.editor`) & Export Presse-Papiers VTT

- **Champ racine `editor?: string`** (`#[serde(default = "default_editor")]`, valeur officielle `APP_EDITOR = "Le Grimoire d'Osgild"` avec apostrophe ASCII `'`) :
  - Tamponné systématiquement à la création (`default_character_record`, `blank_wizard_character_record`), à la migration (`validate_and_migrate_record`, sans avertissement sur les fiches `.cof2` antérieures ou tierces), à la sauvegarde disque (`CharacterStorage::save_atomic`, `save_character_file`, `serializeCharacterForExport`) et à la copie presse-papiers.
  - Le champ `version` est également mis à jour automatiquement sur la version applicative courante (`APP_VERSION` / `__APP_VERSION__`) à chaque sauvegarde `.cof2` et copie presse-papiers via `stamp_export_metadata()` / `with_export_metadata()`, afin d'identifier la version productrice du fichier ou de l'export.
  - Permet aux outils tiers (ex. fiche COF2 sur Roll20) d'identifier l'application à l'origine du fichier `.cof2`.
  - Déclaré dans `NON_MECHANICAL_KEYS` (`src/hooks/useComputedSheet.ts`) pour ne déclencher aucun recalcul mécanique.
- **Export presse-papiers compact sans portrait (`serialize_character_for_clipboard`)** :
  - Sérialisation centralisée dans `cof2-core` (réutilisée en Desktop par `copy_character_json_to_clipboard` et en Web par `cof2-wasm::serialize_character_for_clipboard`).
  - Produit un JSON compact sur une seule ligne (`serde_json::to_string`), avec `editor` tamponné à `"Le Grimoire d'Osgild"` et **la clé `"portrait"` totalement omise** (`portrait = None` + `skip_serializing_if = "Option::is_none"`).
  - Accessible depuis le bouton icône dédié à côté de « Sauver » dans `Navbar` et le menu natif `Édition > Copier le JSON (sans portrait)` (`CmdOrCtrl+Shift+C`), uniquement une fois la création validée (`creationCompleted !== false`), y compris sur une fiche verrouillée en lecture seule.




