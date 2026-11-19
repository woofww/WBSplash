use crate::core::Result;
use serde_json::{json, Value};
use tauri::{Emitter, Manager};
use tauri_plugin_updater::{Update, UpdaterExt};

#[derive(Default)]
pub struct Updates(pub tokio::sync::Mutex<Option<Update>>);

#[cfg(feature = "native-smoke")]
pub async fn verify_published(window: &tauri::WebviewWindow) -> Result<Value> {
    let mut update = window
        .updater_builder()
        .version_comparator(|_, _| true)
        .timeout(std::time::Duration::from_secs(180))
        .build()
        .map_err(|_| "测试更新服务初始化失败")?
        .check()
        .await
        .map_err(|_| "测试无法读取公开更新清单")?
        .ok_or("没有可验证的公开更新")?;
    let bytes = update
        .download(|_, _| {}, || {})
        .await
        .map_err(|_| "公开更新包下载或签名验证失败")?;
    let version = update.version.clone();
    update.signature = "invalid-signature".into();
    let rejects_bad_signature = update.verify(&bytes).is_err();
    if !rejects_bad_signature {
        return Err("验签测试没有拒绝无效签名".into());
    }
    Ok(
        json!({"version":version,"bytes":bytes.len(),"signatureVerified":true,"rejectsBadSignature":true,"installed":false}),
    )
}

pub async fn check(window: &tauri::WebviewWindow, updates: &Updates) -> Result<Value> {
    let mut pending = updates
        .0
        .try_lock()
        .map_err(|_| "正在检查或安装更新，请稍候")?;
    let mut update = window
        .updater_builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|_| "无法初始化更新服务")?
        .check()
        .await
        .map_err(|_| "暂时无法检查更新，请检查网络后重试")?;
    if let Some(update) = &mut update {
        update.timeout = Some(std::time::Duration::from_secs(300));
    }
    let result = match &update {
        Some(update) => json!({"available":true,"version":update.version,"notes":update.body}),
        None => json!({"available":false,"version":env!("CARGO_PKG_VERSION")}),
    };
    *pending = update;
    Ok(result)
}

pub async fn install(window: &tauri::WebviewWindow, updates: &Updates) -> Result<Value> {
    if cfg!(debug_assertions) {
        return Err("开发版仅支持检查更新，请安装正式发布版后更新".into());
    }
    let pending = updates
        .0
        .try_lock()
        .map_err(|_| "正在检查或安装更新，请稍候")?;
    let update = pending.as_ref().ok_or("请先检查更新")?;
    let mut received = 0u64;
    let mut last_notice = std::time::Instant::now();
    update
        .download_and_install(
            |chunk, total| {
                received = received.saturating_add(chunk as u64);
                if last_notice.elapsed().as_millis() >= 150 || total == Some(received) {
                    let _ = window.emit(
                        "updater-progress",
                        json!({"received":received,"total":total}),
                    );
                    last_notice = std::time::Instant::now();
                }
            },
            || {
                let _ = window.emit("updater-progress", json!({"stage":"verifying"}));
            },
        )
        .await
        .map_err(|_| "更新未完成：下载、签名校验或安装失败。当前版本保留，可稍后重试")?;
    window.app_handle().restart();
}
