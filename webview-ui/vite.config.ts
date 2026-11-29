import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: true,
    rollupOptions: {
      // One bundle, as before P16: PixiJS loads its renderer with dynamic import(), and chunk URLs and
      // modulepreload links do not resolve under the webview's base href and nonce-only CSP.
      output: { inlineDynamicImports: true },
    },
  },
});
