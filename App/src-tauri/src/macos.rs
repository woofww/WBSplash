use objc2::MainThreadMarker;
use objc2_app_kit::{NSColor, NSColorSpace, NSWorkspace};
use std::sync::Mutex;
use tauri::Manager;
use window_vibrancy::{
    apply_liquid_glass, apply_vibrancy, clear_liquid_glass, clear_vibrancy, LiquidGlassOptions,
    NSGlassEffectViewStyle, NSVisualEffectMaterial, NSVisualEffectState,
};

#[derive(Default)]
pub struct Material(Mutex<Option<(&'static str, bool)>>);

pub fn appearance(
    window: &tauri::WebviewWindow,
    allow_glass: bool,
) -> (String, bool, &'static str) {
    // AppKit must only be called on the event-loop thread, including theme IPC requests.
    if MainThreadMarker::new().is_none() {
        return ("#007aff".into(), false, "solid");
    }
    let workspace = NSWorkspace::sharedWorkspace();
    let reduced = workspace.accessibilityDisplayShouldReduceMotion();
    let solid = !allow_glass
        || workspace.accessibilityDisplayShouldReduceTransparency()
        || workspace.accessibilityDisplayShouldIncreaseContrast();
    let accent = NSColor::controlAccentColor()
        .colorUsingColorSpace(&NSColorSpace::sRGBColorSpace())
        .map(|color| {
            let byte = |value: f64| (value.clamp(0.0, 1.0) * 255.0).round() as u8;
            format!(
                "#{:02x}{:02x}{:02x}",
                byte(color.redComponent()),
                byte(color.greenComponent()),
                byte(color.blueComponent())
            )
        })
        .unwrap_or_else(|| "#007aff".into());
    let state = window.state::<Material>();
    let Ok(mut previous) = state.0.lock() else {
        return (accent, reduced, "solid");
    };
    if let Some((material, last_solid)) = *previous {
        if last_solid == solid {
            return (accent, reduced, material);
        }
        let _ = clear_liquid_glass(window);
        let _ = clear_vibrancy(window);
    }
    let material = if solid {
        "solid"
    } else if apply_liquid_glass(
        window,
        LiquidGlassOptions::new(NSGlassEffectViewStyle::Regular),
    )
    .is_ok()
    {
        "liquid-glass"
    } else if apply_vibrancy(
        window,
        NSVisualEffectMaterial::Sidebar,
        Some(NSVisualEffectState::FollowsWindowActiveState),
        None,
    )
    .is_ok()
    {
        "vibrancy"
    } else {
        "solid"
    };
    *previous = Some((material, solid));
    (accent, reduced, material)
}
