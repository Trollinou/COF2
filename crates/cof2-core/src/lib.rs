pub mod engine;
pub mod models;
pub mod rules;
pub mod validation;

/// Version applicative unique alignée sur `[workspace.package].version` (`Cargo.toml`).
pub const APP_VERSION: &str = env!("CARGO_PKG_VERSION");

pub use engine::RulesEngine;
pub use models::*;
pub use rules::{RuleError, RulesDatabase};
pub use validation::{validate_and_migrate_record, ValidationResult};
