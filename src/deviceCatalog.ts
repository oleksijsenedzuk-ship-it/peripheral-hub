import { matchDeviceCartridge } from "./deviceKnowledgeBase";
import type { Category, DeviceCartridge, DeviceUsbMatch, HidDevice } from "./types";

export type CatalogItem = HidDevice & {
  displayName: string;
  manufacturerName: string;
  category: Category;
  /** A useful Windows name or catalog match is not proof of protocol support. */
  support: "identified" | "unknown";
  interfaceNumbers: number[];
  interfaceCount: number;
  /** Distinct HID collections retained so a control adapter can select the exact interface. */
  interfaces: HidDevice[];
  identityKey: string;
  cartridge: DeviceCartridge | null;
  matchedUsbId: DeviceUsbMatch | null;
};

function usbId(device: HidDevice): string {
  return `${device.vendor_id.toString(16).padStart(4, "0")}${device.product_id.toString(16).padStart(4, "0")}`
    .toUpperCase()
    .replace(/^([0-9A-F]{4})([0-9A-F]{4})$/, "$1:$2");
}

function classify(device: HidDevice): Category {
  const text = `${device.manufacturer ?? ""} ${device.product ?? ""}`.toLowerCase();
  if (/quadcast|microphone|mic\b/.test(text)) return "microphone";
  if (/keyboard|keypad|spc gear/.test(text)) return "keyboard";
  if (/mouse|attack shark|logitech|razer|steelseries/.test(text)) return "mouse";
  return "other";
}

function categoryLabel(category: Category): string {
  switch (category) {
    case "mouse": return "мышь";
    case "keyboard": return "клавиатура";
    case "microphone": return "микрофон";
    case "headset": return "гарнитура";
    case "wheel": return "руль";
    default: return "устройство";
  }
}

function hasUsefulName(value: string | null): boolean {
  const text = value?.trim().toLowerCase() ?? "";
  if (!text) return false;
  return !/^(unknown|none|hid device|usb device|usb input device|hid-compliant device|generic hid)$/i.test(text);
}

/**
 * Merge repeated HID collections with identical USB descriptors into one card.
 * Different PIDs from one physical device remain separate until the Rust layer
 * provides trustworthy parent-USB topology. Family-level IDs stay labelled
 * as family matches instead of being presented as exact model identification.
 */
export function toCatalogItems(devices: HidDevice[]): CatalogItem[] {
  const groups = new Map<string, CatalogItem>();

  for (const device of devices) {
    const matched = matchDeviceCartridge(device);
    const cartridge = matched?.cartridge ?? null;
    const manufacturerName = cartridge?.manufacturer
      ?? device.manufacturer?.trim()
      ?? "Неизвестный производитель";
    const productName = device.product?.trim();
    const isFamilyMatch = cartridge?.identification.status === "family_match";
    const displayName = cartridge
      ? isFamilyMatch
        ? `${cartridge.manufacturer} — ${categoryLabel(cartridge.category)} (семейство)`
        : `${cartridge.manufacturer} ${cartridge.model}`
      : productName || `${manufacturerName} HID device`;
    const identityKey = cartridge
      ? `${cartridge.id}:${usbId(device)}`
      : [
          device.vendor_id,
          device.product_id,
          (device.manufacturer ?? "").trim().toLowerCase(),
          (device.product ?? "").trim().toLowerCase(),
        ].join(":");
    const existing = groups.get(identityKey);

    if (existing) {
      const knownCollection = existing.interfaces.some((candidate) =>
        candidate.interface_number === device.interface_number
        && candidate.usage_page === device.usage_page
        && candidate.usage === device.usage
      );
      if (!knownCollection) {
        existing.interfaces.push(device);
        existing.interfaces.sort((a, b) =>
          a.interface_number - b.interface_number
          || (a.usage_page ?? -1) - (b.usage_page ?? -1)
          || (a.usage ?? -1) - (b.usage ?? -1)
        );
      }
      if (!existing.interfaceNumbers.includes(device.interface_number)) {
        existing.interfaceNumbers.push(device.interface_number);
        existing.interfaceNumbers.sort((a, b) => a - b);
        existing.interfaceCount = existing.interfaceNumbers.length;
      }
      continue;
    }

    groups.set(identityKey, {
      ...device,
      displayName,
      manufacturerName,
      category: cartridge?.category ?? classify(device),
      support: cartridge || hasUsefulName(device.manufacturer) || hasUsefulName(device.product)
        ? "identified"
        : "unknown",
      interfaceNumbers: [device.interface_number],
      interfaceCount: 1,
      interfaces: [device],
      identityKey,
      cartridge,
      matchedUsbId: matched?.usbMatch ?? null,
    });
  }

  return [...groups.values()].sort((a, b) =>
    Number(b.support === "identified") - Number(a.support === "identified")
    || a.manufacturerName.localeCompare(b.manufacturerName)
    || a.displayName.localeCompare(b.displayName)
  );
}

export function deviceIdentityLabel(item: CatalogItem): string {
  switch (item.cartridge?.identification.status) {
    case "sample_confirmed": return "Модель сопоставлена на тестовом экземпляре";
    case "family_match": return "Совпадение семейства, не точной модели";
    case "candidate": return "Предварительное совпадение";
    default: return item.support === "identified"
      ? "Название получено от Windows"
      : "Модель не определена";
  }
}

export function deviceProtocolLabel(item: CatalogItem): string {
  switch (item.cartridge?.protocol.status) {
    case "verified": return "Протокол проверен";
    case "unverified": return "Протокол не проверен";
    case "template": return "Только шаблон";
    default: return "Профиль управления отсутствует";
  }
}

/** Stable key for choosing one exact HID collection on a composite device. */
export function hidInterfaceKey(device: HidDevice): string {
  return `${device.interface_number}:${device.usage_page ?? "none"}:${device.usage ?? "none"}`;
}
