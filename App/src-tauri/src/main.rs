#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod appearance;
mod core;
mod favorites;
mod library;
#[cfg(target_os = "macos")]
mod macos;
mod service;
#[cfg(target_os = "macos")]
mod tray;
mod updates;
mod wallpaper;

use core::*;
use library::{Group, Library, Local};
use serde_json::{json, Value};
use std::{
    collections::{HashMap, HashSet},
    fs,
    path::PathBuf,
    sync::Mutex,
};
use tauri::{Emitter, Manager};

struct Data {
    appearance: appearance::Preferences,
    appearance_revision: u64,
    key: String,
    library: Library,
    collections: Vec<Group>,
    locals: HashMap<String, Local>,
    last_saved: Option<PathBuf>,
}
struct State {
    data: Mutex<Data>,
    client: reqwest::Client,
    config: PathBuf,
    images: PathBuf,
    metadata: PathBuf,
    pictures: Option<PathBuf>,
    saving: tokio::sync::Mutex<()>,
    cache: tokio::sync::Mutex<()>,
    library_io: tokio::sync::Mutex<()>,
    favorites_io: tokio::sync::Mutex<()>,
    collection_metadata: tokio::sync::Semaphore,
}
impl State {
    fn service(&self) -> Result<service::Service> {
        Ok(service::Service {
            client: self.client.clone(),
            key: self.data.lock().map_err(io_error)?.key.clone(),
        })
    }
    fn persist_library(&self, library: &Library) -> Result<()> {
        atomic_write(
            &self.config.join("library.json"),
            &serde_json::to_vec(library).map_err(io_error)?,
        )
    }
}
fn credential() -> Result<keyring::Entry> {
    #[cfg(feature = "native-smoke")]
    if smoke_active() {
        return keyring::Entry::new("com.wbsplash.desktop.smoke", "unsplash-access-key")
            .map_err(|_| "系统安全存储不可用".into());
    }
    keyring::Entry::new("com.wbsplash.desktop", "unsplash-access-key")
        .map_err(|_| "系统安全存储不可用".into())
}
#[cfg(feature = "native-smoke")]
fn smoke_active() -> bool {
    std::env::var("WBSPLASH_NATIVE_SMOKE").is_ok_and(|v| v == "1")
}
#[cfg(feature = "native-smoke")]
fn smoke_root() -> Result<PathBuf> {
    let root = PathBuf::from(std::env::var("WBSPLASH_SMOKE_ROOT").map_err(io_error)?)
        .canonicalize()
        .map_err(io_error)?;
    let base = test_root()?.join("Native-smoke");
    ensure_dir(&base)?;
    let base = base.canonicalize().map_err(io_error)?;
    if !root.starts_with(&base) || root == base {
        return Err("测试目录必须位于工程Temp/Native-smoke下".into());
    }
    check_ancestors(&root)?;
    Ok(root)
}
fn arg(args: &[Value], index: usize) -> Result<&str> {
    args.get(index)
        .and_then(Value::as_str)
        .ok_or_else(|| "参数无效".into())
}
fn page(args: &[Value], index: usize) -> Result<u64> {
    args.get(index)
        .and_then(Value::as_u64)
        .filter(|n| (1..=100).contains(n))
        .ok_or_else(|| "页码无效".into())
}
fn read_config<T: serde::de::DeserializeOwned + Default>(path: PathBuf) -> T {
    if fs::symlink_metadata(&path)
        .is_ok_and(|m| m.is_file() && !is_link(&m) && m.len() < 1024 * 1024)
    {
        if let Ok(data) = fs::read(path) {
            return serde_json::from_slice(&data).unwrap_or_default();
        }
    }
    T::default()
}
async fn read_photos(state: &State, files: Vec<PathBuf>) -> Result<Vec<Photo>> {
    let _guard = state.cache.lock().await;
    let images = state.images.clone();
    let (photos, locals) =
        tauri::async_runtime::spawn_blocking(move || library::read_local(&files, &images))
            .await
            .map_err(io_error)?;
    state.data.lock().map_err(io_error)?.locals.extend(locals);
    Ok(photos)
}
fn theme(window: &tauri::WebviewWindow) -> Value {
    let (preferences, revision) = window
        .state::<State>()
        .data
        .lock()
        .map(|data| (data.appearance.clone(), data.appearance_revision))
        .unwrap_or_default();
    let dark = preferences.dark(
        window
            .theme()
            .map(|t| t == tauri::Theme::Dark)
            .unwrap_or(false),
    );
    let contrast = preferences.contrast(dark);
    let allow_glass = preferences.glass && !contrast;
    #[allow(unused_mut)]
    #[cfg(not(target_os = "macos"))]
    let mut accent = "#0067c0".to_string();
    #[allow(unused_mut)]
    #[cfg(not(target_os = "macos"))]
    let mut reduced = false;
    #[allow(unused_mut)]
    #[cfg(not(target_os = "macos"))]
    let mut material = "solid";
    #[cfg(target_os = "macos")]
    let (accent, reduced, material) = macos::appearance(window, allow_glass);
    #[allow(unused_mut)]
    let mut material_reason = if !preferences.glass {
        "disabled"
    } else if contrast {
        "contrast"
    } else {
        "unavailable"
    };
    #[cfg(windows)]
    {
        use winreg::{enums::HKEY_CURRENT_USER, RegKey};
        let user = RegKey::predef(HKEY_CURRENT_USER);
        let transparent = user
            .open_subkey("Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize")
            .and_then(|k| k.get_value::<u32, _>("EnableTransparency"))
            .unwrap_or(0)
            == 1;
        let high_contrast = appearance::contrast_flag(
            user.open_subkey("Control Panel\\Accessibility\\HighContrast")
                .and_then(|k| k.get_value::<String, _>("Flags"))
                .ok(),
        );
        if allow_glass && transparent && !high_contrast {
            let tint = if dark { 24 } else { 245 };
            if window_vibrancy::apply_acrylic(window, Some((tint, tint, tint, 150))).is_ok() {
                material = "acrylic";
            } else {
                let _ = window_vibrancy::clear_acrylic(window);
            }
        } else {
            let _ = window_vibrancy::clear_acrylic(window);
            if high_contrast {
                material_reason = "system-contrast";
            } else if allow_glass && !transparent {
                material_reason = "system-transparency";
            }
        }
        if let Ok(dwm) = user.open_subkey("Software\\Microsoft\\Windows\\DWM") {
            if let Ok(value) = dwm.get_value::<u32, _>("AccentColor") {
                accent = format!(
                    "#{:02x}{:02x}{:02x}",
                    value & 255,
                    (value >> 8) & 255,
                    (value >> 16) & 255
                );
            }
        }
        if let Ok(desktop) = user.open_subkey("Control Panel\\Desktop\\WindowMetrics") {
            reduced = desktop
                .get_value::<String, _>("MinAnimate")
                .is_ok_and(|v| v == "0");
        }
    }
    let linear = |i| {
        let c = u8::from_str_radix(&accent[i..i + 2], 16).unwrap_or(0) as f64 / 255.;
        if c <= 0.04045 {
            c / 12.92
        } else {
            ((c + 0.055) / 1.055).powf(2.4)
        }
    };
    let luminance = 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
    json!({"platform": if cfg!(target_os = "macos") { "macos" } else { "windows" }, "dark": dark, "accent": accent, "onAccent": if luminance > 0.179 { "#000000" } else { "#ffffff" }, "reducedMotion": reduced, "material":material, "materialReason": if material == "solid" {material_reason} else {"active"}, "contrast": contrast, "preferences":preferences, "revision":revision})
}

