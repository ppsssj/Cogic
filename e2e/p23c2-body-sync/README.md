# WebGL group body size after an interrupted transition (end to end)

Drives the built extension in a real VS Code (real WebGL) on the fixture of `e2e/aggregate-inspector`.
An animated level switch (File / Folder / Symbol, 240 ms) is replaced 40, 90 or 150 ms later by a
non-animated update (a filter chip). Once it has settled, for every group the run compares:

- the Graphics `bodySize` (what the body was last painted at) with the node's size;
- the painted `getLocalBounds()` with the node's box (3 px per side allowed for the stroke);
- every child's displayed box with its parent's painted body.

Before P23-C.2 the body stayed at its mid-transition size (the display key has no height), so groups
were too small and children overhung them. The run needs the E2E observability session
(`COGIC_E2E_OBSERVABILITY=1`, set by the script): `window.__cogicWebglDebug.bodies()` is not exposed in a normal session.

```
npm run build:all
npm install --no-save playwright-core
set VSCODE_EXE=<path to Code.exe>
node e2e/p23c2-body-sync/run.mjs [--quick] [output-folder]
```

`--quick` uses one delay (90 ms). A new output folder per run; at least 2200 MiB free (`COGIC_E2E_MIN_FREE_MIB` lowers the check). The result is
`result.json`; the exit code is 1 on any failure. No recordings are written.
