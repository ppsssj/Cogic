# P23-C media report

Recorded from the current build (HEAD at recording time: 3b7cf4d plus the uncommitted `bodies()` gating) in a maximised
VS Code Extension Development Host (1920x1032, DPR 1), real input through Playwright CDP, real screen capture (ffmpeg
gdigrab, 30 fps master, OS cursor hidden, pointer and click rings drawn from the commanded track). No synthetic UI,
injected state or altered analysis results. Capture tools: `docs/p23/capture-tools/`.

| asset | size | length | GIF fps | file size | notes |
|---|---|---|---|---|---|
| `cogic-demo-p23.gif` | 1440x774 | 39.6 s | 24 | 18.9 MB | Generate, overview, zoom to the class, select `priceCart()`, Inspector (Relations / Param Flow labels), double-click to source, pan to `calculateSubtotal()`, double-click to its source, zoom out, Ctrl+click `applyDiscount()`, zoom out to Folder, back in. Was 25.2 MB |
| `semantic-zoom-p23.gif` | 1440x774 | 9.9 s | 24 | 4.4 MB | cut from the main recording |
| `multi-focus-p23.gif` | 1440x774 | 5.2 s | 24 | 2.1 MB | cut from the main recording |
| `graph-debugger-static.gif` | 1400x1032 | 18.8 s | 24 | 3.5 MB | cropped to the Cogic area; Start `checkoutCart()`, End `addVat()`, candidates, hover preview, Explore paths: two possible paths |
| `graph-debugger-runtime.gif` | 1600x860 | 38.2 s | 24 | 12.4 MB | real Node debug session (breakpoint, F5): Observe Start–End, Waiting for Start, Observing, Step and sample, frame and variables, Follow Execution on, pan away by hand, Return to current frame, Completed (5 stack samples) |
| `graph-debugger-compare.gif` | 1600x860 | 12.0 s | 24 | 2.4 MB | same recording, after Completed: Fit Graph, Compare. 1 Static + Runtime, 2 Static Only, 0 Runtime Only, 5 Uncertain observations |
| `architecture-health.gif` | 1400x1032 | 32.2 s | 24 | 7.1 MB | cropped; Fan-out, Fan-in, File level, Instability, select `checkout.ts`, Cycles (0 units in cycles) |
| `inspector-p23.png`, `param-flow-p23.png` | 1400x1032 | | | 0.1 MB each | from the main scenario, cropped to the Cogic area |
| `diagnostics-p23.png` | 1920x1032 | | | 0.15 MB | TypeScript language features on: squiggles in the editor, badges on the cards, the Inspector's Analysis list |
| `export-menu-p23.png` | 1400x1032 | | | 0.1 MB | |

Not replaced: `export-themes.png` and the older non-`p23` assets (history). `renderer-recovery.gif` is not referenced by
the README and was not re-recorded.

## Differences from the Codex media
Source resolution 1920x1032 instead of 1280x740; real 30 fps capture instead of CDP screencast frames (the screencast at
1920x1032 gave about 18.7 fps with gaps up to 2.2 s); a staged window (one editor, Cogic wide, no README or duplicate
tabs, no sidebar/panel, Debug view and Debug Console not auto-opened by `debug.openDebug` / `debug.internalConsoleOptions`
in the recording profile); the Inspector no longer pushes the target off the canvas (real pan drags); new
`compareDemo.ts` so Compare shows a real difference; Follow Execution and Return to current frame are exercised and the
viewport was checked (before follow [53,46,0.729], after [-159,-57,1.2], panned away [-41,-159,1.2], returned [-159,-57,1.2]).

## Checked
Contact sheets of every GIF (12 frames each, plus single frames at key moments: Compare result, static result, Inspector,
diagnostics, export menu) were opened and viewed. The GIFs were not watched frame by frame in a player.
Group containment on the main scenario: the P23-C.2 harness result applies (0 stale or overhanging frames after settling);
the recorded frames were not measured individually.

## Product observations (not changed)
- After Generate (and after opening Architecture Health) the graph can sit low or off-centre in a wide canvas; the
  recordings press Fit Graph first. In the Architecture and export-menu scenes the first fit is visibly not centred.
- With the Inspector open and a large class card, a member row can end up below the canvas; the scenario pans by hand.
- Diagnostics screenshot: the error-count chip on the canvas overlaps the group title at some zoom levels.
- **Runtime Only** and a definite **Uncertain** candidate did not arise in this run (0 Runtime Only; "5 Uncertain observations" are shown as
  such). They are not staged.
- The Debug view and Debug Console open by default when a session starts and squeeze the graph; this was an environment
  setting, not a product change.
