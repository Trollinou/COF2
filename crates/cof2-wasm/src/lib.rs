mod books;
mod error;
mod export;
mod portrait;
mod progression;
mod wizard;

use wasm_bindgen::prelude::*;

/// Synchronise l'horloge UTC interne de `cof2-core` depuis le navigateur (`Date.now()`).
#[wasm_bindgen]
pub fn sync_clock(now_ms: f64) {
    #[cfg(target_arch = "wasm32")]
    {
        if now_ms.is_finite() && now_ms >= 0.0 {
            cof2_core::set_wasm_clock_millis(now_ms as u64);
        }
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        let _ = now_ms;
    }
}

pub use books::{get_book_challenge_questions, verify_book_challenge};
pub use export::serialize_character_for_clipboard;
pub use portrait::{encode_portrait_webp, validate_portrait_source_image};
pub use progression::{
    apply_level_up_character, calculate_armor_spell_mana_cost_character,
    calculate_level_up_hp_gain_character, check_hybrid_path_eligibility, compute_character,
    get_level_up_context_character, rollback_character_level, upgrade_character_people_revision,
    validate_character,
};
pub use wizard::{
    apply_racial_defaults_character, auto_assign_stat_array_character,
    create_blank_wizard_character, create_default_character, detect_stat_array_preset,
    evaluate_point_buy, get_default_equipment_character, get_equipment_options_character,
    resolve_external_grants_character, resolve_human_diversity_choice,
    sanitize_equipment_character, sanitize_wizard_paths_character,
    select_profile_with_defaults_character, toggle_wizard_profile_path_character,
    validate_wizard_state_character,
};

#[cfg(test)]
mod tests {
    use super::books::{get_book_challenge_questions_json, verify_book_challenge_json};
    use super::error::MAX_CHARACTER_FILE_BYTES;
    use super::export::serialize_character_for_clipboard_json;
    use super::portrait::{encode_portrait_webp_json, validate_portrait_source_image_json};
    use super::progression::{
        apply_level_up_character_json, compute_character_json, get_level_up_context_character_json,
        rollback_character_level_json, validate_character_json,
    };
    use super::wizard::{
        create_default_character_json, evaluate_point_buy_json,
        validate_wizard_state_character_json,
    };
    use serde_json::Value;

    fn parse_envelope(raw: &str) -> Value {
        serde_json::from_str(raw).expect("valid envelope JSON")
    }

    #[test]
    fn default_character_and_compute_round_trip() {
        let created = parse_envelope(&create_default_character_json());
        assert_eq!(created["status"], "ok");
        let record_json = serde_json::to_string(&created["data"]).expect("serialize record");

        let computed = parse_envelope(&compute_character_json(&record_json));
        assert_eq!(computed["status"], "ok");
        assert_eq!(computed["data"]["record"]["level"], 1);
    }

    #[test]
    fn validate_character_rejects_oversized_and_invalid_json() {
        let oversized = "a".repeat((MAX_CHARACTER_FILE_BYTES as usize) + 1);
        let too_large = parse_envelope(&validate_character_json(&oversized));
        assert_eq!(too_large["status"], "error");
        assert_eq!(too_large["error"]["kind"], "FileTooLarge");

        let invalid = parse_envelope(&validate_character_json("{not json"));
        assert_eq!(invalid["status"], "error");
        assert_eq!(invalid["error"]["kind"], "InvalidFormat");
    }

    #[test]
    fn validate_character_accepts_utf8_bom() {
        let created = parse_envelope(&create_default_character_json());
        let raw = format!(
            "\u{feff}{}",
            serde_json::to_string(&created["data"]).expect("serialize record")
        );
        let validated = parse_envelope(&validate_character_json(&raw));
        assert_eq!(validated["status"], "ok");
        assert_eq!(validated["data"]["isValid"], true);
    }

