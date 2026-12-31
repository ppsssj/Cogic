# Q2 Constructor: verification record (2026-12-31)

Before = `dfb4b3e`; after = `feat/q2-constructor` (PR #131). One HTML report with the before / after screens and every result below: `docs/post-study/q2/report.cjs` builds it (`node report.cjs <out.html> <inputs>`); the run's copy is `C:\dev\q3-u5-out\q2-report\Q2-constructor-report.html`. Interim survey, 25 respondents; not a final result.

## Results
| Check | Result |
|---|---|
| `npm run verify:screens -- --export --baseline <dfb4b3e build>` (both renderers; run alone, resource guard on) | **94/94**: the existing 48 and the 46 constructor checks |
| Host suite `npm test` (real VS Code Host, run alone afterwards) | **727 passing**, exit 0, 46 s |
| Pure tests (PR check) | 78 files, 743 passing; lint 0 errors (93 / 7 warnings, unchanged) |
| Analysis: intended changes against regressions | `docs/post-study/q2/regression.cjs`: with every constructor node collapsed into its class the payload equals the base on the demo, Hono (4 files), fixture-650 and the ctor fixtures; the only extra rule is the inherited-constructor retarget (2 edges, matched and counted); deterministic; cache cold = warm |
| ACC-02 | 12/12 exact on the base and on this build |
| Cold / Warm and payload | below; timing and equality are different measurements |

## The automatic regression test (`e2e/screens/ctor-checks.mjs`, `--only ctor`, part of the full run)
Fixture `e2e/screens/fixtures/ctor` (the survey's `notebook.ts`, `shop.ts` + `book.ts` + `util.ts` for another file, `complex.ts`: eight classes, six constructors). Both renderers:
- N1-N2: a class card shows `constructor()` exactly when it shows `open()` at every zoom step from Folder to Symbol; the same x, width, height as a method row.
- N3: the argument edge ends on the constructor row; `constructs` on the class card, not on a row.
- N4-N7: selection (Inspector `Notebook.constructor`, kind `constructor`, signature), Focus, Multi-Focus (Ctrl+click), source jump (the declaration's own range, as a method's).
- K1-K5 (other file): the constructor is a row; a call written in its body starts on its row; hiding the file aggregates the two argument relations (x2) and removes the rows; showing it brings them back. The aggregation of every relation in every collapsed state is a pure test (`ctorProjection.test.ts`).
- X1-X4 (complex): six of eight classes show a constructor, none for `Plain` / `Inherited`; no card overlaps; every argument edge ends on a constructor row; both renderers draw the same rows.
- W1-W5 renderer switch at run time and back; E1-E3 SVG, HTML report and JPG exports.
A check that cannot pass today is a NOTE with the measured value, never a PASS (K3b, below).

## Cold / Warm (median ms, min to max of 6 alternating fresh-process rounds)
Intel i7-9700F 3.0 GHz, 16 GB, Windows 11, Node 22.16, other applications open (background load 5 to 40 %): base then new, cold = first call after clearing the analyzer caches, warm = mean of calls 2 to 4.
| project | cold base | cold new | warm base | warm new | nodes | edges |
|---|---|---|---|---|---|---|
| demo checkout | 1130 | 1037 | 88.5 | 88.5 | 18 to 19 | 42 to 44 |
| Hono cookie (no class constructor) | 2087 | 2103 | 227 | 224 | 21 | 64 |
| Hono hono-base | 2608 | 2723 | 705 | 677 | 57 to 58 | 166 to 171 |
| Hono context | 2175 | 2218 | 302 | 304 | 65 to 66 | 172 to 173 |
| ctor complex | 1115 | 983 | 85.5 | 85 | 17 to 23 | 31 |
Reading: base and new differ by less than the spread of either (outliers are other load on the PC). No timing change is measurable; none is expected (one more node per class that declares a constructor). This is not a claim of speed against any other PC.

## Payload growth by cause (`docs/post-study/q2/payload.cjs`)
| project | base bytes | new bytes | delta | constructor nodes (bytes) | edge bytes delta |
|---|---|---|---|---|---|
| demo checkout | 24569 | 25904 | +1335 (+5.4 %) | 1 (581) | +754 (2 edges split) |
| hono-base | 80217 | 82324 | +2107 (+2.6 %) | 1 (625) | +1482 (5 edges split) |
| hono-context | 79423 | 80331 | +908 (+1.1 %) | 1 (616) | +292 (1 split) |
| ctor complex | 19549 | 22775 | +3226 (+16.5 %) | 6 (3178) | +48 |
Cause: the constructor node itself (about 600 bytes: id, name, file, range, signature, parameters) and the edges that split in two where a relation was one class-owned edge and is now class-owned plus constructor-owned. The edge id length does not change. 0 bytes where no analysed file declares a constructor.

## Open finding: a constructor in another file (reported, not fixed)
`shop.ts`: `new Book("Daily", 120)`; `Book` and its constructor in `book.ts`. `constructs` ends at the class (correct); the two argument relations end at the **class card header**, not on `constructor()` (NOTE K3b: 0 of 2), although the constructor node is in the graph (depth 2 or more).
- Cause: for a class in another file the analyzer makes an external node at the class declaration; the display graph replaces an external node by the analysed node at the same declaration (`resolveExternalDuplicates`), the class; the constructor has its own declaration position, so nothing resolves to it.
- Scope: only a `new` / `super` across files whose class file is analysed. A class whose file is not analysed (depth too small, outside the workspace) has no constructor node and ending at the external class node is right. Same-file `new`, the constructor's body relations and a same-file inherited constructor are not affected. A derived class in one file whose base constructor is in another would end at the derived class.
- Proposed fix (needs the owner's decision): in `resolveExternalDuplicates`, re-target a `dataflow` edge whose target resolves to a class that has a constructor member to that constructor, recording `resolvedFrom`. No analysis-payload change.

## Remaining limits
Parameter-property modifiers are not in `sig`; a class with no declared constructor shows none; the card of a class with a constructor has one more row also under the default policy (analysis change); a class with only a constructor becomes a class card. Not measured: frame time, GPU memory. Q4 (anonymous callbacks) is not implemented.
