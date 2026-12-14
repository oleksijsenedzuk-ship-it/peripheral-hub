## Summary

Describe the model profile or change.

## Device evidence

- Manufacturer / model:
- Hardware revision:
- Connection mode and USB IDs:
- Identity confidence: sample_confirmed / family_match / candidate
- Protocol status: template / unverified / verified
- Source URLs and license notes:

## Checklist

- [ ] Profile is in the correct `devices/` category.
- [ ] USB IDs are observed or clearly attributed to a public source.
- [ ] Shared IDs are labelled as family matches or handled without ambiguity.
- [ ] Identification confidence is not confused with protocol support.
- [ ] Manufacturer claims are distinguished from tested Peripheral Hub operations.
- [ ] No serial numbers, full device instance IDs, personal paths, audio or keystrokes are included.
- [ ] No unreviewed raw USB/HID commands or executable scripts are included.
- [ ] Third-party code and data licenses have been checked.
- [ ] `npm run validate:catalog` passes.
- [ ] `npm run build` passes.

## Hardware testing

For a protocol adapter, list exact hardware revision, mode, test steps, expected result, observed result and recovery procedure. A profile-only pull request may keep `protocol.status` as `unverified`.
