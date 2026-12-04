# P18-C3B Phase 2 — edge-aware local layout moves (lab architecture)

Lab only (`docs/p18/layout-lab/src/c3b-local.ts`). No product code moves nodes. Policy and parameters were fixed in
`layout-lab/raw-c3b/PREREGISTRATION.md` before the first run.

## Pipeline

1. **Existing layout.** Cogic's layout of the Symbol state (`layoutWith` → `canvasLayoutBoxes`, aspect 1.6,
   revision 1) = **L0**. No other layout algorithm is run.
2. **Route quality.** Canonical routes (`drawnRoutes`, the product's canonical routes), and for each route
   `analyzeRoute` over the product obstacle model (`routeObstaclesOf`, with the §13 header fix):
   - through-node hits;
   - blockers;
   - crossing grid;
   - length.
3. **Blockers.** The owners that the most routes pass through (cards or groups), the top 6 per round. Chosen by
   measured blocking, not by fan-in or fan-out.
4. **Candidates per blocker:**

   | kind | move |
   |---|---|
   | L1 translate | the blocker (card or group, with all its descendants) by 16 / 32 / 64 / 128 px in 4 directions |
   | L2 swap | the blocker card with one of its 2 nearest sibling cards in the same file (position exchange) |
   | L3 corridor | the blocker's later siblings in its file shifted right or down by 32 / 64 px (widens the channel beside it) |
   | L4 partner | one of the 3 cards at the other end of the most blocked edges, by 32 / 64 / 128 px in 4 directions |

   Every candidate is a bounded set of moves. There are no chains: each round moves the current state once.
5. **Hard constraints** (`legal`), checked before any evaluation:
   - same parent (file / folder membership kept);
   - inside the parent's interior (padding and header band);
   - no overlap with siblings, with a gap of at least 32 px;
   - groups move with all descendants (relative positions kept);
   - sizes, rows, headers, relation ids / direction / kind and anchors unchanged. Anchors are re-derived from the moved
     box exactly as the product does, so P18-B anchors, stubs and lanes keep their meaning.

   **Because parents never grow, the bounding area cannot change.** L3 therefore only uses free space already inside
   the file.
6. **Affected edges only.**
   - The canonical routes are recomputed with `drawnRoutes`: cheap, 14–15 ms on hono / typeorm.
   - Only edges whose commands changed are compared, plus unchanged edges whose bounding box meets a moved obstacle
     (their hits can change).
   - **Δ through-node:** `analyzeRoute` on those.
   - **Δ crossings:** pairs involving a changed edge, against the current crossing grid, with no full-grid rebuild.
   - **Δ length:** changed edges.
7. **Graph-level evaluation.**
   - A candidate is accepted only if **through-node edges fall, crossings do not rise, and total length grows ≤ 1 %**.
     All three are separate rules; units are never summed.
   - The best accepted candidate of a round is the most through-node reduction, then the most crossing reduction.
     It becomes the new state, which is rebuilt in full.
8. **Limits.** At most 8 rounds, the top 6 blockers per round, and a hard stop at 10 s of search time. The L0 baseline
   and the full-state validation are excluded from search time.
   - The number of accepted moves is recorded at 50 / 100 / 250 / 500 / 2,000 / 10,000 ms (anytime result).
   - With no improving move, the original layout is kept.
9. **Final evaluation.** Both L0 and Lopt are measured in full under R0 (canonical) and R3q (the product refined
   batch, `routeBatch` with `ROUTING_CONFIG.refined`). This is the 2×2.

## Incremental vs full validation

- For the first 12 evaluated candidates of each graph, the full state is recomputed (`measureGeometry` over all routes
  before and after), and its Δ is compared with the incremental Δ.
- Results per graph are in `raw-c3b/<graph>.json` → `validation`.

## Lab harness defects found and fixed (no policy change)

The first runs evaluated 0 candidates on large graphs. The search clock was spent on harness overhead:
- the L0 `routeBatch` baseline was counted as search time;
- each candidate did an O(E²) route lookup with JSON comparison;
- the whole crossing grid was rebuilt per candidate.

All three were fixed before the reported runs. The policy, the candidate set and the budgets are unchanged. A
**120 s budget run** on the large graphs is reported separately as a post-hoc **sensitivity** analysis, not as the
pre-registered result.

## Not done in the lab, and why

- **Moves of whole folders and files across the parent's free space** (would grow parents): excluded by the
  no-growth rule, which keeps the area cap at zero.
- **Learning or force-based steps:** excluded (§16).
- **Live product integration:** none. Positions must not change while the user explores, and the results do not
  justify a review-only product mode (see REPORT.md).
