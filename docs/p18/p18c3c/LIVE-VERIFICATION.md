# P18-C3C — live verification

**Setup:**
- VSIX `5be594db…`: C3C HEAD, meaning Phase 1, R4-A in `refined`, and drawn header widths;
- profile `C:\dev\p13\p18c3-review`, WebGL;
- 9 graphs × canonical / refined × Symbol / File / Folder.

Each view is measured after its own swap. Raw data: `raw-live/`. Screenshots: desktop `screenshots/live/`.

## Route quality (canonical → C3B refined → C3C refined)

C3B values come from `docs/p18/p18c3b/raw-live`.

**hono's displayed state differs between the two runs** (Symbol 196 vs 198 edges, 55 vs 50 boxes; the analysis
result differed). For hono, compare canonical → C3C refined within this run only. The other 8 graphs show the
identical state in both runs (same edge and box counts, same bounding box).

| graph | view | through-node c → C3B r → C3C r | crossings c → C3B r → C3C r | overlap c → C3B r → C3C r | bends c → C3C r | length c → C3C r |
|---|---|---|---|---|---|---|
| anchor-fixture | symbol | 4 → 4 → 4 | 159 → 170 → 166 | 7,444 → 9,661 → 8,993 | 28 → 46 (+64 %) | 24,959 → 26,389 (+6 %) |
| anchor-fixture | file | 0 → 0 → 0 | 17 → 20 → 20 | 1,567 → 5,015 → 5,015 | 6 → 18 (+200 %) | 7,702 → 8,059 (+5 %) |
| demo-d2 | symbol | 8 → 2 → 2 | 159 → 137 → 139 | 4,381 → 8,081 → 6,504 | 10 → 52 (+420 %) | 26,352 → 28,940 (+10 %) |
| demo-d2 | file | 6 → 2 → 2 | 80 → 68 → 70 | 2,512 → 6,539 → 3,961 | 6 → 40 (+567 %) | 18,264 → 19,993 (+9 %) |
| demo-d1 | symbol | 5 → 1 → 1 | 120 → 116 → 110 | 2,741 → 5,549 → 5,523 | 10 → 46 (+360 %) | 19,578 → 21,392 (+9 %) |
| demo-d1 | file | 3 → 0 → 0 | 47 → 47 → 47 | 2,015 → 4,285 → 2,892 | 4 → 30 (+650 %) | 12,401 → 13,285 (+7 %) |
| hono-context | symbol | 98 → 66 → 71 | 3,253 → 2,815 → 3,064 | 64,239 → 116,197 → 94,119 | 60 → 282 (+370 %) | 231,382 → 244,325 (+6 %) |
| hono-context | file | 15 → 1 → 3 | 429 → 144 → 319 | 16,001 → 17,462 → 40,387 | 14 → 160 (+1043 %) | 55,400 → 63,186 (+14 %) |
| query-client | symbol | 71 → 31 → 19 | 8,566 → 7,383 → 7,107 | 184,583 → 259,642 → 271,287 | 106 → 545 (+414 %) | 441,661 → 466,252 (+6 %) |
| query-client | file | 27 → 2 → 3 | 1,418 → 872 → 931 | 53,068 → 103,988 → 98,993 | 26 → 252 (+869 %) | 126,751 → 143,931 (+14 %) |
| typeorm-entity-manager | symbol | 0 → 0 → 0 | 15,482 → 15,380 → 15,456 | 347,218 → 373,984 → 381,593 | 124 → 232 (+87 %) | 794,235 → 804,881 (+1 %) |
| typeorm-entity-manager | file | 7 → 1 → 1 | 115 → 105 → 99 | 5,003 → 7,503 → 6,826 | 4 → 34 (+750 %) | 23,249 → 24,831 (+7 %) |
| excalidraw-scene | symbol | 49 → 25 → 24 | 2,591 → 2,245 → 2,236 | 80,341 → 106,348 → 100,494 | 44 → 210 (+377 %) | 218,771 → 232,944 (+6 %) |
| excalidraw-scene | file | 17 → 4 → 4 | 925 → 586 → 584 | 38,033 → 89,565 → 80,745 | 14 → 192 (+1271 %) | 108,853 → 125,722 (+15 %) |
| synthetic-650 | symbol | 9 → 4 → 4 | 1,959 → 1,854 → 1,840 | 71,927 → 88,763 → 88,319 | 58 → 161 (+178 %) | 120,765 → 127,260 (+5 %) |
| synthetic-650 | file | 26 → 13 → 15 | 2,057 → 2,026 → 2,027 | 66,283 → 84,635 → 81,768 | 64 → 144 (+125 %) | 110,425 → 116,094 (+5 %) |
| vite-server | symbol | 562 → 293 → 314 | 97,018 → 83,388 → 85,743 | 1,485,719 → 1,948,269 → 1,879,974 | 146 → 1,446 (+890 %) | 2,647,968 → 2,814,228 (+6 %) |
| vite-server | file | 376 → 171 → 178 | 54,217 → 46,946 → 48,387 | 996,258 → 1,370,682 → 1,304,911 | 68 → 1,114 (+1538 %) | 1,756,832 → 1,871,211 (+7 %) |

