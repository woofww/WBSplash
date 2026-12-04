use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Default, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    #[default]
    System,
    Light,
    Dark,
}

#[derive(Clone, Copy, Debug, Default, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum MotionMode {
    #[default]
    System,
    Full,
    Compact,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(default, deny_unknown_fields, rename_all = "camelCase")]
pub struct Preferences {
    pub mode: Mode,
    pub glass: bool,
    pub high_contrast: bool,
    pub motion: MotionMode,
}

impl Default for Preferences {
    fn default() -> Self {
        Self {
            mode: Mode::System,
            glass: true,
            high_contrast: false,
            motion: MotionMode::System,
        }
    }
}

impl Preferences {
    pub fn dark(&self, system_dark: bool) -> bool {
        match self.mode {
            Mode::System => system_dark,
            Mode::Light => false,
            Mode::Dark => true,
        }
    }
    pub fn contrast(&self, dark: bool) -> bool {
        dark && self.high_contrast
    }
    pub fn native_theme(&self) -> Option<tauri::Theme> {
        match self.mode {
            Mode::System => None,
            Mode::Light => Some(tauri::Theme::Light),
            Mode::Dark => Some(tauri::Theme::Dark),
        }
    }
}

#[cfg(any(windows, test))]
pub fn contrast_flag(value: Option<String>) -> bool {
    value
        .and_then(|v| v.parse::<u32>().ok())
        .is_some_and(|v| v & 1 != 0)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn preferences_validate_and_roundtrip() {
        let defaults: Preferences = serde_json::from_str("{}").unwrap();
        assert_eq!(defaults, Preferences::default());
        for invalid in [
            r#"{"mode":"sepia"}"#,
            r#"{"glass":"false"}"#,
            r#"{"motion":"turbo"}"#,
            r#"{"unexpected":true}"#,
        ] {
            assert!(serde_json::from_str::<Preferences>(invalid).is_err());
        }
        let dark: Preferences = serde_json::from_str(
            r#"{"mode":"dark","glass":false,"highContrast":true,"motion":"compact"}"#,
        )
        .unwrap();
        assert_eq!(dark.motion, MotionMode::Compact);
        assert_eq!(
            serde_json::from_slice::<Preferences>(&serde_json::to_vec(&dark).unwrap()).unwrap(),
            dark
        );
        assert!(dark.dark(false) && dark.contrast(true));
        assert!(!dark.contrast(false));
        assert!(defaults.dark(true));
        assert!(!defaults.dark(false));
        let directory = crate::core::test_dir();
        let file = directory.path().join("appearance.json");
        crate::core::atomic_write(&file, &serde_json::to_vec(&dark).unwrap()).unwrap();
        assert_eq!(crate::read_config::<Preferences>(file), dark);
    }
    #[test]
    fn missing_contrast_flags_do_not_disable_acrylic() {
        for value in [
            None,
            Some("invalid".into()),
            Some("0".into()),
            Some("126".into()),
        ] {
            assert!(!contrast_flag(value));
        }
        assert!(contrast_flag(Some("127".into())));
    }
}
