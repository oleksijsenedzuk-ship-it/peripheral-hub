# Contributing

Thanks for helping expand Peripheral Hub.

## Before adding a device

1. Capture the exact manufacturer, product name, hardware revision, VID, PID, HID usage page, usage, and interface number.
2. Note the connection mode (USB cable, 2.4 GHz receiver, Bluetooth). These may expose different interfaces.
3. Add a profile under the matching `devices/` category and validate it against `schemas/device.schema.json`.
4. Keep protocol status as `unverified` until the behavior is confirmed on physical hardware.
5. Put hardware-dependent logic in a dedicated Rust adapter, not in frontend code or arbitrary JSON scripts.
6. Add fixtures and tests for parsing and packet construction. Never include a real device serial number in commits or captures.

## Safety requirements

- Do not send write reports during discovery.
- Do not probe arbitrary VID/PID pairs with guessed packets.
- Bound report lengths and numeric values.
- Require explicit user action before changing device settings.
- Document firmware and hardware revisions tested.
- Respect the licenses of upstream projects and protocol implementations.

## Pull requests

Include the capture method, tested hardware revision, before/after behavior, and whether settings persist after unplugging/reconnecting.
