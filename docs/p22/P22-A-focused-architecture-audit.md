# P22-A — Unified Graph Debugger Focused Architecture Audit

Date: 2026-12-07  
Repository: `ppsssj/Cogic`  
Base: `e8b4fab4ae834150a95efa0b34712308f1e54332`  
Branch: `feat/p22-unified-graph-debugger`  
P21-A PR #114: OPEN / DRAFT; intentionally unchanged.

This is a read-only product architecture audit. No product code, E2E, benchmark, or soak run was changed or executed. P21-A's harness and its BLOCKED/PARTIAL/NOT TESTED status are preserved.

## 1. Existing reachability and endpoint UX

### Verified implementation

- `src/graphDebugger/callPathAnalysis.ts` already owns static call-path policy and analysis. `analyzeCallPaths()` resolves external duplicate symbols, accepts directed `calls` and `constructs`, excludes JSX calls, and rejects unsupported or missing endpoints. It calculates forward reachability from Start and reverse reachability from End; their intersection forms the relevant directed subgraph. Representative simple paths are bounded and deterministic; SCCs are reported separately. Original relation IDs are retained.
- `retainCallPathEndpoints()` retains endpoint IDs only while those node IDs exist in the current `GraphPayload`.
- `webview-ui/src/components/GraphDebuggerControls.tsx` already provides explicit Start and End assignment from the selected callable symbol, swap/remove/reset, Explore, and sampled path selection. `webview-ui/src/App.tsx` owns this state and computes `CallPathVisualState`; `CanvasPane.tsx` maps it through the current projection/aggregate IDs for both renderers.
- The contract and limitations are recorded in `docs/p20/P20-A-AUDIT.md`: this is possible static structure in the current graph, not runtime order or a complete execution-path enumeration.

### Recommended reuse for endpoint selection

Add a direction-aware static query model around the same eligible edge policy and adjacency preparation:

| Query | Reachable set | Candidate endpoint UX |
|---|---|---|
| Start-only | Forward closure from Start | Show callable nodes in the closure as possible Ends; visualize forward-reachable nodes/edges. |
| End-only | Reverse closure from End | Show callable nodes in the reverse closure as possible Starts; visualize callers that can statically reach End. |
| Start–End | Existing forward/reverse intersection | Keep the current relevant-subgraph and representative-path behavior. |

The candidate list is a convenience derived from the current `GraphPayload`; choosing a candidate still requires an explicit user action. A missing candidate means “not found in this graph/scope,” not project-wide impossibility. Continue to reject folders/files and do not invent a symbol for a projection representative. Keep a discriminated query state (`start-only`, `end-only`, `between`) so stale pair results cannot be mistaken for a one-ended exploration.

### Not verified

- Whether a refactor into shared adjacency/index preparation is warranted for actual graph sizes. No performance measurement was performed.
- How endpoint choices should persist across graph refresh when an ID is aliased by external-symbol resolution. Current endpoint retention is exact node-ID membership; the audit does not recommend silently broadening that contract.

## 2. Start-only / End-only analysis extension

The smallest extension is to keep `callPathAnalysis.ts` as the single static engine and add a query discriminant plus a result variant for a single boundary. Reuse the existing calls/constructs filter, JSX exclusion, external duplicate projection, and stable ordering. Build one adjacency index and use iterative queue traversal in the requested direction. Return the exact node IDs and original edge IDs participating in the selected one-ended view.

For one-ended queries, do not label the result “a path to/from” an unspecified endpoint. Present it as a **reachable region**. If the UI offers a candidate endpoint, transitioning to Start–End should rerun the bounded intersection/path sampling for the chosen pair. Keep representative path enumeration out of one-ended queries unless a concrete target exists.

Suggested model shape (design only):

```ts
type StaticQuery =
  | { mode: "from-start"; startId: string }
  | { mode: "to-end"; endId: string }
  | { mode: "between"; startId: string; endId: string };
```

Potential change points: `src/graphDebugger/callPathAnalysis.ts`, its unit tests, `GraphDebuggerControls.tsx`, and the endpoint/path state in `webview-ui/src/App.tsx`. `callPathVisualization.ts` should remain a renderer-neutral projection from analysis state to graph IDs.

## 3. RuntimeDebugBridge and VS Code DAP for Start–End observation

### What the current code actually observes

