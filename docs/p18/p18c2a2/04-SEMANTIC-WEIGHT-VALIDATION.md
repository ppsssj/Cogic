# P18-C2A2 — 04 Semantic weight validation (RQ4)

**Question:** does weighting relations by kind (calls, dataflow, …) add anything beyond counting relations and
normalizing by degree?

**Answer: no independent semantic effect was found.**
- The kind presets differ by at most 14 pp in mean crossing change. That is less than the seed spread of the same
  configuration (stdev 10–46 pp on Hono and demo-d1).
- No preset beats `uniform` on the holdout.
- **Degree normalization** (a count effect, not a semantic one) is the factor with the largest effect. It cuts crossings
  on 5 of 6 graphs, but with the `log` / `pair` multiplicities it multiplies total length on 650 and Hono.

## Erratum to P18-C2A doc 03

The preset table in `docs/p18/p18c2a/03-SEMANTIC-WEIGHT-EXPERIMENT.md` does **not** match the code that produced its
numbers. The code is `src/lab.ts WEIGHT_PRESETS`, unchanged since C2A.

| preset | calls | constructs | dataflow | updates | references | multiplicity | degree-norm |
|---|---|---|---|---|---|---|---|
| calls (doc 03 said 2 / 1.5 / 0.5 / 0.75 / 0.5) | **3** | **2** | 0.5 | **1** | 0.5 | log | no |
| dataflow (doc 03 said 0.75 / 1 / 2 / 1.5 / 0.5) | **0.5** | **0.5** | **3** | **1** | 0.5 | log | no |
| balanced (same as doc 03) | 2 | 1.5 | 1.5 | 1 | 0.75 | log | no |
| degreeNorm (doc 03 said uniform weights) | **2** | **1.5** | **1.5** | 1 | **0.75** | log | **yes** |
| rawSum, uniform | as doc 03 | | | | | | |

- The C2A **numbers** are correct for the code. Only the table describing the presets was wrong.
- C2A's "calls = 0.25 / 1 / 4" sensitivity runs were applied on top of `balanced`, as doc 03 says.
- The C2A documents are not edited here; the old experiment materials are kept as they were.

## Design (separates count from semantics)

- **Vehicle:** C4-Direct + compaction, Symbol level, 3 iterations, seeds 1–3.
- **Graphs:** 6 (vite excluded before the run for time).
- **Factors (full factorial, 72 runs per graph):**
  - **multiplicity**, how several relations between one pair count:
    - `pair` = 1 per pair (mean kind weight);
    - `sum` = raw count;
    - `log` = 1 + ln(count);
  - **degree normalization:** weight / sqrt(wdeg(a) · wdeg(b)), where wdeg is the weighted degree; on or off;
  - **semantic weights:** uniform, calls, dataflow, balanced (code values above).
- **Hub control:** `sum` with an attraction cap of 2 or 4 per pair (6 more runs per graph).
- **Direction:** not used. All weights are symmetric, as the spec allows.

## Results — mean change vs C0 over 3 seeds (crossings / through / length, %)

Full table: `raw/raw2/tables.md` §5. Main effects (mean crossings change; averaged over the other factors and seeds):

| factor | level | anchor-fixture | demo-d1 | demo-d2 | synthetic-650 | hono | query (holdout) |
|---|---|---|---|---|---|---|---|
| multiplicity | pair | −26 | −3 | −15 | +6 | +9 | −15 |
| | sum | −12 | +47 | −8 | −13 | +7 | −4 |
| | log | −28 | +14 | −27 | +6 | +9 | −19 |
| degree norm | off | −14 | +49 | −2 | −4 | +19 | −1 |
| | **on** | **−30** | **−10** | **−30** | +3 | **−3** | **−25** |
| semantic | uniform | −26 | +15 | −10 | 0 | +8 | −15 |
| | calls | −18 | +25 | −24 | 0 | +8 | −13 |
| | dataflow | −23 | +26 | −10 | 0 | +9 | −14 |
| | balanced | −21 | +12 | −22 | −1 | +7 | −9 |

**Degree normalization: length side effect** (mean length change with degree-norm on):
- `log` / `pair` · any semantic: 650 **+185 … +286 %**, Hono +12 … +120 %, query −10 … +35 %;
- `sum` · any semantic: 650 +75 … +88 %, the other graphs −39 … +10 %.

**Hub cap** (sum · uniform → cap 2 / cap 4, crossings):

| graph | no cap | cap 2 | cap 4 |
|---|---|---|---|
| anchor-fixture | −5 | +6 | −5 |
| demo-d1 | +54 | −4 | +21 |
| demo-d2 | −15 | +4 | −6 |
| synthetic-650 | −9 | −7 | −6 |
| hono | +43 | +63 | +52 |
| query | +20 | +10 | +10 |

## Reading

1. **Semantic weights.**
   - The largest semantic spread is 14 pp (demo-d2: calls −24 vs uniform/dataflow −10). The same configuration varies
     by more than that over seeds.
   - `balanced` is slightly better than `uniform` on 4 of 6 graphs (1–12 pp), all within seed noise. It is **worse
     on the holdout** (−9 vs −15) and on the fixture.
   - `calls` / `dataflow` follow no pattern that holds across graphs.
   - **No independent semantic effect.**
2. **Count effects.**
   - Degree normalization is the only factor with a consistent sign on crossings (5 of 6 graphs, 16–59 pp; 650 is the exception, +7 pp).
   - It moves hub-connected cards outward, which makes long edges on large graphs. With `sum` multiplicity the length
     cost is smaller, except on 650.
   - Multiplicity on its own has no consistent sign.
3. **Hub cap** helps where `sum` over-attracts (demo-d1, query) and hurts Hono. It is not a reliable knob.
4. **Consequence for selection:**
   - No candidate should depend on semantic weights.
   - C5-lite uses uniform weights.
   - Degree normalization is a possible follow-up for a force-based candidate only, and only with a length guard.
