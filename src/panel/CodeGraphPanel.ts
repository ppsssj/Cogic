import * as vscode from "vscode";
import * as path from "path";
import * as crypto from "crypto";
import { getWebviewHtml } from "../webview/html";
import {
  AnalysisCancelledError,
  throwIfAnalysisCancelled,
  analyzeWorkspaceDepth,
  clearAnalyzerCaches,
  guessLanguageId,
  invalidateAnalyzerFileCaches,
  normalizeComparablePath,
  pruneGraphToFile,
  type DepthAnalysisResult,
} from "../analyzer";
import type {
  AnalysisRequestMeta,
  AnalysisRequestReason,
  ExtToWebviewMessage,
  GraphPayload,
  GraphTraceEvent,
  TraceScope,
  UINotice,
  WebviewToExtMessage,
} from "../shared/protocol";
import {
  dumpPanelDebugBuffer,
  pushPanelDebugEvent,
} from "./debugLog";
import { RuntimeDebugBridge } from "./runtimeDebug";
import { RuntimeObservationLifecycle } from "../runtime/runtimeObservationLifecycle";
import { activationFingerprint, shouldAutoAnalyzeEditorChange, shouldRetainPendingChange, shouldSuppressActivationAnalysis, shouldSuppressPendingSelectionActivation, shouldSuppressDeliveredActivation } from "./workflowPolicy";
import { pipelineProfile, pipelineProfileEnabled } from "./pipelineProfile";
import { SelectionOrder } from "./selectionOrder";
import { DATAFLOW_MOTION_SETTING, parseDataflowMotionPolicy } from "../shared/dataflowMotion";
import { parseSemanticZoomEnabled, parseSemanticZoomPolicy, SEMANTIC_ZOOM_POLICY_SETTING, SEMANTIC_ZOOM_SETTING } from "../shared/semanticZoom";
import { EDGE_FOCUS_SETTING, parseEdgeFocusEnabled } from "../shared/edgeFocus";
import { parseCanvasRenderer } from "../shared/canvasRenderer";
import { EDGE_ROUTING_SETTING, parseEdgeRoutingMode } from "../shared/routeRefiner";
import { GitTracker, collectExportProvenance } from "./exportProvenanceHost";
import { changedDependency, DependencyRecorder, type DependencyStamp } from "../analyzer/dependencyRecorder";

type AnalysisCacheEntry = {
  result: DepthAnalysisResult;
  lastAccessedAt: number;
  analyzedAt: number;
  /** The disk answers the result was built from; checked before it is served again. */
  dependencies: DependencyStamp;
};

const MAX_ANALYSIS_RESULT_CACHE_ENTRIES = 40;
const CONFIG_SECTION = "cogic";
const ANALYSIS_CACHE_ENABLED_SETTING = "analysisCache.enabled";
const ANALYSIS_CACHE_STATE_KEY = "cogic.analysisCache.enabled";

function getGraphCounts(payload?: { nodes: unknown[]; edges: unknown[] }) {
  return {
    graphNodes: payload?.nodes.length ?? 0,
    graphEdges: payload?.edges.length ?? 0,
  };
}

function normalizeDirectoryPath(filePath: string) {
  return normalizeComparablePath(path.dirname(filePath));
}

function hashText(value: string) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function cloneAnalysisResult(result: DepthAnalysisResult): DepthAnalysisResult {
  return JSON.parse(JSON.stringify(result)) as DepthAnalysisResult;
}

function getDefaultAnalysisCacheEnabled() {
  return vscode.workspace
    .getConfiguration(CONFIG_SECTION)
    .get<boolean>(ANALYSIS_CACHE_ENABLED_SETTING, true);
}

/**
 * Not declared in package.json on purpose: an experimental key, absent from the Settings UI. With
 * nothing set the policy is safe (static dashes); "legacy" brings the moving dashes back (P15-RC).
 */
function getDataflowMotionPolicy() {
  return parseDataflowMotionPolicy(
    vscode.workspace.getConfiguration(CONFIG_SECTION).get<unknown>(DATAFLOW_MOTION_SETTING),
  );
}

/** Hidden key (P16): since P17-C WebGL is primary; only an explicit "reactflow" selects the legacy renderer. */
const CANVAS_RENDERER_SETTING = "experimental.renderer";

function getCanvasRenderer(): "reactflow" | "webgl" {
  return parseCanvasRenderer(vscode.workspace.getConfiguration(CONFIG_SECTION).get<unknown>(CANVAS_RENDERER_SETTING));
}

/** cogic.experimental.semanticZoom (P17-A): Semantic Zoom is on unless the setting is explicitly false (0.1.0). */
function getSemanticZoomEnabled() {
  return parseSemanticZoomEnabled(vscode.workspace.getConfiguration(CONFIG_SECTION).get<unknown>(SEMANTIC_ZOOM_SETTING));
}

/**
 * cogic.experimental.edgeRouting (P18-C3A): not declared in package.json on purpose (hidden, for review). Unset or
 * anything else: "canonical", the P18-C1 routes. "hybrid": P18-C3A selective obstacle-aware routing; "refined":
 * P18-C3A2 (simplification, crossing guard G2, validated channel nudging). See routeRefiner.ts.
 */
function getEdgeRoutingMode() {
  return parseEdgeRoutingMode(vscode.workspace.getConfiguration(CONFIG_SECTION).get<unknown>(EDGE_ROUTING_SETTING));
}

/** cogic.experimental.edgeFocus (P17-E): Edge Focus is on unless the setting is explicitly false (0.1.0). */
function getEdgeFocusEnabled() {
  return parseEdgeFocusEnabled(vscode.workspace.getConfiguration(CONFIG_SECTION).get<unknown>(EDGE_FOCUS_SETTING));
}

function clampGraphDepth(depth: number | undefined) {
  if (!Number.isFinite(depth)) {return 0;}
  return Math.max(0, Math.min(3, Math.round(depth ?? 0)));
}

function pruneTraceToGraph(
  trace: GraphTraceEvent[] | undefined,
  graph: GraphPayload | undefined,
) {
  if (!trace || !graph) {
    return trace;
  }

  const keptNodeIds = new Set(graph.nodes.map((node) => node.id));

  return trace.filter((event) => {
    if (event.type === "node") {
      return keptNodeIds.has(event.node.id);
    }
    return keptNodeIds.has(event.edge.source) && keptNodeIds.has(event.edge.target);
  });
}

function summarizeInboundMessage(msg: WebviewToExtMessage) {
  if (msg.type === "requestHostState") {
    return {};
  }
  if (msg.type === "requestAnalysisCacheState") {
    return {};
  }
  if (msg.type === "switchHost") {
    return {
      target: msg.payload.target,
    };
  }
  if (msg.type === "setTraceState") {
    return {
      traceMode: msg.payload.traceMode,
      traceScope: msg.payload.traceScope ?? null,
    };
  }
  if (msg.type === "debugEvent") {
    return {
      event: msg.payload.event,
      recentCount: msg.payload.recent?.length ?? 0,
    };
  }
  if (msg.type === "openLocation") {
    return {
      filePath: msg.payload.filePath,
      preserveFocus: msg.payload.preserveFocus ?? false,
      startLine: msg.payload.range?.start.line ?? null,
    };
  }
  if (msg.type === "expandNode") {
    return {
      filePath: msg.payload.filePath,
      generation: msg.payload.generation ?? null,
    };
  }
  if (msg.type === "selectWorkspaceFile") {
    return {
      filePath: msg.payload.filePath,
      graphDepth: msg.payload.graphDepth ?? null,
      traceScope: msg.payload.traceScope ?? null,
    };
  }
  if (msg.type === "setGraphRoot") {
    return {
      rootKind: msg.payload.root?.kind ?? null,
      path: msg.payload.root?.path ?? null,
    };
  }
  if (msg.type === "analyzeActiveFile") {
    return {
      traceMode: msg.payload?.traceMode ?? false,
      graphDepth: msg.payload?.graphDepth ?? null,
      traceScope: msg.payload?.traceScope ?? null,
    };
  }
  if (msg.type === "setGraphDepth") {
    return {
      graphDepth: msg.payload.graphDepth,
    };
  }
  if (msg.type === "setAnalysisCacheEnabled") {
    return {
      enabled: msg.payload.enabled,
    };
  }
  return {};
}

type HostKind = "panel" | "sidebar";
type SidebarLocation = "left" | "right";

