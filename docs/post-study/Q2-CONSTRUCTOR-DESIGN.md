# Q2 Constructor: design (constructor as a member of its class), 2026-12-31

Status: implemented as a Draft candidate (see PR "feat(Q2): constructor as a class member"). Survey figures are from the production database, 25 respondents, an interim result.

## 1. Survey evidence
Q2, version 1.1, `comparison: layout` (same information; where the constructor parameter sits and where the dataflow lands). Code shown: `class Notebook { constructor(title: string) {...}  open() {} }` and `function main() { new Notebook("Daily"); }`. Source (read only): `ppsssj/cogic-review-workbench` @ `e1e85820`, `server/g1/content.mjs`.
| | Existing | Alternative |
|---|---|---|
| Constructor | the parameters as a section of the class card | a separate **constructor sub-card** inside the class card, beside the method row |
| CONSTRUCTS | to the class | to the class |
| DATAFLOW `"Daily"` | on the parameter inside the class card | on the constructor's `title` row |
Result: existing 12 %, alternative 68 %; ease 3.76 to 4.24. Of the 17 who chose the alternative: where the data is passed 12, internal structure 11, enough information 9, tracing calls 8. Where to show it: at the detail view or when zoomed in 11, when related nodes are selected 6, always 6, Inspector only 1, cannot tell 1. What matters: the constructor structure and where the data goes, shown where methods already are, with no new click or zoom threshold.

## 2. Decision (owner)
Not the C / C+ proposals (synthetic rows, metadata only). **An explicitly declared constructor is a structural unit of its class, the same as a method**, so the card, layout, selection, Focus, Multi-Focus, Inspector, source jump, aggregation and the zoom layers are the existing method machinery. The survey's hand-drawn graph is not copied.

## 3. The model
| | Before (dfb4b3e) | Now |
|---|---|---|
| Node | none | `GraphNode` of `kind: "method"`, `role: "constructor"`, `parentId` = the class, name `Class.constructor`, `range` = the declaration, `sig` = its parameters (optional, default, rest as for methods) |
| Which classes | | only a class that **declares** a constructor with a body (as a method needs a body). No default / implicit constructor node; nothing made up |
| `constructs` | function to class | unchanged: function to the class |
| Arguments of `new` | `dataflow` to the class | `dataflow` to the constructor that declares the parameters |
| Overloads | the class | one node (the implementation, as for method overloads); the labels come from the overload the checker selected, as before |
| Inherited constructor (`new Derived(x)`, Derived declares none) | `dataflow` to Derived | `dataflow` to the **base class's** constructor node (where the parameters are declared); `constructs` still ends at Derived; Derived gets no node |
| `super(...)` | `calls` Derived to Base (class) + `dataflow` to Base | `calls` Derived.constructor to Base.constructor (Base class when it declares none or it is in another file) + `dataflow` to the same target |
| Relations written in the constructor body and parameter defaults | owned by the class | owned by the constructor node |
| Instance field initializers | owned by the class | unchanged (not written in the constructor) |
| Class outside the analysed files, class of the TypeScript library, a constructor without a body | external node / none | unchanged |
`GraphNode.role?: "constructor"` is one optional field and the only contract change. Edge ids, kinds, labels and `sites` keep their meaning; an edge whose end moves to the constructor gets the id with the constructor's node id.

## 4. How a method is handled today, and what the constructor reuses
(code read, `dfb4b3e`)
- **Analyzer:** `visitDecls` pushes `kind "method"`, name `Class.name`, `parentId` the class, only for a `MethodDeclaration` with a body; `walk` makes the method the owner of its body and parameter defaults; nested declarations in the body are visited with the method as parent. The constructor now takes the same path.
- **Projection:** a node with a `parentId` that exists is a child row of its class card; edges to it use the row handle (`in-child-<id>`), edges from it `out-child-<id>` (`semanticProjection.projectEdges`). No change: a dataflow edge to the constructor ends on its row.
- **Layout and size:** the class card height is a function of its member row count (`classCardHeight`); `computeCanvasLayout`, the WebGL model and React Flow all use it. The constructor is one more row.
- **Layers:** Folder / File aggregate the class's members by `parentId`; Symbol draws the rows. Same for the constructor: no new threshold.
- **Selection, Focus, Multi-Focus, Inspector, source jump:** by node id, `range`, `sig` (`detailContentOf`, `Inspector`, `openLocation`). Same for the constructor; the Focus Detail leaves out the return type of a constructor (it returns the instance, no type was written).
- **Collapsed state:** a collapsed file or folder aggregates its edges with the existing rules; the constructor's edges aggregate like a method's.
Changed in the UI: the row's kind label reads `constructor` (not `method`), the Focus Detail of a constructor has no return line.

