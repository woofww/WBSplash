// macOS menu bar (status item) support, modelled on menu-bar wallpaper apps:
// a tray icon toggles a small panel for one-click wallpaper changes, with an
// optional rotation schedule over favorites and the local library. Closing
// the main window keeps WBSplash resident in the menu bar.
use crate::core::*;
use crate::{favorites, read_config, wallpaper, State};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        Mutex,
    },
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, PhysicalPosition, Position,
};

const PANEL_WIDTH: f64 = 360.0;
const PANEL_HEIGHT: f64 = 540.0;

pub struct TrayState {
    quitting: AtomicBool,
    panel_hidden_at: AtomicU64,
    tray: Mutex<Option<TrayIcon>>,
}

#[derive(Clone, Serialize, Deserialize, Default)]
pub struct RotateConfig {
    pub enabled: bool,
    pub interval_hours: u64,
    pub last_unix: u64,
    pub last_id: String,
}

fn now_unix() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn config_path(state: &State) -> PathBuf {
    state.config.join("tray.json")
}

pub fn load_config(state: &State) -> RotateConfig {
    let mut config: RotateConfig = read_config(config_path(state));
    if ![1, 6, 24].contains(&config.interval_hours) {
        config.interval_hours = 24;
    }
    config
}

fn persist(state: &State, config: &RotateConfig) -> Result<()> {
    atomic_write(
        &config_path(state),
        &serde_json::to_vec(config).map_err(io_error)?,
    )
}

fn config_json(config: &RotateConfig) -> Value {
    json!({
        "enabled": config.enabled,
        "intervalHours": config.interval_hours,
        "lastId": config.last_id,
    })
}

/// Photos eligible for the panel and rotation: favorites first, then the
/// local library. Local entries are resolved through read_photos so the
/// locals map can serve wallpaper requests afterwards.
async fn pool(state: &State) -> Result<Vec<Photo>> {
    let entries = favorites::read(&state.config.join("favorites.json")).unwrap_or_default();
    let local_files: Vec<PathBuf> = entries.iter().filter_map(|e| e.source.clone()).collect();
    let local_photos = if local_files.is_empty() {
        Vec::new()
    } else {
        crate::read_photos(state, local_files)
            .await
            .unwrap_or_default()
    };
    let mut photos: Vec<Photo> = Vec::new();
    for entry in &entries {
        if entry.photo.local {
            if let Some(photo) = local_photos.iter().find(|p| p.id == entry.photo.id) {
                photos.push(photo.clone());
            }
        } else {
            photos.push(entry.photo.clone());
        }
    }
    let library = state.data.lock().map_err(io_error)?.library.clone();
    let mut files = library.files.clone();
    for directory in &library.directories {
        if let Ok((found, _)) = scan(directory, 500) {
            files.extend(found);
        }
    }
    let mut seen = std::collections::HashSet::new();
    files.retain(|p| seen.insert(p.clone()));
    files.truncate(500);
    if !files.is_empty() {
        if let Ok(local) = crate::read_photos(state, files).await {
            for photo in local {
                if !photos.iter().any(|p| p.id == photo.id) {
                    photos.push(photo);
                }
            }
        }
    }
    photos.truncate(60);
    Ok(photos)
}

pub async fn panel_data(state: &State) -> Result<Value> {
    let mut photos = pool(state).await?;
    photos.truncate(18);
    Ok(json!({
        "photos": photos,
        "rotate": config_json(&load_config(state)),
    }))
}

async fn write_destination(
    state: &State,
    pid: &str,
    local: Option<crate::library::Local>,
) -> Result<PathBuf> {
    let pictures = state
        .pictures
        .clone()
        .ok_or("无法读取图片目录，请在主窗口保存后再试")?;
    if let Some(local) = local {
        let filename = local
            .file
            .file_name()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "wallpaper.jpg".into());
        let destination = reserve(&pictures.join("WBSplash"), &filename)?;
        check_ancestors(&local.file)?;
        let meta = std::fs::symlink_metadata(&local.file).map_err(io_error)?;
        if !meta.is_file() || is_link(&meta) || meta.len() > MAX_IMAGE {
            return Err("本地照片已不可用".into());
        }
        let bytes = std::fs::read(&local.file).map_err(io_error)?;
        atomic_write(&destination, &bytes)?;
        Ok(destination)
    } else {
        let service = state.service()?;
        let format = service.format(pid).await?;
        let destination = reserve(
            &pictures.join("WBSplash"),
            &format!("unsplash-{pid}.{}", format.1),
        )?;
        service.download(pid, format.0, &destination).await?;
        Ok(destination)
    }
}

