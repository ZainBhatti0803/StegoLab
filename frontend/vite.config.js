import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // During development, any request to /api/... is forwarded to the Flask
    // server. The browser thinks everything comes from one address, so the
    // frontend code can simply call fetch("/api/hide").
    proxy: {
      "/api": "http://127.0.0.1:5000",
    },
  },
});