**Readings: C3C refined against canonical, same run**
- **Through-node edges:** never higher on any graph or view. At Symbol they fall 28–73 % on the large graphs (hono
  98 → 71, query 71 → 19, vite 562 → 314), and at File by up to 89 % (query 27 → 3). typeorm Symbol stays at 0: the §13 regression does not return.
- **Crossings:** lower on 8 / 9 graphs at Symbol. anchor is +4 % (159 → 166).
- **Costs remain:** overlap +10 … +220 % (anchor File is the highest), bends ×1.6–16, length +1 … +15 %.

**C3C refined against C3B refined** (same state, 8 graphs)
- **Overlap** falls on 6 / 8 at Symbol (demo-d2 −20 %, anchor −7 %, excalidraw −5.5 %, vite −3.5 %); it rises on query
  (+4.5 %) and typeorm (+2 %).
- **Through-node edges:**
  - query falls 31 → 19;
  - vite rises 293 → 314 (+7 %) and synthetic-650 File 13 → 15;
  - the rest are equal.
- **Crossings:**
  - lower on anchor, query, demo-d1, excalidraw, 650 and typeorm File;
  - higher on vite (+2.8 %), typeorm Symbol (+0.5 %) and demo-d2 (+1.5 %).

**What changed between them:** the drawn header widths (narrower header obstacles, so fewer forced detours) and the
R4-A ring spread. The live net effect is a small overlap gain with mixed crossings and through-node edges, consistent
with the lab.

## Timing (refined; canonical for reference)

| graph | long tasks > 50 ms (c / r) | max frame gap ms (c / r) | settle ms r | max slice | max step | max candidate | batch slices | batch wall / work ms | swap frames | swap rebuild ms (max) | swap render submit ms (max) | swap frame ms (max) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| anchor-fixture | 0 / 0 | 12 / 10 | 1459 | 8 | 0.9 | 1.8 | 2 | 26.2 / 9.3 | 1 | 1.8 | 0.1 | 2 |
| demo-d2 | 0 / 0 | 14 / 12 | 1502 | 8.1 | 0.8 | 2.4 | 2 | 28.9 / 11.8 | 1 | 2 | 0.2 | 2.4 |
| demo-d1 | 0 / 0 | 10 / 11 | 1491 | 8.2 | 1.1 | 2.7 | 2 | 30.1 / 13.1 | 1 | 1.9 | 0.2 | 2.4 |
| hono-context | 0 / 0 | 9 / 19 | 1508 | 8.7 | 0.7 | 2.5 | 12 | 276.6 / 89.6 | 1 | 9.6 | 0.3 | 11.5 |
| query-client | 0 / 0 | 26 / 19 | 1493 | 8.7 | 0.9 | 2.4 | 27 | 644.9 / 203.8 | 1 | 11.2 | 0.2 | 11.5 |
| typeorm-entity-manager | 0 / 0 | 21 / 19 | 2547 | 11.9 | 1.3 | 4.3 | 74 | 1819.5 / 581.5 | 1 | 14.3 | 0.3 | 17.2 |
| excalidraw-scene | 0 / 0 | 9 / 17 | 1500 | 9 | 0.7 | 3.4 | 6 | 126 / 39.1 | 1 | 7.2 | 0.1 | 7.4 |
| synthetic-650 | 0 / 0 | 24 / 14 | 1509 | 8.5 | 1.2 | 1.4 | 6 | 129.3 / 43.1 | 1 | 6.4 | 0.2 | 7.2 |
| vite-server | 0 / 0 | 28 / 52 | 6625 | 14.5 | 1.1 | 9.3 | 167 | 4180.2 / 1321.9 | 1 | 35.8 | 1.2 | 39 |

**Readings**
- **Long tasks above 50 ms: 0** in both modes on all 9 graphs. The same holds in C3B.
- **Batch steps.** The max is **0.7–1.3 ms**, against 0.8–15.2 ms in C3B live and 192–1,623 ms single tasks in
  C3A2.
