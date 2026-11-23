use crate::core::*;
use serde::{Deserialize, Serialize};
use std::{
    collections::HashSet,
    fs,
    path::{Path, PathBuf},
};

const LIMIT: usize = 500;
#[derive(Clone, Serialize, Deserialize)]
pub struct Entry {
    pub photo: Photo,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source: Option<PathBuf>,
}
fn validate(entry: &Entry) -> Result<()> {
    let p = &entry.photo;
    id(&p.id)?;
    if p.title.len() > 2000
        || p.author.len() > 1000
        || p.width == 0
        || p.height == 0
        || p.width > 32768
        || p.height > 32768
    {
        return Err("收藏照片信息无效".into());
    }
    if !p.color.starts_with('#')
        || ![4, 7].contains(&p.color.len())
        || !p.color[1..].bytes().all(|b| b.is_ascii_hexdigit())
    {
        return Err("收藏照片颜色无效".into());
    }
    if p.local {
        let source = entry.source.as_ref().ok_or("本地收藏缺少源文件")?;
        if !source.is_absolute() || p.id != format!("local-{}", hash(&source.to_string_lossy())) {
            return Err("本地收藏来源无效".into());
        }
    } else {
        if entry.source.is_some() || p.id.starts_with("local-") {
            return Err("收藏来源无效".into());
        }
        for url in [&p.thumb, &p.preview] {
            if url.len() > 4096 {
                return Err("收藏地址过长".into());
            }
            trusted_url(url, "images.unsplash.com")?;
        }
        for url in [&p.author_url, &p.source_url].into_iter().flatten() {
            if url.len() > 4096 {
                return Err("收藏链接过长".into());
            }
            trusted_url(url, "unsplash.com")?;
        }
    }
    Ok(())
}
pub fn read(path: &Path) -> Result<Vec<Entry>> {
    check_ancestors(path)?;
    let meta = match fs::symlink_metadata(path) {
        Ok(meta) => meta,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(vec![]),
        Err(e) => return Err(io_error(e)),
    };
    if !meta.is_file() || is_link(&meta) || meta.len() > 16 * 1024 * 1024 {
        return Err("收藏记录无法读取，原记录未改动".into());
    }
    let entries: Vec<Entry> = serde_json::from_slice(&fs::read(path).map_err(io_error)?)
        .map_err(|_| "收藏记录损坏，原记录未改动")?;
    if entries.len() > LIMIT {
        return Err("收藏记录数量异常，原记录未改动".into());
    }
    let mut seen = HashSet::new();
    for entry in &entries {
        validate(entry)?;
        if !seen.insert(&entry.photo.id) {
            return Err("收藏记录重复，原记录未改动".into());
        }
    }
    Ok(entries)
}
pub fn set(
    path: &Path,
    mut entries: Vec<Entry>,
    entry: Entry,
    enabled: bool,
) -> Result<Vec<Entry>> {
    validate(&entry)?;
    entries.retain(|old| old.photo.id != entry.photo.id);
    if enabled {
        entries.insert(0, entry);
    }
    write(path, &entries)?;
    Ok(entries)
}
pub fn write(path: &Path, entries: &[Entry]) -> Result<()> {
    if entries.len() > LIMIT {
        return Err("最多收藏500张照片，请先整理收藏".into());
    }
    atomic_write(path, &serde_json::to_vec(entries).map_err(io_error)?)
}
#[cfg(test)]
mod tests {
    use super::*;
    fn online() -> Entry {
        Entry {
            photo: Photo {
                id: "favorite-a".into(),
                title: "A photo".into(),
                author: "Author".into(),
                author_url: None,
                source_url: None,
                thumb: "https://images.unsplash.com/a?ixid=track".into(),
                preview: "https://images.unsplash.com/a?w=1080".into(),
                width: 3000,
                height: 2000,
                color: "#123456".into(),
                local: false,
            },
            source: None,
        }
    }
    #[test]
    fn persists_deduplicates_and_removes_without_touching_images() {
        let dir = test_dir();
        let path = dir.path().join("favorites.json");
        let image = dir.path().join("source.jpg");
        fs::write(&image, b"keep").unwrap();
        let one = set(&path, read(&path).unwrap(), online(), true).unwrap();
        assert_eq!(one.len(), 1);
        let two = set(&path, read(&path).unwrap(), online(), true).unwrap();
        assert_eq!(two.len(), 1);
        assert!(two[0].photo.thumb.contains("ixid=track"));
        set(&path, two, online(), false).unwrap();
        assert!(read(&path).unwrap().is_empty());
        assert_eq!(fs::read(image).unwrap(), b"keep");
    }
    #[test]
    fn rejects_untrusted_metadata_and_preserves_corrupt_records() {
        let dir = test_dir();
        let path = dir.path().join("favorites.json");
        let mut entry = online();
        entry.photo.thumb = "https://evil.test/a".into();
        assert!(set(&path, vec![], entry, true).is_err());
        assert!(!path.exists());
        fs::write(&path, b"broken").unwrap();
        assert!(read(&path).is_err());
        assert_eq!(fs::read(&path).unwrap(), b"broken");
        let mut local = online();
        local.photo.local = true;
        local.source = Some(dir.path().join("moved.jpg"));
        local.photo.id = format!(
            "local-{}",
            hash(&local.source.as_ref().unwrap().to_string_lossy())
        );
        assert!(validate(&local).is_ok());
        local.photo.id = "local-forged".into();
        assert!(validate(&local).is_err());
    }
}
