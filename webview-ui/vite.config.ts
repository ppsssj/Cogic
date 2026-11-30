import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: true,
    // P16-D: the WebGL renderer (PixiJS) and the export library are separate chunks that load with import().
    // A dynamic import from the nonce-carrying entry module inherits its nonce, so the webview CSP stays
    // `script-src 'nonce-…'`. Chunk specifiers are relative to the importing chunk (import.meta.url), so
    // they resolve to the webview resource URI without a <base> element. Vite's <link rel="modulepreload">
    // tags and preload helper would carry no nonce and an absolute "/assets" URL, so they are disabled, and
    // CSS stays in the one stylesheet the extension already rewrites.
    modulePreload: false,
    cssCodeSplit: false,
  },
});
