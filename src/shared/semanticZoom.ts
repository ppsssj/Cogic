/**
 * Semantic Zoom (P17-A, four levels since P17-D): which level of information the canvas shows. Shared by the WebGL
 * and React Flow renderers so both decide the same level for the same zoom and history.
 *
 *   folder  — each leaf folder of the graph as one node, relations aggregated between folders
 *   file    — each file as its collapsed file group, relations aggregated between files (P17-B "Overview")
 *   symbol  — the analyzed code symbols in the user's group state (P17-B "Structure", the existing representation)
 *   detail  — Symbol plus signatures from the analysis (P17-B "Detail")
 *
 * The level is either decided from the camera zoom (Auto) or chosen by the user (Manual); a manual level ignores the
 * zoom. This is separate from edgeDetail.ts (a rendering-cost switch). A level never changes graph data, IDs, the
 * user's group state or the camera; what it draws is the shared projection in semanticProjection.ts.
 */

export type SemanticLod = "folder" | "file" | "symbol" | "detail";

/** Coarsest to finest. */
export const SEMANTIC_LODS: readonly SemanticLod[] = ["folder", "file", "symbol", "detail"];

/** Auto follows the camera zoom; a level keeps that level whatever the zoom. */
export type SemanticViewMode = "auto" | SemanticLod;

export const SEMANTIC_VIEW_MODES: readonly SemanticViewMode[] = ["auto", ...SEMANTIC_LODS];

export function parseSemanticViewMode(value: unknown): SemanticViewMode {
  return SEMANTIC_VIEW_MODES.includes(value as SemanticViewMode) ? (value as SemanticViewMode) : "auto";
}

/**
 * Provisional thresholds (P17-D), not tuned optima. Both renderers clamp zoom to 0.1–2.2. Each boundary is an
 * enter/exit hysteresis band, so a zoom held near one threshold does not flip the level.
 *
 * - file ↔ symbol 0.40 / 0.50 (P17-A): a code card's 13 px name is 5.2 px on screen at 0.40, 6.5 px at 0.50; below
 *   that symbols cannot be read and files are the useful unit.
 * - folder ↔ file 0.20 / 0.26 (new): a collapsed file card is 320 px wide with a 12 px name; at 0.26 it is 83 px with
 *   a 3.1 px name, at 0.20 64 px with 2.4 px — files can no longer be told apart by name and folders become the unit.
 *   Hono depth 2 fits at about 0.26 and stays at File; the 650-node fixture fits below 0.2 and opens at Folder.
 * - symbol ↔ detail 1.40 / 1.60 (P17-A): signatures need the 11 px secondary line at ≥ 15 px on screen.
 */
export type SemanticZoomThresholds = {
  folderEnter: number;
  folderExit: number;
  fileEnter: number;
  fileExit: number;
  detailEnter: number;
  detailExit: number;
};

export const SEMANTIC_ZOOM_THRESHOLDS: SemanticZoomThresholds = {
  folderEnter: 0.2,
  folderExit: 0.26,
  fileEnter: 0.4,
  fileExit: 0.5,
  detailEnter: 1.6,
  detailExit: 1.4,
};

/** The setting cogic.experimental.semanticZoom. From 0.1.0 Semantic Zoom is on unless the setting is explicitly
 * `false`. */
export const SEMANTIC_ZOOM_SETTING = "experimental.semanticZoom";

/** The default when the setting is not set (also the webview's state before the host sends the setting). */
export const DEFAULT_SEMANTIC_ZOOM_ENABLED = true;

/** Post-study B: how Auto decides the level. "fixed" = the zoom thresholds above (default, unchanged); "density" =
 * semanticDensity.ts (what is on screen, B6 comparison baseline); "adaptive" = semanticAdaptive.ts (B7: keep a level while it is readable). The default changes only with the author's approval. */
export type SemanticZoomPolicy = "fixed" | "density" | "adaptive";
export const SEMANTIC_ZOOM_POLICY_SETTING = "experimental.semanticZoomPolicy";
export const DEFAULT_SEMANTIC_ZOOM_POLICY: SemanticZoomPolicy = "fixed";
export function parseSemanticZoomPolicy(value: unknown): SemanticZoomPolicy {
  return value === "density" || value === "adaptive" ? value : DEFAULT_SEMANTIC_ZOOM_POLICY;
}

