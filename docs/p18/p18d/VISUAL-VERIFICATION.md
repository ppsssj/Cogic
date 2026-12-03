# P18-D — visual verification

Screenshots are on the desktop in `Cogic-Edge-System/P18-D/screenshots/`:
- `before/` is the #97 VSIX;
- `after/` is the P18-D VSIX.

Both use the same isolated profile, the same window, the Fit command and the same levels. File names:

| file | what it shows |
|---|---|
| `<graph>-<level>-<mode>.png` | fit to view (canonical or refined) |
| `<graph>-<level>-<mode>-zoom.png` | three wheel steps in, at the canvas centre (badge-level detail) |
| `<graph>-file-<mode>-focus.png` | Edge Focus on the collapsed file with the most relations |

Graphs: demo-d2 (small), hono, query, typeorm EntityManager, vite (large); synthetic-650 and excalidraw appear only in
`after/`.

## What to look for

| situation | before (#97) | after (P18-D) |
|---|---|---|
| **Refined routing** (`*-refined*.png`) | badges at the canonical midpoint, often far from the drawn refined line (measured up to 1,891 px live, vite File) | every badge on its drawn line |
| **Same-pair mixed kinds** (calls + dataflow between two files) | badges stacked on one midpoint; the dataflow one lifted 26 px; declutter often hides one | at different points along their routes, usually both visible |
| **Badges over cards and headers** | frequent on File and Folder (live: 910 node collisions over the views) | rare (182) |
| **Dense aggregation** (vite File / Folder, synthetic-650) | piles of overlapping badges, many hidden (1,346 simulated) | spread along the routes; 171 hidden |
| **Zoom / pan** | — | positions identical after zoom in / out and a pan (live check in every view) |
| **Edge Focus** | focus text in the badge; badge may sit on a card | same text, on the route |

## Limits of this verification

- **Geometry is not usability.** Fewer collisions and overlaps, and badges on their lines, are measured. Whether
  relations are easier to read is for the reviewer to judge from these screenshots on real graphs.
- **Trace / Runtime Debug.** Not screenshotted:
  - the label rules are unchanged there;
  - the trace E2E (`trace-steps`) passes 20 / 20;
  - Runtime Debug was not re-run in P18-D (no label change on that path).
- **Interactive React Flow** (the compatibility renderer) places labelled siblings per node pair, not state-wide (see
  LABEL-POLICY.md). Its badges also keep a screen-size floor when zoomed out (`1/zoom`), unlike WebGL's world-space
  badges. That difference is unchanged and is listed in the REPORT.
