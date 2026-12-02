# P18-A — Edge system audit: summary

**Baseline:** `v0.1.0` (`fe7cc7d`; `main` = the tag); installed release VSIX, SHA-256 `81ce2509…`.

**Setup:**
- Worktree `C:\dev\p13\p18-edge-audit`, branch `research/p18a-edge-audit`.
- Isolated VS Code profile `C:\dev\p13\p18-review`, CDP 9338.
- **No product code changed.**

## Verdict: **AUDIT_PARTIAL**

The audit is complete for the core questions:
- the anchor root cause, with layer-by-layer evidence;
- the architecture trace;
- the routing inventory, with metrics on three graphs;
- the v0.1.0 performance baseline, which reproduces P17;
- candidates and plan.

It is partial for these items:
- the Detail, Auto and two-node Multi-Focus states were not probed separately for anchors;
- the React Flow dataflow-lane difference (R-10) is confirmed in code but was not reproduced on screen;
- the routing-library licences come from secondary sources (the LICENSE files were not read);
- interaction was reviewed in code only (no new real-input checks).

None of these blocks the plan. They are listed as P18-B / C prerequisites.

## Your observation: "a method's relation starts at the class"

**The relation is correct; the drawn end point is not.**
- **Analyzer (A) and projection (B):** keep the method as the endpoint, as `out-child-<methodId>` / `in-child-<methodId>`
  handles.
- **Anchor geometry (C):** places the member handle 14 px outside the row (`CanvasPane.css .cgHandle--child`). That is
  **exactly on the class card's right border** (0.0 px from it, 16.8 px from the row) for outgoing ends, and in the
  card gutter for incoming ends. WebGL copies the same boxes.
- **Renderer (D):** draws faithfully from there. With no ports and no obstacle avoidance, each method's edge visibly
  leaves the class outline, and same-class calls loop back over the card.
- **Classification:** CONFIRMED_DEFECT in layer C.

**Separately, some member code is attributed above the member:**
- constructor and field initializers to the class (contract C1, DESIGN_TRADEOFF);
- getters, setters and static fields to the **file** (contract gap, CONFIRMED_LIMITATION);
- a member's relation to its own class (static factory) is **not drawn** (self-loop exclusion, CONFIRMED_DEFECT);
- at Depth ≥ 2, relations into an analyzed file target an **external duplicate card** instead of the real method row
  (CONFIRMED_DEFECT).

In the demo project, 30 relations start at member rows and 2 at the class header, so what you saw there is the layer-C
geometry.

## Classification

| class | items |
|---|---|
| CONFIRMED_DEFECT | R-1 member ends on the card border / gutter; R-2 same-class edges loop over the card across rows; R-13 member → own class not drawn; R-14 external duplicates of analyzed declarations |
| CONFIRMED_LIMITATION | R-3 edges through cards (Hono: 75 / 196 at Symbol); R-4 through group headers; R-5 anchor congestion (27 ends at one point); R-7 parallel and bidirectional control edges; R-8 labels over rows; R-9 badges hidden rather than placed; R-11 badge scale differs by renderer; R-12 no edge hover / click; R-15 getter / static code from the file header; R-17 all edges re-tessellated per transition frame (68.5 ms at 1,266 edges) |
| DESIGN_TRADEOFF | R-6 Bezier with no layout-aware routing (2,724 crossings on Hono); R-16 constructor / field code from the class header (C1) |
| UNCONFIRMED | R-10 React Flow vs WebGL dataflow-lane geometry (and therefore SVG export in WebGL mode); the 640–677 ms pan stall (GPU / compositor suspected; not edge work) |
| BLOCKED_ENV | none at the end. The first 650-node run waited for memory: I closed my own window, and no other process was touched. Web research on licences was interrupted by the usage limit and finished afterwards. |

## Performance (v0.1.0, 650 nodes, all open; the same as P17 G.2a)

| measure | value |
|---|---|
| transition edge rebuild per frame p50 / p95 / max | **68.5 / 81.5 / 83.6 ms** |
| level-change p99 | 94.7 ms |
| pan p99 | 11 ms (no edge work while panning) |
| route cost | linear, ~43 µs per edge; **tessellation 82 %**, path function 7 % (micro-benchmark) |

## Plan (06)

**Your decisions first:**
- Q1 constructor display;
- Q2 getter ownership (a contract question);
- Q3 resolving external duplicates in the projection;
- Q4 drawing member → own-class relations.

**Then:**
1. **B** semantic anchors and ports;
2. **C1** shared geometry service, incremental routing and tessellation cache (moved before routing: it is where the
   cost is, and it removes the second geometry used by React Flow and SVG export);
3. **C2** obstacle-aware hybrid router (channels between groups plus local avoidance; a library prototype first);
4. **D** labels and badges;
5. **E** interaction;
6. **F** tuning;
7. **G** gate.

## Files

| file | contents |
|---|---|
| `01-EDGE-ARCHITECTURE.md` | layers, files, IDs, shared and separate code |
| `02-ANCHOR-AUDIT.md` | the class / method investigation |
| `03-ROUTING-PROBLEM-INVENTORY.md` | metrics and R-1 … R-17 |
| `04-PERFORMANCE-BASELINE.md` | re-measured baseline and micro-benchmark |
| `05-ROUTING-CANDIDATES.md` | comparison, licences, recommendation |
| `06-P18-IMPLEMENTATION-PLAN.md` | phases, checks, metrics, risks |
| `fixtures/anchor-fixture/` | the TypeScript fixture |
| `raw/` | analyzer / projection dumps, probe and metric JSON, performance runs, bench |
| `screenshots/anchor`, `screenshots/routing` | evidence |
| tools | in the repository, `docs/p18/tools/` (`anchor-layers.mjs`, `anchor-probe.mjs`, `rowgeom.mjs`, `edge-metrics.mjs`, `bench/route-bench.ts`) |
