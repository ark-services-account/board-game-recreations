import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // Build-time sub-path, for example BASE_PATH=/island-hoteliers. Defaults to the site root.
  base: (process.env.BASE_PATH ?? "/").replace(/\/?$/, "/"),
  plugins: [react()],
  server: {
    proxy: {
      "/ws": { target: "http://localhost:8080", ws: true },
    },
  },
  build: { outDir: "dist", sourcemap: false },
});