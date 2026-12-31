# Q2 Constructor: investigation and design (C+), 2026-12-31

Status: design for the Draft implementation PR. Survey figures are interim (25 respondents), not final.

## 1. The survey stimulus (read only)
Source: `ppsssj/cogic-review-workbench`, commit `e1e85820`, `server/g1/content.mjs`, question Q2, version 1.1, `comparison: "layout"` ("same information; where the constructor parameter sits and where the dataflow lands"). Not modified. Interim result: existing 12 %, alternative 68 %; ease 3.76 / 4.24 (`agent-harness/docs/AH_11_SURVEY_REQUIREMENTS.md`, figures supplied by the owner, not recomputed).

Code shown:
```ts
class Notebook { constructor(title: string) { console.log(title); }  open() {} }
function main() { new Notebook("Daily"); }
```
| | Existing (`cur`) | Alternative (`alt`) |
|---|---|---|
| Class card | `Notebook` with a section "constructor parameters" holding the row `title: string`, then the `open` method row | `Notebook` containing a separate **constructor sub-card** with the row `title: string`, then the `open` method row |
| CONSTRUCTS | `main` to `Notebook` | `main` to `Notebook` (the same) |
| DATAFLOW `"Daily"` | lands on the parameter row inside the class card | lands on the `title` row **of the constructor sub-card** |
So the survey compares the same information laid out differently: where the parameter sits and where the dataflow ends. Neither picture is what Cogic draws today (section 2): both show the constructor parameters, today's class card shows none. A change limited to the Inspector or Focus Detail would not reproduce the alternative; the alternative needs the sub-card and the row-level dataflow end in the graph.

## 2. What Cogic does today (analyzer measured on a probe file; code read)
| Question | Today |
|---|---|
| Constructor node | None (`GraphNodeKind`: file, function, method, class, interface, external). Class nodes have no `sig`. |
| `new C(...)` | One `constructs` edge from the enclosing function to the class node; every `new` position in `sites[]`. |
| Arguments | One `dataflow` edge per argument to the **class node**, label `param <- argument`, key `arg#i`, site = the argument position. The checker's chosen signature gives the names, so overloads (`Over("s")` gives `a <- "s"`, `Over(1, 2)` gives `a <- 1`, `b <- 2`) and an inherited constructor (`Inherit("y")` gives `name <- "y"`) are right. |
| Explicit / default / inherited | Not distinguishable. Parameter list, types, optional, default, rest, parameter-property modifiers: not in the payload. Which arguments belong to which `new`: not recorded. |
| `super(...)` | A `calls` edge Child to Base plus a `dataflow` edge; not `constructs`. |
| Ownership | The constructor body and field initialisers are owned by the class node; a method is a node with `parentId` = the class. |
| Class card | A fixed-width card; its member rows (the methods) have one uniform pitch (`CLASS_ROWS` in `graphSizeSpec.ts`: first row 104, row 56.5, pitch 64.5, bottom 11), the same numbers in the layout (`canvasLayout.ts`), the WebGL model (`model.ts`, probed from the React Flow DOM by `styleProbe.ts`) and React Flow (CSS). Edges to a member end on its row handle (`in-child-<id>`); the class's own relations end at its header (`CLASS_HEADER_ANCHOR_Y`). |

## 3. C+: separate the analysis model from the picture
- **Analysis model:** no constructor node. Class nodes and every existing relation stay as they are. Two optional metadata fields are added (section 5).
- **Picture:** the projection adds **synthetic rows** to a class card: a constructor header row and one compact row per parameter, drawn as one inner "constructor" sub-card. The rows are not `GraphNode`s: they have ids of the form `<classId>#ctor<k>` and `<classId>#ctor<k>:p<i>`, exist only in the drawn model, and never reach the analysis, the Inspector's node list, selection, exports' node set or the relation sets.
- **Edges:** `constructs` still ends at the class header. A `dataflow` edge to the class ends on the matching parameter row **only when the analysis says which parameter of which signature it fills** (section 5); otherwise it ends at the class header as today. Nothing is guessed.

