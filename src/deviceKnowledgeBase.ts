/// <reference types="vite/client" />

import type { DeviceCartridge, DeviceUsbMatch, HidDevice } from "./types";

/**
 * Device profiles are declarative JSON files. Vite discovers every cartridge
 * under /devices at build time, so adding a model does not require editing
 * the scanner or this registry.
 *
 * Cartridges never execute code. A profile can identify hardware, but only a
 * reviewed Rust adapter may communicate with a device.
 */
const modules = import.meta.glob<DeviceCartridge>("../devices/**/*.json", {
  eager: true,
  import: "default",
});

export const DEVICE_CARTRIDGES = Object.values(modules).sort((a, b) =>
  a.id.localeCompare(b.id),
);

export type DeviceCartridgeMatch = {
  cartridge: DeviceCartridge;
  usbMatch: DeviceUsbMatch;
};

function normalizeUsbId(value: string | number): string {
  const raw = typeof value === "number" ? value.toString(16) : value.replace(/^0x/i, "");
  return raw.padStart(4, "0").toUpperCase();
}

export function matchDeviceCartridge(device: HidDevice): DeviceCartridgeMatch | null {
  const vid = normalizeUsbId(device.vendor_id);
  const pid = normalizeUsbId(device.product_id);

  for (const cartridge of DEVICE_CARTRIDGES) {
    for (const usbMatch of cartridge.match.usb_ids) {
      if (normalizeUsbId(usbMatch.vid) !== vid || normalizeUsbId(usbMatch.pid) !== pid) {
        continue;
      }

      if (usbMatch.interface_number !== undefined && usbMatch.interface_number !== device.interface_number) {
        continue;
      }
      if (usbMatch.usage_page !== undefined &&
          Number.parseInt(usbMatch.usage_page, 16) !== device.usage_page) {
        continue;
      }
      if (usbMatch.usage !== undefined &&
          Number.parseInt(usbMatch.usage, 16) !== device.usage) {
        continue;
      }

      return { cartridge, usbMatch };
    }
  }

  return null;
}
