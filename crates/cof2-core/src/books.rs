mod sha256;

use crate::models::CharacterRecord;
use crate::rules::RulesDatabase;
use serde::{Deserialize, Serialize};
use specta::Type;
use std::collections::HashSet;

pub const BOOK_CHECK_REQUIRED_ANSWERS: usize = 2;
const BOOK_CHECK_SALT: &str = "cof2-grimoire-bookcheck-v1";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum ExtensionBookId {
    Atlas,
    Compagnon,
    Couronne,
}

impl ExtensionBookId {
    /// Indique si ce supplément exige une validation hors-ligne « Book Check ».
    pub const fn requires_book_check(self) -> bool {
        match self {
            Self::Atlas | Self::Compagnon | Self::Couronne => true,
        }
    }
}

/// Métadonnées déclaratives d'un livre de contenu embarqué (`src/data/<id>/`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ContentBookMeta {
    pub id: &'static str,
    pub label: &'static str,
    pub requires_book_check: bool,
}

/// Registre déclaratif ordonné des packs de règles COF2.
pub const CONTENT_BOOKS: &[ContentBookMeta] = &[
    ContentBookMeta {
        id: "base",
        label: "Livre de base",
        requires_book_check: false,
    },
    ContentBookMeta {
        id: "compagnon",
        label: "Compagnon",
        requires_book_check: ExtensionBookId::Compagnon.requires_book_check(),
    },
    ContentBookMeta {
        id: "atlas",
        label: "Atlas",
        requires_book_check: ExtensionBookId::Atlas.requires_book_check(),
    },
    ContentBookMeta {
        id: "couronne",
        label: "Couronne",
        requires_book_check: ExtensionBookId::Couronne.requires_book_check(),
    },
];

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(default, rename_all = "camelCase")]
pub struct UnlockedBooksState {
    pub atlas: bool,
    pub compagnon: bool,
    pub couronne: bool,
}

impl UnlockedBooksState {
    pub const fn unlock(&mut self, book: ExtensionBookId) {
        match book {
            ExtensionBookId::Atlas => self.atlas = true,
            ExtensionBookId::Compagnon => self.compagnon = true,
            ExtensionBookId::Couronne => self.couronne = true,
        }
    }

    pub const fn merge(self, other: Self) -> Self {
        Self {
            atlas: self.atlas || other.atlas,
            compagnon: self.compagnon || other.compagnon,
            couronne: self.couronne || other.couronne,
        }
    }

