use crate::error::{parse_json, to_json_result, WasmIpcError};
use cof2_core::{
    serialize_character_for_clipboard as core_serialize_for_clipboard, CharacterRecord,
};
use wasm_bindgen::prelude::*;

pub(crate) fn serialize_character_for_clipboard_json(record_json: &str) -> String {
    let result = (|| -> Result<String, WasmIpcError> {
        let record: CharacterRecord = parse_json(record_json)?;
        core_serialize_for_clipboard(&record)
            .map_err(|e| WasmIpcError::InvalidFormat(e.to_string()))
    })();
    to_json_result(result)
}

#[wasm_bindgen]
pub fn serialize_character_for_clipboard(record_json: &str) -> String {
    serialize_character_for_clipboard_json(record_json)
}
