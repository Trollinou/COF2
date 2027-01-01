use cof2_core::rules::BookPackPayload;
use cof2_core::RulesDatabase;
use serde::de::DeserializeOwned;
use serde::Serialize;
use std::sync::{OnceLock, RwLock};

/// Taille maximale autorisée pour une fiche JSON brute (10 Mo, alignée sur `cof2-storage`).
pub const MAX_CHARACTER_FILE_BYTES: u64 = 10 * 1024 * 1024;

/// Miroir exact de `IpcError` (`src-tauri/src/commands/mod.rs`) pour garantir un contrat identique.
#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", content = "message")]
#[allow(dead_code)]
pub enum WasmIpcError {
    Cancelled,
    InvalidExtension(String),
    NotFound(String),
    FileTooLarge(String),
    Io(String),
    InvalidFormat(String),
    Rules(String),
    Window(String),
}

/// Enveloppe de retour alignée sur `Result<T, IpcError>` généré par `tauri-specta`.
#[derive(Debug, Serialize)]
#[serde(tag = "status", rename_all = "lowercase")]
pub enum WasmResult<T> {
    Ok { data: T },
    Error { error: WasmIpcError },
}

static WASM_RULES_DB: OnceLock<Result<RwLock<RulesDatabase>, String>> = OnceLock::new();

fn rules_lock() -> Result<&'static RwLock<RulesDatabase>, WasmIpcError> {
    match WASM_RULES_DB.get_or_init(|| {
        RulesDatabase::load_embedded_base()
            .map(RwLock::new)
            .map_err(|e| e.to_string())
    }) {
        Ok(lock) => Ok(lock),
        Err(msg) => Err(WasmIpcError::Rules(msg.clone())),
    }
}

/// Exécute une opération en lecture sur la base de règles WASM sans jamais paniquer.
pub fn with_rules<T>(
    f: impl FnOnce(&RulesDatabase) -> Result<T, WasmIpcError>,
) -> Result<T, WasmIpcError> {
    let guard = rules_lock()?
        .read()
        .map_err(|e| WasmIpcError::Rules(format!("Verrou règles empoisonné : {e}")))?;
    f(&guard)
}

/// Fusionne dynamiquement un pack de règles d'extension dans la base WASM (idempotent).
pub fn register_book_pack_in_db(book: &str, pack: BookPackPayload) -> Result<(), WasmIpcError> {
    let mut guard = rules_lock()?
        .write()
        .map_err(|e| WasmIpcError::Rules(format!("Verrou règles empoisonné : {e}")))?;
    guard
        .merge_pack(book, pack)
        .map_err(|e| WasmIpcError::Rules(e.to_string()))
}

/// Retourne la liste triée des livres actuellement chargés dans la base WASM.
pub fn loaded_books_in_db() -> Result<Vec<String>, WasmIpcError> {
    with_rules(|db| {
        let mut books: Vec<String> = db.loaded_books.iter().cloned().collect();
        books.sort();
        Ok(books)
    })
}

/// Retire un éventuel BOM UTF-8 en tête de chaîne JSON.
pub fn strip_utf8_bom(raw: &str) -> &str {
    raw.strip_prefix('\u{feff}').unwrap_or(raw)
}

/// Désérialise un argument JSON en retournant une erreur typée `InvalidFormat` sans jamais paniquer.
pub fn parse_json<T: DeserializeOwned>(raw: &str) -> Result<T, WasmIpcError> {
    serde_json::from_str(strip_utf8_bom(raw))
        .map_err(|e| WasmIpcError::InvalidFormat(e.to_string()))
}

/// Sérialise un `Result<T, WasmIpcError>` en JSON strictement compatible avec `Result<T, IpcError>`.
pub fn to_json_result<T: Serialize>(res: Result<T, WasmIpcError>) -> String {
    let envelope = match res {
        Ok(data) => WasmResult::Ok { data },
        Err(error) => WasmResult::Error { error },
    };
    serde_json::to_string(&envelope).unwrap_or_else(|e| {
        let fallback = WasmResult::<()>::Error {
            error: WasmIpcError::InvalidFormat(format!("Erreur de sérialisation JSON : {e}")),
        };
        serde_json::to_string(&fallback).unwrap_or_else(|_| {
            r#"{"status":"error","error":{"kind":"InvalidFormat","message":"Erreur de sérialisation JSON"}}"#
                .to_string()
        })
    })
}

/// Sérialise une valeur issue d'une commande infaillible dans l'enveloppe `WasmResult::Ok`.
#[allow(dead_code)]
pub fn to_ok_json<T: Serialize>(data: T) -> String {
    to_json_result(Ok(data))
}
