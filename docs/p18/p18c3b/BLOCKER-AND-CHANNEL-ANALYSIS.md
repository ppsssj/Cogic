# P18-C3B — blockers and congested channels

## Where routing alone fails (from C3A2, re-checked here)

The C3A2 lab (`raw-c3a2`, R3q topBlockers, congestedChannels) named these as **hypotheses**:

| graph | top blockers (edges blocked) | busiest channel |
|---|---|---|
| hono | `context.ts` class `Context` (:9216, 135 edges, 1,332 px extra), interfaces at `:2543`, `:7298` | v402, 208 runs |
| query | `types.ts:6066` (74), `QueryClient` (`queryClient.ts:1858`, 67, 6,821 px extra), `types.ts:3118` | — |
| typeorm | `DataSource.ts:21393`, `:23397`, `:19627` | v4748, 113 runs |
| synthetic-650 | `src/f4/l1–l3.ts` functions | — |

## What C3B found

### 1. Part of the "blocking" was a model defect (§13)

- **The typeorm holdout's 0 → 4 through-node regression under refined was not a spatial limit.** Every one of the 4
  edges crossed the header of the collapsed `src/util` folder.
- **The routing model placed headers where the old compatibility style draws them**, a 220 × 46 pill centred on the
  group's top edge. Both renderers draw them with `.cgDesign` inside the group at its top-left.
- **Measured live** (`raw-probe/header-model-vs-live.json`): the model covered
  - 7 % of the drawn header of expanded groups;
  - 91 % of collapsed groups, with a seam between the pill and the collapsed body.
- **Fixed** in `routeObstaclesOf` (commit e194968). Typeorm refined Symbol: 4 → 0 through-node edges, and fallbacks
  49 → 0.
- **After the fix no graph's live through-node count rises under refined** (STABILITY-AND-PERFORMANCE.md).
- **The lab's through-node counts use the corrected model with the header width's upper bound.** That is why they
  are higher than the live metric, which uses the drawn header width.

### 2. The blockers the search actually selected

Each round ranks owners by the number of routes they block in the current state; this is measured, not fan-in. The
moves accepted at the pre-registered budget:

| graph | accepted move | Δ through (search model) | Δ crossings |
|---|---|---|---|
| hono | L1: `Context` (`context.ts:9216`) down 64 px | −8 | −559 |
| query | L1: `types.ts:6066` declaration, 32 px | −12 | −58 |
| typeorm-em | L1: the `src/query-runner` folder left 128 px (8 boxes with descendants) | −4 | −320 |
| excalidraw | L2: swap of `types.ts:10901` with a sibling | −1 | −4 |
| demo-d2 | L3 corridor beside `paymentGateway.ts`, then L4 partner in `pricing` | −2, −1 | −3, −2 |
| demo-d1 | L1: `stock.ts:93`, 32 px | −1 | −1 |
| synthetic-650, typeorm-select-qb, vite, anchor | none (all candidates rejected or the budget ended) | — | — |

**Hypotheses vs findings.**
- The C3A2 hypotheses were right about **where**: `Context`, `types.ts` and the typeorm query-runner / DataSource
  region are the top blockers.
- They were wrong about **how much a move helps**. The single best move removes 1–2 % of the through-node edges.
- `src/f4` on synthetic-650 had no acceptable move: every candidate that cut hits added crossings or was illegal.

### 3. Why local moves cannot do much here

- **The blocking is structural.**
  - The top blockers are large class / interface cards with many member rows in the root file's folder, and the
    edges that pass them connect cards on both sides of them **inside the same file group**.
  - A move within the parent's free space only shifts which card is in the way.
- **The channels are narrow.**
  - The busiest channels carry 100–200 runs between cards that are 32–60 px apart.
  - Widening one (L3) needs free space that the packed file groups do not have, without growing the parent.
  - The no-growth rule rejects most such moves as illegal.
- **The remaining gains need area** (bigger parents, more gap) or **different grouping** (out of scope, §16).