- `src/panel/runtimeDebug.ts` registers VS Code debug-session lifecycle listeners and a `DebugAdapterTrackerFactory` for DAP adapter events. It records `stopped` thread IDs, clears them on `continued`, and reacts to termination. On a pause it issues `stackTrace` for the active/stopped thread (currently capped at 20 frames), then requests a small preview of scopes/variables. It publishes `inactive` / `running` / `paused` snapshots through the `runtimeDebug` webview message.
- `RuntimeDebugPayload` in `src/shared/protocol.ts` contains one current session, state, thread, frame and variable preview. It is a snapshot contract; it has no ordered history of frame-entry events or a Start–End interval.
- The tracker does not currently build a call-event stream. It sees the adapter's `stopped`, `continued`, `terminated` and `exited` events. A stop notification plus `stackTrace` describes the stack at a stop; it does not reveal calls that entered and returned between stops.
- The current UI observes whichever VS Code debug session is active; Graph Debugger/Architecture are blocked when Trace or a non-inactive runtime session is active (`webview-ui/src/App.tsx`). The bridge does not itself start/stop the session.

### Recommendation: two explicitly different runtime evidence levels

1. **Boundary stack snapshots (recommended first runtime increment).** If the selected Start and End map to source locations and the active adapter supports usable source breakpoints, a user-armed observation may capture stack snapshots at Start and End stops. Preserve timestamps, session/thread identity, stop reason, breakpoint identity and frame mapping confidence. Compare the two snapshots as boundary evidence only. A start breakpoint followed by an end breakpoint does **not** enumerate every intermediate call: calls that returned between those stops will be absent from the End stack.
2. **Full/interval execution trace (separate capability, not supplied by ordinary breakpoints).** To observe intermediate calls reliably requires an adapter/runtime tracing facility, profiler, or opt-in runtime instrumentation that emits call/return events. DAP does not provide a universal call-enter/call-exit event stream. Adapter-specific support and overhead must be discovered and reported; do not imply that all DAP adapters support it.

Do not install breakpoints into a user's existing debug session automatically. Before implementing boundary capture, define explicit arming/disarming UX, ownership of inserted breakpoints, cleanup on session end/cancel, and behavior when the user's own breakpoints or debug controls conflict. A safer initial product contract is to observe only an explicitly selected, already-running Cogic-owned/test session; broader observation of arbitrary user sessions requires a separate privacy and control decision.

Runtime graph mapping is inherently partial: map a frame by canonical source path and line/range against current callable nodes, then use function/frame names as supporting evidence rather than sole identity. Generated, native, async, eval, optimized, or out-of-scope frames can be unmappable or ambiguous. Surface unmapped frames and scope explicitly. Runtime values/locals are sensitive; the unified path view should not persist or upload variable values by default. Existing bounded variable previews are a separate Runtime Debug feature and should not silently become trace data.

### Not verified

- Breakpoint API/adapter capability coverage for the project's supported debuggers and languages.
- Whether a given adapter can reliably report function breakpoints or preserve source breakpoint identity across reloads.
- Runtime sampling/trace overhead, event volume, frame mapping accuracy, and privacy behavior. No DAP session was started or modified in this audit.

## 4. Shared Static / Runtime / Compare UI and state

### Reuse

- `GraphDebuggerControls.tsx` and its CSS provide the current endpoint-first Inspector layout.
- `callPathAnalysis.ts` plus `callPathVisualization.ts` provide static analysis and one shared renderer-neutral ID emphasis model.
- `CanvasPane.tsx` already applies shared path node/edge emphasis to its WebGL and React Flow paths and maps original edge IDs through projected/aggregate edges.
- Existing endpoint focus requests, GraphPayload freshness checks and dedicated Inspector mode in `App.tsx` are lifecycle patterns to retain.
- `RuntimeDebugBridge` and `RuntimeDebugPayload` can remain the host-side source of current runtime session snapshots; extend the protocol only for a separately identified observation stream, not by overloading “current frame.”

### Recommended ownership boundary

Keep three domain data sources distinct and normalize them into one view model:

- `Static`: current GraphPayload analysis and static original IDs.
- `Runtime`: explicitly scoped DAP snapshots or trace events, keyed by session and observation interval, with timestamps and mapping confidence.
- `Compare`: a derived, read-only join of static and runtime evidence. “Static possible” and “observed during interval” must remain separate dimensions; unobserved must never mean impossible.

