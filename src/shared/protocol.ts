import type { DataflowMotionPolicy } from "./dataflowMotion";
import type { EdgeRoutingMode } from "./routeRefiner";

export type TraceScope = "single-file" | "current-depth";

export type WebviewToExtMessage =
  | { type: "requestActiveFile" }
  | { type: "requestWorkspaceFiles" }
  | { type: "requestSelection" }
  | { type: "requestHostState" }
  | { type: "requestAnalysisCacheState" }
  | {
      type: "switchHost";
      payload: {
        target: "sidebar" | "panel";
        sidebarLocation?: "left" | "right";
      };
    }
  | {
      type: "setTraceState";
      payload: {
        traceMode: boolean;
        traceScope?: TraceScope;
        /** Echoed in traceStateApplied, so each acknowledgement belongs to one request. */
        requestId?: string;
      };
    }
  | {
      type: "analyzeActiveFile";
      payload?: { traceMode?: boolean; graphDepth?: number; traceScope?: TraceScope; profileRequestId?: string };
    }
  | { type: "analyzeWorkspace"; payload?: { graphDepth?: number; profileRequestId?: string } }
  | {
      type: "selectWorkspaceFile";
      payload: {
        filePath: string;
        graphDepth?: number;
        traceMode?: boolean;
        traceScope?: TraceScope;
        profileRequestId?: string;
      };
    }
  | {
      type: "setGraphRoot";
      payload: { root: { kind: "file" | "folder"; path: string } | null };
    }
  | { type: "expandNode"; payload: { filePath: string; generation?: number; profileRequestId?: string } }
  | { type: "setGraphDepth"; payload: { graphDepth: number } }
  | { type: "cancelAnalysis"; payload: { requestId: string } }
  | {
      type: "startRuntimeObservation";
      payload: {
        requestId?: string;
        graph: GraphPayload;
        graphRevision: string;
        graphDepth: number;
        startNodeId: string;
        endNodeId: string;
      };
    }
  | { type: "cancelRuntimeObservation"; payload?: { reason?: string } }
  | { type: "stepRuntimeObservation" }
  | {
      type: "setAnalysisCacheEnabled";
      payload: { enabled: boolean };
    }
  | {
      type: "debugEvent";
      payload: {
        event: string;
        detail?: Record<string, unknown>;
        recent?: Array<{
          seq: number;
          at: string;
          event: string;
          detail?: Record<string, unknown>;
        }>;
      };
    }
  | {
      type: "saveExportFile";
      payload: {
        suggestedFileName: string;
        content:
          | {
              kind: "text";
              text: string;
            }
          | {
              kind: "base64";
              base64: string;
            };
        saveLabel: string;
        title: string;
        filters: Record<string, string[]>;
      };
    }
  | {
      type: "requestExportProvenance";
      payload: { requestId: string; files: string[]; analysisAt: number };
    }
  | {
      type: "openLocation";
      payload: {
        /** Absolute file system path (preferred). */
        filePath: string;
        /** Optional range to reveal/select. */
        range?: {
          start: { line: number; character: number };
          end: { line: number; character: number };
        };
        preserveFocus?: boolean;
      };
    };

export type AnalysisCallV1 = { name: string; count: number };

export type AnalysisCallV2 = {
  calleeName: string;
  count: number;
  declFile: string | null;
  declRange: {
    start: { line: number; character: number };
    end: { line: number; character: number };
  } | null;
  isExternal: boolean;
};

export type GraphNodeKind =
  | "file"
  | "function"
  | "method"
  | "class"
  | "interface"
  | "external";

export type GraphNode = {
  id: string;
  kind: GraphNodeKind;
  name: string;
  file: string;
  parentId?: string;
  range: {
    start: { line: number; character: number };
    end: { line: number; character: number };
  };
  signature?: string;
  sig?: {
    params: Array<{ name: string; type: string; optional?: boolean }>;
    returnType?: string;
  };
  subkind?: "interface" | "type" | "enum";
  /**
   * Q2: what a member is when `kind` alone does not say. `constructor`: the explicitly declared constructor of a class, a member of the class like a method
   * (`kind` "method", `parentId` the class, name `Class.constructor`). A class without a declared constructor has none; nothing is made up for it.
   */
  role?: "constructor";
  /**
   * Q1: the JSX this function writes, as written (elements, fragments, components and their nesting; conditional and repeated parts marked by `via`). Shown only in the Focus Detail
   * card, on request. Never a node or an edge. At most JSX_OUTLINE_CAP items; `more` counts the rest.
   */
  jsxOutline?: { items: JsxOutlineItem[]; more?: number };
  /** Q5: the decorators written on this class or method, in source order (at most 8), as written. The relation they make (a call from the module's top level) is unchanged. */
  decorators?: DecoratorInfo[];
};

