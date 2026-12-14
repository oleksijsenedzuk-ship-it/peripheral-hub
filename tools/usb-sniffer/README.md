# USB Sniffer (planned)

The capture tool is not implemented in this MVP. Planned pipeline:

1. Import a user-provided USBPcap/Wireshark capture.
2. Filter to a selected USB address/interface.
3. Compare captures for one controlled setting change at a time.
4. Highlight changed bytes and report boundaries.
5. Export an analysis document and a **draft** profile.

The analyzer must not automatically replay captured traffic. Replay requires manual review, bounded reports, a known target device, and a user confirmation step.
