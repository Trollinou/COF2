use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use image_webp::{ColorType, EncoderParams, WebPEncoder};
use thiserror::Error;

/// Préfixe Data URI strictement requis pour un portrait WebP embarqué dans `.cof2`.
pub const PORTRAIT_DATA_URI_PREFIX: &str = "data:image/webp;base64,";

/// Taille maximale autorisée pour la Data URI WebP complète (512 Kio).
pub const MAX_PORTRAIT_DATA_URI_BYTES: usize = 512 * 1024;

/// Dimension maximale (largeur ou hauteur en pixels) acceptée à l'encodage.
pub const MAX_PORTRAIT_DIMENSION: u32 = 720;

/// Taille maximale autorisée pour une image source importée (10 Mio).
pub const MAX_PORTRAIT_SOURCE_BYTES: usize = 10 * 1024 * 1024;

/// Dimension maximale (largeur ou hauteur en pixels) autorisée pour une image source importée.
pub const MAX_PORTRAIT_SOURCE_DIMENSION: u32 = 8192;

/// Nombre maximal de pixels (largeur × hauteur) autorisé pour une image source importée (33 MP).
pub const MAX_PORTRAIT_SOURCE_PIXELS: u64 = 33_000_000;

/// Extensions d'images source acceptées par le sélecteur de portrait.
pub const PORTRAIT_SOURCE_EXTENSIONS: &[&str] = &["png", "jpg", "jpeg", "webp", "gif", "avif"];

/// Paliers de qualité lossy testés pour respecter `MAX_PORTRAIT_DATA_URI_BYTES`.
const PORTRAIT_QUALITY_STEPS: &[u8] = &[82, 72, 60, 48, 35, 22, 15];