export function parseSemanticZoomEnabled(value: unknown): boolean {
  return value === false ? false : DEFAULT_SEMANTIC_ZOOM_ENABLED;
}

function usableZoom(zoom: number): boolean {
  return typeof zoom === "number" && Number.isFinite(zoom) && zoom > 0;
}

/** Boundary i lies between SEMANTIC_LODS[i] and [i + 1]: go finer at zoom ≥ up, coarser at zoom ≤ down. */
function boundaries(t: SemanticZoomThresholds) {
  return [
    { up: t.folderExit, down: t.folderEnter },
    { up: t.fileExit, down: t.fileEnter },
    { up: t.detailEnter, down: t.detailExit },
  ];
}

/** An explicit group drill advances one visible level at most, even when camera follow crosses several bands. */
function nextDrillLod(current: SemanticLod | null, zoom: number, t: SemanticZoomThresholds): SemanticLod {
  const index = SEMANTIC_LODS.indexOf(current ?? "symbol");
  return index < boundaries(t).length && zoom >= boundaries(t)[index].up ? SEMANTIC_LODS[index + 1] : (current ?? "symbol");
}

/**
 * The level for `zoom` given the current level. Without a current level (first camera) the decision starts from
 * Symbol, the default representation, and applies the enter rules. An unusable zoom (NaN, Infinity, zero or
 * negative) keeps the current level, or Symbol when there is none. Large jumps cross several levels at once.
 */
export function nextSemanticLod(
  current: SemanticLod | null,
  zoom: number,
  t: SemanticZoomThresholds = SEMANTIC_ZOOM_THRESHOLDS,
): SemanticLod {
  if (!usableZoom(zoom)) {return current ?? "symbol";}
  const b = boundaries(t);
  let i = SEMANTIC_LODS.indexOf(current ?? "symbol");
  while (i < b.length && zoom >= b[i].up) {i++;}
  while (i > 0 && zoom <= b[i - 1].down) {i--;}
  return SEMANTIC_LODS[i];
}

/**
 * PIT-02E: how a framing (show the whole graph) chooses its level, for every renderer. A level changes the layout and
 * the layout decides the zoom that fits it, so following the zoom has no fixed point for some graphs. A framing
 * therefore starts at Symbol whatever the current level, and keeps stepping while the drawn level could not be read at
 * the zoom that fits its own layout: Symbol -> File -> Folder. A graph that fits large enough goes to Detail. Returns
 * the level to lay out next, or null when `level` stands. At most two steps, and no dependence on history.
 */
export const FRAMING_START_LOD: SemanticLod = "symbol";

export function framingStep(level: SemanticLod, fitZoom: number, t: SemanticZoomThresholds = SEMANTIC_ZOOM_THRESHOLDS): SemanticLod | null {
  if (!usableZoom(fitZoom)) {return null;}
  if (level === "symbol") {return fitZoom <= t.fileEnter ? "file" : fitZoom >= t.detailEnter ? "detail" : null;}
  return level === "file" && fitZoom <= t.folderEnter ? "folder" : null;
}

/** The level a framing settles on, decided before anything is drawn: `fitZoomAt` is the zoom at which that level's own
 * layout fits the pane. Depends on nothing but its arguments, so the current level and camera cannot change it. */
export function framingLevel(fitZoomAt: (level: SemanticLod) => number, thresholds: SemanticZoomThresholds): SemanticLod {
  let level = FRAMING_START_LOD;
  for (let next = framingStep(level, fitZoomAt(level), thresholds); next; next = framingStep(level, fitZoomAt(level), thresholds)) {
    level = next;
    if (level === "detail") {break;}
  }
  return level;
}

export function validThresholds(t: SemanticZoomThresholds): boolean {
  const order = [t.folderEnter, t.folderExit, t.fileEnter, t.fileExit, t.detailExit, t.detailEnter];
  return order.every(usableZoom) && order.every((v, i) => i === 0 || order[i - 1] < v);
}

export type SemanticZoomSource = "reactflow" | "webgl";
export type SemanticZoomSuspension = "export" | "trace" | "runtime" | null;

