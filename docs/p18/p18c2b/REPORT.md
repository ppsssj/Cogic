# P18-C2B — Guarded relationship-aware layout: product integration

## Verdict: **LAYOUT_PARTIAL**

**What works**
- Option A (guarded C5-lite) is integrated as product code behind a hidden setting:
  - deterministic, with no new dependency;
  - computed in a worker thread;
  - one order set per layout state, with live-verified stability.

**What it delivers: almost nothing.**
- Under the guard policy fixed before the new holdout:
  - lab: 1 of 8 graphs fully accepted, 1 partly;
  - **live VS Code: no box moved in the default view on any of the 8 graphs.**

**Recommendation: keep the original layout as the product default** (C0, Option C). Do not adopt C5-lite or B as the
default.

**Why not LAYOUT_READY:**
- no demonstrated readability gain;
- the E2E regression suites were blocked by the memory preflight (BLOCKED_ENV for those suites only);
- a few live items were not scripted.

**Unchanged:** the product default, version, Marketplace, PRs (none merged), analyzer, contract, GT, scorer, relations,
trace, runtime debug, telemetry, routing.

## Base

| PR | content | verdict |
|---|---|---|
| #90 | P18-C1 | GEOMETRY_PARTIAL |
| #91 | P18-C2A | LAYOUT_EXPERIMENT_PARTIAL |
| #92 | P18-C2A2 | LAYOUT_SELECTION_PARTIAL |

- **Base:** `research/p18c2a2-direct-layout` @ `6673c79`.
- **Branch:** `feat/p18c2b-guarded-layout`; draft PR onto #92.
- **Verification VSIX:** `cogic-p18c2b.vsix`, sha256 `54d79d12e824e6eb918a77e761eb417390c9d266b6f8b2e1d7b0d0626f7e350f`.

## Answers (spec §11)

