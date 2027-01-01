pub mod books;
pub mod engine;
pub mod models;
pub mod portrait;
pub mod rules;
pub mod validation;

/// Version applicative unique alignée sur `[workspace.package].version` (`Cargo.toml`).
pub const APP_VERSION: &str = env!("CARGO_PKG_VERSION");

/// Identifiant officiel de l'application inscrit dans les fichiers `.cof2`.
pub const APP_EDITOR: &str = "Le Grimoire d'Osgild";

pub use books::{
    detect_required_books, get_book_challenge_questions, verify_book_challenge,
    BookChallengeAnswer, BookChallengeQuestion, BookChallengeVerification, BookQuestionCheckResult,
    ExtensionBookId, UnlockedBooksState,
};

#[cfg(target_arch = "wasm32")]
pub use engine::creation::set_wasm_clock_millis;
pub use engine::RulesEngine;
pub use models::*;
pub use portrait::{
    encode_portrait_rgba_base64_to_data_uri, encode_portrait_rgba_to_data_uri,
    encode_source_image_data_uri, parse_source_image_dimensions, source_image_mime_for_extension,
    validate_portrait_data_uri, validate_source_image_bytes, PortraitError,
    MAX_PORTRAIT_DATA_URI_BYTES, MAX_PORTRAIT_DIMENSION, MAX_PORTRAIT_SOURCE_BYTES,
    MAX_PORTRAIT_SOURCE_DIMENSION, MAX_PORTRAIT_SOURCE_PIXELS, PORTRAIT_DATA_URI_PREFIX,
    PORTRAIT_SOURCE_EXTENSIONS,
};
pub use rules::{RuleError, RulesDatabase};
pub use validation::{validate_and_migrate_record, ValidationResult};
