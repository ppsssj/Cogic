# P18-C3C Phase 2 — congestion-aware routing

**Pre-registration:** `layout-lab/raw-c3c/PREREGISTRATION.md`, written before any Phase 2 run. **Harnesses:**
- `layout-lab/src/c3c-route.ts` (arms on the product pipeline);
- `c3c-hits.ts`, `c3c-border-dbg.ts` (diagnosis);
- `c3c-bundle.ts` (R4-D).

**Raw data:** `raw-c3c/route-all.json`, `bundle-feasibility-final.json`. **Header obstacles** use the drawn-width
estimate in the lab; the product uses the reported widths.

**One correction during the work.** The R4-C border stage had a loop bound that skipped a run ending at the last
interior point; a unit test caught it. All C / ABC numbers below come from the corrected rerun. The R3q baseline arm is
the C3A2 refined batch without R4-A, made explicit after R4-A was adopted into `ROUTING_CONFIG.refined`.

## Diagnosis: what the refined batch leaves

**1. The overlap comes from one source.**
- Detours (R1) go around the inflated blocker box through its corners. A* (R2) uses obstacle boundaries plus the
  clearance as coordinates.
- So every route avoiding the same blocker takes **the same line**.
- That line already sits at the clearance distance, so nudging fails (clearance) exactly where channels are narrow.

**2. Remaining through-node hits after refined routing** (`c3c-hits.ts`) are mostly within 6 px of an obstacle border:

| graph | share of foreign hits near a border |
|---|---|
| query | 85 % |
| typeorm-em | 72 % |
| typeorm-select-qb | 67 % |
| hono | 12 % (its hits go straight through the `Context` card) |

On typeorm-select-qb, 334 of the 345 near-border hits are **bezier curves grazing a card corner or a header**
(`c3c-border-dbg.ts`). They are not axis-aligned buses.

**3. Fan overlap vs unrelated overlap** (R4-D analysis). 75–99.7 % of the overlap length is between relations that
**share an endpoint**: the P18-B lanes and stubs fanning out of one card. Such overlap reads as one bundle with an
unambiguous meaning. The overlap that hurts reading is between **unrelated** relations. Refined routing multiplies it:
- query 121 k → 334 k (×2.8);
- excalidraw 223 k → 931 k (×4.2);
- demo-d2 0 → 5 k;
- but datefns falls (2.24 M → 0.74 M).

## Arms (change against R3q, %)

Each cell lists: through / crossings / **overlap** / length / directional corners / congested channels (count).