#[tauri::command]
async fn desktop(
    window: tauri::WebviewWindow,
    state: tauri::State<'_, State>,
    operation: String,
    args: Vec<Value>,
) -> Result<Value> {
    if window.label() != "main" {
        return Err("不受信任的请求".into());
    }
    match operation.as_str() {
        #[cfg(feature = "native-smoke")]
        "smoke-verify-update" if smoke_active() => updates::verify_published(&window).await,
        #[cfg(feature = "native-smoke")]
        "smoke-focus" if smoke_active() => {
            window.set_focus().map_err(io_error)?;
            Ok(json!(true))
        }
        "update-version" => Ok(json!(env!("CARGO_PKG_VERSION"))),
        "check-update" => updates::check(&window, &window.state::<updates::Updates>()).await,
        "install-update" => updates::install(&window, &window.state::<updates::Updates>()).await,
        "connection" => Ok(
            json!({"configured": !state.data.lock().map_err(io_error)?.key.is_empty(), "canStore": credential().is_ok()}),
        ),
        "set-key" => {
            let mut data = state.data.lock().map_err(io_error)?;
            if !data.key.is_empty() {
                return Err("已导入密钥，请先移除后再更换".into());
            }
            let candidate = arg(&args, 0)?.trim();
            if !(16..=200).contains(&candidate.len())
                || !candidate
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
            {
                return Err("Access Key 格式不正确".into());
            }
            credential()?
                .set_password(candidate)
                .map_err(|_| "无法保存密钥到系统凭据库")?;
            if credential()?
                .get_password()
                .map_err(|_| "系统凭据库未能读取密钥，请重试")?
                != candidate
            {
                return Err("系统凭据库未能正确保存密钥，请重试".into());
            }
            data.key = candidate.into();
            Ok(json!(true))
        }
        "clear-key" => {
            match credential()?.delete_credential() {
                Ok(()) | Err(keyring::Error::NoEntry) => (),
                Err(_) => return Err("无法移除系统凭据，请重试".into()),
            }
            state.data.lock().map_err(io_error)?.key.clear();
            Ok(json!(true))
        }
        "theme" | "set-appearance" => {
            let next = if operation == "set-appearance" {
                Some(
                    serde_json::from_value::<appearance::Preferences>(
                        args.first().cloned().ok_or("缺少外观设置")?,
                    )
                    .map_err(|_| "外观设置无效")?,
                )
            } else {
                None
            };
            let (sender, receiver) = tokio::sync::oneshot::channel();
            let main_window = window.clone();
            window
                .run_on_main_thread(move || {
                    let result = (|| -> Result<Value> {
                        if let Some(next) = next {
                            let state = main_window.state::<State>();
                            let previous = state.data.lock().map_err(io_error)?.appearance.clone();
                            main_window
                                .set_theme(next.native_theme())
                                .map_err(io_error)?;
                            if let Err(error) = atomic_write(
                                &state.config.join("appearance.json"),
                                &serde_json::to_vec(&next).map_err(io_error)?,
                            ) {
                                let _ = main_window.set_theme(previous.native_theme());
                                return Err(error);
                            }
                            {
                                let mut data = state.data.lock().map_err(io_error)?;
                                data.appearance = next;
                                data.appearance_revision += 1;
                            }
                            let current = theme(&main_window);
                            let _ = main_window.emit("theme-changed", &current);
                            return Ok(current);
                        }
                        Ok(theme(&main_window))
                    })();
                    let _ = sender.send(result);
                })
                .map_err(io_error)?;
            receiver.await.map_err(io_error)?
        }
        "window-control" => {
            match arg(&args, 0)? {
                "minimize" => window.minimize(),
                "maximize" => {
                    if window.is_maximized().map_err(io_error)? {
                        window.unmaximize()
                    } else {
                        window.maximize()
                    }
                }
                "close" => window.close(),
                "drag" => window.start_dragging(),
                _ => return Err("窗口操作无效".into()),
            }
            .map_err(io_error)?;
            Ok(json!(window.is_maximized().unwrap_or(false)))
        }
        "open-link" => {
            let url = external_url(arg(&args, 0)?)?;
            open::that(url).map_err(|_| "无法打开默认浏览器")?;
            Ok(Value::Null)
        }
        "list" => {
            let query = arg(&args, 0)?.trim();
            let number = page(&args, 1)?;
            let filters: service::SearchFilters =
                serde_json::from_value(args.get(3).cloned().unwrap_or(json!({})))
                    .map_err(|_| "筛选参数无效")?;
            let endpoint = service::search_endpoint(query, number as u64, &filters)?;
            let (data, cached) = state
                .service()?
                .cached(
                    &endpoint,
                    &state.metadata,
                    args.get(2) == Some(&Value::Bool(true)),
                )
                .await?;
            list_result(&data, number, cached)
        }
        "favorite-ids" => {
            let _guard = state.favorites_io.lock().await;
            Ok(json!(favorites::read(
                &state.config.join("favorites.json")
            )?
            .iter()
            .map(|entry| &entry.photo.id)
            .collect::<Vec<_>>()))
        }
        "favorites" => {
            let _guard = state.favorites_io.lock().await;
            let entries = favorites::read(&state.config.join("favorites.json"))?;
            let files = entries
                .iter()
                .filter_map(|entry| entry.source.clone())
                .collect();
            let locals: HashMap<_, _> = read_photos(&state, files)
                .await?
                .into_iter()
                .map(|photo| (photo.id.clone(), photo))
                .collect();
            let photos: Vec<_> = entries
                .into_iter()
                .map(|entry| {
                    if entry.photo.local {
                        if let Some(photo) = locals.get(&entry.photo.id) {
                            json!(photo)
                        } else {
                            let mut missing = json!(entry.photo);
                            missing["thumb"] = json!("");
                            missing["preview"] = json!("");
                            missing["missing"] = json!(true);
                            missing
                        }
                    } else {
                        json!(entry.photo)
                    }
                })
                .collect();
            Ok(json!(photos))
        }
        "set-favorite" => {
            let _guard = state.favorites_io.lock().await;
            let photo: Photo = serde_json::from_value(args.first().cloned().ok_or("照片信息无效")?)
                .map_err(|_| "照片信息无效")?;
            let enabled = args.get(1).and_then(Value::as_bool).ok_or("收藏状态无效")?;
            let path = state.config.join("favorites.json");
            let entries = favorites::read(&path)?;
            let entry = if !enabled {
                entries
                    .iter()
                    .find(|entry| entry.photo.id == photo.id)
                    .cloned()
                    .ok_or("照片尚未收藏")?
            } else {
                let source = if photo.local {
                    Some(
                        state
                            .data
                            .lock()
                            .map_err(io_error)?
                            .locals
                            .get(&photo.id)
                            .ok_or("请先载入本地照片")?
                            .file
                            .clone(),
                    )
                } else {
                    None
                };
                favorites::Entry { photo, source }
            };
            let entries = favorites::set(&path, entries, entry, enabled)?;
            Ok(json!(entries
                .iter()
                .map(|entry| &entry.photo.id)
                .collect::<Vec<_>>()))
        }
        "relocate-favorite" => {
            let pid = id(arg(&args, 0)?)?.to_string();
            {
                let _guard = state.favorites_io.lock().await;
                let entries = favorites::read(&state.config.join("favorites.json"))?;
                if !entries.iter().any(|e| e.photo.id == pid && e.photo.local) {
                    return Err("本地收藏不存在".into());
                }
            }
            let Some(file) = rfd::AsyncFileDialog::new()
                .set_parent(&window)
                .set_title("重新定位收藏照片")
                .add_filter("图片", &["jpg", "jpeg", "png", "webp"])
                .pick_file()
                .await
            else {
                return Ok(json!(false));
            };
            let mut photos = read_photos(&state, vec![file.path().to_path_buf()]).await?;
            let photo = photos.pop().ok_or("所选图片无法读取，收藏未改动")?;
            let source = state
                .data
                .lock()
                .map_err(io_error)?
                .locals
                .get(&photo.id)
                .ok_or("图片来源不可用")?
                .file
                .clone();
            let _guard = state.favorites_io.lock().await;
            let path = state.config.join("favorites.json");
            let mut entries = favorites::read(&path)?;
            let index = entries
                .iter()
                .position(|e| e.photo.id == pid)
                .ok_or("收藏已移除，未重新添加")?;
            entries.remove(index);
            entries.retain(|e| e.photo.id != photo.id);
            entries.insert(
                index.min(entries.len()),
                favorites::Entry {
                    photo,
                    source: Some(source),
                },
            );
            favorites::write(&path, &entries)?;
            Ok(json!(true))
        }
        "photo-info" => {
            let pid = id(arg(&args, 0)?)?;
            if pid.starts_with("local-") {
                return Err("本地照片拍摄信息暂未接入".into());
            }
            let _permit = state
                .collection_metadata
                .acquire()
                .await
                .map_err(|_| "元数据读取已停止")?;
            let (data, _) = state
                .service()?
                .cached(&format!("/photos/{pid}"), &state.metadata, false)
                .await?;
            Ok(service::photo_info(&data))
        }
        "topics" => {
            let number = page(&args, 0)?;
            let (data, _) = state
                .service()?
                .cached(
                    &format!("/topics?page={number}&per_page=30"),
                    &state.metadata,
                    false,
                )
                .await?;
            let result: Vec<Value> = data.as_array().ok_or("专题数据异常")?.iter().filter_map(|t| {
                let slug = id(t["slug"].as_str()?).ok()?;
                Some(json!({"id":slug,"title":t["title"].as_str().unwrap_or(slug).chars().take(100).collect::<String>(), "count":t["total_photos"].as_u64().unwrap_or(0)}))
            }).collect();
            Ok(json!(result))
        }
        "group-photos" => {
            let kind = match arg(&args, 0)? {
                "topic" => "topics",
                "collection" => "collections",
                _ => return Err("图库参数无效".into()),
            };
            let pid = id(arg(&args, 1)?)?;
            let number = page(&args, 2)?;
            let (data, cached) = state
                .service()?
                .cached(
                    &format!("/{kind}/{pid}/photos?page={number}&per_page=18"),
                    &state.metadata,
                    false,
                )
                .await?;
            let result = data.as_array().ok_or("图库数据异常")?;
            list_result(
                &json!({"results": result, "total_pages": if result.len() == 18 { number + 1 } else { number }}),
                number,
                cached,
            )
        }
        "collections" => Ok(json!(state.data.lock().map_err(io_error)?.collections)),
        "collection-cover" => {
            let _permit = state
                .collection_metadata
                .acquire()
                .await
                .map_err(io_error)?;
            let pid = id(arg(&args, 0)?)?;
            {
                let data = state.data.lock().map_err(io_error)?;
                let group = data
                    .collections
                    .iter()
                    .find(|g| g.id == pid)
                    .ok_or("合集尚未导入")?;
                if let Some(cover) = &group.cover {
                    return Ok(json!(cover));
                }
            }
            let (metadata, _) = state
                .service()?
                .cached(&format!("/collections/{pid}"), &state.metadata, false)
                .await?;
            let cover = service::collection_cover(&metadata).unwrap_or_default();
            let mut data = state.data.lock().map_err(io_error)?;
            let mut groups = data.collections.clone();
            let group = groups
                .iter_mut()
                .find(|g| g.id == pid)
                .ok_or("合集尚未导入")?;
            group.cover = Some(cover.clone());
            atomic_write(
                &state.config.join("collections.json"),
                &serde_json::to_vec(&groups).map_err(io_error)?,
            )?;
            data.collections = groups;
            Ok(json!(cover))
        }
        "import-collection" => {
            let pid = collection_id(arg(&args, 0)?)?;
            let data = state.service()?.api(&format!("/collections/{pid}")).await?;
            let group = Group {
                id: pid,
                title: data["title"]
                    .as_str()
                    .unwrap_or("Collection")
                    .chars()
                    .take(120)
                    .collect(),
                count: data["total_photos"].as_u64().unwrap_or(0),
                cover: Some(service::collection_cover(&data).unwrap_or_default()),
            };
            let mut data = state.data.lock().map_err(io_error)?;
            let mut groups = data.collections.clone();
            groups.retain(|g| g.id != group.id);
            groups.insert(0, group.clone());
            groups.truncate(30);
            atomic_write(
                &state.config.join("collections.json"),
                &serde_json::to_vec(&groups).map_err(io_error)?,
            )?;
            data.collections = groups;
            Ok(json!(group))
        }
        "import-local" => {
            let Some(files) = rfd::AsyncFileDialog::new()
                .set_parent(&window)
                .set_title("选择本地照片")
                .add_filter("图片", &["jpg", "jpeg", "png", "webp"])
                .pick_files()
                .await
            else {
                return Ok(json!([]));
            };
            let _guard = state.library_io.lock().await;
            let files: Vec<PathBuf> = files
                .into_iter()
                .take(100)
                .map(|f| f.path().to_owned())
                .collect();
            let photos = read_photos(&state, files.clone()).await?;
            let mut data = state.data.lock().map_err(io_error)?;
            let mut library = data.library.clone();
            for file in files {
                if !library.files.contains(&file) {
                    library.files.push(file);
                }
            }
            library.files.truncate(500);
            state.persist_library(&library)?;
            data.library = library;
            Ok(json!(photos))
        }
        "open-directory" => {
            let Some(folder) = rfd::AsyncFileDialog::new()
                .set_parent(&window)
                .set_title("打开图片文件夹")
                .pick_folder()
                .await
            else {
                return Ok(Value::Null);
            };
            let _guard = state.library_io.lock().await;
            let directory = folder.path().to_owned();
            let scan_path = directory.clone();
            let (files, truncated) =
                tauri::async_runtime::spawn_blocking(move || scan(&scan_path, 500))
                    .await
                    .map_err(io_error)??;
            let photos = read_photos(&state, files).await?;
            let mut data = state.data.lock().map_err(io_error)?;
            let mut library = data.library.clone();
            library.directories.retain(|p| p != &directory);
            library.directories.insert(0, directory.clone());
            library.directories.truncate(20);
            state.persist_library(&library)?;
            data.library = library;
            Ok(
                json!({"name":directory.file_name().unwrap_or_default().to_string_lossy(),"photos":photos,"truncated":truncated}),
            )
        }
        "local-library" => {
            let library = state.data.lock().map_err(io_error)?.library.clone();
            let directories: Vec<_> = library
                .directories
                .iter()
                .map(|p| {
                    p.file_name()
                        .unwrap_or_default()
                        .to_string_lossy()
                        .to_string()
                })
                .collect();
            let (files, missing) = tauri::async_runtime::spawn_blocking(move || {
                let mut files = library.files;
                let mut missing = 0;
                for directory in library.directories {
                    match scan(&directory, 500) {
                        Ok((found, _)) => files.extend(found),
                        Err(_) => missing += 1,
                    }
                }
                let mut seen = HashSet::new();
                files.retain(|p| seen.insert(p.clone()));
                files.truncate(500);
                (files, missing)
            })
            .await
            .map_err(io_error)?;
            let photos = read_photos(&state, files).await?;
            Ok(json!({"photos":photos,"directories":directories,"missing":missing}))
        }
        "local-preview" => {
            let pid = id(arg(&args, 0)?)?;
            let local = state
                .data
                .lock()
                .map_err(io_error)?
                .locals
                .get(pid)
                .cloned()
                .ok_or("本地照片已不可用，请重新添加")?;
            let _guard = state.cache.lock().await;
            let images = state.images.clone();
            let (path, _, _) = tauri::async_runtime::spawn_blocking(move || {
                library::image_cache(&local.file, &images, true)
            })
            .await
            .map_err(io_error)??;
            Ok(json!(path.to_string_lossy()))
        }
        "save" => save(&window, &state, &args, false).await,
        "open-saved-folder" => {
            let file = state
                .data
                .lock()
                .map_err(io_error)?
                .last_saved
                .clone()
                .ok_or("请先保存一张照片")?;
            let folder = saved_folder(&file)?;
            open::that(folder).map_err(|_| "无法打开文件夹，请检查文件是否已移动")?;
            Ok(Value::Null)
        }
        "wallpaper" => save(&window, &state, &args, true).await,
        #[cfg(target_os = "macos")]
        "tray-panel-data" => tray::panel_data(&state).await,
        #[cfg(target_os = "macos")]
        "tray-set-wallpaper" => {
            tray::set_wallpaper(&state, arg(&args, 0)?).await?;
            let _ = window.app_handle().emit("wallpaper-changed", json!({}));
            Ok(json!(true))
        }
        #[cfg(target_os = "macos")]
        "tray-random" => {
            let result = tray::random_wallpaper(&state).await?;
            let _ = window.app_handle().emit("wallpaper-changed", json!({}));
            Ok(result)
        }
        #[cfg(target_os = "macos")]
        "tray-rotate-config" => {
            let enabled = args.first() == Some(&Value::Bool(true));
            let interval = args.get(1).and_then(Value::as_u64).unwrap_or(24);
            tray::set_rotate(window.app_handle(), &state, enabled, interval)
        }
        #[cfg(target_os = "macos")]
        "tray-open-main" => {
            tray::show_main(window.app_handle());
            Ok(Value::Null)
        }
        #[cfg(target_os = "macos")]
        "tray-open-settings" => {
            tray::show_main(window.app_handle());
            let _ = window.app_handle().emit("app-command", "settings");
            Ok(Value::Null)
        }
        #[cfg(target_os = "macos")]
        "tray-hide-panel" => {
            tray::hide_panel(window.app_handle());
            Ok(Value::Null)
        }
        #[cfg(target_os = "macos")]
        "tray-quit" => {
            tray::quit(window.app_handle());
            Ok(Value::Null)
        }
        #[cfg(not(target_os = "macos"))]
        "tray-panel-data" | "tray-set-wallpaper" | "tray-random" | "tray-rotate-config"
        | "tray-open-main" | "tray-open-settings" | "tray-hide-panel" | "tray-quit" => {
            Err("菜单栏功能仅支持 macOS".into())
        }
        "cache-stats" => {
            let _guard = state.cache.lock().await;
            Ok(
                json!({"images":cache_size(&state.images, true)?, "metadata":cache_size(&state.metadata, false)?}),
            )
        }
        "clear-cache" => {
            let _guard = state
                .cache
                .try_lock()
                .map_err(|_| "正在读取图片或清理缓存，请稍后重试")?;
            let (a, af) = clear_cache(&state.images, true)?;
            let (b, bf) = clear_cache(&state.metadata, false)?;
            Ok(
                json!({"freed":a+b,"failed":af+bf,"remaining":cache_size(&state.images,true)?+cache_size(&state.metadata,false)?}),
            )
        }
        #[cfg(feature = "native-smoke")]
        "smoke-size" if smoke_active() => {
            let size = match (
                args.first().and_then(Value::as_u64),
                args.get(1).and_then(Value::as_u64),
            ) {
                (Some(640), Some(480)) => (640.0, 480.0),
                (Some(960), Some(680)) => (960.0, 680.0),
                _ => return Err("测试窗口尺寸无效".into()),
            };
            window
                .set_size(tauri::LogicalSize::new(size.0, size.1))
                .map_err(io_error)?;
            Ok(json!(true))
        }
        #[cfg(feature = "native-smoke")]
        "smoke-favorite-source" if smoke_active() => {
            let root = smoke_root()?;
            let source = root.join("fixture.png");
            let hidden = root.join("fixture-held.png");
            match arg(&args, 0)? {
                "hide" => fs::rename(source, hidden).map_err(io_error)?,
                "restore" => fs::rename(hidden, source).map_err(io_error)?,
                _ => return Err("测试动作无效".into()),
            };
            Ok(json!(true))
        }
        #[cfg(feature = "native-smoke")]
        "smoke-report" if smoke_active() => {
            let passed = args
                .first()
                .and_then(|v| v["passed"].as_bool())
                .unwrap_or(false);
            let output = PathBuf::from(std::env::var("WBSPLASH_SMOKE_REPORT").map_err(io_error)?);
            if let Some(parent) = output.parent() {
                ensure_dir(parent)?;
            }
            let local = state
                .data
                .lock()
                .map_err(io_error)?
                .locals
                .values()
                .next()
                .cloned();
            let saved = state
                .pictures
                .as_ref()
                .unwrap()
                .join("WBSplash/fixture.png");
            let preserved = local.is_some_and(|local| {
                fs::read(local.file).ok() == fs::read(&saved).ok() && saved.exists()
            });
            let report = json!({"passed":passed && preserved,"renderer":args.first(),"nativeSavedBytesMatch":preserved,"testPaths":{"root":smoke_root()?,"config":state.config,"images":state.images,"metadata":state.metadata,"pictures":state.pictures},"limitations":["Native file choosers require manual testing", "Unsplash live API not exercised", "macOS not exercised"]});
            atomic_write(
                &output,
                &serde_json::to_vec_pretty(&report).map_err(io_error)?,
            )?;
            let _ = credential()?.delete_credential();
            window
                .app_handle()
                .exit(if passed && preserved { 0 } else { 1 });
            Ok(Value::Null)
        }
        _ => Err("未知操作".into()),
    }
}