    pub const fn has_any(self) -> bool {
        self.atlas || self.compagnon || self.couronne
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct BookChallengeQuestion {
    pub id: String,
    pub prompt: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct BookChallengeAnswer {
    pub question_id: String,
    pub answer: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct BookQuestionCheckResult {
    pub question_id: String,
    pub valid: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct BookChallengeVerification {
    pub valid: bool,
    pub question_results: Vec<BookQuestionCheckResult>,
}

struct ChallengeEntry {
    id: &'static str,
    prompt: &'static str,
    accepted_hashes: &'static [&'static str],
}

const ATLAS_CHALLENGES: &[ChallengeEntry] = &[
    ChallengeEntry {
        id: "atlas-01",
        prompt: "Page 43 : Nom de la ville",
        accepted_hashes: &["450151ef962f9832f101bccb4615a1a73c0537d643eb05d7e5d915c858d0bb5f"],
    },
    ChallengeEntry {
        id: "atlas-02",
        prompt: "Page 27 : Dieu du chaos primordial et des mutations",
        accepted_hashes: &["5889a236b9351c9579804a89613e25fc794040ad761ec465badb8b6e4a995c87"],
    },
    ChallengeEntry {
        id: "atlas-03",
        prompt: "Page 57 : Nom du Lac",
        accepted_hashes: &[
            "af9e1398fb6313c322bb11b0ff48c5b37548a535f7b6f3d134fffadabd8b2f26",
            "dbc0792bcaeff0fe6b0fb4ac17f00f7e2157b338bea847a1e93dab5cffb13c08",
        ],
    },
    ChallengeEntry {
        id: "atlas-04",
        prompt: "Page 61 : Nom de la ville",
        accepted_hashes: &["5360862c7b8ca3d0fd1cf041ef60040e5e68ac5face2ae58681b422157878ba6"],
    },
    ChallengeEntry {
        id: "atlas-05",
        prompt: "Page 74 : Nom de la Mégalopole",
        accepted_hashes: &[
            "cc4c9ca88ac06556e498d4b6beeac8b3dd9423d9651d8dedf9fdffe1b1c8158e",
            "73b75144aef28ec6a19422c9eab38c1538fdc70b016be26da0d2fe0f1bea480d",
        ],
    },
    ChallengeEntry {
        id: "atlas-06",
        prompt: "Page 133 : Capitale du Protectorat de Fer",
        accepted_hashes: &["008c71102a088cdc1a2d3f9df5dac177bbfd2593130d985d5627d0a7dc2470c5"],
    },
    ChallengeEntry {
        id: "atlas-07",
        prompt: "Page 143 : Nom de la ville dirigée par La Vipère",
        accepted_hashes: &["3b5037367bb90dffec98be704604d938d3435151a3b693f735a990c0ffe1e308"],
    },
    ChallengeEntry {
        id: "atlas-08",
        prompt: "Page 175 : Rang 2 de la Voie des Plaines",
        accepted_hashes: &["7ae4a00d05bf1a599d12335bbfb60e6bd8e7b3ae5ba338b049414daf92d81822"],
    },
    ChallengeEntry {
        id: "atlas-09",
        prompt: "Page 200 : 1er tour de magie de rang 1",
        accepted_hashes: &["bc11cf26a48e8e3593f376d7d2fedda83629644bf176aed6d265111ace88799b"],
    },
    ChallengeEntry {
        id: "atlas-10",
        prompt: "Page 214 : À quel système de magie fait-on référence",
        accepted_hashes: &[
            "1dbf91099ad9c5f1554f11a639347babf9468156bbc90d26bd186b7f41cf3c44",
            "df5279e408ce07fc7e11605b7d869a28f1846bb8bc1734ab4dca8984ea68cb43",
        ],
    },
];

const COMPAGNON_CHALLENGES: &[ChallengeEntry] = &[
    ChallengeEntry {
        id: "compagnon-01",
        prompt: "Page 18 : Quel peuple est décrit",
        accepted_hashes: &["7fa608fc9c7410edf06486dfa3d93e64174888b9c86e0cde43977c9b869c2e0c"],
    },
    ChallengeEntry {
        id: "compagnon-02",
        prompt: "Page 22 : Quel peuple est décrit",
        accepted_hashes: &["b15238b57f06bf8cc88f789ec2b3fab94afd73dc6044ab4be4e37b39f5b5b4ca"],
    },
    ChallengeEntry {
        id: "compagnon-03",
        prompt: "Page 35 : Quel peuple est décrit",
        accepted_hashes: &["328db383bb5b5a424e91d9a11374958c90147181abee3f7d28d50f03015b4853"],
    },
    ChallengeEntry {
        id: "compagnon-04",
        prompt: "Page 39 : Quel profil est décrit",
        accepted_hashes: &["da439c48f21a69374126884fdb23f1127407cdefd645e01f28d74c145202cd01"],
    },
    ChallengeEntry {
        id: "compagnon-05",
        prompt: "Page 41 : Rang 2 de la Voie du Diplomate",
        accepted_hashes: &["9454cc80ea815e39f5b3de6a2f4a0d9cc0966c4b63a6a04ba4cc435738dff602"],
    },
    ChallengeEntry {
        id: "compagnon-06",
        prompt: "Page 55 : Rang 1 de la Voie des Brumes",
        accepted_hashes: &["58c70e2fe1949accdd15eb7478e60e9847647224bb115fc92da8bc6b8f1378e7"],
    },
    ChallengeEntry {
        id: "compagnon-07",
        prompt: "Page 67 : DM du Tribâton",
        accepted_hashes: &[
            "4574317c7f6ea7e61626b8c33cf02b9ca837d654a4d4fde46dc5f1e2450c72f3",
            "073eeacf00ad3bbdaeb304f36a508bd4ef7e7191e9a73aa8e4cd06beaa71464c",
        ],
    },
    ChallengeEntry {
        id: "compagnon-08",
        prompt: "Page 86 : Rang 1 de la Voie des Dagues",
        accepted_hashes: &["0931f71deb997c349e367abc98bd0b71730932e90b33416d48c13f06b6abbd27"],
    },
    ChallengeEntry {
        id: "compagnon-09",
        prompt: "Page 147 : Rang 4 de la Voie de domaine de Basile le Gourmand",
        accepted_hashes: &["fb4320c50e282d281ea14557014936f315fdb93fac62ae0c0fe20a01746a898f"],
    },
    ChallengeEntry {
        id: "compagnon-10",
        prompt: "Page 160 : Rang 5 de la Voie de domaine de Morn",
        accepted_hashes: &["bd396f0449bfc434921add49ae855ea654167e07b684b2492d9af4bfa5cc34ac"],
    },
];

const COURONNE_CHALLENGES: &[ChallengeEntry] = &[
    ChallengeEntry {
        id: "couronne-01",
        prompt: "Page 9 : Qui était « Le Preux » ?",
        accepted_hashes: &["fc7cf16c74f4c25deece7e8e4a0da1e45df9aa07e25cca72b969f08eddf2c802"],
    },
    ChallengeEntry {
        id: "couronne-02",
        prompt: "Page 17 : En quelle année eut lieu la crise ?",
        accepted_hashes: &["9e3998782eb3f668473df5c5a3781df548b3e484afad95c1c76cd38abc4fcb83"],
    },
    ChallengeEntry {
        id: "couronne-03",
        prompt: "Page 21 : Qui révéla sa vraie nature lors de « La nuit des larmes » ?",
        accepted_hashes: &[
            "d1fe38a1c7aa873aef8e4dcfdc16a449716ab4d683cd9f410f1d384c3844826b",
            "eef36cc7bb196918e9be328ce702121e3bdd8fa106641f0753bc78976829f4e4",
        ],
    },
    ChallengeEntry {
        id: "couronne-04",
        prompt: "Page 22 : Qui se sacrifia pour piéger La Sorcière ?",
        accepted_hashes: &[
            "0d5f7df508b07a0719af3c8df02c483af499aeaffa2f6811d509d27d55191151",
            "0dfef473cf622f218a75a22abefba676a0178fbc69d056659a374797846f89d5",
        ],
    },
    ChallengeEntry {
        id: "couronne-05",
        prompt: "Page 30 : Quel est le peuple décrit sur cette page ?",
        accepted_hashes: &["2a7257617fc686b09e1845940763a54f2f2c8b925cdacec5159f44c871082343"],
    },
    ChallengeEntry {
        id: "couronne-06",
        prompt: "Page 39 : Quel est le peuple décrit sur cette page ?",
        accepted_hashes: &["3797cdf16203d968fea74aa16dea79a830a9afeef3249e6e42ebd93ae37d2f34"],
    },
    ChallengeEntry {
        id: "couronne-07",
        prompt: "Page 61 : Quel lieu est décrit sur cette page ?",
        accepted_hashes: &[
            "a4a569009400b88109f33dc2a63fa5d38580618ee03762ae6462fc20b7d3330f",
            "101bf8efd4008c2ffdaeea34ce4bac57f9d953c4d666f03edffa1a7dcf34f0a5",
        ],
    },
    ChallengeEntry {
        id: "couronne-08",
        prompt: "Page 83 : Quelle personnalité est décrite sur cette page ?",
        accepted_hashes: &[
            "1dff5b3c99e9a443389860f1c78006b3279d74494772ef71bd0da1ff8ee95dfd",
            "a2986d952f472615710c702bb6a7b391f917ca088459f44a9c3a030a6a7f325e",
        ],
    },
    ChallengeEntry {
        id: "couronne-09",
        prompt: "Page 100 : Quelle famille est décrite sur cette page ?",
        accepted_hashes: &[
            "8f2b53071a16a672c0846bc799071331751d1121394132bb190f221b5aaff329",
            "8f383aa9a3cf82b0b6f853ac35a4b0b07d471631e38a2ec0e56784ad61532e3a",
        ],
    },
    ChallengeEntry {
        id: "couronne-10",
        prompt: "Page 111 : Quelle est la septième compagnie ?",
        accepted_hashes: &[
            "b8d8039bb93fd0327a8a7b5e050d8b7d60a73a0f3e061fe62b0ff6602af5f009",
            "615307536f1b738b64916766a18f0adabe57c58189a9669a4cfad3dd63a92469",
        ],
    },
];

fn challenges_for(book: ExtensionBookId) -> &'static [ChallengeEntry] {
    match book {
        ExtensionBookId::Atlas => ATLAS_CHALLENGES,
        ExtensionBookId::Compagnon => COMPAGNON_CHALLENGES,
        ExtensionBookId::Couronne => COURONNE_CHALLENGES,
    }
}

fn fold_diacritic(ch: char) -> char {
    match ch {
        'à' | 'á' | 'â' | 'ä' | 'ã' | 'å' => 'a',
        'ç' => 'c',
        'è' | 'é' | 'ê' | 'ë' => 'e',
        'ì' | 'í' | 'î' | 'ï' => 'i',
        'ñ' => 'n',
        'ò' | 'ó' | 'ô' | 'ö' | 'õ' => 'o',
        'ù' | 'ú' | 'û' | 'ü' => 'u',
        'ý' | 'ÿ' => 'y',
        other => other,
    }
}

/// Normalise une réponse utilisateur avant hachage (minuscules, sans accents ni ponctuation).
pub fn normalize_book_answer(raw: &str) -> String {
    let lowered = raw
        .trim()
        .to_lowercase()
        .replace('œ', "oe")
        .replace('æ', "ae");
    let mut out = String::with_capacity(lowered.len());
    let mut prev_space = true;

    for ch in lowered.chars() {
        let folded = fold_diacritic(ch);
        if folded.is_ascii_alphanumeric() {
            out.push(folded);
            prev_space = false;
        } else if !prev_space {
            out.push(' ');
            prev_space = true;
        }
    }

    if out.ends_with(' ') {
        out.pop();
    }
    out
}

pub(crate) fn hash_book_answer(question_id: &str, raw_answer: &str) -> String {
    let normalized = normalize_book_answer(raw_answer);
    let payload = format!("{BOOK_CHECK_SALT}:{question_id}:{normalized}");
    sha256::sha256_hex(payload.as_bytes())
}

/// Retourne la liste des questions (identifiant + énoncé uniquement, jamais les hashes).
pub fn get_book_challenge_questions(book: ExtensionBookId) -> Vec<BookChallengeQuestion> {
    challenges_for(book)
        .iter()
        .map(|entry| BookChallengeQuestion {
            id: entry.id.to_string(),
            prompt: entry.prompt.to_string(),
        })
        .collect()
}

/// Vérifie les réponses fournies pour déverrouiller un ouvrage.
pub fn verify_book_challenge(
    book: ExtensionBookId,
    answers: &[BookChallengeAnswer],
) -> BookChallengeVerification {
    let pool = challenges_for(book);
    let mut seen_ids = HashSet::with_capacity(answers.len());
    let mut question_results = Vec::with_capacity(answers.len());

    for item in answers {
        let qid = item.question_id.as_str();
        let is_unique = seen_ids.insert(qid);
        let valid = if is_unique {
            pool.iter()
                .find(|entry| entry.id == qid)
                .is_some_and(|entry| {
                    let digest = hash_book_answer(entry.id, &item.answer);
                    entry
                        .accepted_hashes
                        .iter()
                        .any(|expected| *expected == digest)
                })
        } else {
            false
        };
        question_results.push(BookQuestionCheckResult {
            question_id: item.question_id.clone(),
            valid,
        });
    }

    let valid = answers.len() >= BOOK_CHECK_REQUIRED_ANSWERS
        && seen_ids.len() == answers.len()
        && question_results.iter().all(|r| r.valid);

    BookChallengeVerification {
        valid,
        question_results,
    }
}

#[derive(Default)]
struct RequiredBooksFlags {
    atlas: bool,
    compagnon: bool,
    couronne: bool,
}

impl RequiredBooksFlags {
    fn mark_source(&mut self, source: Option<&str>) {
        match source {
            Some("atlas") => self.atlas = true,
            Some("compagnon") => self.compagnon = true,
            Some("couronne") => self.couronne = true,
            _ => {}
        }
    }

    fn into_vec(self) -> Vec<ExtensionBookId> {
        let mut required = Vec::with_capacity(3);
        if self.atlas {
            required.push(ExtensionBookId::Atlas);
        }
        if self.compagnon {
            required.push(ExtensionBookId::Compagnon);
        }
        if self.couronne {
            required.push(ExtensionBookId::Couronne);
        }
        required
    }
}

fn mark_path_source(path_id: &str, rules: &RulesDatabase, flags: &mut RequiredBooksFlags) {
    let source = rules
        .paths
        .get(path_id)
        .and_then(|p| p.source.as_deref())
        .or_else(|| rules.book_manifest.paths.get(path_id).map(String::as_str));
    flags.mark_source(source);
}

fn deity_source<'a>(query: &str, rules: &'a RulesDatabase) -> Option<&'a str> {
    if let Some(d) = rules.find_deity(query) {
        return Some(d.source.as_str());
    }
    let lower = query.trim().to_lowercase();
    if lower.is_empty() {
        return None;
    }
    rules
        .book_manifest
        .deity_aliases
        .get(&lower)
        .map(String::as_str)
}

fn people_source<'a>(id: &str, rules: &'a RulesDatabase) -> Option<&'a str> {
    rules
        .peoples
        .get(id)
        .and_then(|p| p.source.as_deref())
        .or_else(|| rules.book_manifest.peoples.get(id).map(String::as_str))
}

