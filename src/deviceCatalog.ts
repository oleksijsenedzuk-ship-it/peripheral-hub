import type { Category, HidDevice } from "./types";

export type CatalogItem = HidDevice & {
  displayName: string;
  manufacturerName: string;
  category: Category;
  /** A useful USB name is not proof that the configuration protocol is supported. */
  support: "identified" | "unknown";
  interfaceNumbers: number[];
  interfaceCount: number;
  identityKey: string;
};

function classify(device: HidDevice): Category {
  const text = `${device.manufacturer ?? ""} ${device.product ?? ""}`.toLowerCase();
  if (/quadcast|microphone|mic\b/.test(text)) return "microphone";
  if (/keyboard|keypad|spc gear/.test(text)) return "keyboard";
  if (/mouse|attack shark|logitech|razer|steelseries/.test(text)) return "mouse";
  if (/headset|headphone|audio|hyperx/.test(text)) return "headset";
  if (/wheel|racing|thrustmaster|fanatec|logitech g29/.test(text)) return "wheel";
  return "other";
}

function hasUsefulName(value: string | null): boolean {
  const text = value?.trim().toLowerCase() ?? "";
  if (!text) return false;
  return !/^(unknown|none|hid device|usb device|usb input device|hid-compliant device|generic hid)$/i.test(text);
}

/**
 * Merge repeated HID collections with identical USB descriptors into one card.
 * Interface numbers are preserved in the details panel. Distinguishing two
 * identical physical units will require serial/parent USB-path support later.
 */
export function toCatalogItems(devices: HidDevice[]): CatalogItem[] {
  const groups = new Map<string, CatalogItem>();

  for (const device of devices) {
    const manufacturerName = device.manufacturer?.trim() || "Неизвестный производитель";
    const productName = device.product?.trim();
    const identityKey = [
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
      displayName: productName || `${manufacturerName} HID device`,
      manufacturerName,
      category: classify(device),
      support: hasUsefulName(device.manufacturer) || hasUsefulName(device.product) ? "identified" : "unknown",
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
