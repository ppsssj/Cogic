# P18-E — relation detail in the Inspector (contract)

**Component:** `webview-ui/src/components/AggregatePanel.tsx`, extended. It is shown by the Inspector whenever a
relation is selected.

**Data:** the `AggregateSelection` (EDGE-INTERACTION-DESIGN.md §1) and the analysed graph. **Nothing is shown that the
GraphPayload does not hold.**

## 1. Header

| item | single relation | aggregate |
|---|---|---|
| title | `RELATION` | `AGGREGATED RELATIONS` (unchanged; the E2E reads it) |
| region label | "Relation" | "Aggregated relations" |
| `relation` | the kind | `kind ×count`, where count = members.length = the badge count |
| `direction` | `<from> <verb> <to>`. Verbs: calls / creates an instance of / refers to the type / writes to / passes a value to | same |
| `from`, `to` | the drawn ends: folder, file or node with its file | same |

## 2. Context lists

**Also under the pointer (N).**
- The other edges that were within 1 screen px of the clicked one (WebGL).
- Each is a button that selects it.

**Between these ends: T relations in K kinds.**
- The other drawn edges between the same two ends (the other kinds).
- Each is a button that selects it.
- Together with the header this covers **mixed relations** between one pair. Different kinds are never merged into one
  count.

## 3. Members

Paged by 20, as before. Each member shows:
- **Ends.** Source → target buttons, as before. They select the node and **open its declaration**.
- **Label.** Dataflow is shown as `parameter ← argument: <label>`, which is the analyzer's per-argument mapping.
  Other labels are shown as recorded (e.g. `jsx`).
- **Use sites, where recorded.** One button per JSX element start (`use at file:line`, up to 8, then "+N more"). It
  opens the code **at the use site** (`openLocation` with the 1-based line / column converted to 0-based).
- **Focus toggle.** Adds or removes this relation in the Edge Focus (P17-D.1 semantics).

## 4. Where a relation happens: what is supported and what is not

**The note** under the context lists says which case applies:
- "Use sites are listed per relation." when any member has recorded sites;
- otherwise "Where it happens: not recorded by the analysis for this kind. The buttons open the declarations."

**Supported today:**

| kind | use site | what the buttons open |
|---|---|---|
| `calls` with label `jsx` (component use) | **yes**, every element (`jsx.sites`) | the use site; the declarations |
| `calls`, `constructs`, `references`, `updates` | **no** | the declarations of the source (the caller) and the target |
| `dataflow` | **no** (the argument text is known, not its position) | the declarations; the mapping text |

**The declaration is never presented as the use site.**

### Why not, and what would be needed (not done in this PR)

- **Cause.** The analyzer deduplicates relations by `kind:source->target@@label@@hint` (`addEdge`), so N call sites of
  one callee in one caller are one relation without positions.
- **Proposed data contract** (analyzer change, separate PR, needs approval):

```ts
type RelationSite = { file: string; range: { start: { line: number; character: number }; end: { line: number; character: number } } };
// GraphEdge gains:
sites?: RelationSite[]; // every occurrence that produced this relation, in source order; capped (e.g. 50) with a count
siteCount?: number;
```

- **Recording.** Record the call / new / write / type-reference node range at each `addEdge`, including when the edge
  already exists; JSX already does this. Dataflow would take the argument's range.
- **Impact:**
  - **Payload.** It grows by the number of occurrences: measure on vite / typeorm.
  - **Cache.** The cache format needs a version bump.
  - **Consumers.**
    - **Merging.** `mergeGraphPayload` must union the sites.
    - **Aggregation.** Aggregation is unaffected, since it groups by id.
    - **Display.** The relation detail would list the sites per member.
  - **Tests.** Snapshot tests of graph output change. E2E counts do not, since relation ids are unchanged.

## 5. Large lists

- **Paging.** Members are paged by 20 with "Show N more", as before; the vite / typeorm aggregates stay responsive. No
  virtualization was added: the existing paging bounds the DOM.
- **Use sites** are capped at 8 buttons per member.

## 6. Consistency rules (tested in the live checks, BENCHMARK-RESULTS.md F2)

- Header count = the drawn badge count = members.length.
- The sum over "Between these ends" + this edge = all relations between the two drawn ends at this level.
- After a level change the panel shows the same members only if the canvas draws them as one edge. Otherwise it closes.