| graph | role | R3q through / crossings / overlap / length / corners / congested | A | B | C | ABC |
|---|---|---|---|---|---|---|
| anchor-fixture | validation | 8 / 256 / 18,470 / 42,221 / 76 / 1 | +0.0 / -0.4 / **-4.0** / +0.0 / +0.0 / 1 | +0.0 / +0.0 / **+0.0** / +0.0 / +0.0 / 1 | +0.0 / +0.0 / **+0.0** / +0.0 / +0.0 / 1 | +0.0 / -0.4 / **-4.0** / +0.0 / +0.0 / 1 |
| demo-d2 | tuning | 7 / 395 / 43,905 / 96,713 / 107 / 4 | +0.0 / +1.0 / **-10.7** / +0.1 / +0.0 / 3 | +0.0 / +0.0 / **-1.9** / +0.0 / +0.0 / 3 | +0.0 / +0.0 / **+0.0** / +0.0 / +0.0 / 4 | +0.0 / +1.0 / **-10.7** / +0.1 / +0.0 / 3 |
| hono-context | validation | 222 / 12,832 / 1,741,842 / 2,162,041 / 885 / 52 | +0.9 / +0.1 / **-0.3** / +0.0 / -0.5 / 51 | +0.0 / +0.0 / **+0.4** / +0.0 / +0.0 / 52 | -0.5 / +0.0 / **-0.0** / +0.0 / +0.1 / 52 | +0.5 / +0.1 / **-0.5** / +0.0 / -0.3 / 51 |
| synthetic-650 | tuning | 672 / 202,113 / 4,502,248 / 6,373,392 / 2,188 / 149 | +1.3 / +0.1 / **-0.3** / -0.0 / -0.6 / 147 | +0.0 / -0.0 / **-0.1** / +0.0 / +0.0 / 145 | +0.0 / +0.0 / **+0.0** / +0.0 / +0.0 / 149 | +1.3 / +0.1 / **-0.4** / -0.0 / -0.6 / 144 |
| query-client | holdout | 422 / 40,691 / 1,155,283 / 2,719,137 / 1,206 / 123 | +2.4 / +0.6 / **-3.2** / -0.2 / -1.6 / 121 | +0.0 / +0.3 / **-0.1** / +0.0 / +0.0 / 120 | -0.2 / -0.0 / **+0.0** / +0.0 / +0.3 / 123 | +2.1 / +0.8 / **-3.6** / -0.2 / -1.2 / 119 |
| typeorm-entity-manager | holdout-c3a2 | 224 / 27,998 / 1,074,045 / 2,089,850 / 844 / 53 | +0.0 / +0.0 / **+0.2** / +0.0 / +0.0 / 51 | +0.0 / +0.0 / **-0.5** / +0.0 / +0.0 / 52 | +0.0 / +0.0 / **+0.0** / +0.0 / +0.2 / 53 | +0.0 / +0.0 / **+0.2** / +0.0 / +0.2 / 52 |
| excalidraw-scene | holdout-c2b | 226 / 22,862 / 1,345,971 / 2,636,969 / 853 / 76 | +0.0 / +0.3 / **-2.6** / -0.0 / -1.1 / 76 | +0.0 / -0.1 / **-1.0** / +0.0 / +0.0 / 73 | +0.0 / +0.0 / **+0.0** / +0.0 / +0.0 / 76 | +0.0 / +0.1 / **-3.6** / -0.0 / -1.1 / 72 |
| typeorm-select-qb | holdout-c3b | 207 / 95,843 / 3,098,373 / 4,937,772 / 1,534 / 112 | +0.0 / +0.2 / **-3.3** / +0.0 / +0.1 / 109 | +0.0 / -0.0 / **-1.3** / +0.0 / +0.0 / 112 | +0.0 / +0.0 / **+0.0** / +0.0 / +0.0 / 112 | +0.0 / +0.2 / **-3.6** / +0.0 / +0.1 / 109 |
| datefns-format | holdout-c3c | 163 / 14,553 / 1,057,341 / 1,548,059 / 759 / 67 | -0.6 / +0.1 / **-1.8** / +0.0 / -0.1 / 65 | +0.0 / -0.0 / **-0.7** / +0.0 / +0.0 / 66 | -1.2 / -0.0 / **+0.0** / +0.0 / +0.5 / 67 | -1.8 / +0.1 / **-2.3** / +0.0 / +0.4 / 63 |

| graph | R0 → R3q through | R0 → R3q overlap | R4-C routes moved | ms R3q / ABC |
|---|---|---|---|---|
| anchor-fixture | 14 → 8 | 15,101 → 18,470 | 0 | 35 / 11 |
| demo-d2 | 26 → 7 | 29,759 → 43,905 | 0 | 28 / 19 |
| hono-context | 446 → 222 | 1,545,726 → 1,741,842 | 1 | 721 / 821 |
| synthetic-650 | 1,048 → 672 | 3,856,713 → 4,502,248 | 0 | 3,521 / 4,163 |
| query-client | 620 → 422 | 825,431 → 1,155,283 | 2 | 1,612 / 1,769 |
| typeorm-entity-manager | 266 → 224 | 939,855 → 1,074,045 | 1 | 1,399 / 1,534 |
| excalidraw-scene | 431 → 226 | 730,703 → 1,345,971 | 0 | 1,608 / 1,771 |
| typeorm-select-qb | 302 → 207 | 2,662,694 → 3,098,373 | 0 | 1,324 / 1,501 |
| datefns-format | 319 → 163 | 859,311 → 1,057,341 | 2 | 581 / 629 |

