# P18-C2A layout lab (research only — not product code)

The lab compares layout candidates using the product's own layout, anchor, routing and metrics code. Candidates change
only the order inside real containers. The product files are imported read-only; nothing here is bundled into the
extension.

## Regenerate

```sh
npm run compile                     # out/analyzer for make-graphs
node docs/p18/layout-lab/make-graphs.mjs           # graphs/*.json (needs the hono / vite checkouts named inside)
```

Then bundle with the webview's esbuild, run from `docs/p18/layout-lab`:

```sh
ESB=../../../webview-ui/node_modules/.bin/esbuild
NODE_PATH=../../../webview-ui/node_modules $ESB src/run.ts --bundle --platform=node --format=esm --outfile=build/run.mjs
node --max-old-space-size=3072 build/run.mjs [graph ...]   # raw/<graph>.json
# same for src/stability.ts, src/ablation.ts
NODE_PATH=../../../webview-ui/node_modules $ESB src/playground.ts --bundle --platform=browser --format=iife --outfile=playground/playground.js
```

Then build `playground/data.js` from `graphs/*.json` (`window.__GRAPHS__ = {name: file}`) and open
`playground/index.html`.

Results and the reports are in `docs/p18/p18c2a/`.
