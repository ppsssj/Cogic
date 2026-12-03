# P18-C2A2 — 05 Seeds, guards and multi-candidate selection (RQ5)

## Seed protocol

- **Seeds:** 1–5 on the fixture, demo-d1, demo-d2, Hono and query-client at Symbol level. File level, 650 and vite use
  seeds 1–3, fixed before the run for time.
- **No retuning on validation or holdout:**
  - parameters were set on demo-d1 / demo-d2 / 650 in C2A and kept;
  - the holdout (TanStack Query `queryClient.ts`, depth 2, 429 nodes) was fixed in `make-graphs.mjs` before any
    C2A2 run.
- **Reproducibility:**
  - every seeded candidate is deterministic for its seed (seeded LCG);
  - fCoSE and ELK were run twice with the same input: max position difference **0 px** on every graph and level that
    ran (26 checks).

## Seed spread — crossings vs C0, Symbol (best / median / worst, stdev in pp)

| graph | C4-Order uniform | C4-Direct uniform | C4-Direct+compact uniform | C6 fCoSE | C6 fCoSE+compact |
|---|---|---|---|---|---|
| anchor-fixture | −52 / −52 / −52 (0) | −31 / −31 / −30 (0.4) | −32 / −32 / −32 (0) | −45 / −42 / −19 (9.8) | −47 / −46 / −18 (11.4) |
| demo-d1 | +60 / +60 / +70 (4.1) | −12 / −9 / +25 (14.0) | +26 / +27 / +96 (28.0) | +2 / +86 / +204 (66.0) | +4 / +103 / +154 (52.0) |
| demo-d2 | −4 / +8 / +8 (5.7) | −33 / −13 / −8 (9.5) | −34 / +12 / +23 (23.8) | −35 / −0 / +14 (17.4) | −22 / −3 / +27 (19.5) |
| synthetic-650 | −2 / −0 / +1 (1.1) | −7 / +1 / +1 (4.0) | +2 / +3 / +4 (0.9) | −16 / −11 / −5 (4.4) | −8 / −4 / −1 (2.8) |
| hono-context | −9 / +65 / +66 (29.2) | −30 / +23 / +44 (30.2) | −29 / +3 / +27 (21.0) | +7 / +33 / +192 (76.9) | +57 / +75 / +218 (60.6) |
| query-client | −3 / +3 / +16 (6.5) | −24 / −18 / −0 (8.5) | −23 / −9 / +1 (8.7) | −14 / −10 / −6 (3.0) | −0 / +13 / +25 (9.9) |
| vite-server | −1 / +2 / +4 (1.7) | out of memory | — | −16 / −13 / −9 (3.0) | −6 / +3 / +9 (6.1) |

**Medium graphs:** the seed decides the outcome. On Hono the same candidate goes from −30 % to +44 % (C4-Direct) and
from +7 % to +192 % (fCoSE). On demo-d1 fCoSE goes from +2 % to +204 %.

A single-seed force layout is not a product candidate. The full seed table, including File level and `rawSum`, is in
`raw/raw2/tables.md` §4.

## C5-lite (guarded hybrid)

**Mechanism.**
1. Member-aware card order and the C2A hybrid container orders, with uniform weights.
2. **Local guard:** per file / folder / root container, keep the candidate order only if its weighted-Manhattan proxy
   cost is not worse than C0's.
3. **Global guard:** crossings ≤ C0 and through-node edges ≤ C0, otherwise fall back to B (card order only),
   otherwise to C0.

Product gaps, sizes, padding and anchors are unchanged: the product packer places everything.

| graph | level | guard outcome | crossings | through | length | bends | area | layout ms |
|---|---|---|---|---|---|---|---|---|
| anchor-fixture | Symbol | → C0 | 0 | 0 | 0 | 0 | 0 | 10 |
| demo-d1 | Symbol | → B | 0 | 0 | 0 | 0 | 0 | 15 |
| demo-d2 | Symbol | C5-lite | −29.9 % | 0 | +0.4 % | +18.5 % | +9.5 % | 20 |
| synthetic-650 | Symbol | → C0 | 0 | 0 | 0 | 0 | 0 | 307 |
| hono-context | Symbol | → B | −11.4 % | −25.2 % | −5.1 % | **+180.7 %** | −6.8 % | 108 |
| vite-server | Symbol | → C0 | 0 | 0 | 0 | 0 | 0 | 2,074 |
| **query-client (holdout)** | Symbol | C5-lite | **−9.3 %** | **−10.7 %** | **−12.7 %** | −6.7 % | **+23.6 %** | 204 |
| anchor-fixture | File | → B | 0 | 0 | 0 | 0 | 0 | 3 |
| demo-d1 | File | C5-lite | −7.6 % | −16.7 % | −26.7 % | — | 0 | 7 |
| demo-d2 | File | C5-lite | 0 | 0 | 0 | 0 | 0 | 9 |
| synthetic-650 | File | C5-lite | −9.5 % | −7.7 % | −3.5 % | **+124 %** | −9.8 % | 155 |
| hono-context | File | C5-lite | −1.1 % | −38.9 % | −12.9 % | +75 % | −3.7 % | 31 |
| vite-server | File | → B | 0 | 0 | 0 | 0 | 0 | 974 |
| **query-client (holdout)** | File | C5-lite | **−33.8 %** | −3.0 % | **−26.5 %** | −22.7 % | 0 | 38 |