export type SemanticZoomState = {
  enabled: boolean;
  suspended: SemanticZoomSuspension;
  /** Auto or the level the user chose. */
  mode: SemanticViewMode;
  /** The level the zoom history decides (Auto's level), tracked even while disabled, suspended or manual. */
  lod: SemanticLod | null;
  /** What renderers draw: null means the existing representation (disabled, suspended or no camera yet in Auto). */
  applied: SemanticLod | null;
  source: SemanticZoomSource | null;
  zoom: number | null;
  /** Changes of the tracked (Auto) level after the first decision. */
  transitions: number;
  /** Changes of the applied level (what listeners heard), any cause. */
  appliedChanges: number;
  /** Auto's camera-derived LOD is held until an ordinary wheel zoom after geometric zoom ends. */
  geometricLodHeld: boolean;
  /** Auto's LOD is held at the level a camera framing chose, until the next user action on the view. */
  framingLodHeld: boolean;
  /** Auto's LOD is held while at least one graph node remains selected. */
  selectionLodHeld: boolean;
  /** A short-lived explicit group drill may advance Auto once despite Selection Lock. */
  selectionDrillPending: boolean;
  /** True only while the user is actively holding Alt/Option after a geometric zoom input. */
  geometricZoomActive: boolean;
  ignoredZooms: number;
  /** Time spent in listeners for the last applied-level change (ms): the synchronous cost of a transition. */
  lastPublishMs: number | null;
  /** performance.now() of the last applied-level change. */
  lastChangeAt: number | null;
  /** The last tracked zooms (newest last), for diagnostics: how a level was reached. */
  recent: Array<{ via: "attach" | "zoom"; source: SemanticZoomSource; zoom: number; lod: SemanticLod }>;
};

/**
 * One per canvas mount, kept across renderer switches and WebGL context-loss fallback so the level, its hysteresis
 * and the view mode carry over. Renderers report zoom only after CanvasPane has attached them, that is after their
 * first real camera; a renderer's default zoom before that is ignored. Listeners hear only changes of the applied
 * level, so frames without a transition (and every zoom in a manual level) cost one comparison.
 */
