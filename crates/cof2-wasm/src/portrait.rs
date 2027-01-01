use crate::error::{to_json_result, WasmIpcError};
use cof2_core::{
    encode_portrait_rgba_base64_to_data_uri, validate_source_image_bytes, PortraitError,
};
use wasm_bindgen::prelude::*;

pub(crate) fn encode_portrait_webp_json(rgba_base64: &str, width: u32, height: u32) -> String {
    let result = encode_portrait_rgba_base64_to_data_uri(rgba_base64, width, height).map_err(
        |err| match err {
            PortraitError::TooLarge | PortraitError::SourceTooLarge => {
                WasmIpcError::FileTooLarge(err.to_string())
            }
            other => WasmIpcError::InvalidFormat(other.to_string()),
        },
    );
    to_json_result(result)
}

pub(crate) fn validate_portrait_source_image_json(bytes: &[u8], mime: &str) -> String {
    let result = validate_source_image_bytes(bytes, mime)
        .map(|_| ())
        .map_err(|err| match err {
            PortraitError::SourceTooLarge => WasmIpcError::FileTooLarge(err.to_string()),
            other => WasmIpcError::InvalidFormat(other.to_string()),
        });
    to_json_result(result)
}

#[wasm_bindgen]
pub fn encode_portrait_webp(rgba_base64: &str, width: u32, height: u32) -> String {
    encode_portrait_webp_json(rgba_base64, width, height)
}

#[wasm_bindgen]
pub fn validate_portrait_source_image(bytes: &[u8], mime: &str) -> String {
    validate_portrait_source_image_json(bytes, mime)
}
