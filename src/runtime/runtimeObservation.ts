import * as path from "path";
import type {
  GraphNode,
  GraphPayload,
  RuntimeDebugStackFrame,
  RuntimeDebugStackSnapshot,
} from "../shared/protocol";

import type { RuntimeFrameMapping, RuntimeObservation, RuntimeObservedRelation } from "../shared/runtimeObservationTypes";
import { resolveExternalDuplicates } from "../shared/semanticProjection";
export type { RuntimeFrameMapping, RuntimeObservation, RuntimeObservedRelation } from "../shared/runtimeObservationTypes";

/** Canonicalizes paths without applying Windows case-folding to POSIX paths. */
export function normalizeRuntimeSourcePath(value: string | undefined): string | undefined {
  if (!value?.trim()) {
    return undefined;
  }
  let raw = value.trim();
  if (/^file:/i.test(raw)) {
    try {
      const url = new URL(raw);
      const pathname = decodeURIComponent(url.pathname);
      raw = url.hostname
        ? `\\\\${url.hostname}${pathname.replace(/\//g, "\\")}`
        : decodeURIComponent(pathname.replace(/^\/([a-zA-Z]:)/, "$1"));
    } catch {
      return undefined;
    }
  }

  const isWindows = /^[a-zA-Z]:[\\/]/.test(raw) || /^\\\\/.test(raw) || /^\/\//.test(raw);
  if (isWindows) {
    const normalized = path.win32.normalize(raw.replace(/\//g, "\\"));
    return normalized.toLowerCase();
  }
  return path.posix.normalize(raw.replace(/\\/g, "/"));
}

function containsPosition(node: GraphNode, line: number, column: number) {
  const { start, end } = node.range;
  const afterStart = line > start.line || (line === start.line && column >= start.character);
  const beforeEnd = line < end.line || (line === end.line && column < end.character);
  return afterStart && beforeEnd;
}

/** Maps only by canonical source path and source-range containment; names are deliberately ignored. */
export function mapRuntimeFrame(
  frame: RuntimeDebugStackFrame,
  graph: GraphPayload,
): RuntimeFrameMapping {
  const base = { stackIndex: frame.stackIndex, frameId: frame.id };
  const filePath = normalizeRuntimeSourcePath(frame.filePath);
  if (!filePath || frame.line === undefined || frame.column === undefined) {
    return { ...base, status: "unmapped", candidateNodeIds: [], reason: "missing-source" };
  }
  const candidates = graph.nodes.filter((node) => {
    if (node.kind !== "function" && node.kind !== "method" && node.kind !== "class") {
      return false;
    }
    return normalizeRuntimeSourcePath(node.file) === filePath && containsPosition(node, frame.line!, frame.column!);
  });
  if (!candidates.length) {
    return { ...base, status: "unmapped", candidateNodeIds: [], reason: "no-containing-symbol" };
  }
  const span = (node: GraphNode) =>
    (node.range.end.line - node.range.start.line) * 1_000_000 +
    (node.range.end.character - node.range.start.character);
  const minSpan = Math.min(...candidates.map(span));
  const best = candidates.filter((node) => span(node) === minSpan).sort((a, b) => a.id.localeCompare(b.id));
  if (best.length !== 1) {
    return {
      ...base,
      status: "ambiguous",
      candidateNodeIds: best.map((node) => node.id),
      reason: "multiple-containing-symbols",
    };
  }
  return { ...base, status: "mapped", nodeId: best[0].id, candidateNodeIds: [best[0].id] };
}

function isOrdinaryFrame(frame: RuntimeDebugStackFrame) {
  return !frame.presentationHint || frame.presentationHint === "normal";
}

export function buildRuntimeObservation(
  snapshot: RuntimeDebugStackSnapshot,
  graph: GraphPayload,
): RuntimeObservation {
  const mappings = snapshot.frames.map((frame) => mapRuntimeFrame(frame, graph));
  const aliases = resolveExternalDuplicates(graph).resolution.aliases;
  const edgesByPair = new Map<string, string[]>();
  for (const edge of graph.edges) {
    if ((edge.kind !== "calls" && edge.kind !== "constructs") || edge.jsx || edge.label?.toLowerCase() === "jsx") {
      continue;
    }
    const key = `${aliases.get(edge.source) ?? edge.source}\0${aliases.get(edge.target) ?? edge.target}`;
    const ids = edgesByPair.get(key) ?? [];
    ids.push(edge.id);
    edgesByPair.set(key, ids);
  }

  const relations: RuntimeObservedRelation[] = [];
  // DAP orders frames from the current frame outward; caller-to-callee reverses adjacent frame order.
  for (let index = 0; index + 1 < snapshot.frames.length; index += 1) {
    const calleeFrame = snapshot.frames[index];
    const callerFrame = snapshot.frames[index + 1];
    if (!isOrdinaryFrame(calleeFrame) || !isOrdinaryFrame(callerFrame)) {
      continue;
    }
    const callee = mappings[index];
    const caller = mappings[index + 1];
    const status = callee.status === "mapped" && caller.status === "mapped"
      ? "mapped"
      : callee.status === "ambiguous" || caller.status === "ambiguous"
        ? "ambiguous"
        : "unmapped";
    const sourceNodeId = caller.status === "mapped" ? caller.nodeId : undefined;
    const targetNodeId = callee.status === "mapped" ? callee.nodeId : undefined;
    const staticEdgeIds = sourceNodeId && targetNodeId
      ? [...(edgesByPair.get(`${sourceNodeId}\0${targetNodeId}`) ?? [])].sort()
      : [];
    relations.push({
      id: `${snapshot.sessionId}:${snapshot.threadId}:${callerFrame.id}->${calleeFrame.id}`,
      sourceFrameId: callerFrame.id,
      targetFrameId: calleeFrame.id,
      sourceNodeId,
      targetNodeId,
      status,
      classification: status !== "mapped" ? "unresolved" : staticEdgeIds.length ? "matches-static" : "runtime-only",
      staticEdgeIds,
      evidence: "observed-stack-adjacency",
      observedAt: snapshot.observedAt,
    });
  }
  return {
    sessionId: snapshot.sessionId,
    threadId: snapshot.threadId,
    observedAt: snapshot.observedAt,
    mappings,
    relations,
  };
}

export type RuntimeSyncToken = { sessionId: string; revision: number; epoch: number };

export function selectRuntimeSyncThread(origin: string, active: number | undefined, stopped: number | undefined) {
  return origin === "dap.stopped" ? stopped ?? active : active ?? stopped;
}

export function stopEventForThread<T>(threadId: number, stoppedThreadId: number | undefined, event: T | undefined): T | undefined {
  return stoppedThreadId !== undefined && threadId === stoppedThreadId ? event : undefined;
}

/** Small monotonic guard for asynchronous DAP responses. */
export class RuntimeSyncGuard {
  private epoch = 0;
  private readonly revisions = new Map<string, number>();

  begin(sessionId: string): RuntimeSyncToken {
    const revision = (this.revisions.get(sessionId) ?? 0) + 1;
    this.revisions.set(sessionId, revision);
    return { sessionId, revision, epoch: this.epoch };
  }

  invalidateSession(sessionId: string) {
    this.revisions.set(sessionId, (this.revisions.get(sessionId) ?? 0) + 1);
  }

  invalidateAll() {
    this.epoch += 1;
    this.revisions.clear();
  }

  isCurrent(token: RuntimeSyncToken, activeSessionId: string | undefined) {
    return token.epoch === this.epoch &&
      token.sessionId === activeSessionId &&
      token.revision === this.revisions.get(token.sessionId);
  }
}
