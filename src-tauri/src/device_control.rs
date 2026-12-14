use hidapi::HidApi;
use serde::{Deserialize, Serialize};
use std::ffi::CString;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{sync_channel, RecvTimeoutError};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};
use tauri::State;

const QUADCAST_S_VENDOR_ID: u16 = 0x03F0;
const QUADCAST_S_CONTROLLER_PRODUCT_ID: u16 = 0x028C;
const QUADCAST_S_VENDOR_USAGE_PAGE: u16 = 0xFF90;
const QUADCAST_S_FEATURE_REPORT_ID: u8 = 0x00;
const QUADCAST_S_FEATURE_REPORT_BYTES: usize = 64;
const HIDAPI_REPORT_ID_PREFIX_BYTES: usize = 1;
const PREVIEW_INTERVAL: Duration = Duration::from_millis(55);

#[derive(Debug, Clone, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ControlTarget {
    pub vendor_id: u16,
    pub product_id: u16,
    pub interface_number: i32,
    pub usage_page: u16,
    pub usage: Option<u16>,
}

#[derive(Debug, Clone, Copy, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RgbColor {
    pub red: u8,
    pub green: u8,
    pub blue: u8,
}

#[derive(Debug, Clone, Copy)]
struct ColorPair {
    upper: RgbColor,
    lower: RgbColor,
}

#[derive(Debug, Clone, Copy, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum LightingEffect {
    Static,
    Breathing,
    Spectrum,
    Wave,
    TwinPulse,
    Aurora,
    Ember,
}

#[derive(Debug, Clone, Copy)]
struct LightingConfig {
    colors: ColorPair,
    effect: LightingEffect,
    speed: f32,
}

struct LightingSession {
    target: ControlTarget,
    config: Arc<Mutex<LightingConfig>>,
    stop: Arc<AtomicBool>,
    last_error: Arc<Mutex<Option<String>>>,
    worker: JoinHandle<()>,
}

impl LightingSession {
    fn stop(self) {
        self.stop.store(true, Ordering::SeqCst);
        let _ = self.worker.join();
    }
}

#[derive(Default)]
pub struct ControlRuntime {
    active_lighting: Mutex<Option<LightingSession>>,
}

impl ControlRuntime {
    fn stop_active(&self) {
        let session = match self.active_lighting.lock() {
            Ok(mut guard) => guard.take(),
            Err(poisoned) => poisoned.into_inner().take(),
        };
        if let Some(session) = session {
            session.stop();
        }
    }
}