fn profile_source<'a>(id: &str, rules: &'a RulesDatabase) -> Option<&'a str> {
    rules
        .profiles
        .get(id)
        .and_then(|p| p.source.as_deref())
        .or_else(|| rules.book_manifest.profiles.get(id).map(String::as_str))
}

fn mark_equipment_sources(
    record: &CharacterRecord,
    rules: &RulesDatabase,
    flags: &mut RequiredBooksFlags,
) {
    if let Some(armor_id) = record.equipped_armor_id.as_deref() {
        let src = rules
            .armors
            .get(armor_id)
            .and_then(|a| a.source.as_deref())
            .or_else(|| rules.book_manifest.armors.get(armor_id).map(String::as_str));
        flags.mark_source(src);
    }
    if let Some(shield_id) = record.equipped_shield_id.as_deref() {
        let src = rules
            .armors
            .get(shield_id)
            .and_then(|a| a.source.as_deref())
            .or_else(|| {
                rules
                    .book_manifest
                    .armors
                    .get(shield_id)
                    .map(String::as_str)
            });
        flags.mark_source(src);
    }
    for weapon in &record.weapons {
        let src = rules
            .weapons
            .get(&weapon.weapon_ref_id)
            .and_then(|w| w.source.as_deref())
            .or_else(|| {
                rules
                    .book_manifest
                    .weapons
                    .get(&weapon.weapon_ref_id)
                    .map(String::as_str)
            });
        flags.mark_source(src);
    }
}