| graph | unrelated overlap R0 | R3q | A | ABC | fan share of all overlap (R3q) |
|---|---|---|---|---|---|
| demo-d2 | 0 | 5,035 | 953 (-81 %) | 953 (-81 %) | 83.5 % |
| hono-context | 57,580 | 199,266 | 187,793 (-6 %) | 193,422 (-3 %) | 99.7 % |
| query-client | 120,847 | 334,072 | 228,090 (-32 %) | 221,173 (-34 %) | 83.3 % |
| typeorm-entity-manager | 0 | 0 | 0 | 0 | 99.5 % |
| excalidraw-scene | 223,103 | 931,273 | 776,970 (-17 %) | 748,212 (-20 %) | 74.5 % |
| typeorm-select-qb | 0 | 0 | 0 | 0 | 98.6 % |
| datefns-format | 2,244,204 | 744,646 | 716,433 (-4 %) | 711,419 (-4 %) | 93 % |

## Decision (pre-registered rule)

On the tuning graphs (anchor, demo-d2, hono, synthetic-650), against R3q:

| arm | overlap falls on | bounds (through ≤ +2 %, crossings ≤ +2 %, length ≤ +3 %, corners ≤ +10 %) | holdout datefns | verdict |
|---|---|---|---|---|
| **A** (R4-A ring spread) | 4 / 4 (−4.0, −10.7, −0.3, −0.3 %) | met (worst: through +1.3 %, crossings +1.0 %) | overlap −1.8 %, through −0.6 %, crossings +0.1 % | **qualifies; passes the holdout** |
| B (width-aware lanes) | 2 / 4 | met | — | fails |
| C (border correction) | 0 / 4 | met | — | fails |
| ABC | 4 / 4 | met | overlap −2.3 %, through −1.8 % | qualifies; passes the holdout |

**Adopted:** A in `ROUTING_CONFIG.refined` (`spread: 4`). ABC also qualifies, but its extra gain over A is ≤ 0.5
points, and its other two parts fail on their own. B and C stay lab-only options (`lanes: "width"`, `border: true`),
off in the product.

**Outside the rule** (known graphs, reported, not used to choose):
- **query:** A raises through-node edges +2.4 %, above the 2 % bound.
- **typeorm-em:** overlap +0.2 %.

### Effect size

**Total overlap** falls only 0.3–11 % against R3q. Refined routing's overlap stays +13–84 % above canonical in the
lab.

**On unrelated-relation overlap**, A clearly helps:
- −81 % demo-d2, −32 % query, −17 % excalidraw;
- −6 % hono, −4 % datefns.

## Why each candidate does what it does

**R4-A (adopted)**
- An edge's detour ring is 12 + 6·k px wide around the blocker, where k = hash(edge id) mod 4.
- A wider ring must keep 4 px from every obstacle; otherwise the next narrower ring is tried, down to the C3A2 ring.
- Routes around one blocker therefore spread over up to four parallel lines **without depending on other routes**. A
  candidate stays a function of the edge and its corridor's obstacles, so the per-edge cache, the focus independence
  and the corridor invalidation of C3A2 are unchanged.
- This is the difference from C3A's channel-share cost, which made each route depend on the routes before it, pushed
  routes into longer detours and cost the through-node reduction.

**R4-B (failed)**
- Lanes that do not fit the free width are no longer forced, and a full channel shares lane 0.
- It removes a few clearance failures, but most stacked runs are diagonal R1 legs, which lanes never move.

**R4-C (failed)**
- It moves an axis-aligned run riding an unrelated border out to the clearance.
- It applies to 0–2 routes per graph: the near-border hits that remain are curves grazing corners, not straight runs
  along a border.
- The C3B "bus on border" on typeorm-select-qb is a canonical vertical lane. In R3q it is already rerouted.

**R4-D**
- Not implemented.
- The overlap is already mostly bundles, in the form of fans with a shared endpoint.
- Bundling unrelated relations would merge distinct relations visually and make tracing them harder, which goes
  against the spec's conditions.
- A future visual treatment could mark fans (one trunk, a count) without merging anything.
