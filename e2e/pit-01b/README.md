# PIT-01B integration harness

| File | What it checks |
| --- | --- |
| `dap.test.js` | PRL-D2 observation boundary and PRL-C1 event order with the real JavaScript debug adapter |
| `dispose.test.js` | PRL-D1: work still pending when a real webview panel is disposed |
| `product.mjs` | Real product on a small fixture: render, close and reopen, host log errors |
| `export-probe.mjs` | The same, plus each export through the save dialog |

The `*.test.js` files are not part of `npm test`. Run them after `npm run build:all`:

```
cp e2e/pit-01b/dap.test.js out/test/pit01bDap.test.js
COGIC_TEST_FILES='["out/test/pit01bDap.test.js"]' node scripts/run-vscode-tests.mjs
```

`*.mjs`: `VSCODE_EXE=... PLAYWRIGHT_CORE=... RENDERER=webgl|reactflow node e2e/pit-01b/product.mjs <new-output-dir>`.
Use a VS Code install outside this repository. A binary under `.vscode-test/` makes the analyzer pick up this repository's `@types`.
`COGIC_PIT_EVIDENCE=<file>` appends observed events as JSON lines.
