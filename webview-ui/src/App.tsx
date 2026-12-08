import { createHoverPreview, shouldFocusFrame } from "../../src/graphDebugger/interaction";
import { compatibleObservation, projectObservation, type RuntimeObservationView } from "../../src/graphDebugger/observationProjection";
import { toggleArchitectureInspector } from "../../src/shared/architectureMode";
import { analyzeCallPaths, analyzeCallReachability, isCallPathEndpointReachable, retainCallPathEndpoints, type CallPathAnalysis } from "../../src/graphDebugger/callPathAnalysis";
import { endpointPickDecision, toggleEndpointPicking, type EndpointPickingMode } from "../../src/graphDebugger/endpointPicking";
import { buildCallPathVisualState, buildCallReachabilityVisualState, type CallPathVisualState } from "../../src/graphDebugger/callPathVisualization";
import { buildArchitectureView, type ArchitecturePolicy } from "../../src/architecture/architectureView";
import type { ArchitectureView } from "../../src/architecture/architectureView";
import type { ArchitectureLegendSummary } from "../../src/architecture/architectureVisualization";
import { architectureSelectionUnits, architecturePairKey } from "../../src/architecture/architectureVisualization";
import type { CyclePath } from "../../src/architecture/architectureCycles";
import { ArchitectureViewCache, effectiveArchitectureMetric, resolveArchitectureLevel, type ArchitectureMetric } from "../../src/architecture/architectureViewState";
import { ArchitectureControls } from "./components/ArchitectureControls";
import { GraphDebuggerControls } from "./components/GraphDebuggerControls";
import { mergeGraphPayload } from "../../src/shared/graphMerge";
import { clearSelectionFocus, escapeAction } from "../../src/shared/selectionEscape";
import { relationHighlightId } from "../../src/shared/relationPreview";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Topbar } from "./components/Topbar";
import { FiltersBar, type ChipKey } from "./components/FiltersBar";
import { CanvasPane } from "./components/CanvasPane";
import { Inspector } from "./components/Inspector";
import type { AggregateSelection } from "./components/AggregateEdge";
import type { AggregateMemberEnd } from "./components/AggregatePanel";
import type { EdgeMember } from "../../src/shared/edgeAggregation";
import {
  getVSCodeApi,
  isExtToWebviewMessage,
  type ExtToWebviewMessage,
  type CodeDiagnostic,
  type GraphEdge,
  type GraphNode,
  type GraphPayload,
  type GraphTraceEvent,
  type JsxSite,
  type RuntimeDebugPayload,
  type TraceScope,
  type UINotice,
  type WebviewToExtMessage,
} from "./lib/vscode";
import {
  pushWebviewDebugEvent,
} from "./lib/debugLog";
import { configurePipelineProfile, newProfileRequestId, pipelineEnabled, profileWebview } from "./lib/pipelineProfile";
import { DEFAULT_CANVAS_RENDERER, parseCanvasRenderer } from "../../src/shared/canvasRenderer";
import { DEFAULT_SEMANTIC_ZOOM_ENABLED, type SemanticViewMode } from "../../src/shared/semanticZoom";
import { parseEdgeRoutingMode, type EdgeRoutingMode } from "../../src/shared/routeRefiner";
import { DEFAULT_EDGE_FOCUS_ENABLED, EMPTY_EDGE_FOCUS, focusOnly, pruneFocus, toggleFocusEdge, toggleFocusNode, type EdgeFocus } from "../../src/shared/edgeFocus";

import type { SemanticViewStatus } from "./components/CanvasPane";
import { ownsLoading } from "../../src/shared/requestOwnership";
import { buildGraphFromTrace } from "../../src/shared/traceSteps";
import {
  DEFAULT_DATAFLOW_MOTION_POLICY,
  parseDataflowMotionPolicy,
  type DataflowMotionPolicy,
} from "../../src/shared/dataflowMotion";
import {
  decideTraceExit,
  gateActiveResult,
  queueExpandDuringCheck,
  settleRestoreCheck,
  traceExitAnalysisTarget,
  type RestoreCheck,
  type PreTraceTarget,
} from "../../src/shared/traceExit";
import "./styles/index.css";

const vscode = getVSCodeApi();
configurePipelineProfile((message) => vscode.postMessage(message));

type ActiveFilePayload = Extract<
  ExtToWebviewMessage,
  { type: "activeFile" }
>["payload"];
type SelectionPayload = Extract<
  ExtToWebviewMessage,
  { type: "selection" }
>["payload"];
type WorkspaceFilesPayload = Extract<
  ExtToWebviewMessage,
  { type: "workspaceFiles" }
>["payload"];
type AnalysisPayload = Extract<
  ExtToWebviewMessage,
  { type: "analysisResult" }
>["payload"];
type AnalysisRequest = Extract<
  ExtToWebviewMessage,
  { type: "analysisResult" }
>["request"];
type FlowExportResultPayload = Extract<
  ExtToWebviewMessage,
  { type: "flowExportResult" }
>["payload"];
type RuntimeDebugState = Extract<
  ExtToWebviewMessage,
  { type: "runtimeDebug" }
>["payload"];
type HostStatePayload = Extract<
  ExtToWebviewMessage,
  { type: "hostState" }
>["payload"];
type AnalysisCacheStatePayload = Extract<
  ExtToWebviewMessage,
  { type: "analysisCacheState" }
>["payload"];
type NoticeSeverity = UINotice["severity"];
type OpenLocationPayload = Extract<
  WebviewToExtMessage,
  { type: "openLocation" }
>["payload"];
type InspectorSelectionOrigin =
  | "graph"
  | "runtime"
  | "selected-evidence"
  | "analysis-graph"
  | "analysis-import"
  | "analysis-call"
  | "analysis-diagnostic";

type RuntimeNodeMatch =
  | {
      mode: "exact-range";
      node: GraphNode;
      distance: 0;
    }
  | {
      mode: "name-fallback" | "nearest-fallback";
      node: GraphNode;
      distance: number;
    }
  | {
      mode: "outside-root" | "no-file-in-graph" | "no-nearby-match";
      node: null;
      distance?: number;
    };

const ENABLE_OPEN_LOCATION = true;

function findNodeById(graph: GraphPayload | undefined, id: string | null) {
  if (!graph || !id) return null;
  return graph.nodes.find((n) => n.id === id) ?? null;
}

/** The normal graph and context just before a trace started. */
type PreTraceSnapshot = PreTraceTarget & {
  graph: GraphPayload | undefined;
  analysis: AnalysisPayload;
  expandedFiles: string[];
  selectedNodeId: string | null;
  selectedNodeIds: string[];
};

function getGraphCounts(graph: GraphPayload | undefined) {
  return {
    hasGraph: Boolean(graph),
    nodes: graph?.nodes.length ?? 0,
    edges: graph?.edges.length ?? 0,
  };
}

function getAnalysisPayloadCounts(payload: AnalysisPayload) {
  return {
    hasPayload: Boolean(payload),
    graphNodes: payload?.graph?.nodes.length ?? 0,
    graphEdges: payload?.graph?.edges.length ?? 0,
    traceEvents: payload?.trace?.length ?? 0,
    diagnostics: payload?.diagnostics?.length ?? 0,
  };
}

function getTraceEventKey(event: GraphTraceEvent) {
  return event.type === "node" ? `node:${event.node.id}` : `edge:${event.edge.id}`;
}

function areTraceEventsEquivalent(
  prev: GraphTraceEvent[] | null,
  next: GraphTraceEvent[],
) {
  if (!prev || prev.length !== next.length) {
    return false;
  }

  for (let i = 0; i < prev.length; i += 1) {
    if (getTraceEventKey(prev[i]) !== getTraceEventKey(next[i])) {
      return false;
    }
  }

  return true;
}

function getNodeDebugInfo(node: GraphNode | null) {
  if (!node) return {};
  return {
    nodeId: node.id,
    nodeKind: node.kind,
    filePath: node.file,
    line: node.range.start.line + 1,
  };
}

function isNodeModulesPath(filePath: string | null | undefined) {
  if (!filePath) return false;
  return filePath.replace(/\\/g, "/").includes("/node_modules/");
}