    #[test]
    fn level_up_and_rollback_round_trip() {
        let created = parse_envelope(&create_default_character_json());
        let record_json = serde_json::to_string(&created["data"]).expect("serialize record");

        let ctx = parse_envelope(&get_level_up_context_character_json(&record_json, 2));
        assert_eq!(ctx["status"], "ok");

        let step = serde_json::json!({
            "level": 2,
            "hpGain": 5,
            "abilitiesLearned": [],
            "selectedPathIds": [],
            "pathRankChoices": {},
            "manualStatBonuses": {},
            "languagesLearned": [],
            "secondaryTalentsLearned": [],
            "externalAbilityChoices": {}
        })
        .to_string();

        let leveled = parse_envelope(&apply_level_up_character_json(&record_json, &step));
        assert_eq!(leveled["status"], "ok");
        assert_eq!(leveled["data"]["record"]["level"], 2);

        let leveled_record_json =
            serde_json::to_string(&leveled["data"]["record"]).expect("serialize leveled record");
        let rolled_back = parse_envelope(&rollback_character_level_json(&leveled_record_json, 1));
        assert_eq!(rolled_back["status"], "ok");
        assert_eq!(rolled_back["data"]["record"]["level"], 1);
    }

    #[test]
    fn evaluate_point_buy_and_wizard_validation_succeed() {
        let stats = serde_json::json!({
            "FOR": 2, "AGI": 1, "CON": 1, "PER": 0, "INT": 0, "VOL": 0, "CHA": 0
        })
        .to_string();
        let eval = parse_envelope(&evaluate_point_buy_json(&stats));
        assert_eq!(eval["status"], "ok");

        let created = parse_envelope(&create_default_character_json());
        let record_json = serde_json::to_string(&created["data"]).expect("serialize record");
        let wizard = parse_envelope(&validate_wizard_state_character_json(&record_json, 1));
        assert_eq!(wizard["status"], "ok");
    }

    #[test]
    fn book_challenge_round_trip() {
        let questions = parse_envelope(&get_book_challenge_questions_json("\"atlas\""));
        assert_eq!(questions["status"], "ok");
        assert_eq!(questions["data"].as_array().map(Vec::len), Some(10));

        let answers = serde_json::json!([
            { "questionId": "atlas-01", "answer": "inconnue" },
            { "questionId": "atlas-02", "answer": "inconnue" }
        ])
        .to_string();
        let verification = parse_envelope(&verify_book_challenge_json("\"atlas\"", &answers));
        assert_eq!(verification["status"], "ok");
        assert_eq!(verification["data"]["valid"], false);
        assert_eq!(
            verification["data"]["questionResults"]
                .as_array()
                .map(Vec::len),
            Some(2)
        );
    }

    #[test]
    fn compute_character_applies_leather_armor_magic_bonus_to_defense() {
        let created = parse_envelope(&create_default_character_json());
        let mut record = created["data"].clone();
        record["equippedArmorId"] = serde_json::json!("cuir-simple");
        record["equippedArmorCustom"] = serde_json::Value::Null;
        let base_json = serde_json::to_string(&record).expect("serialize base");
        let base_sheet = parse_envelope(&compute_character_json(&base_json));
        assert_eq!(base_sheet["status"], "ok");
        let base_def = base_sheet["data"]["defense"].as_i64().expect("base def");

        record["equippedArmorCustom"] = serde_json::json!({
            "customName": null,
            "tier": "magic",
            "magicBonus": 2,
            "properties": [],
            "identified": true,
            "notes": null
        });
        let magic_json = serde_json::to_string(&record).expect("serialize magic");
        let magic_sheet = parse_envelope(&compute_character_json(&magic_json));
        assert_eq!(magic_sheet["status"], "ok");
        assert_eq!(magic_sheet["data"]["magicBonusDefense"], 2);
        assert_eq!(magic_sheet["data"]["defense"], base_def + 2);
    }

