# P18-B — Semantic anchor system & relation projection correctness (handoff)

**Branch and commit:**
- branch `feat/p18b-semantic-anchors` from #88 (`d9fd1d0`);
- product commit `bbc9180`;
- draft PR onto `research/p18a-edge-audit`.

**Not changed:** the contract / GT / analyzer, Trace, Runtime Debug, the version. **Not done:** merge, publish.

## Verdict: **ANCHOR_READY**

**Anchors:**
- **Member ends:** a member relation starts and ends at its row. The handle sits on the row border, and the line leaves
  the card straight. Before, the handle sat 14 px out, on the class border.
- **Class ends:** a class's own relations, dataflow included, attach at its header (`CLASS_HEADER_ANCHOR_Y`, the same in
  both renderers).
- **Ports:** ends are spread `PORT_GAP` = 9 px apart, with a capacity of 5 per segment; beyond that, ends share slots
  and are never hidden.
- **Same-card relations:** drawn as brackets beside the card.
- **Groups and modules:** React Flow's anchors follow the drawn header as WebGL's do.
- **Dataflow lanes:** spread along the border in both renderers.
- **Code:** one shared module, `src/shared/edgeRoute.ts`.

**Projection:**
- **Q3:** external duplicates are resolved only on the same file, declaration start and range, with exactly one
  analyzed node. Relation IDs are kept; the original end is in `resolvedFrom`. Not applied in Trace.
- **Q4:** member ↔ own class is drawn.

## Before → after (release 0.1.0 vs P18-B, same scripts and conditions)

**Member ends on the class border:**

| graph | before | after |
|---|---|---|
| fixture | 14 | **0** |
| demo | 18 | **0** |
| Hono | 66 | **0** |

This holds at Symbol, Detail and Auto, with two-node focus, and through 24-sample transitions.

| measure | before | after |
|---|---|---|
| WebGL vs React Flow end difference (max) | 326 / 86 / 1,210 px | **2.69 / 1 / 2.69 px** |
| external duplicates resolved | — | **7 / 14 / 31** (fixture D2 / demo D2 / Hono), 0 ambiguous |
| fixture: excluded relations | 3 self-loops | **0** |

Partition and kind problems: 0 everywhere; relation totals unchanged.

**Performance** (650 nodes, all groups open), transition rebuild per frame:

| | p50 | p95 | p99 |
|---|---|---|---|
| v0.1.0 | 68.5 ms | 81.5 ms | 83.6 ms |
| P18-B | 74.6 ms | 88.9 ms | 107 ms |

That is **+9 % at p50**, the shared route's extra per-edge work; P18-C1 is where it should be removed. Pan is unchanged.

**Tests:** 321 passing, 0 failing (11 new).

**VSIX:**
- `Desktop\Cogic-Edge-System\P18-B\cogic-0.1.0-p18b-bbc9180.vsix`;
- SHA-256 `ee5db556d4942b03fb25aff7d4c35dc6d35ab1e58022b3a6d496dd2f9ccf4c6e`.

**Review profile:** `C:\dev\p13\p18b-review`, with a window open on `docs/demo-workspace`.

## Open

- **Q1:** a visual cue for constructor-owned relations needs an optional analyzer `site` field (proposal, §5 of the
  report).
- **Q2:** getter / setter / static ownership: a contract review before FSE.
- **Routing problems (C3):** class-header curves over the card; Hono 47 edges through unrelated cards.
- **Not run live:** the Folder level, and exports after the React Flow handle change.

**Plan:**
1. C1 geometry service (invalidation includes obstacles in the corridor, group bounds, collapse and projection);
2. C2 relationship-aware layout;
3. C3 routing;
4. D; E; F; G.

Layout and routing are measured 2 × 2.

**Report:** `docs/p18/p18b/REPORT.md` (and the Desktop copy, with raw data and screenshots).

---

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

