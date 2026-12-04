# P18-C2A2 — 07 Final candidate selection

## The 8 questions

**1. Is C4-Direct better than C4-Order?**
- On crossings and through-node edges, more often than not: Symbol 4 / 6 graphs, File 4 / 6.
- As a layout, no:
  - free coordinates grow the area 37–88× on 255+ node graphs;
  - compaction brings the area back but gives the crossing gain back on 4 / 6 graphs;
  - it runs out of memory on vite.
- (02)

**2. Did packing limit force?**
- Partly. The raw simulation (S1, not a valid layout) beats C0 on 5 / 6 graphs.
- The largest loss comes from **group containment** (S3, +54 % / +77 % crossings on 650 / Hono), not from the
  row-major packer.
- Order-only packing loses the 2D neighbourhood. Coordinates lose to the hierarchy. (01)

**3. Are fCoSE or ELK better than our own implementations?** Both libraries really ran: fCoSE 2.2.0 and elkjs 0.12.2.
- **ELK Layered** is the best single candidate on Hono Symbol: −38 % crossings, −30 % through, −75 % bends.
  - It pays +32 % length and +86 % area.
  - It does not help on demo-d1 or on vite (+3 %); vite did not finish within 30 min.
- **fCoSE** is better than our force on area, but seed-unstable: Hono +7 … +192 %.
- Neither beats C0 on crossings, through, length and area together on any graph of 255+ nodes. (03)

**4. Does semantic weighting add anything?**
- No independent effect. The kind presets differ by ≤ 14 pp, inside seed noise, and none beats uniform on the holdout.
- Degree normalization (a count effect) matters most, but it inflates length on large graphs.
- C2A doc 03's preset table was wrong; erratum in 04.

**5. Is guarded force better than the hybrid?**
- On small graphs, the guarded multi-candidate selection (C8 F-full) finds larger wins: fixture, demo-d2, Hono File.
- On Hono Symbol, 650, vite and the **holdout** it picks C5-lite or C0, at 22–43× the cost of C5-lite.
- At an interactive cost, **no**. (05)

**6. Is it feasible at scale?**
- **C5-lite:** ≤ 0.3 s up to 650 nodes, 2.1 s on vite.
- **ELK:** 1.4–3.9 s; vite did not finish.
- **C4-Direct:** out of memory on vite. **fCoSE:** 12.6 s on vite.
- All of these are off-frame-path work only. The P18-C1 650-node p95 frame issue (25.8 ms vs 10 ms) is unrelated and
  stays open. (06)

**7. Can exploration position and hierarchy be kept?**
- **Hierarchy:** yes; membership and containment are hard constraints and passed on all 1,064 layout rows.
- **Position:**
  - yes with sticky per-container orders, which is C5-lite's mechanism: 100 % kept in C2A;
  - for coordinate layouts, only with sticky coordinates plus a per-state cache. Chained sticky steps drift 744–4,215
    px over a round trip.
  - Recompute-per-step is not acceptable for coordinate layouts. (06)

**8. Is the gain worth integrating?**
- **For C5-lite, yes, with modest expectations.** On the holdout:
  - **Symbol:** −9.3 % crossings, −10.7 % through, −12.7 % length; area +24 %;
  - **File:** −33.8 % crossings, −26.5 % length.
- It is never worse than C0 on crossings or through-node edges, by construction.
- Bends and area are not yet guarded. C2B adds those guards.

## Options

| option | content | verdict |
|---|---|---|
| **A** | **Guarded C5-lite:** member-aware cards + hybrid container orders, local + global guard, fallback B → C0, sticky orders | **Recommended for P18-C2B** |
| B | Card ordering only | Kept as A's first fallback level, not as the target |
| C | Keep the current layout | A's last fallback; the decision if the C2B live check shows no gain |
| D | Guarded direct force | Not now: area / containment loss, seed instability, memory on vite |
| E | Library-based (ELK or fCoSE) | Not now. ELK is the most promising for research, but: +86 … +138 % area; 1.4–4 s and a vite timeout; EPL-2.0 licence review; a 1.6 MB bundle in the VSIX; no aspect adaptation |
| F | Limited multi-candidate (C5-lite + ELK+compact) | **Follow-up research only.** Under the pre-declared rule it never chose ELK. With the post-hoc 0.5 px gap tolerance it chose ELK once (query Symbol, −6 pp more). It needs a worker, a cache and the licence review. |

## Best candidate and failures (reported in full)

**Best for integration:** C5-lite (Option A).

**Best single result on a 255+ node graph:** ELK RIGHT on Hono Symbol (−38 % crossings), at +86 % area. It fails the
area gate.

**Failures**
- **C4-Direct on vite:** out of memory (3 GB heap), exit 134.
- **ELK on vite:** process timeout (1,800 s) after 4 Symbol configurations. DOWN, File and reproducibility not run.
- **fCoSE and C4-Direct seed instability** on demo-d1 and Hono (stdev 30–77 pp).
- **The C8 Symbol min-gap gate** rejects every compacted candidate by 0.01 px: a float residue. Reported with the
  pre-declared rule as primary; the tolerance only as a post-hoc sensitivity.
- **A C8 cost-accounting bug** was found and fixed while writing (05).
- **Timing contamination:** a duplicate batch ran concurrently (06).
- **A playground bug:** selecting "(custom)" in the comparison list threw a TypeError. Fixed and screenshots re-taken.

## Development scope vs follow-up research

**P18-C2B (development):** Option A only. See 08.

**Follow-up research (not C2B):**
- ELK Layered as an optional, off-thread "Re-layout (experimental)":
  - licence (EPL-2.0) and bundle review;
  - aspect handling;
  - a vite-scale time budget.
- Degree-normalized force with a length guard.
- A hierarchy-aware force (containment inside the simulation) to avoid the S3 loss.
- An exact-gap legalize: remove the 31.99 px residue.
- Re-measure the guard on new holdouts.