A shared `DebuggerViewState` can own mode (`static | runtime | compare`), query (`from-start | to-end | between`), endpoint IDs, selected path/event, hover preview and follow-execution preference. Keep source ownership separate: graph analysis remains in the webview/shared pure module; DAP session and capture lifecycle remains in the extension host. Tag all runtime messages with session and observation IDs so late events from a previous session/interval can be rejected. GraphPayload generation changes invalidate static graph-derived IDs/results; a DAP session change invalidates runtime interval state. Compare is recomputed from the currently valid pair of inputs.

For both renderers, derive one common visual model containing node roles, edge roles, original member IDs, source timestamps/observation status and dim/highlight flags. Renderer components only translate that model into styles/hit-testing. Runtime event identity must not be forged as a GraphEdge ID. If a runtime event maps to a static aggregate, retain both event identity and the matched static member IDs.

Hover path preview should be transient and distinct from selected endpoint/path state. “Follow Execution” should control camera following only; it must not start/stop capture or change the query. Coalesce rapid frame updates and respect user pan/zoom intent so a paused/running event stream cannot repeatedly steal the camera.

## 5. Existing Trace / Runtime Debug capabilities to preserve

| Existing capability | Current owner / evidence | Integration constraint |
|---|---|---|
| Trace analysis scope: single-file / current-depth | `TraceScope` in `src/shared/protocol.ts`; requests handled by `CodeGraphPanel.ts` | Keep the scope choice and its effect on requested graph depth/file. It is graph re-analysis, not a runtime recording mode. |
| Trace event graph and step navigation | `GraphTraceEvent`, `traceSteps.ts`, `App.tsx` `stepTraceTo` | Preserve ordered node/edge step model and graph-at-cursor behavior; don't flatten into static possible paths. |
| Trace enter/exit and restoration | `App.tsx` `enterTraceMode` / `exitTraceMode`, `traceExit.ts` | Preserve pre-trace snapshot, source-change detection, cancellation, generation boundary and restore-or-reanalyze policy. This is a substantial independent lifecycle. |
| Trace focus and source decoration | `CanvasPane.tsx` trace preview/focus; `CodeGraphPanel.ts` trace highlight decoration | Preserve current event focus and source navigation semantics. |
| Runtime session lifecycle and active session switch | `RuntimeDebugBridge` listeners for start/terminate/active session | Do not start or terminate debug sessions as a side effect of debugger-mode changes. |
| Paused thread/current frame/variables preview | DAP `stopped`/`continued`, `stackTrace`, `scopes`, `variables` in `runtimeDebug.ts` | Preserve session/thread/frame identity and bounded preview semantics; keep variable data separate from call-path evidence. |
| Mode exclusion and dedicated inspector | `App.tsx` `graphDebuggerBlocked`, `architectureBlocked`; `Topbar.tsx`; `Inspector.tsx` | Replace hard mutual-exclusion only with an explicit owner/state transition policy. Never allow conflicting panels or accidental Trace/Runtime session teardown. |
| Static path scope and original member identity | `docs/p20/P20-A-AUDIT.md`, `callPathAnalysis.ts`, `callPathVisualization.ts` | Preserve current GraphPayload scope, calls/constructs policy, JSX exclusion, original IDs and bounded representative paths. |

## 6. Main technical risks

1. **Observability overclaim:** pause snapshots are not full call traces; intermediate completed calls are invisible without tracing/instrumentation.
2. **Breakpoint ownership:** installing/removing breakpoints can alter user debugging behavior or conflict with existing breakpoints.
3. **Identity mismatch:** runtime stack frames (path/line/name) do not always identify one static symbol or aggregate edge.
4. **Temporal semantics:** concurrent threads, async tasks, recursion, tail calls and adapter scheduling mean a single stack is not a total execution order.
5. **Stale asynchronous events:** old DAP events can arrive after mode/session/interval changes; require session and capture generation IDs.
6. **Graph staleness:** source edits can invalidate static endpoint and relation IDs while runtime observations still refer to an older source revision; bind observations to graph/source revisions.
7. **Renderer parity:** projection and aggregate membership must preserve the same semantic roles/hit behavior across WebGL and React Flow.
8. **Camera ownership:** Follow Execution may conflict with manual navigation and existing path focus; manual camera intent needs priority.
9. **Sensitive data and volume:** runtime values and high-frequency traces create privacy, memory, and UI backpressure concerns. Avoid storing locals by default and bound event buffers.
10. **Mode lifecycle complexity:** Trace mutates graph scope and restores a snapshot; Runtime Debug observes an external session; Static Graph Debugger is graph-derived. A single boolean or shared reset routine cannot represent these different ownership rules safely.

## 7. Suggested staged implementation after review