export type JsxOutlineItem = {
  kind: "component" | "element" | "fragment";
  /** As written: `Header`, `main`, `<>`, `React.Fragment`. */
  tag: string;
  /** Nesting level, 0 for a returned tree's root. */
  depth: number;
  line: number;
  column: number;
  /** What makes it conditional or repeated: `ok ?`, `a &&`, `items.map(…)`; outermost first, joined by ` > `. */
  via?: string;
};

export type DecoratorInfo = {
  /** The decorator expression's callee as written: `Log`, `Route`, `Reflect.metadata`. */
  name: string;
  /** `@Log()` / `@Route('/a')`: written as a call. `@Plain`: not. */
  call: boolean;
  /** The arguments as written, at most 4 (each clipped); `moreArgs` counts the rest. */
  args: string[];
  moreArgs?: number;
  /** 1-based start of the decorator expression (after the `@`), which is where a `calls` relation made by it records its site. */
  line: number;
  column: number;
};

export type GraphEdgeKind =
  | "calls"
  | "constructs"
  | "dataflow"
  | "updates"
  | "references";

/** How a JSX attribute value is written. */
export type JsxPropValueKind =
  | "string"
  | "number"
  | "boolean-shorthand"
  | "identifier"
  | "expression"
  | "jsx";

/** One explicit attribute of a JSX element: a named property of the props object, not a positional argument. */
export type JsxProp = {
  name: string;
  valueKind: JsxPropValueKind;
  valueText?: string;
  /** Whether React passes it to the component: `key` never; `ref` depends on the React version (19+: yes for function components). */
  delivered: "yes" | "no" | "react-version-dependent";
  /** How the component reads this prop name: a destructured name, `props.x`, `this.props.x`, `...rest`, or null. Not the final value: a spread may override it. */
  receivedAs: string | null;
};

/** `{...expr}` in a JSX element. Property names are listed only when `expr` is an object literal; otherwise null (unknown). */
export type JsxSpreadProp = { expression: string; names: string[] | null };

/** One use site of a component in JSX (several sites of the same component share one calls edge). */
export type JsxSite = {
  file: string;
  /** 1-based line and column of the element's start. */
  line: number;
  column: number;
  props: JsxProp[];
  spreads: JsxSpreadProp[];
  /** Nested content passed as `children` (number of child items), or null when there is none. */
  children: { count: number } | null;
  /** The component's props parameter as written (`props`, `{ text }`, `this.props`), or null. */
  propsParameter: string | null;
};

/** Where one occurrence of a relation is written (calls, constructs, dataflow): the 1-based position of the called name or the argument. */
export type EdgeSite = { file: string; line: number; column: number };