pub async fn set_wallpaper(state: &State, pid: &str) -> Result<()> {
    let pid = id(pid)?.to_owned();
    let _guard = state
        .saving
        .try_lock()
        .map_err(|_| "已有照片正在保存，请等待完成")?;
    let local = state
        .data
        .lock()
        .map_err(io_error)?
        .locals
        .get(&pid)
        .cloned();
    let local = if pid.starts_with("local-") && local.is_none() {
        let entries = favorites::read(&state.config.join("favorites.json"))?;
        let source = entries
            .iter()
            .find(|e| e.photo.id == pid)
            .and_then(|e| e.source.clone())
            .ok_or("本地照片已不可用，请重新添加")?;
        Some(crate::library::Local { file: source })
    } else {
        local
    };
    let destination = write_destination(state, &pid, local).await?;
    let config = state.config.clone();
    tauri::async_runtime::spawn_blocking(move || wallpaper::set(&destination, &config))
        .await
        .map_err(io_error)??;
    let mut rotate = load_config(state);
    rotate.last_id = pid;
    rotate.last_unix = now_unix();
    persist(state, &rotate)?;
    Ok(())
}

pub async fn random_wallpaper(state: &State) -> Result<Value> {
    let photos = pool(state).await?;
    if photos.is_empty() {
        return Err("还没有可轮换的照片，先收藏几张或打开本地图库".into());
    }
    let rotate = load_config(state);
    let candidates: Vec<&Photo> = photos
        .iter()
        .filter(|p| photos.len() == 1 || p.id != rotate.last_id)
        .collect();
    let pick = candidates[(now_ms() as usize) % candidates.len()];
    let (pid, title) = (pick.id.clone(), pick.title.clone());
    set_wallpaper(state, &pid).await?;
    Ok(json!({ "id": pid, "title": title }))
}

pub fn set_rotate(
    app: &tauri::AppHandle,
    state: &State,
    enabled: bool,
    interval_hours: u64,
) -> Result<Value> {
    if ![1, 6, 24].contains(&interval_hours) {
        return Err("轮换间隔无效".into());
    }
    let mut config = load_config(state);
    config.enabled = enabled;
    config.interval_hours = interval_hours;
    if enabled && config.last_unix == 0 {
        config.last_unix = now_unix();
    }
    persist(state, &config)?;
    refresh_menu(app);
    Ok(config_json(&config))
}

pub fn is_quitting(app: &tauri::AppHandle) -> bool {
    app.try_state::<TrayState>()
        .map(|s| s.quitting.load(Ordering::SeqCst))
        .unwrap_or(false)
}

pub fn show_main(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
    hide_panel(app);
}

pub fn hide_panel(app: &tauri::AppHandle) {
    if let Some(panel) = app.get_webview_window("tray-panel") {
        if panel.is_visible().unwrap_or(false) {
            let _ = panel.hide();
            if let Some(state) = app.try_state::<TrayState>() {
                state.panel_hidden_at.store(now_ms(), Ordering::SeqCst);
            }
        }
    }
}

fn toggle_panel(app: &tauri::AppHandle, rect: tauri::Rect) {
    let Some(panel) = app.get_webview_window("tray-panel") else {
        return;
    };
    if panel.is_visible().unwrap_or(false) {
        hide_panel(app);
        return;
    }
    // The click that dismissed the panel also steals its focus first; ignore
    // the toggle that immediately follows that focus-loss hide.
    if let Some(state) = app.try_state::<TrayState>() {
        if now_ms().saturating_sub(state.panel_hidden_at.load(Ordering::SeqCst)) < 300 {
            return;
        }
    }
    let scale = panel.scale_factor().unwrap_or(1.0);
    let (rect_x, rect_y) = match rect.position {
        Position::Physical(p) => (p.x, p.y),
        Position::Logical(p) => (p.x * scale, p.y * scale),
    };
    let (rect_w, rect_h) = match rect.size {
        tauri::Size::Physical(s) => (s.width as f64, s.height as f64),
        tauri::Size::Logical(s) => (s.width * scale, s.height * scale),
    };
    let panel_w = PANEL_WIDTH * scale;
    let mut x = rect_x + rect_w / 2.0 - panel_w / 2.0;
    let y = rect_y + rect_h + 6.0 * scale;
    if let Ok(Some(monitor)) = panel.current_monitor() {
        let origin = monitor.position();
        let size = monitor.size();
        let min_x = origin.x as f64 + 8.0 * scale;
        let max_x = origin.x as f64 + size.width as f64 - panel_w - 8.0 * scale;
        x = x.clamp(min_x, max_x.max(min_x));
    }
    let _ = panel.set_position(Position::Physical(PhysicalPosition::new(x, y)));
    let _ = panel.show();
    let _ = panel.set_focus();
}

fn build_menu(app: &tauri::AppHandle, rotate_enabled: bool) -> tauri::Result<Menu<tauri::Wry>> {
    let open = MenuItem::with_id(app, "tray-open", "打开 WBSplash", true, None::<&str>)?;
    let random = MenuItem::with_id(app, "tray-random", "随机换一张壁纸", true, None::<&str>)?;
    let rotate = CheckMenuItem::with_id(
        app,
        "tray-rotate",
        "自动轮换壁纸",
        true,
        rotate_enabled,
        None::<&str>,
    )?;
    let settings = MenuItem::with_id(app, "tray-settings", "设置…", true, None::<&str>)?;
    Menu::with_items(
        app,
        &[
            &open,
            &random,
            &rotate,
            &PredefinedMenuItem::separator(app)?,
            &settings,
            &PredefinedMenuItem::quit(app, None)?,
        ],
    )
}

