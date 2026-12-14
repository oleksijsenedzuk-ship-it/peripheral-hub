# Device profile guide

1. Copy the closest profile template into `devices/<category>/`.
2. Record the exact product name and hardware/firmware revision.
3. Obtain VID/PID and interface number using a descriptor-only scan.
4. Add IDs only after independently confirming them on the target device.
5. Keep `protocol.status` as `template` or `unverified` until a reviewed adapter passes physical tests.
6. Describe capabilities as user-facing metadata. Packet construction and USB writes belong in Rust adapters.

Never add serial numbers, personal paths, captures containing unrelated device data, or unreviewed raw packet sequences to public profiles.
