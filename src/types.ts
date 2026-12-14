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
