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
pub async fn verify_book_challenge(
    book: ExtensionBookId,
    answers: Vec<BookChallengeAnswer>,
    app: tauri::AppHandle,
) -> BookChallengeVerification {
    let verification = cof2_core::verify_book_challenge(book, &answers);
    if verification.valid {
        if let Some(path) = unlocked_books_path(&app) {
            let path_for_log = path.clone();
            match tauri::async_runtime::spawn_blocking(move || {
                UnlockedBooksStorage::unlock_and_save(&path, book)
            })
            .await
            {
                Ok(Ok(_)) => {}
                Ok(Err(err)) => {
                    eprintln!(
                        "Avertissement : échec de sauvegarde atomique du déverrouillage ({}) : {err}",
                        path_for_log.display()
                    );
                }
                Err(err) => {
                    eprintln!(
                        "Avertissement : échec de la tâche de sauvegarde du déverrouillage ({}) : {err}",
                        path_for_log.display()
                    );
                }
            }
        }
    }
    verification
}

#[tauri::command]
#[specta::specta]
pub async fn get_unlocked_books(app: tauri::AppHandle) -> UnlockedBooksState {
    let Some(path) = unlocked_books_path(&app) else {
        return UnlockedBooksState::default();
    };
    tauri::async_runtime::spawn_blocking(move || UnlockedBooksStorage::load(&path).ok())
        .await
        .ok()
        .flatten()
        .unwrap_or_default()
}
