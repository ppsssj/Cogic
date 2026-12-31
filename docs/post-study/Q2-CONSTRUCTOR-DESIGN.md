# Q2 Constructor: investigation and design proposal (2026-12-31)

Status: **proposal, nothing implemented.** Decisions in section 9 belong to the owner.

## 1. Evidence from the survey (interim, not final)
Source: `agent-harness/docs/AH_11_SURVEY_REQUIREMENTS.md` (figures supplied by the owner, 25 valid respondents so far, not recomputed here, not a final result).
- Preference: existing presentation 12 %, alternative 68 %. Ease of understanding (mean): existing 3.76, alternative 4.24.
- Problem stated there: the class presentation hides the constructor and the arguments passed to it.
- **Not found, so not used:** the survey's code example, the exact wording and picture of the existing and the alternative presentation, and the free-text feedback. No repository or folder I can read holds them (searched `Cogic`, `agent-harness`, `harness-opt`, `legacy-repos`; the survey build is protected and was not opened). The alternative is therefore known only as "a Constructor card plus the argument-passing relations in the detail presentation". If the free-text comments exist, they should be read before the final choice in section 5.

## 2. What Cogic does today (read from the code, and measured with the analyzer on a probe file)
Probe: `Money` (parameter properties, default value), `Cart` (private parameter property, optional parameter), `Plain` (no constructor), `Base` / `Child extends Base` with `super(label)`, `Inherit extends Base` (no own constructor), `Over` (two overload signatures), and a function `build` that does `new` on each. Probe script: `docs/post-study/q2/probe.cjs` (read-only, uses the test helper `analyzeFiles`).

| Question | Today |
|---|---|
| Is a constructor a graph node? | **No.** `GraphNodeKind` is file / function / method / class / interface / external. The analyzer comment says "constructors are not graph nodes". Class nodes carry no `sig`. |
| Declaration and creation | `new C(...)` gives one `constructs` edge from the enclosing function to the class node, with every `new` position in `sites[]` (COMP-S3). One edge per class and owner, not per call. |
| Ownership | The constructor body and instance field initialisers are owned by the class node: relations written inside a constructor start at the class. A method is a node with `parentId` = the class. |
| Explicit vs default constructor | **Not distinguishable.** `new Plain()` (no constructor) and a class with `constructor() {}` give the same edge and nothing on the class node. |
| Arguments and parameters | One `dataflow` edge per argument, from the owner to the **class node**, label `param <- argument` (`amount <- 10`, `currency <- "USD"`), key `arg#index`, site = the argument position. The checker picks the signature, so overloads are right (`Over("s")` gives `a <- "s"`; `Over(1, 2)` gives `a <- 1`, `b <- 2`) and an inherited constructor is right (`Inherit("y")` gives `name <- "y"`). |
| What is **not** in the payload | The declared parameter list of a constructor (so unused or optional parameters, types, defaults, parameter-property modifiers), "explicit / default / inherited", which base class an inherited constructor comes from, the constructor's own source range, and which arguments belong to which `new` (a `dataflow` site is an argument position, not tied to its `new`). |
| `super(...)` | A `calls` edge Child to Base plus a `dataflow` edge (`name <- label`); it is not a `constructs` edge. |
| Folder / File / Symbol | A class is a card with its methods as member rows (Symbol). Constructors appear nowhere. Folder and File aggregate; the `constructs` relation is aggregated like any other. |
| Focus Detail | `detailContentOf` returns **null for a class**, so a focused class card is not expanded; functions, methods and interfaces get parameter and return lines. |
| Inspector | A relation reads "X creates C." and the node lists "Creates From This Node" / "Created By"; the arguments appear as separate "Arguments Passed" items. Nothing groups them per `new`, and nothing shows the constructor's parameters. |
| WebGL and React Flow | Both draw the same card model, both take `detail.lines` from the shared `focusDetail.ts`; the Inspector is shared. A change made through these shared parts is consistent by construction. |

