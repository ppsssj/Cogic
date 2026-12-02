import type { WebviewToExtMessage } from "../../../src/shared/protocol";

type DebugDetail = Record<string, unknown> | undefined;

export type WebviewDebugEntry = {
  seq: number;
  at: string;
  event: string;
  detail?: DebugDetail;
};

type WebviewDebugStore = {
  entries: WebviewDebugEntry[];
  nextSeq: number;
  canvasSnapshot?: () => unknown;
  /** Profile-only count of CanvasPane renders (P17-A). */
  canvasRenders?: number;
  /** Profile-only count of restored cameras applied again after React Flow's late initial fit. */
  restoredAfterFit?: number;
  /** Profile-only P17-B level changes: controller change, React commit, two animation frames later. */
  lodTransitions?: Array<{ lod: string | null; changedAt: number | null; committedAt: number; stableAt?: number; displayNodes: number; displayEdges: number }>;
  /** P17-D.1: when App last changed the Edge Focus, and each focus change as the canvas committed and drew it. */
  focusRequestedAt?: number;
  focusChanges?: Array<{ requestedAt: number | null; committedAt: number; stableAt?: number; visibleEdges: number; scopeMs: number }>;
  /** Profile-only record of every group toggle callback and the state it acted on. */
  groupToggles?: GroupToggleTrace[];
  /** Profile-only stages of graph snapshot exports (sizes, times, JS heap). */
  exportTraces?: ExportTraceStage[][];
};

export type ExportTraceStage = {
  stage: string;
  t: number;
  heapMiB?: number;
  [key: string]: unknown;
};

export type GroupToggleTrace = {
  t: number;
  kind: "file" | "folder";
  path: string;
  sawCollapsed: boolean;
  sawCollapsing: boolean;
  /** drill / drill-expand: a file activated in Overview (P17-B). */
  branch: "expand" | "collapse" | "drill" | "drill-expand" | "level-open" | "level-open-expand" | "level-close";
};

const MAX_DEBUG_ENTRIES = 80;

declare global {
  interface Window {
    __CODEGRAPH_WEBVIEW_DEBUG__?: WebviewDebugStore;
  }
}

function getStore(): WebviewDebugStore {
  if (!window.__CODEGRAPH_WEBVIEW_DEBUG__) {
    window.__CODEGRAPH_WEBVIEW_DEBUG__ = {
      entries: [],
      nextSeq: 1,
    };
  }
  return window.__CODEGRAPH_WEBVIEW_DEBUG__;
}

function forwardDebugEventToExtension(message: WebviewToExtMessage) {
  void message;
}

function shouldForwardDebugEvent(event: string, detail?: DebugDetail) {
  void event;
  void detail;
  return false;
}

export function pushWebviewDebugEvent(event: string, detail?: DebugDetail) {
  const store = getStore();
  const entry: WebviewDebugEntry = {
    seq: store.nextSeq++,
    at: new Date().toISOString(),
    event,
    detail,
  };
  store.entries.push(entry);
  if (store.entries.length > MAX_DEBUG_ENTRIES) {
    store.entries.splice(0, store.entries.length - MAX_DEBUG_ENTRIES);
  }
  if (shouldForwardDebugEvent(event, detail)) {
    forwardDebugEventToExtension({
      type: "debugEvent",
      payload: {
        event,
        detail,
        recent: getWebviewDebugBuffer().slice(-12),
      },
    });
  }
  return entry;
}

export function getWebviewDebugBuffer() {
  return [...getStore().entries];
}

export function dumpWebviewDebugBuffer(
  reason: string,
  detail?: DebugDetail,
  recentCount = 25,
) {
  void reason;
  void detail;
  void recentCount;
}
