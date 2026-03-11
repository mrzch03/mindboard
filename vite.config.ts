import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "path";

export default defineConfig({
  root: "ui",
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": resolve(__dirname, "ui"),
    },
  },
  build: {
    outDir: resolve(__dirname, "dist-ui"),
    emptyOutDir: true,
  },
  server: {
    port: 5173,
  },
});