**1. Did readability metrics improve in real VS Code?**
- **No, not in the default views.**
- In 8 live graphs the guarded mode moved 0 boxes:
  - 3 graphs are above the budget (live workspaces are larger than the lab's `src` graphs);
  - 4 fell back to C0;
  - 1 (demo-d2) accepted B, which only reorders cards inside files that the default Symbol view shows collapsed.
- With every group expanded, demo-d2 B gives: crossings 366 → 365, through-node edges 28 → **29**, bends 19 → 17,
  length −3.5 %.

**2. Does a real improvement survive the strengthened guard?**
- **No.** G1 keeps 0 of 8 improvements, including both G0 survivors:
  - query-client: area +23.6 %;
  - Hono B: bends 238 → 668.
- G0 keeps query-client C5-lite (lab: Symbol −9.3 % crossings, −10.7 % through, −12.7 % length, area +23.6 %) and
  Hono B (−11.4 % crossings, −25.2 % through, bends +181 %).
- **On the new holdout neither policy keeps anything.** C5-lite there: −13 % crossings, −38 % length, −36 % area at
  Symbol, but +10 % through-node edges, so G0 rejects it.
- Thresholds were not changed after the holdout.

**3. Can the cost on large graphs be controlled?**
- **Yes.**
- The budget (≤ 1,200 relations, ≤ 900 cards) is checked before any work: 650 and vite cost 0–2 ms instead of about
  3 s and 20 s that ended in C0.
- Within the budget the worst case is about 1 s in a worker thread (query 1.4 s live, holdout 0.95 s), never on the
  frame path.
- The guard measure was made about 5–7× faster without changing its numbers. The C2A2 timings had omitted the guard
  entirely; corrected in PERFORMANCE-RESULTS.

**4. Are Semantic Zoom and exploration stability kept?**
- **Yes, verified live on demo-d2.**
  - Level round trips, Auto SZ, Edge Focus, a real two-node Multi-Focus (asserted), Inspector resize, depth and root
    round trips: 0 boxes moved, no extra request; cached states return exactly.
  - Results arriving after user input are deferred.
  - Superseded requests are cancelled or dropped.
- Renderer parity under guarded mode: 37 / 37 edges, max 1 px.

**5. Is it worth adopting as the default layout?**
- **No.** The guard does what it should: no accepted result is worse than C0 in crossings or through-node edges on
  any checked level.
- But it almost never lets a change through. The product would carry the code and the worker for a layout users would
  rarely see change.

**6. Is improving only the File level, or only the card order (B), more suitable?**
- **Card order only (B): no.** In the lab B was accepted on Hono with bends +181 %. Live it moved nothing in default
  views, and on expanded demo-d2 it added one through-node edge.
- **File level only: not supported by the data.**
  - The C2A2 per-level gains came from independent File orders.
  - With one shared order set they conflict with Symbol / Folder: demo-d2 Symbol −30 %, Folder +34 %.
  - A File-only order would bring back exactly the cross-level inconsistency the spec forbids. It is not recommended
    without new research.

## Options

| option | recommendation |
|---|---|
| **C — keep the original layout** | **Recommended product default.** |
| A — guarded C5-lite | Implemented; keep behind the hidden setting only for the user's visual review. Do not enable by default. |
| B — card order only | Not recommended. |
| File-level only | Follow-up research only. |
| Removing the integration code | Possible if the user's review confirms "no visible value". It is self-contained: the orders argument is optional, plus 3 new shared modules, 2 extension files and 1 webview hook. |

The user decides after reviewing the product screens.

## What was built

See LAYOUT-ARCHITECTURE.md.

- `relationOrder.ts`: pure and deterministic; the same boxes as the C2A2 lab on 6 graphs.
- `computeCanvasLayout(..., orders?)`: identical coordinates without orders (tested).
- `layoutQuality.ts`: the guard measure, equal to P18-C1.
- An extension-host worker thread with real cancellation.
- `layoutOrderState.ts`: state key, cache, inheritance, deferral, stale handling.
- **The hidden setting `cogic.experimental.layoutOrder`**: `original` (default) | `cards` | `guarded`.

## Verification

| check | result |
|---|---|
| Unit tests | **336 passing** (327 existing + 9 new P18-C2B), lint clean (extension and webview), typecheck clean |
| Identity without orders | coordinates identical (test) |
| Product module vs C2A2 lab | 0 differing boxes on 6 graphs |
| guardGeometry vs measureGeometry | equal on 8 graphs + test |
| P18-B anchors / P18-C1 geometry | their unit tests pass; renderer parity live under guarded mode 37 / 37, max 1 px |
| Live benchmark | 8 graphs × 3 modes × 3 levels, screenshots |
| Live stability | demo-d2, all scenarios in STABILITY-RESULTS |
| E2E suites (export-viewport JSON / SVG / JPG, focus-context, trace-steps, trace-exit; each with original and guarded) | **BLOCKED_ENV**: each stopped at its own memory preflight (free RAM 948–2,047 MiB < 2,200 MiB required). The memory is used by the user's own applications; nothing was closed or bypassed. |

## Unverified items

1. **E2E regression suites** (exports, trace, runtime-debug-adjacent focus flows) under both modes: blocked by memory.
   Their product code paths are untouched in `original` mode (identity test), and trace keeps the product layout by
   design, but none of this is proven end to end.
2. **WebGL / React Flow renderer fallback and retry, relation partition, analyzer vs display counts, runtime debug**:
   not re-run live. Covered only by the existing unit tests.
3. **Live "collapse one file → expand" under guarded orders:** not reached by the script.
4. **Memory stability over long sessions:** not measured.
5. **P18-C1 650-node edge rebuild p95 (25.8 ms vs 10 ms): still open.** No per-frame work was added, but the C1 frame
   benchmark was not re-run.
6. **The guard measure vs live routes.** The guard is a headless reproduction. On user-expanded demo-d2 it accepted
   B, while the live measure shows +1 through-node edge.
7. **Live graphs differ from lab graphs** (whole workspace, not `src`; aspect 0.96 vs 1.6). The lab G0 / G1 numbers
   are lab numbers.
8. **query-client was the C2A2 holdout** and is now known. Only excalidraw-scene is independent, and it shows no
   accepted change.

## How to review (isolated profile)

```powershell
# opens a separate VS Code instance (own user-data / extensions, VSIX installed), never your own windows
powershell -File C:\dev\p13\p18-edge-audit\docs\p18\tools\c2b-launch.ps1 -Workspace C:\dev\p13\p18-edge-audit\docs\demo-workspace
```

- In that window's settings set `"cogic.experimental.layoutOrder"` to `"original"`, `"cards"` or `"guarded"`. The
  canvas switches live.
- Status (decision, failed gates, timings) is in the profile-only debug snapshot (`layoutOrders`).
- Profile folder: `C:\dev\p13\p18c2b-review`. VSIX: `cogic-p18c2b.vsix`.

## Contract for P18-C3

See LAYOUT-ARCHITECTURE.md, "Contract for P18-C3".

- Boxes keep id, parent, kind and size.
- With the default `original`, the layout is exactly today's.
- If C3 changes routes, `layoutQuality.drawnRoutes` is the single place the guard must follow.

## Documents

| file | content |
|---|---|
| LAYOUT-ARCHITECTURE.md | modules, state contract, invariants, C3 contract |
| GUARD-VALIDATION.md | G0 vs G1 on 8 graphs, holdout, why improvements were rejected |
| LIVE-BENCHMARK.md | real VS Code decisions, metrics, screenshots, parity |
| STABILITY-RESULTS.md | live exploration stability, race and cancel |
| PERFORMANCE-RESULTS.md | corrected costs, stages, worker, budget |
| `raw/` | lab JSON, live JSON, job dumps, logs |
| `screenshots/` | live screenshots, per graph / level / mode |