### What the rows need from the code (checked)
1. **Variable row heights.** Today every row has the same pitch. A parameter row is shorter (about 28 px against 56.5), so the class-card geometry becomes "a list of rows with heights": one shared function (new, in `graphSizeSpec.ts`) returns the row offsets and the card height from the row list. Four consumers change to use it: the layout (`canvasLayout.ts`, two size lookups), the WebGL model (`model.ts` child boxes and card size; the painter), the route refiner's row obstacles (`routeRefiner.ts`), the React Flow row y used for anchors (`CanvasPane.tsx`), plus React Flow's CSS/markup for the rows. A class card without a constructor row list is computed by the same function with the old numbers: **its size and every number stay identical** (a test pins this).
2. **Handles.** Rows already have `in-child-<id>` handles in both renderers; synthetic rows get them in the same way, and the edge's target handle is the parameter row when mapped.
3. **Interaction.** Clicking a constructor row selects the class (a synthetic row is not a node); its Inspector shows the constructor section.

### Alternatives considered
| | Alternative | Verdict |
|---|---|---|
| a | Constructor as a `GraphNode` (the owner excluded it) | Rejected: changes node kinds, counts, filters, relation sets, aggregation. |
| b | **One** synthetic row (the constructor with its parameters inline) at the normal pitch | Cheapest geometry, but the dataflow cannot end on a parameter row: it would end on the constructor row with the label `title <- "Daily"`. Not the survey's alternative. Kept as the fallback if variable row heights prove too invasive. |
| c | Parameter rows at the normal pitch (64.5) | Same code as the method rows, but a class with a four-parameter constructor grows by 260 px; rejected for density. |
| d | **Chosen:** compact parameter rows with variable heights | Reproduces the alternative; one shared row-layout function. |
| e | Draw the sub-card as an overlay on top of fixed-size rows (no size change) | Hides method rows; rejected. |

### Visibility and the default
The constructor sub-card is part of the adaptive policy's card view, **not the default `fixed` policy**: under `fixed` no row is added and no number changes. Under `adaptive` (the hidden baseline policy) a class card with a constructor to show gets the sub-card at every layer where its class card is drawn with member rows (Symbol layer; Folder and File layers do not draw class cards). Zoom never changes the rows (no zoom-driven expansion).

