# P18-A — Edge system comprehensive audit & redesign planning (handoff)

Branch `research/p18a-edge-audit` from `v0.1.0` (`fe7cc7d`; `main` = the tag). Investigation and design only.
- **Not changed:** product code, P14 contract / GT / scorer, survey data, Trace, Runtime Debug, version.
- **Not done:** merge, publish.
- **Implementation:** starts after you review the plan.

## Verdict: **AUDIT_PARTIAL**

**Complete:**
- the anchor root cause, layer by layer;
- the edge architecture trace;
- the routing problem inventory with metrics (fixture, demo, Hono);
- the v0.1.0 performance baseline (reproduces P17 G.2a);
- design candidates;
- the phased plan.

**Partial:**
- Detail, Auto and two-node Multi-Focus were not probed separately for anchors;
- the React Flow dataflow-lane difference is confirmed in code, not on screen;
- the library licences come from secondary sources;
- interaction was reviewed in code only.

## Answer to your observation

**A method's relation is attributed to the method:**
- the analyzer emits `method:<pos>`;
- the projection keeps it in `out-child-<id>` / `in-child-<id>` handles.

**It is drawn from the class outline:**
- **Outgoing:** the member handle is placed 14 px outside the row (`webview-ui/src/components/CanvasPane.css:213–219`).
  That is exactly the class card's right border, measured 0.0 px from the border and 16.8 px from the row at zoom 1.29.
- **Incoming:** the incoming end lies in the card gutter.
- **WebGL** copies the same handle boxes (`webgl/model.ts handleAnchor`), so both renderers show it.
- **Layer D** (Bezier, no ports, no obstacles) makes it look like a class edge, and same-class calls loop over the card
  across other rows.
- **Classification:** CONFIRMED_DEFECT in **anchor geometry (layer C)**.

**Also confirmed:**

| case | classification |
|---|---|
| constructor and field initializers → class header (contract C1) | DESIGN_TRADEOFF |
| getters, setters and static fields → file header | CONFIRMED_LIMITATION (contract gap) |
| member → own class (static factory) not drawn: `self-loop` exclusion | CONFIRMED_DEFECT |
| Depth ≥ 2: relations into an analyzed file target an `external:` duplicate card | CONFIRMED_DEFECT |

**The demo** (`checkout.ts`): 30 relations start at member rows and 2 at the class header.

## Key numbers

**Hono `context.ts`, Symbol:**
- 75 of 196 edges pass through unrelated cards;
- 25 pass over other member rows;
- 2,724 edge crossings;
- 27 edge ends at one point.

**650 nodes, all open:**
- transition edge rebuild 68.5 ms (p50) per frame; level-change p99 94.7 ms; pan p99 11 ms;
- the long pan frame of about 650 ms recurs, and it is not edge work.

**Route cost:**
- ~43 µs per edge, linear;
- **tessellation 82 %**, path function 7 %.

## Decisions needed (06 §Q)

| # | question |
|---|---|
| Q1 | constructor relations: keep C1, with an optional visual cue |
| Q2 | getter / static ownership: a contract change? |
| Q3 | resolve `external:` duplicates in the projection |
| Q4 | draw member → own-class relations |

## Proposed phases

1. **B** semantic anchors and ports.
2. **C1** shared geometry service, incremental routing and tessellation cache (moved before routing).
3. **C2** obstacle-aware hybrid router (library prototype first: libavoid-js is LGPL-2.1+, msagljs MIT per npm).
4. **D** labels and badges.
5. **E** interaction.
6. **F** tuning.
7. **G** gate.

## Files

**Repository:**
- `docs/p18/audit/00–06*.md`;
- `docs/p18/fixtures/anchor-fixture/`;
- `docs/p18/tools/`: `anchor-layers.mjs` (layers A/B headless), `anchor-probe.mjs` and `rowgeom.mjs` (layers C/D in the
  real panel), `edge-metrics.mjs` (routing metrics), `bench/route-bench.ts`, `cap.mjs`;
- `docs/p18/screenshots/`.

**Desktop:** `Desktop\Cogic-Edge-System\P18-A\` holds the same documents plus `raw/` and all screenshots.

**Environment:**
- review profile `C:\dev\p13\p18-review` (release VSIX, CDP 9338);
- one window is left open on Hono;
- memory guard respected; no other process was touched.

---