## 5. Intended changes versus regressions
Verification separates the two exactly (`docs/post-study/q2/regression.cjs`): every constructor node is collapsed into its class, the edges are merged by id, and the result must equal the base payload byte for byte, apart from the **inherited constructor** retargets, which are matched explicitly and counted. See the PR for the numbers.
Six existing tests state the old ownership and are changed on purpose: `analyzer.test.ts` x4 (explicit / implicit / nested constructors, overloads, constructor-body owner, field-initializer owner) and `analyzerCoverage.test.ts` x2 (parameter defaults, `super`). Each now states the new meaning.

## 6. Q4 (anonymous callbacks): does this structure carry over?
The same pattern fits: a callback is a function-like unit written inside a call, owned by its enclosing unit, with `sig`, `range`, ownership of its body and the dataflow of its call. It could be a node with its own `role` (`"callback"`) and `parentId` = the enclosing function; the existing function / method row machinery would draw it. What differs: it is not a class member, so no class-card row exists (it would be a nested card or a row of the enclosing function's card: a design question for Q4), and it has no name (a label from its call site). Nothing of Q4 is implemented here; the one thing shared is the optional `role` marker, which Q4 can extend.

## 7. Verification results (implementation: PR #131; record `docs/post-study/Q2-VERIFICATION.md`)
| | |
|---|---|
| `verify:screens --export --baseline <dfb4b3e>` (run alone) | 94/94: the existing 48 + 46 constructor checks (`ctor-checks.mjs`, both renderers) |
| Host suite `npm test` (run alone) | 727 passing |
| Pure tests / lint | 78 files, 743 passing / 0 errors, 93 + 7 warnings |
| Analysis | constructor nodes collapsed into their classes reproduce the base payload exactly (demo, Hono x4, fixture-650, ctor fixtures); inherited-constructor retargets (2) counted separately; ACC-02 12/12; deterministic; cold = warm |
| Cold / Warm | no change beyond run-to-run spread (6 alternating fresh-process rounds) |
| Payload | +1.1 to +5.4 % on real projects, 0 without a declared constructor: the node (about 600 bytes) and the edges split between class and constructor owner |
What the checks cover: the constructor row appears whenever and as a method row does (every zoom step), argument edge on the constructor row and `constructs` on the class, body calls start on the row, selection / Inspector / Focus / Multi-Focus / source jump, hide and show of a file, six constructors in one project without overlap and with the same rows in both renderers, renderer switch, exports.

## 8. Limits and open questions
- **Open finding (not fixed): a constructor in another file.** The argument edges of a `new` across files end at the class header, not on the constructor row, even when the class file is analysed. Cause: the analyzer makes an external node at the class declaration and the display graph resolves it to the class (`resolveExternalDuplicates`); the constructor has its own position. Scope: only `new` / `super` across files whose class file is analysed; same-file calls and classes outside the analysed files are not affected. Proposed fix, for the owner to decide: re-target a `dataflow` edge whose target resolves to a class with a constructor member to that constructor, in `resolveExternalDuplicates` (no payload change). A derived class in one file whose base constructor is in another would still end at the derived class.
- A class that declares no constructor shows none; parameter-property modifiers (`private x`) are not in `sig`.
- Under the default policy too, a class card with a constructor has one more row (the analysis changed, not the zoom policy). A class with only a constructor becomes a class card.
- The survey's alternative put the dataflow on the parameter row; here it ends on the constructor row and the label names the parameter (`title <- "Daily"`), as decided.
- Not measured: frame time, GPU memory.
