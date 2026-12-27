use cof2_core::models::CharacterRecord;
use cof2_core::{ExtensionBookId, UnlockedBooksState};
use std::fs;
use std::io::{self, BufWriter, ErrorKind, Read, Write};
use std::path::{Path, PathBuf};
use tempfile::NamedTempFile;
use thiserror::Error;

/// Taille maximale autorisée pour un fichier de personnage (10 Mo, aligné sur SECURITY.md).
pub const MAX_CHARACTER_FILE_BYTES: u64 = 10 * 1024 * 1024;
/// Taille maximale autorisée pour le fichier de déverrouillage des ouvrages (64 Ko).
pub const MAX_UNLOCKED_BOOKS_FILE_BYTES: u64 = 64 * 1024;

#[derive(Debug, Error)]
pub enum StorageError {
    #[error("Erreur I/O : {0}")]
    Io(#[from] std::io::Error),
    #[error("Erreur de sérialisation JSON : {0}")]
    Serialization(#[from] serde_json::Error),
    #[error("Fichier introuvable : {0}")]
    NotFound(String),
    #[error("Fichier trop volumineux ({size} octets, maximum autorisé : {max} octets)")]
    FileTooLarge { size: u64, max: u64 },
    #[error("Extension de fichier non autorisée : {0} (attendu : .cof2 ou .json)")]
    InvalidExtension(String),
    #[error("Fiche de personnage invalide : {0}")]
    InvalidRecord(String),
}

pub struct CharacterStorage;

impl CharacterStorage {
    /// Sauvegarde atomique : écriture dans un fichier temporaire unique puis renommage (zéro corruption).
    ///
    /// Note : la validation d'extension et de contenu est déléguée à la couche appelante (IPC),
    /// afin de permettre notamment la lecture et l'écriture de copies `.bak`.
    pub fn save_atomic<P: AsRef<Path>>(
        path: P,
        record: &CharacterRecord,
    ) -> Result<(), StorageError> {
        if record.editor == cof2_core::APP_EDITOR && record.version == cof2_core::APP_VERSION {
            write_atomic_with(path, |writer| {
                serde_json::to_writer_pretty(writer, record)?;
                Ok(())
            })
        } else {
            let stamped = record.with_export_metadata();
            write_atomic_with(path, |writer| {
                serde_json::to_writer_pretty(writer, &stamped)?;
                Ok(())
            })
        }
    }

    /// Sauvegarde atomique avec création d'une copie de secours `.bak` atomique si le fichier cible existe déjà.
    pub fn save_atomic_with_backup<P: AsRef<Path>>(
        path: P,
        record: &CharacterRecord,
    ) -> Result<(), StorageError> {
        let target_path = path.as_ref();
        match fs::File::open(target_path) {
            Ok(mut src) => {
                if !src.metadata()?.is_file() {
                    return Err(StorageError::Io(io::Error::new(
                        ErrorKind::InvalidInput,
                        format!(
                            "Le chemin n'est pas un fichier régulier : {}",
                            target_path.display()
                        ),
                    )));
                }
                let parent = resolve_parent_dir(target_path);
                let backup_path = backup_path_for(target_path);
                let mut tmp_bak = NamedTempFile::new_in(parent)?;
                io::copy(&mut src, tmp_bak.as_file_mut())?;
                tmp_bak.as_file().sync_all()?;
                persist_with_retry(tmp_bak, &backup_path)?;
                sync_parent_dir(parent);
            }
            Err(err) if err.kind() == ErrorKind::NotFound => {}
            Err(err) => return Err(StorageError::Io(err)),
        }
        Self::save_atomic(target_path, record)
    }

    /// Charge un personnage depuis un fichier `.cof2` ou `.json` avec contrôle de taille et validation.
    pub fn load<P: AsRef<Path>>(path: P) -> Result<CharacterRecord, StorageError> {
        let bytes = Self::read_checked_bytes(path)?;
        let record: CharacterRecord = serde_json::from_slice(strip_utf8_bom(&bytes))?;
        validate_loaded_record(&record)?;
        Ok(record)
    }

    /// Charge le JSON brut d'un fichier `.cof2` ou `.json` avec contrôle de taille (pour migration/validation).
    pub fn load_raw_json<P: AsRef<Path>>(path: P) -> Result<serde_json::Value, StorageError> {
        let bytes = Self::read_checked_bytes(path)?;
        let value: serde_json::Value = serde_json::from_slice(strip_utf8_bom(&bytes))?;
        Ok(value)
    }

    fn read_checked_bytes<P: AsRef<Path>>(path: P) -> Result<Vec<u8>, StorageError> {
        read_checked_bytes_with_limit(path, MAX_CHARACTER_FILE_BYTES)
    }

    /// Vérifie que le chemin pointe vers un fichier `.cof2` ou `.json`.
    pub fn validate_character_extension<P: AsRef<Path>>(path: P) -> Result<(), StorageError> {
        let target_path = path.as_ref();
        let ext = target_path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("");

        if ext.eq_ignore_ascii_case("cof2") || ext.eq_ignore_ascii_case("json") {
            Ok(())
        } else {
            Err(StorageError::InvalidExtension(
                target_path.display().to_string(),
            ))
        }
    }
}

/// Persistance atomique dédiée à l'état de déverrouillage des ouvrages (Desktop Tauri).
pub struct UnlockedBooksStorage;

impl UnlockedBooksStorage {
    /// Charge l'état de déverrouillage (retourne l'état verrouillé par défaut si absent).
    pub fn load<P: AsRef<Path>>(path: P) -> Result<UnlockedBooksState, StorageError> {
        match read_checked_bytes_with_limit(path, MAX_UNLOCKED_BOOKS_FILE_BYTES) {
            Ok(bytes) => Ok(serde_json::from_slice(strip_utf8_bom(&bytes))?),
            Err(StorageError::NotFound(_)) => Ok(UnlockedBooksState::default()),
            Err(err) => Err(err),
        }
    }

    /// Sauvegarde atomiquement l'état de déverrouillage.
    pub fn save_atomic<P: AsRef<Path>>(
        path: P,
        state: &UnlockedBooksState,
    ) -> Result<(), StorageError> {
        write_atomic_with(path, |writer| {
            serde_json::to_writer_pretty(writer, state)?;
            Ok(())
        })
    }

    /// Déverrouille de façon monotone un ouvrage et persiste atomiquement l'état.
    pub fn unlock_and_save<P: AsRef<Path>>(
        path: P,
        book: ExtensionBookId,
    ) -> Result<UnlockedBooksState, StorageError> {
        let target_path = path.as_ref();
        let mut current = Self::load(target_path).unwrap_or_default();
        current.unlock(book);
        Self::save_atomic(target_path, &current)?;
        Ok(current)
    }

    /// Fusionne de façon monotone un état entrant avec le fichier disque (jamais `true` -> `false`).
    pub fn merge_and_save<P: AsRef<Path>>(
        path: P,
        incoming: UnlockedBooksState,
    ) -> Result<UnlockedBooksState, StorageError> {
        let target_path = path.as_ref();
        let (existing, file_existed) =
            match read_checked_bytes_with_limit(target_path, MAX_UNLOCKED_BOOKS_FILE_BYTES) {
                Ok(bytes) => {
                    let parsed =
                        serde_json::from_slice::<UnlockedBooksState>(strip_utf8_bom(&bytes))
                            .unwrap_or_default();
                    (parsed, true)
                }
                Err(StorageError::NotFound(_)) => (UnlockedBooksState::default(), false),
                Err(_) => (UnlockedBooksState::default(), false),
            };
        let merged = existing.merge(incoming);
        if merged != existing || (!file_existed && merged.has_any()) {
            Self::save_atomic(target_path, &merged)?;
        }
        Ok(merged)
    }
}

fn write_atomic_with<P: AsRef<Path>, F>(path: P, write_fn: F) -> Result<(), StorageError>
where
    F: FnOnce(&mut BufWriter<&mut fs::File>) -> Result<(), StorageError>,
{
    let target_path = path.as_ref();
    let parent = resolve_parent_dir(target_path);
    fs::create_dir_all(parent)?;

    let mut tmp = NamedTempFile::new_in(parent)?;
    {
        let mut writer = BufWriter::new(tmp.as_file_mut());
        write_fn(&mut writer)?;
        writer.flush()?;
    }
    tmp.as_file().sync_all()?;

    persist_with_retry(tmp, target_path)?;
    sync_parent_dir(parent);
    Ok(())
}

fn read_checked_bytes_with_limit<P: AsRef<Path>>(
    path: P,
    max_bytes: u64,
) -> Result<Vec<u8>, StorageError> {
    let target_path = path.as_ref();
    let file = fs::File::open(target_path).map_err(|err| {
        if err.kind() == ErrorKind::NotFound {
            StorageError::NotFound(target_path.display().to_string())
        } else {
            StorageError::Io(err)
        }
    })?;

    let metadata = file.metadata()?;
    if !metadata.is_file() {
        return Err(StorageError::Io(io::Error::new(
            ErrorKind::InvalidInput,
            format!(
                "Le chemin n'est pas un fichier régulier : {}",
                target_path.display()
            ),
        )));
    }

    let metadata_len = metadata.len();
    if metadata_len > max_bytes {
        return Err(StorageError::FileTooLarge {
            size: metadata_len,
            max: max_bytes,
        });
    }

    let mut bytes = Vec::with_capacity(usize::try_from(metadata_len).unwrap_or(0));
    file.take(max_bytes + 1).read_to_end(&mut bytes)?;

    if bytes.len() as u64 > max_bytes {
        return Err(StorageError::FileTooLarge {
            size: bytes.len() as u64,
            max: max_bytes,
        });
    }

    Ok(bytes)
}

fn resolve_parent_dir(path: &Path) -> &Path {
    match path.parent() {
        Some(parent) if !parent.as_os_str().is_empty() => parent,
        _ => Path::new("."),
    }
}

fn backup_path_for(path: &Path) -> PathBuf {
    let mut os_str = path.as_os_str().to_os_string();
    os_str.push(".bak");
    PathBuf::from(os_str)
}

fn strip_utf8_bom(bytes: &[u8]) -> &[u8] {
    bytes.strip_prefix(b"\xEF\xBB\xBF").unwrap_or(bytes)
}

fn validate_loaded_record(record: &CharacterRecord) -> Result<(), StorageError> {
    if record.id.trim().is_empty() {
        return Err(StorageError::InvalidRecord(
            "identifiant de personnage manquant".to_string(),
        ));
    }
    if record.level == 0 {
        return Err(StorageError::InvalidRecord(
            "le niveau du personnage doit être supérieur ou égal à 1".to_string(),
        ));
    }
    Ok(())
}

/// Persiste atomiquement un fichier temporaire avec retry borné sous Windows
/// (absorbe les verrous transitoires NTFS / antivirus lors de remplacements concurrents).
#[cfg(windows)]
fn persist_with_retry(mut tmp: NamedTempFile, target_path: &Path) -> Result<(), io::Error> {
    const MAX_RETRIES: u32 = 6;
    let mut backoff_ms = 5u64;
    let mut attempt = 0u32;

    loop {
        match tmp.persist(target_path) {
            Ok(_) => return Ok(()),
            Err(err) => {
                let is_transient = err.error.kind() == ErrorKind::PermissionDenied
                    || matches!(err.error.raw_os_error(), Some(5 | 32 | 33));
                if is_transient && attempt < MAX_RETRIES {
                    tmp = err.file;
                    std::thread::sleep(std::time::Duration::from_millis(backoff_ms));
                    backoff_ms = (backoff_ms * 2).min(80);
                    attempt += 1;
                } else {
                    return Err(err.error);
                }
            }
        }
    }
}

/// Persiste atomiquement un fichier temporaire sur les systèmes non-Windows.
#[cfg(not(windows))]
fn persist_with_retry(tmp: NamedTempFile, target_path: &Path) -> Result<(), io::Error> {
    tmp.persist(target_path)
        .map(|_| ())
        .map_err(|err| err.error)
}

#[cfg(unix)]
fn sync_parent_dir(parent: &Path) {
    // Certains systèmes de fichiers virtuels ou réseau retournent EINVAL sur fsync de répertoire :
    // le sync du dossier reste donc en best-effort après le persist atomique.
    let _ = fs::File::open(parent).and_then(|dir| dir.sync_all());
}

#[cfg(not(unix))]
fn sync_parent_dir(_parent: &Path) {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_resolve_parent_dir() {
        assert_eq!(resolve_parent_dir(Path::new("hero.cof2")), Path::new("."));
        assert_eq!(resolve_parent_dir(Path::new("")), Path::new("."));
        assert_eq!(
            resolve_parent_dir(Path::new("saves/hero.cof2")),
            Path::new("saves")
        );
        assert_eq!(
            resolve_parent_dir(Path::new("/tmp/saves/hero.cof2")),
            Path::new("/tmp/saves")
        );
    }

    #[test]
    fn test_strip_utf8_bom() {
        assert_eq!(strip_utf8_bom(b"\xEF\xBB\xBF{\"a\":1}"), b"{\"a\":1}");
        assert_eq!(strip_utf8_bom(b"{\"a\":1}"), b"{\"a\":1}");
        assert_eq!(strip_utf8_bom(b""), b"");
    }

    #[test]
    fn test_backup_path_for() {
        assert_eq!(
            backup_path_for(Path::new("/tmp/hero.cof2")),
            PathBuf::from("/tmp/hero.cof2.bak")
        );
        assert_eq!(
            backup_path_for(Path::new("hero")),
            PathBuf::from("hero.bak")
        );
    }
}
