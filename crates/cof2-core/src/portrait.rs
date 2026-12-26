use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use thiserror::Error;
use zenwebp::{EncodeRequest, LossyConfig, PixelLayout};

/// Préfixe Data URI strictement requis pour un portrait WebP embarqué dans `.cof2`.
pub const PORTRAIT_DATA_URI_PREFIX: &str = "data:image/webp;base64,";

/// Taille maximale autorisée pour la Data URI WebP complète (512 Kio).
pub const MAX_PORTRAIT_DATA_URI_BYTES: usize = 512 * 1024;

/// Dimension maximale (largeur ou hauteur en pixels) acceptée à l'encodage.
pub const MAX_PORTRAIT_DIMENSION: u32 = 720;

/// Taille maximale autorisée pour une image source importée (10 Mio).
pub const MAX_PORTRAIT_SOURCE_BYTES: usize = 10 * 1024 * 1024;

/// Extensions d'images source acceptées par le sélecteur de portrait.
pub const PORTRAIT_SOURCE_EXTENSIONS: &[&str] = &["png", "jpg", "jpeg", "webp", "gif", "avif"];

/// Paliers de qualité lossy testés pour respecter `MAX_PORTRAIT_DATA_URI_BYTES`.
const PORTRAIT_QUALITY_STEPS: &[f32] = &[82.0, 72.0, 60.0, 48.0, 35.0, 22.0];

/// Erreurs de validation ou d'encodage d'un portrait WebP.
#[derive(Debug, Clone, PartialEq, Eq, Error)]
pub enum PortraitError {
    #[error("Dimensions de portrait invalides (1 à {MAX_PORTRAIT_DIMENSION} px attendus).")]
    InvalidDimensions,
    #[error("Taille du tampon RGBA invalide pour les dimensions fournies.")]
    InvalidPixelBufferLength,
    #[error("Encodage base64 invalide.")]
    InvalidBase64,
    #[error(
        "Format de portrait non autorisé : seul WebP (data:image/webp;base64,...) est accepté."
    )]
    InvalidPrefix,
    #[error("En-tête binaire WebP invalide (signature RIFF/WEBP absente).")]
    InvalidWebpHeader,
    #[error("Le portrait dépasse la taille maximale autorisée (512 Ko).")]
    TooLarge,
    #[error("Échec de l'encodage WebP : {0}")]
    EncodeFailed(String),
}

/// Retourne le type MIME d'image autorisé pour une extension donnée (insensible à la casse).
/// Rejette explicitement `svg` et toute extension non prise en charge.
pub fn source_image_mime_for_extension(ext: &str) -> Option<&'static str> {
    if ext.eq_ignore_ascii_case("png") {
        Some("image/png")
    } else if ext.eq_ignore_ascii_case("jpg") || ext.eq_ignore_ascii_case("jpeg") {
        Some("image/jpeg")
    } else if ext.eq_ignore_ascii_case("webp") {
        Some("image/webp")
    } else if ext.eq_ignore_ascii_case("gif") {
        Some("image/gif")
    } else if ext.eq_ignore_ascii_case("avif") {
        Some("image/avif")
    } else {
        None
    }
}

/// Encode un fichier image source brut en Data URI (`data:<mime>;base64,...`).
pub fn encode_source_image_data_uri(bytes: &[u8], mime: &str) -> String {
    let encoded = STANDARD.encode(bytes);
    format!("data:{mime};base64,{encoded}")
}

/// Valide qu'une Data URI correspond bien à une image WebP `<= 512 Kio`.
pub fn validate_portrait_data_uri(uri: &str) -> Result<(), PortraitError> {
    if uri.len() > MAX_PORTRAIT_DATA_URI_BYTES {
        return Err(PortraitError::TooLarge);
    }

    let payload = uri
        .strip_prefix(PORTRAIT_DATA_URI_PREFIX)
        .ok_or(PortraitError::InvalidPrefix)?;

    if payload.is_empty() {
        return Err(PortraitError::InvalidBase64);
    }

    let decoded = STANDARD
        .decode(payload)
        .map_err(|_| PortraitError::InvalidBase64)?;

    if decoded.len() < 12 || &decoded[0..4] != b"RIFF" || &decoded[8..12] != b"WEBP" {
        return Err(PortraitError::InvalidWebpHeader);
    }

    Ok(())
}