- **Slices.** The max is 8–14.5 ms (vite); a slice still ends after the step that crosses 8 ms. The largest live unit
  is now one candidate's refinement: 1.4–9.3 ms (vite).
- **Swap frame** (new instrument, `__cogicWebglStats.swap`), one per state:
  - edge rebuild 1.8–14.3 ms; vite 35.8 ms (4,752 edges);
  - render submit ≤ 1.2 ms;
  - whole frame 2–17 ms, vite 39 ms.
  - **The vite swap frame is one ~39 ms frame**, against canonical's 28 ms worst gap there. Splitting the swap itself
    (mesh rebuild in parts) remains open.
- **Max frame gap while settling:** 10–19 ms, vite 52 ms (vite canonical 28 ms in this run).
- **Time to the final routes:** batch wall 26 ms – 4.2 s (vite). Batch compute is 9–1,322 ms; the rest is idle time
  between slices.

## E2E

| suite | mode | result |
|---|---|---|
| export-viewport | refined | **52 / 52** |
| trace-steps | refined | **20 / 20** |
| focus-context | canonical (C3B: also refined), **Semantic Zoom on** (default) | 2 / 4 |
| focus-context | canonical, **Semantic Zoom off** | **55 / 56** |
| aggregate-inspector | canonical, Semantic Zoom on | 2 / 6 (C3B, both modes) |
| aggregate-inspector | canonical, **Semantic Zoom off** | **18 / 19** |
| trace-exit | canonical, Semantic Zoom on | 17 / 19 (C3B, both modes) |
| trace-exit | canonical, **Semantic Zoom off** | **18 / 19** |

### Root causes of the failures that also occur in canonical

1. **"all groups expanded"** (focus-context, aggregate-inspector) **is caused by Auto Semantic Zoom**, the product
   default since P17.
   - The suites expand every group, then call fit-to-view.
   - At fit zoom, Semantic Zoom folds the groups back, so after 8 expand passes 4 of 6 groups are still collapsed,
     with no toggle error.
   - **Evidence:** with `cogic.experimental.semanticZoom: false` the same suites pass 55 / 56 and 18 / 19.
   - **This is a suite-vs-product expectation mismatch, not a product defect.** The fix is suite-side: disable SZ
     for these suites, or expand at a fixed zoom.
2. **focus-context "context node: selectable, becomes the center"** (SZ off).
   - The suite's `ends(id)` reads relation ids literally, so `main.ts:99 → external:…a.ts:166` does not count as
     touching the center `validate()` (`function:…a.ts:166`).
   - The product resolves external duplicates to the real node (`resolveExternalDuplicates`), so it marks `main.ts:99`
     as connected.
   - The product behaviour is the intended one; the suite's expectation is stale.
3. **aggregate-inspector "no exception"** (SZ off).
   - The click on the `many.ts → d.ts` dataflow badge (`data-count=25`) times out: the badge is visible, enabled and
     stable, but another element (`div[tabindex=0]`) receives the pointer.
   - This is a possible badge-occlusion issue in the product. It is independent of routing (canonical), and the cause
     was **not established** here.
4. **trace-exit "no exception"** (SZ off).
   - After the root is cleared, the suite finds no `/src/app` folder group to click.
   - With SZ on, the earlier failure ("graph shown is a.ts's normal graph") also appears.
   - It is independent of routing; the cause is **not established**.

**No assertion was relaxed and no test was deleted.** The suites are left unchanged; the evidence above is for the
user's decision.

## webgl-compare harness (VSIX `5be594db…`, isolated profiles)

The harness gained an `EDGE_ROUTING` variable that writes the hidden setting. Raw data: `raw-live/webgl-compare/`.

| run | result |
|---|---|
| 650 fixture, check 16 (default routing = canonical) | level changes: **transition edge rebuild per frame p50 19.6 / p95 27.1 / max 29.4 ms** (C1: 19.4 / 25.8 / 34.8); 4 long tasks in transitions; plain pan / zoom p95 8.5 ms, 0 long tasks; group toggles rebuild p95 6.1 ms |
| 650 fixture, check 43 (canonical / **refined**) | **passes in both**: projection per level, layout soundness, determinism, 10 level round trips, toggles, focus, **renderer switches and fallback**. Refined heap samples stay within 31–189 MB with no growth across the rounds. |
| Runtime Debug fixture (canonical / **refined**) | **ok in both**: pause, step into, inspector |

**The 650-node transition p95 is not solved** (27.1 ms vs the 10 ms target; C1 measured 25.8 ms). C3C did not touch the
transition path: the refiner never runs in a transition frame. The next lever is the one C1 named: GPU-side
interpolation or direct-to-buffer motion tessellation.
