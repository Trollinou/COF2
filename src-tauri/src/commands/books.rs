use cof2_core::{
    BookChallengeAnswer, BookChallengeQuestion, BookChallengeVerification, ExtensionBookId,
};

#[tauri::command]
#[specta::specta]
pub fn get_book_challenge_questions(book: ExtensionBookId) -> Vec<BookChallengeQuestion> {
    cof2_core::get_book_challenge_questions(book)
}

#[tauri::command]
#[specta::specta]
pub fn verify_book_challenge(
    book: ExtensionBookId,
    answers: Vec<BookChallengeAnswer>,
) -> BookChallengeVerification {
    cof2_core::verify_book_challenge(book, &answers)
}
