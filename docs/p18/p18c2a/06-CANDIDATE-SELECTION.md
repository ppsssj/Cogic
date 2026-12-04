# 06 — Candidate selection

## Scorecard

Columns 2–4 count wins and losses vs C0 in crossings, total length and through-node edges over the 6 graphs (better or
worse by more than 3 %), computed from `raw/*.json`: 18 comparisons per level.

| candidate | Symbol wins / losses | File wins / losses | validation graphs (fixture, hono, vite) | seed-stable | stable in exploration | compute (Vite Symbol) | complexity |
|---|---|---|---|---|---|---|---|
| C0 baseline | — | — | — | yes | yes | 26 ms | none |
| C2 bary + swap | 6 / 7 | 12 / 4 | hono +92 % crossings | yes | sticky only | 4.8 s | low |
| C1 layered | 4 / 8 | 4 / 6 | vite +21 % | yes | yes | 0.76 s | medium |
| C3 force (seed 1) | 4 / 9 | 5 / 6 | hono −9 … +66 % by seed | **no** | sticky only | 3.4 s | medium |
| C4 degreeNorm | 7 / 5 | — (not run at File) | hono −13 %, vite +3 % | per seed | sticky only | 3.3 s | medium |
| C4 rawSum | 10 / 3 | — (not run at File) | hono −18 % / −45 % len, but bends +190 % | per seed | sticky only | 3.3 s | medium |
| **C5 hybrid balanced** | 7 / 6 | **11 / 5** (uniform: 12 / 4) | hono Symbol −14 % / File −31 %; vite File −4 % len, −12 % through, +7 % crossings | yes | sticky only | 1.8 s (File 0.8 s) | medium |

## What the numbers say

- **No candidate beats the baseline everywhere.** Every one has a validation graph where it is clearly worse in at least
  one metric. Vite, the largest graph, is hard for all: its relations span many folders, and row-major packing cannot
  put all partners near each other.
- **The most reliable gains are at File level and come from group order.** The baseline ignores relations entirely for
  group order (01), and that is where C5 / C2 gain on Hono, demo-d1 and 650.
- **Member-aware card order** (the C5 card part) is the one component with **no regression** in the ablation, and it
  helps most on big real files (Hono: −10 % crossings, −17 % through-node edges).
- **C4 rawSum has the best Symbol-level count (10 / 3)**, but its wins depend on seed and weights (03), and bends rise sharply.
- **Force (C3 / C4) gives the largest single wins and the largest losses.** It depends on seed and weights and is the
  least stable. It is not recommended for the product.
- **Over-weighting side effects:**

  | setting | side effect |
  |---|---|
  | `rawSum` | over-attraction (bends +190 % on Hono) |
  | `balanced` on force | Hono +114 % crossings |
  | `calls` = 4 | swings between −48 % and +104 % |
- **Failure cases to look at in the playground:**
  - C2 swap on Hono Symbol: a hub folder pulled to the centre, wrapping its partners onto other rows;
  - C1 on Vite;
  - C5's tighter card columns (min gap 80 → 32 px): less corridor space for C3 routing.

## Recommendation (for the user to confirm visually)

The data does **not** support picking the best algorithm automatically. My recommendation is a conservative
combination and an explicit choice for the user:

1. **Option A (recommended): C5-lite, sticky.**
   - **Group order:** barycenter + greedy swap (or layered), `uniform` or `degreeNorm` weights with log multiplicity.
     Applied to file groups / sub-folders / tops only.
   - **Card order:** member-aware layered, with the **product's column split and gaps kept** (fixes the 32 px gap).
   - **Safety:** computed once per (root, depth, profile) and on Re-layout, kept as sticky per-container orders. A
     *keep-better guard* per container: accept the candidate order only if the lab metric (crossings, then length) is not
     worse than the path order. This removes the Vite / demo-d2 regressions by construction, at the cost of one extra
     measure per container.
2. **Option B: member-aware card order only.** No group reordering. Smallest change, no regression found, but gains only
   on large files.
3. **Option C: no layout change in C2B.** Move straight to C3 routing (obstacle-aware); revisit layout after C3. The
   through-node and long-edge problems are partly routing problems (01, cause 5).

Not recommended:
- force (C3 / C4) in the product;
- user-facing weight sliders;
- ELK as a product dependency (licence not cleared, sizing model differs, not tested here).

**User decision needed:** A, B or C, after comparing in the playground. Suggested views:
- hono-context / File / C0 vs C5 hybrid balanced;
- hono-context / Symbol / C0 vs C5;
- vite-server / File / C0 vs C5;
- demo-d2 / Symbol / C0 vs C5.