fn expected_rgba_len(width: u32, height: u32) -> Result<usize, PortraitError> {
    if width == 0
        || height == 0
        || width > MAX_PORTRAIT_DIMENSION
        || height > MAX_PORTRAIT_DIMENSION
    {
        return Err(PortraitError::InvalidDimensions);
    }

    let w = usize::try_from(width).map_err(|_| PortraitError::InvalidDimensions)?;
    let h = usize::try_from(height).map_err(|_| PortraitError::InvalidDimensions)?;
    w.checked_mul(h)
        .and_then(|pixels| pixels.checked_mul(4))
        .ok_or(PortraitError::InvalidDimensions)
}

/// Encode un tampon RGBA8 en Data URI WebP lossy (préserve le canal alpha si présent).
pub fn encode_portrait_rgba_to_data_uri(
    rgba: &[u8],
    width: u32,
    height: u32,
) -> Result<String, PortraitError> {
    let expected_len = expected_rgba_len(width, height)?;
    if rgba.len() != expected_len {
        return Err(PortraitError::InvalidPixelBufferLength);
    }

    let (rgba_pixels, _) = rgba.as_chunks::<4>();
    let is_opaque = rgba_pixels.iter().all(|px| px[3] == 255);
    let rgb_owned: Vec<u8>;
    let (pixels, layout): (&[u8], PixelLayout) = if is_opaque {
        let mut buf = Vec::with_capacity((expected_len / 4) * 3);
        for px in rgba_pixels {
            buf.push(px[0]);
            buf.push(px[1]);
            buf.push(px[2]);
        }
        rgb_owned = buf;
        (&rgb_owned, PixelLayout::Rgb8)
    } else {
        (rgba, PixelLayout::Rgba8)
    };

    for &quality in PORTRAIT_QUALITY_STEPS {
        let config = LossyConfig::new().with_quality(quality);
        let webp_bytes = EncodeRequest::lossy(&config, pixels, layout, width, height)
            .encode()
            .map_err(|e| PortraitError::EncodeFailed(e.to_string()))?;

        let b64 = STANDARD.encode(&webp_bytes);
        let total_len = PORTRAIT_DATA_URI_PREFIX.len().saturating_add(b64.len());
        if total_len <= MAX_PORTRAIT_DATA_URI_BYTES {
            let mut uri = String::with_capacity(total_len);
            uri.push_str(PORTRAIT_DATA_URI_PREFIX);
            uri.push_str(&b64);
            validate_portrait_data_uri(&uri)?;
            return Ok(uri);
        }
    }

    Err(PortraitError::TooLarge)
}