/// Erreurs de validation ou d'encodage d'un portrait WebP.
#[derive(Debug, Clone, PartialEq, Eq, Error)]
pub enum PortraitError {
    #[error("Dimensions de portrait invalides (1 à {MAX_PORTRAIT_DIMENSION} px attendus).")]
    InvalidDimensions,
    #[error("Le fichier image sélectionné est vide.")]
    SourceEmpty,
    #[error("L'image dépasse la taille maximale autorisée (10 Mo).")]
    SourceTooLarge,
    #[error("En-tête d'image source invalide ou corrompu.")]
    InvalidSourceHeader,
    #[error("Dimensions d'image trop grandes ({width}×{height} px ; maximum {MAX_PORTRAIT_SOURCE_DIMENSION}×{MAX_PORTRAIT_SOURCE_DIMENSION} px et 33 millions de pixels).")]
    SourceDimensionsTooLarge { width: u32, height: u32 },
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

fn read_u16_be(bytes: &[u8], offset: usize) -> Option<u16> {
    let slice = bytes.get(offset..offset.checked_add(2)?)?;
    Some(u16::from_be_bytes([slice[0], slice[1]]))
}

fn read_u16_le(bytes: &[u8], offset: usize) -> Option<u16> {
    let slice = bytes.get(offset..offset.checked_add(2)?)?;
    Some(u16::from_le_bytes([slice[0], slice[1]]))
}

fn read_u32_be(bytes: &[u8], offset: usize) -> Option<u32> {
    let slice = bytes.get(offset..offset.checked_add(4)?)?;
    Some(u32::from_be_bytes([slice[0], slice[1], slice[2], slice[3]]))
}

fn read_u32_le(bytes: &[u8], offset: usize) -> Option<u32> {
    let slice = bytes.get(offset..offset.checked_add(4)?)?;
    Some(u32::from_le_bytes([slice[0], slice[1], slice[2], slice[3]]))
}

fn read_u24_le(bytes: &[u8], offset: usize) -> Option<u32> {
    let slice = bytes.get(offset..offset.checked_add(3)?)?;
    Some(u32::from_le_bytes([slice[0], slice[1], slice[2], 0]))
}

fn parse_png_dimensions(bytes: &[u8]) -> Result<(u32, u32), PortraitError> {
    if bytes.len() < 24
        || bytes.get(0..8) != Some(b"\x89PNG\r\n\x1a\n")
        || read_u32_be(bytes, 8) != Some(13)
        || bytes.get(12..16) != Some(b"IHDR")
    {
        return Err(PortraitError::InvalidSourceHeader);
    }
    let width = read_u32_be(bytes, 16).ok_or(PortraitError::InvalidSourceHeader)?;
    let height = read_u32_be(bytes, 20).ok_or(PortraitError::InvalidSourceHeader)?;
    Ok((width, height))
}

fn parse_gif_dimensions(bytes: &[u8]) -> Result<(u32, u32), PortraitError> {
    let sig = bytes.get(0..6);
    if sig != Some(b"GIF87a") && sig != Some(b"GIF89a") {
        return Err(PortraitError::InvalidSourceHeader);
    }
    let width = u32::from(read_u16_le(bytes, 6).ok_or(PortraitError::InvalidSourceHeader)?);
    let height = u32::from(read_u16_le(bytes, 8).ok_or(PortraitError::InvalidSourceHeader)?);
    Ok((width, height))
}

fn parse_jpeg_dimensions(bytes: &[u8]) -> Result<(u32, u32), PortraitError> {
    if bytes.get(0..2) != Some(&[0xFF, 0xD8]) {
        return Err(PortraitError::InvalidSourceHeader);
    }
    let mut pos = 2usize;
    for _ in 0..4096 {
        let mut b = *bytes.get(pos).ok_or(PortraitError::InvalidSourceHeader)?;
        if b != 0xFF {
            return Err(PortraitError::InvalidSourceHeader);
        }
        while b == 0xFF {
            pos = pos
                .checked_add(1)
                .ok_or(PortraitError::InvalidSourceHeader)?;
            b = *bytes.get(pos).ok_or(PortraitError::InvalidSourceHeader)?;
        }
        pos = pos
            .checked_add(1)
            .ok_or(PortraitError::InvalidSourceHeader)?;
        if b == 0xD9 || b == 0xDA {
            return Err(PortraitError::InvalidSourceHeader);
        }
        if b == 0x01 || (0xD0..=0xD8).contains(&b) {
            continue;
        }
        let seg_len =
            usize::from(read_u16_be(bytes, pos).ok_or(PortraitError::InvalidSourceHeader)?);
        if seg_len < 2 {
            return Err(PortraitError::InvalidSourceHeader);
        }
        let next_pos = pos
            .checked_add(seg_len)
            .filter(|&end| end <= bytes.len())
            .ok_or(PortraitError::InvalidSourceHeader)?;
        let is_sof = matches!(b, 0xC0..=0xC3 | 0xC5..=0xC7 | 0xC9..=0xCB | 0xCD..=0xCF);
        if is_sof {
            if seg_len < 7 {
                return Err(PortraitError::InvalidSourceHeader);
            }
            let height =
                u32::from(read_u16_be(bytes, pos + 3).ok_or(PortraitError::InvalidSourceHeader)?);
            let width =
                u32::from(read_u16_be(bytes, pos + 5).ok_or(PortraitError::InvalidSourceHeader)?);
            return Ok((width, height));
        }
        pos = next_pos;
    }
    Err(PortraitError::InvalidSourceHeader)
}

fn parse_webp_dimensions(bytes: &[u8]) -> Result<(u32, u32), PortraitError> {
    if bytes.get(0..4) != Some(b"RIFF") || bytes.get(8..12) != Some(b"WEBP") {
        return Err(PortraitError::InvalidSourceHeader);
    }
    let chunk = bytes
        .get(12..16)
        .ok_or(PortraitError::InvalidSourceHeader)?;
    match chunk {
        b"VP8X" => {
            let w_minus_1 = read_u24_le(bytes, 24).ok_or(PortraitError::InvalidSourceHeader)?;
            let h_minus_1 = read_u24_le(bytes, 27).ok_or(PortraitError::InvalidSourceHeader)?;
            Ok((w_minus_1.saturating_add(1), h_minus_1.saturating_add(1)))
        }
        b"VP8L" => {
            if bytes.get(20) != Some(&0x2F) {
                return Err(PortraitError::InvalidSourceHeader);
            }
            let bits = read_u32_le(bytes, 21).ok_or(PortraitError::InvalidSourceHeader)?;
            let width = (bits & 0x3FFF).saturating_add(1);
            let height = ((bits >> 14) & 0x3FFF).saturating_add(1);
            Ok((width, height))
        }
        b"VP8 " => {
            if bytes.get(23..26) != Some(&[0x9D, 0x01, 0x2A]) {
                return Err(PortraitError::InvalidSourceHeader);
            }
            let raw_w = read_u16_le(bytes, 26).ok_or(PortraitError::InvalidSourceHeader)?;
            let raw_h = read_u16_le(bytes, 28).ok_or(PortraitError::InvalidSourceHeader)?;
            Ok((u32::from(raw_w & 0x3FFF), u32::from(raw_h & 0x3FFF)))
        }
        _ => Err(PortraitError::InvalidSourceHeader),
    }
}

fn read_isobmff_box(slice: &[u8], offset: usize) -> Option<(&[u8], usize, usize)> {
    let size32 = read_u32_be(slice, offset)?;
    let box_type = slice.get(offset.checked_add(4)?..offset.checked_add(8)?)?;
    let (header_len, total_size) = if size32 == 1 {
        let hi = u64::from(read_u32_be(slice, offset.checked_add(8)?)?);
        let lo = u64::from(read_u32_be(slice, offset.checked_add(12)?)?);
        let size64 = (hi << 32) | lo;
        (16usize, usize::try_from(size64).ok()?)
    } else if size32 == 0 {
        (8usize, slice.len().checked_sub(offset)?)
    } else {
        (8usize, usize::try_from(size32).ok()?)
    };
    if total_size < header_len {
        return None;
    }
    let payload_start = offset.checked_add(header_len)?;
    let box_end = offset.checked_add(total_size)?;
    if box_end > slice.len() {
        return None;
    }
    Some((box_type, payload_start, box_end))
}

fn has_avif_brand(ftyp_payload: &[u8]) -> bool {
    const ALLOWED: [&[u8]; 4] = [b"avif", b"avis", b"mif1", b"miaf"];
    if ftyp_payload.len() < 8 {
        return false;
    }
    let major = &ftyp_payload[0..4];
    if ALLOWED.contains(&major) {
        return true;
    }
    ftyp_payload.get(8..).is_some_and(|compat| {
        compat
            .as_chunks::<4>()
            .0
            .iter()
            .any(|b| ALLOWED.contains(&b.as_slice()))
    })
}

fn find_isobmff_ispe(ipco: &[u8]) -> Option<(u32, u32)> {
    let mut off = 0usize;
    for _ in 0..256 {
        if off >= ipco.len() {
            break;
        }
        let (box_type, payload_start, box_end) = read_isobmff_box(ipco, off)?;
        if box_type == b"ispe" {
            let payload = ipco.get(payload_start..box_end)?;
            if payload.len() >= 12 {
                let width = read_u32_be(payload, 4)?;
                let height = read_u32_be(payload, 8)?;
                return Some((width, height));
            }
            return None;
        }
        off = box_end;
    }
    None
}

fn find_ispe_in_meta(meta_payload: &[u8]) -> Option<(u32, u32)> {
    // FullBox: 4 octets version + flags.
    let children = meta_payload.get(4..)?;
    let mut off = 0usize;
    for _ in 0..256 {
        if off >= children.len() {
            break;
        }
        let (box_type, p_start, b_end) = read_isobmff_box(children, off)?;
        if box_type == b"iprp" {
            let iprp = children.get(p_start..b_end)?;
            let mut inner_off = 0usize;
            for _ in 0..256 {
                if inner_off >= iprp.len() {
                    break;
                }
                let (it, ip_start, ib_end) = read_isobmff_box(iprp, inner_off)?;
                if it == b"ipco" {
                    return find_isobmff_ispe(iprp.get(ip_start..ib_end)?);
                }
                inner_off = ib_end;
            }
        }
        off = b_end;
    }
    None
}

fn parse_avif_dimensions(bytes: &[u8]) -> Result<(u32, u32), PortraitError> {
    let mut off = 0usize;
    let mut valid_brand = false;
    let mut dims: Option<(u32, u32)> = None;
    for _ in 0..256 {
        if off >= bytes.len() {
            break;
        }
        let (box_type, p_start, b_end) =
            read_isobmff_box(bytes, off).ok_or(PortraitError::InvalidSourceHeader)?;
        if box_type == b"ftyp" {
            valid_brand = has_avif_brand(bytes.get(p_start..b_end).unwrap_or(&[]));
        } else if box_type == b"meta" && valid_brand {
            if let Some(found) = find_ispe_in_meta(bytes.get(p_start..b_end).unwrap_or(&[])) {
                dims = Some(found);
                break;
            }
        }
        off = b_end;
    }
    if !valid_brand {
        return Err(PortraitError::InvalidSourceHeader);
    }
    dims.ok_or(PortraitError::InvalidSourceHeader)
}

/// Lit les dimensions `(largeur, hauteur)` depuis l'en-tête binaire sans décoder les pixels.
pub fn parse_source_image_dimensions(
    bytes: &[u8],
    mime: &str,
) -> Result<(u32, u32), PortraitError> {
    match mime {
        "image/png" => parse_png_dimensions(bytes),
        "image/gif" => parse_gif_dimensions(bytes),
        "image/jpeg" => parse_jpeg_dimensions(bytes),
        "image/webp" => parse_webp_dimensions(bytes),
        "image/avif" => parse_avif_dimensions(bytes),
        _ => Err(PortraitError::InvalidSourceHeader),
    }
}

/// Valide le poids et les dimensions (en-tête binaire) d'une image source avant tout décodage.
pub fn validate_source_image_bytes(bytes: &[u8], mime: &str) -> Result<(u32, u32), PortraitError> {
    if bytes.is_empty() {
        return Err(PortraitError::SourceEmpty);
    }
    if bytes.len() > MAX_PORTRAIT_SOURCE_BYTES {
        return Err(PortraitError::SourceTooLarge);
    }
    let (width, height) = parse_source_image_dimensions(bytes, mime)?;
    if width == 0 || height == 0 {
        return Err(PortraitError::InvalidSourceHeader);
    }
    let pixels = u64::from(width).saturating_mul(u64::from(height));
    if width > MAX_PORTRAIT_SOURCE_DIMENSION
        || height > MAX_PORTRAIT_SOURCE_DIMENSION
        || pixels > MAX_PORTRAIT_SOURCE_PIXELS
    {
        return Err(PortraitError::SourceDimensionsTooLarge { width, height });
    }
    Ok((width, height))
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
    let (pixels, color_type): (&[u8], ColorType) = if is_opaque {
        let mut buf = Vec::with_capacity((expected_len / 4) * 3);
        for px in rgba_pixels {
            buf.push(px[0]);
            buf.push(px[1]);
            buf.push(px[2]);
        }
        rgb_owned = buf;
        (&rgb_owned, ColorType::Rgb8)
    } else {
        (rgba, ColorType::Rgba8)
    };

    for &quality in PORTRAIT_QUALITY_STEPS {
        let mut webp_bytes = Vec::new();
        let mut params = EncoderParams::default();
        params.use_lossy = true;
        params.lossy_quality = quality;
        let mut encoder = WebPEncoder::new(&mut webp_bytes);
        encoder.set_params(params);
        encoder
            .encode(pixels, width, height, color_type)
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

    fn make_png_header(width: u32, height: u32) -> Vec<u8> {
        let mut bytes = Vec::with_capacity(24);
        bytes.extend_from_slice(b"\x89PNG\r\n\x1a\n");
        bytes.extend_from_slice(&13u32.to_be_bytes());
        bytes.extend_from_slice(b"IHDR");
        bytes.extend_from_slice(&width.to_be_bytes());
        bytes.extend_from_slice(&height.to_be_bytes());
        bytes
    }

    fn make_gif_header(sig: &[u8; 6], width: u16, height: u16) -> Vec<u8> {
        let mut bytes = Vec::with_capacity(10);
        bytes.extend_from_slice(sig);
        bytes.extend_from_slice(&width.to_le_bytes());
        bytes.extend_from_slice(&height.to_le_bytes());
        bytes
    }

    fn make_jpeg_header(sof_marker: u8, width: u16, height: u16) -> Vec<u8> {
        let mut bytes = vec![0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x04, 0x00, 0x00];
        bytes.extend_from_slice(&[0xFF, sof_marker, 0x00, 0x0B, 0x08]);
        bytes.extend_from_slice(&height.to_be_bytes());
        bytes.extend_from_slice(&width.to_be_bytes());
        bytes.extend_from_slice(&[0x03, 0x01, 0x11, 0x00]);
        bytes
    }

    fn make_webp_vp8x(width: u32, height: u32) -> Vec<u8> {
        let mut bytes = vec![0u8; 30];
        bytes[0..4].copy_from_slice(b"RIFF");
        bytes[4..8].copy_from_slice(&22u32.to_le_bytes());
        bytes[8..12].copy_from_slice(b"WEBP");
        bytes[12..16].copy_from_slice(b"VP8X");
        bytes[16..20].copy_from_slice(&10u32.to_le_bytes());
        let w = (width - 1).to_le_bytes();
        let h = (height - 1).to_le_bytes();
        bytes[24..27].copy_from_slice(&w[0..3]);
        bytes[27..30].copy_from_slice(&h[0..3]);
        bytes
    }

    fn make_webp_vp8l(width: u32, height: u32) -> Vec<u8> {
        let mut bytes = vec![0u8; 25];
        bytes[0..4].copy_from_slice(b"RIFF");
        bytes[8..12].copy_from_slice(b"WEBP");
        bytes[12..16].copy_from_slice(b"VP8L");
        bytes[20] = 0x2F;
        let bits = (width - 1) | ((height - 1) << 14);
        bytes[21..25].copy_from_slice(&bits.to_le_bytes());
        bytes
    }

    fn make_webp_vp8(width: u16, height: u16) -> Vec<u8> {
        let mut bytes = vec![0u8; 30];
        bytes[0..4].copy_from_slice(b"RIFF");
        bytes[8..12].copy_from_slice(b"WEBP");
        bytes[12..16].copy_from_slice(b"VP8 ");
        bytes[23..26].copy_from_slice(&[0x9D, 0x01, 0x2A]);
        bytes[26..28].copy_from_slice(&width.to_le_bytes());
        bytes[28..30].copy_from_slice(&height.to_le_bytes());
        bytes
    }

    fn make_avif_header(width: u32, height: u32) -> Vec<u8> {
        let mut ispe = Vec::new();
        ispe.extend_from_slice(&20u32.to_be_bytes());
        ispe.extend_from_slice(b"ispe");
        ispe.extend_from_slice(&0u32.to_be_bytes()); // version + flags
        ispe.extend_from_slice(&width.to_be_bytes());
        ispe.extend_from_slice(&height.to_be_bytes());

        let mut ipco = Vec::new();
        let ipco_len = (8 + ispe.len()) as u32;
        ipco.extend_from_slice(&ipco_len.to_be_bytes());
        ipco.extend_from_slice(b"ipco");
        ipco.extend_from_slice(&ispe);

        let mut iprp = Vec::new();
        let iprp_len = (8 + ipco.len()) as u32;
        iprp.extend_from_slice(&iprp_len.to_be_bytes());
        iprp.extend_from_slice(b"iprp");
        iprp.extend_from_slice(&ipco);

        let mut meta = Vec::new();
        let meta_len = (12 + iprp.len()) as u32;
        meta.extend_from_slice(&meta_len.to_be_bytes());
        meta.extend_from_slice(b"meta");
        meta.extend_from_slice(&0u32.to_be_bytes()); // fullbox version + flags
        meta.extend_from_slice(&iprp);

        let mut ftyp = Vec::new();
        ftyp.extend_from_slice(&20u32.to_be_bytes());
        ftyp.extend_from_slice(b"ftyp");
        ftyp.extend_from_slice(b"avif");
        ftyp.extend_from_slice(&0u32.to_be_bytes());
        ftyp.extend_from_slice(b"mif1");

        ftyp.extend_from_slice(&meta);
        ftyp
    }

    #[test]
    fn parses_source_image_headers_across_supported_formats() {
        assert_eq!(
            validate_source_image_bytes(&make_png_header(1024, 768), "image/png"),
            Ok((1024, 768))
        );
        assert_eq!(
            validate_source_image_bytes(&make_gif_header(b"GIF89a", 320, 240), "image/gif"),
            Ok((320, 240))
        );
        assert_eq!(
            validate_source_image_bytes(&make_jpeg_header(0xC0, 800, 600), "image/jpeg"),
            Ok((800, 600))
        );
        assert_eq!(
            validate_source_image_bytes(&make_jpeg_header(0xC2, 640, 480), "image/jpeg"),
            Ok((640, 480))
        );
        assert_eq!(
            validate_source_image_bytes(&make_webp_vp8x(1920, 1080), "image/webp"),
            Ok((1920, 1080))
        );
        assert_eq!(
            validate_source_image_bytes(&make_webp_vp8l(512, 512), "image/webp"),
            Ok((512, 512))
        );
        assert_eq!(
            validate_source_image_bytes(&make_webp_vp8(400, 600), "image/webp"),
            Ok((400, 600))
        );
        assert_eq!(
            validate_source_image_bytes(&make_avif_header(1200, 1600), "image/avif"),
            Ok((1200, 1600))
        );
    }

    #[test]
    fn rejects_oversized_pixel_bombs_and_corrupted_headers() {
        assert_eq!(
            validate_source_image_bytes(&[], "image/png"),
            Err(PortraitError::SourceEmpty)
        );
        // Single axis > 8192
        assert_eq!(
            validate_source_image_bytes(&make_png_header(8193, 100), "image/png"),
            Err(PortraitError::SourceDimensionsTooLarge {
                width: 8193,
                height: 100
            })
        );
        // Both axes <= 8192 but total pixels > 33 MP (6000 * 6000 = 36 MP)
        assert_eq!(
            validate_source_image_bytes(&make_avif_header(6000, 6000), "image/avif"),
            Err(PortraitError::SourceDimensionsTooLarge {
                width: 6000,
                height: 6000
            })
        );
        // Truncated / wrong header
        assert_eq!(
            validate_source_image_bytes(b"not an image", "image/png"),
            Err(PortraitError::InvalidSourceHeader)
        );
        assert_eq!(
            validate_source_image_bytes(&make_png_header(100, 100), "image/svg+xml"),
            Err(PortraitError::InvalidSourceHeader)
        );
    }

    #[test]
    fn encodes_and_decodes_detailed_480x720_portraits_within_budget() {
        let width = 480u32;
        let height = 720u32;
        let mut seed = 0x1234_5678u32;
        let mut next_byte = || -> u8 {
            seed ^= seed << 13;
            seed ^= seed >> 17;
            seed ^= seed << 5;
            (seed & 0x1F) as u8
        };

        let mut opaque = Vec::with_capacity((width * height * 4) as usize);
        let mut transparent = Vec::with_capacity((width * height * 4) as usize);
        for y in 0..height {
            for x in 0..width {
                let grain = next_byte();
                let r = ((x * 255 / width) as u8).saturating_add(grain);
                let g = ((y * 255 / height) as u8).saturating_add(grain / 2);
                let b = (((x + y) * 127 / (width + height)) as u8).saturating_add(grain);
                opaque.extend_from_slice(&[r, g, b, 255]);
                let alpha = if x < 40 || x >= width - 40 { 0 } else { 255 };
                transparent.extend_from_slice(&[r, g, b, alpha]);
            }
        }

        for (rgba, expect_alpha) in [(&opaque, false), (&transparent, true)] {
            let uri = encode_portrait_rgba_to_data_uri(rgba, width, height)
                .expect("480x720 portrait encoding should succeed under 512 KiB");
            assert!(uri.starts_with(PORTRAIT_DATA_URI_PREFIX));
            assert!(uri.len() <= MAX_PORTRAIT_DATA_URI_BYTES);

            let b64 = uri
                .strip_prefix(PORTRAIT_DATA_URI_PREFIX)
                .expect("prefix already checked");
            let webp_bytes = STANDARD.decode(b64).expect("valid base64");
            let mut decoder = image_webp::WebPDecoder::new(std::io::Cursor::new(&webp_bytes))
                .expect("encoded WebP should decode cleanly");
            assert_eq!(decoder.dimensions(), (width, height));
            assert_eq!(decoder.has_alpha(), expect_alpha);
            let mut out = vec![0u8; decoder.output_buffer_size().expect("buffer size")];
            decoder.read_image(&mut out).expect("pixel decode succeeds");
        }
    }
}
