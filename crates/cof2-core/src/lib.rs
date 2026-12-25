pub mod books;
pub mod engine;
pub mod models;
pub mod rules;
pub mod validation;

/// Version applicative unique alignée sur `[workspace.package].version` (`Cargo.toml`).
pub const APP_VERSION: &str = env!("CARGO_PKG_VERSION");

pub use books::{
    detect_required_books, get_book_challenge_questions, verify_book_challenge,
    BookChallengeAnswer, BookChallengeQuestion, BookChallengeVerification, BookQuestionCheckResult,
    ExtensionBookId, UnlockedBooksState,
};

#[cfg(target_arch = "wasm32")]
pub use engine::creation::set_wasm_clock_millis;
pub use engine::RulesEngine;
pub use models::*;
pub use rules::{RuleError, RulesDatabase};
pub use validation::{validate_and_migrate_record, ValidationResult};