export type GraphEdge = {
  id: string;
  kind: GraphEdgeKind;
  /** P18-B, display graph only (never sent by the extension): an endpoint resolved from an external duplicate. */
  resolvedFrom?: { source?: string; target?: string };
  source: string;
  target: string;
  label?: string;
  /** Reference contexts actually observed; absence means unknown (legacy payload). */
  referenceContexts?: Array<"type" | "value" | "unknown">;
  /** JSX component use (calls with label "jsx"): the props passed at each use site. Analysis metadata only. */
  jsx?: { sites: JsxSite[] };
  /**
   * Call sites (COMP-S3): every distinct source position where this one relation occurs (calls, constructs, dataflow), sorted by file, line, column, without
   * duplicates. The edge and its id are unchanged however many sites it has. At most EDGE_SITE_CAP are listed; `siteCount` is the real number when it is larger.
   */
  sites?: EdgeSite[];
  siteCount?: number;
  /**
   * Q2, constructor calls (`new`, `super(...)`) whose constructor is declared in another file than the one analysed: where the constructor that receives the arguments is
   * declared (the implementation with a body, of the class that declares it: the base class's for an inherited constructor). The edge itself still ends at the class (an
   * external node when that file is not analysed). When the analysed constructor node is in the graph, the display graph ends the edge there
   * (`resolveExternalDuplicates`), exactly as a method is found by its declaration. Absent for every other relation and for a constructor in the same file (then the edge ends at it).
   */
  ctorTarget?: { file: string; pos: number };
  /**
   * Q4, `calls` edges: the sites (matched to `sites` by `line` and `column`) that are written inside an anonymous callback, with the call each callback is an argument of, outermost
   * first. `via` is the callee expression as written (`items.forEach`), `callback` the callback's header and a body marker (`item => { … }`). Listed only for such sites: a direct call has
   * no entry. Nothing about when, how often or whether the callback runs is stated. `sites` is unchanged; same cap.
   */
  callbackSites?: Array<{ line: number; column: number; chain: Array<{ via: string; callback: string }> }>;
};

/** The most call sites one edge lists (the rest are only counted in `siteCount`). */
export const EDGE_SITE_CAP = 50;

export type GraphPayload = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** Resolved cross-file uses of values without graph nodes; distinct file pairs, not imports. */
  fileValueUses?: Array<{ source: string; target: string }>;
};

export type GraphTraceEvent =
  | { type: "node"; node: GraphNode }
  | { type: "edge"; edge: GraphEdge };

export type RuntimeDebugVariablePreview = {
  scope: string;
  name: string;
  value: string;
  type?: string;
  evaluateName?: string;
  variablesReference?: number;
};

export type RuntimeDebugSessionInfo = {
  id: string;
  name: string;
  type: string;
};

export type RuntimeDebugFrame = {
  id: number;
  name: string;
  sourceName?: string;
  filePath?: string;
  line?: number;
  column?: number;
  endLine?: number;
  endColumn?: number;
};

/** One frame returned by a bounded DAP stackTrace request. `presentationHint` is retained so virtual/label frames are not treated as ordinary calls. */
export type RuntimeDebugStackFrame = RuntimeDebugFrame & {
  stackIndex: number;
  presentationHint?: string;
};

/** A point-in-time DAP stack snapshot; it is not an execution history or complete call trace. */
export type RuntimeDebugStackSnapshot = {
  sessionId: string;
  threadId: number;
  observedAt: string;
  frames: RuntimeDebugStackFrame[];
  totalFrames?: number;
  requestedFrameLimit: number;
  stopReason?: string;
  hitBreakpointIds?: number[];
  stopEventId?: number;
  /** null means the adapter omitted totalFrames and the request reached its cap. */
  truncated: boolean | null;
};

export type RuntimeDebugPayload = {
  state: "inactive" | "running" | "paused";
  session?: RuntimeDebugSessionInfo;
  reason?: string;
  threadId?: number;
  frame?: RuntimeDebugFrame | null;
  stack?: RuntimeDebugStackSnapshot;
  variables?: RuntimeDebugVariablePreview[];
  updatedAt: string;
};

export type UINoticeSeverity = "info" | "warning" | "error";
export type UINoticeScope = "toast" | "canvas" | "inspector";
export type UINotice = {
  id: string;
  requestId?: string;
  scope: UINoticeScope;
  severity: UINoticeSeverity;
  message: string;
  detail?: string;
  source?: string;
  /** P17-G.1d: diagnostic counts of a "typescript-diagnostics" notice (the canvas shows them as a compact summary). */
  counts?: { errors: number; warnings: number; other: number };
};

export type CodeDiagnosticSeverity = "error" | "warning" | "info";
export type CodeDiagnostic = {
  code: number;
  source: string;
  severity: CodeDiagnosticSeverity;
  message: string;
  filePath?: string;
  range?: {
    start: { line: number; character: number };
    end: { line: number; character: number };
  };
};

export type AnalyzerMeta =
  | {
      mode: "single";
    }
  | {
      mode: "workspace";
      rootFiles: number;
      usedTsconfig: boolean;
      projectRoot?: string;
    };

