# 02 — Anchor audit: "a method's relation looks like it starts at the class"

Baseline: `v0.1.0` (`fe7cc7d`); installed release VSIX (SHA-256 `81ce2509…`) in an isolated profile. Fixture:
`docs/p18/fixtures/anchor-fixture` (one case per member kind). Raw data: `raw/anchor-layers*.json`,
`raw/anchor-probe-shapes-d2.json`, `raw/rowgeom-circle*.json`. Screenshots: `screenshots/anchor/`.

## Answer

**The relation itself is correct; the drawn end point is not.** For a method shown as a member row:
- **Layers A and B** keep the method as the relation's endpoint:
  - the analyzer emits `method:<pos>` as source or target;
  - the projection maps the edge onto the class card, but keeps the member in the handle ID (`out-child-<methodId>` /
    `in-child-<methodId>`).
- **Layer C** places that handle 14 px outside the row (`CanvasPane.css:213–219`, `.cgHandle--child … right: -14px`,
  `left: -14px`).
  - **Outgoing:** a method row's outgoing end therefore sits **exactly on the class card's right border**: measured
    0.0 px from the border and 16.8 px from the row, at zoom 1.29. Its y is the row's centre.
  - **Incoming:** the incoming end sits in the card's left gutter, 16.7 px left of the row and 37 px inside the card.
  - **WebGL:** reads the same handle boxes from the probed CSS (`model.ts` `handleAnchor`, l. 247–254), so both renderers
    agree.
  - **React Flow:** every end within 6 px of its DOM handle (`raw/anchor-probe-shapes-d2.json`, state
    `reactflow:symbol`).
- **Layer D** draws exactly what C resolves:
  - both renderers end their paths on the handle;
  - the File → Symbol transition was sampled 30 times with no end off its feature.
  - However, the Bezier leaves horizontally from the card border, and same-class calls loop back over the card across
    other rows (screenshot `webgl-member-edges-at-card-border.png`).
- **Net effect:** every outgoing member relation begins on the class outline, and the line reads as the class's own.
  This is a **CONFIRMED_DEFECT in layer C** (anchor geometry), amplified by layer D (no ports, no obstacle avoidance).

**Three further causes,** each confirmed in the fixture, make some member code genuinely appear as class or file
relations:

| # | layer | case | what is drawn | classification |
|---|---|---|---|---|
| A1 | Analyzer (by contract) | constructor body, instance field initializer, `super(…)`, constructor parameter types | the relation is owned by the class (constructors are not graph nodes; C1, `analyze.ts:2927–2950`), so it is drawn from the class header | **DESIGN_TRADEOFF** (Semantic Contract C1). Do not change in P18 without a contract decision. |
| A2 | Analyzer | getter / setter bodies, static field initializers | the owner is the surrounding owner, i.e. the **file** for a top-level class (`walk` has no owner switch for accessors). `get diameter() { compute(…) }` is drawn as `shapes.ts (module) → compute` from the file header | **CONFIRMED_LIMITATION.** The contract explicitly leaves getter/setter ownership undefined (`p14-call-ownership-fix/regression-results.md`); static fields "keep the surrounding owner" by code comment |
| B1 | Projection | a member → its **own class** (`static create() { return new Circle() }`: constructs, references, dataflow) | **not drawn at all:** excluded as `self-loop` (`semanticProjection.ts:224–235`, because only member → member keeps a same-card edge), although the ends differ (row vs header) | **CONFIRMED_DEFECT** (contradicts the code comment's own intent; the relation stays only in `excluded`) |
| A3 | Analyzer + merge | a relation from another file to a method or class of an **analyzed** file (Depth ≥ 2) | targets an `external:<file>:<pos>` node, which is drawn as a separate EXTERNAL card (e.g. "Circle.describe (shapes.ts)", "Circle (shapes.ts)") next to the real class card. `mergeGraphPayload` merges by ID, so `external:X` and `method:X` coexist (`depth.ts:44–71`) | **CONFIRMED_DEFECT** for anchoring and readability: the end is not the method row. Whether to unify the IDs is a semantic decision for the user. |

## Fixture results by layer

**A — Analyzer** (`raw/anchor-layers-depth2.json`; Depth 2, `shapes.ts` active):
- **Nodes:**
  - methods with a body are nodes (`area`, `describe`, `secret`, `#hidden`, `create` (static), `report` (arrow field),
    `run`);
  - the constructor, the getter `diameter` and the fields are not.
- **Member relations keep the member:** `Circle.describe → Circle.area`, `Circle.#hidden → Logger.write`,
  `Circle.report → Circle.describe` (calls and dataflow).
- **Class-owned relations:**
  - `Circle → Base` (references: extends; calls and dataflow: `super`);
  - `Circle → Shape` (implements);
  - `Circle → compute` (field initializer `cache = compute(1)`);
  - `Circle → log`, `Circle → new Logger` (constructor);
  - `Circle → Logger` (references: field type).
- **File-owned relations:**
  - `shapes.ts → format` (static field);
  - `shapes.ts → compute` (getter).

**B — Projection** (`projectEdges`): a member endpoint becomes its class card with an `in-child-` / `out-child-` handle.
The original endpoints are kept in `originalSource` / `originalTarget` and in the aggregate members.
- **Collapsed files:** a member end stays a row; the other end becomes the file group (`logger.ts+util.ts collapsed`
  in the raw data).
- **Exclusions:** the B1 relations are the only ones excluded.
- **Partition:** holds (`checkEdgePartition`).

**C / D — Drawn** (`raw/anchor-probe-shapes-d2.json`):

| state | edges | ends on a member row's handle | ends on the class header | other |
|---|---|---|---|---|
| WebGL Symbol (fit) | 29 | 22 (rows' y; x on the card border / gutter) | 9 | groups, file headers, external cards |
| WebGL File | 11 | — | — | all ends on groups / headers (aggregated) |
| WebGL Edge Focus (`describe()` selected) | 5 | 5 | 0 | the ends keep the same row anchors |
| React Flow Symbol | 29 | 20 on row handles | 9 class `out-control` / `in-control` | 0 ends more than 6 px from their handle |
| Transition File → Symbol (30 samples) | — | — | — | 0 ends off their feature |

**Demo project** (`docs/demo-workspace`, `checkout.ts`, Depth 1; the case you reviewed):
- 30 drawn relations start at member rows and 2 at the `CheckoutService` header (constructor parameter types);
- so the class-looking starts there come from the layer-C geometry above, not from attribution.

## Not covered

- **Class Expanded / Collapsed:** the product has no class collapse; member rows are always drawn. Collapsed files and
  folders were covered.
- **Detail and Auto levels:** not probed separately. They use the same Symbol geometry with a signature line; to be
  covered by the P18-B tests.
- **Multi-Focus (two nodes):** not probed for anchors. A single focus keeps the anchors.
- **WebGL mid-transition anchors:** checked within 6 px at fit zoom only.
