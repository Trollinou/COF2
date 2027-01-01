use crate::error::{
    loaded_books_in_db, parse_json, register_book_pack_in_db, to_json_result, WasmIpcError,
};
use cof2_core::rules::BookPackPayload;
use cof2_core::{BookChallengeAnswer, ExtensionBookId};
use wasm_bindgen::prelude::*;

pub(crate) fn get_book_challenge_questions_json(book_json: &str) -> String {
    let res = (|| {
        let book = parse_json::<ExtensionBookId>(book_json)?;
        Ok(cof2_core::get_book_challenge_questions(book))
    })();
    to_json_result(res)
}

pub(crate) fn verify_book_challenge_json(book_json: &str, answers_json: &str) -> String {
    let res = (|| {
        let book = parse_json::<ExtensionBookId>(book_json)?;
        let answers = parse_json::<Vec<BookChallengeAnswer>>(answers_json)?;
        Ok(cof2_core::verify_book_challenge(book, &answers))
    })();
    to_json_result(res)
}

pub(crate) fn register_book_pack_json(book_json: &str, pack_json: &str) -> String {
    let res = (|| {
        let book = parse_json::<String>(book_json)?;
        if book.trim().is_empty() {
            return Err(WasmIpcError::InvalidFormat(
                "Identifiant de livre vide".to_string(),
            ));
        }
        let pack = parse_json::<BookPackPayload>(pack_json)?;
        register_book_pack_in_db(&book, pack)
    })();
    to_json_result(res)
}

pub(crate) fn get_loaded_books_json() -> String {
    to_json_result(loaded_books_in_db())
}

#[wasm_bindgen]
pub fn get_book_challenge_questions(book_json: &str) -> String {
    get_book_challenge_questions_json(book_json)
}

#[wasm_bindgen]
pub fn verify_book_challenge(book_json: &str, answers_json: &str) -> String {
    verify_book_challenge_json(book_json, answers_json)
}

#[wasm_bindgen]
pub fn register_book_pack(book_json: &str, pack_json: &str) -> String {
    register_book_pack_json(book_json, pack_json)
}

#[wasm_bindgen]
pub fn get_loaded_books() -> String {
    get_loaded_books_json()
}