/// Détecte les ouvrages payants requis par une fiche de personnage (ordre canonique : Atlas, Compagnon, Couronne).
/// Consulte d'abord les packs chargés dans `rules`, puis se replie sur `rules.book_manifest`
/// afin de fonctionner même lorsque seul le livre de base est chargé (Web WASM).
pub fn detect_required_books(
    record: &CharacterRecord,
    rules: &RulesDatabase,
) -> Vec<ExtensionBookId> {
    let mut flags = RequiredBooksFlags {
        atlas: matches!(record.stat_array_preset.as_deref(), Some("achat" | "libre"))
            || record.starting_age_category.is_some()
            || record.use_historical_paths == Some(true)
            || record
                .magic_rules
                .as_ref()
                .is_some_and(|mr| mr.setting != crate::models::MagicSetting::Classic),
        ..Default::default()
    };

    if let Some(deity) = record.deity.as_deref() {
        flags.mark_source(deity_source(deity, rules));
    }

    flags.mark_source(people_source(&record.people_id, rules));
    flags.mark_source(profile_source(&record.profile_id, rules));
    if let Some(sec_id) = record.secondary_profile_id.as_deref() {
        flags.mark_source(profile_source(sec_id, rules));
    }

    mark_equipment_sources(record, rules, &mut flags);

    for path_id in &record.selected_path_ids {
        mark_path_source(path_id, rules, &mut flags);
    }
    for ability in &record.acquired_abilities {
        mark_path_source(&ability.path_id, rules, &mut flags);
    }
    for ability in record.external_ability_choices.values() {
        mark_path_source(&ability.path_id, rules, &mut flags);
    }
    for step in &record.progression_history {
        for path_id in &step.selected_path_ids {
            mark_path_source(path_id, rules, &mut flags);
        }
        for ability in &step.abilities_learned {
            mark_path_source(&ability.path_id, rules, &mut flags);
        }
        for ability in step.external_ability_choices.values() {
            mark_path_source(&ability.path_id, rules, &mut flags);
        }
    }

    flags.into_vec()
}