## 4. Rules for what is shown (nothing inferred)
| Case | Sub-card | Dataflow end |
|---|---|---|
| Explicit constructor, one signature | header `constructor` + one row per parameter: `name: type`, with `?` optional, `= default` as written in the source (the declaration's default, never an argument), `...rest`, a parameter-property modifier (`public`, `private`, ...) | the row of the parameter named by the resolved signature |
| Overloads (n signatures) | one sub-card per overload signature, `constructor (1/n)` | the row of the signature the checker resolved, **only if every site of the edge resolved to the same signature**; else the class header |
| Constructor declared in a base class (inherited) | header `constructor · inherited from Base` + the base constructor's parameters (names from the base) | the row of that parameter |
| No constructor anywhere in the chain (default) | none (nothing to show); the class card is as today | class header |
| `new` with a spread argument | not a row mapping: the existing analysis stops mapping at an unknowable spread | class header |
| An argument for a rest parameter | all land on the rest row | rest row |
| A default value | shown on the parameter, in the sub-card, as a declaration; never as a flow | no edge |
| Several `new` sites with different values | one edge per distinct `param <- value` as today; each ends on its row | as above |
| `super(...)` | stays a `calls` edge Child to Base (not `constructs`); the Inspector words it "calls the base constructor" | unchanged |
| External base / class outside the workspace | `inherited from Base` with no rows if its parameters are not in the payload | class header |
| Parameters beyond 8 | first 8 rows, then a `... n more` row (no handle) | edges for hidden parameters end at the class header |

## 5. Contract (optional metadata; existing fields keep their meaning)
```ts
type CtorParam = { name: string; type: string; optional?: boolean; rest?: boolean;
                   defaultText?: string /* the declaration's initializer as written */;
                   property?: string /* "public" | "private" | "protected" | "readonly", joined by space */ };
type CtorSignature = { params: CtorParam[] };
GraphNode.ctor?: { kind: "explicit" | "default" | "inherited"; signatures: CtorSignature[];
                   from?: { id?: string; name: string } /* inherited: the base class */;
                   range?: Range /* first declaration */ };
EdgeSite.sig?: number    // constructs and dataflow sites of a `new`: the index of the resolved signature in ctor.signatures
EdgeSite.param?: number  // dataflow sites: the index of the parameter that receives this argument (the `arg#i` of the edge key, resolved)
EdgeSite.args?: Array<{ index: number; param: string | null; text: string }>  // constructs sites: the arguments of this `new`, as written
```
- Present only on class nodes (`ctor`) and on `constructs` / constructor `dataflow` sites; absent when the class cannot be resolved. Every existing field, id, label, order and `sites` value is unchanged (a test compares the payload with the new fields removed against the current head).
- `sig` / `param` are what makes a row mapping certain; without them the renderer never maps.
- `args` text is capped (as the dataflow labels are) and `siteCount` semantics are unchanged.
- Cache: the analysis cache key and the cold / warm identity are re-verified; payload size is measured (COMP-S3 added 15 to 18 %).

## 6. Inspector
The class's Inspector gets a "Constructor" section (kind, signatures with their parameters, a jump to the source range). A `constructs` relation (single and aggregated panel) lists its sites; each `new` site lists its arguments against the parameters (`title <- "Daily"`, the argument text as written; a spread says "spread, not mapped"). Same data as the graph; Inspector and graph must agree (tested).

## 7. Scope
`src/shared/protocol.ts` (optional fields), `src/analyzer/analyze.ts` (fill them; no relation created or removed), `src/shared/graphSizeSpec.ts` (+ tests; one row-layout function), `canvasLayout.ts`, `routeRefiner.ts`, `webgl/model.ts` + the WebGL painter, `CanvasPane.tsx` (rows, handle mapping, Inspector hook), `CanvasPane.css`, `Inspector.tsx` / `AggregatePanel.tsx`, a new pure module `src/shared/ctorRows.ts` (rows of a class from `ctor`, the dataflow-to-row mapping), tests and fixtures (`e2e/screens/fixtures/ctor`). Not touched: zoom policy, camera, label placement, edge routing algorithm, default policy.

## 8. Verification criteria
1. Analyzer unit tests for every case of section 4 and: `constructor() {}`, none, inherited (one and two levels), overloads, each parameter-property modifier, optional / default / rest, generic and abstract classes, class expressions, `new` with spread, `super`, `.js`.
2. Relation sets: ids, kinds, source, target, labels and `sites` identical to the base `dfb4b3e` on the analyzer fixtures, `docs/demo-workspace`, Hono cd50668 and `fixture-650`, **after removing the new fields**; `ACC-02` 12/12 contract; cache cold / warm identity (same payload bytes twice); payload size and Cold / Warm time on the same PC. The frozen v0.3.0 comparison is a separate "historical baseline" column; differences already approved before Q2 are not counted as Q2's.
3. Pure tests: a class without constructor rows has the old size, row offsets and handle positions; with rows the shared row layout agrees with the layout, the WebGL model and React Flow (same card height in all three).
4. Screens (both renderers): the Notebook example and a complex constructor example (overloads, inherited, default / rest / property parameters, several `new` with different values, a spread) before and after in the same project, settings, zoom, camera; policy `fixed` unchanged (pixel-equal class card); no card overlap, edge ends on the intended rows, label placement, Focus and Multi-Focus unchanged; the WebGL / React Flow row positions equal (measured).
5. `verify:screens` (the existing 48 checks) still pass.

## 9. Risks and open questions
- Variable row heights touch the shared geometry used by the layout, both renderers and the route refiner: the largest risk; mitigated by one function and the identity test. Fallback: alternative b.
- A class card with a constructor is taller, so layouts of graphs with classes change under `adaptive`; that is the visible change reviewed in the Draft.
- A constructor-only class (no methods) becomes a class card with rows.
- `defaultText` is source text, not a value; the sub-card labels it as a declaration.
- Interim survey: the second picture won with 68 %, but ease differed by 0.48 on a 5-step scale; "where the dataflow lands" is what differs, which this design reproduces. Free-text feedback was not available.
