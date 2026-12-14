# Device profile guide

Peripheral Hub loads declarative JSON cartridges from `devices/**/*.json` at build time. Adding a model should normally mean adding one JSON profile, not editing the HID scanner or React components.

Start from `templates/device-cartridge.template.json`.

## Identity evidence

Record the exact retail manufacturer/model, hardware revision, firmware version (if known), connection mode, USB VID/PID, and the source for every claim. Record interface number, Usage Page and Usage only when observed.

Choose one identity status:
- `sample_confirmed`: model/ID association was observed on a specific physical test sample. This does not guarantee every revision shares the ID.
- `family_match`: ID belongs to a shared receiver/OEM family; exact retail model is not guaranteed.
- `candidate`: an external database suggests this model/ID association, but Peripheral Hub has not confirmed the physical device.

Never infer an exact retail model from a shared VID/PID, vendor name, sensor, chipset or OEM family.

## Protocol status is separate

- `template`: unfinished profile.
- `unverified`: Peripheral Hub has not tested the protocol; profile is informational only.
- `verified`: a reviewed Rust adapter passed documented tests on the exact hardware revision.

A manufacturer feature list or third-party driver does not prove that Peripheral Hub can control it. Set capability metadata `control_verified: true` only after the operation is tested through Peripheral Hub itself.

## Sources and licenses

Put source URLs in `protocol.sources`. Explain what each source proves and what remains unknown. Record the upstream project and license if using its data. Peripheral Hub is MIT-licensed; do not copy GPL/AGPL implementation code into this repository without a deliberate licensing decision.

## Validation

From the repository root:

```powershell
npm install
npm run validate:catalog
npm run build
```

The validator checks JSON syntax, profile-ID uniqueness, USB-ID uniqueness, evidence/status fields and source presence. It is not a hardware protocol test.

## Privacy and safety

Never commit serial numbers, full Windows Device Instance IDs, user names, personal paths, audio, microphone recordings, key presses, passwords, macro contents, raw unfiltered USB captures, firmware files, vendor binaries, DLLs, installers, arbitrary executable scripts or unreviewed command bytes.

Use descriptor-only diagnostics by default. Keep cartridges as declarative data; protocol communication belongs in reviewed Rust adapters.