export type AnalysisRequestLane = "active" | "expand";
export type AnalysisRequestReason =
  | "manual"
  | "auto"
  | "select-file"
  | "trace"
  | "expand";

export type AnalysisRequestMeta = {
  lane: AnalysisRequestLane;
  reason: AnalysisRequestReason;
  requestId: string;
  generation: number;
  sequence: number;
  startedAt: string;
};

/** The canvas renderer: WebGL (primary since P17-C) unless the hidden setting chooses "reactflow" (legacy). */
export type CanvasRenderer = "reactflow" | "webgl";

export type ExtToWebviewMessage =
  /** The hidden setting cogic.experimental.renderer (P16); WebGL unless explicitly "reactflow" (P17-C). */
  | { type: "canvasRenderer"; payload: { renderer: CanvasRenderer } }
  /** The hidden setting cogic.experimental.dataflowMotion (P15-R1); safe when unset (P15-RC). */
  | { type: "dataflowMotion"; payload: { policy: DataflowMotionPolicy } }
  /** The setting cogic.experimental.semanticZoom (P17-A), already parsed: on unless explicitly false (0.1.0). */
  | { type: "semanticZoom"; payload: { enabled: boolean; policy?: "fixed" | "density" | "adaptive"; adaptiveParams?: unknown } }
  /** The setting cogic.experimental.edgeFocus (P17-E), already parsed: on unless explicitly false (0.1.0). */
  | { type: "edgeFocus"; payload: { enabled: boolean } }
  /** P18-C3A: hidden setting cogic.experimental.edgeRouting (canonical | hybrid) */
  | { type: "edgeRouting"; payload: { mode: EdgeRoutingMode } }
  | { type: "analysisLifecycle"; requestId: string; state: "running" | "completed" | "cancelled" | "failed" | "superseded"; sequence?: number }
  /** Sent after a setTraceState is applied, with the graph generation the extension is at then. */
  | { type: "traceStateApplied"; payload: { traceMode: boolean; generation: number; requestId?: string } }
  | {
      type: "hostState";
      payload: {
        currentHost: "sidebar" | "panel";
        sidebarLocation: "left" | "right";
      };
    }
  | {
      type: "analysisCacheState";
      payload: {
        enabled: boolean;
      };
    }
  | {
      type: "activeFile";
      payload: {
        uri: string;
        fileName: string;
        languageId: string;
        text: string;
        isUntitled: boolean;
      } | null;
    }
  | {
      type: "workspaceFiles";
      payload: {
        rootPath: string | null;
        rootName: string | null;
        files: Array<{
          path: string;
          label: string;
        }>;
      };
    }
  | {
      type: "selection";
      payload: {
        uri: string;
        selectionText: string;
        start: { line: number; character: number };
        end: { line: number; character: number };
      } | null;
    }
  | {
      type: "analysisResult";
      payload: {
        /** P24-C2: when the sources were actually analysed (a cache hit keeps the original time), for export provenance. */
        analyzedAt?: number;
        uri: string;
        fileName: string;
        languageId: string;
        stats: { chars: number; lines: number };
        imports: Array<{
          source: string;
          specifiers: string[];
          kind: "named" | "default" | "namespace" | "side-effect" | "unknown";
        }>;
        exports: Array<{
          name: string;
          kind:
            | "function"
            | "class"
            | "type"
            | "interface"
            | "const"
            | "unknown";
        }>;
        // V1/V2 both accepted (webview keeps backwards compatibility)
        calls: Array<AnalysisCallV1 | AnalysisCallV2>;
        diagnostics?: CodeDiagnostic[];

        graph?: GraphPayload;
        trace?: GraphTraceEvent[];

        meta?: AnalyzerMeta;
      } | null;
      request: AnalysisRequestMeta;
    }
  | {
      type: "uiNotice";
      payload: UINotice;
    }
  | {
      type: "exportProvenance";
      payload: import("./exportProvenance").ExportProvenanceReply;
    }
  | {
      type: "flowExportResult";
      payload:
        | {
            ok: true;
            filePath: string;
          }
        | {
            ok: false;
            canceled?: boolean;
            error?: string;
          };
    }
  | {
      type: "runtimeDebug";
      payload: RuntimeDebugPayload;
    }
  | {
      type: "runtimeObservation";
      payload: unknown;
    };