async fn save(
    window: &tauri::WebviewWindow,
    state: &State,
    args: &[Value],
    as_wallpaper: bool,
) -> Result<Value> {
    let _guard = state
        .saving
        .try_lock()
        .map_err(|_| "已有照片正在保存，请等待完成")?;
    let pid = id(arg(args, 0)?)?;
    let save_as = args.get(1) == Some(&Value::Bool(true));
    let local = state
        .data
        .lock()
        .map_err(io_error)?
        .locals
        .get(pid)
        .cloned();
    if pid.starts_with("local-") && local.is_none() {
        return Err("本地照片已不可用，请重新添加".into());
    }
    let service = state.service()?;
    let format = if local.is_none() {
        Some(service.format(pid).await?)
    } else {
        None
    };
    let filename = local
        .as_ref()
        .and_then(|l| l.file.file_name())
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| format!("unsplash-{pid}.{}", format.unwrap().1));
    let pictures = state.pictures.clone();
    let destination = if save_as {
        let ext = std::path::Path::new(&filename)
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("jpg");
        let mut dialog = rfd::AsyncFileDialog::new()
            .set_parent(window)
            .set_title("保存原图")
            .set_file_name(&filename)
            .add_filter("图片", &[ext]);
        if let Some(pictures) = pictures.as_ref().filter(|p| p.is_dir()) {
            dialog = dialog.set_directory(pictures);
        }
        let Some(file) = dialog.save_file().await else {
            return Ok(json!({"canceled":true}));
        };
        file.path().to_owned()
    } else {
        reserve(
            &pictures
                .ok_or("无法读取图片目录，请使用另存为")?
                .join("WBSplash"),
            &filename,
        )?
    };
    let result: Result<u64> = async {
        if let Some(local) = local {
            if fs::canonicalize(&local.file).ok() == fs::canonicalize(&destination).ok() {
                return fs::metadata(&local.file).map(|m| m.len()).map_err(io_error);
            }
            check_ancestors(&local.file)?;
            let meta = fs::symlink_metadata(&local.file).map_err(io_error)?;
            if !meta.is_file() || is_link(&meta) || meta.len() > MAX_IMAGE {
                return Err("本地照片已不可用".into());
            }
            let bytes = fs::read(&local.file).map_err(io_error)?;
            atomic_write(&destination, &bytes)?;
            Ok(bytes.len() as u64)
        } else {
            service.download(pid, format.unwrap().0, &destination).await
        }
    }
    .await;
    match result {
        Ok(bytes) => {
            if !as_wallpaper {
                state.data.lock().map_err(io_error)?.last_saved = Some(destination.clone());
            }
            if as_wallpaper {
                let config = state.config.clone();
                tauri::async_runtime::spawn_blocking(move || wallpaper::set(&destination, &config))
                    .await
                    .map_err(io_error)??;
            }
            Ok(json!({"canceled":false,"bytes":bytes,"folder":!save_as}))
        }
        Err(e) => {
            if !save_as && fs::remove_file(&destination).is_err() {
                return Err(format!(
                    "保存失败，未完成文件无法移除：{filename}。请在 图片 / WBSplash 中检查后重试。"
                ));
            }
            Err(e)
        }
    }
}

