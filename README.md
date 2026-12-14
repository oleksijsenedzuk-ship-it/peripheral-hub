# Peripheral Hub

**An open-source, lightweight control center for gaming peripherals.**

**Initial MVP scope:** gaming mice, keyboards, and microphones. Headsets and racing wheels are deferred to later releases and currently appear under “Other devices”.

Peripheral Hub is an early Windows-first Tauri 2 + React + Rust prototype. The beta preview focuses on safe HID discovery, a community device catalogue and carefully allowlisted device adapters. The only experimental write path is a temporary HyperX QuadCast S (HP controller) RGB preview. Independent upper/lower static colour control and the original three animated effects have been reported working on the owner's unit; three additional beta effects are included for physical testing. Nothing is saved to device flash. Mouse and keyboard configuration writes remain disabled until their protocols are verified.

## Current status — beta preview 0.2.0-beta.1

- [x] Tauri 2 desktop shell
- [x] React / TypeScript UI
- [x] Rust HID enumeration through `hidapi`
- [x] Device categories, searchable connected-device list and offline device-library view
- [x] Versioned JSON device-profile schema with automatic cartridge loading
- [x] Three initial physical-device profiles based on descriptor-only inventory
- [x] 62 external mouse identification candidates: 36 from libratbag and 26 from OpenRazer (all control unverified)
- [x] Catalog validation in CI for IDs, evidence and status fields
- [x] Research references, profile template and community contribution workflow
- [x] Windows GitHub Actions build workflow
- [x] Experimental HyperX QuadCast S (HP 03F0:028C) two-zone RGB live preview adapter (static upper/lower zone control confirmed on one physical unit)
- [x] Seven software-generated RGB effects: static, breathing, spectrum, two-zone wave, twin pulse, aurora drift and ember glow (three new modes awaiting physical confirmation)
- [x] Application settings with 15 bundled interface languages and local language preference
- [ ] Verified Attack Shark G3 Pro configuration driver
- [ ] Verified SPC Gear keyboard driver
- [ ] USB capture / protocol analyzer / profile generator

## Requirements (Windows 10/11)

1. Node.js LTS (includes npm).
2. Rust stable via [rustup](https://rustup.rs/), with the MSVC toolchain.
3. Microsoft C++ Build Tools, workload **Desktop development with C++**.
4. WebView2 Runtime (normally already present on Windows 11).

See the [Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/) before building.

## Run in development

Open PowerShell in this folder:

```powershell
npm install
npm run tauri -- dev
```

This opens the native desktop window. The frontend dev server is local at `127.0.0.1:1420`.

## Build a Windows installer

```powershell
npm run tauri -- build
```

The NSIS installer is generated under:

```text
src-tauri/target/release/bundle/nsis/
```

The raw executable is under `src-tauri/target/release/`. A packaged installer is preferable for distribution. A release build has not yet been hardware-tested on the author's machine.

## GitHub Actions build

The workflow at `.github/workflows/build-windows.yml` builds the Windows NSIS installer on every push to `main`, on pull requests, or manually from the Actions tab. It uploads the installer as a workflow artifact.

## Interface languages

The first bundled localization set includes Russian, English, Ukrainian, Polish, German, French, Spanish, Portuguese, Simplified Chinese, Japanese, Korean, Turkish, Arabic, Hindi and Indonesian. The selected language is stored locally on the computer. Translation dictionaries are bundled with each application build, so new languages and corrections arrive through normal app updates without a network language service. See [Localization](docs/LOCALIZATION.md). Compact-card and reduced-motion preferences are also saved locally.

## Project layout

```text
src/                         React UI
src-tauri/src/               Rust + Tauri commands
src-tauri/capabilities/      Tauri v2 permissions
schemas/                     JSON Schema for device cartridges
devices/                     Community device profiles
tools/usb-sniffer/           Planned capture/analyzer tools
docs/                        Architecture and contribution notes
.github/workflows/           CI and Windows build
```

## Device profile safety

A cartridge is declarative data, not executable code. Profiles must never run arbitrary commands, scripts, DLLs, or shell snippets. A profile whose `protocol.status` is `template` or `unverified` is display-only. The separate identification status describes whether a model match comes from a tested sample, a shared family ID or an external candidate. Enabling writes requires a reviewed Rust protocol adapter, input validation, packet-length limits, and physical-device tests.

The QuadCast S RGB preview is experimental and limited to the HP controller PID 03F0:028C with HID Usage Page 0xFF90. Independent upper/lower static colour control has been confirmed on one physical unit. Software effects are calculated in the native app and streamed temporarily; the original three animated modes have been reported working by the owner; the three new beta modes still need a separate physical test. Flash saving, audio controls and other QuadCast revisions remain unsupported.

## Design goals

- No mandatory background service or startup agent.
- Open HID handles only while the app is actively using the device; release them on close.
- Do not claim zero FPS impact: measure CPU, memory, and USB activity instead.
- Prefer standard HID APIs; use direct USB/libusb only when a device genuinely requires it.
- Never write to unknown devices or send unverified packets.

## License

MIT. Third-party protocol implementations may have different licenses. Review their licenses before copying or adapting code.


## Product direction

See [Product Vision](docs/PRODUCT_VISION_RU.md) and [Roadmap](docs/ROADMAP.md) for the agreed direction: local-first operation without mandatory accounts, optional cloud sync later, 3D device presentation, per-device capabilities, and a community-driven device catalog.

A device name visible in Windows is not proof that Peripheral Hub supports its configuration protocol. Hardware writes stay disabled until a protocol adapter has been verified on the exact device and hardware revision.

## Expanding the device catalog

Device metadata is data-driven. Vite automatically loads JSON cartridges from `devices/**/*.json` at build time. Adding a device profile normally does not require editing `src/deviceCatalog.ts` or the HID scanner:

1. Add a JSON cartridge under `devices/mice/`, `devices/keyboards/`, or `devices/microphones/`.
2. Record observed USB IDs, the connection/interface role, evidence sources, and the identification confidence.
3. Keep `protocol.status` as `unverified` until the protocol is tested on the exact hardware revision.
4. Run `npm run validate:catalog` and `npm run build`.

The identification status is separate from protocol status. A family-shared VID/PID must be labelled as a family match, not as an exact model match. Cartridges contain declarative metadata only; they cannot execute scripts or send USB/HID reports.


Research references and the evidence rules for adding new device profiles are documented in [Device Research Sources (RU)](docs/DEVICE_RESEARCH_SOURCES_RU.md). See the [Beta Testing Guide (RU)](docs/BETA_TESTING_RU.md) and [Mouse Catalogue Research (RU)](docs/MOUSE_CATALOG_RESEARCH_RU.md) before testing.
