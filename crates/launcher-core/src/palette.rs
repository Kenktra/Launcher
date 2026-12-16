use crate::db::Database;
use crate::error::{CoreError, CoreResult};
use crate::models::Palette;
use sha2::{Digest, Sha256};
use std::cmp::Reverse;
use std::fs::File;
use std::io::Read;
use std::path::Path;

/// Bornes de décodage : une jaquette de jeu reste une image raisonnable, et
/// une image piégée ne doit pas pouvoir réserver des centaines de mégaoctets.
const MAX_IMAGE_DIMENSION: u32 = 16_384;
const MAX_DECODE_ALLOC: u64 = 256 * 1024 * 1024;

fn decode_bounded(path: &Path) -> CoreResult<image::DynamicImage> {
    let mut reader = image::ImageReader::open(path)?.with_guessed_format()?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(MAX_IMAGE_DIMENSION);
    limits.max_image_height = Some(MAX_IMAGE_DIMENSION);
    limits.max_alloc = Some(MAX_DECODE_ALLOC);
    reader.limits(limits);
    Ok(reader.decode()?)
}

pub fn extract_palette_from_path(path: impl AsRef<Path>, count: usize) -> CoreResult<Palette> {
    let image = decode_bounded(path.as_ref())?;
    let thumbnail = image.thumbnail(128, 128).to_rgb8();
    let pixels: Vec<[u8; 3]> = thumbnail.pixels().map(|pixel| pixel.0).collect();
    extract_palette_from_rgb(&pixels, count)
}

/// Pixels RGBA d'une vignette recadrée 16:9. Le frontend applique son
/// clusterer OKLab, pour que le natif et le navigateur suivent les mêmes règles.
pub fn cover_pixels(path: impl AsRef<Path>, width: u32, height: u32) -> CoreResult<Vec<u8>> {
    let image = decode_bounded(path.as_ref())?;
    let resized = image.resize_to_fill(
        width.max(1),
        height.max(1),
        image::imageops::FilterType::Triangle,
    );
    Ok(resized.to_rgba8().into_raw())
}

pub fn extract_palette_from_rgb(pixels: &[[u8; 3]], count: usize) -> CoreResult<Palette> {
    if pixels.is_empty() {
        return Err(CoreError::InvalidInput(
            "impossible d'extraire une palette d'une image vide".into(),
        ));
    }
    let target = count.clamp(1, 16).min(pixels.len());
    let mut buckets: Vec<Vec<[u8; 3]>> = vec![pixels.to_vec()];

    while buckets.len() < target {
        let mut best: Option<(usize, usize, u8)> = None;
        for (index, bucket) in buckets.iter().enumerate() {
            if bucket.len() < 2 {
                continue;
            }
            let ranges = channel_ranges(bucket);
            let (channel, range) = ranges
                .iter()
                .enumerate()
                .max_by_key(|(_, value)| **value)
                .map(|(channel, value)| (channel, *value))
                .unwrap_or((0, 0));
            if best
                .map(|(_, _, best_range)| range > best_range)
                .unwrap_or(true)
            {
                best = Some((index, channel, range));
            }
        }
        let Some((index, channel, range)) = best else {
            break;
        };
        if range == 0 {
            break;
        }
        let mut bucket = buckets.remove(index);
        bucket.sort_by_key(|pixel| pixel[channel]);
        let middle = bucket.len() / 2;
        let right = bucket.split_off(middle);
        buckets.push(bucket);
        buckets.push(right);
    }

    let mut colors: Vec<(usize, [u8; 3])> = buckets
        .iter()
        .map(|bucket| (bucket.len(), average_color(bucket)))
        .collect();
    colors.sort_by_key(|(population, _)| Reverse(*population));

    let mut deduped: Vec<[u8; 3]> = Vec::new();
    for (_, color) in colors {
        if deduped
            .iter()
            .all(|existing| color_distance(*existing, color) >= 12)
        {
            deduped.push(color);
        }
    }
    if deduped.is_empty() {
        deduped.push(average_color(pixels));
    }
    let dominant = deduped[0];
    Ok(Palette {
        colors: deduped,
        dominant,
    })
}

pub fn extract_and_cache_palette(
    db: &Database,
    path: impl AsRef<Path>,
    count: usize,
) -> CoreResult<Palette> {
    let digest = sha256_file(path.as_ref())?;
    let cache_key = format!("{digest}:{}", count.clamp(1, 16));
    if let Some(cached) = db.get_cached_palette(&cache_key)? {
        return Ok(cached);
    }
    let palette = extract_palette_from_path(path, count)?;
    db.put_cached_palette(&cache_key, &palette)?;
    Ok(palette)
}

pub fn sha256_bytes(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    format!("{:x}", hasher.finalize())
}

/// Hache un fichier en flux : le contenu n'est jamais chargé entier en RAM.
pub fn sha256_file(path: impl AsRef<Path>) -> CoreResult<String> {
    let mut file = File::open(path.as_ref())?;
    let mut hasher = Sha256::new();
    let mut buffer = [0u8; 64 * 1024];
    loop {
        let read = file.read(&mut buffer)?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
    }
    Ok(format!("{:x}", hasher.finalize()))
}

fn channel_ranges(bucket: &[[u8; 3]]) -> [u8; 3] {
    let mut min = [255u8; 3];
    let mut max = [0u8; 3];
    for pixel in bucket {
        for channel in 0..3 {
            min[channel] = min[channel].min(pixel[channel]);
            max[channel] = max[channel].max(pixel[channel]);
        }
    }
    [
        max[0].saturating_sub(min[0]),
        max[1].saturating_sub(min[1]),
        max[2].saturating_sub(min[2]),
    ]
}

fn average_color(pixels: &[[u8; 3]]) -> [u8; 3] {
    if pixels.is_empty() {
        return [0, 0, 0];
    }
    let mut sums = [0u64; 3];
    for pixel in pixels {
        for channel in 0..3 {
            sums[channel] += pixel[channel] as u64;
        }
    }
    let count = pixels.len() as u64;
    [
        (sums[0] / count) as u8,
        (sums[1] / count) as u8,
        (sums[2] / count) as u8,
    ]
}

fn color_distance(a: [u8; 3], b: [u8; 3]) -> u32 {
    let dr = a[0] as i32 - b[0] as i32;
    let dg = a[1] as i32 - b[1] as i32;
    let db = a[2] as i32 - b[2] as i32;
    (dr * dr + dg * dg + db * db).max(0) as u32
}
