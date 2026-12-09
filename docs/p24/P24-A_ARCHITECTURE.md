# P24-A Export Architecture (§5–§10)

## 1. Outputs
| Output | Formats | Backend (recommended) |
|---|---|---|
| A Graph Snapshot | SVG, JPG, (PNG evaluated) | JPG: existing WebGL offscreen / RF CPU path, no level suspension. SVG: **pure-vector SVG from snapshot geometry** (evaluate; see §6) with the DOM `html-to-image` path kept as fallback |
| B Analysis Report | standalone `.html` (+ browser print to PDF) | snapshot JSON + small dedicated viewer (§6 experiment) |
| C Graph Data | `.json` | snapshot serialised, schema v2 |

Whole current graph, not viewport. PNG: lossless, same canvas path as JPG, size larger; defer (needs approval). Markdown/PDF engines: **not needed** — HTML `@media print` (included in the experiment) is sufficient for a first release; a Markdown summary can be a text projection of the same snapshot later.

## 2. ExportSnapshot (design; the prompt's interface was only an example)
```ts
interface ExportSnapshot {
  schemaVersion: 2;
  identity: { graphRevision: string; analysisRequestId: string; runtimeSessionId?: string; builtAt: string; cogicVersion: string };
  scope: { renderer: "webgl"|"reactflow"; mode: "explorer"|"static"|"runtime"|"compare"|"architecture"; filter; graphDepth; rootTarget: RepoPath };
  analysis: { graph: PortableGraph /* original ids, repo-relative */; path?; compare?; runtime?; architecture? ; limitations: string[] };
  presentation: { semanticLevel; expandedGroups: string[]; displayNodes: Box[]; displayEdges: Route[]; aggregates; focus: {ids; kind}; theme: "light"|"dark"; legend };
  provenance: Provenance;   // §3
  options: { includeSource: false; includeRuntimeValues: false; includeProvenance: true };
}
```
Principles → mechanism:
- **Consistent snapshot:** built synchronously in one task from the *already-computed* display model (`levelNodes`/`structureNodes`, `renderedEdges`, layout boxes) – no re-projection, no suspension.
- **Analysis vs presentation separated** (`analysis` vs `presentation`): Graph Data may omit presentation; Snapshot SVG may omit analysis.
- **Original ids preserved;** only the *path prefix* inside ids is rewritten (§4) with a recorded `idMap` policy.
- **Independent of canvas / renderer:** both renderers already feed `graphDebuggerDisplayNodes`/`renderedEdges`; the snapshot is taken from those, so WebGL and RF share it. (Verification gap: RF had no F6 real-screen check.)
- **No stale mixing:** snapshot records `graphRevision`, `requestId`, runtime `sessionId`. If a new analysis/layout transition starts while an export is *building*, the build is discarded and restarted once or reported "graph changed — export cancelled"; analysis blocks are only attached when `identity` matches the display graph (the same `compatibleObservation(revision, depth, start, end)` rule Runtime already uses).
- **Memory:** the snapshot holds references to existing arrays; copies happen only at serialisation (one string). Duplicate buffers in the host message (data URL → base64 → bytes) are an existing cost; large JPGs should be chunked/streamed if evidence shows need.
- **Request during generation/transition:** `finishTransition()` semantics from `scene.exportJpeg` are kept for WebGL (settle, don't suspend); during "analysis loading" the Export Inspector disables Save with the reason.

## 3. Provenance
Current state **[code]**: no git access in `src/` (grep for `child_process`, `simple-git`, `git rev-parse`, `vscode.git` found nothing). Collecting it is new work in the extension host; prefer the built-in `vscode.git` extension API (no shell) and fall back to "unavailable".

| Field | Source | Notes |
|---|---|---|
| remote | `repository.state.remotes[].fetchUrl` | **strip userinfo/tokens**, normalise `git@host:o/r` and `https`, record host; non-GitHub → no GitHub link |
| commit | `repository.state.HEAD.commit` **at analysis time** | stored with the analysis revision; never re-read at export (HEAD may have moved) |
| path | repo-relative from repo root | multi-root: per-file repo lookup; submodule: its own repo |
| range | `GraphNode.range` | 1-based line mapping; never guessed – missing → no anchor |
| source state | `repository.state.workingTreeChanges` + `TextDocument.isDirty` | per file |
| link state | `unavailable` / `local-only` (commit not on any remote branch) / `unverified` (remote reachable unknown) / `permalink` | Cogic can *build* a link without knowing the commit is public; state says which |
Pattern: `https://github.com/{owner}/{repo}/blob/{commit}/{path}#L{start}-L{end}` only when state ≠ unavailable.

Policies: source changed after analysis or dirty file → link marked **"may not match"**, lines kept as analysed; unsaved buffer → no permalink (file at commit ≠ analysed text); untracked → no link; no git → paths only; local-only commit → link built but labelled local-only; private repo → notice "recipients need access"; multiple roots/submodules → per-file repo; non-GitHub remote → show remote URL, no line anchor (host patterns differ; not guessed). Credential-embedded remote URLs → userinfo removed before anything is stored; no git commands via shell (host uses API; if CLI were ever needed, argument array, no shell).

## 4. Security / privacy defaults
- Exclude absolute local paths, usernames. **Finding [exp]:** node and edge ids embed the absolute path (`file:C:/…`, `external:C:/…`). A repo-relative rewrite is mandatory; the experiment strips the workspace root from every occurrence and verified 0 absolute-path matches in all 4 sample files, unique ids and 0 dangling edges. Unresolved: ids outside the workspace root (externals) need a stable alias (decision D5).
- Runtime variable values off by default; source text opt-in with notice; private-repo notice.
- HTML: data embedded as JSON with `<`, `>`, `&`, U+2028/2029 escaped; viewer uses `textContent`/DOM APIs only (no `innerHTML`); CSP meta `default-src 'none'; script-src 'sha256-…'`; no network requests. **[exp, static]** hostile names (`</script><img onerror>`, `</style>`) round-trip through JSON, no raw `<`/`>` inside the data block, exactly 2 script closers, title sanitised. **Not verified in a browser** in P24-A (headless dump-dom produced no output here); it is a P24-C item.
- JSON: same path/privacy policy; `exportedAt` in UTC.
- Link URLs are built from validated owner/repo/path components, `encodeURIComponent` per path segment; only `https:` scheme.

## 5. Per-mode contracts (data present? gaps)
| Mode | Content | Data in code | Gap / wording |
|---|---|---|---|
| Explorer | graph at level, filter, focus | yes | note level and filter |
| Static | endpoints, representative paths | `CallPathAnalysis` (reachable, `representativePaths`, `truncated`, `searchSteps`, branch/merge, cycles) | state "limited representative paths", `truncated` shown |
| Runtime | observed relations, mappings | `RuntimeObservation` (stack-adjacency, `observedAt`, mapped/ambiguous/unmapped) | "observation snapshots, not a complete execution trace"; no variable values by default |
| Compare | Matches static / Runtime only / Unresolved | `classification` in `RuntimeObservedRelation` | keep names; "Static Only ≠ not executable"; keep observation counts separate from relation counts |
| Architecture Health | `LevelReport` (units, SCCs, fan-in/out, scope kind partial/project) | yes | print `scope`; never "repository health" |
| Focus/Multi-Focus | highlight state | presentation only | recorded as view state, not an analysis |

## 6. Alternatives and experiments
Isolated experiment `experiments/p24a/` (not product): real `analyzeWithWorkspace` on the e2e fixture, shared `computeCanvasLayout`/`canvasLayoutBoxes` boxes, straight lines (no route refinement), standalone HTML viewer with pan/zoom, node select, relation-kind filter, detail, limitations, print CSS. Node 24 script, **no renderer, no DOM**.

| Sample | nodes / edges | HTML size | serialise time |
|---|---|---|---|
| fixture (real analyzer) | 7 / 12 | 12.9 KB | 0.8 ms |
| fixture hostile names | 7 / 12 | 13.1 KB | 0.1 ms |
| synthetic example 650 | 657 / 1,168 | 283 KB | 1.4 ms |
| synthetic example 2000 | 2,007 / 3,568 | 867 KB | 4.3 ms |
Synthetic rows are **example data**. Times are Node string building only, one run each (not a benchmark); they exclude layout, snapshot assembly and rendering. Compare with existing DOM SVG: 1.45–8.9 MB for 49 nodes/183 edges (G.2b) — the vector-from-geometry path is orders of magnitude smaller for the same logical graph, but it draws *simplified* geometry (cards as rectangles/text; route curves not yet reproduced).

| Option | Fidelity | State repro | Latency / memory | Size | Security | Effort | Reuse |
|---|---|---|---|---|---|---|---|
| Improve DOM export (F2 + keep html-to-image) | high, foreignObject | needs `exportFlow` parity check | 1.7–2 s, +50 MB (Hono SVG) | 1.4–9 MB | CSS copy risk low | **low** | max |
| Offscreen from scene (JPG only) | exact | exact after F2 | existing | pixels | n/a | low | max |
| SVG from shared geometry | medium→high (needs route/card parity work) | exact (same boxes/routes) | ms, small | KB–MB | best (no foreignObject) | medium | uses layout + `debugRoutes`-style canonical routes (P18-C1) |
| Standalone HTML viewer (experiment) | medium | exact boxes | trivial build | 13 KB–0.9 MB | CSP + escaped JSON | medium | new small viewer |
| Bundle renderer into HTML | exact | exact | heavy | multi-MB | big surface | **high** | no |
Recommendation: **F2 for JPG now; pure-vector SVG and HTML report both built on one snapshot; keep DOM SVG as a fallback until vector parity is verified; do not bundle the renderer.** GPU texture/canvas limits: existing clamps (WebGL ≤8192 side/≤8 MP at 2×; RF canvas 16384 px) retained; the vector/HTML outputs have no such limit (viewer cost with thousands of SVG elements **not measured**).
