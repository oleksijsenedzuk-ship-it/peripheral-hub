import type { Category, HidDevice } from "./types";

export type CatalogItem = HidDevice & {
  displayName: string;
  manufacturerName: string;
  category: Category;
  /** A useful USB name or catalog match is not proof that its control protocol is supported. */
  support: "identified" | "unknown";
  interfaceNumbers: number[];
  interfaceCount: number;
  identityKey: string;
};

type KnownUsbDevice = {
  displayName: string;
  manufacturerName: string;
  category: Category;
};

/**
 * Device identities confirmed from the isolated USB inventory for this project.
 * 03F0:028C is also listed by community QuadCast RGB tools as a supported
 * HP-branded QuadCast-family ID. This is identification only, not a protocol
 * implementation or a claim that writes have been hardware-tested.
 */
const KNOWN_USB_DEVICES: Record<string, KnownUsbDevice> = {
  "03F0:028C": {
    displayName: "HyperX QuadCast S — HID / RGB interface",
    manufacturerName: "HyperX",
    category: "microphone",
  },
  "03F0:0294": {
    displayName: "HyperX QuadCast S — audio / HID interface",
    manufacturerName: "HyperX",
    category: "microphone",
  },
  "0C45:8508": {
    displayName: "SPC Gear GK540 Magna Kailh Red RGB (SPG021)",
    manufacturerName: "SPC Gear",
    category: "keyboard",
  },
  "1D57:212C": {
    displayName: "Attack Shark-compatible mouse — wired interface",
    manufacturerName: "Attack Shark family",
    category: "mouse",
  },
  "1D57:FA60": {
    displayName: "Attack Shark 2.4 GHz receiver — shared family ID",
    manufacturerName: "Attack Shark family",
    category: "mouse",
  },
};

function usbId(device: HidDevice): string {
  return `${device.vendor_id.toString(16).padStart(4, "0")}${device.product_id.toString(16).padStart(4, "0")}`.toUpperCase()
    .replace(/^([0-9A-F]{4})([0-9A-F]{4})$/, "$1:$2");
}

function classify(device: HidDevice): Category {
  const text = `${device.manufacturer ?? ""} ${device.product ?? ""}`.toLowerCase();
  if (/quadcast|microphone|mic\b/.test(text)) return "microphone";
  if (/keyboard|keypad|spc gear/.test(text)) return "keyboard";
  if (/mouse|attack shark|logitech|razer|steelseries/.test(text)) return "mouse";
  return "other";
}

function hasUsefulName(value: string | null): boolean {
  const text = value?.trim().toLowerCase() ?? "";
  if (!text) return false;
  return !/^(unknown|none|hid device|usb device|usb input device|hid-compliant device|generic hid)$/i.test(text);
}

/**
 * Merge repeated HID collections with identical USB descriptors into one card.
 * Known composite devices are grouped by VID/PID so their differing collection
 * strings do not create duplicate cards. Distinguishing two identical physical
 * units will require serial/parent USB-path support later.
 */
export function toCatalogItems(devices: HidDevice[]): CatalogItem[] {
  const groups = new Map<string, CatalogItem>();

  for (const device of devices) {
    const knownDevice = KNOWN_USB_DEVICES[usbId(device)];
    const manufacturerName = knownDevice?.manufacturerName
      ?? device.manufacturer?.trim()
      ?? "Неизвестный производитель";
    const productName = device.product?.trim();
    const identityKey = knownDevice
      ? `${usbId(device)}:catalog`
      : [
          device.vendor_id,
          device.product_id,
          (device.manufacturer ?? "").trim().toLowerCase(),
          (device.product ?? "").trim().toLowerCase(),
        ].join(":");
    const existing = groups.get(identityKey);

    if (existing) {
      if (!existing.interfaceNumbers.includes(device.interface_number)) {
        existing.interfaceNumbers.push(device.interface_number);
        existing.interfaceNumbers.sort((a, b) => a - b);
        existing.interfaceCount = existing.interfaceNumbers.length;
      }
      continue;
    }

    groups.set(identityKey, {
      ...device,
      displayName: knownDevice?.displayName || productName || `${manufacturerName} HID device`,
      manufacturerName,
      category: knownDevice?.category ?? classify(device),
      support: knownDevice || hasUsefulName(device.manufacturer) || hasUsefulName(device.product) ? "identified" : "unknown",
      interfaceNumbers: [device.interface_number],
      interfaceCount: 1,
      identityKey,
    });
  }

  return [...groups.values()].sort((a, b) =>
    Number(b.support === "identified") - Number(a.support === "identified")
    || a.manufacturerName.localeCompare(b.manufacturerName)
    || a.displayName.localeCompare(b.displayName)
  );
}
