# Q2 Constructor: verification record (updated 2026-12-31, after the cross-file fix)

Before = `dfb4b3e`; after = `feat/q2-constructor` (PR #131). One HTML report with the before / after screens and every result below: `docs/post-study/q2/report.cjs` builds it (`node report.cjs <out.html> <inputs>`); the run's copy is `C:\dev\q3-u5-out\q2-report\Q2-constructor-report.html`. Interim survey, 25 respondents; not a final result.

## Results
| Check | Result |
|---|---|
| Constructor checks, `npm run verify:screens -- --only ctor` (both renderers) | **58/58**, no NOTE left |
| `verify:screens --quick --baseline <dfb4b3e>` (after the fix) | **26/26** |
| Earlier full `--export --baseline` run (before the cross-file fix) | 94/94 = the existing 48 + 46 constructor checks. Not repeated: the fix is gated by one new edge field (`ctorTarget`) that no fixture of the other 48 checks carries |
| Host suite `npm test` (real VS Code Host, run alone) | **738 passing**, exit 0, 47 s |
| Pure tests | 79 files, **754 passing**; lint 0 errors (93 / 7 warnings, unchanged) |
| Analysis: intended changes against regressions | `docs/post-study/q2/regression.cjs`: with every constructor node collapsed into its class the payload equals the base on the demo, Hono (4 files), fixture-650 and the ctor fixtures; the optional field `ctorTarget` (constructor calls across files: Hono base 2, Hono context 3 edges) is counted apart; the inherited-constructor retargets (2) are matched and counted; deterministic; cache cold = warm |
| ACC-02 | 12/12 exact, base and this build |

## The cross-file constructor (was an open finding, now fixed in this PR)
Problem: `new Book(...)` in `shop.ts`, `Book` in `book.ts` (analysed): the arguments ended at the class header, not on `constructor()`.
Cause: for a class in another file the analyzer makes an external node at the class declaration; the display graph replaces it by the analysed node at the same declaration, the class (`resolveExternalDuplicates`). A method is found by its own declaration; the constructor had no such link, and the payload alone cannot tell that an edge into a class is a constructor argument, nor which class (inherited, several levels, `super`) declares the constructor that runs.
Fix: the analyzer knows the constructor declaration the checker resolved (the implementation with a body, of the class that declares it). On a constructor call whose constructor is not a node of the analysed file, the edge (argument edges, and the `calls` edge of `super(...)`) carries `GraphEdge.ctorTarget { file, pos }` and still ends at the class. `resolveExternalDuplicates` ends an edge at the constructor node found by that declaration, as for a method, only when the edge carries `ctorTarget` and the node is in the graph. No other rule; nothing is re-targeted because a class merely has a constructor.
Cases (pure tests, `src/test/ctorCrossFile.test.ts`, 11): explicit constructor in another file (analysed: on the constructor; not analysed: stays at the external class, no second external node); inherited constructor from another file (ends on the base class's constructor, `constructs` stays at the created class; with the base not analysed it stays at the derived class); several levels; `super(...)` (also through a base that declares none); overloads; a class without a constructor; library classes; an ordinary DATAFLOW (untouched); an edge without `ctorTarget` (untouched, tested on a hand-made graph); two classes of the same name in different files.
Screens (12 checks, both renderers): K3, K3b (arguments on the constructor row, `constructs` on the class), I1 to I5 (inherited constructor from another file, `super` from Sub's constructor row to Book's).

## Cold / Warm (median ms, min to max of 6 alternating fresh-process rounds)
Intel i7-9700F 3.0 GHz, 24 GB, Windows 11, Node 22.16, machine otherwise idle (measured after the 37 GB editor language server of another project was restarted): base then new, cold = first call after clearing the analyzer caches, warm = mean of calls 2 to 4. An earlier series on a busier machine agreed within its spread.
| project | cold base | cold new | warm base | warm new |
|---|---|---|---|---|
| demo checkout | 969 | 938 | 84 | 85 |
| Hono cookie (no constructor) | 1822 | 1907 | 213 | 213 |
| Hono hono-base | 2362 | 2369 | 600 | 606 |
| Hono context | 1998 | 1952 | 272 | 271 |
| ctor complex | 942 | 967 | 81 | 87 |
Reading: base and new differ by less than the spread of either; no timing change is measurable. This is a timing measurement on one PC, not a claim against any other PC; payload equality is the regression above.

## Payload growth by cause (`docs/post-study/q2/payload.cjs`)
| project | base bytes | new bytes | delta | constructor nodes (bytes) | edge bytes delta |
|---|---|---|---|---|---|
| demo checkout | 24569 | 25904 | +1335 (+5.4 %) | 1 (581) | +754 (2 edges split) |
| hono-base | 80217 | 82466 | +2249 (+2.8 %) | 1 (625) | +1624 (5 split + 2 `ctorTarget`) |
| hono-context | 79423 | 80541 | +1118 (+1.4 %) | 1 (616) | +502 (1 split + 3 `ctorTarget`) |
| ctor complex | 19549 | 22775 | +3226 (+16.5 %) | 6 (3178) | +48 |
Cause: the constructor node itself (about 600 bytes), the edges that split between class and constructor owner, and the small `ctorTarget` on a cross-file constructor call. 0 bytes where no analysed file declares a constructor (Hono cookie).

## Remaining limits
Parameter-property modifiers are not in `sig`; a class with no declared constructor shows none; a derived class in one file whose base constructor is in a file that is not analysed ends at the derived class; the card of a class with a constructor has one more row also under the default policy (analysis change); a class with only a constructor becomes a class card. Not measured: frame time, GPU memory. Q4 is not implemented.

## Symbol card expression (a suspected regression of 8ec3259, separate from Q2)
`e2e/screens/card-look.mjs` compares builds on the dense project (Layout.tsx, depth 3): a File-layer group shown by a click, and the Symbol layer at zoom 1.0 and 1.58. Before 8ec3259 the four shown cards are drawn Compact (4/4); 8ec3259, the base `dfb4b3e` and this branch draw 0 of them Compact; React Flow is identical on the base and on this branch in every state; the React Flow CSS of the default card is unchanged since 8ec3259. The card with the caption above and the name in the lower row is the default card in both renderers. Not a regression, not caused by Q2.
