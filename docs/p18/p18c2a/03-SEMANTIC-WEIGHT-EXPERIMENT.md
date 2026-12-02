# 03 — Semantic weight experiment (C4)

## Weight model

Weights apply to card-level pairs (a member row's relation counts for its card) and use the real contract kinds. A
pair's weight is Σ over its relations of `w[kind]`, then:

- **multiplicity** `log`: `log(1 + Σ)` against hub over-attraction, or `sum`: raw;
- **degreeNormalize**: divide by `sqrt(deg(a)·deg(b))`, which damps hubs.

Kinds with no contract (extends / implements) appear as `references`, plus `calls` / `dataflow` for `super`.

**Presets** (`WEIGHT_PRESETS`):

| preset | calls | constructs | dataflow | updates | references | multiplicity | degree-norm |
|---|---|---|---|---|---|---|---|
| uniform | 1 | 1 | 1 | 1 | 1 | log | no |
| calls | 2 | 1.5 | 0.5 | 0.75 | 0.5 | log | no |
| dataflow | 0.75 | 1 | 2 | 1.5 | 0.5 | log | no |
| balanced | 2 | 1.5 | 1.5 | 1 | 0.75 | log | no |
| degreeNorm | 1 | 1 | 1 | 1 | 1 | log | **yes** |
| rawSum | 1 | 1 | 1 | 1 | 1 | **sum** | no |

**Sensitivity:** `calls` = 0.25 / 1 / 4 on top of `balanced`.

## Results (Symbol level, crossings change vs C0; full tables in `raw/*.json`, 04)

| graph | uniform (C3) | calls | dataflow | balanced | degreeNorm | rawSum | calls=0.25 | calls=4 |
|---|---|---|---|---|---|---|---|---|
| anchor-fixture (val) | −51.6 % | −56.8 % | −56.8 % | −56.8 % | −54.0 % | −53.7 % | −51.6 % | −51.6 % |
| demo-d1 (tune) | +70.3 % | +96.4 % | +93.5 % | +84.1 % | +8.7 % | +17.4 % | +58.0 % | +17.4 % |
| demo-d2 (tune) | +7.9 % | −1.4 % | −10.9 % | +5.6 % | **−45.9 %** | −3.2 % | +1.6 % | −48.0 % |
| synthetic-650 (tune) | −0.1 % | +8.6 % | +8.6 % | +8.6 % | −1.7 % | −11.8 % | +1.9 % | −10.8 % |
| hono-context (val) | +59.0 % | +12.9 % | +9.1 % | **+113.5 %** | −12.6 % | **−17.8 %** (length −45 %) | +108 % | +104 % |
| vite-server (val) | +2.4 % | −3.2 % | −4.5 % | +4.8 % | +2.8 % | +2.9 % | +3.3 % | +2.8 % |

**Seeds** (C3 uniform, 5 seeds, crossings change):

| graph | seed range | note |
|---|---|---|
| fixture | −51.6 % for all seeds | identical |
| demo-d1 | +60 … +70 % | — |
| demo-d2 | −3.7 … +7.9 % | — |
| synthetic-650 | −1.7 … +0.9 % | — |
| **hono** | **−9.1 … +65.8 %** | length −38.8 … +9.9 % |
| vite | −0.6 … +4.9 % | — |

## Findings

1. **Weights are not a robust knob.** On the same graph, presets move crossings from −18 % to +114 % (Hono). On
   another graph the ranking reverses: `calls` helps Hono's length (−31 %) and is the worst on demo-d1 (+96 %
   crossings). Any preset tuned on the demo graphs (tuning set) fails on a validation graph.
2. **Kinds barely matter on small graphs.** On the fixture, calls / dataflow / balanced give *identical* layouts: with
   few relations per pair, the log multiplicity and the rounding to columns erase the differences.
3. **Multi-relation over-attraction is real.** `rawSum` pulls tightly coupled pairs together and gives the best Hono
   length (−45 %), but bends rise +190 % and demo-d1 gets worse. `log` caps it; neither is uniformly better.
4. **Hubs.** `degreeNorm` is the most consistent force variant: best on demo-d2, positive on fixture and Hono, close to
   0 on 650 and Vite. Without it, a hub (CheckoutService, Hono `context.ts`) pulls every partner and pushes unrelated
   groups outward. Area +25 % on the fixture with the plain presets.
5. **Cycles / SCCs.** With a force method they need no treatment, but the order between members of a strong component
   is arbitrary, decided by the seed. That is one source of the seed variance on Hono, whose `context ↔ request ↔
   hono-base` relations form cycles. Layered (C1) breaks cycles by DFS and is deterministic but arbitrary too.
6. **Isolated nodes** have no pull; force leaves them where the seed put them. Barycenter and layered keep their
   product position (a stable tie-break by the baseline order).
7. **Direction** (call vs reference) is used only by layered (C1 / C5 cards). Force and barycenter are undirected.

**Verdict for C4.** Semantic weights do not give a reliable gain. If C2B uses weights at all, it should use `uniform`
or `degreeNorm` with `log` multiplicity, and no user-facing weight sliders in the product. The sliders stay in the
playground for exploration only.
