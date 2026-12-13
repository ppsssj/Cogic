import * as path from "path";
import * as vscode from "vscode";
import type { GraphPayload, RuntimeDebugStackSnapshot } from "../shared/protocol";
import { buildRuntimeObservation, normalizeRuntimeSourcePath } from "./runtimeObservation";
import type { RuntimeDebugBridge } from "../panel/runtimeDebug";
import { resolveRuntimeSourceLocation } from "./runtimeSourceLocation";
import { isReusableObservationBreakpoint, isRuntimeEndpointCandidate } from "./runtimeObservationPolicy";

export type RuntimeObservationStatus =
  | "Ready"
  | "Waiting for Start"
  | "Observing"
  | "Completed"
  | "Cancelled"
  | "Incomplete"
  | "Error";

export type RuntimeBreakpointVerification = "pending" | "verified" | "unverified" | "reused-existing" | "reused-existing-unverified";

export type RuntimeObservationEndpoint = {
  nodeId: string;
  name: string;
  filePath: string;
  line: number;
  column: number;
  breakpoint: RuntimeBreakpointVerification;
  breakpointOwned: boolean;
};

export type RuntimeObservationState = {
  status: RuntimeObservationStatus;
  reason?: string;
  requestId?: string;
  startNodeId?: string;
  endNodeId?: string;
  sessionId?: string;
  threadId?: number;
  graphRevision?: string;
  graphDepth?: number;
  start?: RuntimeObservationEndpoint;
  end?: RuntimeObservationEndpoint;
  snapshots: Array<{ snapshot: RuntimeDebugStackSnapshot; observation: ReturnType<typeof buildRuntimeObservation> }>;
  /** DAP stops are point-in-time stack samples, never a complete execution trace. */
  captureMode?: "breakpoint-stops" | "user-stepped-stops";
  endBeforeStartCount: number;
  startedAt?: string;
  completedAt?: string;
};

export type StartRuntimeObservationRequest = {
  requestId?: string;
  graph: GraphPayload;
  graphRevision: string;
  graphDepth: number;
  startNodeId: string;
  endNodeId: string;
};

type ResolvedEndpoint = RuntimeObservationEndpoint & { uri: vscode.Uri; key: string };

const MAX_OBSERVATION_SNAPSHOTS = 1_000;

function emptyState(status: RuntimeObservationStatus = "Ready", reason?: string): RuntimeObservationState {
  return { status, reason, snapshots: [], endBeforeStartCount: 0 };
}

function sameSourceBreakpoint(breakpoint: vscode.Breakpoint, endpoint: ResolvedEndpoint) {
  if (!(breakpoint instanceof vscode.SourceBreakpoint)) {return false;}
  const location = breakpoint.location;
  return normalizeRuntimeSourcePath(location.uri.fsPath) === normalizeRuntimeSourcePath(endpoint.filePath) &&
    location.range.start.line === endpoint.line;
}

async function resolveEndpoint(graph: GraphPayload, nodeId: string): Promise<ResolvedEndpoint | null> {
  const node = graph.nodes.find((item) => item.id === nodeId);
  if (!node || !isRuntimeEndpointCandidate(node)) {return null;}
  const filePath = node.file;
  if (!path.isAbsolute(filePath)) {return null;}
  const uri = vscode.Uri.file(filePath);
  const sourceBytes = await vscode.workspace.fs.readFile(uri);
  const executable = resolveRuntimeSourceLocation(node, new TextDecoder("utf-8").decode(sourceBytes));
  if (!executable) {return null;}
  const { line, column: character } = executable;
  if (!Number.isInteger(line) || line < 0 || !Number.isInteger(character) || character < 0) {return null;}
  return {
    nodeId: node.id,
    name: node.name,
    filePath: uri.fsPath,
    line,
    column: character,
    breakpoint: "pending",
    breakpointOwned: false,
    uri,
    key: `${normalizeRuntimeSourcePath(uri.fsPath)}:${line}`,
  };
}

function publicEndpoint(endpoint: ResolvedEndpoint): RuntimeObservationEndpoint {
  const { uri: _uri, key: _key, ...publicValue } = endpoint;
  return publicValue;
}