export function createSemanticZoom(thresholds: SemanticZoomThresholds = SEMANTIC_ZOOM_THRESHOLDS) {
  if (!validThresholds(thresholds)) {throw new Error("invalid semantic zoom thresholds");}
  const state: SemanticZoomState = {
    enabled: false, suspended: null, mode: "auto", lod: null, applied: null, source: null, zoom: null, transitions: 0,
    appliedChanges: 0, geometricLodHeld: false, framingLodHeld: false, selectionLodHeld: false, selectionDrillPending: false, geometricZoomActive: false,
    ignoredZooms: 0, lastPublishMs: null, lastChangeAt: null, recent: [],
  };
  /** Post-study B: the level decision. Fixed thresholds unless a density decision is set (setDecision). */
  let decision: ((current: SemanticLod | null, zoom: number) => SemanticLod) | null = null;
  const decide = (current: SemanticLod | null, zoom: number): SemanticLod => decision ? decision(current, zoom) : nextSemanticLod(current, zoom, thresholds);
  const listeners = new Set<(applied: SemanticLod | null) => void>();
  const stateListeners = new Set<() => void>();
  let pendingWheel: { source: SemanticZoomSource; geometric: boolean; token: number } | null = null;
  let wheelToken = 0;
  let selectionDrillToken = 0;
  let selectionLod: SemanticLod | null = null;
  const effective = () => {
    if (!state.enabled || state.suspended) {return null;}
    return state.mode === "auto" ? state.lod : state.mode;
  };
  const publish = () => {
    const next = effective();
    if (next === state.applied) {return;}
    state.applied = next;
    state.appliedChanges++;
    const t0 = performance.now();
    state.lastChangeAt = t0;
    for (const listener of [...listeners]) {listener(next);}
    state.lastPublishMs = performance.now() - t0;
  };
  /** PIT-02E: a zoom step never changes the level against its own direction (a framed level can sit outside its zoom
   * band), and a camera report without a zoom change (a pan) changes nothing. */
  const followZoom = (current: SemanticLod | null, previous: number | null, zoom: number): SemanticLod => {
    // A pan reports the same zoom and can change nothing: skip the decision (a density decision reads the layout).
    if (current !== null && previous !== null && zoom === previous) {return current;}
    const next = decide(current, zoom);
    if (current === null || previous === null) {return next;}
    const finer = SEMANTIC_LODS.indexOf(next) - SEMANTIC_LODS.indexOf(current);
    return (zoom > previous && finer >= 0) || (zoom < previous && finer <= 0) ? next : current;
  };
  const track = (zoom: number, via: "attach" | "zoom") => {
    if (!usableZoom(zoom) || !state.source) {
      state.ignoredZooms++;
      return;
    }
    const previousZoom = state.zoom;
    state.zoom = zoom;
    const intent = pendingWheel?.source === state.source ? pendingWheel : null;
    if (intent && previousZoom !== zoom) {
      pendingWheel = null;
      if (intent.geometric && state.enabled && state.mode === "auto") {state.geometricLodHeld = true;}
      else if (!intent.geometric) {state.geometricLodHeld = false;}
    }
    const drillThroughSelectionLock = state.mode === "auto" && state.selectionLodHeld && state.selectionDrillPending && !state.geometricLodHeld;
    const locked = state.mode === "auto" && (state.geometricLodHeld || state.framingLodHeld || (state.selectionLodHeld && !drillThroughSelectionLock));
    const next = locked
      ? (state.selectionLodHeld ? selectionLod ?? state.lod ?? "symbol" : state.lod ?? "symbol")
      : drillThroughSelectionLock ? nextDrillLod(state.lod, zoom, thresholds)
        : via === "zoom" ? followZoom(state.lod, previousZoom, zoom) : decide(state.lod, zoom);
    if (next !== state.lod) {
      if (state.lod !== null) {state.transitions++;}
      state.lod = next;
      if (drillThroughSelectionLock) {
        selectionLod = next;
        state.selectionDrillPending = false;
        selectionDrillToken++;
      }
    }
    state.recent.push({ via, source: state.source, zoom, lod: next });
    if (state.recent.length > 24) {state.recent.shift();}
    publish();
    for (const listener of [...stateListeners]) {listener();}
  };
  const canHoldFraming = () => state.enabled && !state.suspended && state.mode === "auto" && !state.selectionLodHeld && !state.geometricLodHeld;
  return {
    thresholds,
    /** Replace the level decision (density policy) or restore the fixed thresholds with null. Holds, the direction
     * guard and the pan no-op are unchanged; the next camera report decides again. */
    setDecision(next: ((current: SemanticLod | null, zoom: number) => SemanticLod) | null) {
      decision = next;
    },
    /** False while the user, a selection or the setting decides the level: a framing then only moves the camera. */
    canHoldFraming,
    get state(): Readonly<SemanticZoomState> {
      return state;
    },
    get applied() {
      return state.applied;
    },
    /** A renderer's camera is established: from now on its zoom reports count. */
    attach(source: SemanticZoomSource, zoom: number) {
      state.source = source;
      track(zoom, "attach");
    },
    /** A renderer's zoom; ignored unless it is the attached renderer. */
    updateZoom(source: SemanticZoomSource, zoom: number) {
      if (source !== state.source) {
        state.ignoredZooms++;
        return;
      }
      track(zoom, "zoom");
    },
    /** Wheel capture on React Flow marks the next synchronous camera report; WebGL uses the same path. */
    noteWheelInput(source: SemanticZoomSource, geometric: boolean) {
      state.framingLodHeld = false;
      const token = ++wheelToken;
      pendingWheel = { source, geometric, token };
      if (geometric && state.enabled && state.mode === "auto") {
        state.geometricZoomActive = true;
        for (const listener of [...stateListeners]) {listener();}
      } else if (!geometric && state.geometricZoomActive) {
        state.geometricZoomActive = false;
        for (const listener of [...stateListeners]) {listener();}
      }
      return token;
    },
    clearPendingWheel(token: number) {
      if (pendingWheel?.token === token) {
        const geometric = pendingWheel.geometric;
        pendingWheel = null;
        if (geometric) {
          state.geometricZoomActive = false;
          for (const listener of [...stateListeners]) {listener();}
        }
      }
    },
    setGeometricZoomActive(active: boolean) {
      if (state.geometricZoomActive === active) {return;}
      state.geometricZoomActive = active;
      for (const listener of [...stateListeners]) {listener();}
    },
    setSelectionLocked(locked: boolean) {
      if (state.selectionLodHeld === locked) {return;}
      if (locked) {selectionLod = state.mode === "auto" ? state.lod ?? "symbol" : state.mode;}
      state.selectionLodHeld = locked;
      if (!locked) {
        selectionLod = null;
        state.selectionDrillPending = false;
        selectionDrillToken++;
      }
      if (state.mode === "auto" && !state.geometricLodHeld && !state.framingLodHeld && !locked && state.zoom !== null) {
        const next = decide(state.lod, state.zoom);
        if (next !== state.lod) {
          if (state.lod !== null) {state.transitions++;}
          state.lod = next;
        }
        publish();
      }
      for (const listener of [...stateListeners]) {listener();}
    },
    /** Permit an explicit Auto group-follow camera intent to cross one LOD boundary while nodes stay selected. */
    requestSelectionDrill() {
      const token = ++selectionDrillToken;
      state.framingLodHeld = false;
      state.selectionDrillPending = state.mode === "auto";
      for (const listener of [...stateListeners]) {listener();}
      return token;
    },
    /** Cancels an unconsumed drill request so later unrelated camera input remains Selection-Locked. */
    cancelSelectionDrill(token: number) {
      if (token !== selectionDrillToken || !state.selectionDrillPending) {return;}
      state.selectionDrillPending = false;
      selectionDrillToken++;
      for (const listener of [...stateListeners]) {listener();}
    },
    /** PIT-02D: take `lod` as Auto's level and keep it while the framing camera moves and afterwards. */
    holdFraming(lod: SemanticLod): boolean {
      if (!canHoldFraming()) {return false;}
      state.framingLodHeld = true;
      if (lod !== state.lod) {
        if (state.lod !== null) {state.transitions++;}
        state.lod = lod;
      }
      publish();
      for (const listener of [...stateListeners]) {listener();}
      return true;
    },
    /** A user action on the view: the next zoom decides the level again. The level does not change by itself. */
    releaseFraming() {
      state.framingLodHeld = false;
    },
    resetLodHolds() {
      const changed = state.geometricLodHeld || state.geometricZoomActive || state.selectionDrillPending;
      state.framingLodHeld = false;
      state.geometricLodHeld = false;
      state.geometricZoomActive = false;
      state.selectionDrillPending = false;
      selectionDrillToken++;
      pendingWheel = null;
      if (state.mode === "auto" && !state.selectionLodHeld && state.zoom !== null) {
        const next = decide(state.lod, state.zoom);
        if (next !== state.lod) {
          if (state.lod !== null) {state.transitions++;}
          state.lod = next;
        }
        publish();
      }
      if (changed) {for (const listener of [...stateListeners]) {listener();}}
    },
    subscribeState(listener: () => void) {
      stateListeners.add(listener);
      return () => { stateListeners.delete(listener); };
    },
    setEnabled(enabled: boolean) {
      if (!enabled) {
        state.framingLodHeld = false;
        state.geometricLodHeld = false;
        state.geometricZoomActive = false;
        state.selectionDrillPending = false;
        selectionDrillToken++;
        pendingWheel = null;
      }
      state.enabled = enabled;
      if (enabled && state.mode === "auto" && !state.selectionLodHeld && state.zoom !== null) {
        const next = decide(state.lod, state.zoom);
        if (next !== state.lod) {
          if (state.lod !== null) {state.transitions++;}
          state.lod = next;
        }
      }
      publish();
      for (const listener of [...stateListeners]) {listener();}
    },
    setSuspended(reason: SemanticZoomSuspension) {
      if (reason && state.selectionDrillPending) {
        state.selectionDrillPending = false;
        selectionDrillToken++;
      }
      state.suspended = reason;
      publish();
    },
    /** Auto applies the tracked level of the current zoom; a level is kept until the mode changes again. */
    setMode(mode: SemanticViewMode) {
      if (state.mode !== mode) {
        state.framingLodHeld = false;
        state.geometricLodHeld = false;
        state.geometricZoomActive = false;
        pendingWheel = null;
        state.selectionDrillPending = false;
        selectionDrillToken++;
        if (mode !== "auto" && state.selectionLodHeld) {selectionLod = mode;}
        if (mode === "auto") {
          if (state.selectionLodHeld && selectionLod) {
            state.lod = selectionLod;
          } else if (state.zoom !== null) {
            const next = decide(state.lod, state.zoom);
            if (next !== state.lod) {
              if (state.lod !== null) {state.transitions++;}
              state.lod = next;
            }
          }
        }
      }
      state.mode = mode;
      publish();
      for (const listener of [...stateListeners]) {listener();}
    },
    subscribe(listener: (applied: SemanticLod | null) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type SemanticZoom = ReturnType<typeof createSemanticZoom>;
