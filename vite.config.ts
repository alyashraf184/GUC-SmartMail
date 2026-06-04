import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        index: resolve(__dirname, "index.html"),
        panel: resolve(__dirname, "panel.html")
      }
    }
  },
  server: {
    https: false,
    host: "127.0.0.1",
    port: 3000
  }
});
