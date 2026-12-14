# Architecture (MVP)

```text
React UI (Tauri WebView)
        |
        | invoke("list_hid_devices")
        v
Tauri command layer (Rust)
        |
        v
hidapi enumeration (read descriptors only)
        |
        v
Device catalog + JSON cartridges (next milestone)
```

## Boundaries

- `src/`: presentation and user interaction.
- `src-tauri/src/`: privileged native code. All hardware access belongs here.
- `devices/`: declarative metadata. No executable scripts in profiles.
- `schemas/`: versioned profile validation.
- `tools/`: future capture and analysis tools.

## Discovery vs control

Discovery enumerates descriptors and must remain read-only. Control will be added through reviewed Rust protocol adapters. Each adapter must declare supported VID/PID/interface/usage values, report lengths, permitted setting ranges, persistence behavior, and tested firmware revisions.

## Lifecycle

The initial app does not register background services, scheduled tasks, startup entries, tray listeners, or device polling loops. It scans on launch and when the user requests a rescan. Handles are not retained after enumeration.
