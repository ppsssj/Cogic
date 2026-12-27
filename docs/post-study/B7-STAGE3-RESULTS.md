# B7 Stage 3 regression record (D2, HEAD e5200b6)

Scripts: `e2e/b7-adaptive/stage3-*.mjs` (Playwright-Electron, demo workspace, Depth 3, `adaptiveParams {"fixedGeometry":"d2"}`). Each check is judged PASS/FAIL against an expected value stated in its name.
UI actions use element locators; GitHub / Copilot / account UI is disabled in the settings and never touched. The native Save dialog is answered by the harness (the same seam as `e2e/export-viewport`).

## Results

| Area | Check | Result |
|---|---|---|
| Camera | Fit Graph (graph inside the pane, File layer), Alt zoom out/in (layer held), Fit again (same zoom +-2 %), manual Symbol fixed under zoom-out, Auto return follows zoom, one zoom-in step, Auto Fit, Pan (exact delta, zoom/layer unchanged), camera anchor of a clicked Symbol (centred, >=1.2, Detail) | 11/11 PASS |
| Navigation | Inspector selection, Open source (shipping.ts, range 9:1-11:2 selected), Focus bar / Inspector / Detail agree, search + Enter (drawn Symbol: camera centres it, zoom unchanged, nothing selected; Symbol in a hidden group: camera goes to its group, group stays hidden), Root Select, root banner, Clear Root, filters (All/Function/Class/File/Interface/Variable), filter + Show, Depth 0..3 (2, 15, 17, 18 Symbols), Generate again (no stale Focus) | 13/13 PASS |
| Architecture Health | overview (13 units = 13 file groups), SELECTED UNIT for a Focused Symbol, metric switches, Exit restores a consistent D2 state, two units under a Multi-Focus | PASS |
| Graph Debugger | opens, Pick Start / Pick End on shown Symbols, shown groups unchanged, Reset/Exit leaves nothing behind | PASS |
| Graph Export | SVG, JPG, Graph Data (JSON), Analysis Report (HTML); the picture holds exactly the live Symbols; state, Focus, camera unchanged | PASS |
| Integration | Multi-Focus across two groups with export, Architecture Health, filter (Detail returns after All), search; Architecture Health and export while a Hide wipe runs (export waits for the settled scene) | 8/8 PASS |

## Not verified

- Trace Mode: no entry point in this build (`traceMode` is a constant false state; no command or UI). Covered by the unit tests (`traceExit`) only.
- Graph Debugger: Compare, Runtime and path Explore were not run (P20 coverage); only endpoints, status and D2 interplay.
- Analysis Report contents beyond "written" (only HTML presence), JPG pixel content.
- Hono, 650-node, React Flow, AH-LABEL-01, COMP-S3 (excluded by instruction).

## Observations (no defect found; stated for a decision)

1. The Show state of a group is keyed by its path: it survives Generate and Root Select (Focus and selection do not). The specified reset condition is a layer change only.
2. A filter that removes a focused card leaves the Focus bar with its nodes (no Detail is drawn for a filtered-out card; All brings it back).
3. Search + Enter moves the camera only; it never selects or shows (P23-QA-F4 contract).

## Harness errors found and fixed (not product defects)

Clear button label is "Clear focus"; Fit Graph at Auto resets the manual Show state (layer change, by design); a card click moves the camera, so Fit between clicks; a stale Show state made an export look wrong (compared against the live scene instead); a regex lost its backslash in a generator; Clear root / Root Select open the root file as the active editor, so the graph follows that file.
