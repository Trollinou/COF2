use crate::error::{parse_json, to_json_result};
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

#[wasm_bindgen]
pub fn get_book_challenge_questions(book_json: &str) -> String {
    get_book_challenge_questions_json(book_json)
}

#[wasm_bindgen]
pub fn verify_book_challenge(book_json: &str, answers_json: &str) -> String {
    verify_book_challenge_json(book_json, answers_json)
}