## 3. Options
| | Option | Gain | Cost / risk |
|---|---|---|---|
| A | **Constructor as a graph node** (a card, owned by the class, as the survey's alternative suggests) | Literal match with the survey | New node kind: touches layout, node counts and the density index, filters, hit testing, aggregation, edge endpoints (every `constructs` and argument edge would re-target), the relation sets against v0.3.0, and the protected layout / routes. The largest change by far. |
| B | A constructor row in the class card, always visible at Symbol | Always seen | Changes the size of every class card at Symbol, so the layout moves (protected). |
| **C (proposed)** | **Constructor lines in the class's Focus Detail and in the Inspector; relations stay on the class** | Shows exactly what the survey says is missing (constructor and its arguments) in the detail presentation, where users expect extra information; zero layout change at rest; both renderers through shared code | Needs the constructor's parameters in the payload (an optional field) |
| D | An edge label on the `constructs` relation at the readable zoom (the Q3 props label for arguments) | The arguments on the graph itself | Needs the arguments tied to each `new`; one more label to place; only after C if the survey comments ask for it |

## 4. Proposed design (option C)
1. **Data (analyzer, optional, class nodes only).** `GraphNode.ctor?: { kind: "explicit" | "default" | "inherited"; from?: string /* base class id when inherited */; params: Array<{ name; type; optional?; rest?; property?: "public" | "protected" | "private" | "readonly" ... }>; overloads?: number; range?: ... }`. Absent on every other node and when the class cannot be resolved. `explicit` lists the declared parameters (the implementation signature, or the overload signatures when present); `default` has none; `inherited` points to the base whose constructor is used.
2. **Focus Detail of a class.** `detailContentOf` stops returning null for a class that has `ctor`. Lines: `constructor(amount: number, currency?: string)`, one line per parameter with its parameter-property modifier, or `default constructor` / `inherited from Base(name: string)`. Same line mechanism and the same size rules (`DETAIL_METRICS`, 12-line cap), so both renderers draw it with no new drawing code beyond a line style.
3. **Inspector.** In a class's Inspector, a "Constructor" section (same data, with a jump to its source range). In a `constructs` relation (single and in the aggregated panel), the use sites listed like the props use sites: per `new`, the arguments against the parameters (`amount <- 10`).
4. **Zoom layers.** Folder and File: unchanged. Symbol: unchanged by default (a class card is as it is; no row, no extra card). Detail (Focus): the constructor lines above. Zoom alone never expands anything.
5. **Relations.** No relation is added, removed or re-targeted (`constructs` and argument edges still end at the class node). `super(...)` stays a `calls` edge; the Inspector words it "calls the base constructor".
6. **Argument-per-`new` link.** Needed by the Inspector (point 3) and by a later option D: attach the arguments to each site, `EdgeSite.args?: Array<{ param; text }>`, optional and capped like `sites[]` (a second optional field). Without it the Inspector could only list the `dataflow` edges as today.
7. **Not in scope:** a constructor node, layout or route changes, a zoom policy, label placement of arguments on the graph (option D, later).

## 5. Why not copy the survey's alternative as it is
The survey result says users want the constructor and its arguments visible in the detail presentation. A separate card (option A) is one way to give that, and a costly one for this graph: it changes what a node is. Option C gives the same information in the detail form Cogic already has (Focus Detail, Inspector), keeps the compact class card the survey's own requirement asks for when zoomed out ("keep the compact class presentation"), and does not touch layout. The survey's wording and picture were not available (section 1), so the match to what respondents saw is not confirmed.

## 6. Expected change scope (option C)
- `src/shared/protocol.ts`: optional `GraphNode.ctor`, optional `EdgeSite.args` (the first analyzer / `GraphPayload` change since COMP-S3; needs the owner's approval).
- `src/analyzer/analyze.ts`: fill `ctor` for classes (explicit, default, inherited, overloads, parameter properties); fill `sites[].args` for `constructs` (and the matching `dataflow` sites). No relation is created or removed.
- `src/shared/focusDetail.ts` (+ tests), `Inspector.tsx` / `AggregatePanel.tsx` (+ a small list component), one line style in each renderer's detail drawing.
- Tests: analyzer unit tests with fixtures; pure tests for the detail lines; screen fixture for both renderers.
- Size of the payload: a few fields per class and per `new` site; to be measured (COMP-S3 added 15 to 18 %).

## 7. Verification criteria (decided before implementing)
1. **Relations unchanged:** identical relation sets (ids, kinds, source, target, labels, sites) against the current head on: the analyzer fixtures, `docs/demo-workspace`, Hono cd50668, `fixture-650`, with only `ctor` and `args` added; and against the frozen v0.3.0 analyser as COMP-S3 did.
2. ACC-02 12/12 before and after; COMP-S3 recovery numbers unchanged; analysis cache cold / warm identical and deterministic (two runs, same payload bytes); payload and Cold / Warm time reported before and after on the same PC.
3. Analyzer cases: explicit, `constructor() {}`, none, inherited (one and two levels), overloads, parameter properties (each modifier), optional, default, rest, generic class, abstract class, class expression, anonymous class, `new` with spread, `super(...)`, constructor in a `.js` file.
4. Pure tests: detail lines text, cap and "n more", class without `ctor` unchanged (null), function / method / interface Detail unchanged (golden).
5. Screens (`verify:screens` extended with a constructor fixture), WebGL and React Flow: zoomed out unchanged (pixel-compare of the card at Folder / File / Symbol before and after); Focus on a class shows the constructor lines, the same text in both; Inspector and Focus Detail agree; layer pinning, Alt / Ctrl zoom, exports unchanged; no frame-time regression on the same PC.
6. Honest limits stated: a parameter type that the checker prints with `any`, a dynamically built class, a decorated constructor parameter (Q5 territory).

## 8. Risks
- The analyzer change is the first since COMP-S3: it needs the relation re-verification of the list above.
- "Inherited" needs a correct base lookup across files and external bases (a base outside the workspace: `from` unknown, say so).
- A Focus Detail on a class makes the class card taller; `expansionLayout` already moves only what overlaps, but a class with many member rows is already tall: check on a real class (Hono `Context`).
- No survey wording or comments, so the "alternative" is inferred from the requirement text.

## 9. Decisions for the owner
1. Approve the optional analyzer / `GraphPayload` fields (`GraphNode.ctor`, `EdgeSite.args`)? If not: a reduced version using only today's data (the argument labels, no declared parameter list, no explicit / default distinction).
2. Option C as the first step (and D, the edge label, only if the survey comments ask for it), or a constructor node (A)?
3. Supply the survey's code example, the two presentations and the free-text comments, so the design can be checked against what respondents saw.
