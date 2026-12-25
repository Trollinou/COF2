use cof2_core::{
    BookChallengeAnswer, BookChallengeQuestion, BookChallengeVerification, ExtensionBookId,
    UnlockedBooksState,
};
use cof2_storage::UnlockedBooksStorage;
use std::path::PathBuf;
use tauri::Manager;

const UNLOCKED_BOOKS_FILENAME: &str = "unlocked-books.json";

fn unlocked_books_path(app: &tauri::AppHandle) -> Option<PathBuf> {
    app.path()
        .app_config_dir()
        .ok()
        .map(|dir| dir.join(UNLOCKED_BOOKS_FILENAME))
}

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
    app: tauri::AppHandle,
) -> BookChallengeVerification {
    let verification = cof2_core::verify_book_challenge(book, &answers);
    if verification.valid {
        if let Some(path) = unlocked_books_path(&app) {
            if let Err(err) = UnlockedBooksStorage::unlock_and_save(&path, book) {
                eprintln!(
                    "Avertissement : échec de sauvegarde atomique du déverrouillage ({}) : {err}",
                    path.display()
                );
            }
        }
    }
    verification
}

#[tauri::command]
#[specta::specta]
pub fn get_unlocked_books(app: tauri::AppHandle) -> UnlockedBooksState {
    unlocked_books_path(&app)
        .and_then(|path| UnlockedBooksStorage::load(&path).ok())
        .unwrap_or_default()
}

#[tauri::command]
#[specta::specta]
pub fn sync_unlocked_books(
    incoming: UnlockedBooksState,
    app: tauri::AppHandle,
) -> UnlockedBooksState {
    let Some(path) = unlocked_books_path(&app) else {
        return incoming;
    };
    match UnlockedBooksStorage::merge_and_save(&path, incoming) {
        Ok(merged) => merged,
        Err(err) => {
            eprintln!(
                "Avertissement : échec de synchronisation du déverrouillage ({}) : {err}",
                path.display()
            );
            incoming
        }
    }
}
