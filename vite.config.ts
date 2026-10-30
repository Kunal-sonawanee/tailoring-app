import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import pkg from "./package.json" with { type: "json" };

export default defineConfig({
  plugins: [react(), tailwindcss(), cloudflare()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  // Inline (empty) PostCSS config: stops Vite from picking up a postcss.config in a parent folder.
  // Tailwind runs through @tailwindcss/vite instead.
  css: { postcss: {} },
  server: { host: true },
});