/// Décode un tampon RGBA8 encodé en base64 (avec garde anti-DoS) puis le compresse en WebP.
pub fn encode_portrait_rgba_base64_to_data_uri(
    rgba_base64: &str,
    width: u32,
    height: u32,
) -> Result<String, PortraitError> {
    let expected_len = expected_rgba_len(width, height)?;
    // Borne stricte avant allocation du tampon décodé (ceil(n / 3) * 4).
    let expected_b64_len = expected_len.div_ceil(3).saturating_mul(4);
    if rgba_base64.len() > expected_b64_len {
        return Err(PortraitError::InvalidPixelBufferLength);
    }

    let rgba = STANDARD
        .decode(rgba_base64)
        .map_err(|_| PortraitError::InvalidBase64)?;

    encode_portrait_rgba_to_data_uri(&rgba, width, height)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_opaque_rgba_to_valid_webp_data_uri() {
        let width = 8u32;
        let height = 12u32;
        let mut rgba = Vec::with_capacity((width * height * 4) as usize);
        for y in 0..height {
            for x in 0..width {
                rgba.extend_from_slice(&[(x * 30) as u8, (y * 20) as u8, 120, 255]);
            }
        }

        let uri = encode_portrait_rgba_to_data_uri(&rgba, width, height)
            .expect("opaque portrait encoding should succeed");
        assert!(uri.starts_with(PORTRAIT_DATA_URI_PREFIX));
        assert!(uri.len() <= MAX_PORTRAIT_DATA_URI_BYTES);
        assert!(validate_portrait_data_uri(&uri).is_ok());
    }

    #[test]
    fn encodes_transparent_rgba_to_valid_webp_data_uri() {
        let width = 8u32;
        let height = 12u32;
        let mut rgba = Vec::with_capacity((width * height * 4) as usize);
        for y in 0..height {
            for x in 0..width {
                let alpha = if (x + y) % 2 == 0 { 0 } else { 255 };
                rgba.extend_from_slice(&[200, 120, 60, alpha]);
            }
        }

        let b64 = STANDARD.encode(&rgba);
        let uri = encode_portrait_rgba_base64_to_data_uri(&b64, width, height)
            .expect("transparent portrait encoding should succeed");
        assert!(uri.starts_with(PORTRAIT_DATA_URI_PREFIX));
        assert!(validate_portrait_data_uri(&uri).is_ok());
    }

    #[test]
    fn validates_and_rejects_invalid_data_uris() {
        assert_eq!(
            validate_portrait_data_uri("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="),
            Err(PortraitError::InvalidPrefix)
        );
        assert_eq!(
            validate_portrait_data_uri("data:image/png;base64,iVBORw0KGgo="),
            Err(PortraitError::InvalidPrefix)
        );
        assert_eq!(
            validate_portrait_data_uri("data:image/webp;base64,!!!invalid!!!"),
            Err(PortraitError::InvalidBase64)
        );
        let fake_header = format!(
            "{PORTRAIT_DATA_URI_PREFIX}{}",
            STANDARD.encode(b"NOT_A_WEBP_PAYLOAD")
        );
        assert_eq!(
            validate_portrait_data_uri(&fake_header),
            Err(PortraitError::InvalidWebpHeader)
        );
        let oversized = format!(
            "{PORTRAIT_DATA_URI_PREFIX}{}",
            "A".repeat(MAX_PORTRAIT_DATA_URI_BYTES)
        );
        assert_eq!(
            validate_portrait_data_uri(&oversized),
            Err(PortraitError::TooLarge)
        );
    }

    #[test]
    fn rejects_invalid_dimensions_and_buffer_lengths() {
        assert_eq!(
            encode_portrait_rgba_to_data_uri(&[], 0, 10),
            Err(PortraitError::InvalidDimensions)
        );
        assert_eq!(
            encode_portrait_rgba_to_data_uri(&[], MAX_PORTRAIT_DIMENSION + 1, 10),
            Err(PortraitError::InvalidDimensions)
        );
        assert_eq!(
            encode_portrait_rgba_to_data_uri(&[0; 12], 2, 2),
            Err(PortraitError::InvalidPixelBufferLength)
        );
    }

    #[test]
    fn maps_allowed_source_image_extensions_and_rejects_svg() {
        assert_eq!(source_image_mime_for_extension("png"), Some("image/png"));
        assert_eq!(source_image_mime_for_extension("PNG"), Some("image/png"));
        assert_eq!(source_image_mime_for_extension("jpg"), Some("image/jpeg"));
        assert_eq!(source_image_mime_for_extension("JPEG"), Some("image/jpeg"));
        assert_eq!(source_image_mime_for_extension("webp"), Some("image/webp"));
        assert_eq!(source_image_mime_for_extension("gif"), Some("image/gif"));
        assert_eq!(source_image_mime_for_extension("avif"), Some("image/avif"));
        assert_eq!(source_image_mime_for_extension("svg"), None);
        assert_eq!(source_image_mime_for_extension("SVG"), None);
        assert_eq!(source_image_mime_for_extension("pdf"), None);
        assert_eq!(source_image_mime_for_extension(""), None);

        assert_eq!(
            encode_source_image_data_uri(b"abc", "image/png"),
            "data:image/png;base64,YWJj"
        );
    }
}
