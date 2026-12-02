import type { DataflowMotionPolicy } from "./dataflowMotion";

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
    }
  | {
      type: "requestPatchPreview";
      payload: {
        design: DesignGraph;
        options?: {
          workspaceRoot?: string | null;
        };
      };
    }
  | {
      type: "applyPatchPreview";
      payload: {
        requestId: string;
        selectedPatchIds?: string[];
        editedPatches?: Array<{
          patchId: string;
          content: string;
        }>;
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

export type GraphEdge = {
  id: string;
  kind: GraphEdgeKind;
  source: string;
  target: string;
  label?: string;
  /** JSX component use (calls with label "jsx"): the props passed at each use site. Analysis metadata only. */
  jsx?: { sites: JsxSite[] };
};

export type GraphPayload = {
  nodes: GraphNode[];
  edges: GraphEdge[];
};

export type DesignNodeKind =
  | "file"
  | "folder"
  | "function"
  | "class"
  | "interface"
  | "type";

export type DesignNode = {
  id: string;
  kind: DesignNodeKind;
  name: string;
  filePath?: string;
  parentId?: string;
  exported?: boolean;
  signature?: {
    params?: Array<{ name: string; type?: string; optional?: boolean }>;
    returnType?: string;
    typeParams?: string[];
  };
  members?: Array<
    | { kind: "method"; name: string; returnType?: string }
    | { kind: "field"; name: string; type?: string; readonly?: boolean }
  >;
  source?: "graph" | "imported-from-analysis" | "scaffold-lab";
};

export type DesignEdgeKind =
  | "contains"
  | "dependsOn"
  | "extends"
  | "implements";

export type DesignEdge = {
  id: string;
  kind: DesignEdgeKind;
  source: string;
  target: string;
  label?: string;
};

export type DesignGraph = {
  nodes: DesignNode[];
  edges: DesignEdge[];
};

export type PatchPreview = {
  id: string;
  filePath: string;
  kind: "create" | "update" | "mkdir";
  summary: string;
  diffText: string;
  editableContent?: string;
  warnings?: string[];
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

export type RuntimeDebugPayload = {
  state: "inactive" | "running" | "paused";
  session?: RuntimeDebugSessionInfo;
  reason?: string;
  threadId?: number;
  frame?: RuntimeDebugFrame | null;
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
  /** The hidden setting cogic.experimental.semanticZoom (P17-A); off unless set to true. */
  | { type: "semanticZoom"; payload: { enabled: boolean } }
  /** The hidden setting cogic.experimental.edgeFocus (P17-E); off unless set to true. */
  | { type: "edgeFocus"; payload: { enabled: boolean } }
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
      type: "patchPreviewResult";
      payload: {
        requestId: string;
        ok: boolean;
        patches?: PatchPreview[];
        warnings?: string[];
        error?: string;
      };
    }
  | {
      type: "patchApplyResult";
      payload: {
        requestId: string;
        ok: boolean;
        appliedFiles?: string[];
        error?: string;
      };
    };