impl Drop for ControlRuntime {
    fn drop(&mut self) {
        self.stop_active();
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LightingPreviewStatus {
    pub active: bool,
    pub last_error: Option<String>,
}

/// Start or update a live RGB preview on the specifically allowlisted HP
/// QuadCast S controller. The frontend can provide colours, never raw packets.
#[tauri::command]
pub fn start_quadcast_s_rgb_preview(
    target: ControlTarget,
    upper: RgbColor,
    lower: RgbColor,
    effect: LightingEffect,
    speed: f32,
    runtime: State<'_, ControlRuntime>,
) -> Result<(), String> {
    validate_quadcast_target(&target)?;
    let path = resolve_quadcast_controller_path(&target)?;
    let next_config = LightingConfig {
        colors: ColorPair { upper, lower },
        effect,
        speed: if speed.is_finite() { speed.clamp(0.5, 2.0) } else { 1.0 },
    };

    {
        let mut active = runtime
            .active_lighting
            .lock()
            .map_err(|_| "Lighting session state is unavailable.".to_string())?;

        if let Some(session) = active.as_ref() {
            if session.target == target && !session.stop.load(Ordering::SeqCst) {
                let mut config = session
                    .config
                    .lock()
                    .map_err(|_| "Lighting configuration is unavailable.".to_string())?;
                *config = next_config;
                return Ok(());
            }
        }
    }

    runtime.stop_active();

    let stop = Arc::new(AtomicBool::new(false));
    let config = Arc::new(Mutex::new(next_config));
    let last_error = Arc::new(Mutex::new(None));
    let thread_stop = Arc::clone(&stop);
    let thread_config = Arc::clone(&config);
    let thread_error = Arc::clone(&last_error);
    let (startup_tx, startup_rx) = sync_channel::<Result<(), String>>(1);

    let worker = thread::Builder::new()
        .name("peripheral-hub-quadcast-s-rgb-preview".to_string())
        .spawn(move || {
            run_quadcast_preview_worker(
                path,
                thread_stop,
                thread_config,
                thread_error,
                startup_tx,
            );
        })
        .map_err(|error| format!("Could not start the RGB preview worker: {error}"))?;

    match startup_rx.recv_timeout(Duration::from_secs(3)) {
        Ok(Ok(())) => {
            let mut active = runtime
                .active_lighting
                .lock()
                .map_err(|_| "Lighting session state is unavailable.".to_string())?;
            *active = Some(LightingSession {
                target,
                config,
                stop,
                last_error,
                worker,
            });
            Ok(())
        }
        Ok(Err(error)) => {
            stop.store(true, Ordering::SeqCst);
            let _ = worker.join();
            Err(error)
        }
        Err(RecvTimeoutError::Timeout) => {
            stop.store(true, Ordering::SeqCst);
            let _ = worker.join();
            Err("The microphone did not respond to the initial RGB preview report.".to_string())
        }
        Err(RecvTimeoutError::Disconnected) => {
            stop.store(true, Ordering::SeqCst);
            let _ = worker.join();
            Err("The RGB preview worker stopped before confirming the first report.".to_string())
        }
    }
}

/// Stop the temporary preview. No save-to-flash command is implemented.
#[tauri::command]
pub fn stop_quadcast_s_rgb_preview(runtime: State<'_, ControlRuntime>) -> Result<(), String> {
    runtime.stop_active();
    Ok(())
}

#[tauri::command]
pub fn get_quadcast_s_rgb_preview_status(
    runtime: State<'_, ControlRuntime>,
) -> Result<LightingPreviewStatus, String> {
    let active = runtime
        .active_lighting
        .lock()
        .map_err(|_| "Lighting session state is unavailable.".to_string())?;

    let Some(session) = active.as_ref() else {
        return Ok(LightingPreviewStatus {
            active: false,
            last_error: None,
        });
    };

    let last_error = session
        .last_error
        .lock()
        .map_err(|_| "Lighting preview status is unavailable.".to_string())?
        .clone();

    Ok(LightingPreviewStatus {
        active: !session.stop.load(Ordering::SeqCst),
        last_error,
    })
}

fn validate_quadcast_target(target: &ControlTarget) -> Result<(), String> {
    if target.vendor_id != QUADCAST_S_VENDOR_ID
        || target.product_id != QUADCAST_S_CONTROLLER_PRODUCT_ID
    {
        return Err("No control adapter is registered for this USB device.".to_string());
    }

    if target.usage_page != QUADCAST_S_VENDOR_USAGE_PAGE {
        return Err(format!(
            "RGB control is locked: expected HID Usage Page 0x{QUADCAST_S_VENDOR_USAGE_PAGE:04X}, found 0x{:04X}.",
            target.usage_page
        ));
    }

    if target.interface_number < 0 {
        return Err("RGB control is locked because the HID interface number is unknown.".to_string());
    }

    Ok(())
}

fn resolve_quadcast_controller_path(target: &ControlTarget) -> Result<CString, String> {
    let api = HidApi::new().map_err(|error| format!("HID initialization failed: {error}"))?;
    let matches: Vec<_> = api
        .device_list()
        .filter(|info| {
            info.vendor_id() == target.vendor_id
                && info.product_id() == target.product_id
                && info.interface_number() == target.interface_number
                && info.usage_page() == target.usage_page
                && target.usage.map_or(true, |usage| info.usage() == usage)
        })
        .collect();

    match matches.as_slice() {
        [info] => Ok(info.path().to_owned()),
        [] => Err("The exact QuadCast S HID controller interface is no longer connected. Scan USB/HID devices again.".to_string()),
        _ => Err("More than one matching QuadCast S controller interface was found. Control is disabled to avoid selecting the wrong device.".to_string()),
    }
}

fn run_quadcast_preview_worker(
    path: CString,
    stop: Arc<AtomicBool>,
    config: Arc<Mutex<LightingConfig>>,
    last_error: Arc<Mutex<Option<String>>>,
    startup: std::sync::mpsc::SyncSender<Result<(), String>>,
) {
    let api = match HidApi::new() {
        Ok(api) => api,
        Err(error) => {
            let _ = startup.send(Err(format!("HID initialization failed: {error}")));
            return;
        }
    };

    let device = match api.open_path(&path) {
        Ok(device) => device,
        Err(error) => {
            let _ = startup.send(Err(format!("Could not open the QuadCast S controller interface: {error}")));
            return;
        }
    };

    let started_at = Instant::now();
    let initial_config = match config.lock() {
        Ok(value) => *value,
        Err(_) => {
            let _ = startup.send(Err("Lighting configuration is unavailable.".to_string()));
            return;
        }
    };

    if let Err(error) = send_quadcast_s_rgb_cycle(
        &device,
        apply_lighting_effect(initial_config, Duration::ZERO),
    ) {
        let _ = startup.send(Err(error));
        return;
    }

    let _ = startup.send(Ok(()));

    while !stop.load(Ordering::SeqCst) {
        thread::sleep(PREVIEW_INTERVAL);
        if stop.load(Ordering::SeqCst) {
            break;
        }

        let current_config = match config.lock() {
            Ok(value) => *value,
            Err(_) => {
                if let Ok(mut status) = last_error.lock() {
                    *status = Some("Lighting configuration became unavailable.".to_string());
                }
                stop.store(true, Ordering::SeqCst);
                break;
            }
        };
        let current_colors = apply_lighting_effect(current_config, started_at.elapsed());

        if let Err(error) = send_quadcast_s_rgb_cycle(&device, current_colors) {
            if let Ok(mut status) = last_error.lock() {
                *status = Some(error);
            }
            stop.store(true, Ordering::SeqCst);
            break;
        }
    }
}

fn send_quadcast_s_rgb_cycle(
    device: &hidapi::HidDevice,
    colors: ColorPair,
) -> Result<(), String> {
    let header = build_quadcast_s_header_report();
    let data = build_quadcast_s_color_report(colors);

    device
        .send_feature_report(&header)
        .map_err(|error| format!("QuadCast S RGB header report failed: {error}"))?;
    device
        .send_feature_report(&data)
        .map_err(|error| format!("QuadCast S RGB colour report failed: {error}"))?;

    Ok(())
}


/// Calculate an RGB frame in software while keeping both zones independently
/// addressable. This never changes the HID packet format or writes device flash.
fn apply_lighting_effect(config: LightingConfig, elapsed: Duration) -> ColorPair {
    let seconds = elapsed.as_secs_f32();
    let speed = config.speed.clamp(0.5, 2.0);

    match config.effect {
        LightingEffect::Static => config.colors,
        LightingEffect::Breathing => {
            let wave = 0.5 - 0.5 * (std::f32::consts::TAU * seconds * 0.32 * speed).cos();
            let brightness = 0.14 + 0.86 * wave;
            ColorPair {
                upper: scale_color(config.colors.upper, brightness),
                lower: scale_color(config.colors.lower, brightness),
            }
        }
        LightingEffect::Spectrum => {
            let hue_shift = seconds * 92.0 * speed;
            ColorPair {
                upper: shift_hue(config.colors.upper, hue_shift),
                lower: shift_hue(config.colors.lower, hue_shift + 180.0),
            }
        }
        LightingEffect::Wave => {
            let mix = 0.5 - 0.5 * (std::f32::consts::TAU * seconds * 0.25 * speed).cos();
            ColorPair {
                upper: blend_color(config.colors.upper, config.colors.lower, mix),
                lower: blend_color(config.colors.lower, config.colors.upper, mix),
            }
        }
        LightingEffect::TwinPulse => {
            let phase = std::f32::consts::TAU * seconds * 0.28 * speed;
            let upper_wave = 0.5 - 0.5 * phase.cos();
            let lower_wave = 0.5 - 0.5 * (phase + std::f32::consts::PI).cos();
            ColorPair {
                upper: scale_color(config.colors.upper, 0.16 + 0.84 * upper_wave),
                lower: scale_color(config.colors.lower, 0.16 + 0.84 * lower_wave),
            }
        }
        LightingEffect::Aurora => {
            let phase = seconds * 36.0 * speed;
            ColorPair {
                upper: shift_hue(config.colors.upper, phase),
                lower: shift_hue(config.colors.lower, -phase * 0.82 + 145.0),
            }
        }
        LightingEffect::Ember => {
            let phase = seconds * std::f32::consts::TAU * 1.35 * speed;
            let upper_flicker = (0.48 + 0.19 * phase.sin() + 0.11 * (phase * 2.37).sin()).clamp(0.18, 0.82);
            let lower_phase = phase + 1.1;
            let lower_flicker = (0.52 + 0.17 * lower_phase.sin() + 0.09 * (lower_phase * 2.13).sin()).clamp(0.18, 0.82);
            let upper_warm = RgbColor { red: 255, green: 112, blue: 34 };
            let lower_warm = RgbColor { red: 255, green: 172, blue: 52 };
            ColorPair {
                upper: blend_color(config.colors.upper, upper_warm, upper_flicker),
                lower: blend_color(config.colors.lower, lower_warm, lower_flicker),
            }
        }
    }
}

fn scale_color(color: RgbColor, factor: f32) -> RgbColor {
    let channel = |value: u8| (value as f32 * factor).round().clamp(0.0, 255.0) as u8;
    RgbColor {
        red: channel(color.red),
        green: channel(color.green),
        blue: channel(color.blue),
    }
}

fn blend_color(from: RgbColor, to: RgbColor, amount: f32) -> RgbColor {
    let channel = |a: u8, b: u8| {
        (a as f32 + (b as f32 - a as f32) * amount)
            .round()
            .clamp(0.0, 255.0) as u8
    };
    RgbColor {
        red: channel(from.red, to.red),
        green: channel(from.green, to.green),
        blue: channel(from.blue, to.blue),
    }
}

fn shift_hue(color: RgbColor, degrees: f32) -> RgbColor {
    let r = color.red as f32 / 255.0;
    let g = color.green as f32 / 255.0;
    let b = color.blue as f32 / 255.0;
    let max = r.max(g).max(b);
    let min = r.min(g).min(b);
    let delta = max - min;

    let mut hue = if delta == 0.0 {
        0.0
    } else if max == r {
        60.0 * (((g - b) / delta).rem_euclid(6.0))
    } else if max == g {
        60.0 * (((b - r) / delta) + 2.0)
    } else {
        60.0 * (((r - g) / delta) + 4.0)
    };
    hue = (hue + degrees).rem_euclid(360.0);

    let saturation = if max == 0.0 { 0.0 } else { delta / max };
    let chroma = max * saturation;
    let x = chroma * (1.0 - (((hue / 60.0).rem_euclid(2.0) - 1.0).abs()));
    let (rr, gg, bb) = match hue {
        h if h < 60.0 => (chroma, x, 0.0),
        h if h < 120.0 => (x, chroma, 0.0),
        h if h < 180.0 => (0.0, chroma, x),
        h if h < 240.0 => (0.0, x, chroma),
        h if h < 300.0 => (x, 0.0, chroma),
        _ => (chroma, 0.0, x),
    };
    let m = max - chroma;
    let channel = |value: f32| ((value + m) * 255.0).round().clamp(0.0, 255.0) as u8;
    RgbColor {
        red: channel(rr),
        green: channel(gg),
        blue: channel(bb),
    }
}

/// hidapi buffers include the report-ID byte; the on-wire feature report is
/// the following 64-byte payload (report ID 0).
fn build_quadcast_s_header_report() -> [u8; QUADCAST_S_FEATURE_REPORT_BYTES + HIDAPI_REPORT_ID_PREFIX_BYTES] {
    let mut report = [0u8; QUADCAST_S_FEATURE_REPORT_BYTES + HIDAPI_REPORT_ID_PREFIX_BYTES];
    report[0] = QUADCAST_S_FEATURE_REPORT_ID;
    report[1] = 0x04;
    report[2] = 0xF2;
    report[9] = 0x01;
    report
}

/// One RGB command is four bytes: 0x81, R, G, B.
/// The documented upper and lower zones occupy the first two command slots.
fn build_quadcast_s_color_report(
    colors: ColorPair,
) -> [u8; QUADCAST_S_FEATURE_REPORT_BYTES + HIDAPI_REPORT_ID_PREFIX_BYTES] {
    let mut report = [0u8; QUADCAST_S_FEATURE_REPORT_BYTES + HIDAPI_REPORT_ID_PREFIX_BYTES];
    report[0] = QUADCAST_S_FEATURE_REPORT_ID;
    report[1] = 0x81;
    report[2] = colors.upper.red;
    report[3] = colors.upper.green;
    report[4] = colors.upper.blue;
    report[5] = 0x81;
    report[6] = colors.lower.red;
    report[7] = colors.lower.green;
    report[8] = colors.lower.blue;
    report
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn header_report_uses_report_id_zero_and_direct_mode_header() {
        let report = build_quadcast_s_header_report();
        assert_eq!(report.len(), 65);
        assert_eq!(&report[0..3], &[0x00, 0x04, 0xF2]);
        assert_eq!(report[9], 0x01);
        assert!(report[10..].iter().all(|byte| *byte == 0));
    }

    #[test]
    fn color_report_encodes_two_independent_rgb_zones() {
        let report = build_quadcast_s_color_report(ColorPair {
            upper: RgbColor { red: 0x12, green: 0x34, blue: 0x56 },
            lower: RgbColor { red: 0xAB, green: 0xCD, blue: 0xEF },
        });

        assert_eq!(report.len(), 65);
        assert_eq!(&report[0..9], &[0x00, 0x81, 0x12, 0x34, 0x56, 0x81, 0xAB, 0xCD, 0xEF]);
        assert!(report[9..].iter().all(|byte| *byte == 0));
    }


    #[test]
    fn static_effect_preserves_both_custom_zone_colors() {
        let config = test_lighting_config(LightingEffect::Static);
        let output = apply_lighting_effect(config, Duration::from_secs(8));
        assert_eq!(output.upper.red, 0x12);
        assert_eq!(output.lower.blue, 0xEF);
    }

    #[test]
    fn breathing_effect_dims_and_brightens_without_swapping_zones() {
        let config = test_lighting_config(LightingEffect::Breathing);
        let dim = apply_lighting_effect(config, Duration::ZERO);
        let bright = apply_lighting_effect(config, Duration::from_millis(780));
        assert!(dim.upper.red < config.colors.upper.red);
        assert!(bright.upper.red > dim.upper.red);
        assert!(dim.lower.blue < config.colors.lower.blue);
    }

    #[test]
    fn wave_effect_crossfades_the_two_independent_zone_colors() {
        let config = test_lighting_config(LightingEffect::Wave);
        let initial = apply_lighting_effect(config, Duration::ZERO);
        let halfway = apply_lighting_effect(config, Duration::from_secs(2));
        assert_eq!(initial.upper, config.colors.upper);
        assert_eq!(initial.lower, config.colors.lower);
        assert_eq!(halfway.upper, config.colors.lower);
        assert_eq!(halfway.lower, config.colors.upper);
    }

    #[test]
    fn spectrum_effect_keeps_two_distinct_hue_phases() {
        let config = test_lighting_config(LightingEffect::Spectrum);
        let initial = apply_lighting_effect(config, Duration::ZERO);
        let later = apply_lighting_effect(config, Duration::from_secs(1));
        assert_ne!(initial.upper, later.upper);
        assert_ne!(initial.lower, later.lower);
    }

    #[test]
    fn twin_pulse_effect_starts_with_opposite_zone_phases() {
        let config = test_lighting_config(LightingEffect::TwinPulse);
        let frame = apply_lighting_effect(config, Duration::ZERO);
        assert!(frame.upper.red < frame.lower.red);
        assert!(frame.upper.green < frame.lower.green);
    }

    #[test]
    fn aurora_effect_rotates_both_zone_hues_over_time() {
        let config = test_lighting_config(LightingEffect::Aurora);
        let initial = apply_lighting_effect(config, Duration::ZERO);
        let later = apply_lighting_effect(config, Duration::from_secs(3));
        assert_ne!(initial.upper, later.upper);
        assert_ne!(initial.lower, later.lower);
    }

    #[test]
    fn ember_effect_blends_both_zones_toward_warm_colors() {
        let config = test_lighting_config(LightingEffect::Ember);
        let frame = apply_lighting_effect(config, Duration::ZERO);
        assert!(frame.upper.red > config.colors.upper.red);
        assert!(frame.lower.red > config.colors.lower.red);
        assert!(frame.upper.green > 0 && frame.lower.green > 0);
        assert_ne!(frame.upper, frame.lower);
    }

    fn test_lighting_config(effect: LightingEffect) -> LightingConfig {
        LightingConfig {
            colors: ColorPair {
                upper: RgbColor { red: 0x12, green: 0x34, blue: 0x56 },
                lower: RgbColor { red: 0xAB, green: 0xCD, blue: 0xEF },
            },
            effect,
            speed: 1.0,
        }
    }

    #[test]
    fn only_the_known_hp_quadcast_s_controller_is_allowlisted() {
        let supported = ControlTarget {
            vendor_id: 0x03F0,
            product_id: 0x028C,
            interface_number: 1,
            usage_page: 0xFF90,
            usage: None,
        };
        assert!(validate_quadcast_target(&supported).is_ok());

        let audio_interface = ControlTarget {
            product_id: 0x0294,
            ..supported.clone()
        };
        assert!(validate_quadcast_target(&audio_interface).is_err());

        let wrong_usage = ControlTarget {
            usage_page: 0x0001,
            ..supported
        };
        assert!(validate_quadcast_target(&wrong_usage).is_err());
    }
}
