# 02 — Algorithm candidates and libraries

## How every candidate is plugged in (fairness)

All candidates run in one lab (`docs/p18/layout-lab/src/lab.ts`). `layoutWith()` is a copy of the product
`computeCanvasLayout()` with three order hooks:

| hook | decides | product default |
|---|---|---|
| `cards(file, children)` | card positions inside a file group | `layoutChildrenAdaptive` |
| `folderItems(folder, items)` | order of the file groups and sub-folders in a folder | path |
| `tops(paths)` | order of the top folders | path |

A candidate therefore changes **only the order and placement inside a container**. Everything else stays the product
code, unchanged:

- sizes (`graphSizeSpec`), gaps and row-width choice (`chooseRowWidth` for the aspect);
- hierarchy, member rows in declaration order, and boxes (`canvasLayoutBoxes`);
- P18-B anchors and port ordering, P18-C1 canonical routes (`routeEdgeCommands`) and metrics (`measureGeometry`).

**Identity check.** With no hooks, `layoutWith` equals `computeCanvasLayout` box for box: 0 differences on all 6 graphs
× Symbol and File.

**Constraints, checked on every run:**

- no node or group overlaps;
- the relation id set drawn equals the baseline's;
- membership comes from the real `parentId` and folder chain;
- clusters are never invented: a candidate can only reorder items inside their own real container.

**What the candidates use.** They read relations at **card level**: a member row's relation counts for its card, which
makes member and method anchors part of the group optimisation. External pull uses the partner's centre from the
previous iteration. They use the real Cogic kinds (calls / constructs / dataflow / updates / references).

## Candidates

| id | name | cards in a file | groups in a folder / tops | notes |
|---|---|---|---|---|
| **C0** | baseline | product | product (path) | — |
| **C2** | Barycenter (+ Greedy Swap) | keeps the product columns; reorders inside a column by partner mean y | weighted barycenter of partner centres (4 sweeps); optional **greedy adjacent swap** (≤ 40 items, cost = weighted Manhattan after repacking) | the cheapest change to the product order |
| **C1** | Layered (own Sugiyama) | cycle breaking (DFS) → longest-path layers → 4 barycenter sweeps → columns split like the product | same, on group relations | ELK not run (see libraries) |
| **C3** | Force (Fruchterman–Reingold) | FR in the container: repulsion k²/d, attraction d²/k·w, external pull ×0.5, cooling 0.95, seeded jitter; result → quantised to columns | FR → row-major order | simulates only during optimisation; the output is an order, so nothing moves during exploration |
| **C4** | Semantic-weighted force | as C3 with kind weights / multiplicity / degree normalisation | as C3 | presets in 03 |
| **C5** | Hybrid | layered order of cards (member-aware) | barycenter + greedy swap on groups | C1 cards + C2 groups; no new mechanism |

**Simplicity order:** C2 < C1 < C5 < C3 / C4. C5 was kept because it is only a composition of C1 and C2.

## Libraries (read from the upstream repos and npm, 2026-12-03)

| library | repo | LICENSE file | npm version | unpacked | maintained | compound | fixed ports / order | worker |
|---|---|---|---|---|---|---|---|---|
| **ELK.js** | kieler/elkjs | `LICENSE.md` = **EPL-2.0** (npm field "EPL-2.0 OR GPL-3.0-or-later"; GitHub "NOASSERTION") | 0.12.2 | 8.2 MB | yes (pushed 2026-11-25) | yes (hierarchical layered) | yes: `portConstraints FIXED_ORDER/FIXED_POS`, model order | yes (`elk-worker.js`) |
| **cytoscape-fcose** | iVis-at-Bilkent/cytoscape.js-fcose | `LICENSE` MIT | 2.2.0 (2023-01) | 8.7 MB (+ cytoscape 3.35.0 MIT, 5.8 MB) | low activity (last release 2023) | yes (compound nodes, constraints) | no ports; fixed / relative placement constraints | no built-in worker; needs a cytoscape core instance |
| **MSAGL.js** | microsoft/msagljs | `LICENSE` MIT | @msagl/core 1.1.25 | 12.9 MB | yes (pushed 2026-12-02) | yes (subgraphs) | no ports API like ELK | not built in |
| dagre (reference) | dagrejs/dagre | MIT | 0.8.5 (2022) | 0.8 MB | low | partial (clusters) | no | no |

**How they were tested.** None was installed or run. Earlier, an npm install in this environment was refused by the
auto-mode classifier, and the product dependencies must not change. C1 and C3 are therefore **own implementations of
the same algorithm families**:
- **ELK Layered** adds things C1 lacks: node-placement strategies (Brandes–Köpf / network simplex), port constraints and
  hierarchy handling.
- **fCoSE** adds spectral initialisation and constraint handling, which C3 lacks.

A real ELK / fCoSE comparison stays open: it needs a separate `layout-lab/package.json`, never the product's.

**Licence status for the product:**

| library | status |
|---|---|
| EPL-2.0 (ELK) | weak copyleft at file level. Shipping unmodified elkjs in the VSIX is usual practice, but it is **not cleared for Cogic**, so not in the product until reviewed. |
| MIT (fCoSE, MSAGL) | clear |
| libavoid | LGPL (P18-A), not relevant to C2 |

**Integration effort if adopted:**
- ELK: an async worker API, a conversion of Cogic boxes to ELK graphs, and its own size model. Its sizing differs from
  `graphSizeSpec`, so P17-E/G camera anchoring and order-preserving packing would need re-verification.
- MSAGL: the largest bundle.
- fCoSE: needs cytoscape just for layout.

The lab's own candidates are 0 KB of dependencies and reuse the product packing.
