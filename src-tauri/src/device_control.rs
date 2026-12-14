use hidapi::HidApi;
use serde::{Deserialize, Serialize};
use std::ffi::CString;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{sync_channel, RecvTimeoutError};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;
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

struct LightingSession {
    target: ControlTarget,
    colors: Arc<Mutex<ColorPair>>,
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
    runtime: State<'_, ControlRuntime>,
) -> Result<(), String> {
    validate_quadcast_target(&target)?;
    let path = resolve_quadcast_controller_path(&target)?;
    let next_colors = ColorPair { upper, lower };

    {
        let mut active = runtime
            .active_lighting
            .lock()
            .map_err(|_| "Lighting session state is unavailable.".to_string())?;

        if let Some(session) = active.as_ref() {
            if session.target == target && !session.stop.load(Ordering::SeqCst) {
                let mut colors = session
                    .colors
                    .lock()
                    .map_err(|_| "Lighting colour state is unavailable.".to_string())?;
                *colors = next_colors;
                return Ok(());
            }
        }
    }

    runtime.stop_active();

    let stop = Arc::new(AtomicBool::new(false));
    let colors = Arc::new(Mutex::new(next_colors));
    let last_error = Arc::new(Mutex::new(None));
    let thread_stop = Arc::clone(&stop);
    let thread_colors = Arc::clone(&colors);
    let thread_error = Arc::clone(&last_error);
    let (startup_tx, startup_rx) = sync_channel::<Result<(), String>>(1);

    let worker = thread::Builder::new()
        .name("peripheral-hub-quadcast-s-rgb-preview".to_string())
        .spawn(move || {
            run_quadcast_preview_worker(
                path,
                thread_stop,
                thread_colors,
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
                colors,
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
    colors: Arc<Mutex<ColorPair>>,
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

    let initial_colors = match colors.lock() {
        Ok(value) => *value,
        Err(_) => {
            let _ = startup.send(Err("Lighting colour state is unavailable.".to_string()));
            return;
        }
    };

    if let Err(error) = send_quadcast_s_rgb_cycle(&device, initial_colors) {
        let _ = startup.send(Err(error));
        return;
    }

    let _ = startup.send(Ok(()));

    while !stop.load(Ordering::SeqCst) {
        thread::sleep(PREVIEW_INTERVAL);
        if stop.load(Ordering::SeqCst) {
            break;
        }

        let current_colors = match colors.lock() {
            Ok(value) => *value,
            Err(_) => {
                if let Ok(mut status) = last_error.lock() {
                    *status = Some("Lighting colour state became unavailable.".to_string());
                }
                stop.store(true, Ordering::SeqCst);
                break;
            }
        };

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
