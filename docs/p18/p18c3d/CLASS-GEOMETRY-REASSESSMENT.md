# P18-C3D — class two-column reassessment (spec §9)

**Why it ran.** The pre-registered rule produced ORIENTATION_PARTIAL, and the rule says §9 runs at PARTIAL or READY.
Its limits were fixed in the §9 addendum before the run:
- 2×2 of {S0, S1} × {O0, O4};
- aspects 0.6 / 1.0 / 1.6 / 2.4;
- refined routing;
- O4 limited to 20 candidates / 60 s;
- member rows of two-column classes never re-oriented, because their column fixes their side and a row may not
  reach the other side through the other column.

**Graphs:** typeorm-entity-manager, typeorm-select-qb, typeorm-data-source, and demo-d2 as the small-class control.

**Raw data:** `raw/orient-geometry.json`.

| graph | aspect | 2-col classes | S0: O0 → O4 (refined through / crossings) | S1: O0 → O4 (refined through / crossings) | S1+O4 vs S0+O4 (through / crossings) | O4 switches in S1 |
|---|---|---|---|---|---|---|
| demo-d2 | 0.6 | 3 | 23 / 318 → 23 / 314 | 13 / 354 → 10 / 343 | -57 % / +9 % | 5 |
| demo-d2 | 1 | 3 | 19 / 353 → 19 / 349 | 12 / 379 → 9 / 375 | -53 % / +7 % | 3 |
| demo-d2 | 1.6 | 3 | 7 / 399 → 7 / 412 | 7 / 319 → 7 / 324 | +0 % / -21 % | 1 |
| demo-d2 | 2.4 | 3 | 9 / 425 → 9 / 439 | 8 / 399 → 9 / 384 | +0 % / -13 % | 3 |
| typeorm-data-source | 0.6 | 1 | 120 / 7,536 → 113 / 6,934 | 91 / 8,268 → 91 / 8,262 | -19 % / +19 % | 2 |
| typeorm-data-source | 1 | 1 | 133 / 6,539 → 127 / 6,280 | 86 / 8,798 → 86 / 8,790 | -32 % / +40 % | 1 |
| typeorm-data-source | 1.6 | 1 | 64 / 6,770 → 64 / 6,714 | 119 / 9,322 → 123 / 9,021 | +92 % / +34 % | 5 |
| typeorm-data-source | 2.4 | 1 | 105 / 6,110 → 96 / 5,890 | 105 / 7,944 → 105 / 7,943 | +9 % / +35 % | 1 |
| typeorm-entity-manager | 0.6 | 2 | 203 / 32,252 → 197 / 31,906 | 263 / 27,879 → 265 / 27,731 | +35 % / -13 % | 3 |
| typeorm-entity-manager | 1 | 2 | 194 / 27,457 → 181 / 26,607 | 237 / 29,897 → 235 / 29,666 | +30 % / +11 % | 3 |
| typeorm-entity-manager | 1.6 | 2 | 224 / 27,999 → 192 / 26,982 | 210 / 24,431 → 208 / 24,387 | +8 % / -10 % | 2 |
| typeorm-entity-manager | 2.4 | 2 | 230 / 27,683 → 208 / 26,814 | 252 / 27,266 → 252 / 27,231 | +21 % / +2 % | 1 |
| typeorm-select-qb | 0.6 | 1 | 171 / 95,853 → 162 / 94,632 | 314 / 114,667 → 314 / 114,667 | +94 % / +21 % | 0 |
| typeorm-select-qb | 1 | 1 | 282 / 89,215 → 262 / 85,286 | 283 / 119,829 → 283 / 119,805 | +8 % / +40 % | 1 |
| typeorm-select-qb | 1.6 | 1 | 207 / 96,046 → 202 / 94,854 | 287 / 94,784 → 287 / 94,784 | +42 % / -0 % | 0 |
| typeorm-select-qb | 2.4 | 1 | 233 / 97,502 → 223 / 96,150 | 270 / 98,291 → 270 / 98,291 | +21 % / +2 % | 0 |

## Reading

**The criterion fixed beforehand:** two columns + O4 improves on two columns + O0 if both through-node edges and
crossings fall at a majority of the profiles.

**Result: 4 of 16 runs**: demo-d2 at 0.6 and 1.0, and EntityManager at 1.0 and 1.6, the latter by 2 edges and
< 1 % of crossings. → **GEOMETRY_NOT_ADOPTED stands.**

**Why orientation cannot rescue two columns:**
- The C3C failure mode is a right-column member whose partner lies to the left. The only legal exits of that row are
  its column's border, or the top / bottom for the first and last row. Re-orienting other ports does not create a
  path for it.
- O4 found **0–2 useful switches** on the big classes in S1 (select-qb: 0 at three profiles). The class's own header
  ports are not where the cost is.
- **Against one column + O4**, two columns + O4 is still worse on the TypeORM classes in 12 of 12 runs on through-node
  edges or crossings, often both.

**demo-d2 is the exception.** Its three two-member classes become 2 × 1 cards, and two columns + O4 cuts through-node
edges by about half at 0.6 and 1.0. That is a small-card effect with no bearing on the tall classes that motivated
two columns.

**No further shape exploration** (spec §9 / §12).