fn refresh_menu(app: &tauri::AppHandle) {
    let Some(state) = app.try_state::<State>() else {
        return;
    };
    let enabled = load_config(&state).enabled;
    let Ok(menu) = build_menu(app, enabled) else {
        return;
    };
    if let Some(tray_state) = app.try_state::<TrayState>() {
        if let Ok(tray) = tray_state.tray.lock() {
            if let Some(tray) = tray.as_ref() {
                let _ = tray.set_menu(Some(menu));
            }
        }
    }
}

fn handle_menu(app: &tauri::AppHandle, id: &str) {
    match id {
        "tray-open" => show_main(app),
        "tray-settings" => {
            show_main(app);
            let _ = app.emit("app-command", "settings");
        }
        "tray-random" => {
            let handle = app.clone();
            tauri::async_runtime::spawn(async move {
                let state = handle.state::<State>();
                if random_wallpaper(&state).await.is_ok() {
                    let _ = handle.emit("wallpaper-changed", json!({}));
                }
            });
        }
        "tray-rotate" => {
            let state = app.state::<State>();
            let config = load_config(&state);
            let _ = set_rotate(app, &state, !config.enabled, config.interval_hours);
        }
        _ => {}
    }
}

pub fn quit(app: &tauri::AppHandle) {
    if let Some(state) = app.try_state::<TrayState>() {
        state.quitting.store(true, Ordering::SeqCst);
    }
    app.exit(0);
}

/// Template menu-bar icon drawn in code (three wave strokes echoing the app
/// mark), so no binary asset has to ship through the snapshot push path.
fn tray_icon() -> tauri::image::Image<'static> {
    const SIZE: u32 = 44;
    let mut rgba = vec![0u8; (SIZE * SIZE * 4) as usize];
    for y in 0..SIZE {
        for x in 0..SIZE {
            let fx = x as f64;
            let fy = y as f64;
            let mut alpha = 0.0f64;
            for base in [14.0, 22.0, 30.0] {
                let wave = base + 3.2 * ((fx - 6.0) / 32.0 * std::f64::consts::PI * 1.6).sin();
                let distance = (fy - wave).abs();
                if (6.0..=38.0).contains(&fx) {
                    alpha = alpha.max((1.0 - (distance - 1.2) / 1.6).clamp(0.0, 1.0));
                }
            }
            let offset = ((y * SIZE + x) * 4) as usize;
            rgba[offset + 3] = (alpha * 255.0) as u8;
        }
    }
    tauri::image::Image::new_owned(rgba, SIZE, SIZE)
}

pub fn setup_tray(app: &tauri::App) -> tauri::Result<()> {
    let handle = app.handle().clone();
    tauri::WebviewWindowBuilder::new(
        app,
        "tray-panel",
        tauri::WebviewUrl::App("panel.html".into()),
    )
    .title("WBSplash")
    .inner_size(PANEL_WIDTH, PANEL_HEIGHT)
    .resizable(false)
    .decorations(false)
    .transparent(true)
    .always_on_top(true)
    .skip_taskbar(true)
    .visible(false)
    .focused(false)
    .build()?;

    let rotate_enabled = app
        .try_state::<State>()
        .map(|state| load_config(&state).enabled)
        .unwrap_or(false);
    let menu = build_menu(&handle, rotate_enabled)?;
    let icon = tray_icon();
    let tray = TrayIconBuilder::with_id("wbsplash-tray")
        .icon(icon)
        .icon_as_template(true)
        .tooltip("WBSplash")
        .menu(&menu)
        .menu_on_left_click(false)
        .on_menu_event(|app, event| handle_menu(app, event.id().as_ref()))
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                rect,
                ..
            } = event
            {
                toggle_panel(tray.app_handle(), rect);
            }
        })
        .build(app)?;
    app.manage(TrayState {
        quitting: AtomicBool::new(false),
        panel_hidden_at: AtomicU64::new(0),
        tray: Mutex::new(Some(tray)),
    });

    // Rotation watcher: cheap one-minute tick, wallpaper changes go through
    // the same save path as the preview button.
    let watcher = handle.clone();
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(60));
        let state = watcher.state::<State>();
        let config = load_config(&state);
        if !config.enabled {
            continue;
        }
        if now_unix().saturating_sub(config.last_unix) < config.interval_hours * 3600 {
            continue;
        }
        let changed = tauri::async_runtime::block_on(async { random_wallpaper(&state).await });
        if changed.is_ok() {
            let _ = watcher.emit("wallpaper-changed", json!({}));
        }
    });
    Ok(())
}