type Pos = { line: number; character: number };
function cmpPos(a: Pos, b: Pos) {
  if (a.line !== b.line) return a.line - b.line;
  return a.character - b.character;
}
function inRange(pos: Pos, start: Pos, end: Pos) {
  return cmpPos(pos, start) >= 0 && cmpPos(pos, end) <= 0;
}
function normalizePath(p: string) {
  return p.replace(/\\/g, "/");
}
function shortBaseName(p: string) {
  const norm = normalizePath(p);
  const parts = norm.split("/");
  return parts[parts.length - 1] || p;
}
function dirName(p: string) {
  const norm = normalizePath(p);
  const idx = norm.lastIndexOf("/");
  return idx >= 0 ? norm.slice(0, idx) : norm;
}
function normalizeComparablePath(p: string) {
  return normalizePath(p).toLowerCase();
}
function clampGraphDepth(depth: number) {
  if (!Number.isFinite(depth)) {return 0;}
  return Math.max(0, Math.min(3, Math.round(depth)));
}
function describeDepth(graphDepth: number) {
  if (graphDepth <= 0) return "file only";
  if (graphDepth === 1) return "direct connections";
  return `${graphDepth} hops`;
}
function uriToFsPath(uri: string): string {
  if (!uri.startsWith("file://")) return uri;
  let p = decodeURIComponent(uri.replace("file://", ""));
  if (p.match(/^\/[A-Za-z]:\//)) p = p.slice(1); // windows /C:/...
  return p;
}
function fsPathToUri(filePath: string): string {
  const normalized = normalizePath(filePath);
  const uriPath = normalized.match(/^[A-Za-z]:\//)
    ? `/${normalized}`
    : normalized;
  return `file://${encodeURI(uriPath)}`;
}
function inferLanguageIdFromPath(filePath: string): string {
  const normalized = normalizePath(filePath).toLowerCase();
  if (normalized.endsWith(".tsx")) return "typescriptreact";
  if (normalized.endsWith(".ts")) return "typescript";
  if (normalized.endsWith(".jsx")) return "javascriptreact";
  if (normalized.endsWith(".js")) return "javascript";
  return "plaintext";
}
function matchesRootTarget(
  filePath: string,
  rootTarget:
    | {
        kind: "file" | "folder";
        path: string;
      }
    | null,
) {
  if (!rootTarget) {
    return true;
  }

  const normalizedFilePath = normalizeComparablePath(filePath);
  if (rootTarget.kind === "file") {
    return normalizedFilePath === normalizeComparablePath(rootTarget.path);
  }

  return normalizeComparablePath(dirName(filePath)) === normalizeComparablePath(rootTarget.path);
}
function getPrimaryGraphFilePath(graph: GraphPayload | undefined): string | null {
  if (!graph?.nodes.length) return null;

  const localCounts = new Map<string, number>();
  for (const node of graph.nodes) {
    if (node.kind === "file" || node.kind === "external") continue;
    localCounts.set(node.file, (localCounts.get(node.file) ?? 0) + 1);
  }

  if (localCounts.size > 0) {
    return [...localCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  }

  const fileNode = graph.nodes.find((node) => node.kind === "file");
  return fileNode?.file ?? graph.nodes[0]?.file ?? null;
}
function rangeSize(range: GraphNode["range"]) {
  return (
    (range.end.line - range.start.line) * 1_000_000 +
    (range.end.character - range.start.character)
  );
}
function distanceToRange(pos: Pos, range: GraphNode["range"]) {
  if (cmpPos(pos, range.start) < 0) {
    return (
      (range.start.line - pos.line) * 1_000_000 +
      (range.start.character - pos.character)
    );
  }
  if (cmpPos(pos, range.end) > 0) {
    return (
      (pos.line - range.end.line) * 1_000_000 +
      (pos.character - range.end.character)
    );
  }
  return 0;
}
function findGraphNodeForRuntimeFrame(
  graph: GraphPayload | undefined,
  frame: RuntimeDebugPayload["frame"],
) : RuntimeNodeMatch {
  if (!graph || !frame?.filePath || frame.line === undefined) {
    return { mode: "no-file-in-graph", node: null };
  }

  const filePath = normalizeComparablePath(frame.filePath);
  const pos = {
    line: frame.line,
    character: frame.column ?? 0,
  };

  const sameFileNodes = graph.nodes.filter(
    (node) => normalizeComparablePath(node.file) === filePath,
  );
  if (sameFileNodes.length === 0) {
    return { mode: "no-file-in-graph", node: null };
  }

  const containing = sameFileNodes
    .filter((node) => inRange(pos, node.range.start, node.range.end))
    .sort((a, b) => {
      const filePenaltyA = a.kind === "file" ? 1 : 0;
      const filePenaltyB = b.kind === "file" ? 1 : 0;
      if (filePenaltyA !== filePenaltyB) return filePenaltyA - filePenaltyB;
      return rangeSize(a.range) - rangeSize(b.range);
    });
  if (containing.length > 0 && containing[0]) {
    return { mode: "exact-range", node: containing[0], distance: 0 };
  }

  const runtimeName = frame.name?.trim();
  const normalizedRuntimeName = runtimeName?.replace(/\s+/g, "") ?? null;
  if (normalizedRuntimeName) {
    const byName = sameFileNodes
      .filter((node) => node.kind !== "file")
      .filter((node) => node.name.replace(/\s+/g, "") === normalizedRuntimeName)
      .sort((a, b) => {
        const distanceDiff = distanceToRange(pos, a.range) - distanceToRange(pos, b.range);
        if (distanceDiff !== 0) return distanceDiff;
        return rangeSize(a.range) - rangeSize(b.range);
      });
    if (byName.length > 0 && byName[0]) {
      return {
        mode: "name-fallback",
        node: byName[0],
        distance: distanceToRange(pos, byName[0].range),
      };
    }
  }

  const nearest = sameFileNodes
    .filter((node) => node.kind !== "file")
    .sort((a, b) => {
      const distanceDiff = distanceToRange(pos, a.range) - distanceToRange(pos, b.range);
      if (distanceDiff !== 0) return distanceDiff;
      return rangeSize(a.range) - rangeSize(b.range);
    });
  const nearestNode = nearest[0] ?? null;
  if (!nearestNode) {
    return { mode: "no-nearby-match", node: null };
  }

  const nearestDistance = distanceToRange(pos, nearestNode.range);
  const maxFallbackDistance = 2_000_200;
  if (nearestDistance > maxFallbackDistance) {
    return { mode: "no-nearby-match", node: null, distance: nearestDistance };
  }

  return {
    mode: "nearest-fallback",
    node: nearestNode,
    distance: nearestDistance,
  };
}

type TracePreviewTarget = {
  requestId: string;
  title: string;
  subtitle: string;
  description: string;
  filePath: string;
  range: GraphNode["range"];
};

function findGraphNode(
  primary: GraphPayload | undefined,
  secondary: GraphPayload | undefined,
  id: string,
) {
  return primary?.nodes.find((n) => n.id === id) ?? secondary?.nodes.find((n) => n.id === id) ?? null;
}

function buildTracePreviewTarget(
  event: GraphTraceEvent | null,
  liveGraph: GraphPayload | undefined,
  fullGraph: GraphPayload | undefined,
  traceCursor: number,
  traceTotal: number,
): TracePreviewTarget | null {
  if (!event) return null;

  const stepLabel =
    traceTotal > 0 ? `Step ${traceCursor} / ${traceTotal}` : `Step ${traceCursor}`;

  if (event.type === "node") {
    return {
      requestId: `trace-node-${traceCursor}-${event.node.id}`,
      title: `${stepLabel} · ${event.node.kind}`,
      subtitle: `${event.node.name} · ${shortBaseName(event.node.file)}`,
      description: "Current trace step is introducing this node into the graph.",
      filePath: event.node.file,
      range: event.node.range,
    };
  }

  const sourceNode = findGraphNode(liveGraph, fullGraph, event.edge.source);
  const targetNode = findGraphNode(liveGraph, fullGraph, event.edge.target);
  const primaryNode = sourceNode ?? targetNode;
  if (!primaryNode) return null;

  return {
    requestId: `trace-edge-${traceCursor}-${event.edge.id}`,
    title: `${stepLabel} · ${event.edge.kind}`,
    subtitle: `${sourceNode?.name ?? event.edge.source} -> ${targetNode?.name ?? event.edge.target}`,
    description: "Current trace step is connecting these nodes. The preview shows the source-side code context.",
    filePath: primaryNode.file,
    range: primaryNode.range,
  };
}

function summarizeDiagnostics(diagnostics: CodeDiagnostic[]): UINotice | null {
  if (!diagnostics.length) return null;

  const errorCount = diagnostics.filter((d) => d.severity === "error").length;
  const warningCount = diagnostics.filter((d) => d.severity === "warning").length;
  const top = diagnostics[0];
  const labelParts: string[] = [];
  if (errorCount) labelParts.push(`${errorCount} error${errorCount > 1 ? "s" : ""}`);
  if (warningCount) {
    labelParts.push(`${warningCount} warning${warningCount > 1 ? "s" : ""}`);
  }
  if (!labelParts.length) {
    labelParts.push(`${diagnostics.length} diagnostic${diagnostics.length > 1 ? "s" : ""}`);
  }

  return {
    id: `diagnostics-${Date.now()}`,
    scope: "canvas",
    severity: errorCount > 0 ? "error" : warningCount > 0 ? "warning" : "info",
    message: `TypeScript reported ${labelParts.join(" and ")}`,
    detail: top.filePath
      ? `${shortBaseName(top.filePath)} · TS${top.code}: ${top.message}`
      : `TS${top.code}: ${top.message}`,
    source: "typescript-diagnostics",
    counts: { errors: errorCount, warnings: warningCount, other: diagnostics.length - errorCount - warningCount },
  };
}

function downloadText(filename: string, text: string, type: string) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();

  URL.revokeObjectURL(url);
}

function downloadDataUrl(filename: string, dataUrl: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function dataUrlToBase64(dataUrl: string) {
  const [, base64 = ""] = dataUrl.split(",", 2);
  return base64;
}

function dataUrlToText(dataUrl: string) {
  const [, encoded = ""] = dataUrl.split(",", 2);
  return decodeURIComponent(encoded);
}

function hashString(value: string) {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return hash >>> 0;
}

function isHostedInVSCode() {
  return typeof window.acquireVsCodeApi === "function";
}

type ToastKind = "info" | "success" | "warning" | "error";
type ToastState = { open: boolean; kind: ToastKind; message: string };
type InspectorPlacement = "auto" | "left" | "right" | "bottom";
type EffectiveInspectorPlacement = Exclude<InspectorPlacement, "auto">;
type ExportFormat = "json" | "jpg" | "svg";
type FocusedFlowState = {
  edgeId: string;
  sourceId: string;
  targetId: string;
};
/** The context is kept so a selection from another graph, filter, root or trace mode is ignored. */
type AggregateState = {
  selection: AggregateSelection;
  graph: GraphPayload | undefined;
  filter: ChipKey[];
  rootTarget: GraphRootTarget;
  traceMode: boolean;
};
type SnapshotFormat = "jpg" | "svg";
type SnapshotExporter = (format: SnapshotFormat) => Promise<string>;
type FlowPreviewState = FocusedFlowState & {
  origin: "manual" | "trace";
};
type InspectorFocusRequest = {
  nodeId: string;
  token: number;
};
type GraphRootTarget =
  | {
      kind: "file" | "folder";
      path: string;
    }
  | null;
type AnalysisLoadingState = {
  active: boolean;
  message: string;
  detail?: string;
};

export default function App() {
  const [hostState, setHostState] = useState<HostStatePayload>({
    currentHost: "panel",
    sidebarLocation: "left",
  });
  const [analysisCacheState, setAnalysisCacheState] =
    useState<AnalysisCacheStatePayload>({ enabled: true });
  const [activeFile, setActiveFile] = useState<ActiveFilePayload>(null);
  const [workspaceFiles, setWorkspaceFiles] =
    useState<WorkspaceFilesPayload | null>(null);
  const [selection, setSelection] = useState<SelectionPayload>(null);
  const [analysis, setAnalysis] = useState<AnalysisPayload>(null);
  // P17-G.2 test hook, only with COGIC_WEBGL_FAULT=armable (the same meta guard as the WebGL fault hook): appends
  // synthetic diagnostics to the current analysis, so display contracts (warnings, "+N more") can be checked where
  // TypeScript produces no such input. Never present in a normal session.
  useEffect(() => {
    const meta = document.querySelector('meta[name="cogic-webgl-fault"]')?.getAttribute("content") ?? "";
    if (!meta.split(",").map((s) => s.trim()).includes("armable")) return;
    const w = window as unknown as Record<string, unknown>;
    w.__cogicSyntheticDiagnostics = (list: CodeDiagnostic[]) =>
      setAnalysis((prev) => {
        if (!prev) return prev;
        const diagnostics = [...(prev.diagnostics ?? []), ...list];
        queueMicrotask(() => setCanvasNotice(summarizeDiagnostics(diagnostics)));
        return { ...prev, diagnostics };
      });
    return () => { delete w.__cogicSyntheticDiagnostics; };
  }, []);
  // Hidden setting cogic.experimental.dataflowMotion; safe (static dashes) until told otherwise (P15-RC).
  const [dataflowMotion, setDataflowMotion] = useState<DataflowMotionPolicy>(DEFAULT_DATAFLOW_MOTION_POLICY);
  // Hidden setting cogic.experimental.renderer: WebGL is primary (P17-C); React Flow only when chosen explicitly.
  const [canvasRenderer, setCanvasRenderer] = useState<"reactflow" | "webgl">(DEFAULT_CANVAS_RENDERER);
  // Setting cogic.experimental.semanticZoom (P17-A); on unless the host says the setting is explicitly false.
  const [semanticZoomEnabled, setSemanticZoomEnabled] = useState(DEFAULT_SEMANTIC_ZOOM_ENABLED);
  // P17-D View control: the mode the user chose and what the canvas applies (reported only on level changes).
  const [semanticViewMode, setSemanticViewMode] = useState<SemanticViewMode>("auto");
  const [semanticViewStatus, setSemanticViewStatus] = useState<SemanticViewStatus | null>(null);
  // P17-D.1 Edge Focus: which nodes and relations the canvas draws relations for; separate from the selection.
  const [edgeFocus, setEdgeFocus] = useState<EdgeFocus>(EMPTY_EDGE_FOCUS);
  const edgeFocusRef = useRef(edgeFocus);
  edgeFocusRef.current = edgeFocus;
  const selectionFocusRef = useRef(new Set<string>());
  // P17-E: setting cogic.experimental.edgeFocus; on unless the host says the setting is explicitly false.
  const [edgeFocusEnabled, setEdgeFocusEnabled] = useState(DEFAULT_EDGE_FOCUS_ENABLED);
  // P18-C3A: hidden setting cogic.experimental.edgeRouting (canonical P18-C1 routes unless it says otherwise)
  const [edgeRoutingMode, setEdgeRoutingMode] = useState<EdgeRoutingMode>("canonical");
  const edgeFocusEnabledRef = useRef(edgeFocusEnabled);
  edgeFocusEnabledRef.current = edgeFocusEnabled;
  // Every user change of the focus goes through here (the profile harness times it to the first stable frame).
  const requestEdgeFocus = useCallback((update: EdgeFocus | ((current: EdgeFocus) => EdgeFocus)) => {
    if (pipelineEnabled) {
      const store = window.__CODEGRAPH_WEBVIEW_DEBUG__;
      if (store) store.focusRequestedAt = performance.now();
    }
    if (!edgeFocusEnabledRef.current) return;
    setEdgeFocus(update);
  }, []);
  const [profileRequestId, setProfileRequestId] = useState<string | null>(null);

  const [graphState, setGraphState] = useState<GraphPayload | undefined>(
    undefined,
  );

  const expandedFilesRef = useRef<Set<string>>(new Set());

  const [activeChip, setActiveChip] = useState<ChipKey[]>(["all"]);
  const [searchQuery, setSearchQuery] = useState("");
  const [traceMode, setTraceMode] = useState(false);
  const [traceScope, setTraceScope] = useState<TraceScope>("single-file");
  const [traceAnchorFilePath, setTraceAnchorFilePath] = useState<string | null>(null);
  const LS_GRAPH_DEPTH = "cg.graphDepth";
  const [graphDepth, setGraphDepth] = useState<number>(() => {
    try {
      return clampGraphDepth(Number(localStorage.getItem(LS_GRAPH_DEPTH) ?? "0"));
    } catch {
      return 0;
    }
  });
  const [traceEvents, setTraceEvents] = useState<GraphTraceEvent[] | null>(null);
  const [traceCursor, setTraceCursor] = useState(0);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [inspectorSelectionOrigin, setInspectorSelectionOrigin] =
    useState<InspectorSelectionOrigin>("graph");
  const [inspectorPreviewEdgeId, setInspectorPreviewEdgeId] = useState<string | null>(null);
  const [inspectorLensEdgeId, setInspectorLensEdgeId] = useState<string | null>(null);
  const inspectorLensCloseRef = useRef<(() => void) | null>(null);
  const registerInspectorLensClose = useCallback((close: (() => void) | null) => { inspectorLensCloseRef.current = close; }, []);
  useEffect(() => { setInspectorPreviewEdgeId(null); }, [activeChip, graphState]);
  const [focusedFlow, setFocusedFlow] = useState<FocusedFlowState | null>(null);
  const [aggregateState, setAggregateState] = useState<AggregateState | null>(null);
  // P18-E: CanvasPane selects a drawn edge by id (the Inspector switches to a sibling or an overlapping relation)
  const edgeSelectorRef = useRef<((id: string) => void) | null>(null);
  const aggregateStateRef = useRef(aggregateState);
  aggregateStateRef.current = aggregateState;
  const [inspectorFocusRequest, setInspectorFocusRequest] =
    useState<InspectorFocusRequest | null>(null);
  const [graphDebuggerMode, setGraphDebuggerMode] = useState(false);
  const [graphDebuggerAnalysisMode, setGraphDebuggerAnalysisMode] = useState<"static" | "compare" | "runtime">("static");
  const [runtimeDebug, setRuntimeDebug] = useState<RuntimeDebugState | null>(null);
  const [followExecution, setFollowExecution] = useState(false);
  const [returnFrame, setReturnFrame] = useState<string | null>(null);
  const [runtimeReturnToken, setRuntimeReturnToken] = useState(0);

  const [rootTarget, setRootTarget] = useState<GraphRootTarget>(null);

  // Inspector UI
  const LS_INSPECTOR_OPEN = "cg.inspector.open";
  const LS_INSPECTOR_WIDTH = "cg.inspector.width";
  const LS_INSPECTOR_HEIGHT = "cg.inspector.height";
  const LS_INSPECTOR_PLACEMENT = "cg.inspector.placement";
  const appRootRef = useRef<HTMLDivElement | null>(null);
  // P17-G.1d: the canvas diagnostics summary opens the Inspector's Analysis section (all diagnostics, attributed or not).
  const [diagnosticsRequest, setDiagnosticsRequest] = useState(0);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem(LS_INSPECTOR_OPEN);
      return v === null ? true : v === "1";
    } catch {
      return true;
    }
  });
  const [inspectorWidth, setInspectorWidth] = useState<number>(() => {
    try {
      const v = localStorage.getItem(LS_INSPECTOR_WIDTH);
      const n = v ? Number(v) : 360;
      return Number.isFinite(n) ? Math.min(720, Math.max(260, n)) : 360;
    } catch {
      return 360;
    }
  });
  const [inspectorHeight, setInspectorHeight] = useState<number>(() => {
    try {
      const v = localStorage.getItem(LS_INSPECTOR_HEIGHT);
      const n = v ? Number(v) : 280;
      return Number.isFinite(n) ? Math.min(520, Math.max(180, n)) : 280;
    } catch {
      return 280;
    }
  });
  const [inspectorPlacement, setInspectorPlacement] =
    useState<InspectorPlacement>(() => {
      try {
        const v = localStorage.getItem(LS_INSPECTOR_PLACEMENT);
        return v === "left" || v === "right" || v === "bottom" ? v : "auto";
      } catch {
        return "auto";
      }
    });
  const [appWidth, setAppWidth] = useState<number>(() => {
    if (typeof window === "undefined") return 1280;
    return window.innerWidth;
  });
  const [isResizingInspector, setIsResizingInspector] = useState(false);

  // Toast + export status
  const [toast, setToast] = useState<ToastState>({
    open: false,
    kind: "info",
    message: "",
  });
  const [canvasNotice, setCanvasNotice] = useState<UINotice | null>(null);
  const [inspectorNotice, setInspectorNotice] = useState<UINotice | null>(null);
  const runningAnalysisIds = useRef(new Set<string>());
  const [analysisRunning, setAnalysisRunning] = useState(false);
  const [analysisLoading, setAnalysisLoading] =
    useState<AnalysisLoadingState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const effectiveTraceDepth = traceScope === "current-depth" ? graphDepth : 0;
  const traceLoadingDetail =
    traceScope === "current-depth"
      ? `Tracing the current graph scope with ${describeDepth(graphDepth)}.`
      : "Tracing a single file and preparing a step-by-step graph view.";

  const [exportStatus, setExportStatus] = useState<"idle" | "exporting" | "done">(
    "idle",
  );
  const [exportFormat, setExportFormat] = useState<ExportFormat | null>(null);
  const snapshotExporterRef = useRef<SnapshotExporter | null>(null);
  const latestUserActiveRef = useRef<string | null>(null);
  const latestUserRequestRef = useRef<string | null>(null);
  const loadingOwnerRef = useRef<string | null>(null);
  const activePendingRef = useRef(false);
  const userSequenceRef = useRef<number | undefined>(undefined);

  const postMessage = useCallback((
    origin: string,
    message: WebviewToExtMessage,
    detail?: Record<string, unknown>,
  ) => {
    if (message.type === "analyzeActiveFile" || message.type === "analyzeWorkspace" || message.type === "selectWorkspaceFile" || message.type === "expandNode") {
      const requestId = newProfileRequestId();
      message = { ...message, payload: { ...message.payload, profileRequestId: requestId } } as WebviewToExtMessage;
      if (message.type !== "expandNode" || !activePendingRef.current) {
        latestUserRequestRef.current = requestId;
        loadingOwnerRef.current = requestId;
      }
      if (message.type !== "expandNode") {
        latestUserActiveRef.current = requestId;
        activePendingRef.current = true;
        userSequenceRef.current = undefined;
      }
      profileWebview("request.sent", requestId, { origin, action: message.type });
    }
    pushWebviewDebugEvent(`webview.postMessage.${message.type}`, {
      origin,
      ...detail,
    });
    vscode.postMessage(message);
  }, []);

  const postOpenLocation = useCallback((
    origin: string,
    payload: OpenLocationPayload,
    detail?: Record<string, unknown>,
  ) => {
    if (!ENABLE_OPEN_LOCATION) {
      pushWebviewDebugEvent("openLocation.disabled", {
        origin,
        filePath: payload.filePath,
        preserveFocus: payload.preserveFocus ?? false,
        startLine: payload.range?.start.line ?? null,
        endLine: payload.range?.end.line ?? null,
        ...detail,
      });
      return;
    }

    postMessage(
      origin,
      {
        type: "openLocation",
        payload,
      },
      detail,
    );
  }, [postMessage]);

  const finishExport = () => {
    setExportStatus("done");
    window.setTimeout(() => setExportStatus("idle"), 900);
    setExportFormat(null);
  };

  const showToast = useCallback((kind: ToastKind, message: string, ms = 1800) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ open: true, kind, message });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((t) => ({ ...t, open: false }));
      toastTimerRef.current = null;
    }, ms);
  }, []);

  const clearSelectedNodes = useCallback(() => {
    setSelectedNodeId(null);
    setSelectedNodeIds([]);
    setAggregateState(null);
  }, []);

  const syncGraphRoot = useCallback((nextRoot: GraphRootTarget) => {
    setRootTarget(nextRoot);
    postMessage("app.graphRoot.sync", {
      type: "setGraphRoot",
      payload: { root: nextRoot },
    });
  }, [postMessage]);

  const finishAnalysisLoading = useCallback((requestId?: string) => {
    if (requestId && !ownsLoading(loadingOwnerRef.current, requestId)) return;
    loadingOwnerRef.current = null;
    setAnalysisLoading(null);
  }, []);

  const traceStateRequestRef = useRef(0);
  const nextTraceStateRequestId = useCallback(() => `trace-state-${++traceStateRequestRef.current}`, []);
  const syncTraceState = useCallback((nextTraceMode: boolean, nextTraceScope: TraceScope, requestId?: string) => {
    postMessage("trace.state.sync", {
      type: "setTraceState",
      payload: {
        traceMode: nextTraceMode,
        traceScope: nextTraceScope,
        requestId: requestId ?? nextTraceStateRequestId(),
      },
    });
  }, [nextTraceStateRequestId, postMessage]);

  const noticeSeverityToToastKind = (severity: NoticeSeverity): ToastKind => {
    if (severity === "warning") return "warning";
    if (severity === "error") return "error";
    return "info";
  };

  const applyNotice = useEffectEvent((notice: UINotice) => {
    if (notice.requestId && notice.requestId !== latestUserRequestRef.current) return;
    if (notice.source === "auto-analysis" && activePendingRef.current) return;
    if (
      notice.scope === "canvas" ||
      notice.source === "analyzeActiveFile" ||
      notice.source === "analyzeWorkspace" ||
      notice.source === "expandNode" ||
      notice.source === "auto-analysis"
    ) {
      if (notice.requestId) finishAnalysisLoading(notice.requestId);
      else if (!loadingOwnerRef.current) setAnalysisLoading(null);
    }

    if (notice.scope === "toast") {
      const text = notice.detail
        ? `${notice.message}: ${notice.detail}`
        : notice.message;
      showToast(noticeSeverityToToastKind(notice.severity), text, 2600);
      return;
    }

    if (notice.scope === "canvas") {
      setCanvasNotice(notice);
      return;
    }

    setInspectorNotice(notice);
  });

  const handleFlowExportResult = useEffectEvent(
    (result: FlowExportResultPayload) => {
      if (result.ok) {
        finishExport();
        showToast("success", "Export complete", 1500);
        return;
      }

      setExportStatus("idle");
      setExportFormat(null);
      if (result.canceled) return;
      showToast("error", result.error || "Export failed");
    },
  );


  const graphRef = useRef<GraphPayload | undefined>(undefined);
  const activeGraphGenerationRef = useRef(-1);
  const latestActiveSequenceRef = useRef(0);
  const traceEventsRef = useRef<GraphTraceEvent[] | null>(null);
  const traceCursorRef = useRef(0);
  // Trace session: set and cleared only by enterTraceMode and exitTraceMode.
  const traceModeRef = useRef(false);
  const preTraceSnapshotRef = useRef<PreTraceSnapshot | null>(null);
  const traceSourceChangedRef = useRef(false);
  const traceTextByUriRef = useRef(new Map<string, string>());
  const traceResultAppliedRef = useRef(false);
  // The highest request sequence the extension reported as started, and its value when the last
  // trace ended: results of requests started up to then belong to that trace session.
  const maxStartedSequenceRef = useRef(0);
  const traceExitBoundaryRef = useRef<number | null>(null);
  // A restored graph waits for the extension to confirm its generation (see settleRestoreCheck).
  const restoreCheckRef = useRef<RestoreCheck | null>(null);
  const restoreFallbackRef = useRef<(() => void) | null>(null);
  const sendExpandRef = useRef<(filePath: string) => void>(() => {});

  useEffect(() => {
    graphRef.current = graphState;
  }, [graphState]);

  useEffect(() => {
    traceEventsRef.current = traceEvents;
  }, [traceEvents]);

  useEffect(() => {
    traceCursorRef.current = traceCursor;
  }, [traceCursor]);

  useEffect(() => {
    pushWebviewDebugEvent("app.graphState.changed", {
      ...getGraphCounts(graphState),
      traceMode,
    });
  }, [graphState, traceMode]);

  useEffect(() => {
    pushWebviewDebugEvent("app.selectedNode.changed", {
      selectedNodeId,
      selectedNodeIds,
    });
  }, [selectedNodeId, selectedNodeIds]);

  useEffect(() => {
    const root = appRootRef.current;
    if (!root || typeof ResizeObserver === "undefined") return;

    const updateBounds = (nextWidth?: number) => {
      const width = nextWidth ?? root.clientWidth;
      if (width > 0) setAppWidth(width);
    };

    updateBounds();

    const observer = new ResizeObserver((entries) => {
      updateBounds(entries[0]?.contentRect.width);
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent<unknown>) => {
      if (!isExtToWebviewMessage(event.data)) return;

      const msg = event.data;

      if (msg.type === "hostState") {
        const payload: HostStatePayload = msg.payload;
        setHostState(payload);
        return;
      }

      if (msg.type === "dataflowMotion") {
        setDataflowMotion(parseDataflowMotionPolicy(msg.payload.policy));
        return;
      }

      if (msg.type === "edgeFocus") {
        const on = msg.payload.enabled === true;
        setEdgeFocusEnabled(on);
        if (!on) setEdgeFocus(EMPTY_EDGE_FOCUS);
        return;
      }

      if (msg.type === "edgeRouting") {
        setEdgeRoutingMode(parseEdgeRoutingMode(msg.payload.mode));
        return;
      }

      if (msg.type === "semanticZoom") {
        setSemanticZoomEnabled(msg.payload.enabled === true);
        return;
      }

      if (msg.type === "canvasRenderer") {
        const next = parseCanvasRenderer(msg.payload.renderer);
        setCanvasRenderer(next);
        return;
      }

      if (msg.type === "analysisCacheState") {
        setAnalysisCacheState(msg.payload);
        return;
      }

      if (msg.type === "activeFile") {
        // An edit during a trace makes the graph from before it out of date.
        if (traceModeRef.current && msg.payload) {
          const seen = traceTextByUriRef.current.get(msg.payload.uri);
          if (seen !== undefined && seen !== msg.payload.text) traceSourceChangedRef.current = true;
          traceTextByUriRef.current.set(msg.payload.uri, msg.payload.text);
        }
        setActiveFile(msg.payload);
        return;
      }

      if (msg.type === "workspaceFiles") {
        setWorkspaceFiles(msg.payload);
        return;
      }

      if (msg.type === "selection") {
        setSelection(msg.payload);
        return;
      }

      if (msg.type === "uiNotice") {
        applyNotice(msg.payload);
        return;
      }

      if (msg.type === "flowExportResult") {
        handleFlowExportResult(msg.payload);
        return;
      }

      if (msg.type === "runtimeDebug") {
        setRuntimeDebug(msg.payload);
        return;
      }

      if (msg.type === "runtimeObservation") {
        setRuntimeObservation(msg.payload as RuntimeObservationView);
        return;
      }

      if (msg.type === "traceStateApplied") {
        const settled = settleRestoreCheck(restoreCheckRef.current, msg.payload);
        if (settled.outcome === "none") return;
        pushWebviewDebugEvent("trace.exit.verify", {
          outcome: settled.outcome,
          requestId: msg.payload.requestId ?? null,
          restoredGeneration: restoreCheckRef.current?.generation ?? null,
          extensionGeneration: msg.payload.generation,
          queued: restoreCheckRef.current?.queued.length ?? 0,
        });
        const fallback = restoreFallbackRef.current;
        restoreCheckRef.current = null;
        restoreFallbackRef.current = null;
        if (settled.outcome === "confirmed") {
          for (const filePath of settled.expand) sendExpandRef.current(filePath);
          return;
        }
        // An analysis started in the meantime moved the extension on: the restored graph can no
        // longer be expanded, so it is analyzed again.
        activeGraphGenerationRef.current = -1;
        fallback?.();
        return;
      }

      if (msg.type === "analysisLifecycle") {
        const running = runningAnalysisIds.current;
        const wasRunning = running.size > 0;
        if (msg.state === "running") running.add(msg.requestId);
        else running.delete(msg.requestId);
        if (wasRunning !== (running.size > 0)) setAnalysisRunning(running.size > 0);
        if (msg.state === "running" && latestUserActiveRef.current === msg.requestId) userSequenceRef.current = msg.sequence;
        if (msg.state === "running" && msg.sequence !== undefined) {
          maxStartedSequenceRef.current = Math.max(maxStartedSequenceRef.current, msg.sequence);
        }
        if (["completed", "cancelled", "failed", "superseded"].includes(msg.state)) {
          if (msg.state === "failed" && ownsLoading(loadingOwnerRef.current, msg.requestId)) {
            setCanvasNotice({ id: msg.requestId, scope: "canvas", severity: "error", message: "Analysis failed" });
          }
          if (latestUserActiveRef.current === msg.requestId) activePendingRef.current = false;
          finishAnalysisLoading(msg.requestId);
        }
        return;
      }

      if (msg.type === "analysisResult") {
        const request: AnalysisRequest = msg.request;
        const payload = msg.payload;
        const receiveStart = performance.now();
        profileWebview("result.received", request.requestId, { lane: request.lane, sequence: request.sequence, generation: request.generation });
        const diagnosticsNotice = payload?.diagnostics
          ? summarizeDiagnostics(payload.diagnostics)
          : null;
        profileWebview("result.prepare", request.requestId, { durationMs: performance.now() - receiveStart });

        pushWebviewDebugEvent("analysisResult.received", {
          lane: request.lane,
          reason: request.reason,
          requestId: request.requestId,
          generation: request.generation,
          sequence: request.sequence,
          ...getAnalysisPayloadCounts(payload),
        });

        if (request.lane === "active") {
          const verdict = gateActiveResult(
            {
              requestId: request.requestId,
              sequence: request.sequence,
              hasTrace: Boolean(payload?.trace?.length),
              traceRequest: request.reason === "trace",
            },
            {
              latestUserId: latestUserActiveRef.current,
              userPending: activePendingRef.current,
              userSequence: userSequenceRef.current,
              latestAppliedSequence: latestActiveSequenceRef.current,
              traceModeActive: traceModeRef.current,
              traceExitBoundary: traceExitBoundaryRef.current,
            },
          );
          if (verdict === "not-owner") return;
          if (verdict === "stale") {
            profileWebview("result.dropped", request.requestId, { reason: "stale-sequence" });
            pushWebviewDebugEvent("analysisResult.dropped.active.stale", {
              requestId: request.requestId,
              generation: request.generation,
              sequence: request.sequence,
              latestAppliedSequence: latestActiveSequenceRef.current,
            });
            return;
          }
          // A request of a trace session that ended, or a trace payload outside a trace, must not
          // replace the graph shown after the trace.
          if (verdict !== "apply") {
            pushWebviewDebugEvent(`analysisResult.dropped.${verdict}`, {
              requestId: request.requestId,
              generation: request.generation,
              sequence: request.sequence,
              boundary: traceExitBoundaryRef.current,
            });
            finishAnalysisLoading(request.requestId);
            return;
          }

          if (latestUserActiveRef.current === request.requestId) activePendingRef.current = false;
          finishAnalysisLoading(request.requestId);

          latestActiveSequenceRef.current = request.sequence;
          activeGraphGenerationRef.current = request.generation;
          if (pipelineEnabled) setProfileRequestId(request.requestId);
          setAnalysis(payload);

          if (!payload) {
            pushWebviewDebugEvent("analysisResult.applied.active.empty", {
              requestId: request.requestId,
              generation: request.generation,
            });
            activeGraphGenerationRef.current = -1;
            setTraceEvents(null);
            setTraceCursor(0);
            setGraphState(undefined);
            expandedFilesRef.current.clear();
            clearSelectedNodes();
            setFocusedFlow(null);
            setInspectorFocusRequest(null);
            syncGraphRoot(null);
            setCanvasNotice(null);
            return;
          }

          const g = payload.graph;
          const trace = payload.trace;
          expandedFilesRef.current.clear();
          clearSelectedNodes();
          setFocusedFlow(null);
          setInspectorFocusRequest(null);

          if (trace && trace.length > 0) {
            pushWebviewDebugEvent("analysisResult.applied.active.trace", {
              requestId: request.requestId,
              generation: request.generation,
              traceEvents: trace.length,
              graphNodes: g?.nodes.length ?? 0,
              graphEdges: g?.edges.length ?? 0,
            });
            traceResultAppliedRef.current = true;
            const maxEvents = 800;
            const events = trace.slice(0, maxEvents);
            const preserveCursor = areTraceEventsEquivalent(traceEventsRef.current, events)
              ? Math.min(traceCursorRef.current, events.length)
              : 0;
            setTraceEvents(events);
            setTraceCursor(preserveCursor);
            setGraphState(
              preserveCursor > 0 ? buildGraphFromTrace(events, preserveCursor) : undefined,
            );
            setCanvasNotice(diagnosticsNotice);
            if (preserveCursor === 0) {
              showToast("info", `Trace ready: 0 / ${events.length}`, 1500);
            }
            return;
          }

          pushWebviewDebugEvent("analysisResult.applied.active.graph", {
            requestId: request.requestId,
            generation: request.generation,
            ...getGraphCounts(g),
          });
          setTraceEvents(null);
          setTraceCursor(0);
          setGraphState(g);
          profileWebview("state.queued", request.requestId, { nodes: g?.nodes.length ?? 0, edges: g?.edges.length ?? 0 });
          setCanvasNotice(diagnosticsNotice);
          return;
        }

        if (request.generation !== activeGraphGenerationRef.current) {
          profileWebview("result.dropped", request.requestId, { reason: "stale-generation" });
          pushWebviewDebugEvent("analysisResult.dropped.expand.stale", {
            requestId: request.requestId,
            generation: request.generation,
            activeGeneration: activeGraphGenerationRef.current,
          });
          return;
        }

        finishAnalysisLoading(request.requestId);

        if (payload?.graph) {
          if (pipelineEnabled) setProfileRequestId(request.requestId);
          setGraphState((prev) => {
            const merged = mergeGraphPayload(prev, payload.graph);
            pushWebviewDebugEvent("analysisResult.applied.expand.merge", {
              requestId: request.requestId,
              generation: request.generation,
              prevNodes: prev?.nodes.length ?? 0,
              prevEdges: prev?.edges.length ?? 0,
              nextNodes: payload.graph?.nodes.length ?? 0,
              nextEdges: payload.graph?.edges.length ?? 0,
              mergedNodes: merged?.nodes.length ?? 0,
              mergedEdges: merged?.edges.length ?? 0,
            });
            return merged;
          });
          setCanvasNotice(diagnosticsNotice);
        }
      }
    };

    window.addEventListener("message", onMessage);

    postMessage("app.mount", { type: "requestActiveFile" });
    postMessage("app.mount", { type: "requestWorkspaceFiles" });
    postMessage("app.mount", { type: "requestSelection" });
    postMessage("app.mount", { type: "requestHostState" });
    postMessage("app.mount", { type: "requestAnalysisCacheState" });

    return () => window.removeEventListener("message", onMessage);
  }, [clearSelectedNodes, finishAnalysisLoading, postMessage, showToast, syncGraphRoot]);

  // ✅ ESLint no-empty 해결: 빈 catch 제거
  useEffect(() => {
    try {
      localStorage.setItem(LS_INSPECTOR_OPEN, inspectorOpen ? "1" : "0");
    } catch (e) {
      void e;
    }
  }, [inspectorOpen]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_INSPECTOR_WIDTH, String(inspectorWidth));
    } catch (e) {
      void e;
    }
  }, [inspectorWidth]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_INSPECTOR_HEIGHT, String(inspectorHeight));
    } catch (e) {
      void e;
    }
  }, [inspectorHeight]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_INSPECTOR_PLACEMENT, inspectorPlacement);
    } catch (e) {
      void e;
    }
  }, [inspectorPlacement]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName?.toLowerCase();
      // ✅ no-explicit-any 해결: any 제거
      const isTyping =
        tag === "input" || tag === "textarea" || Boolean(el?.isContentEditable);

      if (!isTyping && (e.key === "i" || e.key === "I")) {
        e.preventDefault();
        setInspectorOpen((v) => !v);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);


  const clampInspectorWidth = (w: number) => Math.min(720, Math.max(260, w));
  const clampInspectorHeight = (h: number) => Math.min(520, Math.max(180, h));
  const effectiveInspectorPlacement: EffectiveInspectorPlacement =
    inspectorPlacement === "auto"
      ? appWidth <= 720
        ? "bottom"
        : "right"
      : inspectorPlacement;

  const beginResizeInspector = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!inspectorOpen) return;

    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsResizingInspector(true);

    const startX = e.clientX;
    const startY = e.clientY;
    const startWidth = inspectorWidth;
    const startHeight = inspectorHeight;

    const onMove = (ev: PointerEvent) => {
      if (effectiveInspectorPlacement === "bottom") {
        const dy = startY - ev.clientY;
        setInspectorHeight(clampInspectorHeight(startHeight + dy));
        return;
      }

      const dx =
        effectiveInspectorPlacement === "left"
          ? ev.clientX - startX
          : startX - ev.clientX;
      setInspectorWidth(clampInspectorWidth(startWidth + dx));
    };

    const onUp = () => {
      setIsResizingInspector(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const graph = graphState;
  const hasGraphData = Boolean(graph && graph.nodes.length > 0);
  const exportEnabled = hasGraphData && exportStatus !== "exporting";
  const traceFocusEvent =
    traceEvents && traceCursor > 0 ? traceEvents[traceCursor - 1] : null;
  const tracePreviewTarget = useMemo(
    () =>
      buildTracePreviewTarget(
        traceFocusEvent,
        graph,
        analysis?.graph,
        traceCursor,
        traceEvents?.length ?? 0,
      ),
    [analysis?.graph, graph, traceCursor, traceEvents, traceFocusEvent],
  );
  const traceFocusedFlow = useMemo<FlowPreviewState | null>(() => {
    if (!traceFocusEvent || traceFocusEvent.type !== "edge") return null;
    if (traceFocusEvent.edge.kind !== "dataflow") return null;
    return {
      edgeId: traceFocusEvent.edge.id,
      sourceId: traceFocusEvent.edge.source,
      targetId: traceFocusEvent.edge.target,
      origin: "trace",
    };
  }, [traceFocusEvent]);
  const effectiveFocusedFlow = useMemo<FlowPreviewState | null>(
    () =>
      traceFocusedFlow ??
      (focusedFlow
        ? {
            ...focusedFlow,
            origin: "manual" as const,
          }
        : null),
    [focusedFlow, traceFocusedFlow],
  );
  const highlightedNodeIds = useMemo(
    () =>
      effectiveFocusedFlow
        ? [effectiveFocusedFlow.sourceId, effectiveFocusedFlow.targetId]
        : [],
    [effectiveFocusedFlow],
  );
  const traceActiveNodeId =
    traceFocusEvent?.type === "node" ? traceFocusEvent.node.id : null;
  const runtimeFrameFilePath = runtimeDebug?.frame?.filePath ?? null;
  const runtimeFrameOutsideRoot = Boolean(
    runtimeFrameFilePath && !matchesRootTarget(runtimeFrameFilePath, rootTarget),
  );
  const runtimeMatch = useMemo<RuntimeNodeMatch | null>(() => {
    if (!runtimeDebug || runtimeDebug.state !== "paused") return null;
    const match = findGraphNodeForRuntimeFrame(graph, runtimeDebug.frame);
    if (match.node) return match;
    if (runtimeFrameOutsideRoot) {
      return { mode: "outside-root", node: null };
    }
    return match;
  }, [graph, runtimeDebug, runtimeFrameOutsideRoot]);
  const runtimeActiveNode = runtimeMatch?.node ?? null;
  const runtimeActiveNodeId = runtimeActiveNode?.id ?? null;
  const runtimeFocusKey = useMemo(() => {
    if (!runtimeDebug || runtimeDebug.state !== "paused" || !runtimeActiveNodeId) {
      return null;
    }

    const frame = runtimeDebug.frame;
    return [
      runtimeDebug.session?.id ?? "no-session",
      runtimeActiveNodeId,
      frame?.id ?? "no-frame",
      frame?.filePath ?? "no-file",
      frame?.line ?? "no-line",
      frame?.column ?? "no-column",
      runtimeDebug.reason ?? "paused",
    ].join("|");
  }, [runtimeActiveNodeId, runtimeDebug]);
  useEffect(() => { setReturnFrame(null); }, [runtimeFocusKey]);
  const runtimeFocusRequest = useMemo(() => {
    if (!shouldFocusFrame(runtimeFocusKey, !graphDebuggerMode || (graphDebuggerAnalysisMode === "runtime" && followExecution), returnFrame) || !runtimeActiveNodeId) {
      return null;
    }
    return {
      nodeId: runtimeActiveNodeId,
      token: hashString(`${runtimeFocusKey}|return:${runtimeReturnToken}`),
    };
  }, [graphDebuggerMode, graphDebuggerAnalysisMode, returnFrame, followExecution, runtimeActiveNodeId, runtimeFocusKey, runtimeReturnToken]);

  const selectedNode: GraphNode | null = useMemo(() => {
    return findNodeById(graph, selectedNodeId);
  }, [graph, selectedNodeId]);

  const replaceSelectedNodes = useCallback((nodeId: string | null) => {
    setSelectedNodeId(nodeId);
    setSelectedNodeIds(nodeId ? [nodeId] : []);
    setAggregateState(null);
  }, []);

  const toggleSelectedNode = useCallback((nodeId: string) => {
    setAggregateState(null);
    setSelectedNodeIds((current) => {
      if (current.includes(nodeId)) {
        const next = current.filter((id) => id !== nodeId);
        setSelectedNodeId((currentPrimary) =>
          currentPrimary === nodeId ? (next[next.length - 1] ?? null) : currentPrimary,
        );
        return next;
      }

      setSelectedNodeId(nodeId);
      return [...current, nodeId];
    });
  }, []);

  const activeFilePath = activeFile ? uriToFsPath(activeFile.uri) : null;
  const rootFilePath = rootTarget?.kind === "file" ? rootTarget.path : null;
  const graphFilePath =
    rootFilePath ??
    (traceMode && traceScope === "current-depth" ? traceAnchorFilePath : null) ??
    (graph && analysis?.uri ? uriToFsPath(analysis.uri) : null) ??
    activeFilePath;
  const workspaceRoot = workspaceFiles?.rootPath ?? null;
  const [architectureMode, setArchitectureMode] = useState(false);
  const [runtimeObservation, setRuntimeObservation] = useState<RuntimeObservationView | null>(null);
  const [graphDebuggerPickingEndpoint, setGraphDebuggerPickingEndpoint] = useState<EndpointPickingMode | null>(null);
  const [graphDebuggerPickHoverId, setGraphDebuggerPickHoverId] = useState<string | null>(null);
  const [graphDebuggerPickError, setGraphDebuggerPickError] = useState<string | null>(null);
  const [graphDebuggerStartId, setGraphDebuggerStartId] = useState<string | null>(null);
  const [graphDebuggerEndId, setGraphDebuggerEndId] = useState<string | null>(null);
  const [graphDebuggerGraphAtRun, setGraphDebuggerGraphAtRun] = useState<GraphPayload | null>(null);
  const [graphDebuggerDepthAtRun, setGraphDebuggerDepthAtRun] = useState<number | null>(null);
  const [graphDebuggerPathIndex, setGraphDebuggerPathIndex] = useState<number | null>(null);
  const [graphDebuggerShowDataflow, setGraphDebuggerShowDataflow] = useState(false);
  const [graphDebuggerRelationIds, setGraphDebuggerRelationIds] = useState<string[]>([]);
  const [graphDebuggerFocusRequest, setGraphDebuggerFocusRequest] = useState<{ token: number; graph: GraphPayload; nodeIds: string[]; edgeIds: string[] } | null>(null);
  useEffect(() => { setGraphDebuggerFocusRequest(null); }, [runtimeDebug?.session?.id]);
  const graphDebuggerFocusTokenRef = useRef(0);
  const [graphDebuggerDisplayedEdgeIds, setGraphDebuggerDisplayedEdgeIds] = useState<string[]>([]);
  const graphDebuggerBlocked = traceMode;
  useEffect(() => { if (graphDebuggerBlocked && graphDebuggerMode) setGraphDebuggerMode(false); }, [graphDebuggerBlocked, graphDebuggerMode]);
  useEffect(() => { if (!graphDebuggerMode) { setFollowExecution(false); setReturnFrame(null); setGraphDebuggerFocusRequest(null); setGraphDebuggerPickingEndpoint(null); setGraphDebuggerPickHoverId(null); setGraphDebuggerPickError(null); } }, [graphDebuggerMode]);
  useEffect(() => {
    if (!graphDebuggerMode) {
      vscode.postMessage({ type: "cancelRuntimeObservation", payload: { reason: "graph-debugger-mode-ended" } });
    }
  }, [graphDebuggerMode]);
  const graphDebuggerPayloadRef = useRef<GraphPayload | null>(graph);
  useEffect(() => {
    if (!graph) {
      setGraphDebuggerPickingEndpoint(null); setGraphDebuggerPickHoverId(null); setGraphDebuggerPickError(null);
      setGraphDebuggerStartId(null);
      setGraphDebuggerEndId(null);
      setGraphDebuggerGraphAtRun(null);
      setGraphDebuggerDepthAtRun(null);
      setGraphDebuggerPathIndex(null);
      setGraphDebuggerRelationIds([]);
      setGraphDebuggerFocusRequest(null);
      setGraphDebuggerDisplayedEdgeIds([]);
      return;
    }
    if (graphDebuggerPayloadRef.current === graph) return;
    graphDebuggerPayloadRef.current = graph;
    setGraphDebuggerPickingEndpoint(null); setGraphDebuggerPickHoverId(null); setGraphDebuggerPickError(null);
    const retained = retainCallPathEndpoints(graph, graphDebuggerStartId, graphDebuggerEndId);
    const nextEndId = graphDebuggerAnalysisMode === "static" && retained.startId && retained.endId && !isCallPathEndpointReachable(graph, retained.startId, retained.endId, "forward")
      ? null
      : retained.endId;
    setGraphDebuggerStartId(retained.startId);
    setGraphDebuggerEndId(nextEndId);
    setGraphDebuggerGraphAtRun(null);
    setGraphDebuggerDepthAtRun(null);
    setGraphDebuggerPathIndex(null);
    setGraphDebuggerRelationIds([]);
    setGraphDebuggerFocusRequest(null);
    setGraphDebuggerDisplayedEdgeIds([]);
  }, [graph, graphDebuggerStartId, graphDebuggerEndId, graphDebuggerAnalysisMode]);
  const graphDebuggerQueryMode = graphDebuggerStartId && graphDebuggerEndId ? "between" : graphDebuggerStartId ? "from-start" : graphDebuggerEndId ? "to-end" : null;
  const graphDebuggerHasRun = Boolean(graph && graphDebuggerQueryMode && graphDebuggerGraphAtRun === graph && graphDebuggerDepthAtRun === graphDepth);
  const graphDebuggerAnalysis: CallPathAnalysis | null = useMemo(() => {
    if (!graphDebuggerMode || (!graphDebuggerHasRun && graphDebuggerAnalysisMode !== "compare") || !graph || !graphDebuggerStartId || !graphDebuggerEndId) return null;
    const result = analyzeCallPaths(graph, graphDebuggerStartId, graphDebuggerEndId, graphDepth);
    return result.ok ? result.analysis : null;
  }, [graphDebuggerAnalysisMode, graphDebuggerEndId, graphDebuggerHasRun, graphDebuggerMode, graphDebuggerStartId, graph, graphDepth]);
  const previewPath = useMemo(() => createHoverPreview(graph ?? undefined, graphDepth), [graph, graphDepth]);
  const graphDebuggerHoverPreview = useMemo(() => {
    if (!graphDebuggerMode || !graph || !graphDebuggerPickHoverId || !graphDebuggerPickingEndpoint) return null;
    const start = graphDebuggerPickingEndpoint === "end" ? graphDebuggerStartId : graphDebuggerPickHoverId;
    const end = graphDebuggerPickingEndpoint === "end" ? graphDebuggerPickHoverId : graphDebuggerEndId;
    return previewPath(start, end);
  }, [previewPath, graphDebuggerMode, graph, graphDebuggerPickHoverId, graphDebuggerPickingEndpoint, graphDebuggerStartId, graphDebuggerEndId]);
  const graphDebuggerForwardReachability = useMemo(() => graph && graphDebuggerStartId
    ? analyzeCallReachability(graph, graphDebuggerStartId, "forward", graphDepth)
    : null, [graph, graphDebuggerStartId, graphDepth]);
  const graphDebuggerReverseReachability = useMemo(() => graph && graphDebuggerEndId
    ? analyzeCallReachability(graph, graphDebuggerEndId, "reverse", graphDepth)
    : null, [graph, graphDebuggerEndId, graphDepth]);
  const graphDebuggerEndCandidates = useMemo(() => new Set(graphDebuggerForwardReachability?.ok ? graphDebuggerForwardReachability.reachability.nodeIds : []), [graphDebuggerForwardReachability]);
  const graphDebuggerStartCandidates = useMemo(() => new Set(graphDebuggerReverseReachability?.ok ? graphDebuggerReverseReachability.reachability.nodeIds : []), [graphDebuggerReverseReachability]);
  const graphDebuggerPickableNodeIds = useMemo(() => {
    if (!graph || !graphDebuggerPickingEndpoint) return new Set<string>();
    const candidates = graphDebuggerAnalysisMode !== "static" ? null : graphDebuggerPickingEndpoint === "start"
      ? graphDebuggerEndId ? graphDebuggerStartCandidates : null
      : graphDebuggerStartId ? graphDebuggerEndCandidates : null;
    return new Set(graph.nodes.filter((node) => node.kind !== "file" && node.kind !== "interface" && (!candidates || candidates.has(node.id))).map((node) => node.id));
  }, [graph, graphDebuggerAnalysisMode, graphDebuggerPickingEndpoint, graphDebuggerEndId, graphDebuggerStartId, graphDebuggerStartCandidates, graphDebuggerEndCandidates]);
  const graphDebuggerReachability = graphDebuggerHasRun && graphDebuggerQueryMode === "from-start" && graphDebuggerForwardReachability?.ok
    ? graphDebuggerForwardReachability.reachability
    : graphDebuggerHasRun && graphDebuggerQueryMode === "to-end" && graphDebuggerReverseReachability?.ok
      ? graphDebuggerReverseReachability.reachability
      : null;
  const graphRevision = useMemo(() => graph ? crypto.randomUUID() : "", [graph]);
  const activeSessionId = runtimeDebug?.session?.id;
  const observationForSession = activeSessionId && runtimeObservation?.sessionId !== activeSessionId ? null : runtimeObservation;
  const scopedObservation = compatibleObservation(observationForSession, graphRevision, graphDepth, graphDebuggerStartId, graphDebuggerEndId);
  const projection = useMemo(() => graph && scopedObservation && graphDebuggerAnalysisMode !== "static"
    ? projectObservation(graph, graphDebuggerAnalysis?.edges ?? [], scopedObservation) : null, [graph, scopedObservation, graphDebuggerAnalysis, graphDebuggerAnalysisMode]);
  useEffect(() => () => {
    vscode.postMessage({ type: "cancelRuntimeObservation", payload: { reason: "observation-scope-changed" } });
    setRuntimeObservation(null);
  }, [graphRevision, graphDepth, graphDebuggerStartId, graphDebuggerEndId]);
  const graphDebuggerVisual: CallPathVisualState | null = useMemo(() => {
    if (graphDebuggerHoverPreview && graph) return buildCallPathVisualState(graphDebuggerHoverPreview, graph, null, false, []);
    if (graphDebuggerAnalysisMode !== "static") {
      if (!projection) return null;
      const compare = graphDebuggerAnalysisMode === "compare" ? graphDebuggerAnalysis : null;
      return { mode: "between", phase: "result", startId: graphDebuggerStartId, endId: graphDebuggerEndId,
        observation: projection, nodeIds: [...projection.nodes, ...(compare?.nodeIds ?? [])],
        edgeIds: [...projection.observed, ...projection.overlay.map(e => e.id), ...(compare?.edgeIds ?? [])], dataflowEdgeIds: [], selectedPath: null };
    }
    if (graphDebuggerAnalysis && graph) return buildCallPathVisualState(graphDebuggerAnalysis, graph, graphDebuggerPathIndex, graphDebuggerShowDataflow, graphDebuggerRelationIds);
    if (graphDebuggerReachability) return buildCallReachabilityVisualState(graphDebuggerReachability, graph ?? undefined, graphDebuggerRelationIds, "result");
    if (graphDebuggerForwardReachability?.ok && graphDebuggerStartId) return buildCallReachabilityVisualState(graphDebuggerForwardReachability.reachability, graph ?? undefined, [], "candidate");
    if (graphDebuggerReverseReachability?.ok && graphDebuggerEndId && !graphDebuggerStartId) return buildCallReachabilityVisualState(graphDebuggerReverseReachability.reachability, graph ?? undefined, [], "candidate");
    return null;
  }, [graphDebuggerAnalysis, graphDebuggerAnalysisMode, projection, graphDebuggerHoverPreview, graph, graphDebuggerPathIndex, graphDebuggerRelationIds, graphDebuggerShowDataflow, graphDebuggerReachability, graphDebuggerForwardReachability, graphDebuggerReverseReachability, graphDebuggerStartId, graphDebuggerEndId]);
  const graphDebuggerDisplayedEdgeSet = useMemo(() => new Set(graphDebuggerDisplayedEdgeIds), [graphDebuggerDisplayedEdgeIds]);
  const graphDebuggerReset = useCallback(() => {
    setGraphDebuggerStartId(null); setGraphDebuggerEndId(null); setGraphDebuggerGraphAtRun(null); setGraphDebuggerDepthAtRun(null);
    setGraphDebuggerPickingEndpoint(null); setGraphDebuggerPickHoverId(null); setGraphDebuggerPickError(null);
    setGraphDebuggerPathIndex(null); setGraphDebuggerRelationIds([]); setGraphDebuggerShowDataflow(false);
    setGraphDebuggerFocusRequest(null); setGraphDebuggerDisplayedEdgeIds([]);
  }, []);
  const setGraphDebuggerEndpoint = useCallback((endpoint: "start" | "end", id: string | null) => {
    if (id && graph) {
      if (graphDebuggerAnalysisMode === "static") {
        if (endpoint === "start" && graphDebuggerEndId && !isCallPathEndpointReachable(graph, graphDebuggerEndId, id, "reverse")) return;
        if (endpoint === "end" && graphDebuggerStartId && !isCallPathEndpointReachable(graph, graphDebuggerStartId, id, "forward")) return;
      }
    }
    if (endpoint === "start") setGraphDebuggerStartId(id); else setGraphDebuggerEndId(id);
    setGraphDebuggerPickingEndpoint(null); setGraphDebuggerPickHoverId(null); setGraphDebuggerPickError(null);
    setGraphDebuggerGraphAtRun(null); setGraphDebuggerDepthAtRun(null); setGraphDebuggerPathIndex(null); setGraphDebuggerRelationIds([]); setGraphDebuggerFocusRequest(null); setGraphDebuggerDisplayedEdgeIds([]);
  }, [graph, graphDebuggerAnalysisMode, graphDebuggerEndId, graphDebuggerStartId]);
  const toggleGraphDebuggerPicking = useCallback((endpoint: EndpointPickingMode) => {
    setGraphDebuggerPickingEndpoint((current) => toggleEndpointPicking(current, endpoint));
    setGraphDebuggerPickHoverId(null);
    setGraphDebuggerPickError(null);
  }, []);
  const completeGraphDebuggerPick = useCallback((endpoint: EndpointPickingMode, id: string) => {
    const decision = endpointPickDecision(endpoint, id, graphDebuggerPickableNodeIds);
    if (decision.kind === "pick") setGraphDebuggerEndpoint(endpoint, id);
    else if (decision.kind === "reject") setGraphDebuggerPickError(`This symbol cannot be used as ${endpoint.toUpperCase()} in the current GraphPayload.`);
  }, [graphDebuggerPickableNodeIds, setGraphDebuggerEndpoint]);
  const handleGraphDebuggerPickHover = useCallback((id: string | null) => {
    setGraphDebuggerPickHoverId(id);
    if (id && graphDebuggerPickableNodeIds.has(id)) setGraphDebuggerPickError(null);
  }, [graphDebuggerPickableNodeIds]);
  const requestGraphDebuggerFocus = useCallback((nodeIds: string[], edgeIds: string[]) => {
    if (!graphDebuggerMode || !graph) return;
    graphDebuggerFocusTokenRef.current++;
    setGraphDebuggerFocusRequest({ token: graphDebuggerFocusTokenRef.current, graph, nodeIds: [...new Set(nodeIds)], edgeIds: [...new Set(edgeIds)] });
  }, [graph, graphDebuggerMode]);
  const runGraphDebugger = useCallback(() => {
    if (!graph || (!graphDebuggerStartId && !graphDebuggerEndId)) return;
    setGraphDebuggerGraphAtRun(graph); setGraphDebuggerDepthAtRun(graphDepth); setGraphDebuggerPathIndex(null); setGraphDebuggerRelationIds([]);
    if (graphDebuggerStartId && graphDebuggerEndId) {
      const result = analyzeCallPaths(graph, graphDebuggerStartId, graphDebuggerEndId, graphDepth);
      if (result.ok) requestGraphDebuggerFocus(result.analysis.reachable ? result.analysis.nodeIds : [graphDebuggerStartId, graphDebuggerEndId], result.analysis.edgeIds);
      return;
    }
    const reachability = analyzeCallReachability(graph, graphDebuggerStartId ?? graphDebuggerEndId!, graphDebuggerStartId ? "forward" : "reverse", graphDepth);
    if (reachability.ok) requestGraphDebuggerFocus(reachability.reachability.nodeIds, reachability.reachability.edgeIds);
  }, [graph, graphDebuggerEndId, graphDebuggerStartId, graphDepth, requestGraphDebuggerFocus]);
  const runRuntimeObservation = useCallback(() => {
    if (!graph || !graphDebuggerStartId || !graphDebuggerEndId) return;
    setGraphDebuggerFocusRequest(null); setGraphDebuggerRelationIds([]); setRuntimeObservation(null);
    vscode.postMessage({ type: "startRuntimeObservation", payload: {
      graph, graphRevision, graphDepth,
      startNodeId: graphDebuggerStartId, endNodeId: graphDebuggerEndId,
    } });
  }, [graph, graphRevision, graphDebuggerEndId, graphDebuggerStartId, graphDepth]);
  const selectGraphDebuggerPath = useCallback((index: number | null) => {
    setGraphDebuggerPathIndex(index); setGraphDebuggerRelationIds([]);
    if (!graphDebuggerAnalysis) return;
    const path = index === null ? null : graphDebuggerAnalysis.representativePaths[index] ?? null;
    requestGraphDebuggerFocus(path?.nodeIds ?? (graphDebuggerAnalysis.reachable ? graphDebuggerAnalysis.nodeIds : [graphDebuggerAnalysis.startId, graphDebuggerAnalysis.endId]), path?.edgeIds ?? graphDebuggerAnalysis.edgeIds);
  }, [graphDebuggerAnalysis, requestGraphDebuggerFocus]);
  const selectGraphDebuggerRelations = useCallback((ids: string[] | null) => {
    const available = graphDebuggerVisual?.edgeIds ?? graphDebuggerAnalysis?.edgeIds ?? graphDebuggerReachability?.edgeIds ?? [];
    const next = ids?.filter((id) => available.includes(id)) ?? [];
    setGraphDebuggerRelationIds([...new Set(next)]);
    if (projection && next.length) {
      const selected = [...(graph?.edges ?? []), ...projection.overlay].filter(e => next.includes(e.id));
      requestGraphDebuggerFocus(selected.flatMap(e => [e.source, e.target]), next);
    }
  }, [graph, graphDebuggerVisual, graphDebuggerAnalysis, graphDebuggerReachability, projection, requestGraphDebuggerFocus]);
  const graphDebuggerDepthRef = useRef(graphDepth);
  useEffect(() => {
    if (graphDebuggerDepthRef.current === graphDepth) return;
    graphDebuggerDepthRef.current = graphDepth;
    setGraphDebuggerGraphAtRun(null);
    setGraphDebuggerDepthAtRun(null);
    setGraphDebuggerPathIndex(null);
    setGraphDebuggerRelationIds([]);
    setGraphDebuggerFocusRequest(null);
    setGraphDebuggerDisplayedEdgeIds([]);
  }, [graphDepth]);
  const [architectureSummary, setArchitectureSummary] = useState<ArchitectureLegendSummary | null>(null);
  const [architectureMetricPreference, setArchitectureMetricPreference] = useState<ArchitectureMetric>("fanIn");
  const [architecturePolicy, setArchitecturePolicy] = useState<ArchitecturePolicy>("default");
  const [architectureCycleSelection, setArchitectureCycleSelection] = useState<{ sccId: number; path: CyclePath | null; sccUnits: string[] } | null>(null);
  const [architectureFocusRequest, setArchitectureFocusRequest] = useState<{ token: number; units: string[]; metric: ArchitectureMetric; level: "symbol" | "file" | "folder"; policy: ArchitecturePolicy; graph: GraphPayload } | null>(null);
  const architectureFocusTokenRef = useRef(0);
  const architectureBlocked = traceMode || Boolean(runtimeDebug && runtimeDebug.state !== "inactive");
  const architectureViewCache = useState(() => new ArchitectureViewCache<GraphPayload, ArchitectureView>())[0];
  const lastArchitectureLevel = useRef<"symbol" | "file" | "folder">("symbol");
  const architectureLevel = useMemo(() => resolveArchitectureLevel({
    renderer: canvasRenderer,
    semanticZoomEnabled,
    viewMode: semanticViewMode,
    status: semanticViewStatus,
    previousLevel: lastArchitectureLevel.current,
  }), [canvasRenderer, semanticZoomEnabled, semanticViewMode, semanticViewStatus]);
  useEffect(() => {
    if (semanticViewStatus?.suspended !== "export") lastArchitectureLevel.current = architectureLevel;
  }, [architectureLevel, semanticViewStatus?.suspended]);
  const architectureMetric = effectiveArchitectureMetric(architectureMetricPreference, architectureLevel);
  const architectureViewName = semanticViewMode === "auto" ? "Auto" : semanticViewMode[0].toUpperCase() + semanticViewMode.slice(1);
  const architectureViewDescription = !semanticZoomEnabled
    ? `${architectureViewName} · ${architectureLevel[0].toUpperCase() + architectureLevel.slice(1)} (Semantic View off)`
    : canvasRenderer !== "webgl" || semanticViewStatus?.webgl === false
      ? `${architectureViewName} · ${architectureLevel[0].toUpperCase() + architectureLevel.slice(1)} (React Flow)`
      : semanticViewStatus?.webgl !== true
        ? `${architectureViewName} · Symbol (initializing)`
        : semanticViewMode === "auto" && semanticViewStatus.suspended === "export"
          ? `Auto · ${architectureLevel[0].toUpperCase() + architectureLevel.slice(1)} (export)`
          : semanticViewMode === "auto" && semanticViewStatus.applied == null
            ? `Auto · Symbol (initializing)`
        : `${architectureViewName} · ${architectureLevel[0].toUpperCase() + architectureLevel.slice(1)}`;
  const architectureView = useMemo(() => architectureMode && !architectureBlocked && !analysisLoading?.active && graph && workspaceRoot
    ? architectureViewCache.get(graph, workspaceRoot, architectureLevel, architecturePolicy,
      () => buildArchitectureView(graph, workspaceRoot, architectureLevel, architecturePolicy))
    : null,
  [architectureMode, architectureBlocked, analysisLoading?.active, graph, workspaceRoot, architectureLevel, architecturePolicy, architectureViewCache]);
  const architectureInspectorSelectedUnits = useMemo(() => architectureView && workspaceRoot
    ? architectureSelectionUnits(architectureView, workspaceRoot, [...new Set([...(selectedNodeId ? [selectedNodeId] : []), ...selectedNodeIds])])
    : new Set<string>(), [architectureView, workspaceRoot, selectedNodeId, selectedNodeIds]);
  const architectureExplorerSelection = useMemo(() => {
    if (!architectureCycleSelection || !architectureView) return null;
    const scc = architectureView.report.sccs.find((candidate) => candidate.id === architectureCycleSelection.sccId);
    if (!scc) return null;
    const pathPairs: Array<[string, string]> = [];
    const path = architectureCycleSelection.path?.units;
    if (path) for (let index = 0; index + 1 < path.length; index++) pathPairs.push([path[index], path[index + 1]]);
    const pathUnits = path ? [...new Set(path)] : null;
    return { units: pathUnits ?? scc.units, sccUnits: scc.units, pathUnits, pathStartUnit: path?.[0] ?? null, pathPairs };
  }, [architectureCycleSelection, architectureView]);
  const requestArchitectureFocus = useCallback((units: string[], metric: ArchitectureMetric) => {
    if (!architectureMode || !graph) return;
    architectureFocusTokenRef.current++;
    setArchitectureFocusRequest({ token: architectureFocusTokenRef.current, units: [...new Set(units)], metric, level: architectureLevel, policy: architecturePolicy, graph });
  }, [architectureLevel, architectureMode, architecturePolicy, graph]);
  const selectArchitectureCycle = useCallback((selection: { sccId: number; path: CyclePath | null } | null) => {
    if (!selection || !architectureView) { setArchitectureCycleSelection(null); setArchitectureFocusRequest(null); return; }
    const scc = architectureView.report.sccs.find((candidate) => candidate.id === selection.sccId);
    if (!scc) { setArchitectureCycleSelection(null); setArchitectureFocusRequest(null); return; }
    setArchitectureCycleSelection({ ...selection, sccUnits: [...scc.units].sort() });
    requestArchitectureFocus(selection.path?.units ?? scc.units, "cycles");
  }, [architectureView, requestArchitectureFocus]);
  useEffect(() => {
    if (!architectureCycleSelection) return;
    if (architectureMetric !== "cycles") { setArchitectureCycleSelection(null); setArchitectureFocusRequest(null); return; }
    const scc = architectureView?.report.sccs.find((candidate) => candidate.id === architectureCycleSelection.sccId);
    const sameScc = scc && JSON.stringify([...scc.units].sort()) === JSON.stringify(architectureCycleSelection.sccUnits);
    const pathValid = !architectureCycleSelection.path || architectureCycleSelection.path.units.slice(0, -1).every((source, index) =>
      Boolean(scc?.units.includes(source) && scc.units.includes(architectureCycleSelection.path!.units[index + 1]) && architectureView?.report.edgeList.some(([from, to]) => from === source && to === architectureCycleSelection.path?.units[index + 1])));
    if (!sameScc || !pathValid) { setArchitectureCycleSelection(null); setArchitectureFocusRequest(null); }
  }, [architectureCycleSelection, architectureMetric, architectureView]);
  const projectName = graphFilePath ? shortBaseName(graphFilePath) : "Select file";
  const exportBaseName =
    shortBaseName(graphFilePath ?? activeFile?.fileName ?? "cogic")
      .replace(/[^\w.-]+/g, "_")
      .slice(0, 64) || "cogic";

  const beginAnalysisLoading = useCallback((message: string, detail?: string) => {
    setAnalysisLoading({ active: true, message, detail });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LS_GRAPH_DEPTH, String(graphDepth));
    } catch {
      // ignore persistence failures
    }

    postMessage("app.graphDepth.sync", {
      type: "setGraphDepth",
      payload: { graphDepth },
    });
  }, [graphDepth, postMessage]);

  const resetGraph = useCallback(() => {
    pushWebviewDebugEvent("app.resetGraph", {
      ...getGraphCounts(graphRef.current),
      activeGeneration: activeGraphGenerationRef.current,
    });
    activeGraphGenerationRef.current = -1;
    setTraceEvents(null);
    setTraceCursor(0);
    setGraphState(undefined);
    expandedFilesRef.current.clear();
    clearSelectedNodes();
    setFocusedFlow(null);
    setInspectorFocusRequest(null);
    syncGraphRoot(null);
    setInspectorNotice(null);
  }, [clearSelectedNodes, syncGraphRoot]);

  const stepTraceTo = useCallback((nextCursor: number) => {
    if (!traceEvents || traceEvents.length === 0) return;
    const c = Math.max(0, Math.min(traceEvents.length, nextCursor));
    const stepGraph = buildGraphFromTrace(traceEvents, c);
    const event = c > 0 ? traceEvents[c - 1] : null;
    pushWebviewDebugEvent("trace.step", {
      cursor: c,
      total: traceEvents.length,
      eventType: event?.type ?? null,
      nodeKind: event?.type === "node" ? event.node.kind : null,
      edgeKind: event?.type === "edge" ? event.edge.kind : null,
      ...getGraphCounts(stepGraph),
    });
    setTraceCursor(c);
    setGraphState(stepGraph);
  }, [traceEvents]);

  const stepTracePrev = useCallback(() => stepTraceTo(traceCursor - 1), [stepTraceTo, traceCursor]);
  const stepTraceNext = useCallback(() => stepTraceTo(traceCursor + 1), [stepTraceTo, traceCursor]);
  const cancelPendingTrace = useCallback(() => {
    const requestId = latestUserActiveRef.current;
    if (!requestId || !activePendingRef.current) return;
    postMessage("trace.cancel", { type: "cancelAnalysis", payload: { requestId } });
    activePendingRef.current = false;
    latestUserActiveRef.current = null;
    finishAnalysisLoading(requestId);
  }, [finishAnalysisLoading, postMessage]);
  const enterTraceMode = useCallback(() => {
    // The normal graph from before the trace; a trace step graph is never kept as one.
    const normalGraph = traceEventsRef.current ? undefined : graphRef.current;
    preTraceSnapshotRef.current = {
      hasGraph: Boolean(normalGraph && normalGraph.nodes.length > 0),
      graph: normalGraph,
      analysis,
      root: rootTarget,
      graphDepth,
      workspaceRoot: workspaceFiles?.rootPath ?? null,
      activeFileUri: activeFile?.uri ?? null,
      expandedFiles: [...expandedFilesRef.current],
      selectedNodeId,
      selectedNodeIds,
    };
    traceModeRef.current = true;
    restoreCheckRef.current = null;
    restoreFallbackRef.current = null;
    traceSourceChangedRef.current = false;
    traceResultAppliedRef.current = false;
    traceTextByUriRef.current = new Map(activeFile ? [[activeFile.uri, activeFile.text]] : []);
    setTraceMode(true);
    syncTraceState(true, traceScope);
    resetGraph();
    beginAnalysisLoading(
      "Loading trace graph...",
      traceLoadingDetail,
    );
    const traceFilePath = graphFilePath ?? activeFilePath;
    setTraceAnchorFilePath(traceScope === "current-depth" ? traceFilePath : null);
    if (traceFilePath) {
      postMessage("trace.toggle.on.file", {
        type: "selectWorkspaceFile",
        payload: {
          filePath: traceFilePath,
          graphDepth: effectiveTraceDepth,
          traceMode: true,
          traceScope,
        },
      });
    } else {
      setTraceAnchorFilePath(null);
      postMessage("trace.toggle.on.active", {
        type: "analyzeActiveFile",
        payload: {
          traceMode: true,
          graphDepth: effectiveTraceDepth,
          traceScope,
        },
      });
    }
  }, [
    activeFile,
    activeFilePath,
    analysis,
    beginAnalysisLoading,
    effectiveTraceDepth,
    graphDepth,
    graphFilePath,
    postMessage,
    resetGraph,
    rootTarget,
    selectedNodeId,
    selectedNodeIds,
    syncTraceState,
    traceLoadingDetail,
    traceScope,
    workspaceFiles?.rootPath,
  ]);

  /** The one way out of a trace, from the top bar or the Finish button. Safe to call twice. */
  const exitTraceMode = useCallback(() => {
    if (!traceModeRef.current) return;
    traceModeRef.current = false;
    traceExitBoundaryRef.current = maxStartedSequenceRef.current;
    cancelPendingTrace();
    setTraceMode(false);
    setTraceEvents(null);
    setTraceCursor(0);
    setTraceAnchorFilePath(null);
    setFocusedFlow(null);
    setInspectorFocusRequest(null);
    // setTraceState(false) goes out only once the check waiting for its acknowledgement is set.
    const exitRequestId = nextTraceStateRequestId();

    const snapshot = preTraceSnapshotRef.current;
    preTraceSnapshotRef.current = null;
    // Starting the trace cleared the root: a root now was chosen during the trace, otherwise the
    // target is still the one from before it.
    const targetRoot = rootTarget ?? snapshot?.root ?? null;
    const target = traceExitAnalysisTarget(targetRoot, activeFilePath);
    const rootFile = target?.kind === "root-file" ? target.path : null;
    const action = decideTraceExit(snapshot, {
      root: rootTarget,
      graphDepth,
      workspaceRoot: workspaceFiles?.rootPath ?? null,
      activeFileUri: activeFile?.uri ?? null,
      sourceChanged: traceSourceChangedRef.current,
      generationKnown: traceResultAppliedRef.current,
      hasTarget: target !== null,
    });
    pushWebviewDebugEvent("trace.exit", {
      action,
      sourceChanged: traceSourceChangedRef.current,
      generationKnown: traceResultAppliedRef.current,
      snapshotNodes: snapshot?.graph?.nodes.length ?? 0,
      snapshotEdges: snapshot?.graph?.edges.length ?? 0,
    });
    traceTextByUriRef.current = new Map();

    const reanalyze = () => {
      beginAnalysisLoading(
        "Rendering graph...",
        `Analyzing ${shortBaseName(rootFile ?? activeFilePath ?? "the active file")} with ${describeDepth(graphDepth)}.`,
      );
      if (rootFile) {
        postMessage("trace.exit.reanalyze.root", {
          type: "selectWorkspaceFile",
          payload: { filePath: rootFile, graphDepth },
        });
      } else {
        postMessage("trace.exit.reanalyze.active", {
          type: "analyzeActiveFile",
          payload: { traceMode: false, graphDepth },
        });
      }
    };
    restoreCheckRef.current = null;
    restoreFallbackRef.current = null;

    if (action === "restore" && snapshot?.graph) {
      restoreCheckRef.current = {
        requestId: exitRequestId,
        generation: activeGraphGenerationRef.current,
        queued: [],
      };
      restoreFallbackRef.current = target
        ? reanalyze
        : () => {
            setGraphState(undefined);
            clearSelectedNodes();
          };
      syncTraceState(false, traceScope, exitRequestId);
      // The analysis result from before the trace, as it was. The generation stays the one of
      // the last trace result, which is the extension's current one, so expanding still works.
      const graph = snapshot.graph;
      setGraphState(graph);
      setAnalysis(snapshot.analysis);
      expandedFilesRef.current = new Set(snapshot.expandedFiles);
      syncGraphRoot(snapshot.root);
      const ids = new Set(graph.nodes.map((node) => node.id));
      const kept = snapshot.selectedNodeIds.filter((id) => ids.has(id));
      setSelectedNodeIds(kept);
      setSelectedNodeId(
        snapshot.selectedNodeId && ids.has(snapshot.selectedNodeId)
          ? snapshot.selectedNodeId
          : kept[kept.length - 1] ?? null,
      );
      setAggregateState(null);
      return;
    }

    syncTraceState(false, traceScope, exitRequestId);
    activeGraphGenerationRef.current = -1;
    setGraphState(undefined);
    expandedFilesRef.current.clear();
    clearSelectedNodes();
    syncGraphRoot(targetRoot);
    if (action === "empty") return;
    reanalyze();
  }, [
    activeFile?.uri,
    activeFilePath,
    beginAnalysisLoading,
    cancelPendingTrace,
    clearSelectedNodes,
    graphDepth,
    nextTraceStateRequestId,
    postMessage,
    rootTarget,
    syncGraphRoot,
    syncTraceState,
    traceScope,
    workspaceFiles?.rootPath,
  ]);
  const finishTraceMode = exitTraceMode;
  const toggleTraceMode = useCallback(() => {
    if (traceModeRef.current) exitTraceMode();
    else { setGraphDebuggerMode(false); enterTraceMode(); }
  }, [enterTraceMode, exitTraceMode]);

  const expandExternalFile = useCallback((filePath: string) => {
    if (traceMode) {
      pushWebviewDebugEvent("expandNode.skipped.trace-mode", {
        filePath,
      });
      showToast(
        "info",
        traceScope === "current-depth"
          ? "Trace follows the configured depth. Increase depth to include more files."
          : "Single-file trace does not expand external files",
      );
      return;
    }
    if (!filePath) {
      pushWebviewDebugEvent("expandNode.skipped.empty-file", {});
      return;
    }
    if (expandedFilesRef.current.has(filePath)) {
      pushWebviewDebugEvent("expandNode.skipped.already-expanded", {
        filePath,
        generation: activeGraphGenerationRef.current,
      });
      return;
    }
    const queued = queueExpandDuringCheck(restoreCheckRef.current, filePath);
    if (!queued.send) {
      // Never sent with a generation that may be old; sent once the restore is confirmed.
      restoreCheckRef.current = queued.check;
      pushWebviewDebugEvent("expandNode.waiting.restore-check", { filePath });
      return;
    }
    sendExpandRef.current(filePath);
  }, [showToast, traceMode, traceScope]);

  sendExpandRef.current = (filePath: string) => {
    if (expandedFilesRef.current.has(filePath)) return;
    expandedFilesRef.current.add(filePath);
    beginAnalysisLoading(
      `Expanding ${shortBaseName(filePath)}...`,
      "Analyzing the connected file and merging it into the current graph.",
    );
    postMessage("expandExternalFile", {
      type: "expandNode",
      payload: {
        filePath,
        generation:
          activeGraphGenerationRef.current >= 0
            ? activeGraphGenerationRef.current
            : undefined,
      },
    });
  };

  const openDiagnostic = (diagnostic: CodeDiagnostic) => {
    if (!diagnostic.filePath) return;
    postOpenLocation(
      "inspector.openDiagnostic",
      {
        filePath: diagnostic.filePath,
        range: diagnostic.range,
        preserveFocus: false,
      },
      {
        filePath: diagnostic.filePath,
        code: diagnostic.code,
        severity: diagnostic.severity,
      },
    );
  };

  const handleCanvasSelectNode = useCallback(
    (nodeId: string, options?: { toggle?: boolean }) => {
      setArchitectureCycleSelection(null);
      pushWebviewDebugEvent("canvas.selection.request", {
        nodeId,
        toggle: options?.toggle ?? false,
      });
      setFocusedFlow(null);
      setInspectorSelectionOrigin("graph");
      // P17-D.1: a canvas click also scopes the Edge Focus. Ctrl/Cmd keeps its multi-selection contract and adds or
      // removes the node from the focus; a plain click replaces both.
      if (options?.toggle) {
        toggleSelectedNode(nodeId);
        if (edgeFocusEnabledRef.current) {
          if (edgeFocusRef.current.nodes.includes(nodeId)) selectionFocusRef.current.delete(nodeId);
          else selectionFocusRef.current.add(nodeId);
        }
        requestEdgeFocus((current) => toggleFocusNode(current, nodeId));
        return;
      }
      replaceSelectedNodes(nodeId);
      selectionFocusRef.current = new Set(edgeFocusEnabledRef.current ? [nodeId] : []);
      requestEdgeFocus(focusOnly(nodeId));
    },
    [replaceSelectedNodes, requestEdgeFocus, toggleSelectedNode],
  );

  // P17-D.1: Inspector focus toggles change only the focus: not the selection, the Inspector or the camera.
  const toggleInspectorFocusNode = useCallback((nodeId: string) => {
    selectionFocusRef.current.delete(nodeId);
    requestEdgeFocus((current) => toggleFocusNode(current, nodeId));
  }, [requestEdgeFocus]);
  const toggleInspectorFocusEdge = useCallback((edgeId: string) => {
    requestEdgeFocus((current) => toggleFocusEdge(current, edgeId));
  }, [requestEdgeFocus]);
  // A new analysis drops focus IDs that no longer exist. Not during a trace: its graph is temporary and the focus
  // comes back with the normal graph.
  useEffect(() => {
    if (traceMode) return;
    setEdgeFocus((current) => pruneFocus(current, graph, workspaceRoot));
  }, [graph, traceMode, workspaceRoot]);
  // Lens closes first; a second Escape clears selection-owned focus without touching explicit focus.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (graphDebuggerPickingEndpoint) {
        setGraphDebuggerPickingEndpoint(null); setGraphDebuggerPickHoverId(null); setGraphDebuggerPickError(null);
        event.preventDefault();
        return;
      }
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      const action = escapeAction(Boolean(aggregateStateRef.current || inspectorLensCloseRef.current), selectedNodeIds.length);
      if (action === "close-lens") {
        setInspectorPreviewEdgeId(null);
        if (aggregateStateRef.current) setAggregateState(null);
        else inspectorLensCloseRef.current?.();
        return;
      }
      if (action === "clear-selection") {
        clearSelectedNodes();
        setInspectorPreviewEdgeId(null);
        const owned = new Set(selectionFocusRef.current);
        selectionFocusRef.current.clear();
        requestEdgeFocus((current) => clearSelectionFocus(current, owned));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [clearSelectedNodes, graphDebuggerPickingEndpoint, requestEdgeFocus, selectedNodeIds.length]);

  const handleCanvasClearSelection = useCallback(() => {
    setArchitectureCycleSelection(null);
    pushWebviewDebugEvent("canvas.selection.clear", {});
    clearSelectedNodes();
    setInspectorSelectionOrigin("graph");
    setFocusedFlow(null);
    // P17-D.1: a click on empty canvas (not a pan) clears the Edge Focus.
    selectionFocusRef.current.clear();
    requestEdgeFocus(EMPTY_EDGE_FOCUS);
  }, [clearSelectedNodes, requestEdgeFocus]);

  const handleCanvasOpenNode = useCallback((n: GraphNode) => {
    if (isNodeModulesPath(n.file)) {
      pushWebviewDebugEvent("canvas.onOpenNode.blocked.nodeModules", {
        ...getNodeDebugInfo(n),
      });
      showToast("info", "node_modules declaration files stay collapsed in the graph");
      return;
    }
    postOpenLocation(
      "canvas.onOpenNode",
      {
        filePath: n.file,
        range: n.range,
        preserveFocus: false,
      },
      getNodeDebugInfo(n),
    );
    if (n.kind === "external") {
      pushWebviewDebugEvent("canvas.external.expand-requested", {
        ...getNodeDebugInfo(n),
      });
    }
  }, [postOpenLocation, showToast]);

  const selectArchitectureUnit = useCallback((unit: string) => {
    if (!graph || !workspaceRoot || !architectureView) return;
    let nodeId: string | null = null;
    if (architectureLevel === "symbol") nodeId = graph.nodes.some((node) => node.id === unit) ? unit : null;
    else {
      const separator = workspaceRoot.includes("\\") ? "\\" : "/";
      const absolute = unit === "." ? workspaceRoot : `${workspaceRoot.replace(/[\\/]+$/, "")}${separator}${unit.replace(/[\\/]/g, separator)}`;
      if (architectureLevel === "file") nodeId = graph.nodes.find((node) => node.kind === "file" && architectureView.nodeUnits.get(node.id) === unit)?.id ?? `file:${absolute}`;
      else nodeId = `folder:${absolute}`;
    }
    if (nodeId) {
      handleCanvasSelectNode(nodeId);
      requestArchitectureFocus([unit], architectureMetric);
    }
  }, [graph, workspaceRoot, architectureView, architectureLevel, architectureMetric, handleCanvasSelectNode, requestArchitectureFocus]);
  const openArchitectureSource = useCallback((edge: GraphEdge) => {
    const node = graph?.nodes.find((item) => item.id === edge.source);
    if (node) handleCanvasOpenNode(node);
  }, [graph, handleCanvasOpenNode]);
  const selectArchitecturePair = useCallback((source: string, target: string) => {
    edgeSelectorRef.current?.(`architecture:${architecturePairKey(source, target)}`);
  }, []);

  const handleGenerateFromActive = useCallback(() => {
    beginAnalysisLoading(
      traceMode ? "Loading trace graph..." : "Rendering graph...",
      traceMode
        ? traceLoadingDetail
        : `Analyzing ${shortBaseName(graphFilePath ?? activeFilePath ?? "the active file")} with ${describeDepth(graphDepth)}.`,
    );
    if (traceMode && graphFilePath) {
      postMessage("canvas.emptyState.generate.traceFile", {
        type: "selectWorkspaceFile",
        payload: {
          filePath: graphFilePath,
          graphDepth: effectiveTraceDepth,
          traceMode: true,
          traceScope,
        },
      });
      return;
    }
    if (!traceMode && graphFilePath) {
      postMessage("canvas.emptyState.generate.rootFile", {
        type: "selectWorkspaceFile",
        payload: { filePath: graphFilePath, graphDepth },
      });
      return;
    }
    postMessage("canvas.emptyState.generate", {
      type: "analyzeActiveFile",
      payload: {
        traceMode,
        graphDepth: traceMode ? effectiveTraceDepth : graphDepth,
        traceScope: traceMode ? traceScope : undefined,
      },
    });
  }, [
    activeFilePath,
    beginAnalysisLoading,
    effectiveTraceDepth,
    graphDepth,
    graphFilePath,
    postMessage,
    traceLoadingDetail,
    traceMode,
    traceScope,
  ]);

  const handleUseSelectedFileAsRoot = useCallback(() => {
    if (!selectedNode?.file || selectedNode.kind !== "file") {
      return;
    }
    const nextRootFilePath = selectedNode.file;
    syncGraphRoot({ kind: "file", path: nextRootFilePath });
    setInspectorNotice(null);
    if (normalizeComparablePath(nextRootFilePath) === normalizeComparablePath(graphFilePath ?? "")) {
      return;
    }
    activeGraphGenerationRef.current = -1;
    setTraceEvents(null);
    setTraceCursor(0);
    setGraphState(undefined);
    expandedFilesRef.current.clear();
    clearSelectedNodes();
    setFocusedFlow(null);
    setInspectorFocusRequest(null);
    beginAnalysisLoading(
      `Locking graph to ${shortBaseName(nextRootFilePath)}...`,
      traceMode ? traceLoadingDetail : `Rebuilding the graph with ${describeDepth(graphDepth)}.`,
    );
    postMessage("canvas.useSelectedFileAsRoot", {
      type: "selectWorkspaceFile",
      payload: {
        filePath: nextRootFilePath,
        graphDepth: traceMode ? effectiveTraceDepth : graphDepth,
        traceMode,
        traceScope: traceMode ? traceScope : undefined,
      },
    });
  }, [
    beginAnalysisLoading,
    clearSelectedNodes,
    effectiveTraceDepth,
    graphDepth,
    graphFilePath,
    postMessage,
    selectedNode,
    syncGraphRoot,
    traceLoadingDetail,
    traceMode,
    traceScope,
  ]);

  const handleUseSelectedFolderAsRoot = useCallback((folderPath: string) => {
    if (!folderPath) {
      return;
    }
    setInspectorNotice(null);
    if (activeFilePath && normalizeComparablePath(dirName(activeFilePath)) === normalizeComparablePath(folderPath)) {
      resetGraph();
      syncGraphRoot({ kind: "folder", path: folderPath });
      beginAnalysisLoading(
        `Locking graph to ${shortBaseName(folderPath)}...`,
        traceMode ? traceLoadingDetail : `Rebuilding the graph with ${describeDepth(graphDepth)}.`,
      );
      postMessage("canvas.useSelectedFolderAsRoot", {
        type: "analyzeActiveFile",
        payload: {
          traceMode,
          graphDepth: traceMode ? effectiveTraceDepth : graphDepth,
          traceScope: traceMode ? traceScope : undefined,
        },
      });
    } else {
      syncGraphRoot({ kind: "folder", path: folderPath });
    }
  }, [
    activeFilePath,
    beginAnalysisLoading,
    effectiveTraceDepth,
    graphDepth,
    postMessage,
    resetGraph,
    syncGraphRoot,
    traceLoadingDetail,
    traceMode,
    traceScope,
  ]);

  const handleClearRoot = useCallback(() => {
    syncGraphRoot(null);
    setInspectorNotice(null);
  }, [syncGraphRoot]);

  const activateGraphNode = (
    nodeId: string,
    origin: InspectorSelectionOrigin = "graph",
  ) => {
    setFocusedFlow(null);
    replaceSelectedNodes(nodeId);
    setInspectorSelectionOrigin(origin);
    setInspectorFocusRequest({ nodeId, token: Date.now() });
    const targetNode = findNodeById(graph, nodeId);
    pushWebviewDebugEvent("inspector.node.activate", {
      requestedNodeId: nodeId,
      ...getNodeDebugInfo(targetNode),
      ...getGraphCounts(graph),
    });
    if (!targetNode) return;
    postOpenLocation(
      "inspector.node.activate",
      {
        filePath: targetNode.file,
        range: targetNode.range,
        preserveFocus: false,
      },
      getNodeDebugInfo(targetNode),
    );
  };

  const selectGraphNodeFromInspector = (
    nodeId: string,
    origin: InspectorSelectionOrigin = "graph",
  ) => {
    const targetNode = findNodeById(graph, nodeId);
    pushWebviewDebugEvent("inspector.node.select", {
      requestedNodeId: nodeId,
      ...getNodeDebugInfo(targetNode),
      ...getGraphCounts(graph),
    });
    replaceSelectedNodes(nodeId);
    setInspectorSelectionOrigin(origin);
  };

  const selectAggregate = useCallback(
    (selection: AggregateSelection) => {
      pushWebviewDebugEvent("canvas.aggregate.select", {
        aggregateId: selection.id,
        members: selection.members.length,
      });
      inspectorLensCloseRef.current?.();
      setInspectorPreviewEdgeId(null);
      setAggregateState({ selection, graph, filter: activeChip, rootTarget, traceMode });
      setInspectorOpen(true);
    },
    [activeChip, graph, rootTarget, traceMode],
  );
  const clearAggregate = useCallback(() => setAggregateState(null), []);
  // P18-E: a new analysis (Generate, a depth change, a refresh) keeps the selected relation when every member relation
  // still exists in the new graph; CanvasPane then moves it to the edge that draws them, or clears it.
  useEffect(() => {
    setAggregateState((current) => {
      if (!current || !graph || current.graph === graph) return current;
      if (current.filter !== activeChip || current.rootTarget !== rootTarget || current.traceMode !== traceMode) return current;
      const byId = new Map(graph.edges.map((edge) => [edge.id, edge]));
      if (!current.selection.members.every((m) => byId.has(m.id))) return null;
      return { ...current, graph };
    });
  }, [activeChip, graph, rootTarget, traceMode]);
  // P18-E: open where a relation happens (a recorded use site, 1-based), not only its declarations
  const openRelationSite = useCallback((site: JsxSite) => {
    const at = { line: Math.max(0, site.line - 1), character: Math.max(0, site.column - 1) };
    postOpenLocation("inspector.relation.site", { filePath: site.file, range: { start: at, end: at }, preserveFocus: false }, { line: site.line, column: site.column });
  }, [postOpenLocation]);
  const selectedAggregate =
    aggregateState &&
    aggregateState.graph === graph &&
    aggregateState.filter === activeChip &&
    aggregateState.rootTarget === rootTarget &&
    aggregateState.traceMode === traceMode
      ? aggregateState.selection
      : null;

  // Opens one end of an original relation. The aggregate stays selected, and collapsed groups
  // stay collapsed. A trace flow still takes precedence over the manual highlight.
  const openAggregateMember = (member: EdgeMember, end: AggregateMemberEnd) => {
    const nodeId = end === "source" ? member.source : member.target;
    activateGraphNode(nodeId, "graph");
    setAggregateState(aggregateState);
    if (selectedAggregate?.kind === "dataflow") {
      setInspectorFocusRequest(null);
      focusParamFlow({ edgeId: member.id, sourceId: member.source, targetId: member.target });
    }
  };

  const focusParamFlow = (flow: FocusedFlowState) => {
    pushWebviewDebugEvent("inspector.paramFlow.focus", {
      edgeId: flow.edgeId,
      sourceId: flow.sourceId,
      targetId: flow.targetId,
    });
    setFocusedFlow(flow);
  };

  const buildFlowExportPayload = () => {
    const graphPrimaryFilePath = getPrimaryGraphFilePath(graph);
    const exportFilePath =
      rootFilePath ?? graphPrimaryFilePath ?? (activeFile ? uriToFsPath(activeFile.uri) : null);
    const exportActiveFile =
      exportFilePath
        ? {
            uri: fsPathToUri(exportFilePath),
            fileName: shortBaseName(exportFilePath),
            languageId:
              activeFile && uriToFsPath(activeFile.uri) === exportFilePath
                ? activeFile.languageId
                : inferLanguageIdFromPath(exportFilePath),
          }
        : null;

    return {
      schema: "codegraph.flow.v1",
      exportedAt: new Date().toISOString(),
      ui: {
        activeFilter: activeChip,
        graphDepth,
        searchQuery,
        rootTarget,
        selectedNodeId,
        selectedNodeIds,
        inspector: {
          open: inspectorOpen,
          placement: inspectorPlacement,
          effectivePlacement: effectiveInspectorPlacement,
          width: inspectorWidth,
          height: inspectorHeight,
        },
      },
      activeFile: exportActiveFile,
      analysisMeta: analysis?.meta ?? null,
      graph,
    };
  };

  const saveExportText = (
    suggestedFileName: string,
    text: string,
    type: string,
    title: string,
    saveLabel: string,
    filters: Record<string, string[]>,
  ) => {
    if (isHostedInVSCode()) {
      vscode.postMessage({
        type: "saveExportFile",
        payload: {
          suggestedFileName,
          content: { kind: "text", text },
          title,
          saveLabel,
          filters,
        },
      });
      return;
    }

    downloadText(suggestedFileName, text, type);
    finishExport();
    showToast("success", "Export complete", 1500);
  };

  const saveExportDataUrl = (
    suggestedFileName: string,
    dataUrl: string,
    title: string,
    saveLabel: string,
    filters: Record<string, string[]>,
  ) => {
    if (isHostedInVSCode()) {
      vscode.postMessage({
        type: "saveExportFile",
        payload: {
          suggestedFileName,
          content: { kind: "base64", base64: dataUrlToBase64(dataUrl) },
          title,
          saveLabel,
          filters,
        },
      });
      return;
    }

    downloadDataUrl(suggestedFileName, dataUrl);
    finishExport();
    showToast("success", "Export complete", 1500);
  };

  const exportGraphAsJson = async () => {
    if (!hasGraphData || !graph) {
      showToast("info", "No graph to export");
      return;
    }
    if (exportStatus === "exporting") return;

    try {
      setExportStatus("exporting");
      setExportFormat("json");
      showToast("info", "Preparing JSON export...", 1200);

      await new Promise((r) => setTimeout(r, 0));

      const exportedAt = new Date().toISOString().replace(/[:.]/g, "-");
      const suggestedFileName = `${exportBaseName}.flow.${exportedAt}.json`;
      const text = JSON.stringify(buildFlowExportPayload(), null, 2);

      saveExportText(
        suggestedFileName,
        text,
        "application/json;charset=utf-8",
        "Save Cogic JSON Export",
        "Save JSON Export",
        { "JSON Files": ["json"] },
      );
    } catch {
      setExportStatus("idle");
      setExportFormat(null);
      showToast("error", "JSON export failed");
    }
  };

  const exportGraphAsJpg = async () => {
    if (!hasGraphData) {
      showToast("info", "No graph to export");
      return;
    }
    if (exportStatus === "exporting") return;

    try {
      setExportStatus("exporting");
      setExportFormat("jpg");
      showToast("info", "Preparing JPG snapshot...", 1200);

      await new Promise((r) => setTimeout(r, 0));
      const exportSnapshot = snapshotExporterRef.current;
      if (!exportSnapshot) {
        throw new Error("Graph canvas is not ready");
      }

      const dataUrl = await exportSnapshot("jpg");

      const exportedAt = new Date().toISOString().replace(/[:.]/g, "-");
      const suggestedFileName = `${exportBaseName}.flow.${exportedAt}.jpg`;

      saveExportDataUrl(
        suggestedFileName,
        dataUrl,
        "Save Cogic JPG Export",
        "Save JPG Export",
        { "JPEG Images": ["jpg", "jpeg"] },
      );
    } catch {
      setExportStatus("idle");
      setExportFormat(null);
      showToast("error", "JPG export failed");
    }
  };

  const exportGraphAsSvg = async () => {
    if (!hasGraphData) {
      showToast("info", "No graph to export");
      return;
    }
    if (exportStatus === "exporting") return;

    try {
      setExportStatus("exporting");
      setExportFormat("svg");
      showToast("info", "Preparing SVG snapshot...", 1200);

      await new Promise((r) => setTimeout(r, 0));
      const exportSnapshot = snapshotExporterRef.current;
      if (!exportSnapshot) {
        throw new Error("Graph canvas is not ready");
      }

      const dataUrl = await exportSnapshot("svg");

      const exportedAt = new Date().toISOString().replace(/[:.]/g, "-");
      const suggestedFileName = `${exportBaseName}.flow.${exportedAt}.svg`;

      if (isHostedInVSCode()) {
        saveExportText(
          suggestedFileName,
          dataUrlToText(dataUrl),
          "image/svg+xml;charset=utf-8",
          "Save Cogic SVG Export",
          "Save SVG Export",
          { "SVG Images": ["svg"] },
        );
        return;
      }

      saveExportDataUrl(
        suggestedFileName,
        dataUrl,
        "Save Cogic SVG Export",
        "Save SVG Export",
        { "SVG Images": ["svg"] },
      );
    } catch {
      setExportStatus("idle");
      setExportFormat(null);
      showToast("error", "SVG export failed");
    }
  };

  useEffect(() => {
    if (!traceEvents || !tracePreviewTarget) return;

    postOpenLocation(
      "trace.preview",
      {
        filePath: tracePreviewTarget.filePath,
        range: tracePreviewTarget.range,
        preserveFocus: true,
      },
      {
        requestId: tracePreviewTarget.requestId,
        filePath: tracePreviewTarget.filePath,
        title: tracePreviewTarget.title,
      },
    );
  }, [postOpenLocation, traceEvents, tracePreviewTarget]);

  // Trace scope (unchanged handler; the control moved from the header to the canvas trace controls in P17-G.1d).
  const handleTraceScopeChange = (nextScope: TraceScope) => {
    setTraceScope(nextScope);
    syncTraceState(traceMode, nextScope);
    setTraceAnchorFilePath(nextScope === "current-depth" ? (graphFilePath ?? activeFilePath) : null);
    if (!traceMode) {
      return;
    }
    resetGraph();
    beginAnalysisLoading(
      "Loading trace graph...",
      nextScope === "current-depth"
        ? `Tracing the current graph scope with ${describeDepth(graphDepth)}.`
        : "Tracing a single file and preparing a step-by-step graph view.",
    );
    const traceFilePath = graphFilePath ?? activeFilePath;
    if (traceFilePath) {
      postMessage("topbar.traceScope.change.file", {
        type: "selectWorkspaceFile",
        payload: {
          filePath: traceFilePath,
          graphDepth: nextScope === "current-depth" ? graphDepth : 0,
          traceMode: true,
          traceScope: nextScope,
        },
      });
      return;
    }
    postMessage("topbar.traceScope.change.active", {
      type: "analyzeActiveFile",
      payload: {
        traceMode: true,
        graphDepth: nextScope === "current-depth" ? graphDepth : 0,
        traceScope: nextScope,
      },
    });
  };

  const toggleArchitectureMode = useCallback(() => {
    setGraphDebuggerMode(false);
    const next = toggleArchitectureInspector(architectureMode, inspectorOpen);
    setArchitectureMode(next.active);
    setArchitectureCycleSelection(null);
    setArchitectureFocusRequest(null);
    setInspectorOpen(next.inspectorOpen);
  }, [architectureMode, inspectorOpen]);
  const toggleGraphDebuggerMode = useCallback(() => {
    if (graphDebuggerBlocked && !graphDebuggerMode) return;
    const next = !graphDebuggerMode;
    setGraphDebuggerMode(next);
    if (next) setArchitectureMode(false);
    setInspectorOpen(true);
  }, [graphDebuggerBlocked, graphDebuggerMode]);
  const exitGraphDebugger = useCallback(() => setGraphDebuggerMode(false), []);
  const graphDebuggerContent = <GraphDebuggerControls
    mode={graphDebuggerAnalysisMode}
    onModeChange={mode => { setGraphDebuggerAnalysisMode(mode); setGraphDebuggerFocusRequest(null); setGraphDebuggerRelationIds([]); setFollowExecution(false); setReturnFrame(null); }}
    projection={projection}
    runtimeState={scopedObservation ?? (observationForSession?.graphRevision ? null : observationForSession)}
    runtimeDebugState={runtimeDebug?.state ?? "inactive"}
    onRuntimeStart={runRuntimeObservation}
    onRuntimeStep={() => vscode.postMessage({ type: "stepRuntimeObservation" })}
    onRuntimeCancel={() => vscode.postMessage({ type: "cancelRuntimeObservation", payload: { reason: "user-cancelled" } })}
    followExecution={followExecution}
    onToggleFollowExecution={() => setFollowExecution((value) => !value)}
    onReturnToExecution={() => { setReturnFrame(runtimeFocusKey); setRuntimeReturnToken((value) => value + 1); }}
    graph={graph}
    selectedNode={selectedNode}
    startId={graphDebuggerStartId}
    endId={graphDebuggerEndId}
    analysis={graphDebuggerAnalysis}
    reachability={graphDebuggerReachability}
    queryMode={graphDebuggerQueryMode}
    pickingEndpoint={graphDebuggerPickingEndpoint}
    pickError={graphDebuggerPickError}
    hasRun={graphDebuggerHasRun}
    selectedPathIndex={graphDebuggerPathIndex}
    showDataflow={graphDebuggerShowDataflow}
    selectedRelationIds={graphDebuggerRelationIds}
    displayedEdgeIds={graphDebuggerDisplayedEdgeSet}
    graphDepth={graphDepth}
    endCandidateIds={graphDebuggerEndCandidates}
    startCandidateIds={graphDebuggerStartCandidates}
    onSetStart={(id) => setGraphDebuggerEndpoint("start", id)}
    onSetEnd={(id) => setGraphDebuggerEndpoint("end", id)}
    onTogglePicking={toggleGraphDebuggerPicking}
    onSwap={() => {
      if (!graph || !graphDebuggerStartId || !graphDebuggerEndId || (graphDebuggerAnalysisMode === "static" && !isCallPathEndpointReachable(graph, graphDebuggerEndId, graphDebuggerStartId, "forward"))) return;
      setGraphDebuggerStartId(graphDebuggerEndId); setGraphDebuggerEndId(graphDebuggerStartId);
      setGraphDebuggerGraphAtRun(null); setGraphDebuggerDepthAtRun(null); setGraphDebuggerPathIndex(null); setGraphDebuggerRelationIds([]); setGraphDebuggerFocusRequest(null); setGraphDebuggerDisplayedEdgeIds([]);
    }}
    onRun={graphDebuggerAnalysisMode === "runtime" ? runRuntimeObservation : runGraphDebugger}
    onReset={graphDebuggerReset}
    onShowDataflow={setGraphDebuggerShowDataflow}
    onSelectPath={selectGraphDebuggerPath}
    onSelectRelation={selectGraphDebuggerRelations}
    onSelectNode={(id) => handleCanvasSelectNode(id)}
    onOpenNode={(id) => { const node = graph?.nodes.find((item) => item.id === id); if (node) handleCanvasOpenNode(node); }}
  />;

  return (
    <div className="appRoot" ref={appRootRef}>
      <Topbar
        analysisRunning={analysisRunning}
        architectureMode={architectureMode}
        architectureBlocked={architectureBlocked}
        onToggleArchitecture={toggleArchitectureMode}
        graphDebuggerMode={graphDebuggerMode}
        graphDebuggerBlocked={graphDebuggerBlocked}
        onToggleGraphDebugger={toggleGraphDebuggerMode}
        projectName={projectName}
        workspaceRootName={workspaceFiles?.rootName ?? null}
        workspaceFiles={workspaceFiles?.files ?? []}
        activeFilePath={graphFilePath}
        onPickFile={(filePath) => {
          resetGraph();
          if (!traceMode) {
            syncGraphRoot({ kind: "file", path: filePath });
          }
          if (traceMode && traceScope === "current-depth") {
            setTraceAnchorFilePath(filePath);
          }
          beginAnalysisLoading(
            traceMode ? "Loading trace graph..." : `Loading ${shortBaseName(filePath)}...`,
            traceMode
              ? traceLoadingDetail
              : `Building the graph with ${describeDepth(graphDepth)}.`,
          );
          postMessage("topbar.pickFile", {
            type: "selectWorkspaceFile",
            payload: {
              filePath,
              graphDepth: traceMode ? effectiveTraceDepth : graphDepth,
              traceMode,
              traceScope: traceMode ? traceScope : undefined,
            },
          });
        }}
        graphDepth={graphDepth}
        onGraphDepthChange={(nextDepth) => {
          const normalized = clampGraphDepth(nextDepth);
          if (normalized === graphDepth) {return;}
          setGraphDepth(normalized);
          if (traceMode && traceScope === "single-file") {return;}
          resetGraph();
          if (!traceMode && graphFilePath) {
            syncGraphRoot({ kind: "file", path: graphFilePath });
          }
          if (!graphFilePath && !activeFilePath) {return;}
          beginAnalysisLoading(
            traceMode ? "Loading trace graph..." : "Rebuilding graph...",
            traceMode
              ? `Tracing the current graph scope with ${describeDepth(normalized)}.`
              : `Updating the view for ${describeDepth(normalized)}.`,
          );
          if (graphFilePath) {
            postMessage("topbar.graphDepth.change.rootFile", {
              type: "selectWorkspaceFile",
              payload: {
                filePath: graphFilePath,
                graphDepth: traceMode ? normalized : normalized,
                traceMode,
                traceScope: traceMode ? traceScope : undefined,
              },
            });
            return;
          }
          if (!activeFilePath) {return;}
          postMessage("topbar.graphDepth.change", {
            type: "analyzeActiveFile",
            payload: {
              traceMode,
              graphDepth: normalized,
              traceScope: traceMode ? traceScope : undefined,
            },
          });
        }}
        onGenerate={() => {
          if (!graphDebuggerMode) resetGraph();
          if (!traceMode && graphFilePath) {
            syncGraphRoot({ kind: "file", path: graphFilePath });
          }
          beginAnalysisLoading(
            traceMode ? "Loading trace graph..." : "Rendering graph...",
            traceMode
              ? traceLoadingDetail
              : `Analyzing ${shortBaseName(graphFilePath ?? activeFilePath ?? "the active file")} with ${describeDepth(graphDepth)}.`,
          );
          if (traceMode && graphFilePath) {
            postMessage("topbar.generate.traceFile", {
              type: "selectWorkspaceFile",
              payload: {
                filePath: graphFilePath,
                graphDepth: effectiveTraceDepth,
                traceMode: true,
                traceScope,
              },
            });
            return;
          }
          if (!traceMode && graphFilePath) {
            postMessage("topbar.generate.rootFile", {
              type: "selectWorkspaceFile",
              payload: { filePath: graphFilePath, graphDepth },
            });
            return;
          }
          postMessage("topbar.generate", {
            type: "analyzeActiveFile",
            payload: {
              traceMode,
              graphDepth: traceMode ? effectiveTraceDepth : graphDepth,
              traceScope: traceMode ? traceScope : undefined,
            },
          });
        }}
        traceMode={traceMode}
        traceScope={traceScope}
        onToggleTraceMode={toggleTraceMode}
        onExportJson={exportGraphAsJson}
        onExportJpg={exportGraphAsJpg}
        onExportSvg={exportGraphAsSvg}
        exportEnabled={exportEnabled}
        exportStatus={exportStatus}
        exportFormat={exportFormat}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
      />


      <FiltersBar
        active={activeChip}
        onChange={setActiveChip}
        view={semanticZoomEnabled ? { mode: semanticViewMode, status: semanticViewStatus, onChange: setSemanticViewMode } : undefined}
      />

      <div
        className={[
          "main",
          `main--placement-${inspectorPlacement}`,
          `main--effective-${effectiveInspectorPlacement}`,
        ].join(" ")}
      >
        <CanvasPane
          architectureMode={architectureMode}
          graphDebuggerMode={graphDebuggerMode}
          graphDebuggerVisual={graphDebuggerVisual}
          graphDebuggerPickingEndpoint={graphDebuggerPickingEndpoint}
          graphDebuggerPickableNodeIds={graphDebuggerPickableNodeIds}
          graphDebuggerPickHoverId={graphDebuggerPickHoverId}
          onGraphDebuggerPickHover={handleGraphDebuggerPickHover}
          onGraphDebuggerPickEndpoint={(endpoint, id) => completeGraphDebuggerPick(endpoint, id)}
          onGraphDebuggerPickRejected={(endpoint) => setGraphDebuggerPickError(`This symbol cannot be used as ${endpoint.toUpperCase()} in the current GraphPayload.`)}
          graphDebuggerFocusRequest={graphDebuggerFocusRequest}
          onGraphDebuggerDisplayedEdges={setGraphDebuggerDisplayedEdgeIds}
          onGraphDebuggerRelationSelect={(ids) => { selectGraphDebuggerRelations(ids); setInspectorOpen(true); }}
          architectureMetric={architectureMetric}
          architecturePolicy={architecturePolicy}
          architectureView={architectureView}
          architectureExplorerSelection={architectureExplorerSelection}
          architectureFocusRequest={architectureFocusRequest}
          onArchitectureSummary={setArchitectureSummary}
          edgeSelectorRef={edgeSelectorRef}
          profileRequestId={profileRequestId}
          graph={graph}
          hasData={hasGraphData}
          activeFilePath={graphFilePath}
          activeFilter={activeChip}
          searchQuery={searchQuery}
          rootTarget={rootTarget}
          graphDepth={graphDepth}
          selectedNodeId={selectedNodeId}
          selectedNodeIds={selectedNodeIds}
          onSelectNode={handleCanvasSelectNode}
          onClearSelection={handleCanvasClearSelection}
          onOpenNode={handleCanvasOpenNode}
          onGenerateFromActive={handleGenerateFromActive}
          onUseSelectedFileAsRoot={handleUseSelectedFileAsRoot}
          onUseSelectedFolderAsRoot={handleUseSelectedFolderAsRoot}
          onClearRoot={handleClearRoot}
          analysisDiagnostics={analysis?.diagnostics ?? []}
          highlightedNodeIds={highlightedNodeIds}
          highlightedEdgeId={effectiveFocusedFlow?.edgeId ?? null}
          previewEdgeId={relationHighlightId(inspectorPreviewEdgeId, inspectorLensEdgeId, selectedAggregate?.id)}
          traceActiveNodeId={traceActiveNodeId}
          runtimeActiveNodeId={runtimeActiveNodeId}
          runtimeFocusRequest={runtimeFocusRequest}
          runtimeSessionActive={Boolean(runtimeDebug && runtimeDebug.state !== "inactive")}
          inspectorFocusRequest={inspectorFocusRequest}
          notice={canvasNotice}
          onShowDiagnostics={() => {
            setInspectorOpen(true);
            setDiagnosticsRequest((n) => n + 1);
          }}
          traceVisible={Boolean(traceEvents && traceEvents.length > 0)}
          traceCursor={traceCursor}
          traceTotal={traceEvents?.length ?? 0}
          traceFocusEvent={traceFocusEvent}
          onTracePrev={stepTracePrev}
          onTraceNext={stepTraceNext}
          onTraceFinish={finishTraceMode}
          selectedAggregate={selectedAggregate}
          onSelectAggregate={selectAggregate}
          onClearAggregate={clearAggregate}
          dataflowMotion={dataflowMotion}
          renderer={canvasRenderer}
          semanticZoomEnabled={semanticZoomEnabled}
          edgeRoutingMode={edgeRoutingMode}
          semanticViewMode={semanticViewMode}
          onSemanticViewStatus={setSemanticViewStatus}
          edgeFocus={edgeFocusEnabled ? edgeFocus : undefined}
          onEdgeFocusChange={requestEdgeFocus}
          loadingState={analysisLoading}
          traceMode={traceMode}
          traceScope={traceScope}
          onTraceScopeChange={handleTraceScopeChange}
          workspaceRoot={workspaceRoot}
          onRegisterSnapshotExporter={(exporter) => {
            snapshotExporterRef.current = exporter;
          }}
        />

        {inspectorOpen ? (
          <div
            className={
              [
                "inspectorResizer",
                `inspectorResizer--${effectiveInspectorPlacement}`,
                isResizingInspector ? "isDragging" : "",
              ].join(" ").trim()
            }
            onPointerDown={beginResizeInspector}
            role="separator"
            aria-orientation={
              effectiveInspectorPlacement === "bottom" ? "horizontal" : "vertical"
            }
            aria-label="Resize Inspector"
          />
        ) : null}

        <Inspector
          architectureMode={architectureMode}
          onExitArchitecture={toggleArchitectureMode}
          architectureContent={<ArchitectureControls metric={architectureMetric} onMetric={setArchitectureMetricPreference} level={architectureLevel} viewMode={semanticViewMode} viewDescription={architectureViewDescription} policy={architecturePolicy} onPolicy={setArchitecturePolicy} view={architectureView} summary={architectureSummary} loading={Boolean(analysisLoading?.active)} paused={architectureBlocked} hasGraph={hasGraphData} hasRoot={Boolean(workspaceRoot)} depth={graphDepth} rootLabel={rootTarget ? `${rootTarget.kind} root: ${shortBaseName(rootTarget.path)}` : `active file: ${shortBaseName(graphFilePath ?? "unknown")}`} graph={graph} root={workspaceRoot ?? undefined} selectedUnits={architectureInspectorSelectedUnits} onSelectUnit={selectArchitectureUnit} selectedAggregate={selectedAggregate} onBackFromEdge={clearAggregate} onOpenSource={openArchitectureSource} selectedCycle={architectureCycleSelection} onCycleSelect={selectArchitectureCycle} onSelectPair={selectArchitecturePair} />}
          graphDebuggerMode={graphDebuggerMode}
          graphDebuggerContent={graphDebuggerContent}
          graphDebuggerRuntime={graphDebuggerAnalysisMode === "runtime"}
          onExitGraphDebugger={exitGraphDebugger}
          collapsed={!inspectorOpen}
          hostMode={hostState.currentHost}
          sidebarLocation={hostState.sidebarLocation}
          placement={inspectorPlacement}
          effectivePlacement={effectiveInspectorPlacement}
          width={inspectorWidth}
          height={inspectorHeight}
          onPlacementChange={setInspectorPlacement}
          onHostModeChange={(target, sidebarLocation) => {
            postMessage("inspector.hostMode.change", {
              type: "switchHost",
              payload: { target, sidebarLocation },
            });
          }}
          analysisCacheEnabled={analysisCacheState.enabled}
          onAnalysisCacheEnabledChange={(enabled) => {
            setAnalysisCacheState({ enabled });
            postMessage("inspector.analysisCache.change", {
              type: "setAnalysisCacheEnabled",
              payload: { enabled },
            });
          }}
          onToggleCollapsed={() => setInspectorOpen((v) => !v)}
          activeFile={activeFile}
          selection={selection}
          analysis={analysis}
          graph={graph}
          selectedNode={selectedNode}
          selectedNodeIds={selectedNodeIds}
          onRemoveSelectedNode={(id) => { selectionFocusRef.current.delete(id); toggleSelectedNode(id); }}
          onClearSelectedNodes={() => { selectionFocusRef.current.clear(); replaceSelectedNodes(null); }}
          selectedFolderPath={selectedNodeId?.startsWith("folder:") ? selectedNodeId.slice("folder:".length) : null}
          runtimeDebug={runtimeDebug}
          runtimeActiveNode={runtimeActiveNode}
          runtimeMatch={
            runtimeMatch
              ? {
                  mode: runtimeMatch.mode,
                  distance: runtimeMatch.distance ?? null,
                }
              : null
          }
          notice={inspectorNotice}
          diagnosticsRequest={diagnosticsRequest}
          onOpenDiagnostic={openDiagnostic}
          onSelectGraphNode={selectGraphNodeFromInspector}
          edgeFocus={edgeFocus}
          edgeFocusAvailable={edgeFocusEnabled && (semanticViewStatus?.webgl ?? false)}
          onToggleFocusNode={toggleInspectorFocusNode}
          onToggleFocusEdge={toggleInspectorFocusEdge}
          onPreviewRelation={setInspectorPreviewEdgeId}
          onLensSelectionChange={setInspectorLensEdgeId}
          onRegisterLensClose={registerInspectorLensClose}
          onActivateGraphNode={activateGraphNode}
          inspectorSelectionOrigin={inspectorSelectionOrigin}
          onFocusParamFlow={focusParamFlow}
          activeFlowPreview={effectiveFocusedFlow}
          selectedAggregate={selectedAggregate}
          onOpenAggregateMember={openAggregateMember}
          onCloseAggregate={clearAggregate}
          onOpenRelationSite={openRelationSite}
          onSelectRelation={(id: string) => edgeSelectorRef.current?.(id)}
          onRefreshActive={() =>
            postMessage("inspector.refreshActive", { type: "requestActiveFile" })
          }
          onResetGraph={resetGraph}
          onExpandExternal={expandExternalFile}
          traceMode={traceMode}
          rootTarget={rootTarget}
          onClearRoot={handleClearRoot}
        />
      </div>

      {toast.open ? (
        <div className={`cgToast cgToast--${toast.kind}`}>{toast.message}</div>
      ) : null}
    </div>
  );
}