function reachedEndpoint(
  snapshot: RuntimeDebugStackSnapshot,
  observation: ReturnType<typeof buildRuntimeObservation>,
  endpoint: RuntimeObservationEndpoint | undefined,
) {
  if (!endpoint) {return false;}
  return observation.mappings.some((mapping) => {
    // DAP stack frames include callers. A caller paused at an unrelated breakpoint
    // may have a call-site on the endpoint line; only the top frame proves a hit.
    if (mapping.stackIndex !== 0 || mapping.status !== "mapped" || mapping.nodeId !== endpoint.nodeId) {return false;}
    const frame = snapshot.frames[mapping.stackIndex];
    return normalizeRuntimeSourcePath(frame?.filePath) === normalizeRuntimeSourcePath(endpoint.filePath) &&
      frame?.line === endpoint.line;
  });
}

/** Owns only breakpoints it created and records bounded DAP stack snapshots for one session/thread. */
export class RuntimeObservationLifecycle implements vscode.Disposable {
  private state = emptyState();
  private graph: GraphPayload | undefined;
  private startNodeId: string | undefined;
  private endNodeId: string | undefined;
  private targetSessionId: string | undefined;
  private lastStopEventId: number | undefined;
  /** Stops received up to activation belong to the time before this observation, however late their stacks arrive. */
  private stopBoundary = 0;
  private revision = 0;
  private ownedBreakpoints: vscode.Breakpoint[] = [];
  private sourceWatchers: vscode.FileSystemWatcher[] = [];
  private sourceWatchDisposables: vscode.Disposable[] = [];
  private readonly disposables: vscode.Disposable[] = [];
  private readonly stateListeners = new Set<(state: RuntimeObservationState) => void>();

  constructor(private readonly bridge: RuntimeDebugBridge) {
    this.disposables.push(
      bridge.onStackSnapshot((snapshot) => this.onStackSnapshot(snapshot)),
      vscode.debug.onDidTerminateDebugSession((session) => {
        if (session.id === this.targetSessionId && this.isActive()) {
          this.finish("Incomplete", "debug-session-ended-before-end");
        }
      }),
      vscode.debug.onDidChangeActiveDebugSession((session) => {
        if (this.isActive() && session && session.id !== this.targetSessionId) {
          this.finish("Cancelled", "target-debug-session-is-no-longer-active");
        }
      }),
      vscode.workspace.onDidChangeTextDocument((event) => this.onSourceChanged(event.document.uri)),
      vscode.workspace.onDidSaveTextDocument((document) => this.onSourceChanged(document.uri)),
      vscode.workspace.onDidDeleteFiles((event) => {
        for (const uri of event.files) {this.onSourceChanged(uri);}
      }),
    );
  }

  getState(): RuntimeObservationState {
    return this.state;
  }

  onDidChangeState(listener: (state: RuntimeObservationState) => void): vscode.Disposable {
    this.stateListeners.add(listener);
    listener(this.state);
    return { dispose: () => this.stateListeners.delete(listener) };
  }

  private emitState() {
    for (const listener of this.stateListeners) {
      try { listener(this.state); } catch { /* State observers must not disrupt DAP handling. */ }
    }
  }

  /** Explicit user action only: request one step-into while an observation is active. */
  async stepInOnce(): Promise<boolean> {
    const state = this.state;
    const session = vscode.debug.activeDebugSession;
    if (state.status !== "Observing" || !state.sessionId || state.threadId === undefined || session?.id !== state.sessionId) {
      return false;
    }
    const revision = this.revision;
    try {
      await session.customRequest("stepIn", { threadId: state.threadId, singleThread: true });
      if (revision !== this.revision) {return false;}
      this.state = { ...this.state, captureMode: "user-stepped-stops" };
      this.emitState();
      return true;
    } catch {
      return false;
    }
  }