fn main() {
    #[allow(unused_mut)]
    let mut context = tauri::generate_context!();
    #[cfg(all(windows, feature = "native-smoke"))]
    if smoke_active() {
        for window in &mut context.config_mut().app.windows {
            window.create = false;
        }
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(updates::Updates::default())
        .setup(|app| {
            #[cfg(target_os = "macos")]
            app.manage(macos::Material::default());
            #[allow(unused_mut)]
            let mut config = app.path().app_config_dir()?;
            let cache = app.path().app_cache_dir()?;
            #[allow(unused_mut)]
            let mut pictures = app.path().picture_dir().ok();
            #[cfg(feature = "native-smoke")]
            if smoke_active() {
                let root = smoke_root().map_err(std::io::Error::other)?;
                config = root.join("Config");
                pictures = Some(root.join("Pictures"));
                ensure_dir(&config).map_err(std::io::Error::other)?;
                let source = root.join("fixture.png");
                image::RgbImage::new(1200, 800).save(&source)?;
                atomic_write(
                    &config.join("library.json"),
                    &serde_json::to_vec(&Library {
                        directories: vec![],
                        files: vec![source],
                    })?,
                )
                .map_err(std::io::Error::other)?;
            }
            ensure_dir(&config).map_err(std::io::Error::other)?;
            #[allow(unused_mut)]
            let mut images = cache.join("Images");
            #[allow(unused_mut)]
            let mut metadata = cache.join("Metadata");
            #[cfg(feature = "native-smoke")]
            if smoke_active() {
                let root = smoke_root().map_err(std::io::Error::other)?;
                images = root.join("Images");
                metadata = root.join("Metadata");
            }
            ensure_dir(&images).map_err(std::io::Error::other)?;
            ensure_dir(&metadata).map_err(std::io::Error::other)?;
            #[cfg(feature = "native-smoke")]
            if smoke_active() {
                app.asset_protocol_scope().allow_directory(&images, true)?;
            }
            #[allow(unused_mut)]
            let mut key = std::env::var("UNSPLASH_ACCESS_KEY")
                .ok()
                .filter(|k| !k.is_empty())
                .or_else(|| credential().ok()?.get_password().ok())
                .unwrap_or_default();
            #[cfg(feature = "native-smoke")]
            if smoke_active() {
                key.clear();
            }
            let mut library: Library = read_config(config.join("library.json"));
            library.directories.truncate(20);
            library.files.truncate(500);
            let mut collections: Vec<Group> = read_config(config.join("collections.json"));
            collections.retain(|g| id(&g.id).is_ok());
            collections.truncate(30);
            app.manage(State {
                data: Mutex::new(Data {
                    appearance: read_config(config.join("appearance.json")),
                    appearance_revision: 0,
                    key,
                    library,
                    collections,
                    locals: HashMap::new(),
                    last_saved: None,
                }),
                client: service::client().map_err(std::io::Error::other)?,
                config,
                images,
                metadata,
                pictures,
                saving: tokio::sync::Mutex::new(()),
                cache: tokio::sync::Mutex::new(()),
                library_io: tokio::sync::Mutex::new(()),
                favorites_io: tokio::sync::Mutex::new(()),
                collection_metadata: tokio::sync::Semaphore::new(3),
            });
            #[cfg(all(windows, feature = "native-smoke"))]
            if smoke_active() {
                let profile = smoke_root().map_err(std::io::Error::other)?.join("WebView");
                ensure_dir(&profile).map_err(std::io::Error::other)?;
                let window_config = app.config().app.windows.first().ok_or("缺少测试窗口配置")?;
                tauri::WebviewWindowBuilder::from_config(app, window_config)?
                    .data_directory(profile)
                    .build()?;
            }
            #[cfg(target_os = "macos")]
            setup_menu(app)?;
            #[cfg(target_os = "macos")]
            tray::setup_tray(app)?;
            if let Some(window) = app.get_webview_window("main") {
                let native_theme = app
                    .state::<State>()
                    .data
                    .lock()
                    .map_err(|_| std::io::Error::other("无法读取外观设置"))?
                    .appearance
                    .native_theme();
                window.set_theme(native_theme)?;
            }
            Ok(())
        })
        .on_page_load(|_window, _payload| {
            #[cfg(feature = "native-smoke")]
            if smoke_active() && _payload.event() == tauri::webview::PageLoadEvent::Finished {
                let _ = _window.eval("window.__WBSPLASH_NATIVE_SMOKE__ = true;");
                if std::env::var("WBSPLASH_VERIFY_PUBLISHED_UPDATE").is_ok_and(|v| v == "1") {
                    let _ = _window.eval("window.__WBSPLASH_VERIFY_UPDATE__ = true;");
                }
                let _ = _window.eval(include_str!("../../tests/native-smoke.js"));
            }
        })
        .on_window_event(|window, event| {
            if matches!(event, tauri::WindowEvent::ThemeChanged(_)) {
                if let Some(webview) = window.app_handle().get_webview_window("main") {
                    let _ = webview.emit("theme-changed", theme(&webview));
                }
            }
            #[cfg(target_os = "macos")]
            match event {
                tauri::WindowEvent::CloseRequested { api, .. } => {
                    // Menu-bar residency: closing the main window hides it
                    // instead of quitting, unless the tray asked to quit.
                    if window.label() == "main" && !tray::is_quitting(window.app_handle()) {
                        api.prevent_close();
                        let _ = window.hide();
                    }
                }
                tauri::WindowEvent::Focused(false) => {
                    if window.label() == "tray-panel" {
                        tray::hide_panel(window.app_handle());
                    }
                }
                _ => {}
            }
        })
        .invoke_handler(tauri::generate_handler![desktop])
        .build(context)
        .expect("WBSplash 无法启动")
        .run(|app_handle, event| {
            #[cfg(target_os = "macos")]
            if matches!(event, tauri::RunEvent::Reopen { .. }) {
                tray::show_main(app_handle);
            }
            #[cfg(not(target_os = "macos"))]
            let _ = (app_handle, event);
        });
}

#[cfg(target_os = "macos")]
fn setup_menu(app: &tauri::App) -> tauri::Result<()> {
    use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
    let settings = MenuItem::with_id(app, "settings", "设置…", true, Some("CmdOrCtrl+,"))?;
    let directory = MenuItem::with_id(app, "directory", "打开文件夹…", true, Some("CmdOrCtrl+O"))?;
    let save = MenuItem::with_id(app, "save", "保存原图", true, Some("CmdOrCtrl+S"))?;
    let save_as = MenuItem::with_id(app, "save-as", "另存为…", true, Some("CmdOrCtrl+Shift+S"))?;
    let search = MenuItem::with_id(app, "search", "搜索照片", true, Some("CmdOrCtrl+F"))?;
    let shortcuts = MenuItem::with_id(app, "shortcuts", "键盘快捷键", true, None::<&str>)?;
    let application = Submenu::with_items(
        app,
        "WBSplash",
        true,
        &[
            &settings,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::quit(app, None)?,
        ],
    )?;
    let file = Submenu::with_items(
        app,
        "文件",
        true,
        &[
            &directory,
            &save,
            &save_as,
            &PredefinedMenuItem::close_window(app, None)?,
        ],
    )?;
    let edit = Submenu::with_items(
        app,
        "编辑",
        true,
        &[
            &PredefinedMenuItem::undo(app, None)?,
            &PredefinedMenuItem::redo(app, None)?,
            &PredefinedMenuItem::cut(app, None)?,
            &PredefinedMenuItem::copy(app, None)?,
            &PredefinedMenuItem::paste(app, None)?,
            &PredefinedMenuItem::select_all(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &search,
        ],
    )?;
    let help = Submenu::with_items(app, "帮助", true, &[&shortcuts])?;
    app.set_menu(Menu::with_items(app, &[&application, &file, &edit, &help])?)?;
    app.on_menu_event(|app, event| {
        let _ = app.emit("app-command", event.id().as_ref());
    });
    Ok(())
}
