use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::VecDeque,
    fs,
    io::Write,
    path::{Path, PathBuf},
};
use url::Url;

pub type Result<T> = std::result::Result<T, String>;
#[cfg(any(test, feature = "native-smoke"))]
pub fn test_root() -> Result<PathBuf> {
    let project = Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap()
        .parent()
        .unwrap()
        .canonicalize()
        .map_err(io_error)?;
    let root = project.join("Temp");
    ensure_dir(&root)?;
    root.canonicalize().map_err(io_error)
}
#[cfg(test)]
pub fn test_dir() -> tempfile::TempDir {
    let root = test_root().unwrap().join("Rust");
    ensure_dir(&root).unwrap();
    tempfile::tempdir_in(root).unwrap()
}
pub const MAX_IMAGE: u64 = 100 * 1024 * 1024;
pub fn io_error(_: impl std::fmt::Display) -> String {
    "无法读写文件，请检查目录权限或重新选择位置".into()
}
pub fn hash(value: &str) -> String {
    format!("{:x}", Sha256::digest(value.as_bytes()))
}
pub fn id(value: &str) -> Result<&str> {
    if value.is_empty()
        || value.len() > 100
        || !value
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
    {
        return Err("照片或图库编号无效".into());
    }
    Ok(value)
}
pub fn trusted_url(value: &str, host: &str) -> Result<Url> {
    let u = Url::parse(value).map_err(|_| "服务地址无效")?;
    if u.scheme() != "https"
        || u.host_str() != Some(host)
        || !u.username().is_empty()
        || u.password().is_some()
        || u.port().is_some()
    {
        return Err("服务地址无效".into());
    }
    Ok(u)
}
pub fn external_url(value: &str) -> Result<String> {
    let mut u = trusted_url(value, "unsplash.com")?;
    let pairs: Vec<_> = u
        .query_pairs()
        .filter(|(k, _)| k != "utm_source" && k != "utm_medium")
        .map(|(k, v)| (k.into_owned(), v.into_owned()))
        .collect();
    u.set_query(None);
    u.query_pairs_mut()
        .extend_pairs(pairs)
        .append_pair("utm_source", "wbsplash")
        .append_pair("utm_medium", "referral");
    Ok(u.into())
}
pub fn collection_id(value: &str) -> Result<String> {
    if value.len() > 1000 {
        return Err("合集链接过长".into());
    }
    let value = value.trim();
    if value.contains("://") {
        let u = trusted_url(value, "unsplash.com")?;
        let segments: Vec<_> = u.path_segments().ok_or("合集链接无效")?.collect();
        if segments.first() != Some(&"collections") {
            return Err("合集链接无效".into());
        }
        return Ok(id(segments.get(1).copied().unwrap_or(""))?.into());
    }
    Ok(id(value)?.into())
}
pub fn is_link(meta: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if meta.file_attributes() & 0x400 != 0 {
            return true;
        }
    }
    meta.file_type().is_symlink()
}
pub fn check_ancestors(path: &Path) -> Result<()> {
    for ancestor in path.ancestors() {
        match fs::symlink_metadata(ancestor) {
            Ok(m) if is_link(&m) => return Err("路径包含符号链接或目录联接，已停止操作".into()),
            Ok(_) => (),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => (),
            Err(e) => return Err(io_error(e)),
        }
    }
    Ok(())
}
pub fn ensure_dir(path: &Path) -> Result<()> {
    check_ancestors(path)?;
    fs::create_dir_all(path).map_err(io_error)?;
    let m = fs::symlink_metadata(path).map_err(io_error)?;
    if !m.is_dir() || is_link(&m) {
        return Err("缓存目录异常，已停止操作".into());
    }
    Ok(())
}
pub fn saved_folder(file: &Path) -> Result<PathBuf> {
    check_ancestors(file)?;
    let meta = fs::symlink_metadata(file).map_err(|_| "已保存的照片已移动或无法访问")?;
    if !meta.is_file() || is_link(&meta) {
        return Err("已保存的照片路径异常".into());
    }
    file.parent()
        .map(Path::to_path_buf)
        .ok_or_else(|| "保存目录不可用".into())
}
pub fn atomic_write(path: &Path, bytes: &[u8]) -> Result<()> {
    let parent = path.parent().ok_or("保存路径无效")?;
    let mut temp = tempfile::NamedTempFile::new_in(parent).map_err(io_error)?;
    temp.write_all(bytes).map_err(io_error)?;
    temp.as_file().sync_all().map_err(io_error)?;
    temp.persist(path).map_err(io_error)?;
    Ok(())
}
pub fn reserve(directory: &Path, filename: &str) -> Result<PathBuf> {
    ensure_dir(directory)?;
    let safe: String = filename
        .chars()
        .map(|c| {
            if c.is_control() || "<>:\"/\\|?*".contains(c) {
                '_'
            } else {
                c
            }
        })
        .take(180)
        .collect();
    let safe = safe.trim_end_matches(['.', ' ']);
    let safe = if safe.is_empty() { "photo" } else { safe };
    let file = Path::new(safe);
    let stem = file.file_stem().unwrap_or_default().to_string_lossy();
    let ext = file
        .extension()
        .map(|e| format!(".{}", e.to_string_lossy()))
        .unwrap_or_default();
    for i in 0..1000 {
        let name = if i == 0 {
            safe.to_string()
        } else {
            format!("{stem} ({i}){ext}")
        };
        let path = directory.join(name);
        match fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&path)
        {
            Ok(_) => return Ok(path),
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(io_error(e)),
        }
    }
    Err("同名文件过多，请使用另存为".into())
}
fn managed_name(name: &str, images: bool) -> bool {
    let Some((digest, suffix)) = name.split_at_checked(64) else {
        return false;
    };
    digest
        .bytes()
        .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
        && if images {
            ["-thumb.jpg", "-preview.jpg", "-preview-3840.jpg"].contains(&suffix)
        } else {
            suffix == ".json"
        }
}
pub fn cache_files(directory: &Path, images: bool) -> Result<Vec<(PathBuf, u64)>> {
    ensure_dir(directory)?;
    let mut result = vec![];
    for entry in fs::read_dir(directory).map_err(io_error)? {
        let entry = entry.map_err(io_error)?;
        if !managed_name(&entry.file_name().to_string_lossy(), images) {
            continue;
        }
        let meta = fs::symlink_metadata(entry.path()).map_err(io_error)?;
        if meta.is_file() && !is_link(&meta) {
            result.push((entry.path(), meta.len()));
        }
    }
    Ok(result)
}
pub fn cache_size(directory: &Path, images: bool) -> Result<u64> {
    Ok(cache_files(directory, images)?.iter().map(|(_, n)| n).sum())
}
pub fn clear_cache(directory: &Path, images: bool) -> Result<(u64, usize)> {
    let (mut freed, mut failed) = (0, 0);
    for (file, n) in cache_files(directory, images)? {
        if fs::remove_file(file).is_ok() {
            freed += n;
        } else {
            failed += 1;
        }
    }
    Ok((freed, failed))
}
pub fn scan(directory: &Path, limit: usize) -> Result<(Vec<PathBuf>, bool)> {
    check_ancestors(directory)?;
    let meta = fs::symlink_metadata(directory).map_err(io_error)?;
    if !meta.is_dir() || is_link(&meta) {
        return Err("请选择普通图片目录".into());
    }
    let mut queue = VecDeque::from([(directory.to_owned(), 0)]);
    let (mut files, mut visited) = (vec![], 0);
    while let Some((dir, depth)) = queue.pop_front() {
        let Ok(entries) = fs::read_dir(dir) else {
            continue;
        };
        let mut entries: Vec<_> = entries.flatten().collect();
        entries.sort_by_key(|e| e.file_name());
        for entry in entries {
            visited += 1;
            if visited > 20000 {
                return Ok((files, true));
            }
            let Ok(m) = fs::symlink_metadata(entry.path()) else {
                continue;
            };
            if is_link(&m) {
                continue;
            }
            if m.is_dir() && depth < 8 {
                queue.push_back((entry.path(), depth + 1));
            } else if m.is_file() && supported_image(&entry.path()) {
                files.push(entry.path());
                if files.len() >= limit {
                    return Ok((files, true));
                }
            }
        }
    }
    Ok((files, false))
}
pub fn supported_image(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| ["jpg", "jpeg", "png", "webp"].contains(&e.to_lowercase().as_str()))
        .unwrap_or(false)
}
#[derive(Clone, Serialize, Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Photo {
    pub id: String,
    pub title: String,
    pub author: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub author_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source_url: Option<String>,
    pub thumb: String,
    pub preview: String,
    pub width: u32,
    pub height: u32,
    pub color: String,
    pub local: bool,
}
fn text(v: &Value, fallback: &str, max: usize) -> String {
    v.as_str().unwrap_or(fallback).chars().take(max).collect()
}
pub fn normalize(p: &Value) -> Result<Photo> {
    let pid = id(p["id"].as_str().unwrap_or(""))?.to_owned();
    let width = p["width"]
        .as_u64()
        .filter(|n| *n > 0 && *n <= u32::MAX as u64)
        .ok_or("照片尺寸无效")? as u32;
    let height = p["height"]
        .as_u64()
        .filter(|n| *n > 0 && *n <= u32::MAX as u64)
        .ok_or("照片尺寸无效")? as u32;
    let color = p["color"].as_str().unwrap_or("");
    let color = if color.len() == 7
        && color.starts_with('#')
        && color[1..].bytes().all(|b| b.is_ascii_hexdigit())
    {
        color
    } else {
        "#dde5e7"
    };
    Ok(Photo {
        id: pid,
        title: text(
            p.get("alt_description")
                .filter(|v| v.is_string())
                .unwrap_or(&p["description"]),
            "未命名作品",
            200,
        ),
        author: text(&p["user"]["name"], "摄影师", 100),
        author_url: Some(external_url(
            p["user"]["links"]["html"].as_str().ok_or("作者地址无效")?,
        )?),
        source_url: Some(external_url(
            p["links"]["html"].as_str().ok_or("来源地址无效")?,
        )?),
        thumb: trusted_url(
            p["urls"]["small"].as_str().ok_or("图片地址无效")?,
            "images.unsplash.com",
        )?
        .into(),
        preview: trusted_url(
            p["urls"]["regular"].as_str().ok_or("图片地址无效")?,
            "images.unsplash.com",
        )?
        .into(),
        width,
        height,
        color: color.into(),
        local: false,
    })
}
pub fn list_result(data: &Value, page: u64, cached: bool) -> Result<Value> {
    let results = data["results"].as_array().ok_or("图库数据格式异常")?;
    let photos: Vec<_> = results.iter().filter_map(|p| normalize(p).ok()).collect();
    Ok(
        json!({"photos": photos, "page": page, "hasMore": page < data["total_pages"].as_u64().unwrap_or(0).min(100), "cached": cached}),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn saved_folder_requires_an_existing_regular_file() {
        let root = crate::core::test_dir();
        let file = root.path().join("照片.png");
        assert!(saved_folder(&file).is_err());
        fs::write(&file, b"saved fixture").unwrap();
        assert_eq!(saved_folder(&file).unwrap(), root.path());
        assert!(saved_folder(root.path()).is_err());
        fs::remove_file(&file).unwrap();
        assert!(saved_folder(&file).is_err());
    }
    #[test]
    fn urls_and_ids_reject_untrusted_inputs() {
        for value in ["../secret", "", "a/b", "照片"] {
            assert!(id(value).is_err());
        }
        for value in [
            "http://unsplash.com/a",
            "https://evil.test",
            "https://u@unsplash.com/a",
        ] {
            assert!(external_url(value).is_err());
        }
        assert!(external_url("https://unsplash.com/@author")
            .unwrap()
            .contains("utm_source=wbsplash"));
        assert_eq!(
            collection_id("https://unsplash.com/collections/abc-123/title").unwrap(),
            "abc-123"
        );
        assert!(collection_id("https://unsplash.com/photos/123").is_err());
    }
    #[test]
    fn atomic_failure_preserves_original_and_cleans_temporary() {
        let root = crate::core::test_dir();
        let dir = root.path().join("existing");
        fs::create_dir(&dir).unwrap();
        fs::write(dir.join("original"), b"keep").unwrap();
        assert!(atomic_write(&dir, b"new").is_err());
        assert_eq!(fs::read(dir.join("original")).unwrap(), b"keep");
        assert_eq!(fs::read_dir(root.path()).unwrap().count(), 1);
    }
    #[test]
    fn saves_replace_bytes_and_reserve_unique_unicode_names() {
        let root = crate::core::test_dir();
        let one = reserve(root.path(), "原图 test.jpg").unwrap();
        atomic_write(&one, b"first").unwrap();
        let two = reserve(root.path(), "原图 test.jpg").unwrap();
        assert_ne!(one, two);
        assert_eq!(fs::read(&one).unwrap(), b"first");
        atomic_write(&one, b"second").unwrap();
        assert_eq!(fs::read(one).unwrap(), b"second");
    }
    #[test]
    fn clearing_only_recognizes_managed_files() {
        let root = crate::core::test_dir();
        let managed = root.path().join(format!("{}.json", "a".repeat(64)));
        fs::write(managed, b"cache").unwrap();
        for name in ["connection.bin", "photo.jpg", "library.json"] {
            fs::write(root.path().join(name), b"keep").unwrap();
        }
        assert_eq!(clear_cache(root.path(), false).unwrap(), (5, 0));
        assert_eq!(fs::read_dir(root.path()).unwrap().count(), 3);
    }
    #[test]
    fn scan_is_recursive_and_bounded() {
        let root = crate::core::test_dir();
        fs::create_dir(root.path().join("Child")).unwrap();
        fs::write(root.path().join("a.JPG"), b"image").unwrap();
        fs::write(root.path().join("Child/b.webp"), b"image").unwrap();
        fs::write(root.path().join("notes.txt"), b"keep").unwrap();
        assert_eq!(scan(root.path(), 500).unwrap().0.len(), 2);
        assert!(scan(root.path(), 1).unwrap().1);
    }
    #[cfg(windows)]
    #[test]
    fn cache_rejects_junction_and_protects_target() {
        let root = crate::core::test_dir();
        let outside = root.path().join("Outside");
        fs::create_dir(&outside).unwrap();
        fs::write(outside.join(format!("{}.json", "a".repeat(64))), b"keep").unwrap();
        let link = root.path().join("Link");
        assert!(std::process::Command::new("cmd")
            .args(["/C", "mklink", "/J"])
            .arg(&link)
            .arg(&outside)
            .output()
            .unwrap()
            .status
            .success());
        assert!(clear_cache(&link, false).is_err());
        assert!(ensure_dir(&link.join("Child")).is_err());
        assert_eq!(fs::read_dir(&outside).unwrap().count(), 1);
        fs::remove_dir(link).unwrap();
    }
    #[cfg(unix)]
    #[test]
    fn cache_rejects_symlink_and_protects_target() {
        let root = crate::core::test_dir();
        let outside = root.path().join("Outside");
        fs::create_dir(&outside).unwrap();
        fs::write(outside.join(format!("{}.json", "a".repeat(64))), b"keep").unwrap();
        let link = root.path().join("Link");
        std::os::unix::fs::symlink(&outside, &link).unwrap();
        assert!(clear_cache(&link, false).is_err());
        assert!(ensure_dir(&link.join("Child")).is_err());
        assert_eq!(fs::read_dir(&outside).unwrap().count(), 1);
    }
}
