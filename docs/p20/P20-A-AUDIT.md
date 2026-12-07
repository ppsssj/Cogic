# P20-A — Graph Debugger audit and contract

## Existing ownership

- `src/shared/protocol.ts` owns the static graph contract. `GraphPayload.edges` uses source and target symbol IDs and original relation IDs. Analyzer call edges are `calls`; `new` expressions emit `constructs` from the containing symbol to the resolved class symbol. JSX component calls are `calls` edges labeled `jsx` and are excluded from this debugger's executable call-path relation set.
- `webview-ui/src/App.tsx` owns graph selection, Architecture mode, Trace mode, and Runtime Debug payload state. Architecture is already blocked while Trace or an active Runtime Debug session owns the dedicated Inspector. Runtime Debug data comes from `src/panel/runtimeDebug.ts` and the `runtimeDebug` protocol message; P20 must not start or stop that session.
- `webview-ui/src/components/CanvasPane.tsx` owns renderer projection, selection, shared WebGL/React Flow graph presentation, and P19-G2's dependency-aware camera request. `architectureFocusBounds()` is a pure bounds helper; Architecture's request transport and camera animation are scoped to that mode and should not be coupled to static path analysis.
- `webview-ui/src/components/Inspector.tsx` hosts the ordinary Inspector and dedicated Architecture Inspector. `ArchitectureControls.tsx` and `src/architecture/architectureExplorer.ts` provide the closest existing patterns for a mode-specific Inspector, stable ranking, dependency details, and source-member preservation.
- Trace is a graph scope/re-analysis workflow (`traceMode`, `TraceScope`, `GraphTraceEvent`, `traceSteps.ts`, `traceExit.ts`); Runtime Debug is actual VS Code session/stack/variable state. Static Graph Debugger reports only possible relations found in the current GraphPayload.

## P20 state and path contract

- `graphDebuggerMode`, Start/End IDs, path analysis, selected representative path, and selected original relation are webview-owned static exploration state. They do not alter `traceMode`, `traceScope`, the Runtime Debug bridge, source analysis requests, or Architecture metrics.
- Architecture and Graph Debugger Inspector modes are mutually exclusive. Starting Graph Debugger while Trace or Runtime Debug is active is disabled; neither existing session is modified.
- Start and End are independently assigned from an explicitly selected graph symbol. File/folder projections are not converted into arbitrary symbols. A class is eligible as a constructor endpoint because analyzer `constructs` targets the class node.
- Reachability uses only directed `calls` and `constructs` edges with both endpoints present in the current GraphPayload. JSX-labeled calls, references, updates, and dataflow do not affect reachability. Original GraphEdge IDs are retained for rendering and relation inspection.
- The analysis is scoped to the current GraphPayload and records graph depth. Forward/reverse reachability intersection is a relevant directed subgraph, not a complete enumeration of all execution sequences. Representative paths are bounded samples; cycles are reported separately.
- Renderer presentation consumes one shared path model. It dims unrelated content, emphasizes actual available nodes and original edge IDs, and does not synthesize relations for filtered or unprojected content. Camera movement is an explicit path-selection intent and reuses current projection and camera mechanisms.

## Preserved behavior

Trace, Runtime Debug, Architecture Health, Semantic Zoom/Selection Lock, existing graph selection, source navigation, and P19-G2 camera focus retain their current owners and contracts. Full cross-mode restoration and React Flow end-to-end parity remain for P20-E/F.