  async start(request: StartRuntimeObservationRequest): Promise<RuntimeObservationState> {
    this.cancel("replaced-by-new-observation");
    const revision = ++this.revision;
    const session = vscode.debug.activeDebugSession;
    if (!session) {return this.setError("no-active-debug-session", request);}
    let start: ResolvedEndpoint | null;
    let end: ResolvedEndpoint | null;
    try {
      [start, end] = await Promise.all([
        resolveEndpoint(request.graph, request.startNodeId),
        resolveEndpoint(request.graph, request.endNodeId),
      ]);
    } catch {
      if (revision !== this.revision) {return this.state;}
      return this.setError("endpoint-source-file-unavailable", request, session.id);
    }
    if (revision !== this.revision) {return this.state;}
    if (vscode.debug.activeDebugSession?.id !== session.id) {
      return this.setError("debug-session-changed-while-resolving-endpoints", request, session.id);
    }
    if (!start || !end) {return this.setError("start-or-end-has-no-executable-source-position", request, session.id);}

    try {
      const created = new Map<string, vscode.SourceBreakpoint>();
      for (const endpoint of [start, end]) {
        const matches = vscode.debug.breakpoints.filter((breakpoint) => sameSourceBreakpoint(breakpoint, endpoint));
        const existing = matches[0];
        if (existing) {
          if (matches.some(bp => !(bp instanceof vscode.SourceBreakpoint) || !isReusableObservationBreakpoint(bp, bp.location.range.start.character, endpoint.column))) {
            return this.setError("conflicting-user-breakpoint: remove or move the disabled, conditional, log, hit-count, or different-column breakpoint before observing", request, session.id);
          }
          endpoint.breakpoint = "reused-existing";
          endpoint.breakpointOwned = false;
          continue;
        }
        const duplicate = created.get(endpoint.key);
        if (duplicate) {
          endpoint.breakpoint = "pending";
          endpoint.breakpointOwned = true;
          continue;
        }
        const breakpoint = new vscode.SourceBreakpoint(
          new vscode.Location(endpoint.uri, new vscode.Position(endpoint.line, endpoint.column)),
          true,
        );
        created.set(endpoint.key, breakpoint);
        endpoint.breakpoint = "pending";
        endpoint.breakpointOwned = true;
      }
      this.ownedBreakpoints = [...created.values()];
      if (this.ownedBreakpoints.length) {vscode.debug.addBreakpoints(this.ownedBreakpoints);}

      // Activation: taken in the same synchronous turn as the registration, so no stop can be reported in between.
      this.stopBoundary = this.bridge.getLatestStopEventId();
      this.graph = request.graph;
      this.startNodeId = start.nodeId;
      this.endNodeId = end.nodeId;
      this.targetSessionId = session.id;
      this.state = {
        status: "Waiting for Start",
        requestId: request.requestId,
        sessionId: session.id,
        graphRevision: request.graphRevision,
        graphDepth: request.graphDepth,
        start: publicEndpoint(start),
        end: publicEndpoint(end),
        snapshots: [],
        captureMode: "breakpoint-stops",
        endBeforeStartCount: 0,
      };
      this.emitState();
      this.watchSource(start.filePath);
      if (end.filePath !== start.filePath) {this.watchSource(end.filePath);}
      return this.state;
    } catch (error) {
      this.cleanupResources();
      return this.setError(error instanceof Error ? error.message : "breakpoint-registration-failed", request, session.id);
    }
  }

  cancel(reason = "user-cancelled") {
    this.revision += 1;
    if (this.isActive()) {
      this.finish("Cancelled", reason);
      return;
    }
    this.cleanupResources();
    this.graph = undefined;
    this.startNodeId = undefined;
    this.endNodeId = undefined;
    this.targetSessionId = undefined;
  }

  invalidate(reason: string) {
    this.revision += 1;
    if (this.isActive()) {
      this.finish("Cancelled", reason);
    } else {
      this.cleanupResources();
      this.graph = undefined;
      this.startNodeId = undefined;
      this.endNodeId = undefined;
      this.targetSessionId = undefined;
    }
  }

  dispose() {
    this.cancel("owner-disposed");
    for (const disposable of this.disposables) {disposable.dispose();}
  }

  private isActive() {
    return this.state.status === "Waiting for Start" || this.state.status === "Observing";
  }

  private setError(reason: string, request: StartRuntimeObservationRequest, sessionId?: string) {
    this.cleanupResources();
    this.graph = undefined;
    this.startNodeId = undefined;
    this.endNodeId = undefined;
    this.targetSessionId = undefined;
    this.state = { ...emptyState("Error", reason), requestId: request.requestId, sessionId, graphRevision: request.graphRevision, graphDepth: request.graphDepth, startNodeId: request.startNodeId, endNodeId: request.endNodeId };
    this.emitState();
    return this.state;
  }