    #[test]
    fn encode_portrait_webp_round_trip() {
        // 4x6 RGBA pixels (96 bytes), all opaque warm amber -> base64.
        let mut rgba = Vec::with_capacity(4 * 6 * 4);
        for _ in 0..(4 * 6) {
            rgba.extend_from_slice(&[180, 120, 60, 255]);
        }
        let b64 = encode_base64(&rgba);
        let ok = parse_envelope(&encode_portrait_webp_json(&b64, 4, 6));
        assert_eq!(ok["status"], "ok");
        assert!(ok["data"]
            .as_str()
            .is_some_and(|uri| uri.starts_with("data:image/webp;base64,")));

        let bad_dims = parse_envelope(&encode_portrait_webp_json(&b64, 0, 6));
        assert_eq!(bad_dims["status"], "error");
        assert_eq!(bad_dims["error"]["kind"], "InvalidFormat");
    }

    #[test]
    fn validate_portrait_source_image_checks_header_bounds() {
        let mut ok_png = Vec::new();
        ok_png.extend_from_slice(b"\x89PNG\r\n\x1a\n");
        ok_png.extend_from_slice(&13u32.to_be_bytes());
        ok_png.extend_from_slice(b"IHDR");
        ok_png.extend_from_slice(&512u32.to_be_bytes());
        ok_png.extend_from_slice(&512u32.to_be_bytes());
        let ok = parse_envelope(&validate_portrait_source_image_json(&ok_png, "image/png"));
        assert_eq!(ok["status"], "ok");

        let mut bomb_png = Vec::new();
        bomb_png.extend_from_slice(b"\x89PNG\r\n\x1a\n");
        bomb_png.extend_from_slice(&13u32.to_be_bytes());
        bomb_png.extend_from_slice(b"IHDR");
        bomb_png.extend_from_slice(&10000u32.to_be_bytes());
        bomb_png.extend_from_slice(&10000u32.to_be_bytes());
        let err = parse_envelope(&validate_portrait_source_image_json(&bomb_png, "image/png"));
        assert_eq!(err["status"], "error");
        assert_eq!(err["error"]["kind"], "InvalidFormat");
    }

    #[test]
    fn serialize_character_for_clipboard_omits_portrait_and_stamps_editor() {
        let created = parse_envelope(&create_default_character_json());
        let mut record = created["data"].clone();
        record["editor"] = serde_json::json!("Autre");
        record["version"] = serde_json::json!("0.9.16");
        record["portrait"] = serde_json::json!("data:image/webp;base64,AAA");
        let record_json = serde_json::to_string(&record).expect("serialize input");

        let res = parse_envelope(&serialize_character_for_clipboard_json(&record_json));
        assert_eq!(res["status"], "ok");
        let compact = res["data"].as_str().expect("compact JSON string");
        assert!(!compact.contains('\n'));

        let parsed: Value = serde_json::from_str(compact).expect("valid compact JSON");
        assert_eq!(parsed["editor"], cof2_core::APP_EDITOR);
        assert_eq!(parsed["version"], cof2_core::APP_VERSION);
        assert!(parsed.get("portrait").is_none());
    }

    #[test]
    fn register_book_pack_merges_atlas_idempotently() {
        let initial: Value = serde_json::from_str(&crate::books::get_loaded_books_json())
            .expect("valid loaded books");
        assert_eq!(initial["status"], "ok");
        let books_arr = initial["data"].as_array().expect("array of books");
        assert!(books_arr.iter().any(|b| b == "base"));

        let atlas_pack = serde_json::json!({
            "deities": serde_json::from_str::<Value>(include_str!("../../../src/data/atlas/deities.json")).expect("atlas deities"),
            "paths": serde_json::from_str::<Value>(include_str!("../../../src/data/atlas/paths/profile.json")).expect("atlas paths"),
        });
        let pack_str = serde_json::to_string(&atlas_pack).expect("serialize pack");

        let reg1: Value = serde_json::from_str(&crate::books::register_book_pack_json(
            "\"atlas\"",
            &pack_str,
        ))
        .expect("valid register response");
        assert_eq!(reg1["status"], "ok");

        let reg2: Value = serde_json::from_str(&crate::books::register_book_pack_json(
            "\"atlas\"",
            &pack_str,
        ))
        .expect("valid idempotent register response");
        assert_eq!(reg2["status"], "ok");

        let after: Value = serde_json::from_str(&crate::books::get_loaded_books_json())
            .expect("valid loaded books");
        let after_arr = after["data"].as_array().expect("array of books");
        assert!(after_arr.iter().any(|b| b == "atlas"));

        let default_res: Value =
            serde_json::from_str(&crate::wizard::create_default_character_json())
                .expect("default char");
        let mut record = default_res["data"].clone();
        record["deity"] = Value::String("Abalath".to_string());
        let computed: Value = serde_json::from_str(&crate::progression::compute_character_json(
            &record.to_string(),
        ))
        .expect("compute sheet");
        assert_eq!(computed["status"], "ok");
        assert_eq!(
            computed["data"]["requiredBooks"],
            serde_json::json!(["atlas"])
        );
    }

