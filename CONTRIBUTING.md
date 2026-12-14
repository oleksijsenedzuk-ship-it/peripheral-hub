# Contributing to Peripheral Hub

Thanks for helping expand the device catalogue.

## Ways to contribute

- Add a model profile under `devices/mice/`, `devices/keyboards/` or `devices/microphones/`.
- Open a device-support issue for a model that is not listed.
- Improve documentation, tests, accessibility or the UI.
- Research protocols, but keep unverified findings separate from working code.

## Profile workflow

1. Read `docs/DEVICE_PROFILE_GUIDE.md`.
2. Copy `templates/device-cartridge.template.json`.
3. Use descriptor-only USB/HID information and trustworthy model sources.
4. Choose identity confidence honestly: `sample_confirmed`, `family_match` or `candidate`.
5. Keep protocol status `template` or `unverified` unless a reviewed Rust adapter passed tests on the exact hardware revision.
6. Add sources and explain limitations.
7. Run `npm run validate:catalog` and `npm run build`.
8. Submit a pull request using the repository checklist.

A new JSON cartridge should not normally require editing the HID scanner or React components.

## Licensing

Peripheral Hub is MIT-licensed. Third-party projects and device data may have different licenses. Do not copy GPL/AGPL implementation code into this repository without an explicit licensing review. Attribute upstream factual sources and link to the exact file or documentation used.

## Safety and privacy

Do not send unknown USB/HID writes, Feature Reports, firmware commands, resets or macros to collect a profile. Do not upload audio, keystrokes, passwords, serial numbers, full Windows Device Instance IDs, personal paths or unfiltered USB captures.

A profile that only identifies a device is still useful. It must not be presented as a verified control driver.
