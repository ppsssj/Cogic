# P23-C.0 showcase recording

Recorded from the development build at `d487e56fdc2ea1bed39887a76fad5b4711ff3d1e` in an isolated VS Code
1.149.0 Extension Development Host using `docs/demo-workspace`. The existing P17-DOCS-R2 CDP screencast,
pointer track and FFV1/GIF encoding workflow was reused. Mouse moves, drags, wheel and keyboard events were sent
through Playwright. The Runtime and Compare recordings use a real Node debug session and DAP stops.

| Asset | Duration | Size | Frames / average fps | Maximum frame interval | File size |
|---|---:|---|---:|---:|---:|
| `cogic-demo-p23.gif` | 43.92 s | 1280 × 740 | 1054 / 24.0 | 50 ms | 25,172,419 B |
| `graph-debugger-static.gif` | 17.42 s | 1280 × 740 | 418 / 24.0 | 50 ms | 1,296,602 B |
| `graph-debugger-runtime.gif` | 28.58 s | 1280 × 740 | 686 / 24.0 | 50 ms | 3,320,661 B |
| `graph-debugger-compare.gif` | 10.08 s | 1280 × 740 | 242 / 24.0 | 50 ms | 518,654 B |
| `architecture-health.gif` | 12.12 s | 1280 × 740 | 291 / 24.0 | 50 ms | 2,417,616 B |
| `semantic-zoom-p23.gif` | 9.00 s | 1280 × 740 | 216 / 24.0 | 50 ms | 4,432,081 B |
| `multi-focus-p23.gif` | 7.00 s | 1280 × 740 | 168 / 24.0 | 50 ms | 4,132,165 B |

The two section clips are trims of the main capture. Screencast frames arrive on compositor changes rather than at
a guaranteed constant rate: the encoder builds a 30 fps master by holding the most recent actual frame and rendering
the recorded pointer track, then creates the 24 fps GIF. This is not evidence that every source second contained
30 distinct frames. All seven GIFs were played in an isolated headless Chromium instance and sampled during playback;
Pillow frame timings were checked, and representative frames were inspected.

New screenshots: `inspector-p23.png`, `param-flow-p23.png`, `diagnostics-p23.png`, `export-menu-p23.png`. The existing
logo and theme-export comparison remain in the README. Historical screenshots, GIFs and research records are retained.
The previous recovery GIF and large-graph screenshot show the earlier toolbar, so they are no longer embedded in the
current README; no new recovery fault was staged. The previous Trace asset is retained as historical material and is not
linked from the current README.

Runtime capture: `checkout` → `addTax`, with one actual step into `calculateSubtotal`, three recorded stack samples,
and a paused frame with the `items` variable. The opening endpoint selection is an edit from an earlier take; the
following observation is from the later real session. Compare uses a separate real observation of the same endpoints: it
displayed one Static + Runtime relation and three uncertain observations; Static Only and Runtime Only were zero.
No observations or graph results were injected. Follow was toggled and Return was clicked, but an independent
camera-position assertion was not made.

Observed quality limitations: in the narrow right-hand Inspector, the Runtime Frame value column can extend beyond the
visible panel and requires horizontal scrolling. During parts of the main zoom/pan recording, graph elements extend
beyond the canvas; the Inspector remains readable. These are recorded observations, not product changes made for the
demo. Source frames, manifests, masters and temporary scripts were kept under `C:/temp/cogic-p23-*` on the recording
machine and are not part of the repository.
