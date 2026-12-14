#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod device_control;

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
struct HidDeviceRecord {
    vendor_id: u16,
    product_id: u16,
    manufacturer: Option<String>,
    product: Option<String>,
    usage_page: Option<u16>,
    usage: Option<u16>,
    interface_number: i32,
}

/// Enumerate HID descriptors only. This command deliberately does not open
/// devices and does not send input, output, or feature reports.
#[tauri::command]
fn list_hid_devices() -> Result<Vec<HidDeviceRecord>, String> {
    let api = hidapi::HidApi::new()
        .map_err(|error| format!("HID initialization failed: {error}"))?;

    let mut devices = Vec::new();
    for info in api.device_list() {
        devices.push(HidDeviceRecord {
            vendor_id: info.vendor_id(),
            product_id: info.product_id(),
            manufacturer: info.manufacturer_string().map(str::to_owned),
            product: info.product_string().map(str::to_owned),
            usage_page: Some(info.usage_page()),
            usage: Some(info.usage()),
            interface_number: info.interface_number(),
        });
    }

    devices.sort_by(|a, b| {
        a.manufacturer
            .cmp(&b.manufacturer)
            .then(a.product.cmp(&b.product))
            .then(a.vendor_id.cmp(&b.vendor_id))
            .then(a.product_id.cmp(&b.product_id))
    });
    Ok(devices)
}

fn main() {
    tauri::Builder::default()
        .manage(device_control::ControlRuntime::default())
        .invoke_handler(tauri::generate_handler![
            list_hid_devices,
            device_control::start_quadcast_s_rgb_preview,
            device_control::stop_quadcast_s_rgb_preview,
            device_control::get_quadcast_s_rgb_preview_status
        ])
        .run(tauri::generate_context!())
        .expect("error while running Peripheral Hub");
}