  private onStackSnapshot(snapshot: RuntimeDebugStackSnapshot) {
    if (!this.isActive() || snapshot.sessionId !== this.targetSessionId || !this.graph) {return;}
    if (snapshot.stopEventId === undefined || snapshot.stopEventId <= this.stopBoundary ||
        snapshot.stopEventId === this.lastStopEventId) {return;}
    const state = this.state;
    if (state.status === "Observing" && snapshot.threadId !== state.threadId) {return;}
    this.lastStopEventId = snapshot.stopEventId;
    const observation = buildRuntimeObservation(snapshot, this.graph);
    const isBreakpointStop = snapshot.stopReason === "breakpoint";

    if (state.status === "Waiting for Start") {
      if (isBreakpointStop && reachedEndpoint(snapshot, observation, state.end)) {
        state.endBeforeStartCount += 1;
      }
      if (!isBreakpointStop || !reachedEndpoint(snapshot, observation, state.start)) {return;}
      const startedAt = snapshot.observedAt;
      const startObservation = { snapshot, observation };
      this.state = {
        ...state,
        status: this.startNodeId === this.endNodeId ? "Completed" : "Observing",
        threadId: snapshot.threadId,
        startedAt,
        completedAt: this.startNodeId === this.endNodeId ? snapshot.observedAt : undefined,
        snapshots: [startObservation],
      };
      this.emitState();
      this.markEndpointVerified("start");
      if (this.startNodeId === this.endNodeId) {this.markEndpointVerified("end");}
      if (!this.isActive()) {this.cleanupResources();}
      return;
    }

    const nextSnapshots = [...state.snapshots, { snapshot, observation }];
    if (nextSnapshots.length > MAX_OBSERVATION_SNAPSHOTS) {
      this.state = { ...state, snapshots: nextSnapshots.slice(-MAX_OBSERVATION_SNAPSHOTS) };
      this.emitState();
      this.finish("Incomplete", "snapshot-limit-reached");
      return;
    }
    if (isBreakpointStop && reachedEndpoint(snapshot, observation, state.end)) {
      this.state = {
        ...state,
        status: "Completed",
        completedAt: snapshot.observedAt,
        snapshots: nextSnapshots,
      };
      this.emitState();
      this.markEndpointVerified("end");
      this.cleanupResources();
      return;
    }
    this.state = { ...state, snapshots: nextSnapshots };
    this.emitState();
  }

  private markEndpointVerified(which: "start" | "end") {
    const endpoint = this.state[which];
    if (!endpoint) {return;}
    this.state = { ...this.state, [which]: { ...endpoint, breakpoint: "verified" } };
    this.emitState();
  }

  private onSourceChanged(uri: vscode.Uri) {
    const normalized = normalizeRuntimeSourcePath(uri.fsPath);
    if (!this.isActive() || !normalized) {return;}
    if (normalized === normalizeRuntimeSourcePath(this.state.start?.filePath) ||
        normalized === normalizeRuntimeSourcePath(this.state.end?.filePath)) {
      this.invalidate("endpoint-source-changed");
    }
  }

  private watchSource(filePath: string) {
    const directory = vscode.Uri.file(path.dirname(filePath));
    const watcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(directory, path.basename(filePath)),
    );
    this.sourceWatchers.push(watcher);
    this.sourceWatchDisposables.push(
      watcher.onDidChange((uri) => this.onSourceChanged(uri)),
      watcher.onDidDelete((uri) => this.onSourceChanged(uri)),
    );
  }

  private finish(status: "Cancelled" | "Incomplete", reason: string) {
    this.revision += 1;
    const endpoints = [this.state.start, this.state.end];
    this.state = {
      ...this.state,
      status,
      reason,
      completedAt: new Date().toISOString(),
      start: endpoints[0] && (endpoints[0].breakpoint === "pending" || endpoints[0].breakpoint === "reused-existing")
        ? { ...endpoints[0], breakpoint: endpoints[0].breakpoint === "pending" ? "unverified" : "reused-existing-unverified" }
        : endpoints[0],
      end: endpoints[1] && (endpoints[1].breakpoint === "pending" || endpoints[1].breakpoint === "reused-existing")
        ? { ...endpoints[1], breakpoint: endpoints[1].breakpoint === "pending" ? "unverified" : "reused-existing-unverified" }
        : endpoints[1],
    };
    this.emitState();
    this.cleanupResources();
    this.graph = undefined;
    this.startNodeId = undefined;
    this.endNodeId = undefined;
    this.targetSessionId = undefined;
  }

  private cleanupResources() {
    if (this.ownedBreakpoints.length) {vscode.debug.removeBreakpoints(this.ownedBreakpoints);}
    this.ownedBreakpoints = [];
    for (const watcher of this.sourceWatchers) {watcher.dispose();}
    this.sourceWatchers = [];
    for (const disposable of this.sourceWatchDisposables) {disposable.dispose();}
    this.sourceWatchDisposables = [];
  }
}
