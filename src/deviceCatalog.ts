import type { Category, HidDevice } from "./types";

export type CatalogItem = HidDevice & {
  displayName: string;
  manufacturerName: string;
  category: Category;
  support: "detected" | "unknown";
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

export function toCatalogItem(device: HidDevice): CatalogItem {
  const manufacturerName = device.manufacturer?.trim() || "Неизвестный производитель";
  const productName = device.product?.trim();
  return {
    ...device,
    displayName: productName || `${manufacturerName} HID device`,
    manufacturerName,
    category: classify(device),
    support: "detected",
  };
}