#[cfg(test)]
mod tests {
    use super::{
        get_book_challenge_questions, normalize_book_answer, verify_book_challenge,
        BookChallengeAnswer, ExtensionBookId,
    };
    use std::collections::HashSet;

    #[test]
    fn normalizes_french_text_and_punctuation() {
        assert_eq!(normalize_book_answer("  Été—d'Œuvre!  "), "ete d oeuvre");
        assert_eq!(normalize_book_answer("Æther / Çà"), "aether ca");
        assert_eq!(normalize_book_answer("2D8"), "2d8");
        assert_eq!(normalize_book_answer("  2  d8 "), "2 d8");
        assert_eq!(normalize_book_answer("   "), "");
    }

    #[test]
    fn pools_have_ten_unique_questions_each() {
        for book in [
            ExtensionBookId::Atlas,
            ExtensionBookId::Compagnon,
            ExtensionBookId::Couronne,
        ] {
            let questions = get_book_challenge_questions(book);
            assert_eq!(questions.len(), 10);
            let unique_ids: HashSet<&str> = questions.iter().map(|q| q.id.as_str()).collect();
            assert_eq!(unique_ids.len(), 10);
            assert!(questions.iter().all(|q| !q.prompt.is_empty()));
        }
    }

    #[test]
    fn rejects_insufficient_duplicate_cross_book_and_wrong_answers() {
        let single = verify_book_challenge(
            ExtensionBookId::Atlas,
            &[BookChallengeAnswer {
                question_id: "atlas-01".to_string(),
                answer: "inconnue".to_string(),
            }],
        );
        assert!(!single.valid);
        assert_eq!(single.question_results.len(), 1);
        assert!(!single.question_results[0].valid);

        let duplicate = verify_book_challenge(
            ExtensionBookId::Atlas,
            &[
                BookChallengeAnswer {
                    question_id: "atlas-01".to_string(),
                    answer: "inconnue".to_string(),
                },
                BookChallengeAnswer {
                    question_id: "atlas-01".to_string(),
                    answer: "inconnue".to_string(),
                },
            ],
        );
        assert!(!duplicate.valid);
        assert!(!duplicate.question_results[1].valid);

        let cross_book = verify_book_challenge(
            ExtensionBookId::Atlas,
            &[
                BookChallengeAnswer {
                    question_id: "compagnon-01".to_string(),
                    answer: "inconnue".to_string(),
                },
                BookChallengeAnswer {
                    question_id: "atlas-02".to_string(),
                    answer: "inconnue".to_string(),
                },
            ],
        );
        assert!(!cross_book.valid);
        assert!(!cross_book.question_results[0].valid);
    }
}
