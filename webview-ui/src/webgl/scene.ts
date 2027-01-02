// P16 WebGL graph scene (PixiJS 8). Draws the same React Flow node/edge arrays CanvasPane builds, in the same
// order React Flow paints them: all nodes (by style zIndex, then array order), then all edges (by edge zIndex)
// above them, then edge labels and aggregate badges on top. Renders on demand only.
import "pixi.js/unsafe-eval";
import {
  Container,
  FillGradient,
  Graphics,
  NineSliceSprite,
  RendererType,
  RenderTexture,
  Sprite,
  CanvasSource,
  Texture,
  type Renderer,
} from "pixi.js";
import { getViewportForBounds } from "reactflow";
import { badgeShownInOverview, createLowDetailMode, createOverviewBadgeMode } from "../../../src/shared/edgeDetail";
import { resolveGroupBodyHit } from "../../../src/shared/groupBodyHit";
import { groupBodyStale } from "../../../src/shared/layoutTransition";
import { AMBIGUOUS_PX, EDGE_HIT_TOLERANCE_PX, EdgeHitIndex } from "../../../src/shared/edgeHitIndex";
import { hideEdgeTip, moveEdgeTip, showEdgeTip } from "../edgeHoverTip";
import type { SemanticLod, SemanticZoom } from "../../../src/shared/semanticZoom";
import { DENSITY_PARAMS, secondaryVisible, type DensityParams } from "../../../src/shared/semanticDensity";
import { cardGrowthOf, cardLevelOf, labelStepOf, labelStepStable, type LabelParams } from "../../../src/shared/semanticAdaptive";
import { opticalWeightAdd } from "../../../src/shared/opticalSizing";
import { cardRoomStats } from "../../../src/shared/cardGeometry";
import { getScrollTuning, subscribeScrollTuning } from "../../../src/shared/scrollTuning";
import { DEFAULT_STRUCTURE, evaluateStructure, gestureFavour, type StructureFile, type StructureState } from "../../../src/shared/fileStructure";
import { nameRoom, nameWanted, resolveNameCollisions, screenNameAllowed, visibleCentre, wantedNamePx, DEFAULT_GROUP_NAME, type NameRect } from "../../../src/shared/groupName";
import { dataArrived, initialAdoption, setGated, wantLayer, type Adoption } from "../../../src/shared/levelAdoption";
import { advanceProgress, newProgressState } from "../../../src/shared/fileProgress";
import { relationPresentation } from "../../../src/shared/relationPolicy";
import { decideOpenFolders, folderRevealCandidate, type FolderFootprint } from "../../../src/shared/folderReveal";
import { confidenceOf, effectGate, interestOf, occupancyScore, readableBoost, regionalBand, startMultiplier } from "../../../src/shared/regionalZoom";
import { cardReachable, interactiveLayer, nameVisibility, reveal, scrollProgress, type ScrollBand, type ScrollHold } from "../../../src/shared/scrollZoom";
import { FOCUS_EMPHASIS_ADAPTIVE, FOCUS_EMPHASIS_LEGACY, type FocusEmphasis } from "../../../src/shared/focusEmphasis";
import { nominalFontPx, propsLabelVisible, type PropsEdgeLabel } from "../../../src/shared/jsxPropsEdgeLabel";
import { labelWorldScale } from "../../../src/shared/edgeAnchors";
import { cardSpriteScale, paintedCardSize } from "../../../src/shared/cardGeometry";
import { exitXFor, rightSideSourceOf, sameCardXFor, type RouteEnd } from "../../../src/shared/edgeRoute";
import { measureGeometry, type MetricEdge, type Obstacle } from "../../../src/shared/geometryMetrics";
import type { EdgePortData } from "../components/routedEdge";
import { minZoomFor, easeInOutCubic, easeOutCubic, edgeFade, wipeLegDuration, wipeLegPosition, edgeRoles, frameAlpha, lerpBox, planNodes, prefersReducedMotion, transitionDuration, type ElementRole, type NodePlan, type TransitionKind, type TreeBox } from "../../../src/shared/transitionMath";
import { Atlas, resolutionBucket } from "./atlas";
import { acquireRenderer, destroyRenderer } from "./warmRenderer";
import { injectFault } from "./fault";
import { EdgeMeshes, intersectsEdge, sampleEdge, tessellateEdge, tessellateArrow, type EdgeMeshEntry } from "./edgeMeshes";
import { boxOverflow, paintBox, parseColor, rgbaString, toPixi, type BoxStyle, type LinearGradient } from "./css";
import { getRouteRefiner, reportHeaderWidth, scheduleRouteDrain, setCenterLabels, subscribeRouteRefiner } from "../routeRefinerStore";
import { getLabelBlocked, labelObstaclesVersion, subscribeLabelPlacement } from "../labelPlacementStore";
import { badgeKindText, labelWrapLines, placeLabels, type LabelItem, type LabelPlacement } from "../../../src/shared/edgeLabel";
import { ROUTE_HEADER_LEFT } from "../../../src/shared/routeRefiner";
import type { Cmd } from "../../../src/shared/pathGeometry";
import { commandsToPath } from "../../../src/shared/edgeRoute";
import { escapeXml, scrubLabelPath } from "../../../src/shared/exportPortable";
import { SvgContext, SvgPath } from "./svgContext";
import { routedEdgePath, endAngle, flatten, parseDash, traceArrow, traceDashes, tracePath, type EdgeGeometry, type Pt } from "./edges";
import { badgeParts, buildVNodes, edgeLabelLinesSize, edgeLabelRowsSize, edgeLabelWidth, handleAnchor, paintAggregateBadge, paintCode, paintEdgeLabel, paintEdgeLabelLines, paintEdgeLabelRows, paintHeader, groupNameInfo, measureGroupName, paintGroupName, type BadgeInfo, type Box, type ChildItem, type FlowEdge, type FlowNode, type VNode, paintCodeMark } from "./model";
import { GraphKeyboard, type KeyboardControl } from "./keyboard";
import { StyleProbe } from "./styleProbe";

export type Viewport = { x: number; y: number; zoom: number };

const EMPTY_FOLDERS: ReadonlySet<string> = new Set();
type WipeSnapshot = { id: string; kind: "file" | "folder"; states: string; collapsed: boolean; w: number; h: number; header: { x: number; y: number; w: number; h: number }; margin: number; tex: Texture };
type WipeGroup = { from: number; to: number; dur: number; start: number; tNow: number; xbNow: number; oldHeader: Sprite; id: string; left: number; right: number; top: number; bottom: number; hide: boolean; oldLayer: Container; maskLeft: Graphics; maskRight: Graphics; masked: Container[]; display: Container; header: Sprite | undefined };

export type SceneCallbacks = {
  onNodeClick: (event: MouseEvent, node: FlowNode) => void;
  onNodeHover?: (nodeId: string | null) => void;
  onNodeDoubleClick: (event: MouseEvent, node: FlowNode) => void;
  onNodeContextMenu: (event: MouseEvent, node: FlowNode) => void;
  onPaneClick: (event: MouseEvent) => void;
  onMoveEnd?: (viewport: Viewport) => void;
  onError?: (error: unknown) => void;
  onLowDetailChange?: (low: boolean) => void;
  /** B7: how much larger the plain cards' names can be drawn in their own cards (25th percentile and median of the room), when cards of that kind exist. */
  onCardRoom?: (room: { p25: number; median: number }) => void;
  /** Scroll-linked zoom: the progress of the File -> Symbol picture changed (1 = the Symbol layer itself). */
  onBlendProgress?: (p: number) => void;
  /** Regional Folder -> File: the folder ids ("folder:<path>") that show their files now (empty outside the Folder layer). */
  onRegionalFolders?: (ids: ReadonlySet<string>) => void;
  onRegionalFiles?: (ids: ReadonlySet<string>) => void;
  /** P18-E: an edge was clicked (or activated from the keyboard); `others`: edges under the pointer just as close */
  onEdgeClick?: (event: MouseEvent | KeyboardEvent | null, edgeId: string, others: string[]) => void;
  /** P18-E: the one-line tooltip text for a hovered edge, or null for none */
  edgeTip?: (edgeId: string, others: string[]) => string | null;
};

type AggregateData = {
  id: string;
  kind: string;
  kindLabel?: string;
  source: string;
  target: string;
  members: unknown[];
  selected: boolean;
  muted?: boolean;
  focusRelatedIds?: string[];
  focusedLabel?: string;
  onSelect: (selection: { id: string; kind: string; source: string; target: string; members: unknown[] }) => void;
};

type NodeDisplay = {
  /** Measurement: the name scale this card's texture really got (limited by the card's own room). */
  nameScale?: number;
  key: string;
  container: Container;
  sprite?: Sprite; // code card or group header
  body?: Graphics;
  shadow?: NineSliceSprite;
  texKey?: string;
  /** P17-F: the size the group body was last drawn at (redrawn while a transition resizes the group). */
  bodySize?: { w: number; h: number };
  /** Scroll-linked zoom: a card's sprite is drawn scaled / faded (restored to full when the blend ends). */
  blended?: boolean;
  /** Scroll-linked zoom: the card's full texture (name, icon, caption) as a second layer that fades in over its mark while the card becomes readable. */
  nameSprite?: Sprite;
  nameKey?: string;
  /** Scroll-linked zoom: a file's closed look (its name and summary in the middle, its closed body) under the open look, while the Symbol layer is coming in. */
  closed?: { key: string; container: Container; body: Graphics; sprite: Sprite; vnode: VNode; texKey?: string };
  transition?: {
    mode: string;
    start: number;
    duration: number;
    offset: number;
    from: { alpha: number; scale: number; offset: number };
    to: { alpha: number; scale: number; offset: number };
  };
};

type LabelDisplay = {
  sprite: Sprite;
  x: number;
  y: number;
  offsetY: number;
  /** P17-F.1: the edge this label belongs to (sprite reuse across rebuilds). */
  edgeId?: string;
  screenScale: boolean; // true: constant screen size; P17-F.1: no label uses it (badges are world-space like nodes)
  w: number;
  h: number;
  margin: number;
  texKey: string;
  paint: (ctx: CanvasRenderingContext2D, hover: boolean) => void;
  badge?: { info: BadgeInfo; agg: AggregateData; /** the text the badge is drawn with (diagnostics) */ shown?: string };
  alpha: number;
  covered?: boolean;
  /** P18-E follow-up: hidden by the overview rule (part of `covered`) */
  zoomHidden?: boolean;
  /** the rows of a props label (diagnostics) */
  propsLines?: string[];
};

type Hit =
  | { type: "badge"; label: LabelDisplay }
  | { type: "child"; node: VNode; item: ChildItem }
  | { type: "header"; node: VNode }
  | { type: "node"; node: VNode }
  | { type: "edge"; edge: FlowEdge; others: string[] }
  | { type: "pane" };

export type SceneStats = {
  renderer: string;
  rendererType: number;
  webglVersion: number | null;
  gpu: string | null;
  frames: number;
  lastFrameMs: number;
  lastDrawCalls: number;
  buildMs: { vnodes: number; nodes: number; edges: number; labels: number; total: number };
  firstFrameAt: number | null;
  setDataAt: number | null;
  /** P16-D: one-time initialization costs, in ms (performance.now() for the *At fields). */
  init: {
    createdAt: number;
    rendererMs: number | null; // autoDetectRenderer: WebGL context and Pixi systems (near 0 with a warm renderer)
    warmRenderer: boolean | null; // the renderer was created and its programs compiled before the graph arrived
    setupMs: number | null; // the rest of init(): listeners, layers
    readyAt: number | null;
    firstSetData: { at: number; vnodesMs: number; nodesMs: number; edgesMs: number; totalMs: number } | null;
    firstFrame: { at: number; prepMs: number; renderMs: number; totalMs: number; atlasPaints: number; atlasPaintMs: number; atlasUploads: number; atlasResolution: number } | null;
    firstFramePresentedAt: number | null; // the following animation frame: the canvas has been composited
  };
  nodes: number;
  edges: number;
  visibleNodes: number;
  atlas: { resolution: number; pages: number; bytes: number; entries: number; paints: number; paintMs: number; uploads: number };
  uiAtlas: { resolution: number; pages: number; bytes: number; entries: number };
  edgeVertices: number; // Legacy field: SVG path commands, not GPU vertices.
  edgeWork: {
    setData: number; rebuilds: number; graphics: number; contexts: number; dashSegments: number;
    created: number; removedWithoutDestroy: number; disposed: number;
    routesBuilt: number; routesReused: number; labelRefreshes: number; labelsReused?: number;
    mesh: (ReturnType<EdgeMeshes["stats"]> & { visible: number }) | null;
  };
  motion: { dash: boolean; markers: number };
  contextLost: number;
  lowDetail: boolean;
  viewport: Viewport;
  /** Collapsed file/folder groups currently drawn. */
  collapsed: number;
  /** P17-A Semantic Zoom: applied level (null = existing representation), changes heard, node rebuilds. */
  semantic: { applied: SemanticLod | null; changes: number; nodeRebuilds: number };
  /** P17-F transitions: counts, the running kind, the last one's plan size. */
  transitions: { started: number; interrupted: number; completed: number; frames: number; active: TransitionKind | null; last: Record<string, unknown> | null; rebuildMs: number; rebuildMaxMs: number; stepMs: number; breakdown: EdgeBreakdown; refines: number; refineMs: number; refineMaxMs: number };
  /** P18-C3C: frames that drew a refiner swap (its final routes): CPU edge rebuild (route keys, tessellation, mesh upload), render submit, whole frame */
  swap: { count: number; last: { rebuildMs: number; renderMs: number; frameMs: number; edges: number } | null; maxRebuildMs: number; maxRenderMs: number; maxFrameMs: number };
  /** P18-E: the edge hit index (syncs, cost) and queries; `recent`: the last query times (ms) and candidate counts */
  edgeHit: { syncs: number; setCalls: number; lastSyncMs: number; maxSyncMs: number; totalSyncMs: number; edges: number; segments: number; queries: number; maxSliceMs?: number; lastSlices?: number; recent?: { ms: number[]; candidates: number[] } };
  /** P18-D: the last label placement pass (labelled edges, ms) and how many passes ran */
  labelPlacement?: { count: number; ms: number; passes: number; /** labels that found no clear position on their route (overlap something) */ unclear?: number; /** labels drawn beside their route with a leader line, and labels in their two-line form */ leaders?: number; wrapped?: number };
};

/**
 * P18-C1: where a transition frame's edge rebuild goes (accumulated over transition rebuilds; ms and counts).
 * anchor: handle anchors and route ends; route: canonical route (src/shared/edgeRoute.ts); tessellate: stroke and
 * arrow meshes; mesh: chunk buffers (allocation, in-place writes, GPU upload scheduling); other: style, labels, the rest.
 */
export type EdgeBreakdown = {
  rebuilds: number; edges: number; routesBuilt: number; routesReused: number;
  anchorMs: number; routeMs: number; tessellateMs: number; meshMs: number; otherMs: number;
  chunkInPlace: number; chunkRebuilt: number;
};
const emptyBreakdown = (): EdgeBreakdown => ({ rebuilds: 0, edges: 0, routesBuilt: 0, routesReused: 0, anchorMs: 0, routeMs: 0, tessellateMs: 0, meshMs: 0, otherMs: 0, chunkInPlace: 0, chunkRebuilt: 0 });

/** P18-C1: the few edge colours and dash patterns parsed once, not per edge and frame (read-only results). */
/** Added to the placement priority of a label or badge that belongs to the Focus (or a selected relation): placed first, it gets the best position on its route. */
const FOCUS_LABEL_PRIORITY = 1000;
const pixiColors = new Map<string, ReturnType<typeof toPixi>>();
function edgeColor(css: string) {
  let v = pixiColors.get(css);
  if (!v) { v = toPixi(css); if (pixiColors.size < 512) pixiColors.set(css, v); }
  return v;
}
const dashes = new Map<string, number[] | null>();
function edgeDash(css: string | undefined) {
  if (css === undefined) return null;
  let v = dashes.get(css);
  if (v === undefined) { v = parseDash(css); if (dashes.size < 256) dashes.set(css, v); }
  return v;
}

/** P18-C1: delay after a transition before its routes are refined to the exact subdivision (the view is at rest). */
const REFINE_DELAY_MS = 150;
/** Edges refined per tick, and the gap between ticks (one tick costs a few ms; the view is at rest). */
const REFINE_BATCH = 160;
const REFINE_TICK_MS = 16;

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 2.2;
const SETTLE_MS = 180;
// React Flow's default marker grey; WebGL draws an uncoloured arrowhead in the probed edge colour (P17-C.1), so the
// head never outshines its edge. Kept for reference: React Flow still uses its own default.
const DEFAULT_MARKER = "#b1b1b7";

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