export class CodeGraphPanel {
  private static currentPanel: vscode.WebviewPanel | undefined;
  private static currentSidebarView: vscode.WebviewView | undefined;
  private lastTextEditor: vscode.TextEditor | undefined;
  private lastSelection: vscode.Selection | undefined;
  private analysisTimer: NodeJS.Timeout | undefined;
  private readonly selectionOrder = new SelectionOrder();
  private readonly gitTracker = new GitTracker();
  private pendingSelectionId: string | undefined;
  private pendingSelectionFile: string | undefined;
  private showingSelectionFile: string | undefined;
  private analysisCacheEpoch = 0;
  /** Real analysis time per returned result object (a cache hit keeps the time of the run that produced it). */
  private readonly analysisTimes = new WeakMap<object, number>();
  private graphRootEpoch = 0;
  /** Set as soon as the host closes this instance; a closed panel takes no new work and posts nothing. */
  private disposed = false;
  private deliveredActivation: { key: string; requestId: string } | undefined;
  private activeRequestId: string | undefined;
  private explicitAnalysis: { sequence: number; fileName: string; requestId: string } | undefined;
  private debugEpoch = 0;
  private readonly suppressedAutoAnalysisUris = new Map<string, number>();
  private graphRoot:
    | {
        kind: "file" | "folder";
        path: string;
      }
    | null = null;
  private traceModeActive = false;
  private traceScope: TraceScope = "single-file";
  private traceAnchorFilePath: string | null = null;
  private analysisGeneration = 0;
  private analysisSequence = 0;
  private latestActiveAnalysisSequence = 0;
  private traceHighlightTimer: NodeJS.Timeout | undefined;
  private runtimeDebugBridge: RuntimeDebugBridge | undefined;
  private runtimeObservation: RuntimeObservationLifecycle | undefined;
  private readonly traceHighlightDecoration =
    vscode.window.createTextEditorDecorationType({
      backgroundColor: "rgba(56, 189, 248, 0.14)",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "rgba(56, 189, 248, 0.55)",
      overviewRulerColor: "rgba(56, 189, 248, 0.85)",
      overviewRulerLane: vscode.OverviewRulerLane.Right,
      rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
    });

  // cache workspace file list (ts/js)
  private cachedFilePaths: string[] = [];
  private cachedAt = 0;
  private readonly analysisResultCache = new Map<string, AnalysisCacheEntry>();
  private graphDepth = 0;

