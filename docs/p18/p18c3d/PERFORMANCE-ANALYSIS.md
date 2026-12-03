# P18-C3D — performance

Lab: Node on the full headless graph, on the same machine as C3C. Raw data: `raw/orient-*.json` (`decideMs`, `drawMs`,
`R3q.routeMs`).

## Orientation decision (cheap estimate)

| graph | edges | O1 decide ms | O3m decide ms | canonical routes with orientation (draw) ms |
|---|---|---|---|---|
| fixture | 77 | 1.3 | 1.4 | 1–2 |
| demo-d2 | 64 | 0.6 | 1.6 | 1 |
| hono | 659 | 3.0 | 7.0 | 8 |
| query | 912 | 2.9 | 20.3 | 14 |
| synthetic-650 | 1,266 | 4.9 | 20.3 | 12–14 |
| typeorm-em | 503 | 2.9 | 13.5 | 9–10 |
| typeorm-select-qb | 755 | 2.0 | 9.9 | 15–18 |
| excalidraw-scene | 626 | 3.8 | 15.4 | 8–9 |
| vite | 4,752 | 15.5 | 53.6 | 52–69 |

- **The cheap decision costs 0.6–54 ms per state.** It is O(units × candidates × degree), with at most 3 sweeps.
- **It is cheap enough for a product state change:** it runs once per layout state, never on zoom or pan. On vite,
  O3m (54 ms) would need to be split into idle slices like the C3C batch; O1 (16 ms) nearly fits one slice.
- **Memory:** maps of switched units only (≤ 115 entries on vite).

## O4 (route-aware verification)

| graph | candidates tried | kept | O4 time |
|---|---|---|---|
| anchor | 10 | 3 | 0.3 s |
| demo-d2 | 9 | 7 | 0.5 s |
| fixture | 18 | 7 | 2.1 s |
| excalidraw-history (holdout) | 21 | 9 | 39 s |
| hono | 37 | 7 | 63 s |
| datefns | 49 | 12 | 102 s |
| synthetic-650 | 18 | 10 | 181 s (time limit) |
| query | 24 | 7 | 187 s (time limit) |
| typeorm-em | 27 | 9 | 186 s (time limit) |
| typeorm-select-qb | 29 | 14 | 186 s (time limit) |
| excalidraw-scene | 25 | 5 | 181 s (time limit) |
| **vite** | **2** | **0** | **234 s** (limit; **O0 kept**) |

- The lab's O4 re-draws and re-measures the **whole graph per candidate** (1–10 s on the large graphs). That is why it
  hits its 180 s limit after 18–37 candidates.
- **The fallback works as specified.** On vite nothing was verified within budget, so the state stayed at O0.
- **As built, O4 is not product-viable.** A product version would need the incremental evaluation of C3B:
  - redraw only the relations of the switched unit and of its port neighbours;
  - update the crossing grid and the overlap lines for those relations only;
  - use per-edge obstacle hits.

  C3B measured about 250 ms per candidate on hono with that structure. That would still be seconds per state for
  20–40 candidates, so it would have to run as an idle job with a single swap, as the refiner does.

## Effect on refined routing cost

`R3q.routeMs` for O0 vs O4 orientation is within noise (fixture 66 → 40 ms, query 1,559 → 1,891 ms, synthetic-650
3,295 → 3,333 ms). Orientation does not make the refiner cheaper or dearer in any consistent way.
