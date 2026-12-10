import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";

// The version comes from the extension's own package.json, so it is never duplicated.
const cogicVersion: string = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

export default defineConfig({
  plugins: [react()],
  define: { __COGIC_VERSION__: JSON.stringify(cogicVersion) },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: true,
    // P16-D: the WebGL renderer (PixiJS) and the export library are separate chunks loaded with import().
    // Chunk specifiers are relative to the importing chunk (import.meta.url), so they resolve to the webview
    // resource URI without a <base> element or the "/assets" rewrite in html.ts. Vite's modulepreload links
    // and preload helper would use absolute "/assets" URLs and carry no nonce, so they are off, and CSS stays
    // in the one stylesheet html.ts already rewrites. No CDN, no new script source. Note: the built
    // index.html carries no CSP <meta> today (html.ts only rewrites one if present); if one is added, a
    // dynamic import from the nonce'd entry module inherits its nonce, but verify in VS Code.
    modulePreload: false,
    cssCodeSplit: false,
  },
});