  private constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly panel: vscode.WebviewPanel | vscode.WebviewView,
    private readonly hostKind: HostKind,
  ) {}

  private static getInitialPanelColumn(): vscode.ViewColumn {
    const activeColumn = vscode.window.activeTextEditor?.viewColumn;
    if (activeColumn !== undefined) {
      return vscode.ViewColumn.Beside;
    }
    return vscode.ViewColumn.Beside;
  }

  static open(context: vscode.ExtensionContext) {
    if (CodeGraphPanel.currentPanel) {
      CodeGraphPanel.currentPanel.reveal(
        CodeGraphPanel.currentPanel.viewColumn ?? CodeGraphPanel.getInitialPanelColumn(),
        false,
      );
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      "codegraph",
      "Cogic",
      CodeGraphPanel.getInitialPanelColumn(),
      {
        enableScripts: true,
        localResourceRoots: [
          vscode.Uri.file(path.join(context.extensionPath, "media", "webview")),
        ],
      },
    );
    panel.iconPath = {
      light: vscode.Uri.joinPath(context.extensionUri, "assets", "logo.svg"),
      dark: vscode.Uri.joinPath(context.extensionUri, "assets", "logo2.svg"),
    };
    CodeGraphPanel.currentPanel = panel;

    panel.onDidDispose(() => {
      if (CodeGraphPanel.currentPanel === panel) {
        CodeGraphPanel.currentPanel = undefined;
      }
    });

    const inst = new CodeGraphPanel(context, panel, "panel");
    inst.init();
  }

  static resolveView(
    context: vscode.ExtensionContext,
    view: vscode.WebviewView,
  ) {
    CodeGraphPanel.currentSidebarView = view;
    view.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.file(path.join(context.extensionPath, "media", "webview")),
      ],
    };

    view.onDidDispose(() => {
      if (CodeGraphPanel.currentSidebarView === view) {
        CodeGraphPanel.currentSidebarView = undefined;
      }
    });

    const inst = new CodeGraphPanel(context, view, "sidebar");
    inst.init();
  }

  static async revealSidebar() {
    if (CodeGraphPanel.currentSidebarView) {
      CodeGraphPanel.currentSidebarView.show(false);
      return;
    }

    try {
      await vscode.commands.executeCommand("codegraph.sidebar.focus");
    } catch {
      await vscode.commands.executeCommand("workbench.view.extension.codegraph");
    }
  }

  private post(message: ExtToWebviewMessage): Thenable<boolean> {
    // `panel.webview` itself must not be touched after disposal.
    return this.disposed ? Promise.resolve(false) : this.panel.webview.postMessage(message);
  }

  /** Cooperative cancellation: pending analyses and selections observe the new values at their next check. */
  private cancelOutstandingWork() {
    this.disposed = true;
    this.latestActiveAnalysisSequence = ++this.analysisSequence;
    ++this.analysisGeneration;
    this.selectionOrder.next();
    this.pendingSelectionId = undefined;
    this.pendingSelectionFile = undefined;
  }

  private init() {
    this.panel.webview.html = getWebviewHtml(this.context, this.panel.webview);
    this.postHostState();
    this.runtimeDebugBridge = new RuntimeDebugBridge((payload) => {
      this.post({
        type: "runtimeDebug",
        payload,
      } satisfies ExtToWebviewMessage);
    });
    this.runtimeObservation = new RuntimeObservationLifecycle(this.runtimeDebugBridge);
    this.runtimeObservation.onDidChangeState((payload) => {
      void this.post({ type: "runtimeObservation", payload } satisfies ExtToWebviewMessage);
    });

    this.lastTextEditor = vscode.window.activeTextEditor;
    this.lastSelection = vscode.window.activeTextEditor?.selection;

    this.panel.webview.onDidReceiveMessage(
      async (msg: WebviewToExtMessage) => {
        if (this.disposed) {return;}
        try {
          pushPanelDebugEvent("panel.message.received", {
            type: msg.type,
            ...summarizeInboundMessage(msg),
          });
          if (msg.type === "requestActiveFile") {
            return this.postActiveFile();
          }
          if (msg.type === "requestWorkspaceFiles") {
            return await this.postWorkspaceFiles();
          }
          if (msg.type === "requestSelection") {
            return this.postSelection();
          }
          if (msg.type === "requestHostState") {
            return this.postHostState();
          }
          if (msg.type === "requestAnalysisCacheState") {
            this.postDataflowMotion();
            this.postCanvasRenderer();
            this.postSemanticZoom();
            this.postEdgeFocus();
            this.postEdgeRouting();
            return this.postAnalysisCacheState();
          }
          if (msg.type === "switchHost") {
            return await this.switchHost(
              msg.payload.target,
              msg.payload.sidebarLocation,
            );
          }
          if (msg.type === "setTraceState") {
            this.traceModeActive = msg.payload.traceMode;
            this.traceScope = msg.payload.traceScope ?? "single-file";
            if (!this.traceModeActive) {
              this.traceAnchorFilePath = null;
            }
            // Lets the webview check that a graph restored after a trace still has the current
            // generation (any analysis started in the meantime moved it on).
            this.post({
              type: "traceStateApplied",
              payload: {
                traceMode: this.traceModeActive,
                generation: this.analysisGeneration,
                requestId: msg.payload.requestId,
              },
            } satisfies ExtToWebviewMessage);
            return;
          }
          if (msg.type === "analyzeActiveFile") {
            this.selectionOrder.next();
            if (msg.payload?.graphDepth !== undefined) {
              this.graphDepth = clampGraphDepth(msg.payload.graphDepth);
            }
            this.traceModeActive = Boolean(msg.payload?.traceMode);
            this.traceScope = msg.payload?.traceScope ?? "single-file";
            if (!this.traceModeActive) {
              this.traceAnchorFilePath = null;
            } else if (this.traceScope === "current-depth") {
              this.traceAnchorFilePath = this.getEditor()?.document.fileName ?? this.traceAnchorFilePath;
            } else {
              this.traceAnchorFilePath = null;
            }
            return await this.postAnalysis(
              Boolean(msg.payload?.traceMode),
              msg.payload?.traceMode ? "trace" : "manual",
              msg.payload?.traceScope,
              msg.payload?.profileRequestId,
            ); // workspace-aware
          }
          if (msg.type === "analyzeWorkspace") {
            this.selectionOrder.next();
            if (msg.payload?.graphDepth !== undefined) {
              this.graphDepth = clampGraphDepth(msg.payload.graphDepth);
            }
            return await this.postAnalysis(false, "manual", undefined, msg.payload?.profileRequestId); // explicit
          }
          if (msg.type === "selectWorkspaceFile") {
            const selectionRevision = this.selectionOrder.next();
            this.pendingSelectionId = msg.payload.profileRequestId;
            this.pendingSelectionFile = normalizeComparablePath(msg.payload.filePath);
            // Invalidate in-flight work when the user chooses a file, before async open/show.
            this.latestActiveAnalysisSequence = ++this.analysisSequence;
            ++this.analysisGeneration;
            if (msg.payload.profileRequestId) {
              this.postAnalysisLifecycle(msg.payload.profileRequestId, "running", this.latestActiveAnalysisSequence);
            }
            if (msg.payload.graphDepth !== undefined) {
              this.graphDepth = clampGraphDepth(msg.payload.graphDepth);
            }
            this.traceModeActive = Boolean(msg.payload.traceMode);
            this.traceScope = msg.payload.traceScope ?? "single-file";
            if (!this.traceModeActive) {
              this.traceAnchorFilePath = null;
            } else if (this.traceScope === "current-depth") {
              this.traceAnchorFilePath = msg.payload.filePath;
            } else {
              this.traceAnchorFilePath = null;
            }
            try {
              return await this.selectWorkspaceFile(
                msg.payload.filePath,
                Boolean(msg.payload.traceMode),
                msg.payload.traceScope,
                msg.payload.profileRequestId,
                selectionRevision,
              );
            } finally {
              if (this.pendingSelectionId === msg.payload.profileRequestId) {this.pendingSelectionId = undefined; this.pendingSelectionFile = undefined;}
            }
          }
          if (msg.type === "setGraphRoot") {
            this.runtimeObservation?.invalidate("graph-root-changed");
            this.graphRootEpoch++;
            this.deliveredActivation = undefined;
            this.graphRoot = msg.payload.root;
            return;
          }
          if (msg.type === "setGraphDepth") {
            this.runtimeObservation?.invalidate("graph-depth-changed");
            this.graphDepth = clampGraphDepth(msg.payload.graphDepth);
            return;
          }
          if (msg.type === "startRuntimeObservation") {
            return await this.runtimeObservation?.start(msg.payload);
          }
          if (msg.type === "cancelRuntimeObservation") {
            this.runtimeObservation?.cancel(msg.payload?.reason ?? "graph-debugger-mode-ended");
            return;
          }
          if (msg.type === "stepRuntimeObservation") {
            return await this.runtimeObservation?.stepInOnce();
          }
          if (msg.type === "cancelAnalysis") {
            if (this.pendingSelectionId === msg.payload.requestId) {
              this.selectionOrder.next();
              this.pendingSelectionId = undefined;
              this.pendingSelectionFile = undefined;
            }
            if (this.activeRequestId === msg.payload.requestId) {
              this.latestActiveAnalysisSequence = ++this.analysisSequence;
              ++this.analysisGeneration;
            }
            this.postAnalysisLifecycle(msg.payload.requestId, "cancelled");
            return;
          }
          if (msg.type === "setAnalysisCacheEnabled") {
            return await this.setAnalysisCacheEnabled(msg.payload.enabled);
          }
          if (msg.type === "debugEvent") {
            return this.handleForwardedWebviewDebug(msg.payload);
          }
          if (msg.type === "expandNode") {
            return await this.postAnalysisForFile(
              msg.payload.filePath,
              msg.payload.generation,
              msg.payload.profileRequestId,
            );
          }
          if (msg.type === "saveExportFile") {
            return await this.saveExportFile(msg.payload);
          }
          if (msg.type === "requestExportProvenance") {
            const reply = await collectExportProvenance(this.gitTracker, msg.payload.requestId, msg.payload.files, msg.payload.analysisAt);
            await this.post({ type: "exportProvenance", payload: reply } satisfies ExtToWebviewMessage);
            return;
          }
          if (msg.type === "openLocation") {
            return await this.openLocation(msg.payload);
          }
        } catch (e) {
          const requestId = "payload" in msg && msg.payload && "profileRequestId" in msg.payload ? msg.payload.profileRequestId : undefined;
          if (typeof requestId === "string") {this.postAnalysisLifecycle(requestId, "failed");}
          this.handleRequestError(msg.type, e, typeof requestId === "string" ? requestId : undefined);
        }
      },
      undefined,
      this.context.subscriptions,
    );

    // initial push
    this.postActiveFile();
    void this.postWorkspaceFiles();
    this.postSelection();
    this.postAnalysisCacheState();
    this.postDataflowMotion();
    this.postCanvasRenderer();
    this.postSemanticZoom();
    this.postEdgeFocus();
    this.postEdgeRouting();
    const runtimePayload = this.runtimeDebugBridge?.getLastPayload();
    if (runtimePayload) {
      this.post({
        type: "runtimeDebug",
        payload: runtimePayload,
      } satisfies ExtToWebviewMessage);
    }

    // ---- auto-analysis for active file changes (debounced) ----
    let pendingAnalysisOrigin: "activation" | "change" | undefined;
    const scheduleAnalysis = (delayMs: number, origin: "activation" | "change" = "change") => {
      if (this.analysisTimer && shouldRetainPendingChange(origin, pendingAnalysisOrigin)) {
        return;
      }
      if (this.analysisTimer) {
        clearTimeout(this.analysisTimer);
      }
      pendingAnalysisOrigin = origin;
      this.analysisTimer = setTimeout(
        () => {
          this.analysisTimer = undefined;
          pendingAnalysisOrigin = undefined;
          if (vscode.debug.activeDebugSession) {
            return;
          }
          if (shouldSuppressPendingSelectionActivation(origin, this.pendingSelectionFile, this.getEditor() ? normalizeComparablePath(this.getEditor()!.document.fileName) : undefined, this.showingSelectionFile)) {
            pipelineProfile("request.suppressed", this.pendingSelectionId ?? "selection-pending", { reason: "selection-pending", origin });
            return;
          }
          if (shouldSuppressActivationAnalysis(origin, this.explicitAnalysis, this.latestActiveAnalysisSequence, this.getEditor()?.document.fileName)) {
            pipelineProfile("request.suppressed", this.explicitAnalysis!.requestId, { reason: "explicit-analysis-active", origin });
            return;
          }
          const activeDoc = origin === "activation" ? this.getEditor()?.document : undefined;
          const activationKey = activeDoc ? this.getActivationKey(activeDoc, this.traceModeActive, this.traceScope) : undefined;
          if (shouldSuppressDeliveredActivation(origin, activationKey, this.deliveredActivation?.key)) {
            pipelineProfile("request.suppressed", this.deliveredActivation!.requestId, { reason: "unchanged-delivered-result", origin });
            return;
          }
          void this.postAnalysis(
            this.traceModeActive,
            this.traceModeActive ? "trace" : "auto",
            this.traceScope,
          ).catch((e) => {
            this.postNotice(
              "canvas",
              "warning",
              "Auto-analysis failed",
              getErrorMessage(e),
              "auto-analysis",
            );
          });
        },
        Math.max(0, delayMs),
      );
    };

    const subActive = vscode.window.onDidChangeActiveTextEditor((editor) => {
      pushPanelDebugEvent("editor.active.changed", {
        hasEditor: Boolean(editor),
        filePath: editor?.document.fileName ?? null,
      });

      if (editor) {
        this.lastTextEditor = editor;
        this.lastSelection = editor.selection;
      }
      this.postActiveFile();
      void this.postWorkspaceFiles();

      // Webview/panel focus transitions can temporarily leave VS Code without an
      // active text editor. Treat that as a focus change, not as a new analysis trigger.
      if (!editor) {
        pushPanelDebugEvent("analysis.auto.skipped.no-active-editor", {});
        return;
      }

      if (this.consumeSuppressedAutoAnalysis(editor.document.uri.toString())) {
        pushPanelDebugEvent("analysis.auto.suppressed", {
          filePath: editor.document.fileName,
        });
        return;
      }

      if (!shouldAutoAnalyzeEditorChange(Boolean(vscode.debug.activeDebugSession), this.matchesGraphRoot(editor.document.fileName))) {
        pushPanelDebugEvent("analysis.auto.skipped.graph-root-lock", {
          filePath: editor.document.fileName,
          graphRoot: this.graphRoot,
        });
        return;
      }

      pushPanelDebugEvent("analysis.auto.scheduled.from-active-editor", {
        filePath: editor.document.fileName,
      });
      scheduleAnalysis(0, "activation");
    });

    const subChange = vscode.workspace.onDidChangeTextDocument((e) => {
      this.invalidateCachesForFiles("document-change", [e.document.fileName]);

      const active =
        this.lastTextEditor?.document ??
        vscode.window.activeTextEditor?.document;
      if (!active) {
        return;
      }
      if (e.document.uri.toString() !== active.uri.toString()) {
        return;
      }

      if (!this.matchesGraphRoot(active.fileName)) {
        pushPanelDebugEvent("analysis.auto.skipped.document-change.graph-root-lock", {
          filePath: active.fileName,
          graphRoot: this.graphRoot,
        });
        this.postActiveFile();
        return;
      }

      this.postActiveFile();
      scheduleAnalysis(350);
    });

    const subSave = vscode.workspace.onDidSaveTextDocument((doc) => {
      this.invalidateCachesForFiles("document-save", [doc.fileName]);

      const active =
        this.lastTextEditor?.document ??
        vscode.window.activeTextEditor?.document;
      if (!active) {
        return;
      }
      if (doc.uri.toString() !== active.uri.toString()) {
        return;
      }

      if (!this.matchesGraphRoot(active.fileName)) {
        pushPanelDebugEvent("analysis.auto.skipped.save.graph-root-lock", {
          filePath: active.fileName,
          graphRoot: this.graphRoot,
        });
        return;
      }

      scheduleAnalysis(0);
    });

    const subDebugStart = vscode.debug.onDidStartDebugSession(() => {
      this.debugEpoch++;
      this.selectionOrder.next();
      if (this.pendingSelectionId) {
        this.postAnalysisLifecycle(this.pendingSelectionId, "cancelled");
        this.pendingSelectionId = undefined;
        this.pendingSelectionFile = undefined;
      }
      if (this.analysisTimer) {
        clearTimeout(this.analysisTimer);
        this.analysisTimer = undefined;
        pendingAnalysisOrigin = undefined;
      }
    });

    const subSelection = vscode.window.onDidChangeTextEditorSelection((e) => {
      this.lastTextEditor = e.textEditor;
      this.lastSelection = e.selections?.[0];
      this.postSelection();
    });

    const subConfig = vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration(`${CONFIG_SECTION}.${DATAFLOW_MOTION_SETTING}`)) {
        this.postDataflowMotion();
      }
      if (e.affectsConfiguration(`${CONFIG_SECTION}.${CANVAS_RENDERER_SETTING}`)) {
        this.postCanvasRenderer();
      }
      if (e.affectsConfiguration(`${CONFIG_SECTION}.${SEMANTIC_ZOOM_SETTING}`) || e.affectsConfiguration(`${CONFIG_SECTION}.${SEMANTIC_ZOOM_POLICY_SETTING}`) || e.affectsConfiguration(`${CONFIG_SECTION}.experimental.adaptiveParams`)) {
        this.postSemanticZoom();
      }
      if (e.affectsConfiguration(`${CONFIG_SECTION}.${EDGE_FOCUS_SETTING}`)) {
        this.postEdgeFocus();
      }
      if (e.affectsConfiguration(`${CONFIG_SECTION}.${EDGE_ROUTING_SETTING}`)) {
        this.postEdgeRouting();
      }
      if (!e.affectsConfiguration("cogic.analysisCache.enabled")) {
        return;
      }

      this.invalidateCachesForFiles("analysis-cache-setting-change");
      pushPanelDebugEvent("analysis.cache.setting.changed", {
        enabled: this.isAnalysisCacheEnabled(),
      });
      this.postAnalysisCacheState();
    });

    // invalidate cache when files change (coarse)
    const subFs = vscode.workspace.onDidCreateFiles((e) =>
      this.invalidateAndPostWorkspaceFiles("files-created", e.files.map((uri) => uri.fsPath)),
    );
    const subFs2 = vscode.workspace.onDidDeleteFiles((e) =>
      this.invalidateAndPostWorkspaceFiles("files-deleted", e.files.map((uri) => uri.fsPath)),
    );
    const subFs3 = vscode.workspace.onDidRenameFiles((e) =>
      this.invalidateAndPostWorkspaceFiles(
        "files-renamed",
        e.files.flatMap((file) => [file.oldUri.fsPath, file.newUri.fsPath]),
      ),
    );
    const sourceFileWatcher = vscode.workspace.createFileSystemWatcher(
      "**/*.{ts,tsx,js,jsx}",
    );
    const tsconfigWatcher = vscode.workspace.createFileSystemWatcher(
      "**/tsconfig*.json",
    );
    const subWatcherChange = sourceFileWatcher.onDidChange((uri) =>
      this.invalidateCachesForFiles("filesystem-change", [uri.fsPath]),
    );
    const subWatcherCreate = sourceFileWatcher.onDidCreate((uri) =>
      this.invalidateAndPostWorkspaceFiles("filesystem-create", [uri.fsPath]),
    );
    const subWatcherDelete = sourceFileWatcher.onDidDelete((uri) =>
      this.invalidateAndPostWorkspaceFiles("filesystem-delete", [uri.fsPath]),
    );
    const subTsconfigChange = tsconfigWatcher.onDidChange((uri) =>
      this.invalidateCachesForFiles("tsconfig-change", [uri.fsPath]),
    );
    const subTsconfigCreate = tsconfigWatcher.onDidCreate((uri) =>
      this.invalidateCachesForFiles("tsconfig-create", [uri.fsPath]),
    );
    const subTsconfigDelete = tsconfigWatcher.onDidDelete((uri) =>
      this.invalidateCachesForFiles("tsconfig-delete", [uri.fsPath]),
    );

    // P24-B5: start watching HEAD / working-tree changes now, so an export can tell whether the source changed after the analysis.
    void this.gitTracker.getApi();
    this.panel.onDidDispose(() => {
      // First, so that the cleanups below cannot post to or be restarted by the closed panel.
      this.cancelOutstandingWork();
      this.gitTracker.dispose();
      subActive.dispose();
      subDebugStart.dispose();
      subChange.dispose();
      subSave.dispose();
      subSelection.dispose();
      subFs.dispose();
      subFs2.dispose();
      subFs3.dispose();
      subConfig.dispose();
      subWatcherChange.dispose();
      subWatcherCreate.dispose();
      subWatcherDelete.dispose();
      subTsconfigChange.dispose();
      subTsconfigCreate.dispose();
      subTsconfigDelete.dispose();
      sourceFileWatcher.dispose();
      tsconfigWatcher.dispose();
      if (this.analysisTimer) {
        clearTimeout(this.analysisTimer);
      }
      if (this.traceHighlightTimer) {
        clearTimeout(this.traceHighlightTimer);
      }
      this.runtimeObservation?.dispose();
      this.runtimeObservation = undefined;
      this.runtimeDebugBridge?.dispose();
      this.runtimeDebugBridge = undefined;
      this.traceHighlightDecoration.dispose();
    });
  }

  private postHostState() {
    const payload: Extract<
      ExtToWebviewMessage,
      { type: "hostState" }
    >["payload"] =
      this.hostKind === "sidebar"
        ? {
            currentHost: "sidebar",
            sidebarLocation: this.getSidebarLocation(),
          }
        : {
            currentHost: "panel",
            sidebarLocation: this.getSidebarLocation(),
          };

    this.post({
      type: "hostState",
      payload,
    } satisfies ExtToWebviewMessage);
  }

  private postCanvasRenderer() {
    this.post({
      type: "canvasRenderer",
      payload: { renderer: getCanvasRenderer() },
    } satisfies ExtToWebviewMessage);
  }

  private postEdgeRouting() {
    this.post({ type: "edgeRouting", payload: { mode: getEdgeRoutingMode() } } satisfies ExtToWebviewMessage);
  }

  private postEdgeFocus() {
    this.post({
      type: "edgeFocus",
      payload: { enabled: getEdgeFocusEnabled() },
    } satisfies ExtToWebviewMessage);
  }

  private postSemanticZoom() {
    this.post({
      type: "semanticZoom",
      payload: {
        enabled: getSemanticZoomEnabled(),
        policy: parseSemanticZoomPolicy(vscode.workspace.getConfiguration(CONFIG_SECTION).get<unknown>(SEMANTIC_ZOOM_POLICY_SETTING)),
        // Hidden, undeclared setting for comparing parameter candidates with the author (B7); absent = defaults.
        adaptiveParams: vscode.workspace.getConfiguration(CONFIG_SECTION).get<unknown>("experimental.adaptiveParams"),
      },
    } satisfies ExtToWebviewMessage);
  }

  private postDataflowMotion() {
    this.post({
      type: "dataflowMotion",
      payload: { policy: getDataflowMotionPolicy() },
    } satisfies ExtToWebviewMessage);
  }

  private postAnalysisCacheState() {
    this.post({
      type: "analysisCacheState",
      payload: {
        enabled: this.isAnalysisCacheEnabled(),
      },
    } satisfies ExtToWebviewMessage);
  }

  private isAnalysisCacheEnabled() {
    return (
      this.context.workspaceState.get<boolean>(ANALYSIS_CACHE_STATE_KEY) ??
      getDefaultAnalysisCacheEnabled()
    );
  }

  private async setAnalysisCacheEnabled(enabled: boolean) {
    const current = this.isAnalysisCacheEnabled();
    await this.context.workspaceState.update(ANALYSIS_CACHE_STATE_KEY, enabled);

    if (current === enabled) {
      this.postAnalysisCacheState();
      return;
    }

    this.invalidateCachesForFiles("analysis-cache-setting-update");
    pushPanelDebugEvent("analysis.cache.setting.updated", { enabled });
    this.postAnalysisCacheState();
  }

  private async switchHost(target: HostKind, sidebarLocation?: SidebarLocation) {
    if (target === this.hostKind) {
      if (target === "sidebar" && sidebarLocation) {
        await this.setSidebarLocation(sidebarLocation);
      }
      this.postHostState();
      return;
    }

    if (target === "panel") {
      CodeGraphPanel.open(this.context);
      if (this.hostKind === "sidebar") {
        await vscode.commands.executeCommand("workbench.action.toggleSidebarVisibility");
      }
      return;
    }

    if (sidebarLocation) {
      await this.setSidebarLocation(sidebarLocation);
    }
    await CodeGraphPanel.revealSidebar();
    if (this.hostKind === "panel" && "dispose" in this.panel) {
      this.panel.dispose();
    }
  }

  private getSidebarLocation(): SidebarLocation {
    const configured = vscode.workspace
      .getConfiguration("workbench")
      .get<string>("sideBar.location");
    return configured === "right" ? "right" : "left";
  }

  private async setSidebarLocation(location: SidebarLocation) {
    if (this.getSidebarLocation() === location) {
      return;
    }

    await vscode.commands.executeCommand("workbench.action.toggleSidebarPosition");
  }

  private getActivationKey(doc: vscode.TextDocument, traceMode: boolean, traceScope: TraceScope) {
    try {
      return activationFingerprint({
        file: normalizeComparablePath(doc.fileName),
        languageId: doc.languageId,
        codeHash: hashText(doc.getText()),
        graphDepth: this.graphDepth,
        traceMode,
        traceScope,
        cacheEpoch: this.analysisCacheEpoch,
        graphRootEpoch: this.graphRootEpoch,
      });
    } catch {
      // If an editor is disposed while we inspect it, do not suppress analysis.
      return undefined;
    }
  }

  private invalidateWorkspaceCache() {
    this.cachedAt = 0;
    this.cachedFilePaths = [];
  }

  private invalidateCachesForFiles(
    reason: string,
    filePaths: readonly string[] = [],
  ) {
    this.analysisCacheEpoch++;
    const normalizedFilePaths = filePaths.filter((filePath) => filePath.trim());
    const analysisEntries = this.analysisResultCache.size;

    // Inside node_modules each cached result checks its own dependencies when it is asked for, so a change to a
    // package it never read does not cost it. Anything else still clears, as before.
    const packagesOnly = normalizedFilePaths.length > 0 &&
      normalizedFilePaths.every((filePath) => /[\\/]node_modules[\\/]/.test(filePath));
    if (!packagesOnly) {this.analysisResultCache.clear();}
    if (normalizedFilePaths.length > 0) {
      invalidateAnalyzerFileCaches(normalizedFilePaths, pushPanelDebugEvent);
    } else {
      clearAnalyzerCaches(pushPanelDebugEvent);
    }

    pushPanelDebugEvent("analysis.cache.invalidate", {
      reason,
      files: normalizedFilePaths.length,
      analysisEntries,
    });
  }

  private suppressAutoAnalysis(uri: string) {
    const count = this.suppressedAutoAnalysisUris.get(uri) ?? 0;
    this.suppressedAutoAnalysisUris.set(uri, count + 1);
  }

  private consumeSuppressedAutoAnalysis(uri: string) {
    const count = this.suppressedAutoAnalysisUris.get(uri) ?? 0;
    if (count <= 0) {
      return false;
    }

    if (count === 1) {
      this.suppressedAutoAnalysisUris.delete(uri);
    } else {
      this.suppressedAutoAnalysisUris.set(uri, count - 1);
    }

    return true;
  }

  private matchesGraphRoot(filePath: string) {
    if (
      this.traceModeActive &&
      this.traceScope === "current-depth" &&
      this.traceAnchorFilePath
    ) {
      return normalizeComparablePath(filePath) === normalizeComparablePath(this.traceAnchorFilePath);
    }

    if (!this.graphRoot) {
      return true;
    }

    if (this.graphRoot.kind === "file") {
      return normalizeComparablePath(filePath) === normalizeComparablePath(this.graphRoot.path);
    }

    return normalizeDirectoryPath(filePath) === normalizeComparablePath(this.graphRoot.path);
  }

  private beginActiveAnalysis(reason: AnalysisRequestReason): AnalysisRequestMeta {
    const generation = ++this.analysisGeneration;
    const sequence = ++this.analysisSequence;
    this.latestActiveAnalysisSequence = sequence;
    return {
      lane: "active",
      reason,
      requestId: pipelineProfileEnabled() ? `active-${crypto.randomUUID()}` : `active-${generation}-${sequence}`,
      generation,
      sequence,
      startedAt: new Date().toISOString(),
    };
  }

  private beginExpandAnalysis(generation = this.analysisGeneration): AnalysisRequestMeta {
    const sequence = ++this.analysisSequence;
    return {
      lane: "expand",
      reason: "expand",
      requestId: pipelineProfileEnabled() ? `expand-${crypto.randomUUID()}` : `expand-${generation}-${sequence}`,
      generation,
      sequence,
      startedAt: new Date().toISOString(),
    };
  }

  private invalidateAndPostWorkspaceFiles(
    reason = "workspace-files",
    filePaths: readonly string[] = [],
  ) {
    this.invalidateCachesForFiles(reason, filePaths);
    this.invalidateWorkspaceCache();
    void this.postWorkspaceFiles();
  }

  private handleForwardedWebviewDebug(payload: Extract<
    WebviewToExtMessage,
    { type: "debugEvent" }
  >["payload"]) {
    if (payload.event.startsWith("pipeline.") && typeof payload.detail?.requestId === "string") {
      pipelineProfile(payload.event, payload.detail.requestId, { webview: payload.detail });
    }
    pushPanelDebugEvent("webview.debug.forwarded", {
      event: payload.event,
      recentCount: payload.recent?.length ?? 0,
      ...(payload.detail ?? {}),
    });
  }

  private postAnalysisLifecycle(requestId: string, state: "running" | "completed" | "cancelled" | "failed" | "superseded", sequence?: number) {
    void this.post({ type: "analysisLifecycle", requestId, state, sequence } satisfies ExtToWebviewMessage);
  }

  private postNotice(
    scope: UINotice["scope"],
    severity: UINotice["severity"],
    message: string,
    detail?: string,
    source?: string,
    requestId?: string,
  ) {
    this.post({
      type: "uiNotice",
      payload: {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        scope,
        severity,
        message,
        detail,
        source,
        requestId,
      },
    } satisfies ExtToWebviewMessage);
  }

  private handleRequestError(action: WebviewToExtMessage["type"], error: unknown, requestId?: string) {
    const detail = getErrorMessage(error);

    if (
      action === "analyzeActiveFile" ||
      action === "analyzeWorkspace" ||
      action === "selectWorkspaceFile" ||
      action === "expandNode"
    ) {
      this.postNotice("canvas", "error", "Analysis failed", detail, action, requestId);
      return;
    }

    if (action === "openLocation") {
      this.postNotice("toast", "error", "Failed to open code location", detail, action);
      return;
    }

    if (action === "saveExportFile") {
      this.post({
        type: "flowExportResult",
        payload: { ok: false, error: detail },
      } satisfies ExtToWebviewMessage);
      return;
    }

    this.postNotice("toast", "error", "Request failed", detail, action);
  }

  private getPreferredEditorColumn(): vscode.ViewColumn {
    if ("viewColumn" in this.panel) {
      const panelColumn = this.panel.viewColumn;
      const visibleTextEditor = vscode.window.visibleTextEditors.find(
        (editor) => editor.viewColumn && editor.viewColumn !== panelColumn,
      );

      if (visibleTextEditor?.viewColumn) {
        return visibleTextEditor.viewColumn;
      }
    }

    return (
      vscode.window.activeTextEditor?.viewColumn ??
      vscode.window.visibleTextEditors[0]?.viewColumn ??
      vscode.ViewColumn.Beside
    );
  }

  private getEditor(): vscode.TextEditor | undefined {
    return this.lastTextEditor ?? vscode.window.activeTextEditor;
  }

  private getWorkspaceRoot(): string | null {
    const ws = vscode.workspace.workspaceFolders?.[0];
    return ws?.uri.fsPath ?? null;
  }

  private async getWorkspaceFilePaths(): Promise<string[]> {
    const now = Date.now();
    // refresh every 10 seconds at most (cheap throttle)
    if (this.cachedFilePaths.length && now - this.cachedAt < 10_000) {
      return this.cachedFilePaths;
    }

    const files = await vscode.workspace.findFiles(
      "**/*.{ts,tsx,js,jsx}",
      "**/{node_modules,dist,build,out,.next}/**",
      4000,
    );
    this.cachedFilePaths = files.map((u) => u.fsPath);
    this.cachedAt = now;
    return this.cachedFilePaths;
  }

  private async postWorkspaceFiles() {
    const rootPath = this.getWorkspaceRoot();
    const files = await this.getWorkspaceFilePaths();

    const payload: Extract<
      ExtToWebviewMessage,
      { type: "workspaceFiles" }
    >["payload"] = {
      rootPath,
      rootName: rootPath ? path.basename(rootPath) : null,
      files: files.map((filePath) => ({
        path: filePath,
        label: vscode.workspace.asRelativePath(filePath, false),
      })),
    };

    this.post({
      type: "workspaceFiles",
      payload,
    } satisfies ExtToWebviewMessage);
  }

  private postActiveFile() {
    const editor = this.getEditor();
    const message: ExtToWebviewMessage = editor
      ? {
          type: "activeFile",
          payload: {
            uri: editor.document.uri.toString(),
            fileName: path.basename(editor.document.fileName),
            languageId: editor.document.languageId,
            text: editor.document.getText(),
            isUntitled: editor.document.isUntitled,
          },
        }
      : { type: "activeFile", payload: null };

    this.post(message);
  }

  private postSelection() {
    const editor = this.getEditor();
    if (!editor) {
      this.runtimeObservation?.invalidate("graph-payload-cleared");
      this.post({
        type: "selection",
        payload: null,
      } satisfies ExtToWebviewMessage);
      return;
    }

    const sel = this.lastSelection ?? editor.selection;
    const selectionText = editor.document.getText(sel);

    const message: ExtToWebviewMessage = {
      type: "selection",
      payload: {
        uri: editor.document.uri.toString(),
        selectionText,
        start: { line: sel.start.line, character: sel.start.character },
        end: { line: sel.end.line, character: sel.end.character },
      },
    };

    this.post(message);
  }

  private async postAnalysis(
    traceMode = false,
    reason: AnalysisRequestReason = "manual",
    traceScope: TraceScope = "single-file",
    profileRequestId?: string,
  ) {
    // A new request would otherwise take a fresh, uncancelled sequence.
    if (this.disposed) {return;}
    const debugEpoch = this.debugEpoch;
    const request = this.beginActiveAnalysis(reason);
    if (profileRequestId) {request.requestId = profileRequestId;}
    this.activeRequestId = request.requestId;
    this.postAnalysisLifecycle(request.requestId, "running", request.sequence);
    pipelineProfile("request.begin", request.requestId, { reason, generation: request.generation, sequence: request.sequence });
    pushPanelDebugEvent("analysis.active.begin", {
      requestId: request.requestId,
      generation: request.generation,
      sequence: request.sequence,
      reason,
      traceMode,
      traceScope,
    });
    const editor = this.getEditor();
    if (!editor) {
      pipelineProfile("request.empty", request.requestId);
      pushPanelDebugEvent("analysis.active.post.empty", {
        requestId: request.requestId,
        generation: request.generation,
      });
      this.post({
        type: "analysisResult",
        payload: null,
        request,
      } satisfies ExtToWebviewMessage);
      this.postAnalysisLifecycle(request.requestId, "completed");
      if (this.activeRequestId === request.requestId) {this.activeRequestId = undefined;}
      return;
    }

    const doc = editor.document;
    const text = doc.getText();
    const activationKey = this.getActivationKey(doc, traceMode, traceScope);
    if (reason === "manual" || reason === "select-file") {
      this.explicitAnalysis = { sequence: request.sequence, fileName: doc.fileName, requestId: request.requestId };
    }
    try {
      const isCancelled = () => request.sequence !== this.latestActiveAnalysisSequence ||
        debugEpoch !== this.debugEpoch || (reason === "auto" && Boolean(vscode.debug.activeDebugSession));

      let result: DepthAnalysisResult;
      try {
        result = await this.analyzeWorkspaceWithDepth({
          code: text,
          fileName: doc.fileName,
          languageId: doc.languageId,
          traceMode,
          graphDepth: this.graphDepth,
          traceScope,
          profileRequestId: request.requestId,
          isCancelled,
        });
      } catch (error) {
        if (error instanceof AnalysisCancelledError) {
          this.postAnalysisLifecycle(request.requestId, "cancelled");
          pipelineProfile("request.cancelled", request.requestId, { reason: "superseded-or-debug" });
          pushPanelDebugEvent("analysis.active.cancelled", { requestId: request.requestId });
          return;
        }
        pipelineProfile("request.failed", request.requestId);
        throw error;
      }
      const payloadStart = performance.now();
      const singleFileTrace = traceMode && (
        traceScope === "single-file" || this.graphDepth <= 0
      );
      const traceScopedGraph =
        singleFileTrace && result.graph ? pruneGraphToFile(result.graph, doc.fileName) : result.graph;
      const traceScopedTrace = traceMode
        ? pruneTraceToGraph(result.trace, traceScopedGraph)
        : result.trace;

      const payload: Extract<
        ExtToWebviewMessage,
        { type: "analysisResult" }
      >["payload"] = {
        analyzedAt: this.analysisTimes.get(result),
        uri: doc.uri.toString(),
        fileName: path.basename(doc.fileName),
        languageId: doc.languageId,
        stats: {
          chars: text.length,
          lines: text.split(/\r?\n/).length,
        },
        imports: result.imports,
        exports: result.exports,
        calls: result.calls,
        diagnostics: result.diagnostics,
        graph: traceScopedGraph,
        trace: traceMode ? traceScopedTrace : undefined,
        meta: result.meta,
      };

      if (isCancelled()) {
        pushPanelDebugEvent("analysis.active.drop.stale", {
          requestId: request.requestId,
          generation: request.generation,
          sequence: request.sequence,
          latestActiveSequence: this.latestActiveAnalysisSequence,
          file: doc.fileName,
        });
        pipelineProfile("request.dropped", request.requestId, { reason: "stale" });
        this.postAnalysisLifecycle(request.requestId, "superseded");
        return;
      }
      pipelineProfile("payload.ready", request.requestId, { durationMs: performance.now() - payloadStart, nodes: traceScopedGraph?.nodes.length ?? 0, edges: traceScopedGraph?.edges.length ?? 0, memory: process.memoryUsage() });
      pushPanelDebugEvent("analysis.active.post", {
        requestId: request.requestId,
        generation: request.generation,
        sequence: request.sequence,
        filePath: doc.fileName,
        traceEvents: traceMode ? traceScopedTrace?.length ?? 0 : 0,
        diagnostics: result.diagnostics.length,
        ...getGraphCounts(traceScopedGraph),
      });

      this.runtimeObservation?.invalidate("graph-payload-changed");
      pipelineProfile("postMessage.call", request.requestId);
      const posted = this.post({
        type: "analysisResult",
        payload,
        request,
      } satisfies ExtToWebviewMessage);
      void posted.then(
        (delivered) => {
          pipelineProfile("postMessage.resolved", request.requestId, { delivered });
          if (delivered && activationKey && !isCancelled() &&
              this.getActivationKey(doc, traceMode, traceScope) === activationKey) {
            this.deliveredActivation = { key: activationKey, requestId: request.requestId };
          }
          this.postAnalysisLifecycle(request.requestId, delivered ? "completed" : "failed");
        },
        () => {
          pipelineProfile("postMessage.failed", request.requestId);
          this.postAnalysisLifecycle(request.requestId, "failed");
        },
      );
    } catch (error) {
      // Host-initiated analyses have no webview request handler to publish failure.
      if (!profileRequestId) {this.postAnalysisLifecycle(request.requestId, "failed");}
      throw error;
    } finally {
      if (this.explicitAnalysis?.sequence === request.sequence) {this.explicitAnalysis = undefined;}
      if (this.activeRequestId === request.requestId) {this.activeRequestId = undefined;}
    }
  }

  private async postAnalysisForFile(filePath: string, generation?: number, profileRequestId?: string) {
    if (this.disposed) {return;}
    if (generation !== undefined && generation !== this.analysisGeneration) {
      if (profileRequestId) {this.postAnalysisLifecycle(profileRequestId, "superseded");}
      pushPanelDebugEvent("analysis.expand.skip.stale-request", {
        filePath,
        requestGeneration: generation,
        currentGeneration: this.analysisGeneration,
      });
      return;
    }

    const request = this.beginExpandAnalysis(generation ?? this.analysisGeneration);
    if (profileRequestId) {request.requestId = profileRequestId;}
    this.postAnalysisLifecycle(request.requestId, "running", request.sequence);
    pipelineProfile("request.begin", request.requestId, { reason: "expand", generation: request.generation, sequence: request.sequence });
    pushPanelDebugEvent("analysis.expand.begin", {
      requestId: request.requestId,
      generation: request.generation,
      sequence: request.sequence,
      filePath,
    });
    const uri = vscode.Uri.file(filePath);
    const bytes = await vscode.workspace.fs.readFile(uri);
    const code = new TextDecoder("utf-8").decode(bytes);
    const isCancelled = () => request.generation !== this.analysisGeneration;
    if (isCancelled()) {
      this.postAnalysisLifecycle(request.requestId, "cancelled");
      pipelineProfile("request.cancelled", request.requestId, { reason: "stale-generation" });
      return;
    }

    const languageId = guessLanguageId(filePath);

    let result: DepthAnalysisResult;
    try {
      result = await this.analyzeWorkspaceWithDepth({
        code,
        fileName: filePath,
        languageId,
        graphDepth: 0,
        traceMode: false,
        traceScope: "single-file",
        profileRequestId: request.requestId,
        isCancelled,
      });
    } catch (error) {
      if (error instanceof AnalysisCancelledError) {
        this.postAnalysisLifecycle(request.requestId, "cancelled");
        pipelineProfile("request.cancelled", request.requestId, { reason: "stale-generation" });
        return;
      }
      throw error;
    }

    const payload: Extract<
      ExtToWebviewMessage,
      { type: "analysisResult" }
    >["payload"] = {
      analyzedAt: this.analysisTimes.get(result),
      uri: uri.toString(),
      fileName: path.basename(filePath),
      languageId,
      stats: {
        chars: code.length,
        lines: code.split(/\r?\n/).length,
      },
      imports: result.imports,
      exports: result.exports,
      calls: result.calls,
      diagnostics: result.diagnostics,
      graph: result.graph,
      meta: result.meta,
    };

    if (request.generation !== this.analysisGeneration) {
      this.postAnalysisLifecycle(request.requestId, "superseded");
      pipelineProfile("request.dropped", request.requestId, { reason: "stale-generation" });
      pushPanelDebugEvent("analysis.expand.drop.stale", {
        requestId: request.requestId,
        generation: request.generation,
        currentGeneration: this.analysisGeneration,
        filePath,
      });
      return;
    }

    pushPanelDebugEvent("analysis.expand.post", {
      requestId: request.requestId,
      generation: request.generation,
      sequence: request.sequence,
      filePath,
      diagnostics: result.diagnostics.length,
      ...getGraphCounts(result.graph),
    });
    this.runtimeObservation?.invalidate("graph-payload-changed");
    pipelineProfile("postMessage.call", request.requestId);
    this.post({
      type: "analysisResult",
      payload,
      request,
    } satisfies ExtToWebviewMessage);
    this.postAnalysisLifecycle(request.requestId, "completed");
  }

  private getAnalysisCacheKey(args: {
    code: string;
    fileName: string;
    languageId: string;
    traceMode: boolean;
    graphDepth: number;
    traceScope: TraceScope;
  }, workspaceRoot: string | null, filePaths: readonly string[]) {
    const workspaceFilesHash = hashText(
      filePaths.map((filePath) => normalizeComparablePath(filePath)).sort().join("\n"),
    );

    return JSON.stringify({
      version: 1,
      fileName: normalizeComparablePath(args.fileName),
      languageId: args.languageId,
      codeHash: hashText(args.code),
      graphDepth: clampGraphDepth(args.graphDepth),
      traceMode: args.traceMode,
      traceScope: args.traceScope,
      workspaceRoot: workspaceRoot ? normalizeComparablePath(workspaceRoot) : null,
      workspaceFilesHash,
    });
  }

  private getCachedAnalysisResult(
    cacheKey: string,
    args: {
      fileName: string;
      graphDepth: number;
      traceMode: boolean;
      traceScope: TraceScope;
    },
  ) {
    let cached = this.analysisResultCache.get(cacheKey);
    const changed = cached && changedDependency(cached.dependencies);
    if (changed) {
      // Only this entry: others depend on their own answers and are checked when asked for.
      this.analysisResultCache.delete(cacheKey);
      cached = undefined;
      pushPanelDebugEvent("analysis.cache.stale", { filePath: args.fileName, dependency: changed });
    }
    if (!cached) {
      pushPanelDebugEvent("analysis.cache.miss", {
        filePath: args.fileName,
        graphDepth: args.graphDepth,
        traceMode: args.traceMode,
        traceScope: args.traceScope,
      });
      return null;
    }

    cached.lastAccessedAt = Date.now();
    pushPanelDebugEvent("analysis.cache.hit", {
      filePath: args.fileName,
      graphDepth: args.graphDepth,
      traceMode: args.traceMode,
      traceScope: args.traceScope,
      entries: this.analysisResultCache.size,
    });
    const clone = cloneAnalysisResult(cached.result);
    this.analysisTimes.set(clone, cached.analyzedAt);
    return clone;
  }

  private storeAnalysisResult(cacheKey: string, result: DepthAnalysisResult, analyzedAt: number, dependencies: DependencyStamp) {
    this.analysisResultCache.set(cacheKey, {
      analyzedAt,
      dependencies,
      result: cloneAnalysisResult(result),
      lastAccessedAt: Date.now(),
    });
    this.pruneAnalysisResultCache();
    pushPanelDebugEvent("analysis.cache.store", {
      entries: this.analysisResultCache.size,
    });
  }

  private pruneAnalysisResultCache() {
    if (this.analysisResultCache.size <= MAX_ANALYSIS_RESULT_CACHE_ENTRIES) {
      return;
    }

    const sorted = [...this.analysisResultCache.entries()].sort(
      (a, b) => a[1].lastAccessedAt - b[1].lastAccessedAt,
    );
    const removeCount = this.analysisResultCache.size - MAX_ANALYSIS_RESULT_CACHE_ENTRIES;
    for (const [cacheKey] of sorted.slice(0, removeCount)) {
      this.analysisResultCache.delete(cacheKey);
    }
  }

  private async selectWorkspaceFile(
    filePath: string,
    traceMode = false,
    traceScope: TraceScope = "single-file",
    profileRequestId?: string,
    selectionRevision?: number,
  ) {
    if (!filePath) {
      return;
    }

    const uri = vscode.Uri.file(filePath);
    const doc = await vscode.workspace.openTextDocument(uri);
    const revision = selectionRevision ?? this.selectionOrder.next();
    const editor = await this.selectionOrder.activate(revision, async () => {
      this.showingSelectionFile = normalizeComparablePath(filePath);
      try {
        return await vscode.window.showTextDocument(doc, {
          viewColumn: this.getPreferredEditorColumn(),
          preserveFocus: false,
          preview: true,
        });
      } finally { this.showingSelectionFile = undefined; }
    });
    if (!editor) {
      if (profileRequestId) {this.postAnalysisLifecycle(profileRequestId, "superseded");}
      pipelineProfile("request.cancelled", profileRequestId ?? `selection-${revision}`, { reason: "superseded-selection" });
      return;
    }

    this.lastTextEditor = editor;
    this.lastSelection = editor.selection;

    this.postActiveFile();
    this.postSelection();
    await this.postAnalysis(
      traceMode,
      traceMode ? "trace" : "select-file",
      traceScope,
      profileRequestId,
    );
  }

  private async analyzeWorkspaceWithDepth(args: {
    code: string;
    fileName: string;
    languageId: string;
    traceMode: boolean;
    graphDepth: number;
    traceScope: TraceScope;
    profileRequestId?: string;
    isCancelled?: () => boolean;
  }) {
    const workspaceRoot = this.getWorkspaceRoot();
    const id = args.profileRequestId ?? "untracked";
    let stageStart = performance.now();
    const filePaths = await this.getWorkspaceFilePaths();
    throwIfAnalysisCancelled(args.isCancelled);
    pipelineProfile("workspace.ready", id, { durationMs: performance.now() - stageStart, files: filePaths.length });
    stageStart = performance.now();
    const cacheEnabled = this.isAnalysisCacheEnabled();
    const cacheKey = cacheEnabled
      ? this.getAnalysisCacheKey(args, workspaceRoot, filePaths)
      : null;

    if (cacheKey) {
      const cached = this.getCachedAnalysisResult(cacheKey, args);
      pipelineProfile("cache.lookup", id, { durationMs: performance.now() - stageStart, result: cached ? "hit" : "miss" });
      if (cached) {
        throwIfAnalysisCancelled(args.isCancelled);
        return cached;
      }
    } else {
      pipelineProfile("cache.lookup", id, { durationMs: performance.now() - stageStart, result: "disabled" });
      pushPanelDebugEvent("analysis.cache.disabled", {
        filePath: args.fileName,
        graphDepth: args.graphDepth,
        traceMode: args.traceMode,
        traceScope: args.traceScope,
      });
    }

    stageStart = performance.now();
    const analyzedAt = Date.now();
    pipelineProfile("depth.begin", id);
    const recorder = cacheKey ? new DependencyRecorder() : undefined;
    const result = await analyzeWorkspaceDepth({
      ...args,
      recorder,
      workspaceRoot,
      filePaths,
      cacheEnabled,
      debug: !pipelineProfileEnabled() ? pushPanelDebugEvent : (event, detail) => {
        pushPanelDebugEvent(event, detail);
        if (event === "analyzer.program.created" || event.startsWith("depth.")) {
          pipelineProfile(event, id, detail);
        }
      },
      profile: pipelineProfileEnabled() ? (event, detail) => pipelineProfile(event, id, detail) : undefined,
      readFile: async (targetFile) =>
        new TextDecoder("utf-8").decode(
          await vscode.workspace.fs.readFile(vscode.Uri.file(targetFile)),
        ),
    });
    pipelineProfile("depth.end", id, { durationMs: performance.now() - stageStart });

    throwIfAnalysisCancelled(args.isCancelled);
    if (cacheKey) {
      this.storeAnalysisResult(cacheKey, result, analyzedAt, recorder!.snapshot());
    }
    this.analysisTimes.set(result, analyzedAt);
    return result;
  }

  private async saveExportFile(payload: {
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
  }) {
    const editor = this.getEditor();
    const workspaceRoot = this.getWorkspaceRoot();
    const defaultDir =
      workspaceRoot ??
      (editor?.document.isUntitled ? undefined : path.dirname(editor?.document.fileName ?? ""));

    const defaultUri = defaultDir
      ? vscode.Uri.file(path.join(defaultDir, payload.suggestedFileName))
      : undefined;

    const targetUri = await vscode.window.showSaveDialog({
      defaultUri,
      filters: payload.filters,
      saveLabel: payload.saveLabel,
      title: payload.title,
    });

    if (!targetUri) {
      this.post({
        type: "flowExportResult",
        payload: { ok: false, canceled: true },
      } satisfies ExtToWebviewMessage);
      return;
    }

    const bytes =
      payload.content.kind === "text"
        ? new TextEncoder().encode(payload.content.text)
        : decodeBase64(payload.content.base64);

    await vscode.workspace.fs.writeFile(targetUri, bytes);

    this.post({
      type: "flowExportResult",
      payload: { ok: true, filePath: targetUri.fsPath },
    } satisfies ExtToWebviewMessage);
  }

  private async openLocation(payload: {
    filePath: string;
    range?: {
      start: { line: number; character: number };
      end: { line: number; character: number };
    };
    preserveFocus?: boolean;
  }) {
    const { filePath, range, preserveFocus } = payload;
    if (!filePath) {
      return;
    }

    try {
      pushPanelDebugEvent("openLocation.begin", {
        filePath,
        preserveFocus: Boolean(preserveFocus),
        startLine: range?.start.line ?? null,
        endLine: range?.end.line ?? null,
      });
      const uri = vscode.Uri.file(filePath);
      if (!preserveFocus) {
        // Graph-click navigation should not replace the current graph via auto-analysis.
        this.suppressAutoAnalysis(uri.toString());
      }

      // 1) 이미 화면에 떠 있는(visible) editor가 있으면 그 editor를 재사용
      const existingEditor = vscode.window.visibleTextEditors.find(
        (ed) => ed.document.uri.fsPath === uri.fsPath,
      );

      let editor: vscode.TextEditor;

      if (existingEditor) {
        // 해당 탭으로 포커스 이동(열려있는 탭을 "가리키는" 느낌)
        editor = await vscode.window.showTextDocument(existingEditor.document, {
          viewColumn:
            existingEditor.viewColumn ?? this.getPreferredEditorColumn(),
          preserveFocus: Boolean(preserveFocus),
          preview: true,
        });
      } else {
        // 2) 없으면 새로 열기
        editor = await vscode.window.showTextDocument(uri, {
          viewColumn: this.getPreferredEditorColumn(),
          preserveFocus: Boolean(preserveFocus),
          preview: true,
        });
      }

      // 3) range reveal/selection
      if (range && !this.disposed) {
        const r = new vscode.Range(
          new vscode.Position(range.start.line, range.start.character),
          new vscode.Position(range.end.line, range.end.character),
        );
        editor.selection = new vscode.Selection(r.start, r.end);
        editor.revealRange(r, vscode.TextEditorRevealType.InCenter);
        this.flashTraceHighlight(editor, r);
      }
      pushPanelDebugEvent("openLocation.success", {
        filePath,
        preserveFocus: Boolean(preserveFocus),
        reusedVisibleEditor: Boolean(existingEditor),
        viewColumn: editor.viewColumn ?? null,
        startLine: range?.start.line ?? null,
      });
    } catch (e) {
      dumpPanelDebugBuffer("openLocation.error", {
        filePath,
        preserveFocus: Boolean(preserveFocus),
        error: getErrorMessage(e),
      });
      this.postNotice(
        "toast",
        "error",
        "Failed to open code location",
        `${path.basename(filePath)}: ${getErrorMessage(e)}`,
        "openLocation",
      );
    }
  }

  private flashTraceHighlight(editor: vscode.TextEditor, range: vscode.Range) {
    for (const visibleEditor of vscode.window.visibleTextEditors) {
      visibleEditor.setDecorations(this.traceHighlightDecoration, []);
    }

    editor.setDecorations(this.traceHighlightDecoration, [range]);

    if (this.traceHighlightTimer) {
      clearTimeout(this.traceHighlightTimer);
    }
    this.traceHighlightTimer = setTimeout(() => {
      for (const visibleEditor of vscode.window.visibleTextEditors) {
        visibleEditor.setDecorations(this.traceHighlightDecoration, []);
      }
      this.traceHighlightTimer = undefined;
    }, 1200);
  }
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  if (typeof error === "string" && error.trim()) {
    return error;
  }
  return "Unknown error";
}

function decodeBase64(base64: string): Uint8Array {
  const buffer = Buffer.from(base64, "base64");
  return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
}