**Never worse than C0 on crossings or through-node edges.** This is by construction: the global guard. Length is never
worse than C0 by more than +0.4 %.

**Not guarded:**
- **bends:** Hono Symbol +181 %, 650 File +124 %;
- **area:** query Symbol +24 %.

C2B must add both to the guard (see 08).

**Cost:** 3–307 ms on graphs up to 650 nodes, 2.1 s on vite Symbol. That is lab Node time and includes running the
product layout several times. It must run off the frame path (06).

## C8 — guarded multi-candidate selection

The rule was fixed in the `analyze2.py` header before the full batch finished.

**Gates**
- hard constraints pass, relation set = C0;
- crossings ≤ C0, through-node edges ≤ C0;
- area ≤ 1.5 × C0;
- Symbol min card gap ≥ 32 px.

**Choice:** fewest crossings, then through-node edges, then length.

**Pools**
- **F-full:** C0, C5-lite, C4-Direct(+compact) and fCoSE(+compact) over all seeds, ELK RIGHT(+compact). 24 runs at
  Symbol, 16 at File.
- **F-lite:** C0, C5-lite, ELK RIGHT +compact.

**Cost:** layout time of every evaluated run, each simulation counted once. A cost-accounting bug found while writing
this report (ELK missing from F-lite, compaction bases counted twice in F-full) was fixed. The numbers below are after
the fix.

### Pre-declared rule (primary result)

| graph | level | F-full choice | Δ crossings / through / length / area | cost ms | F-lite choice | cost ms |
|---|---|---|---|---|---|---|
| anchor-fixture | Symbol | fCoSE+compact s3 | −46 / −64 / −38 / −19 | 439 | C0 | 263 |
| anchor-fixture | File | fCoSE+compact s3 | 0 / −100 / −9 / +7 | 48 | C0 | 23 |
| demo-d1 | Symbol | C0 | 0 | 596 | C0 | 297 |
| demo-d1 | File | fCoSE+compact s2 | −11 / −50 / −26 / +7 | 114 | C5-lite | 60 |
| demo-d2 | Symbol | C4-Direct+compact s3 | −34 / 0 / −27 / +13 | 745 | C5-lite | 379 |
| demo-d2 | File | C4-Direct+compact s1 | −36 / −11 / +1 / +8 | 152 | C0 | 77 |
| synthetic-650 | Symbol | C0 | 0 | 6,786 | C0 | 4,229 |
| synthetic-650 | File | C5-lite | −10 / −8 / −4 / −10 | 4,331 | C5-lite | 3,223 |
| hono-context | Symbol | C5-lite (→B) | −11 / −25 / −5 / −7 | 4,620 | C5-lite (→B) | 1,516 |
| hono-context | File | fCoSE s1 | −55 / −67 / −30 / +23 | 178 | C5-lite | 85 |
| vite-server | Symbol | C0 | 0 | 32,388 | C0 | 2,074 * |
| vite-server | File | C0 | 0 | 3,337 | C0 | 974 * |
| **query-client** | Symbol | **C5-lite** | −9 / −11 / −13 / +24 | 9,027 | **C5-lite** | 1,662 |
| **query-client** | File | **C5-lite** | −34 / −3 / −27 / 0 | 232 | **C5-lite** | 111 |

\* For vite, ELK did not finish, so F-lite had 2 members.

### Post-hoc sensitivity (added after the results; not the primary result)

**The artefact.** Every compacted candidate ends at a min card gap of **31.99 px**. That is a float residue of the
legalize step, so the pre-declared gate (≥ 32) rejects them by 0.01 px.

**The test.** Relaxing only that gate to ≥ 31.5 px changes 3 choices:
- **query-client Symbol:**
  - F-lite → **ELK RIGHT +compact**: −15.7 / −4.2 / −21.1 / area −7.0;
  - F-full → C4-Direct+compact s2: −19.9 / −5.4 / −23.1 / area +22.5;
- **fixture Symbol F-full:** → fCoSE+compact s5.

All other choices are unchanged. Full table in `raw/raw2/tables.md` §6.

## Answer to RQ5

1. **Multi-candidate selection does contain force instability:**
   - the gates never let a worse-than-C0 result through;
   - F-full finds larger wins than C5-lite on the small graphs (fixture, demo-d2, Hono File).
2. **The cost is high, and on the larger graphs it buys nothing:**
   - **650 Symbol, Hono Symbol, vite:** F-full picks the same as F-lite, at 1.6–16× the cost of F-lite (22–43× the cost of C5-lite
     alone);
   - **holdout, pre-declared rule:** F-full picks **C5-lite**, at 9.0 s vs 1.7 s for F-lite and 0.2 s for C5-lite
     alone.
3. **F-lite adds ELK +compact to C5-lite.** Under the pre-declared rule it never chose ELK. With the gap tolerance it
   chose ELK once (query Symbol), for −6 pp more crossings than C5-lite. Its cost is 1.4–4 s more on 255+ node graphs.
4. **Guarded force is not better than the guarded hybrid at an interactive cost.** C5-lite gives most of what the
   guarded selection gives on the graphs that matter (Hono, query, 650) for 1–10 % of the cost.
