use crate::core::*;
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    path::Path,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

pub struct Service {
    pub client: reqwest::Client,
    pub key: String,
}
pub fn photo_info(data: &Value) -> Value {
    fn text(value: &Value) -> Option<String> {
        value
            .as_str()
            .map(str::trim)
            .filter(|s| {
                !s.is_empty() && !["unknown", "n/a", "null"].contains(&s.to_lowercase().as_str())
            })
            .map(|s| s.chars().take(100).collect())
    }
    fn number(value: &Value) -> Option<f64> {
        value
            .as_f64()
            .or_else(|| value.as_str()?.parse().ok())
            .filter(|n| n.is_finite() && *n > 0.0 && *n <= 100_000_000.0)
    }
    let exif = &data["exif"];
    let camera = text(&exif["name"]).or_else(|| {
        let make = text(&exif["make"]);
        let model = text(&exif["model"]);
        match (make, model) {
            (Some(make), Some(model))
                if !model.to_lowercase().starts_with(&make.to_lowercase()) =>
            {
                Some(format!("{make} {model}"))
            }
            (_, Some(model)) => Some(model),
            (make, _) => make,
        }
    });
    let location = text(&data["location"]["name"]).or_else(|| {
        let parts: Vec<String> = [
            text(&data["location"]["city"]),
            text(&data["location"]["country"]),
        ]
        .into_iter()
        .flatten()
        .collect();
        (!parts.is_empty()).then(|| parts.join(", "))
    });
    let iso = number(&exif["iso"]).filter(|n| n.fract() == 0.0);
    let exposure = text(&exif["exposure_time"])
        .or_else(|| number(&exif["exposure_time"]).map(|n| n.to_string()));
    json!({"camera":camera,"location":location,"focalLength":number(&exif["focal_length"]),"aperture":number(&exif["aperture"]),"exposureTime":exposure,"iso":iso})
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SearchFilters {
    #[serde(default)]
    pub color: String,
    #[serde(default = "landscape")]
    pub orientation: String,
}
fn landscape() -> String {
    "landscape".into()
}
pub fn search_endpoint(query: &str, number: u64, filters: &SearchFilters) -> Result<String> {
    if query.chars().count() > 100 {
        return Err("搜索词过长".into());
    }
    if ![
        "",
        "black_and_white",
        "black",
        "white",
        "yellow",
        "orange",
        "red",
        "purple",
        "magenta",
        "green",
        "teal",
        "blue",
    ]
    .contains(&filters.color.as_str())
    {
        return Err("颜色筛选无效".into());
    }
    if !["", "landscape", "portrait", "squarish"].contains(&filters.orientation.as_str()) {
        return Err("画幅筛选无效".into());
    }
    let mut params = url::form_urlencoded::Serializer::new(String::new());
    params
        .append_pair(
            "query",
            if query.is_empty() {
                "nature wallpaper"
            } else {
                query
            },
        )
        .append_pair("page", &number.to_string())
        .append_pair("per_page", "18")
        .append_pair("content_filter", "high");
    if !filters.color.is_empty() {
        params.append_pair("color", &filters.color);
    }
    if !filters.orientation.is_empty() {
        params.append_pair("orientation", &filters.orientation);
    }
    Ok(format!("/search/photos?{}", params.finish()))
}

pub fn collection_cover(data: &Value) -> Option<String> {
    std::iter::once(&data["cover_photo"])
        .chain(data["preview_photos"].as_array().into_iter().flatten())
        .find_map(|photo| {
            trusted_url(photo["urls"]["small"].as_str()?, "images.unsplash.com")
                .ok()
                .map(|url| url.to_string())
        })
}
pub fn client() -> Result<reqwest::Client> {
    reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(120))
        .build()
        .map_err(|_| "无法初始化网络连接".into())
}
pub fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}
impl Service {
    pub async fn api(&self, endpoint: &str) -> Result<Value> {
        if self.key.is_empty() {
            return Err("请先在连接设置中配置 Unsplash Access Key".into());
        }
        let response = self
            .client
            .get(format!("https://api.unsplash.com{endpoint}"))
            .header("Authorization", format!("Client-ID {}", self.key))
            .header("Accept-Version", "v1")
            .timeout(Duration::from_secs(25))
            .send()
            .await
            .map_err(|_| "无法连接 Unsplash，请检查网络后重试")?;
        match response.status().as_u16() {
            200..=299 => (),
            401 => return Err("Access Key 无效，请检查连接设置".into()),
            403 | 429 => return Err("请求额度不足或访问受限，请稍后重试".into()),
            404 => return Err("此照片或图库已不可用".into()),
            _ => return Err("Unsplash 暂时无法响应，请稍后重试".into()),
        }
        response
            .json()
            .await
            .map_err(|_| "Unsplash 返回的数据无法读取".into())
    }
    pub async fn cached(
        &self,
        endpoint: &str,
        directory: &Path,
        refresh: bool,
    ) -> Result<(Value, bool)> {
        if self.key.is_empty() {
            return Err("请先在连接设置中配置 Unsplash Access Key".into());
        }
        ensure_dir(directory)?;
        let path = directory.join(format!("{}.json", hash(endpoint)));
        if !refresh {
            if let Ok(meta) = std::fs::symlink_metadata(&path) {
                if meta.is_file() && !is_link(&meta) && meta.len() < 10 * 1024 * 1024 {
                    if let Ok(bytes) = std::fs::read(&path) {
                        if let Ok(v) = serde_json::from_slice::<Value>(&bytes) {
                            if v["endpoint"] == endpoint
                                && v["at"]
                                    .as_u64()
                                    .is_some_and(|at| now().saturating_sub(at) < 600)
                            {
                                return Ok((v["data"].clone(), true));
                            }
                        }
                    }
                }
            }
        }
        let data = self.api(endpoint).await?;
        // Read-only disks do not turn a successful network response into an empty gallery.
        let _ = atomic_write(
            &path,
            &serde_json::to_vec(&json!({"endpoint": endpoint, "at": now(), "data": data}))
                .map_err(io_error)?,
        );
        Ok((data, false))
    }
    pub async fn format(&self, pid: &str) -> Result<(&'static str, &'static str)> {
        id(pid)?;
        let data = self.api(&format!("/photos/{pid}")).await?;
        let url = trusted_url(
            data["urls"]["raw"].as_str().ok_or("原图地址无效")?,
            "images.unsplash.com",
        )?;
        let response = self
            .client
            .head(url)
            .timeout(Duration::from_secs(25))
            .send()
            .await
            .map_err(|_| "无法读取原图格式，请检查网络后重试")?;
        if !response.status().is_success() {
            return Err("无法读取原图格式".into());
        }
        mime_format(
            response
                .headers()
                .get("content-type")
                .and_then(|v| v.to_str().ok())
                .unwrap_or(""),
        )
    }
    pub async fn download(
        &self,
        pid: &str,
        expected_mime: &str,
        destination: &Path,
    ) -> Result<u64> {
        id(pid)?;
        let data = self.api(&format!("/photos/{pid}")).await?;
        let tracking = trusted_url(
            data["links"]["download_location"]
                .as_str()
                .ok_or("下载记录地址无效")?,
            "api.unsplash.com",
        )?;
        if tracking.path() != format!("/photos/{pid}/download") {
            return Err("下载记录地址无效".into());
        }
        let endpoint = format!(
            "{}{}",
            tracking.path(),
            tracking
                .query()
                .map(|q| format!("?{q}"))
                .unwrap_or_default()
        );
        let tracked = self.api(&endpoint).await?;
        let url = trusted_url(
            tracked["url"].as_str().ok_or("原图地址无效")?,
            "images.unsplash.com",
        )?;
        let mut response = self
            .client
            .get(url)
            .send()
            .await
            .map_err(|_| "原图下载中断，请重试")?;
        if !response.status().is_success() {
            return Err("原图下载失败，已有文件未改动".into());
        }
        let mime = response
            .headers()
            .get("content-type")
            .and_then(|v| v.to_str().ok())
            .unwrap_or("")
            .split(';')
            .next()
            .unwrap_or("")
            .trim()
            .to_lowercase();
        if mime != expected_mime {
            return Err("原图格式发生变化，请重新保存；已有文件未改动".into());
        }
        if response.content_length().is_some_and(|n| n > MAX_IMAGE) {
            return Err("原图超过 100 MB，暂不支持保存".into());
        }
        let mut temp = tempfile::NamedTempFile::new_in(destination.parent().ok_or("保存路径无效")?)
            .map_err(io_error)?;
        let mut bytes = 0;
        use std::io::Write;
        while let Some(chunk) = response
            .chunk()
            .await
            .map_err(|_| "原图下载中断，已有文件未改动")?
        {
            bytes += chunk.len() as u64;
            if bytes > MAX_IMAGE {
                return Err("原图超过 100 MB，暂不支持保存".into());
            }
            temp.write_all(&chunk).map_err(io_error)?;
        }
        if bytes == 0 {
            return Err("原图为空，已有文件未改动".into());
        }
        temp.as_file().sync_all().map_err(io_error)?;
        temp.persist(destination).map_err(io_error)?;
        Ok(bytes)
    }
}
fn mime_format(value: &str) -> Result<(&'static str, &'static str)> {
    match value
        .split(';')
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_lowercase()
        .as_str()
    {
        "image/jpeg" => Ok(("image/jpeg", "jpg")),
        "image/png" => Ok(("image/png", "png")),
        "image/webp" => Ok(("image/webp", "webp")),
        "image/avif" => Ok(("image/avif", "avif")),
        _ => Err("此原图格式暂不支持保存".into()),
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn public_shooting_info_handles_missing_and_invalid_metadata() {
        let info = photo_info(
            &json!({"exif":{"make":"NIKON","model":"NIKON Z 6","aperture":"1.8","focal_length":"35","exposure_time":"1/125","iso":200},"location":{"city":"Kyoto","country":"Japan"}}),
        );
        assert_eq!(info["camera"], "NIKON Z 6");
        assert_eq!(info["aperture"], 1.8);
        assert_eq!(info["focalLength"], 35.0);
        assert_eq!(info["location"], "Kyoto, Japan");
        assert_eq!(info["exposureTime"], "1/125");
        let invalid = photo_info(
            &json!({"exif":{"name":"unknown","iso":2.5,"aperture":"NaN","focal_length":-5},"location":null}),
        );
        assert!(invalid.as_object().unwrap().values().all(Value::is_null));
        assert!(photo_info(&json!({}))
            .as_object()
            .unwrap()
            .values()
            .all(Value::is_null));
    }
    #[test]
    fn search_filters_are_encoded_validated_and_part_of_the_cache_key() {
        let defaults: SearchFilters = serde_json::from_value(json!({})).unwrap();
        let base = search_endpoint("", 1, &defaults).unwrap();
        assert!(base.contains("orientation=landscape"));
        let selected: SearchFilters =
            serde_json::from_value(json!({"color":"blue","orientation":"portrait"})).unwrap();
        let filtered = search_endpoint("coast & sea", 2, &selected).unwrap();
        assert!(
            filtered.contains("query=coast+%26+sea")
                && filtered.contains("color=blue")
                && filtered.contains("orientation=portrait")
                && filtered.contains("page=2")
        );
        assert_ne!(hash(&base), hash(&filtered));
        for invalid in [
            json!({"color":"#abc"}),
            json!({"orientation":"vertical"}),
            json!({"color":3}),
            json!({"url":"https://evil.test"}),
        ] {
            assert!(serde_json::from_value::<SearchFilters>(invalid)
                .map(|v| search_endpoint("test", 1, &v).is_err())
                .unwrap_or(true));
        }
        let all: SearchFilters =
            serde_json::from_value(json!({"color":"","orientation":""})).unwrap();
        let endpoint = search_endpoint("wallpaper", 1, &all).unwrap();
        assert!(!endpoint.contains("orientation=") && !endpoint.contains("color="));
    }
    #[test]
    fn collection_covers_only_use_trusted_photos_from_collection_metadata() {
        assert_eq!(collection_cover(&json!({"cover_photo":{"urls":{"small":"https://images.unsplash.com/cover?ixid=tracking"}}})).unwrap(),"https://images.unsplash.com/cover?ixid=tracking");
        assert_eq!(collection_cover(&json!({"cover_photo":{"urls":{"small":"https://evil.test/bad"}},"preview_photos":[{"urls":{"small":"https://images.unsplash.com/member"}}]})).unwrap(),"https://images.unsplash.com/member");
        assert!(collection_cover(&json!({"cover_photo":null,"preview_photos":[]})).is_none());
        let legacy: crate::library::Group =
            serde_json::from_value(json!({"id":"123","title":"Landscape","count":4})).unwrap();
        assert!(legacy.cover.is_none());
        let mut upgraded = legacy;
        upgraded.cover = Some("https://images.unsplash.com/member".into());
        let restored: crate::library::Group =
            serde_json::from_slice(&serde_json::to_vec(&upgraded).unwrap()).unwrap();
        assert_eq!(
            restored.cover.as_deref(),
            Some("https://images.unsplash.com/member")
        );
    }
    #[test]
    fn only_known_image_mimes_can_be_saved() {
        assert_eq!(
            mime_format("image/jpeg; charset=binary").unwrap(),
            ("image/jpeg", "jpg")
        );
        assert!(mime_format("text/html").is_err());
        assert!(mime_format("image/svg+xml").is_err());
    }
    #[test]
    fn normalization_keeps_cdn_parameters_and_rejects_foreign_host() {
        let mut p = json!({"id":"demo-ID", "width":3000,"height":2000,"color":"#fff000", "urls":{"small":"https://images.unsplash.com/a?w=400","regular":"https://images.unsplash.com/a?w=1080"},"user":{"name":"Author","links":{"html":"https://unsplash.com/@author"}},"links":{"html":"https://unsplash.com/photos/demo-ID"}});
        assert!(normalize(&p).unwrap().thumb.contains("w=400"));
        p["urls"]["regular"] = json!("https://evil.test/image");
        assert!(normalize(&p).is_err());
    }
}
