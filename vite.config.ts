import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
  // cloudflare() runs worker/index.ts inside `vite dev`, with local D1 and R2.
  plugins: [react(), tailwindcss(), cloudflare()],
  // Empty inline PostCSS config: stops Vite picking up a postcss.config in the parent folder.
  css: { postcss: {} },
  server: { host: true },
});
