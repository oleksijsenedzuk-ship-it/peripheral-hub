# Architecture

## Current runtime flow

```text
React UI (Tauri WebView)
        |
        | invoke("list_hid_devices")
        v
Tauri discovery command (Rust)
        |
        v
hidapi descriptor enumeration (read-only)
        |
        v
Device catalog + JSON cartridges

React UI (explicit user action)
        |
        | semantic command (RGB colours + exact HID target)
        v
Tauri device-control command
        |
        v
Model-specific allowlist and HID collection re-resolution
        |
        v
Temporary hidapi handle -> model-specific report encoder
```

## Boundaries

- `src/`: presentation, device library and user interaction. The UI sends semantic values such as RGB colours, never arbitrary report bytes.
- `src-tauri/src/`: privileged native code. All HID access and protocol report construction belong here.
- `src-tauri/src/device_control.rs`: first experimental device-control path and its lifecycle owner.
- `devices/`: declarative device identity, feature metadata, evidence and protocol status. JSON profiles cannot run code, choose arbitrary HID paths or enable native writes.
- `schemas/`: versioned profile schema and validation.
- `tools/`: descriptor-only diagnostics and future protocol-analysis tools.

## Discovery versus control

Discovery remains read-only. `list_hid_devices` enumerates USB/HID descriptors and does not send configuration reports.

Control is separate and opt-in. The first implementation is an experimental HyperX QuadCast S (HP controller) two-zone RGB preview. It currently permits only:
- VID `0x03F0`;
- controller PID `0x028C`;
- vendor HID Usage Page `0xFF90`;
- the exact interface/usage collection selected by the user and resolved again by hidapi immediately before opening it.

The preview uses a 64-byte Feature Report protocol with Report ID 0, building the header and RGB data reports inside Rust. The UI can select upper and lower colours but cannot provide raw commands. A single temporary HID session is opened only after the user starts preview. The static independent-zone colour path has been confirmed on one physical unit. Seven software-generated effects are available: static, breathing, spectrum hue rotation, cross-zone wave, opposite-phase twin pulse, slow aurora hue drift and warm ember flicker. The native worker calculates frames at the existing 55 ms preview cadence; the frontend passes only an effect identifier, speed and two semantic RGB colours.

The adapter remains **experimental and protocol.status remains unverified** until repeatable behaviour is confirmed across the relevant hardware revisions. The owner has reported that the original breathing, spectrum and wave animations work on their unit; the three new beta effects (twin pulse, aurora and ember) still require a separate physical test. No flash-save, firmware, audio, mute, gain or microphone-processing commands are present.

Attack Shark G3 Pro and SPC Gear GK540 currently have informational control panels only. Their DPI, polling, button, macro and RGB write paths remain disabled until evidence is sufficient and tested on the exact hardware.

## Application localization

The language catalog lives in the bundled TypeScript source. The first release set contains 15 locales. Compact-card and reduced-motion preferences are stored locally and do not require a service. The UI defaults to Russian, saves the selected locale in local application storage, and applies the change immediately. There is no remote translation fetch. Add or revise translations in the catalog and ship them with the next application update; missing entries fall back to English.

## Composite HID collections

One physical USB function may expose multiple HID collections. The catalogue groups them under one visible device card but retains each collection's interface number, Usage Page and Usage. The user can choose the exact collection. A native adapter re-resolves the selected tuple before opening it; if it is missing or ambiguous, the command is refused.

Never use a VID/PID match alone to choose a HID collection for control.

## Lifecycle

- No always-on Windows service, scheduled task or startup agent is installed.
- Discovery scans on launch and when the user requests a rescan.
- HID handles are not retained after discovery enumeration.
- A control handle exists only while the user explicitly runs a supported preview.
- The active preview is stopped on the user's Stop action, when the user changes the selected device/interface or leaves the connected-device view, and when the native control runtime is dropped on app exit.
- The UI monitors the preview status while it is active and reflects a transport failure.

## Requirements for every future adapter

Before enabling a new control:
1. Declare an exact VID/PID/interface/Usage Page/Usage allowlist.
2. Confirm report type, report ID, payload length and command semantics from a reliable source.
3. Validate all UI values in native code; do not accept raw packets from JSON or frontend.
4. Rate-limit updates and distinguish temporary preview from persistent flash writes.
5. Provide unit tests for packet construction, bounds and rejected targets.
6. Verify read-back or visible behaviour on the exact hardware revision and transport.
7. Document restoration and persistence behaviour.
8. Keep the profile protocol status unverified until physical verification is recorded.

Unknown devices and unverified protocols must remain read-only.
