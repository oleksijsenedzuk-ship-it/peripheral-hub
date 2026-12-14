export type HidDevice = {
  vendor_id: number;
  product_id: number;
  manufacturer: string | null;
  product: string | null;
  usage_page: number | null;
  usage: number | null;
  interface_number: number;
};

export type Category = "all" | "mouse" | "keyboard" | "microphone" | "headset" | "wheel" | "other";

export type DeviceIdentityStatus = "sample_confirmed" | "family_match" | "candidate";
export type DeviceProtocolStatus = "template" | "unverified" | "verified";

export type DeviceUsbMatch = {
  vid: string;
  pid: string;
  interface_number?: number;
  usage_page?: string;
  usage?: string;
  role?: string;
};

export type DeviceCartridge = {
  schema_version: 1;
  id: string;
  manufacturer: string;
  model: string;
  category: Exclude<Category, "all">;
  assets?: {
    thumbnail?: string;
    hero?: string;
  };
  identification: {
    status: DeviceIdentityStatus;
    notes: string;
  };
  match: {
    transport: "usb_hid" | "usb_vendor" | "bluetooth_hid";
    usb_ids: DeviceUsbMatch[];
  };
  protocol: {
    status: DeviceProtocolStatus;
    adapter: string | null;
    tested_hardware_revisions: string[];
    notes: string;
    sources: string[];
  };
  capabilities: Array<{
    id: string;
    type: "dpi" | "polling_rate" | "debounce" | "rgb_zones" | "key_bindings" | "macros" | "audio" | "wheel";
    label: string;
    persistent: boolean;
    metadata?: Record<string, unknown>;
  }>;
};
