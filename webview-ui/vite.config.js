import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
    plugins: [react()],
    build: {
        outDir: "dist",
        emptyOutDir: true,
        sourcemap: true,
        // P16: keep one bundle (see vite.config.ts).
        rollupOptions: { output: { inlineDynamicImports: true } },
    },
});
//# sourceMappingURL=vite.config.js.map