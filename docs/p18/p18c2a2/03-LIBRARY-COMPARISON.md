# P18-C2A2 — 03 Library comparison: real fCoSE and real ELK Layered (RQ3)

**Both libraries were actually installed and run.** No own implementation is reported under a library name.

## Environment

- A separate lab package: `docs/p18/layout-lab/package.json` and `package-lock.json`, with its own `node_modules`
  (git-ignored).
- **Product `package.json` and lock: unchanged.** Nothing enters the VSIX.

| package | version (pinned) | licence (checked in the package's LICENSE file) |
|---|---|---|
| cytoscape | 3.35.0 | MIT |
| cytoscape-fcose | 2.2.0 | MIT |
| cose-base / layout-base | 2.2.0 / 2.0.1 (deps of fcose) | MIT |
| elkjs | 0.12.2 | EPL-2.0 (LICENSE.md; npm field "EPL-2.0 OR GPL-3.0-or-later") |

The install was not blocked, so **no BLOCKED_ENV**. MSAGL was not run: no remaining problem needed it (see the end of
this document).

## C6 — cytoscape-fcose (`src/lab2.ts fcoseDesired`)

**Graph setup**
- Headless cytoscape with real compound nodes: folder → file → card.
- Every card has its real width and height (`node[w]` style), compound padding 40.
- Edges are card-level, unit weight, between leaf cards.

**Options**
- `quality: "proof"`, `randomize: true` (spectral init on a seeded `Math.random`, LCG);
- `nodeRepulsion 45000`, `idealEdgeLength 320`, `edgeElasticity 0.45`, `nestingFactor 0.1`;
- `gravity 0.25`, `gravityCompound 1.0`, `numIter 2500`, `tile: true`.
- Fixed constraints were not used: no node has a fixed position in the product.

**Output:** leaf centres and group centres, then the same `compose()` as every candidate.

**Reproducibility:** with the same seed, running twice gives a max position difference of **0 px** on all 7 graphs ×
2 levels.

## C7 — elkjs Layered (`src/lab2.ts elkDesired`)

**Graph setup**
- Real compound graph with `hierarchyHandling: INCLUDE_CHILDREN`, so cross-hierarchy edges are laid out in one pass.
- Direction RIGHT (main) or DOWN.
- **FIXED_POS ports** at the real member-row anchors: EAST / WEST at y = 104 + i·64.5 + 28.25, and the header port at
  y 44. Edges connect the ports the C0 canonical routes use, so P18-B port ordering is respected.

**Options**
- `crossingMinimization` default (LAYER_SWEEP);
- `considerModelOrder NODES_AND_EDGES`, with a variant without it;
- `nodePlacement BRANDES_KOEPF`;
- spacing per container from the product gaps: root 220, `nodeNode` max(gx, gy); padding = the product padding;
- `aspectRatio` = profile aspect.

**ELK routing is never used.** Only node positions are taken; routes are the P18-C1 canonical routes.

**Reproducibility:** 0 px on all graphs and levels where it ran.

## Results (Symbol, seed 1, change vs C0)

| graph | fCoSE cross / thru / len / area | fCoSE+compact | ELK RIGHT | ELK RIGHT+compact | ELK DOWN |
|---|---|---|---|---|---|
| anchor-fixture | −45 / −86 / +17 / +96 | −46 / −64 / −41 / −16 | −40 / +79 / −16 / −33 | −4 / +71 / −20 / −16 | +4 / +50 / +22 / +22 |
| demo-d1 | +2 / −21 / −9 / +50 | +4 / +5 / −23 / −7 | +1 / −26 / +20 / +3 | +51 / −53 / −0 / +32 | +138 / −26 / +74 / +20 |
| demo-d2 | −10 / −4 / +14 / +46 | +26 / +19 / +13 / −14 | −22 / −26 / +42 / +96 | −22 / +30 / +4 / +43 | −10 / +33 / +33 / +96 |
| synthetic-650 | −11 / −6 / +130 / +693 | −4 / +12 / +11 / +53 | −1 / −27 / +328 / +1,380 | −8 / +8 / +31 / +128 | −5 / −35 / +563 / +2,485 |
| hono-context | +33 / −6 / +101 / +318 | +60 / +14 / +15 / +18 | **−38 / −30 / +32 / +86** | +67 / +23 / +10 / −2 | +49 / −19 / +144 / +198 |
| query-client (holdout) | −7 / −5 / −5 / +80 | +2 / +8 / −27 / −26 | −9 / −17 / +40 / +138 | −16 / −4 / −21 / −7 | −11 / −19 / +53 / +267 |
| vite-server | −16 / −3 / +63 / +252 | −6 / +10 / −6 / +3 | **+3.0 / −14.8 / +146 / +428** | +2.1 / +11.7 / +12.5 / +34 | **not reached (timeout)** |

**vite-server ELK** was cut by the pre-set 1,800 s per-process limit.
- The 4 RIGHT Symbol rows finished: about 16 s of ELK each, then the measurement.
- Their numbers come from the run log: `raw/raw2/vite-server/failed-runs-from-log.txt`.
- DOWN, the File level and the reproducibility check did not run.

**File level** (seed 1):
- ELK RIGHT: Hono −37 / −56 / −13 / +26; query −32 / −18 / +15 / +134; demo-d2 −26 / −17 / +31 / +102.
- fCoSE: Hono −55 / −67 / −30 / +23; query −35 / −24 / −27 / +100.
- Full table: `raw/raw2/tables.md`.

## Seed sensitivity of fCoSE (crossings vs C0, Symbol)

| graph | best | median | worst | stdev (pp) |
|---|---|---|---|---|
| anchor-fixture | −45.0 % | −41.6 % | −18.6 % | 9.8 |
| demo-d1 | +2.2 % | +85.5 % | +204.3 % | 66.0 |
| demo-d2 | −35.0 % | −0.2 % | +13.5 % | 17.4 |
| hono-context | +7.0 % | +33.3 % | +191.5 % | 76.9 |
| query-client | −14.1 % | −10.1 % | −5.8 % | 3.0 |
| synthetic-650 (3 seeds) | −16.0 % | −10.9 % | −5.1 % | 4.4 |
| vite-server (3 seeds) | −15.8 % | −12.9 % | −8.5 % | 3.0 |

ELK is deterministic: one result per configuration.

## Answer to RQ3

1. **ELK Layered is the strongest single candidate on crossings and bends on medium graphs:** Hono −38 % crossings,
   −30 % through, −75 % bends. Its hierarchy-aware output survives the constraints almost unchanged (S1 → S4 move ≤
   376 px; see 01). It pays in length (+20 … +42 %) and area (+86 … +138 %).
   - Its compacted variant loses the crossing gain on Hono (+67 %).
   - It does not help at the smallest size (demo-d1 +1 %) or at the largest (vite +3 %).
   - On vite it is too slow for interactive use: more than 30 min for 4 configurations plus measurement; 16 s of ELK
     alone per run.
2. **fCoSE is better than our own force (C4-Direct) on area** (C4-Direct is 37–88× on large graphs). It is **not
   reliably better on crossings**: Hono median +33 %, demo-d1 median +86 % over seeds.
   - It helps on the fixture, 650 and vite (−11 … −16 % at seed 1) at an area cost of 2.5–8×.
   - Compaction removes most of that.
3. **Neither library beats C0 on crossings, through-node edges, length and area together on any graph of 255+ nodes.**
   The fixture is the only graph where a library variant (fCoSE+compact) improves all four.
4. **No library beats C5-lite on the holdout (query-client) within the area guard:**
   - C5-lite: −9.3 / −10.7 / −12.7 %, area +24 %;
   - ELK+compact: −15.7 % crossings, but through −4 % and length −21 %, area −7 %. It passes the gates on query; see 05
     for why C8 still picked C5-lite (ELK+compact through-node edges are worse at Symbol on other graphs, and F-lite
     uses the same rule on every graph).

## MSAGL

Not run. The open problems are:
- area and containment loss for free coordinates;
- seed instability;
- scale.

ELK Layered already covers the layered compound case MSAGL would add. MSAGL's .NET or JS ports add another runtime
with nothing specific to test against. Recorded as not needed, not as BLOCKED.
