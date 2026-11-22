use crate::core::*;
use image::{codecs::jpeg::JpegEncoder, ImageEncoder, ImageReader};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
};

#[derive(Clone, Default, Serialize, Deserialize)]
pub struct Library {
    pub directories: Vec<PathBuf>,
    pub files: Vec<PathBuf>,
}
#[derive(Clone, Serialize, Deserialize)]
pub struct Group {
    pub id: String,
    pub title: String,
    pub count: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cover: Option<String>,
}
#[derive(Clone)]
pub struct Local {
    pub file: PathBuf,
}

pub fn image_cache(file: &Path, directory: &Path, preview: bool) -> Result<(PathBuf, u32, u32)> {
    check_ancestors(file)?;
    let meta = fs::symlink_metadata(file).map_err(io_error)?;
    if !meta.is_file() || is_link(&meta) || meta.len() > MAX_IMAGE || !supported_image(file) {
        return Err("图片不可用或超过 100 MB".into());
    }
    ensure_dir(directory)?;
    let signature = format!(
        "{}:{}:{:?}",
        file.to_string_lossy(),
        meta.len(),
        meta.modified().ok()
    );
    let destination = directory.join(format!(
        "{}-{}.jpg",
        hash(&signature),
        if preview { "preview-3840" } else { "thumb" }
    ));
    let mut reader = ImageReader::open(file)
        .map_err(io_error)?
        .with_guessed_format()
        .map_err(io_error)?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(32768);
    limits.max_image_height = Some(32768);
    limits.max_alloc = Some(512 * 1024 * 1024);
    reader.limits(limits);
    let exists = fs::symlink_metadata(&destination).is_ok_and(|m| m.is_file() && !is_link(&m));
    if exists {
        let (width, height) = reader.into_dimensions().map_err(|_| "图片尺寸无法读取")?;
        return Ok((destination, width, height));
    }
    let image = reader.decode().map_err(|_| "图片无法解码或尺寸过大")?;
    let (width, height) = (image.width(), image.height());
    let bound = if preview { 3840 } else { 600 };
    let resized = if width > bound || height > bound {
        image.thumbnail(bound, bound).to_rgb8()
    } else {
        image.to_rgb8()
    };
    let mut data = vec![];
    JpegEncoder::new_with_quality(&mut data, 85)
        .write_image(
            resized.as_raw(),
            resized.width(),
            resized.height(),
            image::ExtendedColorType::Rgb8,
        )
        .map_err(io_error)?;
    atomic_write(&destination, &data)?;
    Ok((destination, width, height))
}
pub fn read_local(files: &[PathBuf], directory: &Path) -> (Vec<Photo>, HashMap<String, Local>) {
    let (mut photos, mut locals) = (vec![], HashMap::new());
    for file in files.iter().take(500) {
        if check_ancestors(file).is_err() {
            continue;
        }
        let Ok(file) = fs::canonicalize(file) else {
            continue;
        };
        let Ok((thumb, width, height)) = image_cache(&file, directory, false) else {
            continue;
        };
        let pid = format!("local-{}", hash(&file.to_string_lossy()));
        if locals.contains_key(&pid) {
            continue;
        }
        photos.push(Photo {
            id: pid.clone(),
            title: file
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .into(),
            author: file
                .parent()
                .and_then(|p| p.file_name())
                .unwrap_or_default()
                .to_string_lossy()
                .into(),
            author_url: None,
            source_url: None,
            thumb: thumb.to_string_lossy().into(),
            preview: String::new(),
            width,
            height,
            color: "#e5e5e5".into(),
            local: true,
        });
        locals.insert(pid, Local { file });
    }
    (photos, locals)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn local_preview_supports_large_screens_without_reusing_the_old_size() {
        let root = crate::core::test_dir();
        let file = root.path().join("large.jpg");
        image::RgbImage::new(4200, 2100).save(&file).unwrap();
        let original = fs::read(&file).unwrap();
        let (preview, width, height) =
            image_cache(&file, &root.path().join("Images"), true).unwrap();
        assert_eq!((width, height), (4200, 2100));
        assert!(preview
            .file_name()
            .unwrap()
            .to_str()
            .unwrap()
            .ends_with("-preview-3840.jpg"));
        let decoded = image::open(&preview).unwrap();
        assert_eq!((decoded.width(), decoded.height()), (3840, 1920));
        assert_eq!(fs::read(file).unwrap(), original);
    }
    #[test]
    fn real_decode_cache_and_clear_preserve_source() {
        let root = crate::core::test_dir();
        let file = root.path().join("照片.png");
        image::RgbImage::new(1200, 800).save(&file).unwrap();
        let original = fs::read(&file).unwrap();
        let cache = root.path().join("Images");
        let (photos, map) = read_local(std::slice::from_ref(&file), &cache);
        assert_eq!(photos.len(), 1);
        assert_eq!((photos[0].width, photos[0].height), (1200, 800));
        let image = image::open(&photos[0].thumb).unwrap();
        assert_eq!((image.width(), image.height()), (600, 400));
        assert_eq!(map.len(), 1);
        let (preview, _, _) = image_cache(&file, &cache, true).unwrap();
        assert!(preview.exists());
        assert_eq!(image::open(&preview).unwrap().width(), 1200);
        clear_cache(&cache, true).unwrap();
        assert_eq!(fs::read(&file).unwrap(), original);
        assert_eq!(fs::read_dir(cache).unwrap().count(), 0);
    }
}
