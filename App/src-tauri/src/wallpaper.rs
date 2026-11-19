use crate::core::*;
use std::path::Path;

#[cfg(any(windows, test))]
fn prepare(source: &Path, config: &Path) -> Result<std::path::PathBuf> {
    check_ancestors(source)?;
    let meta = std::fs::symlink_metadata(source).map_err(io_error)?;
    if !meta.is_file() || is_link(&meta) || meta.len() > MAX_IMAGE {
        return Err("壁纸文件不可用或超过 100 MB".into());
    }
    let mut reader = image::ImageReader::open(source)
        .map_err(io_error)?
        .with_guessed_format()
        .map_err(io_error)?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(16384);
    limits.max_image_height = Some(16384);
    limits.max_alloc = Some(256 * 1024 * 1024);
    reader.limits(limits);
    let image = reader
        .decode()
        .map_err(|_| "此原图无法用作壁纸，请选择 JPG、PNG 或 WebP 图片")?;
    let mut bytes = std::io::Cursor::new(Vec::new());
    image
        .to_rgb8()
        .write_to(&mut bytes, image::ImageFormat::Bmp)
        .map_err(io_error)?;
    let directory = config.join("Wallpapers");
    ensure_dir(&directory)?;
    let destination = directory.join(format!("{}.bmp", hash(&source.to_string_lossy())));
    atomic_write(&destination, bytes.get_ref())?;
    Ok(destination)
}

#[cfg(windows)]
pub fn set(source: &Path, config: &Path) -> Result<()> {
    use std::os::windows::ffi::OsStrExt;
    #[link(name = "user32")]
    extern "system" {
        fn SystemParametersInfoW(
            action: u32,
            param: u32,
            value: *mut std::ffi::c_void,
            flags: u32,
        ) -> i32;
    }
    // Keep a BMP outside cache: Windows may reread it after a theme change or reboot.
    let path = prepare(source, config)?;
    let mut wide: Vec<u16> = path.as_os_str().encode_wide().chain(Some(0)).collect();
    let success =
        unsafe { SystemParametersInfoW(0x0014, 0, wide.as_mut_ptr().cast(), 0x01 | 0x02) };
    if success == 0 {
        return Err("Windows 未能设置壁纸；原图已保存，请检查系统策略后重试".into());
    }
    Ok(())
}

#[cfg(target_os = "macos")]
pub fn set(source: &Path, _config: &Path) -> Result<()> {
    // Pass the path as argv, never interpolate a filename into AppleScript.
    let output = std::process::Command::new("/usr/bin/osascript")
        .args(["-e", "on run argv\ntell application \"System Events\"\nset picture of every desktop to (POSIX file (item 1 of argv))\nend tell\nend run", "--"])
        .arg(source).output().map_err(|_| "无法启动 macOS 壁纸设置")?;
    if !output.status.success() {
        return Err("macOS 未能设置壁纸；请检查 WBSplash 的自动化权限，原图已保存".into());
    }
    Ok(())
}

#[cfg(not(any(windows, target_os = "macos")))]
pub fn set(_source: &Path, _config: &Path) -> Result<()> {
    Err("当前系统暂不支持设置桌面壁纸".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn wallpaper_is_durable_bmp_and_bad_input_preserves_it() {
        let root = tempfile::tempdir_in(std::env::temp_dir().canonicalize().unwrap()).unwrap();
        let source = root.path().join("照片.png");
        image::RgbImage::new(32, 24).save(&source).unwrap();
        let target = prepare(&source, root.path()).unwrap();
        assert!(target.starts_with(root.path().join("Wallpapers")));
        let bytes = std::fs::read(&target).unwrap();
        assert_eq!(&bytes[..2], b"BM");
        assert_eq!(image::open(&target).unwrap().width(), 32);
        std::fs::write(&source, b"invalid image").unwrap();
        assert!(prepare(&source, root.path()).is_err());
        assert_eq!(std::fs::read(target).unwrap(), bytes);
    }
}