    #[test]
    fn register_couronne_pack_and_upgrade_people_revision_round_trip() {
        let couronne_pack = serde_json::json!({
            "peoples": serde_json::from_str::<Value>(include_str!("../../../src/data/couronne/peoples.json")).expect("couronne peoples"),
            "paths": serde_json::from_str::<Value>(include_str!("../../../src/data/couronne/paths/racial.json")).expect("couronne paths"),
        });
        let compagnon_pack = serde_json::json!({
            "peoples": serde_json::from_str::<Value>(include_str!("../../../src/data/compagnon/peoples.json")).expect("compagnon peoples"),
            "paths": serde_json::from_str::<Value>(include_str!("../../../src/data/compagnon/paths/racial.json")).expect("compagnon paths"),
        });
        let r_crn: Value = serde_json::from_str(&crate::books::register_book_pack_json(
            "\"couronne\"",
            &couronne_pack.to_string(),
        ))
        .expect("register couronne");
        assert_eq!(r_crn["status"], "ok");
        let r_cmp: Value = serde_json::from_str(&crate::books::register_book_pack_json(
            "\"compagnon\"",
            &compagnon_pack.to_string(),
        ))
        .expect("register compagnon");
        assert_eq!(r_cmp["status"], "ok");

        let wrong_answers = serde_json::json!([
            { "questionId": "couronne-01", "answer": "inconnue" },
            { "questionId": "couronne-02", "answer": "0000" }
        ])
        .to_string();
        let verify = parse_envelope(&verify_book_challenge_json("\"couronne\"", &wrong_answers));
        assert_eq!(verify["status"], "ok");
        assert_eq!(verify["data"]["valid"], false);

        let default_res: Value =
            serde_json::from_str(&crate::wizard::create_default_character_json())
                .expect("default char");
        let mut record = default_res["data"].clone();
        record["peopleId"] = serde_json::json!("kobold-couronne");
        record["selectedPathIds"] = serde_json::json!(["voie-du-kobold-couronne"]);
        record["acquiredAbilities"] = serde_json::json!([
            { "pathId": "voie-du-kobold-couronne", "rank": 1 }
        ]);
        let upgraded = parse_envelope(&crate::progression::upgrade_character_people_revision_json(
            &record.to_string(),
            true,
        ));
        assert_eq!(upgraded["status"], "ok");
        assert_eq!(upgraded["data"]["record"]["peopleId"], "kobold");
        assert_eq!(
            upgraded["data"]["record"]["selectedPathIds"],
            serde_json::json!(["voie-du-kobold-couronne"])
        );
    }

    fn encode_base64(input: &[u8]) -> String {
        const TABLE: &[u8; 64] =
            b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
        for chunk in input.chunks(3) {
            let b0 = u32::from(chunk[0]);
            let b1 = if chunk.len() > 1 {
                u32::from(chunk[1])
            } else {
                0
            };
            let b2 = if chunk.len() > 2 {
                u32::from(chunk[2])
            } else {
                0
            };
            let n = (b0 << 16) | (b1 << 8) | b2;
            out.push(TABLE[((n >> 18) & 63) as usize] as char);
            out.push(TABLE[((n >> 12) & 63) as usize] as char);
            out.push(if chunk.len() > 1 {
                TABLE[((n >> 6) & 63) as usize] as char
            } else {
                '='
            });
            out.push(if chunk.len() > 2 {
                TABLE[(n & 63) as usize] as char
            } else {
                '='
            });
        }
        out
    }
}