No implementation is started in this audit. Suggested order:

### P22-B — Static endpoint exploration

- Add `from-start` and `to-end` query variants using the existing calls/constructs policy and reachability helper.
- Add endpoint candidate UX from forward/reverse reachability; retain explicit endpoint assignment and current graph-scope caveat.
- Add pure unit tests for one-ended closure, unsupported endpoints, cycles, external aliases, stale graph IDs and deterministic ordering.

### P22-C — Unified Inspector and view model

- Define a typed Static/Runtime/Compare view state and common renderer-neutral node/edge role model.
- Migrate the existing static Graph Debugger Inspector without changing its reviewed behavior.
- Add transient hover preview and Follow Execution preference as independent state; initially Follow may be disabled without runtime event source.
- Keep Trace and Runtime Debug legacy entry points available during parity work.

### P22-D — Runtime boundary observation prototype

- First inventory and test supported VS Code debug adapters/capabilities; do not assume universal support.
- Design explicit opt-in capture ownership and breakpoint cleanup, then prototype Start/End stack snapshots in an isolated Cogic-owned debug session.
- Bind snapshots to session ID, interval ID, source revision, timestamps and mapping confidence; show unmapped frames.
- State clearly that boundaries do not enumerate calls between stops.

### P22-E — Compare, hover and follow

- Add Compare as a derived join: distinguish static-possible edges from runtime-observed events and provide match/unmatched statuses.
- Add bounded runtime event ingestion only if a supported trace source exists; otherwise keep Compare limited to boundary stack snapshots.
- Add hover path preview and optional camera follow with coalescing and manual camera override.
- Verify both renderers consume the same model and aggregate members without synthetic edges.

### P22-F — Migration and retirement decision

- Run lifecycle, privacy, stale-event, performance, and renderer parity validation before removing any dedicated Trace/Runtime UI.
- Migrate capability by capability; preserve Trace scope/step/restore and Runtime session/frame/variable functions unless an explicit replacement has passed acceptance.
- Remove old UI only after documented parity and user review. Do not couple this to the initial static/runtime integration.

## 8. Verification ledger

| Statement | Status |
|---|---|
| Current static pair analysis uses directed reachability intersection and bounded representative paths | VERIFIED from source and `docs/p20/P20-A-AUDIT.md` |
| Existing static visualization model is renderer-neutral and uses original GraphEdge IDs | VERIFIED from source |
| Existing Runtime Debug reports active session/current pause frame and bounded variables preview | VERIFIED from source |
| Existing Runtime Debug records every call between Start and End | NOT VERIFIED; current source shows no such event history |
| DAP breakpoints alone can record all intermediate calls | NOT VERIFIED and not assumed; ordinary pause snapshots cannot show completed calls between stops |
| P21-A outstanding evidence is retained and unchanged | VERIFIED by prior P21-A report/artifact records; no tests rerun here |
| Supported adapter breakpoint/trace capabilities, overhead and mapping accuracy | NOT VERIFIED |
| WebGL/React Flow unified runtime event UI | NOT VERIFIED; no implementation or E2E performed |

## Source files consulted

- [`docs/p20/P20-A-AUDIT.md`](../p20/P20-A-AUDIT.md)
- [`src/graphDebugger/callPathAnalysis.ts`](../../src/graphDebugger/callPathAnalysis.ts)
- [`src/graphDebugger/callPathVisualization.ts`](../../src/graphDebugger/callPathVisualization.ts)
- [`src/shared/protocol.ts`](../../src/shared/protocol.ts)
- [`src/panel/runtimeDebug.ts`](../../src/panel/runtimeDebug.ts)
- [`src/panel/CodeGraphPanel.ts`](../../src/panel/CodeGraphPanel.ts)
- [`webview-ui/src/App.tsx`](../../webview-ui/src/App.tsx)
- [`webview-ui/src/components/GraphDebuggerControls.tsx`](../../webview-ui/src/components/GraphDebuggerControls.tsx)
- [`webview-ui/src/components/CanvasPane.tsx`](../../webview-ui/src/components/CanvasPane.tsx)
- [`webview-ui/src/components/Topbar.tsx`](../../webview-ui/src/components/Topbar.tsx)
- [`webview-ui/src/components/Inspector.tsx`](../../webview-ui/src/components/Inspector.tsx)
- [`src/shared/traceSteps.ts`](../../src/shared/traceSteps.ts)
- [`src/shared/traceExit.ts`](../../src/shared/traceExit.ts)
