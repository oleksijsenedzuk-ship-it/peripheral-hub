import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Tauri expects a stable development port and must not silently switch ports.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    host: "127.0.0.1",
    port: 1420,
    strictPort: true,
  },
});
