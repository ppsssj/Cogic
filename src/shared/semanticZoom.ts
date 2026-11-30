/**
 * P17-A Semantic Zoom: which level of information the canvas shows, decided from the camera zoom. Shared by the
 * React Flow and WebGL renderers so both decide the same level for the same zoom and history.
 *
 * This is separate from edgeDetail.ts, which is a rendering-cost switch (simplified edge strokes when zoomed far
 * out). Semantic LOD is about information: what a card shows. Neither changes graph data, IDs, topology, group
 * state, layout or the camera; a level only changes how already-present information is drawn.
 *
 * The levels and thresholds are an experimental foundation. What each level shows is decided after the G1.2 user
 * evaluation; until then only non-essential secondary text changes (see P17_HANDOFF.md).
 */

export type SemanticLod = "overview" | "structure" | "detail";

export const SEMANTIC_LODS: readonly SemanticLod[] = ["overview", "structure", "detail"];

/**
 * Provisional thresholds, not tuned optima. Both renderers clamp zoom to 0.1–2.2. Card secondary text is 11 px
 * (class rows 10 px): at 0.40 it is about 4.4 px on screen and unreadable; at 0.50 about 5.5 px. Observed fits:
 * small fixture about 1.0–1.2, Hono depth 2 about 0.26; Focus Selection uses 1.2. Each pair is an enter/exit
 * hysteresis band, so a zoom held near one threshold does not flip the level.
 */
export type SemanticZoomThresholds = {
  overviewEnter: number;
  overviewExit: number;
  detailEnter: number;
  detailExit: number;
};

export const SEMANTIC_ZOOM_THRESHOLDS: SemanticZoomThresholds = {
  overviewEnter: 0.4,
  overviewExit: 0.5,
  detailEnter: 1.6,
  detailExit: 1.4,
};

/** The hidden experimental setting cogic.experimental.semanticZoom; off unless set to true. */
export const SEMANTIC_ZOOM_SETTING = "experimental.semanticZoom";

export function parseSemanticZoomEnabled(value: unknown): boolean {
  return value === true;
}

function usableZoom(zoom: number): boolean {
  return typeof zoom === "number" && Number.isFinite(zoom) && zoom > 0;
}

/**
 * The level for `zoom` given the current level. Without a current level (first camera) the decision starts from
 * Structure, the default representation, and applies the enter rules. An unusable zoom (NaN, Infinity, zero or
 * negative) keeps the current level, or Structure when there is none.
 */
export function nextSemanticLod(
  current: SemanticLod | null,
  zoom: number,
  t: SemanticZoomThresholds = SEMANTIC_ZOOM_THRESHOLDS,
): SemanticLod {
  if (!usableZoom(zoom)) {return current ?? "structure";}
  switch (current ?? "structure") {
    case "overview":
      if (zoom < t.overviewExit) {return "overview";}
      return zoom >= t.detailEnter ? "detail" : "structure";
    case "detail":
      if (zoom > t.detailExit) {return "detail";}
      return zoom <= t.overviewEnter ? "overview" : "structure";
    default:
      if (zoom <= t.overviewEnter) {return "overview";}
      if (zoom >= t.detailEnter) {return "detail";}
      return "structure";
  }
}

export function validThresholds(t: SemanticZoomThresholds): boolean {
  return [t.overviewEnter, t.overviewExit, t.detailEnter, t.detailExit].every(usableZoom) &&
    t.overviewEnter < t.overviewExit && t.overviewExit < t.detailExit && t.detailExit < t.detailEnter;
}

export type SemanticZoomSource = "reactflow" | "webgl";
export type SemanticZoomSuspension = "export" | "trace" | "runtime" | null;

export type SemanticZoomState = {
  enabled: boolean;
  suspended: SemanticZoomSuspension;
  /** The level the zoom history decides, tracked even while disabled or suspended. */
  lod: SemanticLod | null;
  /** What renderers draw: null means the existing representation (disabled, suspended or no camera yet). */
  applied: SemanticLod | null;
  source: SemanticZoomSource | null;
  zoom: number | null;
  transitions: number;
  ignoredZooms: number;
  /** Time spent in listeners for the last applied-level change (ms): the synchronous cost of a transition. */
  lastPublishMs: number | null;
  /** performance.now() of the last applied-level change. */
  lastChangeAt: number | null;
  /** The last tracked zooms (newest last), for diagnostics: how a level was reached. */
  recent: Array<{ via: "attach" | "zoom"; source: SemanticZoomSource; zoom: number; lod: SemanticLod }>;
};

/**
 * One per canvas mount, kept across renderer switches and WebGL context-loss fallback so the level and its
 * hysteresis carry over. Renderers report zoom only after CanvasPane has attached them, that is after their
 * first real camera (fit or the kept camera of a switch); a renderer's default zoom before that is ignored.
 * Listeners hear only changes of the applied level, so frames without a transition cost one comparison.
 */
export function createSemanticZoom(thresholds: SemanticZoomThresholds = SEMANTIC_ZOOM_THRESHOLDS) {
  if (!validThresholds(thresholds)) {throw new Error("invalid semantic zoom thresholds");}
  const state: SemanticZoomState = {
    enabled: false, suspended: null, lod: null, applied: null, source: null, zoom: null, transitions: 0, ignoredZooms: 0, lastPublishMs: null, lastChangeAt: null, recent: [],
  };
  const listeners = new Set<(applied: SemanticLod | null) => void>();
  const effective = () => (state.enabled && !state.suspended ? state.lod : null);
  const publish = () => {
    const next = effective();
    if (next === state.applied) {return;}
    state.applied = next;
    const t0 = performance.now();
    state.lastChangeAt = t0;
    for (const listener of [...listeners]) {listener(next);}
    state.lastPublishMs = performance.now() - t0;
  };
  const track = (zoom: number, via: "attach" | "zoom") => {
    if (!usableZoom(zoom) || !state.source) {
      state.ignoredZooms++;
      return;
    }
    state.zoom = zoom;
    const next = nextSemanticLod(state.lod, zoom, thresholds);
    if (next !== state.lod) {
      if (state.lod !== null) {state.transitions++;}
      state.lod = next;
    }
    state.recent.push({ via, source: state.source, zoom, lod: next });
    if (state.recent.length > 24) {state.recent.shift();}
    publish();
  };
  return {
    thresholds,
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
    setEnabled(enabled: boolean) {
      state.enabled = enabled;
      publish();
    },
    setSuspended(reason: SemanticZoomSuspension) {
      state.suspended = reason;
      publish();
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