function ease(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

/** Thrown by the export entry points when the live scene is still animating; the caller waits and retries. */
export class ExportNotSettled extends Error {
  constructor() { super("The graph is still settling (transition, camera animation or route refinement)."); this.name = "ExportNotSettled"; }
}

export class GraphScene {
  private renderer!: Renderer;
  private host: HTMLElement;
  private canvas!: HTMLCanvasElement;
  private cb: SceneCallbacks;
  private probe: StyleProbe;
  private root = new Container();
  private world = new Container();
  private edgeLayer = new Container();
  private edgeMeshes?: EdgeMeshes;
  private routes = new Map<string, {
    key: string; geometry: EdgeGeometry; commandCount: number; path: ReturnType<typeof tessellateEdge>;
    arrow?: ReturnType<typeof tessellateArrow>; arrowScale?: number;
  }>();
  private flowMarkers = new Map<string, { display: Graphics; path: ReturnType<typeof tessellateEdge>; start: number }>();
  private labelEdges: FlowEdge[] = [];
  private labelsRefreshPending = false;
  private retiringAtlases = new Set<Atlas>();
  private nodeLayer = new Container();
  private labelLayer = new Container();
  /** Screen-space names of groups (groupName.ts): sprites at 1/zoom so each is drawn 1:1 on the screen. */
  private nameLayer = new Container();
  private nameSprites = new Map<string, Sprite>();
  /** Groups whose own label is left out because their screen-space name is drawn. */
  private nameOn: ReadonlySet<string> = new Set();
  private nameKey = "";
  /** Short lines from a route to a label that had to sit next to it (edgeLabel.ts, the last placement tier); under the label sprites. */
  private leaderG = new Graphics();
  private flowMarkerLayer = new Container();
  private pulseLayer = new Container();
  private atlas: Atlas;
  private uiAtlas: Atlas;
  private nodes: FlowNode[] = [];
  private edges: FlowEdge[] = [];
  private vnodes = new Map<string, VNode>();
  private drawOrder: VNode[] = [];
  private displays = new Map<string, NodeDisplay>();
  private labels: LabelDisplay[] = [];
  private gradients = new Map<string, FillGradient>();
  private shadowTextures = new Map<string, Texture>();
  private vp: Viewport = { x: 0, y: 0, zoom: 1 };
  private anim: { from: Viewport; to: Viewport; start: number; dur: number; resolve: () => void; easing?: (t: number) => number } | null = null;
  private raf = 0;
  private settleTimer = 0;
  private declutterTimer = 0;
  private lowDetail = createLowDetailMode();
  /** P18-E follow-up: below the legibility zoom only selected / Focus-related badges are drawn (edgeDetail.ts) */
  private overviewBadges = createOverviewBadgeMode();
  private dpr = window.devicePixelRatio || 1;
  private hover: { kind: "child" | "header" | "badge" | "card" | "edge"; id: string; others?: string[] } | null = null;
  private pickingHoverId: string | null = null;
  /** P18-E: drawn edges by id, the hit index over their drawn centrelines, its pending sync and the hover outline */
  private edgeById = new Map<string, FlowEdge>();
  private edgeHit = new EdgeHitIndex();
  private hitDirty = true;
  private hitSyncTimer = 0;
  /** P18-E: where an interrupted (time-sliced) index sync goes on, and the work of the current full sync */
  private hitCursor = 0;
  private hitSyncWork = { ms: 0, slices: 0 };
  private edgeHighlight = new Graphics();
  private hitSamples: number[] = [];
  private hitCandidates: number[] = [];
  private drag: { mode: "pan" | "node" | "pending"; startX: number; startY: number; vp: Viewport; node?: VNode; rel?: { x: number; y: number }; moved: boolean; pointerId: number } | null = null;
  private overrides = new Map<string, { x: number; y: number }>();
  private topologyKey = "";
  private suppressClick = false;
  private pulses: Array<{ g: Graphics; start: number; dur: number; s0: number; s1: number; cx: number; cy: number }> = [];
  private pulseTokens = new Map<string, number>();
  private resizeObserver: ResizeObserver;
  private themeObserver = new MutationObserver(() => this.onThemeChange());
  private destroyed = false;
  private contextTimer = 0;
  private contextUnavailable = false;
  private hostVisible = true;
  private exporting = false;
  private keyboard?: GraphKeyboard;
  private keyboardDirty = false;
  private keyboardSelectedEdge: string | null = null;
  /** P18-C1: routes are still in motion (fixed) subdivision after a transition; refined to exact once at rest. */
  private coarseRoutes = false;
  private refineTimer = 0;
  private refining = false;
  /** Edges already refined to the exact subdivision while `coarseRoutes` (progressive refinement, REFINE_BATCH per tick). */
  private exactIds = new Set<string>();
  private drawCalls = 0;
  private releaseRenderer: (() => void) | null = null;
  private edgeRebuildPending = false;
  private labelPlacements = new Map<string, LabelPlacement>();
  private labelPlaceKey = "";
  private unsubscribeLabels: (() => void) | null = null;
  private swapBatches = 0;
  private swapRebuildMs: number | null = null;
  private nodesRebuildPending = false;
  stats: SceneStats;

  private unsubscribeRefiner: (() => void) | null = null;
  private constructor(host: HTMLElement, cb: SceneCallbacks) {
    this.host = host;
    this.cb = cb;
    // P18-C3A: a new or progressed route refiner (hybrid routing) changes drawn routes: rebuild the edges once.
    this.unsubscribeRefiner = subscribeRouteRefiner(() => { this.edgeRebuildPending = true; this.requestRender(); });
    // P18-D: new label obstacles (a new layout state) re-place the labels
    this.unsubscribeLabels = subscribeLabelPlacement(() => { this.labelsRefreshPending = true; this.requestRender(); });
    this.probe = new StyleProbe(host);
    this.atlas = new Atlas(resolutionBucket(1, this.dpr));
    this.uiAtlas = new Atlas(resolutionBucket(1, this.dpr));
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.stats = {
      renderer: "pending", rendererType: 0, webglVersion: null, gpu: null, frames: 0, lastFrameMs: 0, lastDrawCalls: 0,
      buildMs: { vnodes: 0, nodes: 0, edges: 0, labels: 0, total: 0 }, firstFrameAt: null, setDataAt: null,
      init: { createdAt: performance.now(), rendererMs: null, warmRenderer: null, setupMs: null, readyAt: null, firstSetData: null, firstFrame: null, firstFramePresentedAt: null },
      nodes: 0, edges: 0, visibleNodes: 0,
      atlas: { resolution: 0, pages: 0, bytes: 0, entries: 0, paints: 0, paintMs: 0, uploads: 0 },
      uiAtlas: { resolution: 0, pages: 0, bytes: 0, entries: 0 },
      edgeVertices: 0,
      edgeWork: { setData: 0, rebuilds: 0, graphics: 0, contexts: 0, dashSegments: 0, created: 0, removedWithoutDestroy: 0, disposed: 0,
        routesBuilt: 0, routesReused: 0, labelRefreshes: 0, mesh: null },
      motion: { dash: false, markers: 0 },
      contextLost: 0, lowDetail: false, viewport: { x: 0, y: 0, zoom: 1 }, collapsed: 0,
      semantic: { applied: null, changes: 0, nodeRebuilds: 0 },
      transitions: { started: 0, interrupted: 0, completed: 0, frames: 0, active: null, last: null, rebuildMs: 0, rebuildMaxMs: 0, stepMs: 0, breakdown: emptyBreakdown(), refines: 0, refineMs: 0, refineMaxMs: 0 },
      swap: { count: 0, last: null, maxRebuildMs: 0, maxRenderMs: 0, maxFrameMs: 0 },
      edgeHit: { syncs: 0, setCalls: 0, lastSyncMs: 0, maxSyncMs: 0, totalSyncMs: 0, edges: 0, segments: 0, queries: 0 },
    };
  }

  static async create(host: HTMLElement, cb: SceneCallbacks): Promise<GraphScene> {
    const scene = new GraphScene(host, cb);
    try {
      await scene.init();
      return scene;
    } catch (error) {
      scene.destroy();
      throw error;
    }
  }

  private async init() {
    const rect = this.host.getBoundingClientRect();
    const tInit = performance.now();
    const acquired = await acquireRenderer({ width: rect.width, height: rect.height, resolution: this.dpr });
    this.renderer = acquired.renderer;
    this.releaseRenderer = acquired.release;
    this.stats.init.warmRenderer = acquired.warm;
    if (this.destroyed) {
      // Disposed while the renderer was being acquired: never attach it.
      destroyRenderer(this.renderer);
      this.releaseRenderer();
      this.releaseRenderer = null;
      return;
    }
    injectFault("scene");
    if (this.renderer.type !== RendererType.WEBGL) throw new Error("WebGL is unavailable");
    const tRenderer = performance.now();
    this.stats.init.rendererMs = tRenderer - tInit;
    this.canvas = this.renderer.canvas as HTMLCanvasElement;
    this.host.appendChild(this.canvas);
    this.keyboard = new GraphKeyboard(this.host, () => this.syncKeyboardControls(), (x, y) => {
      const vp = this.vp;
      void this.setCenter((x - vp.x) / vp.zoom, (y - vp.y) / vp.zoom, { zoom: vp.zoom });
    });
    this.stats.rendererType = this.renderer.type;
    this.stats.renderer = this.renderer.type === RendererType.WEBGL ? "webgl" : this.renderer.type === RendererType.WEBGPU ? "webgpu" : "other";
    if (this.renderer.type === RendererType.WEBGL) {
      const gl = (this.renderer as unknown as { gl: WebGL2RenderingContext }).gl;
      this.stats.webglVersion = typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext ? 2 : 1;
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      this.stats.gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
      this.countDrawCalls(gl);
      if (this.stats.webglVersion === 2 && document.documentElement.dataset.cogicEdgeMode !== "graphics") {
        this.edgeMeshes = new EdgeMeshes(this.edgeLayer);
      }
    }
    if (!this.edgeMeshes && document.documentElement.dataset.cogicEdgeMode !== "graphics") {
      throw new Error("WebGL 2 is required");
    }
    document.addEventListener("visibilitychange", this.onVisibilityChange);
    this.themeObserver.observe(document.body, { attributes: true, attributeFilter: ["data-vscode-theme-id", "data-vscode-theme-kind", "style", "class"] });
    this.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class"] });
    this.canvas.addEventListener("webglcontextlost", this.onContextLost);
    this.canvas.addEventListener("webglcontextrestored", this.onContextRestored);

    // P17-G.1c: no background dots: the canvas shows the theme's solid editor background (CSS behind the canvas).

    this.nodeLayer.sortableChildren = true;
    this.edgeLayer.sortableChildren = true;
    // React Flow: .react-flow__nodes is one stacking context (z auto) while every edge z-level is its own
    // <svg class="react-flow__edges" style="z-index: N">, so all edges paint above all nodes; labels (7000) on top.
    this.world.addChild(this.nodeLayer, this.pulseLayer, this.edgeLayer, this.edgeHighlight, this.labelLayer, this.nameLayer, this.flowMarkerLayer);
    this.root.addChild(this.world);

    const c = this.canvas;
    c.addEventListener("pointerdown", this.onPointerDown);
    c.addEventListener("pointermove", this.onPointerMove);
    c.addEventListener("pointerup", this.onPointerUp);
    c.addEventListener("pointercancel", this.onPointerUp);
    c.addEventListener("pointerleave", this.onPointerLeave);
    c.addEventListener("wheel", this.onWheel, { passive: false });
    c.addEventListener("click", this.onClick);
    c.addEventListener("dblclick", this.onDblClick);
    c.addEventListener("contextmenu", this.onContextMenu);
    this.resizeObserver.observe(this.host);
    this.stats.init.readyAt = performance.now();
    this.stats.init.setupMs = this.stats.init.readyAt - tRenderer;
    this.requestRender();
  }

  // ---------- data ----------

  // ---------- P17-F transitions ----------
  // One clock for node positions, sizes and opacity, group bounds, edge endpoints and opacity, and the camera
  // correction that comes with a layout change. It runs inside this scene's frame loop (no second loop). The scene
  // holds the target (this.vnodes after rebuildNodes) and writes the displayed values into the vnodes every frame,
  // so hit testing, culling and edge endpoints always use what is on screen. A new target during a transition starts
  // from the displayed state; the last frame writes the target exactly.
  private trans: {
    kind: TransitionKind;
    start: number;
    duration: number;
    plans: NodePlan[];
    ghosts: Map<string, { display: NodeDisplay; vnode: VNode }>;
    edgeRoles: Map<string, ElementRole>;
    ghostEdges: FlowEdge[];
    t: number;
  } | null = null;
  /** The displayed boxes (world, with parents) just before the last setData: where a transition starts. */
  private displayedBefore = new Map<string, TreeBox>();
  // ---------- B7 D2: Wipe Reveal (a picture of a visibility change; the state is committed before it starts) ----------
  private visibilityWipe = false;
  private wipeFx: { groups: WipeGroup[]; ids: Set<string> } | null = null;
  /** The zoom floor of this scene: 0.1, or lower in the visibility mode (minZoomFor). */
  private minZoom = MIN_ZOOM;
  // ---------- Scroll-linked Semantic Zoom (adaptive + D2, File -> Symbol; src/shared/scrollZoom.ts) ----------
  private blendCfg: { band: () => ScrollBand | null; hold: () => ScrollHold; selectionHeld?: () => boolean } | null = null;
  /** Progress of the picture at the current zoom: 1 = the Symbol layer itself (also when nothing blends). A function of the zoom alone. */
  private blendP = 1;
  /** Regional reveal: every file has its own progress (`fileP`); `blendP` is the most advanced one (what the View control says), `blendMin` the least advanced (the blend is over when it is 1). */
  private blendMin = 1;
  private fileP = new Map<string, number>();
  /** Weight (0..1) of each file's interest: how much of the optical boost its cards get. */
  private fileW = new Map<string, number>();
  private progState = newProgressState(this.fileP);
  /** The big-file structure (fileStructure.ts): the files' boxes and the on / favoured memory, owned by the canvas (its layer decision reads the same state). */
  private structure: { files: StructureFile[]; state: StructureState } | null = null;
  setStructure(s: { files: StructureFile[]; state: StructureState } | null) { this.structure = s; this.refreshBlend(); }
  /** Files the user made the subject explicitly (selection, Focus, selected relation), given by the canvas; this scene never changes them. */
  private regionalExplicit: ReadonlySet<string> = new Set();
  /** The world point under the pointer when the last zoom-in gesture began (kept while zooming out; not moved by a pan, a hover or the rest of a wheel gesture). */
  private anchorW: { x: number; y: number } | null = null;
  private lastWheelAt = 0;
  private lastWheelPt: { x: number; y: number } | null = null;
  private fileVs: VNode[] = [];
  private folderFp: FolderFootprint[] = [];
  private folderOpen: ReadonlySet<string> = new Set();
  private projectedFiles: ReadonlySet<string> = new Set();
  private fileVsSrc: unknown = null;
  private fileGeometrySrc: readonly StructureFile[] | null = null;
  private filePitch = 400;
  private localDensity = 0;
  private unsubscribeTuning: (() => void) | null = null;
  setRegional(files: ReadonlySet<string>) {
    if (files.size === this.regionalExplicit.size && [...files].every((f) => this.regionalExplicit.has(f))) return;
    this.regionalExplicit = files;
    this.refreshBlend();
  }
  /** The progress of every file is computed again (no texture is repainted: the textures are keyed by their state). */
  private refreshBlend() {
    this.blendP = Number.NaN;
    this.fileP.clear();
    this.fileW.clear();
    this.updateBlend();
    this.requestRender();
  }
  setScrollBlend(cfg: { band: () => ScrollBand | null; hold: () => ScrollHold; selectionHeld?: () => boolean } | null) {
    this.blendCfg = cfg;
    this.adopt(setGated(this.adoption, cfg !== null));
    // the development panel changes the tuning live: everything that depends on it is applied again at once
    if (cfg && !this.unsubscribeTuning) this.unsubscribeTuning = subscribeScrollTuning(() => this.tuningChanged());
    else if (!cfg && this.unsubscribeTuning) { this.unsubscribeTuning(); this.unsubscribeTuning = null; }
    this.updateBlend();
    this.requestRender();
  }
  private tuningChanged() {
    this.blendP = Number.NaN;
    this.fileP.clear();
    this.updateBlend();
    for (const d of this.displays.values()) { d.texKey = undefined; d.nameKey = undefined; }
    this.edgeRebuildPending = true;
    this.requestRender();
  }
  /** The progress of one file group: its own; a node that is in no file group is not part of the picture (1). The same value answers cards, relations and hit tests. */
  private pOfFile(id: string | undefined): number {
    return (id !== undefined ? this.fileP.get(id) : undefined) ?? 1;
  }
  /** A card's scale: the blend's growth, times the optical boost for a card of interest that would still be small (about its own centre, inside its cell; place, box and anchors are unchanged). */
  private cardK(v: VNode): number {
    const fid = this.fileOfNode(v), t = getScrollTuning();
    const w = (fid !== undefined ? this.fileW.get(fid) : 0) ?? 0;
    const base = this.rv(fid).cardScale;
    if (!(w > 0)) return base;
    const b = readableBoost(this.vp.zoom, v.card?.h ?? v.h, t.nameMinPx + t.nameFadePx);
    return base * (1 + (b - 1) * w * this.pOfFile(fid));
  }
  private fileOfNode(v: VNode): string | undefined {
    return v.kind === "file" ? v.id : v.kind === "code" ? (v.flow as FlowNode).parentNode : undefined;
  }
  private rv(fileId?: string) {
    return reveal(this.pOfFile(fileId), getScrollTuning());
  }
  /** The file group vnodes (refreshed when the vnodes are) with the typical pitch between files and how many files lie near a typical file. */
  private fileVnodes(): VNode[] {
    if (this.fileVsSrc === this.vnodes) return this.fileVs;
    this.fileVsSrc = this.vnodes;
    this.fileVs = [...this.vnodes.values()].filter((v) => v.kind === "file");
    const counts = new Map<string, number>();
    for (const f of this.fileVs) { for (let p = (f.flow as FlowNode).parentNode, n = 0; p && n < 32; p = (this.vnodes.get(p)?.flow as FlowNode | undefined)?.parentNode, n++) counts.set(p, (counts.get(p) ?? 0) + 1); }
    // Retain folders opened by regional reveal so the next decision can apply its closing hysteresis.
    this.folderFp = [...this.vnodes.values()].filter((v) => v.kind === "folder" && folderRevealCandidate(v.id, v.collapsed === true, this.folderOpen)).map((v) => ({ id: v.id, w: v.w, h: v.h, files: Math.max(counts.get(v.id) ?? 0, (v.flow.data as { count?: number }).count ?? 0) }));
    return this.fileVs;
  }
  /** Geometry is independent of the currently projected display nodes. */
  private fileGeometry(): readonly StructureFile[] {
    const files = this.structure?.files ?? this.fileVnodes();
    if (this.fileGeometrySrc === files) return files;
    this.fileGeometrySrc = files;
    const ids = new Set(files.map((f) => f.id));
    for (const id of this.fileW.keys()) { if (!ids.has(id)) this.fileW.delete(id); }
    const w = files.map((v) => v.w).sort((a, b) => a - b);
    this.filePitch = (w[Math.floor(w.length / 2)] ?? 400) * 1.4;
    const near = files.map((a) => files.filter((b) => Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2) < 2 * this.filePitch).length).sort((a, b) => a - b);
    this.localDensity = near[Math.floor(near.length / 2)] ?? 0;
    return files;
  }
  /** Regional reveal: the factor on each file's band start (interest, footprint), or null when it is off or there is no cue (every file then follows the global band). */
  private regionalMultiplier(files: readonly StructureFile[], t: ReturnType<typeof getScrollTuning>): ((f: StructureFile) => { m: number; w: number }) | null {
    if (!t.regional || !(t.interestOn || t.occupancyOn)) return null;
    const explicit = t.interestOn ? this.regionalExplicit : new Set<string>();
    const anchor = t.interestOn && explicit.size === 0 ? this.anchorW : null;
    const asFile = (v: StructureFile) => ({ id: v.id, x: v.x, y: v.y, w: v.w, h: v.h, cx: v.x + v.w / 2, cy: v.y + v.h / 2 });
    const focusFiles = files.filter((f) => explicit.has(f.id));
    const focus = focusFiles.length ? { x: focusFiles.reduce((s, f) => s + f.x + f.w / 2, 0) / focusFiles.length, y: focusFiles.reduce((s, f) => s + f.y + f.h / 2, 0) / focusFiles.length } : anchor;
    const inFile = Boolean(anchor && files.some((f) => anchor.x >= f.x && anchor.x <= f.x + f.w && anchor.y >= f.y && anchor.y <= f.y + f.h));
    // the cue: explicit 1; the last zoom-in gesture's anchor 0.85 / 0.7; the footprint alone 0.6; nothing: global
    const conf = focus ? confidenceOf(focusFiles.length > 0, true, inFile) : t.occupancyOn ? 0.6 : 0;
    if (!(conf > 0)) return null;
    const near = focus ? files.filter((f) => Math.hypot(f.x + f.w / 2 - focus.x, f.y + f.h / 2 - focus.y) < 2 * this.filePitch).length : this.localDensity;
    // a clear subject keeps the effect with few files around; others are deferred only when the subject is clear (a gap or the footprint alone only advances the interest)
    const gate = effectGate(near, focusFiles.length > 0, inFile);
    if (!(gate > 0)) return null;
    const defer = focusFiles.length > 0 || inFile ? 1 : 0;
    const it = { explicit, anchor, pitch: this.filePitch };
    const r = this.canvas.getBoundingClientRect(), z = this.vp.zoom;
    return (f) => {
      const i = t.interestOn ? interestOf(asFile(f), it, t.sigma) : 0;
      const o = t.occupancyOn ? occupancyScore(f.w, f.h, z, r.width, r.height, 64, t.readPx) : 0;
      const w = Math.max(i, o);
      return { m: startMultiplier(w, gate, conf, t, defer), w: w * gate * conf };
    };
  }
  /**
   * Regional Folder -> File: while the global layer is Folder, the folders that fill the pane (or are the subject) show their files, drawn as closed file boxes, through the canvas's shown-group set.
   * Read only for selection / Focus; nothing is opened in any other layer.
   */
  private updateFolderReveal() {
    const cfg = this.blendCfg, t = getScrollTuning();
    let next: ReadonlySet<string> = EMPTY_FOLDERS;
    if (cfg && t.regional && t.folderOn && !this.exporting && this.densityLabels && (this.semanticLod === "folder" || this.semanticLod === "symbol") && cfg.hold() === "none") {
      this.fileVnodes();
      this.fileGeometry();
      const explicit = new Set<string>();
      if (t.interestOn) {
        for (const id of this.regionalExplicit) {
          if (id.startsWith("folder:")) explicit.add(id);
          else for (let p = (this.vnodes.get(id)?.flow as FlowNode | undefined)?.parentNode, n = 0; p && n < 32; p = (this.vnodes.get(p)?.flow as FlowNode | undefined)?.parentNode, n++) explicit.add(p);
        }
      }
      let anchorIn: string | null = null;
      const a = t.interestOn && this.regionalExplicit.size === 0 ? this.anchorW : null;
      if (a) { let best = Infinity; for (const v of this.vnodes.values()) if (v.kind === "folder" && a.x >= v.x && a.x <= v.x + v.w && a.y >= v.y && a.y <= v.y + v.h && v.w * v.h < best) { best = v.w * v.h; anchorIn = v.id; } }
      const r = this.canvas.getBoundingClientRect();
      next = decideOpenFolders(this.folderFp, { zoom: this.vp.zoom, paneW: r.width, paneH: r.height, fileW: this.filePitch / 1.4 }, { explicit, anchorIn }, this.folderOpen);
    }
    if (next.size === this.folderOpen.size && [...next].every((id) => this.folderOpen.has(id))) return;
    this.folderOpen = next;
    this.cb.onRegionalFolders?.(next);
  }
  /**
   * Screen-space names of File / Folder groups (groupName.ts): a group whose own label would be smaller than the wanted size is named on the screen at that size, its own label left out
   * meanwhile. Layout boxes, anchors and relations are untouched; pan-invariant decision (whole box vs zoom), only the place of a closed group's name follows the visible part.
   */
  private syncGroupNames() {
    const t = getScrollTuning(), r = this.canvas.getBoundingClientRect();
    const enabled = this.blendCfg !== null && t.namesOn && this.densityLabels && !this.exporting && r.width > 0;
    const z = this.vp.zoom;
    const key = enabled ? `${this.vnodesVersionKey()}|${z}|${this.vp.x}|${this.vp.y}|${r.width}x${r.height}|${t.folderPx}|${t.filePx}|${this.uiAtlas.resolution}|${this.semanticLod}|${this.blendP}|${this.blendMin}` : "off";
    if (key === this.nameKey) return;
    this.nameKey = key;
    const shown = new Map<string, { v: VNode; left: number; top: number; m: ReturnType<typeof measureGroupName>; summary: boolean }>();
    if (enabled) {
      const want = this.headerLabelStep(), P = { ...DEFAULT_GROUP_NAME, folderPx: t.folderPx, filePx: t.filePx };
      const rects: NameRect[] = [], plan = new Map<string, { v: VNode; left: number; top: number; m: ReturnType<typeof measureGroupName>; summary: boolean }>();
      for (const v of this.vnodes.values()) {
        if ((v.kind !== "file" && v.kind !== "folder") || !v.header || v.alpha === 0) continue;
        // while a file's picture is in between (closed look under the open look) its own labels stay as they are
        if (!screenNameAllowed(v.kind, this.blendActive())) continue;
        const info = groupNameInfo(v, this.probe, want);
        if (!info) continue;
        const px = wantedNamePx(v.kind, P);
        if (!nameWanted(info.nominalPx * info.ownScale * z, px, this.nameOn.has(v.id), P)) continue;
        const sx = v.x * z + this.vp.x, sy = v.y * z + this.vp.y, sw = v.w * z, sh = v.h * z;
        if (sx > r.width || sy > r.height || sx + sw < 0 || sy + sh < 0) continue;
        const room = nameRoom(info.closed, sw, sh, px, (info.charPx * px) / info.nominalPx, P.minChars);
        if (!(room > 0)) continue;
        const summary = info.closed && sh >= px * 3.6;
        const m = measureGroupName(v, this.probe, info, px, room, summary);
        let left: number, top: number;
        if (info.closed) {
          const c = visibleCentre({ x: sx, y: sy, w: sw, h: sh }, { w: r.width, h: r.height }, m);
          if (!c) continue;
          left = c.x - m.w / 2; top = c.y - m.h / 2;
        } else {
          const hx = (v.x + v.header.x) * z + this.vp.x, hy = (v.y + v.header.y) * z + this.vp.y, hw = v.header.w * z, hh = v.header.h * z;
          const centred = this.probe.groupStyle(v.kind, v.groupStates ?? "").header.align === "center";
          left = Math.min(Math.max(centred ? hx + hw / 2 - m.w / 2 : hx, sx), Math.max(sx, sx + sw - m.w));
          top = hy + hh - m.h; // grows upward from the header's lower edge: never over what the group holds
          const cx = left + m.w / 2, cy = top + m.h / 2;
          if (cx < 0 || cx > r.width || cy < 0 || cy > r.height) continue;
        }
        plan.set(v.id, { v, left, top, m, summary });
        rects.push({ id: v.id, left, top, right: left + m.w, bottom: top + m.h, priority: (v.kind === "folder" ? 1e12 : 0) + v.w * v.h });
      }
      for (const id of resolveNameCollisions(rects)) { const p = plan.get(id); if (p) shown.set(id, p); }
    }
    // the sprites
    for (const [id, s] of this.nameSprites) if (!shown.has(id)) { s.visible = false; s.texture = Texture.EMPTY; }
    for (const [id, p] of shown) {
      let s = this.nameSprites.get(id);
      if (!s) { s = new Sprite(Texture.EMPTY); s.eventMode = "none"; this.nameLayer.addChild(s); this.nameSprites.set(id, s); }
      const info = groupNameInfo(p.v, this.probe, this.headerLabelStep());
      if (!info) { s.visible = false; continue; }
      const k = `gn|${p.v.key}|${p.m.text}|${p.m.w}x${p.m.h}|${p.summary ? 1 : 0}`;
      s.texture = this.uiAtlas.get(k, p.m.w, p.m.h, (ctx) => paintGroupName(ctx, p.v, this.probe, info, p.m, p.summary, false));
      s.visible = true; s.alpha = p.v.alpha;
      s.scale.set(1 / z);
      // whole screen pixels: the text is drawn 1:1 and stays sharp
      s.position.set((Math.round(p.left) - this.vp.x) / z, (Math.round(p.top) - this.vp.y) / z);
    }
    const next = new Set(shown.keys());
    if (next.size !== this.nameOn.size || [...next].some((id) => !this.nameOn.has(id))) { this.nameOn = next; this.requestRender(); }
  }
  private vnodesVersionKey() {
    if (this.vnodesRef !== this.vnodes) { this.vnodesRef = this.vnodes; this.vnodesSerial++; }
    return this.vnodesSerial;
  }
  private vnodesRef: unknown = null;
  private vnodesSerial = 0;
  /** Blending: Symbol is applied (its data is here) and the picture has not reached it. Never while exporting. */
  private blendActive(): boolean {
    return this.blendCfg !== null && !this.exporting && this.semanticLod === "symbol" && this.blendMin < 1;
  }
  /** Called every frame: the progress follows the zoom; only while it changes (or just changed) the relation alphas are applied again (routes are reused). */
  private updateBlend() {
    const cfg = this.blendCfg;
    let max = 1, min = 1, changed = false;
    if (!cfg || !this.densityLabels || this.exporting || this.semanticLod !== "symbol" || !this.visibilityWipe) {
      if (this.fileP.size) { this.fileP.clear(); this.fileW.clear(); changed = true; }
    } else {
      const band = cfg.band(), hold = cfg.hold(), z = this.vp.zoom, t = getScrollTuning(), selectionHeld = cfg.selectionHeld?.() ?? false;
      const base = scrollProgress(z, band, hold, "symbol");
      const files = this.fileGeometry();
      // a hold (pinned View, Alt / Ctrl zoom, framing, selection lock) or no band: the layer itself, every file alike
      const multiplier = band && hold === "none" ? this.regionalMultiplier(files, t) : null;
      // structure by the file's own size (pan-invariant): the drawn progress is the larger of it and the band's; only while nothing holds the layer
      const sr = this.canvas.getBoundingClientRect();
      const sm = hold === "none" && t.structOn && this.structure ? evaluateStructure(this.structure.files, z, { w: sr.width, h: sr.height }, this.structure.state, { ...DEFAULT_STRUCTURE, max: t.structMax, s0: t.structS0, s1: t.structS1, markMin: t.structMark }) : null;
      const byId = new Map(files.map((f) => [f.id, f]));
      const weights = new Map<string, number>();
      // one frame of file progress (fileProgress.ts): the target by the band and the cues, guarded inside a zoom gesture, the selection lock over it
      if (advanceProgress(this.progState, {
        zoom: z,
        holdKey: `${hold}|${selectionHeld ? 1 : 0}`,
        files: files.map((f) => f.id),
        target: (id) => {
          const f = byId.get(id)!;
          const st = sm?.get(id) ?? 0;
          if (!(multiplier && band)) return Math.max(base, st);
          const r = multiplier(f);
          weights.set(id, r.w);
          return Math.max(scrollProgress(z, regionalBand(band, r.m, { cardH: 64, nameMinPx: t.nameMinPx }), "none", "symbol"), st);
        },
        force: (id) => (selectionHeld && (!t.regional || this.regionalExplicit.has(id)) ? 1 : undefined),
      })) changed = true;
      max = files.length ? 0 : base; min = files.length ? 1 : base;
      for (const f of files) {
        const w = weights.get(f.id) ?? 0;
        if (this.fileW.get(f.id) !== w) { this.fileW.set(f.id, w); changed = true; }
        const p = this.fileP.get(f.id) ?? base;
        if (p > max) max = p;
        if (p < min) min = p;
      }
    }
    const projected = new Set([...this.fileP].filter(([, p]) => p > 0).map(([id]) => id));
    if (projected.size !== this.projectedFiles.size || [...projected].some((id) => !this.projectedFiles.has(id))) {
      this.projectedFiles = projected;
      this.cb.onRegionalFiles?.(projected);
    }
    if (!changed && max === this.blendP && min === this.blendMin) return;
    const was = this.blendP;
    this.blendP = max;
    this.blendMin = min;
    if ((was < 0.9) !== (max < 0.9)) this.syncPropsLabels();
    this.cb.onBlendProgress?.(max);
  }
  /** A card's on-screen height in px at the current progress. */
  private blendCardPx(v: VNode): number {
    return (v.card?.h ?? v.h) * this.cardK(v) * this.vp.zoom;
  }
  /** The card is drawn as its shape only while it is too small to read. */
  private cardMarkOnly(v: VNode): boolean {
    if (!this.blendActive() || v.kind !== "code") return false;
    const t = getScrollTuning();
    // gradual: the mark stays under the fading name until the name is complete; otherwise it switches halfway
    return nameVisibility(this.blendCardPx(v), t.nameMinPx, t.nameFadePx) < (t.nameGradual ? 1 : 0.5);
  }
  /** A card answers the pointer when the Symbol layer is the nearer one, the card is drawn strongly enough and is big enough on screen to act on; else the file answers. */
  private cardHittable(v: VNode): boolean {
    return !this.blendActive() || cardReachable(this.pOfFile(this.fileOfNode(v)), v.card?.h ?? v.h, this.vp.zoom, getScrollTuning());
  }
  /** The alpha of a relation of either set while the picture is in between (1 otherwise): aggregates leave first, the individual relations arrive after. */
  private edgeBlendAlpha(e: FlowEdge): number {
    // also at progress 1: the File layer's aggregates are not drawn once the Symbol layer is reached
    if (this.blendCfg === null || this.exporting || this.semanticLod !== "symbol") return 1;
    const role = (e.data as { blend?: "aggregate" | "individual" } | undefined)?.blend;
    if (!role) return 1;
    // a relation is shown as the individual one only when both its files are open, and as the aggregate between the files until then (never dropped: one open file, one closed file keeps the aggregate)
    const a = this.vnodes.get(e.source), b = this.vnodes.get(e.target);
    const end = (v: VNode | undefined) => { const f = v ? this.fileOfNode(v) : undefined; return f !== undefined ? this.fileP.get(f) : undefined; };
    return relationPresentation(role, [end(a), end(b)]);
  }
  private edgeHittable(id: string): boolean {
    const e = this.edgeById.get(id);
    return !e || this.edgeBlendAlpha(e) >= 0.5;
  }
  /** A file group while the Symbol layer is coming in: its closed look (centred name and summary, closed body) under the open look, crossfading by the progress. */
  private syncGroupBlend(v: VNode, d: NodeDisplay) {
    if (v.kind !== "file" || !d.body || !d.sprite) return;
    const closedLook = (v.flow.data as { closedLook?: { summary?: string } }).closedLook;
    if (!this.blendActive() || !closedLook) {
      // the closed look is not drawn (and its texture not touched: a retired atlas destroys it) outside the blend
      if (d.closed) { d.closed.container.visible = false; d.closed.sprite.visible = false; d.closed.texKey = undefined; d.closed.sprite.texture = Texture.EMPTY; }
      if (d.body.alpha !== 1) d.body.alpha = 1;
      if (d.sprite.alpha !== 1) d.sprite.alpha = 1;
      return;
    }
    const r = this.rv(v.id);
    const key = `${v.key}|${closedLook.summary ?? ""}|${v.w}x${v.h}`;
    if (!d.closed || d.closed.key !== key) {
      if (d.closed) { d.closed.container.destroy({ children: true }); d.closed.sprite.destroy(); }
      const data = v.flow.data as Record<string, unknown>;
      const flow = { ...v.flow, data: { ...data, collapsed: true, centerLabel: true, summary: closedLook.summary } };
      const vnode = buildVNodes([flow as FlowNode], this.probe).get(v.id);
      if (!vnode) return;
      const container = new Container();
      const body = new Graphics();
      const sprite = new Sprite(Texture.EMPTY);
      container.addChild(body);
      d.container.addChildAt(container, d.shadow ? 1 : 0);
      const gs = this.probe.groupStyle("file", vnode.groupStates ?? "");
      this.drawBox(body, vnode.w, vnode.h, gs.body, gs.dashed);
      sprite.position.set(vnode.header!.x - vnode.margin, vnode.header!.y - vnode.margin);
      d.container.addChild(sprite);
      d.closed = { key, container, body, sprite, vnode };
    }
    const c = d.closed;
    c.container.visible = true;
    c.sprite.visible = true;
    // the header label is sized by the File layer's rule, not by the Symbol layer's
    const step = labelStepOf(this.labelParams as LabelParams, "file", this.vp.zoom);
    const texKey = `${c.vnode.key}|closed|ls:${step}|${this.uiAtlas.resolution}`;
    if (c.texKey !== texKey || !this.atlas.has(texKey)) {
      const m = c.vnode.margin;
      c.sprite.texture = this.atlas.get(texKey, c.vnode.header!.w + 2 * m, c.vnode.header!.h + 2 * m, (ctx) => {
        ctx.translate(m, m);
        paintHeader(ctx, c.vnode, this.probe, false, step);
      });
      c.texKey = texKey;
    }
    c.container.alpha = 1 - r.bodyAlpha;
    c.sprite.alpha = r.closedAlpha;
    d.body.alpha = r.bodyAlpha;
    d.sprite.alpha = r.openAlpha;
  }

  setVisibilityWipe(on: boolean) {
    if (on === this.visibilityWipe) return;
    this.visibilityWipe = on;
    this.minZoom = minZoomFor(on);
    // D2 draws a shown Symbol by what it is (see cardLevel): the cards are drawn again with the rule that now applies
    this.syncGrowth();
    this.syncPropsLabels();
    for (const d of this.displays.values()) d.texKey = undefined;
    this.requestRender();
  }

  /** The look of every group just before a data change: what stays on the left of the boundary. */
  private snapshotGroups(): WipeSnapshot[] {
    const out: WipeSnapshot[] = [];
    for (const v of this.vnodes.values()) {
      if (v.kind === "code" || !v.header) continue;
      // A header that was never painted, or that sits on a retired atlas (it is not repainted while culled), is not drawn on the old side: only the body is.
      const t = this.displays.get(v.id)?.sprite?.texture as (Texture & { source?: { destroyed?: boolean; style?: unknown } }) | undefined;
      const tex = t && t !== Texture.EMPTY && !t.destroyed && t.source && !t.source.destroyed && t.source.style ? t : Texture.EMPTY;
      out.push({ id: v.id, kind: v.kind as "file" | "folder", states: v.groupStates ?? "", collapsed: Boolean(v.collapsed), w: v.w, h: v.h, header: { ...v.header }, margin: v.margin, tex });
    }
    return out;
  }

  /**
   * Starts the wipe for the groups whose open/closed look changed, when nothing else moves. Their content (the nodes entering or leaving under them) is
   * clipped to the new side (entering) or the old side (leaving ghosts); the old group look is drawn on the old side. Nothing here changes a position,
   * size, node or edge: the vnodes are already the target.
   */
  private startWipe(old: WipeSnapshot[], plans: NodePlan[], ghosts: Map<string, { display: NodeDisplay; vnode: VNode }>, running: ReadonlyMap<string, { xb: number; hide: boolean }>) {
    if (!this.trans) return;
    const fx: { groups: WipeGroup[]; ids: Set<string> } = { groups: [], ids: new Set() };
    // Groups whose open/closed look changed. When a group and one of its ancestors both change, the ancestor's wipe covers it (its content is clipped to
    // the ancestor's sides), so the inner group gets none of its own.
    const changed = new Set(old.filter((o) => { const v = this.vnodes.get(o.id); return v && v.kind !== "code" && v.header && Boolean(v.collapsed) !== o.collapsed; }).map((o) => o.id));
    const outermost = (id: string): string | null => {
      let found: string | null = null;
      for (let cur: string | undefined = id, g = 0; cur && g < 64; cur = this.vnodes.get(cur)?.flow.parentNode ?? undefined, g++) if (changed.has(cur)) found = cur;
      return found;
    };
    for (const o of old) {
      const v = this.vnodes.get(o.id);
      const d = this.displays.get(o.id);
      if (!v || !d || v.kind === "code" || !v.header || !changed.has(o.id) || outermost(o.id) !== o.id) continue;
      const oldLayer = new Container();
      oldLayer.position.set(v.x, v.y);
      const gs = this.probe.groupStyle(o.kind, o.states);
      const body = new Graphics();
      this.drawBox(body, o.w, o.h, gs.body, gs.dashed);
      oldLayer.addChild(body);
      const spr = new Sprite(o.tex);
      spr.position.set(o.header.x - o.margin, o.header.y - o.margin);
      oldLayer.addChild(spr);
      oldLayer.zIndex = d.container.zIndex + 0.5; // above the group's new look, below everything drawn inside it
      const maskLeft = new Graphics(), maskRight = new Graphics();
      this.nodeLayer.addChild(oldLayer, maskLeft, maskRight);
      oldLayer.mask = maskLeft;
      d.container.mask = maskRight;
      const masked: Container[] = [];
      for (const p of plans) {
        if (!p.via || outermost(p.via) !== o.id) continue;
        if (p.role === "entering") {
          const c = this.displays.get(p.id)?.container;
          if (c) { c.mask = maskRight; c.alpha = p.to.alpha; masked.push(c); fx.ids.add(p.id); }
        } else if (p.role === "exiting") {
          const c = ghosts.get(p.id)?.display.container;
          if (c) { c.mask = maskLeft; masked.push(c); fx.ids.add(p.id); }
        }
      }
      // The boundary's path: a fresh wipe runs edge to edge (Hidden right to left, Show left to right, its exact reverse); a group that flips again while its wipe
      // still runs goes on from where the boundary is, towards the edge it now heads for.
      const hide = Boolean(v.collapsed);
      const right = v.x + v.w, left = v.x;
      const was = running.get(o.id);
      const from = was && was.hide !== hide ? was.xb : hide ? right : left;
      const to = hide ? left : right;
      const full = transitionDuration("wipe", this.reducedMotion) * (Number((window as unknown as { __cogicMotionScale?: number }).__cogicMotionScale ?? 1) || 1);
      // Show: everything drawn under the group is clipped to the new (left) side, also what stayed on screen from a wipe this one reverses.
      if (!hide) {
        for (const w of this.vnodes.values()) {
          let inside = false;
          for (let cur = w.flow.parentNode, g2 = 0; cur && g2 < 64; cur = this.vnodes.get(cur)?.flow.parentNode, g2++) if (cur === o.id) { inside = true; break; }
          const c = inside ? this.displays.get(w.id)?.container : undefined;
          if (c && !masked.includes(c)) { c.mask = maskRight; masked.push(c); fx.ids.add(w.id); }
        }
      }
      fx.groups.push({ from, to, dur: wipeLegDuration(full, left, right, from, to), start: this.trans.start, tNow: 0, xbNow: from, oldHeader: spr, id: o.id, left: v.x, right: v.x + v.w, top: v.y, bottom: v.y + v.h, hide: Boolean(v.collapsed), oldLayer, maskLeft, maskRight, masked, display: d.container, header: d.sprite });
    }
    if (!fx.groups.length) return;
    this.wipeFx = fx;
    this.trans.kind = "wipe";
    this.trans.duration = Math.max(...fx.groups.map((g) => g.dur));
    this.stepWipe(this.trans.start);
  }

  /** One frame of every running wipe leg, each on its own start and duration (the boundary, the masks, the header that appears at the end of a hide). */
  private stepWipe(now: number) {
    if (!this.wipeFx) return;
    const OV = 120; // the header, handles and shadow sit slightly outside the group box
    for (const g of this.wipeFx.groups) {
      const t = Math.min(1, Math.max(0, (now - g.start) / g.dur));
      const xb = wipeLegPosition(g.from, g.to, t);
      g.tNow = t;
      g.xbNow = xb;
      // maskLeft clips the OLD look, maskRight the NEW one (the names are historical). Hidden: old left of the boundary, new right of it (the boundary runs
      // right to left). Show, the exact reverse: new left of the boundary, old right of it (the boundary runs left to right).
      const leftRect = { x: g.left - OV, w: Math.max(0, xb - g.left + OV) }, rightRect = { x: xb, w: Math.max(0, g.right + OV - xb) };
      const oldRect = g.hide ? leftRect : rightRect, newRect = g.hide ? rightRect : leftRect;
      g.maskLeft.clear().rect(oldRect.x, g.top - OV, oldRect.w, g.bottom - g.top + 2 * OV).fill(0xffffff);
      g.maskRight.clear().rect(newRect.x, g.top - OV, newRect.w, g.bottom - g.top + 2 * OV).fill(0xffffff);
      // The new centred name and summary of a group that closes appear at the end, after the colour has passed.
      if (g.hide && g.header) g.header.alpha = easeInOutCubic(Math.min(1, Math.max(0, (t - 0.5) / 0.5)));
    }
  }

  /** The old group headers of a running wipe draw atlas textures that a retired atlas destroys (as the ghosts' do); they are dropped, the old side keeps its body. */
  private retireWipeTextures() {
    for (const g of this.wipeFx?.groups ?? []) if (!g.oldHeader.destroyed) g.oldHeader.texture = Texture.EMPTY;
  }

  private clearWipe() {
    const fx = this.wipeFx;
    if (!fx) return;
    this.wipeFx = null;
    for (const g of fx.groups) {
      if (!g.display.destroyed) g.display.mask = null;
      for (const c of g.masked) if (!c.destroyed) c.mask = null;
      if (g.header && !g.header.destroyed) g.header.alpha = 1;
      g.oldLayer.mask = null;
      g.oldLayer.destroy({ children: true });
      g.maskLeft.destroy();
      g.maskRight.destroy();
    }
  }
  private reducedMotion = prefersReducedMotion();
  /** Last pointer position over the canvas (canvas pixels), for cursor-anchored level changes. */
  private pointer: { x: number; y: number } | null = null;

  /** Displayed boxes now: live nodes plus the ghosts of a running transition. */
  private displayedBoxes(): Map<string, TreeBox> {
    const out = new Map<string, TreeBox>();
    for (const v of this.vnodes.values()) {
      const d = this.displays.get(v.id);
      out.set(v.id, { x: v.x, y: v.y, w: v.w, h: v.h, alpha: d && !d.transition ? d.container.alpha : v.alpha, parent: v.flow.parentNode ?? null });
    }
    for (const [id, g] of this.trans?.ghosts ?? []) {
      if (!out.has(id)) out.set(id, { x: g.vnode.x, y: g.vnode.y, w: g.vnode.w, h: g.vnode.h, alpha: g.display.container.alpha, parent: g.vnode.flow.parentNode ?? null });
    }
    return out;
  }

  /** P17-F: displayed boxes before the last data change (world coordinates), for the layout anchor. */
  getDisplayedBefore(): ReadonlyMap<string, TreeBox> {
    return this.displayedBefore;
  }

  getPointer(): { x: number; y: number } | null {
    return this.pointer;
  }

  /** Ends a running transition at its target at once (export, trace, a graph change). */
  /** P18-C1: keep the transition's motion routes for its last frame, then refine them to the exact subdivision at rest. */
  private scheduleRefine(delay = REFINE_DELAY_MS) {
    if (delay === REFINE_DELAY_MS) { this.coarseRoutes = true; this.exactIds.clear(); }
    window.clearTimeout(this.refineTimer);
    this.refineTimer = window.setTimeout(() => this.refineRoutes(), delay);
  }

  /** One refinement tick: the next REFINE_BATCH edges become exact; ticks continue until every drawn edge is exact. */
  private refineRoutes() {
    window.clearTimeout(this.refineTimer);
    if (this.destroyed || !this.coarseRoutes) return;
    if (this.trans) { this.scheduleRefine(); return; }
    let added = 0;
    for (const e of this.edges) {
      if (added >= REFINE_BATCH) break;
      if (!this.exactIds.has(e.id)) { this.exactIds.add(e.id); added++; }
    }
    const done = this.edges.every((e) => this.exactIds.has(e.id));
    if (done) { this.coarseRoutes = false; this.exactIds.clear(); }
    this.refining = true;
    this.edgeRebuildPending = true;
    this.requestRender();
    if (!done) this.scheduleRefine(REFINE_TICK_MS);
  }

  finishTransition() {
    if (!this.trans) return;
    this.stepTransition(this.trans.start + this.trans.duration + 1);
  }

  private stepTransition(now: number): boolean {
    const tr = this.trans;
    if (!tr) return false;
    const t = this.exporting || tr.duration <= 0 ? 1 : Math.min(1, Math.max(0, (now - tr.start) / tr.duration));
    // Wipe: the edges follow the same eased progress as the boundary, so the relations change on the wipe's own clock.
    tr.t = tr.kind === "wipe" ? easeInOutCubic(t) : t;
    const k = easeOutCubic(t);
    for (const plan of tr.plans) {
      const box = t >= 1 ? plan.to : lerpBox(plan.from, plan.to, k);
      // P17-F.1: entering and leaving elements fade on the edge phases and never show outside their group's
      // displayed box (parents are planned before children, so the group's box is already this frame's).
      const via = plan.via ? this.vnodes.get(plan.via) : null;
      // Wipe Reveal: content under a wiping group keeps its full opacity (the boundary shows or hides it), it does not fade.
      box.alpha = t >= 1 ? plan.to.alpha : this.wipeFx?.ids.has(plan.id) ? (plan.role === "exiting" ? plan.from.alpha : plan.to.alpha) : frameAlpha(plan, t, k, box, via ? { x: via.x, y: via.y, w: via.w, h: via.h, alpha: 1 } : null);
      if (plan.role === "exiting") {
        const g = tr.ghosts.get(plan.id);
        if (!g) continue;
        g.vnode.x = box.x; g.vnode.y = box.y;
        g.display.container.position.set(box.x, box.y);
        g.display.container.alpha = box.alpha;
        continue;
      }
      const v = this.vnodes.get(plan.id);
      const d = this.displays.get(plan.id);
      if (!v || !d) continue;
      v.x = box.x; v.y = box.y; v.w = box.w; v.h = box.h;
      d.container.position.set(box.x, box.y + (d.transition?.offset ?? 0));
      if (!d.transition) d.container.alpha = box.alpha;
      if (v.kind !== "code" && d.body && groupBodyStale(d.bodySize, v)) this.drawGroupBody(v, d);
    }
    this.edgeRebuildPending = true;
    this.keyboardDirty = true;
    this.stats.transitions.frames++;
    this.stepWipe(now);
    if (t < 1) return true;
    this.clearWipe();
    for (const g of tr.ghosts.values()) g.display.container.destroy({ children: true });
    tr.ghosts.clear();
    this.trans = null;
    this.scheduleRefine();
    this.stats.transitions.completed++;
    this.stats.transitions.active = null;
    return false;
  }

  setData(nodes: FlowNode[], edges: FlowEdge[], kind: TransitionKind = "none") {
    if (this.destroyed || (nodes === this.nodes && edges === this.edges)) return;
    // A running wipe is not ended by an update that only restyles what is drawn (selection or focus highlight, label scale): same nodes and edges,
    // so the transition (its ghosts, masks and plans) goes on and the new data is applied under it.
    if (this.wipeFx && this.trans && !this.exporting && this.nodes.length === nodes.length && this.edges.length === edges.length
      && nodes.every((n, i) => this.nodes[i].id === n.id) && edges.every((e, i) => this.edges[i].id === e.id)) {
      this.nodes = nodes;
      this.edges = edges;
      this.edgeById = new Map(edges.map((edge) => [edge.id, edge]));
      this.rebuildNodes();
      this.stepTransition(performance.now());
      this.rebuildEdges();
      this.stats.nodes = nodes.length;
      this.stats.edges = edges.length;
      this.requestRender();
      return;
    }
    this.nodesRebuildPending = this.edgeRebuildPending = this.labelsRefreshPending = false;
    const t0 = performance.now();
    this.stats.setDataAt = t0;
    this.stats.edgeWork.setData++;
    // P17-F: what is on screen now (mid-transition included) is where the next transition starts.
    const displayed = this.displayedBoxes();
    this.displayedBefore = displayed;
    // Wipe Reveal: a running wipe ends at its target (its masks must not outlive the nodes they clip); the group looks are taken before the rebuild.
    // Where each running wipe's boundary is now: a group that flips again goes on from there (no forced completion).
    const runningWipe = new Map<string, { xb: number; hide: boolean }>();
    for (const g of this.wipeFx?.groups ?? []) if (g.tNow < 1) runningWipe.set(g.id, { xb: g.xbNow, hide: g.hide });
    this.clearWipe();
    const wipeOld = this.visibilityWipe && (kind === "level" || kind === "group") && !this.exporting && this.vnodes.size ? this.snapshotGroups() : null;
    const previousEdges = [...this.edges, ...(this.trans?.ghostEdges ?? [])];
    const previousEdgeIds = new Set(this.edges.map((e) => e.id));
    for (const e of this.trans?.ghostEdges ?? []) if ((this.trans!.edgeRoles.get(e.id) ?? "exiting") !== "exiting" || edgeFade("exiting", this.trans!.t) > 0.02) previousEdgeIds.add(e.id);
    const oldGhosts = this.trans?.ghosts ?? new Map<string, { display: NodeDisplay; vnode: VNode }>();
    const oldVNodes = this.vnodes;
    if (this.trans) this.stats.transitions.interrupted++;
    // __cogicMotionScale: a recording aid for harness frame sequences (slower motion); 1 otherwise.
    const motionScale = Number((window as unknown as { __cogicMotionScale?: number }).__cogicMotionScale ?? 1) || 1;
    // The OS setting is read at each change, so turning Reduce Motion on or off applies at once.
    this.reducedMotion = prefersReducedMotion();
    // A visibility change on a fixed geometry is a wipe: decided after the plans (nothing may move), its duration is set then.
    const duration = this.vnodes.size && !this.exporting ? transitionDuration(wipeOld ? (kind === "level" ? "level" : "group") : kind, this.reducedMotion) * motionScale : 0;
    const topo = nodes.map((n) => `${n.id}:${n.parentNode ?? ""}:${n.position.x},${n.position.y}`).join("|");
    if (topo !== this.topologyKey) {
      this.overrides.clear();
      this.topologyKey = topo;
    }
    this.nodes = nodes;
    this.edges = edges;
    this.edgeById = new Map(edges.map((edge) => [edge.id, edge]));
    if (this.keyboardSelectedEdge && !edges.some((edge) => edge.id === this.keyboardSelectedEdge)) {
      this.keyboardSelectedEdge = null;
    }
    // Exiting displays survive rebuildNodes as ghosts while a transition runs.
    const ghosts = new Map<string, { display: NodeDisplay; vnode: VNode }>();
    this.ghostSink = duration > 0 ? (id, display) => { const v = oldVNodes.get(id) ?? oldGhosts.get(id)?.vnode; if (v) ghosts.set(id, { display, vnode: v }); else display.container.destroy({ children: true }); } : null;
    for (const [id, g] of oldGhosts) {
      if (duration > 0 && !nodes.some((n) => n.id === id)) ghosts.set(id, g);
      else g.display.container.destroy({ children: true });
    }
    this.rebuildNodes();
    this.ghostSink = null;
    this.trans = null;
    // P17-G.1: a replaced transition is no longer active, whether or not a new one starts below.
    this.stats.transitions.active = null;
    if (duration > 0) {
      const target = new Map<string, TreeBox>();
      for (const v of this.vnodes.values()) target.set(v.id, { x: v.x, y: v.y, w: v.w, h: v.h, alpha: v.alpha, parent: v.flow.parentNode ?? null });
      const moving = (p: NodePlan) => p.role !== "persisting" || Math.abs(p.from.x - p.to.x) > 0.25 || Math.abs(p.from.y - p.to.y) > 0.25 || Math.abs(p.from.w - p.to.w) > 0.25 || Math.abs(p.from.h - p.to.h) > 0.25 || Math.abs(p.from.alpha - p.to.alpha) > 0.01;
      const plans = planNodes(displayed, target).filter((p) => (p.role !== "exiting" || ghosts.has(p.id)) && moving(p));
      const roles = edgeRoles(previousEdgeIds, edges.map((e) => e.id));
      const ghostEdges = previousEdges.filter((e) => roles.get(e.id) === "exiting");
      const edgesChange = [...roles.values()].some((r) => r !== "persisting");
      if (plans.length || edgesChange) {
        this.trans = { kind, start: performance.now(), duration, plans, ghosts, edgeRoles: roles, ghostEdges, t: 0 };
        this.stats.transitions.started++;
        this.stats.transitions.active = kind;
        this.stats.transitions.last = { startedAt: performance.now(), kind, duration, plans: plans.length, entering: plans.filter((p) => p.role === "entering").length, exiting: plans.filter((p) => p.role === "exiting").length, edgesEntering: [...roles.values()].filter((r) => r === "entering").length, edgesExiting: ghostEdges.length };
        // Frame 0 now, so nothing is drawn at the target for one frame and then jumps back.
        for (const plan of plans) {
          if (plan.role === "exiting") continue;
          const v = this.vnodes.get(plan.id);
          const d = this.displays.get(plan.id);
          if (!v || !d) continue;
          v.x = plan.from.x; v.y = plan.from.y; v.w = plan.from.w; v.h = plan.from.h;
          d.container.position.set(v.x, v.y + (d.transition?.offset ?? 0));
          if (!d.transition) d.container.alpha = plan.from.alpha;
          if (v.kind !== "code" && d.body) this.drawGroupBody(v, d);
        }
        // Only a change of what is visible: no persisting box moves or resizes (an opacity change, such as Focus dimming, may go with it).
        if (wipeOld && plans.every((p) => p.role !== "persisting" || (Math.abs(p.from.x - p.to.x) <= 0.25 && Math.abs(p.from.y - p.to.y) <= 0.25 && Math.abs(p.from.w - p.to.w) <= 0.25 && Math.abs(p.from.h - p.to.h) <= 0.25))) {
          this.trans.duration = transitionDuration("wipe", this.reducedMotion) * motionScale;
          this.startWipe(wipeOld, plans, ghosts, runningWipe);
        }
      } else {
        for (const g of ghosts.values()) g.display.container.destroy({ children: true });
      }
    }
    const t1 = performance.now();
    this.rebuildEdges();
    const t2 = performance.now();
    this.stats.buildMs.edges = t2 - t1;
    this.stats.buildMs.total = t2 - t0;
    this.stats.nodes = nodes.length;
    this.stats.edges = edges.length;
    if (!this.stats.init.firstSetData && nodes.length) {
      const b = this.stats.buildMs;
      this.stats.init.firstSetData = { at: t0, vnodesMs: b.vnodes, nodesMs: b.nodes, edgesMs: b.edges, totalMs: b.total };
    }
    this.requestRender();
  }

  // ---------- semantic zoom (P17-A) ----------

  private semanticZoom: SemanticZoom | null = null;
  private semanticLod: SemanticLod | null = null;
  /** Which layer is drawn follows the layer of the data while the scroll-linked picture is on (levelAdoption.ts); else the decision at once. */
  private adoption: Adoption = initialAdoption();
  private adopt(next: Adoption) {
    this.adoption = next;
    const lod = next.drawn as SemanticLod | null;
    if (lod === this.semanticLod) return;
    this.semanticLod = lod;
    this.syncGrowth();
    this.syncPropsLabels();
    this.stats.semantic.applied = lod;
    this.stats.semantic.changes++;
    this.requestRender();
  }
  setDataLevel(level: SemanticLod | null | undefined) {
    this.adopt(dataArrived(this.adoption, level));
  }
  private unsubscribeSemantic: (() => void) | null = null;

  /**
   * Shares the canvas's Semantic Zoom controller. The scene reports its zoom (the controller ignores it until
   * CanvasPane attaches WebGL) and repaints visible card textures when the applied level changes: the level is
   * part of the texture key, so nodes, edges and geometry are not rebuilt.
   */
  setSemanticZoom(semanticZoom: SemanticZoom | null) {
    if (semanticZoom === this.semanticZoom) return;
    this.unsubscribeSemantic?.();
    this.unsubscribeSemantic = null;
    this.semanticZoom = semanticZoom;
    const apply = (lod: SemanticLod | null) => this.adopt(wantLayer(this.adoption, lod));
    if (semanticZoom) {
      apply(semanticZoom.applied);
      this.unsubscribeSemantic = semanticZoom.subscribe(apply);
    } else apply(null);
  }

  /** Post-study B3: density policy label scaling for file/folder card names (off = unchanged drawing). */
  private densityLabels = false;
  private labelParams: DensityParams = DENSITY_PARAMS;
  private propsLabelsOn = false;
  /** B7 option A: how much plain function cards are drawn larger now (1 = layout size). */
  private cardGrowth = 1;
  private syncGrowth() {
    const g = this.densityLabels && !this.exporting ? cardGrowthOf(this.labelParams as LabelParams, this.cardLevel(), this.vp.zoom) : 1;
    if (g === this.cardGrowth) return;
    this.cardGrowth = g;
    this.nodesRebuildPending = this.edgeRebuildPending = true;
    this.requestRender();
  }
  /** The props label of a JSX relation edge: shown by the readability rule (Symbol layer, policy on, big enough, never exporting). */
  private syncPropsLabels() {
    const on = propsLabelVisible({ layer: this.semanticLod, policyOn: this.densityLabels, exporting: this.exporting || this.blendP < 0.9, zoom: this.vp.zoom, nominalPx: nominalFontPx(this.probe.edgeLabelStyle().text.font), targetPx: this.labelParams.scaleTargetPx });
    if (on === this.propsLabelsOn) return;
    this.propsLabelsOn = on;
    this.edgeRebuildPending = true;
    this.requestRender();
  }
  setDensityLabels(on: boolean, params: DensityParams = DENSITY_PARAMS) {
    if (on === this.densityLabels && params === this.labelParams) return;
    this.densityLabels = on;
    this.labelParams = params;
    this.syncGrowth();
    this.syncPropsLabels();
    for (const d of this.displays.values()) d.texKey = undefined;
    this.requestRender();
  }

  /** Zoom-out floor for user zoom (wheel, zoom buttons) while the folder level is drawn; never raises the current zoom. */
  private zoomOutFloor: number | null = null;
  setZoomOutFloor(floor: number | null) {
    this.zoomOutFloor = floor !== null && Number.isFinite(floor) && floor > 0 ? floor : null;
  }
  private userMinZoom() {
    return this.zoomOutFloor === null ? this.minZoom : Math.max(this.minZoom, Math.min(this.zoomOutFloor, this.vp.zoom));
  }

  /** The quantized scale a header name wants at the current zoom and level (1 = none). */
  private headerLabelStep() {
    return this.densityLabels && !this.exporting ? labelStepOf(this.labelParams as LabelParams, this.semanticLod, this.vp.zoom) : 1;
  }

  /**
   * The level a code card is drawn by. D2 (visibility mode): a Symbol the user has shown is a Symbol at every global layer, so at the File and Folder layers its card follows the
   * Symbol rules (full card, name scale, zoom-based secondary line); the global layer only chooses what is shown. Otherwise the global level, as before.
   */
  private cardLevel(): SemanticLod | null {
    return cardLevelOf(this.semanticLod, this.visibilityWipe);
  }

  /** Symbol/Detail card names: the scale step, and whether the secondary line (caption, signature) is too small to draw. */
  private codeLabelState(): { step: number; secondaryOff: boolean; boldSmall: boolean; boldScaled: boolean } {
    const lod = this.cardLevel();
    if (!this.densityLabels || this.exporting || (lod !== "symbol" && lod !== "detail")) return { step: 1, secondaryOff: false, boldSmall: false, boldScaled: false };
    const p = this.labelParams as LabelParams;
    const step = this.stableStep(lod);
    // Adaptive optical sizing (p.roundUp marks adaptive): a name that is small on screen, enlarged or not, is drawn one weight heavier.
    const base = p.nominalLabelPx[lod] * this.vp.zoom;
    return { step, secondaryOff: !secondaryVisible(this.vp.zoom, 1, this.labelParams), boldSmall: Boolean(p.roundUp) && opticalWeightAdd(base) > 0, boldScaled: Boolean(p.roundUp) && step > 1 && opticalWeightAdd(base * step) > 0 };
  }

  /** The visual importance of focus context, from the one shared table: the adaptive policy softens it, the other policies keep what they drew. */
  private focusEmphasis(): FocusEmphasis {
    return this.densityLabels && (this.labelParams as LabelParams).roundUp ? FOCUS_EMPHASIS_ADAPTIVE : FOCUS_EMPHASIS_LEGACY;
  }

  /** The step drawn at the current zoom. The adaptive policy keeps the step shown while the wanted size stays near the boundary to its neighbour (no flicker); computed once per zoom value and level. */
  private stepMemo = new Map<string, { zoom: number; step: number }>();
  private stableStep(lod: SemanticLod): number {
    const p = this.labelParams as LabelParams;
    if (!p.roundUp) return labelStepOf(p, lod, this.vp.zoom);
    const memo = this.stepMemo.get(lod);
    if (memo && memo.zoom === this.vp.zoom) return memo.step;
    const step = labelStepStable(p, lod, this.vp.zoom, memo?.step ?? null);
    this.stepMemo.set(lod, { zoom: this.vp.zoom, step });
    return step;
  }

  /** Secondary card text is left out at the File and Folder levels, never while exporting (export keeps the full representation). */
  private hideSecondaryText() {
    // P24-B1: an export keeps the level's compact cards, like the screen (it used to show the secondary line).
    // D2: no compact cards by layer; the card shows what a Symbol shows (the zoom-based rule, codeLabelState, still hides a line that is too small).
    return !this.visibilityWipe && (this.semanticLod === "file" || this.semanticLod === "folder");
  }

  private lastRoom = "";
  private reportCardRoom() {
    if (!this.cb.onCardRoom) return;
    const rooms: number[] = [];
    for (const v of this.vnodes.values()) if (v.kind === "code" && v.nameRoom !== undefined && !v.collapsed) rooms.push(v.nameRoom);
    const room = cardRoomStats(rooms);
    if (!room) return;
    const key = `${room.p25}|${room.median}`;
    if (key === this.lastRoom) return;
    this.lastRoom = key;
    this.cb.onCardRoom(room);
  }

  private ghostSink: ((id: string, display: NodeDisplay) => void) | null = null;

  private rebuildNodes() {
    this.stats.semantic.nodeRebuilds++;
    this.keyboardDirty = true;
    const t0 = performance.now();
    this.vnodes = buildVNodes(this.nodes, this.probe, this.overrides, this.cardGrowth, (this.labelParams as LabelParams).growth?.axis ?? "both", this.focusEmphasis());
    const t1 = performance.now();
    this.stats.buildMs.vnodes = t1 - t0;
    this.drawOrder = [...this.vnodes.values()].sort((a, b) => a.z - b.z || a.order - b.order);
    this.stats.collapsed = this.drawOrder.filter((v) => v.collapsed).length;
    this.reportCardRoom();
    const seen = new Set<string>();
    const transitionsEnabled = document.documentElement.dataset.cogicDisableGroupMotion !== "true";
    for (const v of this.drawOrder) {
      seen.add(v.id);
      let d = this.displays.get(v.id);
      if (!d) {
        d = { key: "", container: new Container() };
        this.displays.set(v.id, d);
        this.nodeLayer.addChild(d.container);
      }
      d.container.zIndex = v.z * 1e6 + v.order;
      const previousOffset = d.transition?.offset ?? 0;
      d.container.position.set(v.x, v.y);
      const mode = v.flow.data?.transitionState;
      const transition = d.transition;
      if (typeof mode === "string" && transitionsEnabled) {
        if (transition?.mode !== mode) {
          const group = v.kind !== "code";
          const alpha = v.alpha;
          const normal = { alpha, scale: 1, offset: 0 };
          const expandedStart = { alpha: group ? 0.78 * alpha : 0, scale: group ? 0.99 : 0.97, offset: group ? 0 : -10 };
          const collapsingEnd = { alpha: group ? alpha * (v.kind === "folder" ? 0.94 : 1) : 0, scale: group ? 1 : 0.97, offset: group ? 0 : -10 };
          const collapsing = mode === "collapsing";
          d.transition = {
            mode,
            start: performance.now(),
            duration: collapsing ? 180 : 220,
            offset: previousOffset,
            from: transition
              ? { alpha: d.container.alpha, scale: d.container.scale.x, offset: clamp(previousOffset, -10, 0) }
              : collapsing ? { ...normal, alpha: d.container.alpha } : expandedStart,
            to: collapsing ? collapsingEnd : normal,
          };
        }
      } else {
        d.transition = undefined;
        d.container.alpha = v.alpha;
        d.container.scale.set(1);
      }
      if (d.key !== v.key) {
        this.buildNodeDisplay(v, d);
        d.key = v.key;
        d.texKey = undefined; // repaint on next frame if visible
      }
      // P23-C.2: the key has no height, and a transition replaced by a non-animated update leaves the body at its mid-transition size: repaint it to the vnode size.
      else if (v.kind !== "code" && d.body && groupBodyStale(d.bodySize, v)) this.drawGroupBody(v, d);
      this.checkPulse(v);
    }
    for (const [id, d] of this.displays) {
      if (seen.has(id)) continue;
      // P17-F: a display that leaves during a transition fades out as a ghost.
      if (this.ghostSink) this.ghostSink(id, d);
      else d.container.destroy({ children: true });
      this.displays.delete(id);
    }
    this.stats.buildMs.nodes = performance.now() - t1;
    // P18-C3C: the drawn header extents for the routing obstacle model (shared refiner, routeRefinerStore)
    for (const v of this.vnodes.values()) {if (v.header) {reportHeaderWidth(v.id, v.header.x + v.header.w - ROUTE_HEADER_LEFT);}}
    // D2: the centred labels' protected regions, for edge routing and edge label placement (replaced as a whole, so a group that is open again drops out)
    const labels = new Map<string, { x: number; y: number; w: number; h: number }>();
    for (const v of this.vnodes.values()) {if (v.labelBlock) {labels.set(v.id, v.labelBlock);}}
    setCenterLabels(labels);
  }

  private gradient(g: LinearGradient): FillGradient {
    const key = JSON.stringify(g);
    let fg = this.gradients.get(key);
    if (!fg) {
      const a = (g.angleDeg * Math.PI) / 180;
      const dx = Math.sin(a);
      const dy = -Math.cos(a);
      // normalized box space; exact for 0/90/180/270deg, corner-to-corner for diagonals
      const start = { x: 0.5 - dx / 2, y: 0.5 - dy / 2 };
      const end = { x: 0.5 + dx / 2, y: 0.5 + dy / 2 };
      fg = new FillGradient({
        type: "linear",
        start,
        end,
        textureSpace: "local",
        colorStops: g.stops.map((s) => {
          const c = parseColor(s.color) ?? { r: 0, g: 0, b: 0, a: 0 };
          return { offset: clamp(s.pos, 0, 1), color: rgbaString(c) };
        }),
      });
      this.gradients.set(key, fg);
    }
    return fg;
  }

  /** Fills, borders, inset rings and outer shadows of a group box as vectors (groups are too large for textures). */
  private drawBox(g: Graphics, w: number, h: number, st: BoxStyle, dashed: boolean) {
    const r = Math.min(st.radius, w / 2, h / 2);
    const bg = toPixi(st.backgroundColor);
    if (bg.alpha > 0) g.roundRect(0, 0, w, h, r).fill({ color: bg.color, alpha: bg.alpha });
    for (const grad of [...st.gradients].reverse()) g.roundRect(0, 0, w, h, r).fill(this.gradient(grad));
    for (const s of st.shadows.filter((x) => x.inset && x.blur === 0 && !x.x && !x.y && x.spread > 0)) {
      const c = toPixi(s.color);
      const inset = st.top.width + s.spread / 2;
      g.roundRect(inset, inset, w - 2 * inset, h - 2 * inset, Math.max(0, r - inset)).stroke({ width: s.spread, color: c.color, alpha: c.alpha });
    }
    const bw = st.top.width;
    if (bw > 0 && st.top.style !== "none") {
      const c = toPixi(st.top.color);
      const half = bw / 2;
      if (!dashed) {
        g.roundRect(half, half, w - bw, h - bw, Math.max(0, r - half)).stroke({ width: bw, color: c.color, alpha: c.alpha });
      } else {
        const pts = roundRectPoints(half, half, w - bw, h - bw, Math.max(0, r - half));
        traceDashes(g, pts, [3 * bw, 3 * bw]);
        g.stroke({ width: bw, color: c.color, alpha: c.alpha, cap: "butt" });
      }
    }
  }

  private shadowSprite(st: BoxStyle): NineSliceSprite | undefined {
    const outer = st.shadows.filter((s) => !s.inset && s.blur > 0);
    if (!outer.length) return undefined;
    const m = boxOverflow({ ...st, shadows: outer });
    const r = st.radius;
    const core = 2 * r + 4;
    const key = JSON.stringify([outer, r]);
    let tex = this.shadowTextures.get(key);
    if (!tex) {
      const size = core + 2 * m;
      const res = 2;
      const c = document.createElement("canvas");
      c.width = Math.ceil(size * res);
      c.height = Math.ceil(size * res);
      const ctx = c.getContext("2d")!;
      ctx.scale(res, res);
      paintBox(ctx, m, m, core, core, {
        ...st,
        shadows: outer,
        backgroundColor: "rgba(0,0,0,0)",
        gradients: [],
        top: { ...st.top, width: 0 },
        right: { ...st.right, width: 0 },
        bottom: { ...st.bottom, width: 0 },
        left: { ...st.left, width: 0 },
      });
      tex = new Texture({ source: new CanvasSource({ resource: c, resolution: res }) });
      this.shadowTextures.set(key, tex);
    }
    const edge = m + r + 2;
    const s = new NineSliceSprite({ texture: tex, leftWidth: edge, rightWidth: edge, topHeight: edge, bottomHeight: edge });
    s.position.set(-m, -m);
    return s;
  }

  private buildNodeDisplay(v: VNode, d: NodeDisplay) {
    d.container.removeChildren().forEach((c) => c.destroy());
    d.closed = undefined;
    d.blended = false;
    d.nameSprite = undefined;
    d.nameKey = undefined;
    d.sprite = undefined;
    d.body = undefined;
    d.shadow = undefined;
    if (v.kind === "code") {
      d.sprite = new Sprite(Texture.EMPTY);
      d.sprite.position.set(-v.margin, -v.margin);
      d.container.addChild(d.sprite);
      return;
    }
    const gs = this.probe.groupStyle(v.kind, v.groupStates ?? "");
    const shadow = this.shadowSprite(gs.body);
    if (shadow) {
      shadow.width = v.w + 2 * -shadow.x;
      shadow.height = v.h + 2 * -shadow.y;
      d.shadow = shadow;
      d.container.addChild(shadow);
    }
    const body = new Graphics();
    d.body = body;
    d.container.addChild(body);
    this.drawGroupBody(v, d);
    d.sprite = new Sprite(Texture.EMPTY);
    d.sprite.position.set(v.header!.x - v.margin, v.header!.y - v.margin);
    d.container.addChild(d.sprite);
  }

  /** A group's body (box and connection points) at the vnode's current size; P17-F redraws it while a transition resizes the group. The header is a texture of its own, so text never stretches. */
  private drawGroupBody(v: VNode, d: NodeDisplay) {
    if (!d.body) return;
    const gs = this.probe.groupStyle(v.kind as "file" | "folder", v.groupStates ?? "");
    d.body.clear();
    this.drawBox(d.body, v.w, v.h, gs.body, gs.dashed);
    for (const hb of ["in-control", "out-control", "in-dataflow", "out-dataflow"].map((k) => gs.handles[k])) {
      const x = hb.xa * v.w + hb.xb;
      const y = hb.ya * v.h + hb.yb;
      const fill = toPixi(hb.box.backgroundColor);
      const stroke = toPixi(hb.box.top.color);
      const bw = hb.box.top.width;
      d.body.circle(x + hb.w / 2, y + hb.h / 2, hb.w / 2 - bw / 2).fill({ color: fill.color, alpha: fill.alpha });
      if (bw) d.body.circle(x + hb.w / 2, y + hb.h / 2, hb.w / 2 - bw / 2).stroke({ width: bw, color: stroke.color, alpha: stroke.alpha });
    }
    if (d.shadow) {
      d.shadow.width = v.w + 2 * -d.shadow.x;
      d.shadow.height = v.h + 2 * -d.shadow.y;
    }
    d.bodySize = { w: v.w, h: v.h };
  }

  private nodeTexKey(v: VNode, forceFull = false) {
    const hoverChild = this.hover?.kind === "child" && v.children?.some((c) => c.item.id === this.hover!.id) ? this.hover.id : "";
    const hoverHeader = this.hover?.kind === "header" && this.hover.id === v.id ? "h" : "";
    // The semantic token comes before the hover parts, which ensureNodeTexture reads from the end of the key.
    const code = v.kind === "code" ? this.codeLabelState() : null;
    const step = code ? code.step : this.headerLabelStep();
    const semantic = code
      ? (this.hideSecondaryText() ? "sz:compact" : step > 1 || code.secondaryOff || code.boldSmall ? `ls:${step}${code.secondaryOff ? "x" : ""}${(this.labelParams as LabelParams).roundUp ? "f" : ""}${code.boldSmall ? "u" : ""}${code.boldScaled ? "s" : ""}` : "")
      : `${step > 1 ? `ls:${step}` : ""}${this.nameOn.has(v.id) ? "@nm@" : ""}`;
    const hoverCard = this.hover?.kind === "card" && this.hover.id === v.id && !this.exporting ? "card" : "";
    return `${v.key}|${code && !forceFull && this.cardMarkOnly(v) ? "mk" : semantic}|${hoverCard}|${hoverChild}|${hoverHeader}`;
  }

  /** Name scale per painted card texture key (measurement only; a texture cache hit does not paint again). */
  private nameScaleByKey = new Map<string, number>();

  /** The second (name) layer of a card is off, and holds no texture (a retired atlas destroys it). */
  private hideNameLayer(d: NodeDisplay) {
    if (!d.nameSprite) return;
    d.nameSprite.visible = false;
    if (d.nameKey !== undefined) { d.nameSprite.texture = Texture.EMPTY; d.nameKey = undefined; }
  }

  /** A card's texture for a texture key (painted at the size the key encodes, cached in the atlas). */
  private cardTexture(v: VNode, key: string): Texture {
    const m = v.margin;
    const hoverChild = key.split("|").at(-2) || null;
    // The texture is painted at the target size (the size its key encodes), never at a transition's interpolated v.w/v.h.
    const size = paintedCardSize(v);
    return this.atlas.get(key, size.w + 2 * m, size.h + 2 * m, (ctx) => {
      ctx.translate(m, m);
      if (key.includes("|mk|")) { paintCodeMark(ctx, v, this.probe); this.nameScaleByKey.set(key, 1); return; }
      const label = /\|ls:([\d.]+)([xfus]*)\|/.exec(key);
      paintCode(ctx, v, this.probe, hoverChild, key.includes("|sz:compact|"), key.split("|").at(-3) === "card", label ? Number(label[1]) : 1, Boolean(label?.[2].includes("x")), Boolean(label?.[2].includes("f")), Boolean(label?.[2].includes("u")), Boolean(label?.[2].includes("s")));
      this.nameScaleByKey.set(key, v.nameScaleUsed ?? 1);
    });
  }

  private ensureNodeTexture(v: VNode, d: NodeDisplay) {
    const key = this.nodeTexKey(v);
    if (d.texKey === key && this.atlas.has(key) && d.sprite) return;
    if (!d.sprite) return;
    const m = v.margin;
    if (v.kind === "code") {
      d.sprite.texture = this.cardTexture(v, key);
      d.nameScale = this.nameScaleByKey.get(key) ?? 1;
    } else {
      const hb = v.header!;
      const hover = key.endsWith("|h");
      d.sprite.texture = this.atlas.get(key, hb.w + 2 * m, hb.h + 2 * m, (ctx) => {
        ctx.translate(m, m);
        paintHeader(ctx, v, this.probe, hover, this.headerLabelStep(), key.includes("@nm@"));
      });
    }
    d.texKey = key;
  }

  /**
   * A plain card's texture is painted at its target size; while a transition interpolates the card's geometry the
   * sprite is stretched to that geometry, so the drawn border always meets the edge ends (anchors use v.w/v.h).
   * At rest the scale is 1.
   */
  private syncCardSprite(v: VNode, d: NodeDisplay) {
    if (v.kind !== "code" || !d.sprite) return;
    const { sx, sy } = cardSpriteScale(v);
    if (this.blendActive()) {
      // Scroll-linked zoom: the card grows about its own centre (its place and its layout box do not change) and appears
      const r = this.rv(this.fileOfNode(v)), k = this.cardK(v), cw = v.card?.w ?? v.w, ch = v.card?.h ?? v.h;
      d.sprite.scale.set(sx * k, sy * k);
      d.sprite.position.set(cw / 2 - k * (cw / 2 + v.margin * sx), ch / 2 - k * (ch / 2 + v.margin * sy));
      d.sprite.alpha = r.cardAlpha;
      d.blended = true;
      // the name appears by the card's size on screen: its full texture fades in over the mark (a second layer), never a switch at one zoom
      const t = getScrollTuning();
      const nv = t.nameGradual ? nameVisibility(this.blendCardPx(v), t.nameMinPx, t.nameFadePx) : 0;
      if (nv > 0 && nv < 1) {
        const layer = d.nameSprite ?? (d.nameSprite = d.container.addChild(new Sprite(Texture.EMPTY)));
        const key = this.nodeTexKey(v, true);
        if (d.nameKey !== key || !this.atlas.has(key)) { layer.texture = this.cardTexture(v, key); d.nameKey = key; }
        layer.scale.copyFrom(d.sprite.scale);
        layer.position.copyFrom(d.sprite.position);
        layer.alpha = r.cardAlpha * nv;
        layer.visible = true;
      } else this.hideNameLayer(d);
      return;
    }
    if (d.blended) { d.sprite.alpha = 1; d.blended = false; }
    this.hideNameLayer(d);
    if (d.sprite.scale.x !== sx || d.sprite.scale.y !== sy) d.sprite.scale.set(sx, sy);
    d.sprite.position.set(-v.margin * sx, -v.margin * sy);
  }

  // ---------- edges ----------

  private rebuildEdges(labelsOnly = false) {
    const t0 = performance.now();
    const work = this.stats.edgeWork;
    const mesh = this.edgeMeshes;
    // P18-C1: fixed subdivision while a transition runs and on its last frame; the exact adaptive subdivision once the
    // view is at rest (refineRoutes, REFINE_DELAY_MS later) and for exports. End points are exact in both modes.
    const baseMode: "exact" | "motion" = this.trans ? "motion" : "exact";
    const modeOf = (id: string): "exact" | "motion" => (baseMode === "motion" || (this.coarseRoutes && !this.exactIds.has(id)) ? "motion" : "exact");
    const refining = this.refining;
    this.refining = false;
    const timing = emptyBreakdown();
    if (labelsOnly) work.labelRefreshes++;
    else work.rebuilds++;
    if (!labelsOnly && !mesh) {
      for (const c of this.edgeLayer.removeChildren()) {
        const graphics = (c as Container).removeChildren() as Graphics[];
        for (const g of graphics) {
          const context = g.context;
          g.destroy();
          if (g.destroyed && context.instructions === null) work.disposed++;
          else work.removedWithoutDestroy++;
        }
        c.destroy();
      }
      work.dashSegments = 0;
    }
    const css = this.probe.edgeStroke();
    const low = this.lowDetail.low;
    type Layer = { solid: Graphics; dashed: Graphics; dashedSolid: Graphics };
    const layers = new Map<number, Layer>();
    const layer = (z: number): Layer => {
      let l = layers.get(z);
      if (!l) {
        l = { solid: new Graphics(), dashed: new Graphics(), dashedSolid: new Graphics() };
        work.created += 3;
        const c = new Container();
        c.zIndex = z;
        c.addChild(l.solid, l.dashedSolid, l.dashed);
        this.edgeLayer.addChild(c);
        layers.set(z, l);
      }
      return l;
    };
    const labelSpecs: Array<Omit<LabelDisplay, "sprite">> = [];
    // P18-D: labelled edges to place on their drawn routes (one pass per state, at rest)
    const placeReq: Array<{ idx: number; item: LabelItem; key: string; wrapped?: () => void }> = [];
    let vertices = 0;
    const meshEntries: EdgeMeshEntry[] = [];
    const seenRoutes = new Set<string>();
    const marked = new Set<string>();
    if (!labelsOnly) this.labelEdges = [];
    const tr = this.trans;
    // P18-C3A: hybrid routing refines static routes only (never during a transition: routes then follow the canonical
    // route of the moving ends, and the final frame refines once, from the refiner's cache when it can).
    const refiner = !labelsOnly && !tr && mesh ? getRouteRefiner() : null;
    refiner?.beginFrame();
    for (const e of labelsOnly ? this.labelEdges : tr ? [...this.edges, ...tr.ghostEdges] : this.edges) {
      const s = this.vnodes.get(e.source) ?? tr?.ghosts.get(e.source)?.vnode;
      const t = this.vnodes.get(e.target) ?? tr?.ghosts.get(e.target)?.vnode;
      if (!s || !t) continue;
      // P17-F: leaving edges (ghosts: no label, badge, hit target or keyboard control) fade out first, arriving ones fade in after.
      const role = tr?.edgeRoles.get(e.id) ?? "persisting";
      const ghost = role === "exiting";
      const fade = (tr ? edgeFade(role, tr.t) : 1) * this.edgeBlendAlpha(e);
      const isDataflow = e.type === "dataflow";
      const tA = performance.now();
      // P18-B: the right-side target handles of same-card relations resolve through the source handle at that place.
      const sHandle = e.sourceHandle ?? (isDataflow ? "out-dataflow" : "out-control");
      const tHandle = e.targetHandle ?? (isDataflow ? "in-dataflow" : "in-control");
      const sa = handleAnchor(s, rightSideSourceOf(sHandle) ?? sHandle, this.probe);
      const ta = handleAnchor(t, rightSideSourceOf(tHandle) ?? tHandle, this.probe);
      if (!sa || !ta) continue;
      const data = (e.data ?? {}) as EdgePortData & { lane?: number; label?: string; muted?: boolean; collapsedBridge?: boolean; highlighted?: boolean; marker?: boolean; aggregate?: AggregateData; labelSlot?: number; jsxProps?: PropsEdgeLabel };
      const lane = data.lane ?? 0;
      // P18-B semantic anchors (src/shared/edgeRoute.ts): ports, member-row ends leaving the class card, same-card brackets.
      const sw = s.card?.w ?? s.w, tw = t.card?.w ?? t.w;
      const se: RouteEnd = { ...sa, dy: data.sourceDy, exitX: data.sourceMember ? exitXFor(s.x, sw, sa.pos) : undefined };
      const te: RouteEnd = { ...ta, dy: data.targetDy, exitX: data.targetMember ? exitXFor(t.x, tw, ta.pos) : undefined };
      const sameCardX = data.sameCardLane !== undefined ? sameCardXFor(s.x, sw, data.sameCardLane) : undefined;
      timing.anchorMs += performance.now() - tA;
      let route = mesh ? this.routes.get(e.id) : undefined;
      if (mesh && !labelsOnly) {
        // P18-C1: the canonical route (numeric commands) and its mesh, rebuilt only when an input changed. During a
        // transition the stroke uses fixed subdivision (stable vertex count, in-place chunk updates); the last frame
        // (no transition) rebuilds with the exact adaptive subdivision.
        const tessMode = modeOf(e.id);
        const canonicalKey = `${e.type}|${se.x}|${se.y}|${se.pos}|${se.dy ?? ""}|${se.exitX ?? ""}|${te.x}|${te.y}|${te.pos}|${te.dy ?? ""}|${te.exitX ?? ""}|${lane}|${sameCardX ?? ""}`;
        const tF = performance.now();
        const refined = refiner ? refiner.route(e.id, canonicalKey, () => routedEdgePath(e.type, se, te, lane, sameCardX).cmds, e.source, e.target, sameCardX !== undefined) : null;
        if (refiner) timing.routeMs += performance.now() - tF;
        const key = `${e.type}|${tessMode}|${canonicalKey}${refined ? `|rr${refined.serial}` : ""}`;
        if (route?.key === key) { work.routesReused++; timing.routesReused++; }
        else {
          const tR = performance.now();
          const canonical = routedEdgePath(e.type, se, te, lane, sameCardX);
          const geometry = refined ? { ...canonical, cmds: refined.cmds as Cmd[] } : canonical;
          const tT = performance.now();
          route = { key, geometry, commandCount: geometry.cmds.length, path: tessellateEdge(geometry.cmds, tessMode) };
          timing.routeMs += tT - tR;
          timing.tessellateMs += performance.now() - tT;
          this.routes.set(e.id, route);
          work.routesBuilt++;
          timing.routesBuilt++;
        }
        seenRoutes.add(e.id);
      }
      timing.edges++;
      const geo = route?.geometry ?? routedEdgePath(e.type, se, te, lane, sameCardX);
      if (!labelsOnly && !ghost && (data.aggregate || data.label || data.jsxProps)) this.labelEdges.push(e);
      if (!labelsOnly) {
        const architectureRole = ["incoming", "outgoing", "internal", "cycle"].find((name) => e.className?.includes(`cgArchitectureEdge--${name}`));
        const architectureColor = architectureRole
          ? getComputedStyle(this.host).getPropertyValue(`--cg-architecture-${architectureRole}`).trim() || null
          : null;
        const stroke = edgeColor(architectureColor ?? e.style?.stroke ?? (this.keyboardSelectedEdge === e.id ? "#555" : css.color));
        const width = Number(e.style?.strokeWidth ?? css.width) || css.width;
        const focusContext = e.className?.includes("cgFocus--context");
        const alpha = (focusContext ? this.focusEmphasis().edgeContext : Number(e.style?.opacity ?? 1)) * stroke.alpha * fade;
        const dash = edgeDash(e.style?.strokeDasharray);
        if (route) {
          const marker = typeof e.markerEnd === "object" ? e.markerEnd : null;
          const markerStyle = edgeColor(architectureColor ?? marker?.color ?? css.color ?? DEFAULT_MARKER);
          const markerScale = ((marker?.width ?? 12.5) * width) / 20;
          if (marker && route.path.end && route.arrowScale !== markerScale) {
            const tW = performance.now();
            route.arrow = tessellateArrow(route.path.end, route.path.angle, markerScale);
            timing.tessellateMs += performance.now() - tW;
            route.arrowScale = markerScale;
          }
          if (data.marker && route.path.length > 0) {
            marked.add(e.id);
            const existing = this.flowMarkers.get(e.id);
            if (!existing || existing.path !== route.path) {
              const display = existing?.display ?? new Graphics()
                .circle(0, 0, 6.5).fill({ color: 0x0f172a, alpha: 0.85 })
                .circle(0, 0, 4.5).fill(0x38bdf8);
              if (!existing) this.flowMarkerLayer.addChild(display);
              this.flowMarkers.set(e.id, { display, path: route.path, start: performance.now() });
            }
          }
          meshEntries.push({
            z: e.zIndex ?? 0, path: route.path.part, arrow: marker ? route.arrow : undefined,
            width, color: stroke.color, alpha, dash, animated: Boolean(e.animated && dash), markerColor: markerStyle.color,
            markerAlpha: (focusContext ? this.focusEmphasis().edgeContext : Number(e.style?.opacity ?? 1)) * markerStyle.alpha * fade,
          });
          vertices += route.commandCount;
        } else {
          const cmds = geo.cmds;
          const L = layer(e.zIndex ?? 0);
          const style = { width, color: stroke.color, alpha, cap: "butt" as const, join: "miter" as const };
          if (dash) {
            work.dashSegments += traceDashes(L.dashed, flatten(cmds, 4), dash);
            L.dashed.stroke(style);
            tracePath(L.dashedSolid, cmds);
            L.dashedSolid.stroke(style);
          } else {
            tracePath(L.solid, cmds);
            L.solid.stroke(style);
          }
          // marker
          const marker = typeof e.markerEnd === "object" ? e.markerEnd : null;
          if (marker) {
            const last = cmds[cmds.length - 1];
            const end: Pt = { x: last.p[last.p.length - 2], y: last.p[last.p.length - 1] };
            const mc = edgeColor(architectureColor ?? marker.color ?? css.color ?? DEFAULT_MARKER);
            const mAlpha = (focusContext ? this.focusEmphasis().edgeContext : Number(e.style?.opacity ?? 1)) * mc.alpha * fade;
            const target = dash ? [L.dashed, L.dashedSolid] : [L.solid];
            for (const g of target) {
              const sc = traceArrow(g, end, endAngle(cmds), marker.width ?? 12.5, width);
              g.fill({ color: mc.color, alpha: mAlpha });
              g.stroke({ width: sc, color: mc.color, alpha: mAlpha, join: "round", cap: "round" });
            }
          }
          vertices += cmds.length;
        }
      }
      // labels and badges (React Flow's edge label layer)
      if (ghost) {
        // a leaving edge keeps no label or badge
      } else if (data.aggregate) {
        const agg = data.aggregate;
        const info: BadgeInfo = {
          id: agg.id,
          kind: agg.kind,
          kindLabel: agg.kindLabel,
          count: agg.members.length,
          focusedLabel: agg.focusedLabel,
          focusRelated: agg.focusRelatedIds?.length,
          selected: agg.selected,
          muted: Boolean(agg.muted),
        };
        const p = badgeParts(info, this.probe, low);
        const m = boxOverflow(p.st.box) + 2;
        labelSpecs.push({
          x: geo.labelX,
          y: geo.labelY,
          // P18-D: badges sit on their own route (placed below); the old fixed lift of dataflow badges is gone
          offsetY: 0,
          // P17-F.1: badges scale with the world like nodes and edge labels (no screen-size floor when zoomed out).
          screenScale: false,
          w: p.w,
          h: p.h,
          margin: m,
          texKey: `badge|${info.kind}|${info.kindLabel ?? ""}|${info.count}|${info.focusedLabel ?? ""}|${info.focusRelated ?? ""}|${info.selected}|${low}`,
          paint: (ctx, hover) => {
            ctx.translate(m, m);
            paintAggregateBadge(ctx, info, this.probe, low, hover);
          },
          badge: { info, agg, shown: `${p.kindText}${p.countText}`.trim() },
          edgeId: e.id,
          alpha: (p.st.opacity < 1 ? p.st.opacity : info.muted && !info.selected ? 0.45 : 1) * fade,
        });
        // the size is the drawn one (what the renderer measured), not the estimate; a relation in the Focus (or selected) is placed first, so it gets the best position
        placeReq.push({ idx: labelSpecs.length - 1, key: route?.key ?? "", item: { id: e.id, cmds: geo.cmds, size: { w: p.w, h: p.h }, slot: data.labelSlot, priority: agg.members.length + (agg.selected || (agg.focusRelatedIds?.length ?? 0) > 0 ? FOCUS_LABEL_PRIORITY : 0) } });
      } else if (data.label) {
        const slot = this.probe.edgeLabelStyle();
        const text = data.label;
        const w = edgeLabelWidth(text, slot);
        const m = boxOverflow(slot.box) + 2;
        const border = data.highlighted ? "rgba(56,189,248,0.75)" : undefined;
        labelSpecs.push({
          x: geo.labelX,
          y: geo.labelY,
          offsetY: 0,
          screenScale: false,
          w,
          h: slot.height,
          margin: m,
          texKey: `label|${text}|${border ?? ""}`,
          edgeId: e.id,
          paint: (ctx) => {
            ctx.translate(m, m);
            paintEdgeLabel(ctx, text, slot, border);
          },
          alpha: (data.muted ? 0.28 : data.collapsedBridge ? 0.55 : 1) * fade,
        });
        // The one-row design is the default. A data-flow label also carries its two-line form, used only when the single row finds no place.
        const lines = labelWrapLines(text);
        const wrapSize = lines ? edgeLabelLinesSize(lines, slot) : undefined;
        const spec = labelSpecs[labelSpecs.length - 1];
        const wrapped = lines && wrapSize ? () => { spec.w = wrapSize.w; spec.h = wrapSize.h; spec.texKey = `label|${text}|${border ?? ""}|2l`; spec.paint = (ctx: CanvasRenderingContext2D) => { ctx.translate(m, m); paintEdgeLabelLines(ctx, lines, slot, border); }; } : undefined;
        placeReq.push({ idx: labelSpecs.length - 1, key: route?.key ?? "", wrapped, item: { id: e.id, cmds: geo.cmds, size: { w, h: slot.height }, wrap: wrapSize, slot: data.labelSlot, priority: 1 + (data.highlighted ? FOCUS_LABEL_PRIORITY : 0) } });
      } else if (data.jsxProps && this.propsLabelsOn) {
        const slot = this.probe.edgeLabelStyle();
        const lines = data.jsxProps.lines.map((l) => l.text);
        const size = edgeLabelRowsSize(lines, slot);
        const m = boxOverflow(slot.box) + 2;
        labelSpecs.push({
          x: geo.labelX,
          y: geo.labelY,
          offsetY: 0,
          screenScale: false,
          w: size.w,
          h: size.h,
          margin: m,
          texKey: `props|${lines.join("¦")}`,
          edgeId: e.id,
          propsLines: lines,
          paint: (ctx) => {
            ctx.translate(m, m);
            paintEdgeLabelRows(ctx, lines, slot);
          },
          alpha: (data.muted ? 0.28 : 1) * fade,
        });
        placeReq.push({ idx: labelSpecs.length - 1, key: route?.key ?? "", item: { id: e.id, cmds: geo.cmds, size: { w: size.w, h: size.h }, slot: data.labelSlot, priority: 0 } });
      }
    }
    for (const l of layers.values()) {
      l.dashed.visible = !low;
      l.dashedSolid.visible = low;
    }
    if (!labelsOnly) {
      if (mesh) {
        for (const id of this.routes.keys()) if (!seenRoutes.has(id)) this.routes.delete(id);
        if (refiner) scheduleRouteDrain();
        const tM = performance.now();
        const chunks = mesh.update(meshEntries);
        timing.meshMs += performance.now() - tM;
        timing.chunkInPlace += chunks.inPlace;
        timing.chunkRebuilt += chunks.rebuilt;
        work.mesh = { ...mesh.stats(), visible: work.mesh?.visible ?? 0 };
      }
      for (const [id, marker] of this.flowMarkers) {
        if (marked.has(id)) continue;
        marker.display.destroy();
        this.flowMarkers.delete(id);
      }
      this.stats.edgeVertices = vertices;
      work.graphics = work.contexts = layers.size * 3;
    }
    // P18-D: at rest, every label / badge on its drawn route (src/shared/edgeLabel.ts placeLabels): the same pass as the
    // React Flow export. Reused while the routes, sizes and obstacles are unchanged (hover / focus / zoom never redo it).
    // In a transition the route function's point is kept (no per-frame placement cost); the pass runs on the last frame.
    if (!tr && placeReq.length) {
      const tP = performance.now();
      const key = `${labelObstaclesVersion()}#` + placeReq.map((r) => `${r.item.id}|${r.key}|${r.item.size.w}|${r.item.size.h}|${r.item.wrap?.w ?? 0}|${r.item.slot ?? 0}|${r.item.priority}`).join(";");
      if (key !== this.labelPlaceKey) {
        this.labelPlacements = placeLabels(placeReq.map((r) => r.item), getLabelBlocked());
        this.labelPlaceKey = key;
        this.stats.labelPlacement = { count: placeReq.length, ms: performance.now() - tP, passes: (this.stats.labelPlacement?.passes ?? 0) + 1, unclear: [...this.labelPlacements.values()].filter((q) => !q.clear).length };
      }
      const leaders: Array<{ ax: number; ay: number; bx: number; by: number; color: string }> = [];
      for (const r of placeReq) {
        const p = this.labelPlacements.get(r.item.id);
        if (!p) continue;
        labelSpecs[r.idx].x = p.x; labelSpecs[r.idx].y = p.y;
        if (p.form === "wrapped") r.wrapped?.();
        if (p.leader) leaders.push({ ...p.leader, color: labelSpecs[r.idx].badge ? "rgba(148,163,184,0.9)" : "rgba(56,189,248,0.8)" });
      }
      this.drawLeaders(leaders);
      if (this.stats.labelPlacement) { this.stats.labelPlacement.leaders = leaders.length; (this.stats.labelPlacement as Record<string, unknown>).leaderDebug = [...this.labelPlacements].map(([id, q]) => [id.split("@@")[1] ?? id, Math.round(q.x), Math.round(q.y), +q.t.toFixed(2), q.clear, q.form ?? "-", q.leader ? 1 : 0]); this.stats.labelPlacement.wrapped = placeReq.filter((r) => this.labelPlacements.get(r.item.id)?.form === "wrapped").length; }
    } else this.drawLeaders([]);
    if (!labelsOnly) this.markHitDirty();
    const t1 = performance.now();
    this.rebuildLabels(labelSpecs);
    this.stats.buildMs.labels = performance.now() - t1;
    if (!labelsOnly) this.stats.buildMs.edges = t1 - t0;
    if (!labelsOnly && refining) {
      const ms = performance.now() - t0;
      this.stats.transitions.refines++;
      this.stats.transitions.refineMs += ms;
      this.stats.transitions.refineMaxMs = Math.max(this.stats.transitions.refineMaxMs, ms);
    }
    if (!labelsOnly && this.trans) {
      const b = this.stats.transitions.breakdown;
      const total = performance.now() - t0;
      b.rebuilds++;
      b.edges += timing.edges; b.routesBuilt += timing.routesBuilt; b.routesReused += timing.routesReused;
      b.anchorMs += timing.anchorMs; b.routeMs += timing.routeMs; b.tessellateMs += timing.tessellateMs; b.meshMs += timing.meshMs;
      b.otherMs += Math.max(0, total - timing.anchorMs - timing.routeMs - timing.tessellateMs - timing.meshMs);
      b.chunkInPlace += timing.chunkInPlace; b.chunkRebuilt += timing.chunkRebuilt;
    }
  }

  private drawLeaders(list: ReadonlyArray<{ ax: number; ay: number; bx: number; by: number; color: string }>) {
    if (!this.leaderG.parent) this.labelLayer.addChildAt(this.leaderG, 0);
    const g = this.leaderG;
    g.clear();
    for (const l of list) {
      const c = toPixi(l.color);
      g.moveTo(l.ax, l.ay).lineTo(l.bx, l.by).stroke({ width: 1.5, color: c.color, alpha: c.alpha });
      g.circle(l.ax, l.ay, 2).fill({ color: c.color, alpha: c.alpha });
    }
  }

  private rebuildLabels(specs: Array<Omit<LabelDisplay, "sprite">>) {
    // P17-F.1: reuse each label's sprite (and so its atlas texture) when the same edge keeps the same label: a
    // transition frame only moves labels and changes their opacity, it does not recreate them.
    const keyOf = (s: { edgeId?: string; texKey: string }) => `${s.edgeId ?? ""}|${s.texKey}`;
    const old = new Map<string, LabelDisplay>();
    for (const l of this.labels) {
      const k = keyOf(l);
      if (old.has(k)) l.sprite.destroy();
      else old.set(k, l);
    }
    let reused = 0;
    this.labels = specs.map((s) => {
      const prev = old.get(keyOf(s));
      if (prev) {
        old.delete(keyOf(s));
        prev.sprite.alpha = s.alpha;
        reused++;
        return { ...s, sprite: prev.sprite, covered: prev.covered };
      }
      const sprite = new Sprite(Texture.EMPTY);
      sprite.roundPixels = Boolean(s.badge);
      sprite.alpha = s.alpha;
      this.labelLayer.addChild(sprite);
      return { ...s, sprite };
    });
    for (const l of old.values()) l.sprite.destroy();
    this.stats.edgeWork.labelsReused = (this.stats.edgeWork.labelsReused ?? 0) + reused;
    this.placeLabels();
    this.scheduleDeclutter();
    this.keyboardDirty = true;
  }

  private placeLabels() {
    for (const l of this.labels) {
      const s = labelWorldScale(this.vp.zoom, l.screenScale);
      l.sprite.scale.set(s);
      l.sprite.position.set(l.x - (l.w / 2 + l.margin) * s, l.y + l.offsetY * s - (l.h / 2 + l.margin) * s);
    }
  }

  private labelScreenRect(l: LabelDisplay) {
    const s = labelWorldScale(this.vp.zoom, l.screenScale);
    const cx = l.x * this.vp.zoom + this.vp.x;
    const cy = (l.y + l.offsetY * s) * this.vp.zoom + this.vp.y;
    const k = s * this.vp.zoom;
    return { left: cx - (l.w / 2) * k, right: cx + (l.w / 2) * k, top: cy - (l.h / 2) * k, bottom: cy + (l.h / 2) * k };
  }

  private scheduleDeclutter() {
    window.clearTimeout(this.declutterTimer);
    this.declutterTimer = window.setTimeout(() => this.declutter(), 150);
  }

  /** Same rule as declutterBadges: hide badges that cover a group header or a badge with more relations. */
  private declutter() {
    type R = { left: number; right: number; top: number; bottom: number };
    const overlaps = (a: R, b: R) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const taken: R[] = [];
    const view = this.viewRectWorld(0);
    for (const v of this.drawOrder) {
      if (!v.header || !intersects(v, view)) continue;
      const hx = (v.x + v.header.x) * this.vp.zoom + this.vp.x;
      const hy = (v.y + v.header.y) * this.vp.zoom + this.vp.y;
      taken.push({ left: hx, right: hx + v.header.w * this.vp.zoom, top: hy, bottom: hy + v.header.h * this.vp.zoom });
    }
    const badges = this.labels.filter((l) => l.badge);
    badges.sort((a, b) => Number(b.badge!.info.selected) - Number(a.badge!.info.selected) || b.badge!.info.count - a.badge!.info.count);
    const overview = this.overviewBadges.low;
    for (const b of badges) {
      // P18-E follow-up: in the overview a badge that is neither selected nor Focus-related is not drawn and takes no
      // space (export draws every badge: the frame ignores `covered` while exporting)
      const zoomHidden = overview && !badgeShownInOverview(b.badge!.info);
      b.zoomHidden = zoomHidden;
      if (zoomHidden) { b.covered = true; b.sprite.visible = false; continue; }
      const r = this.labelScreenRect(b);
      const covered = !b.badge!.info.selected && taken.some((t) => overlaps(r, t));
      if (!covered) taken.push(r);
      b.covered = covered;
      b.sprite.visible = !covered;
    }
    this.requestRender();
  }

  // ---------- frame ----------

  private onVisibilityChange = () => {
    if (document.hidden) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    } else this.requestRender();
  };

  requestRender() {
    if (this.raf || this.destroyed || this.contextUnavailable || !this.hostVisible || this.exporting || document.hidden) return;
    this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    this.raf = 0;
    try {
      injectFault("frame"); // test hook only (COGIC_WEBGL_FAULT); a fatal error in the real frame path
      this.drawFrame(now);
    } catch (error) {
      this.cb.onError?.(error);
    }
  };

  private drawFrame(now: number, snapshot?: { target: RenderTexture; background: string }) {
    if (this.destroyed || !this.renderer) return;
    const t0 = performance.now();
    let again = false;
    if (!this.exporting && this.anim) {
      const t = Math.min(1, (now - this.anim.start) / this.anim.dur);
      const k = (this.anim.easing ?? ease)(t);
      const { from, to } = this.anim;
      this.applyViewport({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, zoom: from.zoom + (to.zoom - from.zoom) * k }, false);
      if (t >= 1) {
        const done = this.anim.resolve;
        this.anim = null;
        done();
        this.onViewportSettled();
      } else again = true;
    }
    this.updateBlend();
    this.updateFolderReveal();
    this.syncGroupNames();
    // P17-F: one step of the running transition (displayed nodes, groups, ghosts); edges follow below.
    const tStep = performance.now();
    const inTransition = Boolean(this.trans);
    if (this.trans && this.stepTransition(now)) again = true;
    if (inTransition) this.stats.transitions.stepMs += performance.now() - tStep;
    if (this.nodesRebuildPending) {
      this.nodesRebuildPending = false;
      this.rebuildNodes();
      // the display state (file progress, shown folders, screen names) is read again from the nodes that are about to be drawn
      this.updateBlend();
      this.updateFolderReveal();
      this.syncGroupNames();
      if (this.trans) this.stepTransition(now);
    }
    if (this.edgeRebuildPending) {
      this.edgeRebuildPending = false;
      this.labelsRefreshPending = false;
      const tr0 = performance.now();
      this.rebuildEdges();
      const batches = getRouteRefiner()?.stats.batches ?? 0;
      if (batches !== this.swapBatches) { this.swapBatches = batches; if (batches) {this.swapRebuildMs = performance.now() - tr0;} }
      if (inTransition) {
        // P17-F.1: what a transition frame costs to re-route edges and place labels (measured, not assumed).
        const ms = performance.now() - tr0;
        this.stats.transitions.rebuildMs += ms;
        this.stats.transitions.rebuildMaxMs = Math.max(this.stats.transitions.rebuildMaxMs, ms);
      }
    } else if (this.labelsRefreshPending) {
      this.labelsRefreshPending = false;
      this.rebuildEdges(true);
    }
    this.world.position.set(this.vp.x, this.vp.y);
    this.world.scale.set(this.vp.zoom);
    const width = snapshot?.target.width ?? this.renderer.width;
    const height = snapshot?.target.height ?? this.renderer.height;
    const resolution = snapshot?.target.source.resolution ?? this.renderer.resolution;
    // Cull and make sure visible items have textures.
    const view = this.viewRectWorld(64 / this.vp.zoom, width, height);
    const lowDetail = !this.exporting && this.lowDetail.low;
    const motion = this.stats.motion;
    motion.dash = false;
    motion.markers = 0;
    if (this.edgeMeshes && this.stats.edgeWork.mesh) {
      this.stats.edgeWork.mesh.visible = this.edgeMeshes.render(
        view, 1 / (this.vp.zoom * resolution), lowDetail, this.exporting ? 0 : 10 * (1 - (now % 500) / 500),
      );
      motion.dash = !this.exporting && !lowDetail && this.edgeMeshes.hasVisibleMotion;
      if (motion.dash) again = true;
    }
    for (const { display, path, start } of this.flowMarkers.values()) {
      display.visible = !this.exporting && intersectsEdge(path.part.bounds, view, 7);
      if (!display.visible) continue;
      const duration = Math.min(6000, Math.max(1200, path.length * 2.5));
      const distance = path.length * (Math.max(0, now - start) % duration) / duration;
      const point = sampleEdge(path.part, distance);
      display.position.set(point.x, point.y);
      motion.markers++;
      again = true;
    }
    let visible = 0;
    for (const v of this.drawOrder) {
      const d = this.displays.get(v.id);
      if (!d) continue;
      const on = intersects(v, view, v.margin + (v.header ? v.header.h : 0));
      if (d.transition) {
        const { start, duration, from, to } = d.transition;
        const t = this.exporting ? 1 : clamp((now - start) / duration, 0, 1);
        const k = ease(t);
        d.container.alpha = from.alpha + (to.alpha - from.alpha) * k;
        d.container.scale.set(from.scale + (to.scale - from.scale) * k);
        d.transition.offset = from.offset + (to.offset - from.offset) * k;
        d.container.y = v.y + d.transition.offset;
        if (t < 1 && on) again = true;
      }
      d.container.visible = on && d.container.alpha > 0;
      if (on) {
        visible++;
        this.ensureNodeTexture(v, d);
        this.syncCardSprite(v, d);
        this.syncGroupBlend(v, d);
      }
    }
    const uiRes = this.uiAtlas.resolution;
    for (const l of this.labels) {
      if (l.covered && !this.exporting) continue;
      if (this.exporting && l.propsLines) { l.sprite.visible = false; continue; } // the props label belongs to the readable on-screen view, never to an export (the export does not depend on the camera)
      const r = this.labelScreenRect(l);
      const on = r.right > 0 && r.left < width && r.bottom > 0 && r.top < height;
      l.sprite.visible = on;
      if (!on) continue;
      const hover = Boolean(this.hover?.kind === "badge" && l.badge && this.hover.id === l.badge.info.id);
      const key = `${l.texKey}|${hover}|${uiRes}`;
      if (l.sprite.texture === Texture.EMPTY || (l.sprite as Sprite & { _k?: string })._k !== key) {
        l.sprite.texture = this.uiAtlas.get(key, l.w + 2 * l.margin, l.h + 2 * l.margin, (ctx) => l.paint(ctx, hover));
        (l.sprite as Sprite & { _k?: string })._k = key;
      }
    }
    // P17-F.1: ghosts are culled and textured like live displays (from the current atlas).
    for (const g of this.trans?.ghosts.values() ?? []) {
      const on = intersects(g.vnode, view, g.vnode.margin + (g.vnode.header ? g.vnode.header.h : 0));
      g.display.container.visible = on && g.display.container.alpha > 0;
      if (on) {
        this.ensureNodeTexture(g.vnode, g.display);
        this.syncCardSprite(g.vnode, g.display);
      }
      this.hideNameLayer(g.display);
      // a leaving group keeps no closed look (its texture belongs to an atlas that may be retired)
      if (g.display.closed) { g.display.closed.container.visible = false; g.display.closed.sprite.visible = false; g.display.closed.sprite.texture = Texture.EMPTY; g.display.closed.texKey = undefined; }
    }
    this.stats.visibleNodes = visible;
    if (!this.exporting && this.keyboard?.active) {
      if (this.keyboardDirty) this.syncKeyboardControls();
      this.keyboard.positionFocus();
    }
    // pulses
    for (const p of [...this.pulses]) {
      const t = (now - p.start) / p.dur;
      if (t >= 1) {
        p.g.destroy();
        this.pulses.splice(this.pulses.indexOf(p), 1);
        continue;
      }
      p.g.alpha = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
      // A focus pulse is transient feedback, not graph content: never part of an export (P17-B).
      p.g.visible = !this.exporting;
      const sc = p.s0 + (p.s1 - p.s0) * ease(t);
      p.g.scale.set(sc);
      again = true;
    }
    this.atlas.flush();
    this.uiAtlas.flush();
    this.drawCalls = 0;
    const tRender = performance.now();
    if (snapshot) this.renderer.render({ container: this.root, target: snapshot.target, clearColor: snapshot.background });
    else this.renderer.render(this.root);
    this.stats.lastDrawCalls = this.drawCalls;
    this.stats.frames++;
    const tEnd = performance.now();
    this.stats.lastFrameMs = tEnd - t0;
    if (this.swapRebuildMs !== null && !snapshot) {
      const sw = this.stats.swap, last = { rebuildMs: this.swapRebuildMs, renderMs: tEnd - tRender, frameMs: tEnd - t0, edges: this.edges.length };
      sw.count++; sw.last = last;
      sw.maxRebuildMs = Math.max(sw.maxRebuildMs, last.rebuildMs); sw.maxRenderMs = Math.max(sw.maxRenderMs, last.renderMs); sw.maxFrameMs = Math.max(sw.maxFrameMs, last.frameMs);
      this.swapRebuildMs = null;
    }
    if (this.stats.firstFrameAt === null && this.nodes.length && !snapshot) {
      this.stats.firstFrameAt = tEnd;
      const a = this.atlas;
      this.stats.init.firstFrame = {
        at: tEnd, prepMs: tRender - t0, renderMs: tEnd - tRender, totalMs: tEnd - t0,
        atlasPaints: a.paints + this.uiAtlas.paints, atlasPaintMs: Math.round(a.paintMs + this.uiAtlas.paintMs), atlasUploads: a.uploads + this.uiAtlas.uploads, atlasResolution: a.resolution,
      };
      requestAnimationFrame(() => {
        if (!this.destroyed) this.stats.init.firstFramePresentedAt = performance.now();
      });
    }
    this.syncStats();
    if (again) this.requestRender();
  }

  private syncStats() {
    const a = this.atlas;
    this.stats.atlas = { resolution: a.resolution, pages: a.pageCount, bytes: a.bytes, entries: a.entryCount, paints: a.paints, paintMs: Math.round(a.paintMs), uploads: a.uploads };
    const u = this.uiAtlas;
    this.stats.uiAtlas = { resolution: u.resolution, pages: u.pageCount, bytes: u.bytes, entries: u.entryCount };
    this.stats.lowDetail = this.lowDetail.low;
  }

  private countDrawCalls(gl: WebGL2RenderingContext | WebGLRenderingContext) {
    const wrap = (name: "drawElements" | "drawArrays") => {
      const orig = (gl[name] as (...a: unknown[]) => void).bind(gl);
      (gl as unknown as Record<string, unknown>)[name] = (...a: unknown[]) => {
        this.drawCalls++;
        orig(...a);
      };
    };
    wrap("drawElements");
    wrap("drawArrays");
  }

  // ---------- camera ----------

  getViewport(): Viewport {
    return { ...this.vp };
  }

  /** P17-G.1c: where the camera is going (a transition's anchor correction or an animated fit), else where it is. A
   *  fallback hands this to React Flow, which draws the final layout at once. */
  getTargetViewport(): Viewport {
    return this.anim ? { ...this.anim.to } : { ...this.vp };
  }

  private applyViewport(vp: Viewport, settle = true) {
    const zoomChanged = vp.zoom !== this.vp.zoom;
    this.vp = { x: vp.x, y: vp.y, zoom: clamp(vp.zoom, this.minZoom, MAX_ZOOM) };
    this.stats.viewport = { ...this.vp };
    if (zoomChanged) {
      this.semanticZoom?.updateZoom("webgl", this.vp.zoom);
      this.syncGrowth();
      this.syncPropsLabels();
      this.placeLabels();
      if (this.overviewBadges.update(this.vp.zoom) !== null) this.scheduleDeclutter();
      if (this.hover?.kind === "edge") this.drawEdgeOutline(this.hover.id);
      const next = this.lowDetail.update(this.vp.zoom);
      if (next !== null) {
        this.cb.onLowDetailChange?.(next);
        if (this.edgeMeshes) this.labelsRefreshPending = true;
        else this.edgeRebuildPending = true;
      }
    }
    // P16-D: before anything is painted (the first fit), pick the settled resolution now. Otherwise the
    // first frame paints every card at zoom 1 and the settle 180 ms later repaints them for the fit zoom.
    if (zoomChanged && !this.atlas.entryCount && !this.uiAtlas.entryCount) this.syncAtlasResolution();
    if (settle) this.scheduleSettle();
    this.requestRender();
  }

  setViewport(vp: Viewport, opts?: { duration?: number; withTransition?: boolean }): Promise<boolean> {
    // P17-F: a camera correction that belongs to the running transition moves on the same clock and curve, so the
    // anchor stays exactly in place while nodes move (both are linear in the same eased parameter).
    if (opts?.withTransition && this.trans && this.trans.duration > 0) {
      const tr = this.trans;
      return new Promise((resolve) => {
        this.anim?.resolve();
        this.anim = { from: { ...this.vp }, to: { ...vp, zoom: clamp(vp.zoom, this.minZoom, MAX_ZOOM) }, start: tr.start, dur: tr.duration, easing: easeOutCubic, resolve: () => resolve(true) };
        this.requestRender();
      });
    }
    if (opts?.duration && opts.duration > 0) {
      return new Promise((resolve) => {
        this.anim?.resolve();
        this.anim = { from: { ...this.vp }, to: { ...vp, zoom: clamp(vp.zoom, this.minZoom, MAX_ZOOM) }, start: performance.now(), dur: opts.duration!, resolve: () => resolve(true) };
        this.requestRender();
      });
    }
    this.anim = null;
    this.applyViewport(vp);
    return Promise.resolve(true);
  }

  setCenter(x: number, y: number, opts?: { zoom?: number; duration?: number }) {
    const zoom = clamp(opts?.zoom ?? this.vp.zoom, this.minZoom, MAX_ZOOM);
    const w = this.renderer?.width ?? 1;
    const h = this.renderer?.height ?? 1;
    return this.setViewport({ x: w / 2 - x * zoom, y: h / 2 - y * zoom, zoom }, { duration: opts?.duration });
  }

  fitView(opts?: { padding?: number; duration?: number; minZoom?: number; maxZoom?: number }) {
    if (!this.vnodes.size || !this.renderer) return false;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    // P23-QA-F1: during a layout transition the vnodes hold the displayed (in-between) boxes; a fit must frame the target
    // layout, not the first frames of the move.
    const target = new Map<string, { x: number; y: number; w: number; h: number }>();
    for (const plan of this.trans?.plans ?? []) if (plan.role !== "exiting") target.set(plan.id, plan.to);
    for (const [id, v] of this.vnodes) {
      const b = target.get(id) ?? v;
      x0 = Math.min(x0, b.x);
      y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.w);
      y1 = Math.max(y1, b.y + b.h);
    }
    const vp = getViewportForBounds({ x: x0, y: y0, width: x1 - x0, height: y1 - y0 }, this.renderer.width, this.renderer.height, opts?.minZoom ?? this.minZoom, opts?.maxZoom ?? MAX_ZOOM, opts?.padding ?? 0.1);
    void this.setViewport(vp, { duration: opts?.duration });
    return true;
  }

  zoomBy(factor: number, duration = 0) {
    const w = this.renderer.width / 2;
    const h = this.renderer.height / 2;
    const zoom = clamp(this.vp.zoom * factor, this.userMinZoom(), MAX_ZOOM);
    return this.setViewport({ x: w - ((w - this.vp.x) * zoom) / this.vp.zoom, y: h - ((h - this.vp.y) * zoom) / this.vp.zoom, zoom }, { duration });
  }

  private scheduleSettle() {
    window.clearTimeout(this.settleTimer);
    this.settleTimer = window.setTimeout(() => this.onViewportSettled(), SETTLE_MS);
  }

  /** After zoom/pan stops: pick the texture resolution for the new zoom and declutter badges. */
  private onViewportSettled() {
    if (this.destroyed) return;
    this.syncAtlasResolution();
    this.declutter();
    this.cb.onMoveEnd?.(this.getViewport());
    this.requestRender();
  }

  /** Picks the texture resolution for the current zoom; replaced atlases repaint visible items next frame. */
  private syncAtlasResolution() {
    // Oversample text at fractional zoom. Fit and high-zoom allocations keep their normal buckets.
    const zoom = this.vp.zoom;
    const res = resolutionBucket(zoom >= 0.2 && zoom < 0.8 ? zoom * 1.3 : zoom, this.dpr);
    if (res !== this.atlas.resolution || this.atlas.occupancy < 0.5) {
      const old = this.atlas;
      this.atlas = new Atlas(res);
      for (const d of this.displays.values()) d.texKey = undefined;
      // P17-F.1 (P0 fix): a transition's ghosts are not in this.displays but still draw their old texture; without
      // this they kept pointing at the retired atlas, which is destroyed one frame later, and drawing a destroyed
      // texture threw inside the frame (WebGL then fell back to React Flow).
      for (const g of this.trans?.ghosts.values() ?? []) g.display.texKey = undefined;
      this.retireWipeTextures();
      // Visible items repaint in the next frame; the old pages stay valid until then.
      this.retireAtlas(old);
    }
    const uiRes = resolutionBucket(Math.max(1, this.vp.zoom), this.dpr);
    if (uiRes !== this.uiAtlas.resolution || this.uiAtlas.occupancy < 0.5) {
      const old = this.uiAtlas;
      this.uiAtlas = new Atlas(uiRes);
      for (const l of this.labels) (l.sprite as Sprite & { _k?: string })._k = undefined;
      this.retireAtlas(old);
    }
  }

  private retireAtlas(atlas: Atlas) {
    this.retiringAtlases.add(atlas);
    requestAnimationFrame(() => {
      if (this.retiringAtlases.delete(atlas)) atlas.destroy();
    });
  }

  private viewRectWorld(pad: number, w = this.renderer?.width ?? 0, h = this.renderer?.height ?? 0) {
    const z = this.vp.zoom;
    return { x0: -this.vp.x / z - pad, y0: -this.vp.y / z - pad, x1: (w - this.vp.x) / z + pad, y1: (h - this.vp.y) / z + pad };
  }

  private resize() {
    if (!this.renderer || this.destroyed) return;
    const r = this.host.getBoundingClientRect();
    this.hostVisible = r.width >= 1 && r.height >= 1;
    if (!this.hostVisible) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      return;
    }
    this.renderer.resize(r.width, r.height);
    this.requestRender();
  }

  /** P24-B9: true when no layout transition, camera animation, coarse-route refinement or pending rebuild is in flight. */
  isSettled(): boolean {
    return !this.trans && !this.anim && !this.coarseRoutes && !this.edgeRebuildPending && !this.nodesRebuildPending && !this.labelsRefreshPending;
  }

  /** P24-B9: the displayed node/edge/aggregate model with layout geometry, read-only (no painting, no picture). */
  presentation() {
    const nodes = this.drawOrder.map((v) => ({ id: v.id, kind: v.kind as string, x: Math.round(v.x * 100) / 100, y: Math.round(v.y * 100) / 100, w: Math.round(v.w * 100) / 100, h: Math.round(v.h * 100) / 100, parent: v.flow.parentNode ?? null }));
    const edges = this.edges.map((e) => {
      const d = (e.data ?? {}) as { aggregate?: { kind?: string; members?: Array<{ id: string }> }; kind?: string };
      return { id: e.id, source: e.source, target: e.target, type: String(e.type ?? ""), kind: String(d.aggregate?.kind ?? d.kind ?? e.type ?? ""), members: d.aggregate?.members?.map((m) => m.id) ?? [], routed: this.routes.has(e.id) };
    });
    return { nodes, edges };
  }

  exportJpeg(padding: number, background: string): string {
    if (this.contextUnavailable || this.destroyed || !this.nodes.length) throw new Error("Graph canvas is not ready");
    // P24-B9: export the settled state, never an in-between frame, and never force the live scene to settle: the caller waits
    // (isSettled) and this refuses to run otherwise. Nothing in the live scene is advanced, so camera and layout stay as the user has them.
    if (!this.isSettled()) throw new ExportNotSettled();
    const bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    for (const node of this.vnodes.values()) {
      bounds.left = Math.min(bounds.left, node.x);
      bounds.top = Math.min(bounds.top, node.y);
      bounds.right = Math.max(bounds.right, node.x + node.w);
      bounds.bottom = Math.max(bounds.bottom, node.y + node.h);
    }
    const width = Math.max(320, Math.ceil(bounds.right - bounds.left + 2 * padding));
    const height = Math.max(240, Math.ceil(bounds.bottom - bounds.top + 2 * padding));
    if (!Number.isFinite(width) || !Number.isFinite(height)) throw new Error("Graph bounds are invalid");
    const gl = (this.renderer as unknown as { gl: WebGLRenderingContext }).gl;
    const maxSide = Math.min(8192, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);
    const resolution = Math.min(2, maxSide / width, maxSide / height, Math.sqrt(8_000_000 / (width * height)));
    const target = RenderTexture.create({ width, height, resolution, antialias: false });
    let output: HTMLCanvasElement | undefined;
    const viewport = this.vp;
    const atlas = this.atlas;
    const uiAtlas = this.uiAtlas;
    this.exporting = true;
    this.atlas = new Atlas(Math.min(1, atlas.resolution));
    this.uiAtlas = new Atlas(1);
    this.invalidateSpriteTextures();
    try {
      this.vp = { x: Math.round(padding - bounds.left), y: Math.round(padding - bounds.top), zoom: 1 };
      this.placeLabels();
      this.drawFrame(performance.now(), { target, background });
      output = this.renderer.extract.canvas(target) as HTMLCanvasElement;
      return output.toDataURL("image/jpeg", 0.94);
    } finally {
      if (output) output.width = output.height = 0;
      target.destroy(true);
      this.invalidateSpriteTextures();
      this.atlas.destroy();
      this.uiAtlas.destroy();
      this.atlas = atlas;
      this.uiAtlas = uiAtlas;
      this.vp = viewport;
      this.placeLabels();
      this.exporting = false;
      this.requestRender();
    }
  }

  /**
   * P24-B7: the settled scene as vector SVG, painted by the scene's own painters (no second renderer). Read-only: nothing the user
   * sees changes (the same settle-to-target step as the JPG export). `idOf` maps scene ids to the portable ids written in data attributes.
   */
  exportVector(padding: number, background: string, idOf: (id: string) => string, title: string) {
    if (this.contextUnavailable || this.destroyed || !this.nodes.length) throw new Error("Graph canvas is not ready");
    if (!this.isSettled()) throw new ExportNotSettled();
    const b = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    for (const v of this.vnodes.values()) { b.left = Math.min(b.left, v.x); b.top = Math.min(b.top, v.y); b.right = Math.max(b.right, v.x + v.w); b.bottom = Math.max(b.bottom, v.y + v.h); }
    if (!Number.isFinite(b.left) || !Number.isFinite(b.right)) throw new Error("Graph bounds are invalid");
    const width = Math.max(320, Math.ceil(b.right - b.left + 2 * padding));
    const height = Math.max(240, Math.ceil(b.bottom - b.top + 2 * padding));
    const ids = { next: 1 };
    const defs: string[] = [];
    const measure = document.createElement("canvas").getContext("2d")!;
    const fmt = (n: number) => String(Math.round(n * 1000) / 1000);
    const nodes: string[] = [];
    const edges: string[] = [];
    const labels: string[] = [];
    const missing = new Set<string>();
    // The painters truncate long names with an ellipsis; the full text stays available as the group's <title> (tooltip, screen readers, search).
    const titleOf = (v: VNode) => { const t = String((v.flow.data as { title?: string }).title ?? ""); return t ? `<title>${escapeXml(scrubLabelPath(t))}</title>` : ""; };
    const displayNodes: Array<{ id: string; kind: string; x: number; y: number; w: number; h: number; parent: string | null }> = [];
    const displayEdges: Array<{ id: string; source: string; target: string; type: string; kind: string; members: string[] }> = [];
    const RealPath2D = globalThis.Path2D;
    (globalThis as unknown as { Path2D: unknown }).Path2D = SvgPath;
    try {
      const hide = this.hideSecondaryText();
      for (const v of this.drawOrder) {
        displayNodes.push({ id: v.id, kind: v.kind, x: Math.round(v.x * 100) / 100, y: Math.round(v.y * 100) / 100, w: Math.round(v.w * 100) / 100, h: Math.round(v.h * 100) / 100, parent: v.flow.parentNode ?? null });
        const ctx = new SvgContext(ids, measure);
        const c = ctx as unknown as CanvasRenderingContext2D;
        if (v.kind === "code") {
          paintCode(c, v, this.probe, null, hide, false);
        } else {
          const gs = this.probe.groupStyle(v.kind, v.groupStates ?? "");
          const bw = gs.body.top.width;
          // A dashed border is drawn as a dashed stroke (paintBox draws solid borders only).
          paintBox(c, 0, 0, v.w, v.h, gs.dashed ? { ...gs.body, top: { ...gs.body.top, width: 0 }, right: { ...gs.body.right, width: 0 }, bottom: { ...gs.body.bottom, width: 0 }, left: { ...gs.body.left, width: 0 } } : gs.body);
          if (gs.dashed && bw > 0) {
            const r = Math.max(0, Math.min(gs.body.radius, v.w / 2, v.h / 2) - bw / 2);
            ctx.raw(`<rect x="${fmt(bw / 2)}" y="${fmt(bw / 2)}" width="${fmt(v.w - bw)}" height="${fmt(v.h - bw)}" rx="${fmt(r)}" fill="none" stroke="${escapeXml(gs.body.top.color)}" stroke-width="${fmt(bw)}" stroke-dasharray="${fmt(3 * bw)} ${fmt(3 * bw)}"/>`);
          }
          for (const k of ["in-control", "out-control", "in-dataflow", "out-dataflow"]) {
            const hb = gs.handles[k];
            const bwh = hb.box.top.width;
            ctx.raw(`<circle cx="${fmt(hb.xa * v.w + hb.xb + hb.w / 2)}" cy="${fmt(hb.ya * v.h + hb.yb + hb.h / 2)}" r="${fmt(hb.w / 2 - bwh / 2)}" fill="${escapeXml(hb.box.backgroundColor)}" stroke="${escapeXml(hb.box.top.color)}" stroke-width="${fmt(bwh)}"/>`);
          }
          const body = ctx.markup();
          const hctx = new SvgContext(ids, measure);
          paintHeader(hctx as unknown as CanvasRenderingContext2D, v, this.probe, false);
          defs.push(...ctx.defs, ...hctx.defs);
          nodes.push(`<g data-node-id="${escapeXml(idOf(v.id))}" data-kind="${v.kind}" transform="translate(${fmt(v.x)} ${fmt(v.y)})"${v.alpha < 1 ? ` opacity="${fmt(v.alpha)}"` : ""}>${titleOf(v)}${body}<g transform="translate(${fmt(v.header!.x)} ${fmt(v.header!.y)})">${hctx.markup()}</g></g>`);
          continue;
        }
        defs.push(...ctx.defs);
        nodes.push(`<g data-node-id="${escapeXml(idOf(v.id))}" data-kind="code" transform="translate(${fmt(v.x)} ${fmt(v.y)})"${v.alpha < 1 ? ` opacity="${fmt(v.alpha)}"` : ""}>${titleOf(v)}${ctx.markup()}</g>`);
      }
      const css = this.probe.edgeStroke();
      for (const e of this.edges) {
        const route = this.routes.get(e.id);
        if (!route) { missing.add(e.id); continue; }
        const cmds = route.geometry.cmds;
        const data = (e.data ?? {}) as { aggregate?: AggregateData; kind?: string };
        const role = ["incoming", "outgoing", "internal", "cycle"].find((name) => e.className?.includes(`cgArchitectureEdge--${name}`));
        const arch = role ? getComputedStyle(this.host).getPropertyValue(`--cg-architecture-${role}`).trim() || null : null;
        const strokeCss = arch ?? e.style?.stroke ?? css.color;
        const width = Number(e.style?.strokeWidth ?? css.width) || css.width;
        const focusContext = e.className?.includes("cgFocus--context");
        const opacity = focusContext ? this.focusEmphasis().edgeContext : Number(e.style?.opacity ?? 1);
        const dash = edgeDash(e.style?.strokeDasharray);
        const members = (data.aggregate?.members as Array<{ id: string }> | undefined)?.map((m) => idOf(m.id)) ?? [];
        displayEdges.push({ id: e.id, source: e.source, target: e.target, type: String(e.type ?? ""), kind: String(data.aggregate?.kind ?? data.kind ?? e.type ?? ""), members: (data.aggregate?.members as Array<{ id: string }> | undefined)?.map((m) => m.id) ?? [] });
        const attrs = `data-edge-id="${escapeXml(idOf(e.id))}" data-source="${escapeXml(idOf(e.source))}" data-target="${escapeXml(idOf(e.target))}" data-type="${escapeXml(String(e.type ?? ""))}" data-kind="${escapeXml(String(data.aggregate?.kind ?? data.kind ?? e.type ?? ""))}"${members.length ? ` data-members="${escapeXml(members.slice(0, 200).join(" "))}"` : ""}`;
        let arrow = "";
        const marker = typeof e.markerEnd === "object" ? e.markerEnd : null;
        if (marker && cmds.length) {
          const last = cmds[cmds.length - 1];
          const end = { x: last.p[last.p.length - 2], y: last.p[last.p.length - 1] };
          const ang = endAngle(cmds);
          const k = ((marker.width ?? 12.5) * width) / 20;
          const tp = (x: number, y: number) => `${fmt(end.x + (x * Math.cos(ang) - y * Math.sin(ang)) * k)} ${fmt(end.y + (x * Math.sin(ang) + y * Math.cos(ang)) * k)}`;
          const mc = escapeXml(arch ?? marker.color ?? css.color);
          arrow = `<path d="M${tp(-5, -4)}L${tp(0, 0)}L${tp(-5, 4)}Z" fill="${mc}" stroke="${mc}" stroke-width="${fmt(k)}" stroke-linejoin="round" stroke-linecap="round"/>`;
        }
        edges.push(`<g ${attrs}${opacity < 1 ? ` opacity="${fmt(opacity)}"` : ""}><path d="${commandsToPath(cmds)}" fill="none" stroke="${escapeXml(strokeCss)}" stroke-width="${fmt(width)}"${dash ? ` stroke-dasharray="${dash.map(fmt).join(" ")}"` : ""}/>${arrow}</g>`);
      }
      for (const l of this.labels) {
        if (l.covered || l.propsLines) continue; // the props label is not part of an export (see exportJpeg)
        const ctx = new SvgContext(ids, measure);
        ctx.translate(l.margin, l.margin);
        l.paint(ctx as unknown as CanvasRenderingContext2D, false);
        defs.push(...ctx.defs);
        const x = l.x - (l.w / 2 + l.margin), y = l.y + l.offsetY - (l.h / 2 + l.margin);
        labels.push(`<g${l.edgeId ? ` data-label-for="${escapeXml(idOf(l.edgeId))}"` : ""} transform="translate(${fmt(x)} ${fmt(y)})"${l.alpha < 1 ? ` opacity="${fmt(l.alpha)}"` : ""}>${ctx.markup()}</g>`);
      }
    } finally {
      (globalThis as unknown as { Path2D: unknown }).Path2D = RealPath2D;
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeXml(title)}"><title>${escapeXml(title)}</title><defs>${defs.join("")}</defs><rect width="${width}" height="${height}" fill="${escapeXml(background)}"/><g id="graph" transform="translate(${fmt(padding - b.left)} ${fmt(padding - b.top)})"><g id="nodes">${nodes.join("")}</g><g id="edges">${edges.join("")}</g><g id="labels">${labels.join("")}</g></g></svg>`;
    return { svg, width, height, nodeCount: this.drawOrder.length, edgeCount: edges.length, edgesWithoutRoute: missing.size, labelCount: labels.length, bounds: { x: b.left, y: b.top, w: b.right - b.left, h: b.bottom - b.top }, display: { nodes: displayNodes, edges: displayEdges } };
  }

  private invalidateSpriteTextures() {
    for (const d of [...this.displays.values(), ...[...(this.trans?.ghosts.values() ?? [])].map((g) => g.display)]) {
      d.texKey = undefined;
      if (d.sprite) d.sprite.texture = Texture.EMPTY;
    }
    for (const l of this.labels) l.sprite.texture = Texture.EMPTY;
  }

  // ---------- node lookup for the React Flow instance adapter ----------

  getNode(id: string) {
    const v = this.vnodes.get(id);
    if (!v) return undefined;
    return { ...v.flow, position: this.overrides.get(id) ?? v.flow.position, positionAbsolute: { x: v.x, y: v.y }, width: v.w, height: v.h };
  }

  getNodes() {
    return [...this.vnodes.keys()].map((id) => this.getNode(id)!);
  }

  /**
   * Read-only screen geometry for measurement harnesses (P16): the canvas has no DOM per node, so a harness
   * finds where to click here and then uses real mouse events.
   */
  /** P17-G.1 diagnostics: what the hit test returns at a client point (type and node). */
  debugHitAt(x: number, y: number) {
    const hit = this.hitTest(x, y);
    if (hit.type === "edge") return { type: hit.type, id: hit.edge.id, others: hit.others };
    return { type: hit.type, id: "node" in hit ? hit.node.id : "label" in hit ? hit.label.badge?.info.id ?? null : null };
  }

  debugHeaderAt(x: number, y: number) {
    const hit = this.hitTest(x, y);
    return hit.type === "header" ? hit.node.id : null;
  }

  /** P18-D: each label / badge in world space (centre, size), its edge, whether it is a badge and whether declutter hid it. */
  debugLabels() {
    return this.labels.map((l) => ({ edgeId: l.edgeId ?? null, x: l.x, y: l.y + l.offsetY, w: l.w, h: l.h, badge: Boolean(l.badge), count: l.badge?.info.count ?? null, shown: l.badge?.shown ?? null, kind: l.badge?.info.kind ?? null, kindLabel: l.badge?.info.kindLabel ?? null, memberIds: l.badge ? (l.badge.agg.members as Array<{ id: string }>).map((x) => x.id) : null, covered: Boolean(l.covered), zoomHidden: Boolean(l.zoomHidden), alpha: l.sprite.alpha, muted: l.badge ? l.badge.info.muted : null, focusRelated: l.badge?.info.focusRelated ?? null, selected: l.badge ? Boolean(l.badge.info.selected) : null, propsLines: l.propsLines ?? null }));
  }

  /** P18-C1: each drawn edge's canonical route (world-space M/L/Q/C commands) and label point, for parity checks. */
  debugRoutes() {
    return this.edges.map((e) => {
      const r = this.routes.get(e.id);
      return { id: e.id, source: e.source, target: e.target, cmds: r ? r.geometry.cmds.map((c) => ({ c: c.c, p: [...c.p] })) : null, labelX: r?.geometry.labelX ?? null, labelY: r?.geometry.labelY ?? null };
    });
  }

  /** Read-only edge input/style snapshot exposed only by the harness-gated E2E bridge. */
  debugEdgePresentation() {
    return this.edges.map((edge) => {
      const route = this.routes.get(edge.id);
      const aggregate = (edge.data as { aggregate?: { members?: Array<{ id: string }> } } | undefined)?.aggregate;
      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        className: edge.className ?? "",
        stroke: edge.style?.stroke ?? null,
        styleAlpha: Number(edge.style?.opacity ?? 1),
        strokeWidth: Number(edge.style?.strokeWidth ?? 1),
        animated: Boolean(edge.animated),
        memberIds: aggregate?.members?.map((member) => member.id) ?? [edge.id],
        routeDrawn: Boolean(route?.path.length),
        hitIndexContainsEdge: this.edgeById.has(edge.id),
      };
    });
  }

  /** P18-C1 (for P18-C2 / C3): geometry metrics of the drawn routes in world space (src/shared/geometryMetrics.ts). */
  debugMetrics() {
    const obstacles: Obstacle[] = [];
    for (const v of this.vnodes.values()) {
      if (v.kind === "code") {
        obstacles.push({ id: v.id, box: { x: v.x, y: v.y, w: v.card?.w ?? v.w, h: v.card?.h ?? v.h } });
        for (const c of v.children ?? []) obstacles.push({ id: `row:${c.item.id}`, owner: v.id, box: { x: v.x + c.box.x, y: v.y + c.box.y, w: c.box.w, h: c.box.h } });
      } else if (v.header) {
        obstacles.push({ id: `header:${v.id}`, owner: v.id, box: { x: v.x + v.header.x, y: v.y + v.header.y, w: v.header.w, h: v.header.h } });
      }
    }
    const edges: MetricEdge[] = [];
    for (const e of this.edges) {
      const r = this.routes.get(e.id);
      if (r) edges.push({ id: e.id, cmds: r.geometry.cmds, ends: [e.source, e.target] });
    }
    return measureGeometry(edges, obstacles);
  }

  /** P23-C.2: what the Pixi objects actually show (world space): each group's painted body bounds and each card's container position, next to the vnode's computed box. */
  debugBodies() {
    return this.drawOrder.map((v) => {
      const d = this.displays.get(v.id);
      const b = d?.body && v.kind !== "code" ? d.body.getLocalBounds() : null;
      return {
        id: v.id, kind: v.kind, parent: v.flow.parentNode ?? null,
        vnode: { x: v.x, y: v.y, w: v.w, h: v.h },
        container: d ? { x: d.container.position.x, y: d.container.position.y } : null,
        alpha: d ? { container: d.container.alpha, vnode: v.alpha } : null,
        bodySize: d?.bodySize ?? null,
        painted: b && d ? { x: d.container.position.x + b.x, y: d.container.position.y + b.y, w: b.width, h: b.height } : null,
      };
    });
  }

  debugGeometry() {
    const r = this.canvas.getBoundingClientRect();
    const z = this.vp.zoom;
    const toScreen = (x: number, y: number, w: number, h: number) => ({ x: r.left + x * z + this.vp.x, y: r.top + y * z + this.vp.y, w: w * z, h: h * z });
    return {
      viewport: this.getViewport(),
      // B7: the name scale step drawn now (headers: folder/file names; code: Symbol/Detail names) and whether the secondary line is left out.
      labelState: { lod: this.semanticLod, headerStep: this.headerLabelStep(), code: this.codeLabelState() },
      nodes: this.drawOrder.map((v) => ({
        id: v.id,
        kind: v.kind,
        tone: v.tone ?? null,
        // P17-C.1: the card's state classes (selected, searchHit, connected, ...) as its texture was resolved
        states: v.states ?? "",
        // P17-G.1: hit testing skips nodes whose alpha is 0 (P16 "collapsing" state); exposed for diagnosis.
        alpha: v.alpha, transitionState: (v.flow.data as { transitionState?: string }).transitionState ?? null, containerAlpha: this.displays.get(v.id)?.container.alpha ?? null,
        title: String((v.flow.data as { title?: string }).title ?? ""),
        nameScale: v.kind === "code" ? this.displays.get(v.id)?.nameScale ?? null : null,
        collapsed: v.collapsed ?? null,
        selected: Boolean(v.flow.selected || (v.flow.data as { selected?: boolean }).selected),
        rect: toScreen(v.x, v.y, v.w, v.h),
        header: v.header ? toScreen(v.x + v.header.x, v.y + v.header.y, v.header.w, v.header.h) : null,
        // D2: the protected region of the centred label (routes and edge labels keep clear of it)
        labelBlock: v.labelBlock ? toScreen(v.x + v.labelBlock.x, v.y + v.labelBlock.y, v.labelBlock.w, v.labelBlock.h) : null,
        children: (v.children ?? []).map((c) => ({ id: c.item.id, title: c.item.title, rect: toScreen(v.x + c.box.x, v.y + c.box.y, c.box.w, c.box.h) })),
        // P17-C: the drawn card box (class cards: from the measured member rows), to compare with the layout box.
        drawn: v.card ? toScreen(v.x, v.y, v.card.w, v.card.h) : null,
        // The card as its sprite is shown now (texture size x display scale, margins excluded); a plain card's equals `rect`.
        shown: (() => {
          const sp = v.kind === "code" ? this.displays.get(v.id)?.sprite : undefined;
          return sp && sp.texture !== Texture.EMPTY ? toScreen(v.x, v.y, sp.width - 2 * v.margin * sp.scale.x, sp.height - 2 * v.margin * sp.scale.y) : null;
        })(),
        // P17-A: the texture this card is currently drawn with leaves out the secondary text (null: not painted yet).
        secondaryHidden: v.kind === "code" ? (this.displays.get(v.id)?.texKey?.includes("|sz:compact|") ?? null) : null,
      })),
      // P17-E: each drawn edge's route sampled in screen space (endpoints included), for card-crossing and endpoint checks.
      edges: this.edges.map((e) => {
        const route = this.routes.get(e.id);
        if (!route?.path.length) return { id: e.id, source: e.source, target: e.target, points: [] as Array<{ x: number; y: number }> };
        const n = Math.max(8, Math.min(48, Math.ceil(route.path.length / 24)));
        const points = Array.from({ length: n + 1 }, (_, i) => {
          const p = sampleEdge(route.path.part, (route.path.length * i) / n);
          return { x: r.left + p.x * z + this.vp.x, y: r.top + p.y * z + this.vp.y };
        });
        return { id: e.id, source: e.source, target: e.target, points };
      }),
      badges: this.labels.filter((l) => l.badge).map((l) => {
        const b = this.labelScreenRect(l);
        return { id: l.badge!.info.id, kind: l.badge!.info.kind, count: l.badge!.info.count, covered: Boolean(l.covered), rect: { x: r.left + b.left, y: r.top + b.top, w: b.right - b.left, h: b.bottom - b.top } };
      }),
    };
  }

  // ---------- focus pulse (cgNodePulse / cgChildPulse) ----------

  private checkPulse(v: VNode) {
    const token = (v.flow.data as { focusPulseToken?: number }).focusPulseToken;
    const prev = this.pulseTokens.get(v.id);
    this.pulseTokens.set(v.id, token ?? 0);
    if (token && token !== prev) this.startPulse({ x: v.x - 9, y: v.y - 9, w: v.w + 18, h: v.h + 18 }, 18, 900, 0.96, 1.07);
    for (const c of v.children ?? []) {
      const ct = (c.item as ChildItem & { focusPulseToken?: number }).focusPulseToken;
      const key = `${v.id}::${c.item.id}`;
      const cp = this.pulseTokens.get(key);
      this.pulseTokens.set(key, ct ?? 0);
      if (ct && ct !== cp) this.startPulse({ x: v.x + c.box.x - 5, y: v.y + c.box.y - 5, w: c.box.w + 10, h: c.box.h + 10 }, 14, 900, 0.96, 1.05);
    }
  }

  private startPulse(b: Box, radius: number, dur: number, s0: number, s1: number) {
    const accent = toPixi(getComputedStyle(this.host).getPropertyValue("--accent") || "#38bdf8");
    const g = new Graphics();
    g.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, radius).stroke({ width: 1, color: accent.color, alpha: 0.42 });
    g.roundRect(-b.w / 2 - 3, -b.h / 2 - 3, b.w + 6, b.h + 6, radius + 3).stroke({ width: 6, color: accent.color, alpha: 0.08 });
    g.position.set(b.x + b.w / 2, b.y + b.h / 2);
    g.alpha = 0;
    this.pulseLayer.addChild(g);
    this.pulses.push({ g, start: performance.now(), dur, s0, s1, cx: b.x, cy: b.y });
    this.requestRender();
  }

  // ---------- input ----------

  private toWorld(clientX: number, clientY: number) {
    const r = this.canvas.getBoundingClientRect();
    const sx = clientX - r.left;
    const sy = clientY - r.top;
    return { sx, sy, x: (sx - this.vp.x) / this.vp.zoom, y: (sy - this.vp.y) / this.vp.zoom };
  }

  /**
   * P18-E event priority (HIT-TESTING-DESIGN.md): badge > group header > member row > card or collapsed group body >
   * edge > expanded group body > pane. Edges are drawn above cards, but a card body keeps its click (most lines over a
   * card only pass through it); an edge is picked where it runs over empty canvas or inside an expanded group.
   */
  private hitTest(clientX: number, clientY: number): Hit {
    const p = this.toWorld(clientX, clientY);
    let expandedGroupEdge: Extract<Hit, { type: "edge" }> | null = null;
    for (let i = this.labels.length - 1; i >= 0; i--) {
      const l = this.labels[i];
      if (!l.badge || l.covered || !l.sprite.visible || l.sprite.alpha < 0.5) continue;
      const r = this.labelScreenRect(l);
      if (p.sx >= r.left && p.sx <= r.right && p.sy >= r.top && p.sy <= r.bottom) return { type: "badge", label: l };
    }
    for (let i = this.drawOrder.length - 1; i >= 0; i--) {
      const v = this.drawOrder[i];
      if (v.alpha === 0) continue;
      // Scroll-linked zoom, between File and Symbol: a card too small or too faint to act on leaves the click to its file; the open header answers only once it is drawn strongly
      if (v.kind === "code" && !this.cardHittable(v)) continue;
      const pv = this.pOfFile(this.fileOfNode(v));
      const fileNearer = this.blendActive() && interactiveLayer(pv) === "file";
      if (v.header && !(v.kind !== "code" && this.blendActive() && reveal(pv, getScrollTuning()).openAlpha < 0.5)) {
        const hx = v.x + v.header.x;
        const hy = v.y + v.header.y;
        if (p.x >= hx && p.x <= hx + v.header.w && p.y >= hy && p.y <= hy + v.header.h) return { type: "header", node: v };
      }
      if (p.x < v.x || p.x > v.x + (v.card?.w ?? v.w) || p.y < v.y || p.y > v.y + (v.card?.h ?? v.h)) continue;
      for (const c of v.children ?? []) {
        const b = c.box;
        if (p.x >= v.x + b.x && p.x <= v.x + b.x + b.w && p.y >= v.y + b.y && p.y <= v.y + b.y + b.h) return { type: "child", node: v, item: c.item };
      }
      if (fileNearer && v.kind === "file") return { type: "node", node: v }; // the file is the nearer layer: its body selects it, as a closed file's does
      if (v.kind !== "code" && v.header && !v.collapsed) {
        const e = this.edgeAt(p.x, p.y);
        const bodyHit = resolveGroupBodyHit(true, e?.type === "edge" ? e.edge.id : null);
        if (bodyHit.type === "edge" && e?.type === "edge") expandedGroupEdge ??= e;
        // Defer the body and any edge crossing it until lower draw-order nodes have had a chance to win.
        // Nested groups and children can be painted below their parent container, but remain the actual target.
        continue;
      }
      return { type: "node", node: v };
    }
    return expandedGroupEdge ?? this.edgeAt(p.x, p.y) ?? { type: "pane" };
  }

  /** P18-E: the edge under a world point (the hit index over the drawn centrelines), or null. None during a transition. */
  private edgeAt(x: number, y: number): Hit | null {
    if (this.trans || !this.edges.length) return null;
    this.syncHitIndex(true);
    const t0 = performance.now();
    const q = this.edgeHit.query(x, y, EDGE_HIT_TOLERANCE_PX / this.vp.zoom, AMBIGUOUS_PX / this.vp.zoom, (id) => this.edgeById.has(id) && this.edgeHittable(id));
    const ms = performance.now() - t0;
    const st = this.stats.edgeHit;
    st.queries++;
    this.hitSamples.push(ms); this.hitCandidates.push(q.candidates);
    if (this.hitSamples.length > 2048) { this.hitSamples.splice(0, 1024); this.hitCandidates.splice(0, 1024); }
    if (!q.hits.length) return null;
    const edge = this.edgeById.get(q.hits[0].id);
    return edge ? { type: "edge", edge, others: q.hits.slice(1).map((h) => h.id) } : null;
  }

  private markHitDirty() {
    this.hitDirty = true;
    this.hitCursor = 0;
    this.hitSyncWork = { ms: 0, slices: 0 };
    window.clearTimeout(this.hitSyncTimer);
    // built at rest, off the pointer path; a query before then syncs on demand
    this.hitSyncTimer = window.setTimeout(() => this.syncHitIndex(), 60);
    if (this.hover?.kind === "edge") this.setEdgeHover(null);
  }

  /**
   * P18-E: brings the hit index to the drawn routes, edge by edge (only edges whose route key changed are re-indexed).
   * At rest it runs in idle slices of at most ~8 ms; a pointer query (`force`) finishes it at once.
   */
  private syncHitIndex(force = false) {
    if (!this.hitDirty || this.trans) return;
    const t0 = performance.now();
    let sets = 0;
    const edges = this.edges;
    let i = this.hitCursor;
    for (; i < edges.length; i++) {
      const e = edges[i];
      const r = this.routes.get(e.id);
      const part = r?.path.part;
      if (r && part && part.vertices.length && this.edgeHit.set(e.id, r.key, { data: part.vertices, stride: 12, count: part.vertices.length / 12 })) sets++;
      if (!force && (i & 15) === 15 && performance.now() - t0 > 8) { i++; break; }
    }
    const st = this.stats.edgeHit;
    const slice = performance.now() - t0;
    this.hitSyncWork.ms += slice; this.hitSyncWork.slices++;
    st.setCalls += sets; st.maxSliceMs = Math.max(st.maxSliceMs ?? 0, slice);
    if (i < edges.length) {
      this.hitCursor = i;
      window.clearTimeout(this.hitSyncTimer);
      this.hitSyncTimer = window.setTimeout(() => this.syncHitIndex(), 0);
      return;
    }
    const live = new Set(edges.map((e) => e.id));
    for (const id of [...this.edgeHit.ids()]) if (!live.has(id)) this.edgeHit.delete(id);
    this.hitDirty = false;
    this.hitCursor = 0;
    const ms = this.hitSyncWork.ms + (performance.now() - t0 - slice);
    st.syncs++; st.lastSyncMs = ms; st.maxSyncMs = Math.max(st.maxSyncMs, ms); st.totalSyncMs += ms;
    st.lastSlices = this.hitSyncWork.slices;
    st.edges = this.edgeHit.size; st.segments = this.edgeHit.segmentCount;
    this.hitSyncWork = { ms: 0, slices: 0 };
  }

  /** P18-E: the hovered edge's outline (world space, a constant screen width) and its tooltip. */
  private setEdgeHover(next: { id: string; others: string[] } | null, clientX?: number, clientY?: number) {
    const g = this.edgeHighlight;
    g.clear();
    if (!next) { hideEdgeTip(); return; }
    this.drawEdgeOutline(next.id);
    const text = this.cb.edgeTip?.(next.id, next.others) ?? null;
    const host = this.host.parentElement ?? this.host;
    if (text && clientX !== undefined && clientY !== undefined) {
      const r = host.getBoundingClientRect();
      showEdgeTip(host, text, clientX - r.left, clientY - r.top);
    } else hideEdgeTip();
  }

  private drawEdgeOutline(id: string) {
    const g = this.edgeHighlight;
    g.clear();
    const part = this.routes.get(id)?.path.part;
    if (!part || part.vertices.length < 24) return;
    const v = part.vertices;
    g.moveTo(v[0], v[1]);
    for (let i = 12; i < v.length; i += 12) g.lineTo(v[i], v[i + 1]);
    g.stroke({ width: 5 / this.vp.zoom, color: 0x38bdf8, alpha: 0.38, cap: "round", join: "round" });
  }

  /** P18-E: query times and candidate counts of recent edge hit tests (for the live benchmark). */
  debugEdgeHits(reset = false) {
    const out = { ms: [...this.hitSamples], candidates: [...this.hitCandidates], stats: { ...this.stats.edgeHit } };
    if (reset) { this.hitSamples = []; this.hitCandidates = []; }
    return out;
  }

  private onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const hit = this.hitTest(e.clientX, e.clientY);
    this.suppressClick = false;
    const base = { startX: e.clientX, startY: e.clientY, vp: { ...this.vp }, moved: false, pointerId: e.pointerId };
    if (hit.type === "node" && hit.node.kind === "code") {
      const own = this.overrides.get(hit.node.id) ?? hit.node.flow.position;
      this.drag = { ...base, mode: "pending", node: hit.node, rel: { ...own } };
    } else {
      this.drag = { ...base, mode: "pan" };
    }
    this.anim?.resolve();
    this.anim = null;
    this.canvas.setPointerCapture(e.pointerId);
  };

  private onPointerMove = (e: PointerEvent) => {
    const pr = this.canvas.getBoundingClientRect();
    this.pointer = { x: e.clientX - pr.left, y: e.clientY - pr.top };
    const d = this.drag;
    if (!d) {
      this.updateHover(e.clientX, e.clientY);
      return;
    }
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) < 3) return;
    d.moved = true;
    if (this.hover?.kind === "edge") { this.hover = null; this.setEdgeHover(null); }
    if (d.mode === "pending") d.mode = "node";
    this.host.classList.add("cgWebgl--grabbing");
    if (d.mode === "pan") {
      this.applyViewport({ x: d.vp.x + dx, y: d.vp.y + dy, zoom: this.vp.zoom });
      return;
    }
    // node drag, kept inside the parent group (extent: "parent")
    const v = d.node!;
    const parent = v.flow.parentNode ? this.vnodes.get(v.flow.parentNode) : undefined;
    let nx = d.rel!.x + dx / this.vp.zoom;
    let ny = d.rel!.y + dy / this.vp.zoom;
    if (parent) {
      nx = clamp(nx, 0, Math.max(0, parent.w - v.w));
      ny = clamp(ny, 0, Math.max(0, parent.h - v.h));
    }
    this.overrides.set(v.id, { x: nx, y: ny });
    // applied once per frame, however many pointer events arrive
    this.nodesRebuildPending = true;
    this.edgeRebuildPending = true;
    this.requestRender();
  };

  private onPointerUp = (e: PointerEvent) => {
    const d = this.drag;
    this.drag = null;
    this.host.classList.remove("cgWebgl--grabbing");
    if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
    if (d?.moved) {
      this.suppressClick = true;
      this.scheduleSettle();
    }
  };

  private onPointerLeave = () => {
    this.pointer = null;
    if (this.pickingHoverId !== null) { this.pickingHoverId = null; this.cb.onNodeHover?.(null); }
    if (!this.drag && this.hover) {
      if (this.hover.kind === "edge") this.setEdgeHover(null);
      this.hover = null;
      this.host.classList.remove("cgWebgl--pointer");
      this.requestRender();
    }
  };

  private updateHover(clientX: number, clientY: number) {
    const hit = this.hitTest(clientX, clientY);
    const pickingHoverId = hit.type === "child" ? hit.item.id : hit.type === "node" && hit.node.kind === "code" ? hit.node.id : null;
    if (pickingHoverId !== this.pickingHoverId) { this.pickingHoverId = pickingHoverId; this.cb.onNodeHover?.(pickingHoverId); }
    let next: GraphScene["hover"] = null;
    if (hit.type === "child" && (hit.item.onClick || hit.item.onDoubleClick)) next = { kind: "child", id: hit.item.id };
    else if (hit.type === "header") next = { kind: "header", id: hit.node.id };
    else if (hit.type === "badge") next = { kind: "badge", id: hit.label.badge!.info.id };
    // P17-C: a code card under the pointer has its own hover state (distinct from selection and search).
    else if (hit.type === "node" && hit.node.kind === "code") next = { kind: "card", id: hit.node.id };
    // P18-E: an edge under the pointer: outline and a one-line tooltip (kind, count, ends)
    else if (hit.type === "edge") next = { kind: "edge", id: hit.edge.id, others: hit.others };
    this.host.classList.toggle("cgWebgl--pointer", Boolean(next));
    const changed = next?.kind !== this.hover?.kind || next?.id !== this.hover?.id || (next?.others?.length ?? 0) !== (this.hover?.others?.length ?? 0);
    if (changed) {
      const wasEdge = this.hover?.kind === "edge";
      this.hover = next;
      if (next?.kind === "edge") this.setEdgeHover({ id: next.id, others: next.others ?? [] }, clientX, clientY);
      else if (wasEdge) this.setEdgeHover(null);
      this.requestRender();
    } else if (next?.kind === "edge") {
      const host = this.host.parentElement ?? this.host;
      const r = host.getBoundingClientRect();
      moveEdgeTip(clientX - r.left, clientY - r.top);
    }
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const wheelToken = this.semanticZoom?.noteWheelInput("webgl", e.altKey);
    if (wheelToken !== undefined) requestAnimationFrame(() => this.semanticZoom?.clearPendingWheel(wheelToken));
    const wr = this.canvas.getBoundingClientRect();
    this.pointer = { x: e.clientX - wr.left, y: e.clientY - wr.top };
    const factor = e.ctrlKey && navigator.platform.toUpperCase().includes("MAC") ? 10 : 1;
    const delta = -e.deltaY * (e.deltaMode === 1 ? 0.05 : e.deltaMode ? 1 : 0.002) * factor;
    const p = this.toWorld(e.clientX, e.clientY);
    // Regional reveal: a zoom-in gesture names where the user is heading by where it begins (a new gesture: 400 ms since the last wheel event, or the pointer moved 30 px); zooming out,
    // panning, hovering and the rest of the gesture leave it as it is; an explicit subject (selection, Focus, relation) takes its place.
    if (this.blendCfg) {
      const now = performance.now(), pt = { x: e.clientX, y: e.clientY };
      const fresh = now - this.lastWheelAt > 400 || !this.lastWheelPt || Math.hypot(pt.x - this.lastWheelPt.x, pt.y - this.lastWheelPt.y) > 30;
      if (delta > 0 && fresh && !e.altKey && this.regionalExplicit.size === 0) { this.anchorW = { x: p.x, y: p.y }; this.refreshBlend(); }
      // a zoom-out gesture over a file that is already shown keeps its structure longer; a zoom-in gesture clears that (the gesture's start is the only place it is set)
      if (fresh && !e.altKey && this.structure) gestureFavour(this.structure.state, this.structure.files, { x: p.x, y: p.y }, delta < 0, (id) => this.fileP.get(id) ?? 0);
      this.lastWheelAt = now; this.lastWheelPt = pt;
    }
    // B7: Alt zoom is the user's explicit geometric zoom (the level is held): the adaptive limit does not apply to it. B6 keeps its old behaviour.
    const floor = e.altKey && (this.labelParams as LabelParams).roundUp ? this.minZoom : this.userMinZoom();
    const zoom = clamp(this.vp.zoom * 2 ** delta, floor, MAX_ZOOM);
    this.anim = null;
    this.applyViewport({ x: p.sx - p.x * zoom, y: p.sy - p.y * zoom, zoom });
  };

  private syncKeyboardControls() {
    this.keyboardDirty = false;
    const controls: KeyboardControl[] = [];
    const boxRect = (v: VNode, box: Box) => {
      const { x, y, zoom } = this.vp;
      const left = (v.x + box.x) * zoom + x, top = (v.y + box.y) * zoom + y;
      return { left, top, right: left + box.w * zoom, bottom: top + box.h * zoom };
    };
    for (const v of this.vnodes.values()) {
      const data = v.flow.data as { title?: string; onSelect?: () => void; onToggleCollapsed?: () => void };
      const title = data?.title ?? v.id;
      const header = v.header;
      controls.push(header ? {
        id: "group:" + v.id, name: title + " " + v.kind + " group", expanded: !v.collapsed,
        rect: () => boxRect(v, header),
        activate: () => { data.onSelect?.(); data.onToggleCollapsed?.(); },
      } : {
        id: "node:" + v.id, name: title, pressed: v.states?.includes("cgNode--selected") ?? false,
        rect: () => boxRect(v, { x: 0, y: 0, w: v.w, h: v.h }),
        activate: (event) => this.cb.onNodeClick(event, v.flow),
      });
      for (const { item, box } of v.children ?? []) {
        if (item.onClick) controls.push({
          id: "member:" + item.id, name: item.title, pressed: Boolean(item.selected),
          rect: () => boxRect(v, box), activate: (event) => item.onClick?.(event),
        });
      }
    }
    for (const label of this.labels) {
      if (!label.badge) continue;
      const { agg, info } = label.badge;
      controls.push({
        id: "badge:" + agg.id, name: info.count + " " + badgeKindText(info.kind, info.kindLabel) + " relationships", pressed: info.selected,
        rect: () => this.labelScreenRect(label),
        activate: () => agg.onSelect({ id: agg.id, kind: agg.kind, source: agg.source, target: agg.target, members: agg.members }),
      });
    }
    for (const edge of this.edges) {
      const route = this.routes.get(edge.id);
      if (!route?.path.length) continue;
      const nameOf = (id: string) => this.vnodes.get(id)?.flow.data?.title ?? id;
      const name = (edge.type === "dataflow" ? "Dataflow" : "Relationship") + " from " + nameOf(edge.source) + " to " + nameOf(edge.target);
      controls.push({
        id: "edge:" + edge.id, name, pressed: edge.id === this.keyboardSelectedEdge,
        rect: () => {
          const { x, y, zoom } = this.vp;
          const center = sampleEdge(route.path.part, route.path.length / 2);
          const left = center.x * zoom + x - 6, top = center.y * zoom + y - 6;
          return { left, top, right: left + 12, bottom: top + 12 };
        },
        activate: (event) => {
          // P18-E: the same selection as a click (Inspector relation detail); the old highlight-only toggle otherwise
          if (this.cb.onEdgeClick) { this.cb.onEdgeClick(event ?? null, edge.id, []); return; }
          this.keyboardSelectedEdge = this.keyboardSelectedEdge === edge.id ? null : edge.id;
          this.edgeRebuildPending = true;
          this.requestRender();
        },
      });
    }
    this.keyboard?.sync(controls);
  }

  private onClick = (e: MouseEvent) => {
    if (this.suppressClick) {
      this.suppressClick = false;
      return;
    }
    const hit = this.hitTest(e.clientX, e.clientY);
    if (hit.type === "badge") {
      const a = hit.label.badge!.agg;
      a.onSelect({ id: a.id, kind: a.kind, source: a.source, target: a.target, members: a.members });
      return;
    }
    if (hit.type === "header") {
      const data = hit.node.flow.data as { onSelect?: (e: MouseEvent) => void; onToggleCollapsed?: (e: MouseEvent) => void };
      data.onSelect?.(e);
      data.onToggleCollapsed?.(e);
      return;
    }
    if (hit.type === "child") {
      hit.item.onClick?.(e);
      return;
    }
    if (hit.type === "node") {
      this.cb.onNodeClick(e, hit.node.flow);
      return;
    }
    if (hit.type === "edge" && this.cb.onEdgeClick) {
      this.cb.onEdgeClick(e, hit.edge.id, hit.others);
      return;
    }
    if (this.keyboardSelectedEdge) {
      this.keyboardSelectedEdge = null;
      this.edgeRebuildPending = true;
      this.requestRender();
    }
    this.cb.onPaneClick(e);
  };

  private onDblClick = (e: MouseEvent) => {
    const hit = this.hitTest(e.clientX, e.clientY);
    if (hit.type === "child") {
      hit.item.onDoubleClick?.();
      return;
    }
    if (hit.type === "node") {
      // CodeNode's own handler stops propagation, so React Flow's onNodeDoubleClick runs only without it.
      const data = hit.node.flow.data as { onDoubleClick?: () => void };
      if (data.onDoubleClick) data.onDoubleClick();
      else this.cb.onNodeDoubleClick(e, hit.node.flow);
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    const hit = this.hitTest(e.clientX, e.clientY);
    if (hit.type === "node" || hit.type === "child" || hit.type === "header") {
      this.cb.onNodeContextMenu(e, hit.node.flow);
    }
  };

  // ---------- context loss / teardown ----------

  private onThemeChange() {
    this.probe.invalidate();
    this.retireAtlas(this.atlas);
    this.retireAtlas(this.uiAtlas);
    this.atlas = new Atlas(this.atlas.resolution);
    this.uiAtlas = new Atlas(this.uiAtlas.resolution);
    for (const display of this.displays.values()) display.key = "";
    // P17-G.1a fix: reused label sprites and transition ghosts must leave the retired atlases too (they drew a
    // destroyed texture after a theme or media change: 'addressModeU' of null, WebGL fell back).
    for (const l of this.labels) (l.sprite as Sprite & { _k?: string })._k = undefined;
    for (const g of this.trans?.ghosts.values() ?? []) g.display.texKey = undefined;
    this.retireWipeTextures();
    this.nodesRebuildPending = this.edgeRebuildPending = true;
    this.requestRender();
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.stats.contextLost++;
    this.contextUnavailable = true;
    window.clearTimeout(this.contextTimer);
    this.contextTimer = window.setTimeout(() => this.cb.onError?.(new Error("WebGL context did not recover")), 5000);
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  };

  private onContextRestored = () => {
    window.clearTimeout(this.contextTimer);
    this.contextUnavailable = false;
    try {
      // Pixi re-creates GL objects on restore; our CPU-side atlases re-upload when marked dirty.
      for (const d of this.displays.values()) d.texKey = undefined;
      const oldA = this.atlas;
      const oldU = this.uiAtlas;
      this.atlas = new Atlas(oldA.resolution);
      this.uiAtlas = new Atlas(oldU.resolution);
      // P17-G.1a: every texture holder leaves the destroyed atlases: live displays (above), labels and badges, and
      // the ghosts of a running transition.
      for (const g of this.trans?.ghosts.values() ?? []) g.display.texKey = undefined;
      this.retireWipeTextures();
      oldA.destroy();
      oldU.destroy();
      for (const l of this.labels) (l.sprite as Sprite & { _k?: string })._k = undefined;
      if (!this.edgeMeshes) this.rebuildEdges();
      this.requestRender();
    } catch (error) {
      this.cb.onError?.(error);
    }
  };

  destroy() {
    this.unsubscribeRefiner?.();
    this.unsubscribeLabels?.();
    this.unsubscribeRefiner = null;
    window.clearTimeout(this.refineTimer);
    this.unsubscribeSemantic?.();
    this.unsubscribeSemantic = null;
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    window.clearTimeout(this.contextTimer);
    window.clearTimeout(this.settleTimer);
    window.clearTimeout(this.declutterTimer);
    this.resizeObserver.disconnect();
    this.themeObserver.disconnect();
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    this.anim = null;
    this.clearWipe();
    if (this.trans) { for (const g of this.trans.ghosts.values()) g.display.container.destroy({ children: true }); this.trans = null; }
    if (this.canvas) {
      const c = this.canvas;
      c.removeEventListener("pointerdown", this.onPointerDown);
      c.removeEventListener("pointermove", this.onPointerMove);
      c.removeEventListener("pointerup", this.onPointerUp);
      c.removeEventListener("pointercancel", this.onPointerUp);
      c.removeEventListener("pointerleave", this.onPointerLeave);
      c.removeEventListener("wheel", this.onWheel);
      c.removeEventListener("click", this.onClick);
      c.removeEventListener("dblclick", this.onDblClick);
      c.removeEventListener("contextmenu", this.onContextMenu);
      c.removeEventListener("webglcontextlost", this.onContextLost);
      c.removeEventListener("webglcontextrestored", this.onContextRestored);
    }
    this.atlas.destroy();
    this.uiAtlas.destroy();
    for (const atlas of this.retiringAtlases) atlas.destroy();
    this.retiringAtlases.clear();
    this.edgeMeshes?.destroy();
    this.routes.clear();
    this.flowMarkers.clear();
    for (const g of this.gradients.values()) g.destroy();
    for (const t of this.shadowTextures.values()) t.destroy(true);
    this.gradients.clear();
    this.shadowTextures.clear();
    this.root.destroy({ children: true, context: true });
    this.probe.dispose();
    this.keyboard?.destroy();
    if (this.renderer) {
      destroyRenderer(this.renderer);
    }
    this.releaseRenderer?.();
    this.releaseRenderer = null;
  }
}

function intersects(v: { x: number; y: number; w: number; h: number }, r: { x0: number; y0: number; x1: number; y1: number }, pad = 0) {
  return v.x + v.w + pad >= r.x0 && v.x - pad <= r.x1 && v.y + v.h + pad >= r.y0 && v.y - pad <= r.y1;
}

/** A rounded rectangle outline as points (for dashed borders). */
function roundRectPoints(x: number, y: number, w: number, h: number, r: number): Pt[] {
  const pts: Pt[] = [];
  const arc = (cx: number, cy: number, a0: number) => {
    for (let i = 0; i <= 8; i++) {
      const a = a0 + (i / 8) * (Math.PI / 2);
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
  };
  pts.push({ x: x + r, y });
  arc(x + w - r, y + r, -Math.PI / 2);
  arc(x + w - r, y + h - r, 0);
  arc(x + r, y + h - r, Math.PI / 2);
  arc(x + r, y + r, Math.PI);
  pts.push({ x: x + r, y });
  return pts;
}
