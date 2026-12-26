use crate::error::{to_json_result, WasmIpcError};
use cof2_core::{encode_portrait_rgba_base64_to_data_uri, PortraitError};
use wasm_bindgen::prelude::*;

pub(crate) fn encode_portrait_webp_json(rgba_base64: &str, width: u32, height: u32) -> String {
    let result = encode_portrait_rgba_base64_to_data_uri(rgba_base64, width, height).map_err(
        |err| match err {
            PortraitError::TooLarge => WasmIpcError::FileTooLarge(err.to_string()),
            other => WasmIpcError::InvalidFormat(other.to_string()),
        },
    );
    to_json_result(result)
}

#[wasm_bindgen]
pub fn encode_portrait_webp(rgba_base64: &str, width: u32, height: u32) -> String {
    encode_portrait_webp_json(rgba_base64, width, height)
}
