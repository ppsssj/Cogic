// React host for the P16 WebGL renderer. It takes the same node and edge arrays as <ReactFlow>, hands the
// existing CanvasPane code an object with the React Flow instance methods it uses, and keeps React state out
// of the render loop: data changes call scene.setData; zoom and pan never touch React.
import type { ScrollBand, ScrollHold } from "../../../src/shared/scrollZoom";
import { getRouteRefiner } from "../routeRefinerStore";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { DensityParams } from "../../../src/shared/semanticDensity";
import type { SemanticZoom } from "../../../src/shared/semanticZoom";
import type { TransitionKind } from "../../../src/shared/transitionMath";
import type { Edge, Node, ReactFlowInstance } from "reactflow";
import { GraphScene, type Viewport } from "./scene";
import type { FlowEdge, FlowNode } from "./model";
import "./webgl.css";

import type { StructureFile, StructureState } from "../../../src/shared/fileStructure";
const EMPTY_FILES: ReadonlySet<string> = new Set();
export type WebglSnapshot = (padding: number, background: string) => string;
/** P24-B7: vector SVG of the settled scene (see GraphScene.exportVector). */
export type WebglProbe = { isSettled: () => boolean; presentation: () => ReturnType<GraphScene["presentation"]> };
export type WebglVector = (padding: number, background: string, idOf: (id: string) => string, title: string) => ReturnType<GraphScene["exportVector"]>;

type Props = {
  nodes: Node[];
  edges: Edge[];
  onNodeClick: (event: MouseEvent, node: Node) => void;
  onNodeHover?: (nodeId: string | null) => void;
  onNodeDoubleClick: (event: MouseEvent, node: Node) => void;
  onNodeContextMenu: (event: MouseEvent, node: Node) => void;
  onPaneClick: () => void;
  /** P18-E: an edge line was clicked or activated (`others`: edges under the pointer just as close) */
  onEdgeClick?: (edgeId: string, others: string[]) => void;
  /** P18-E: one-line tooltip text for a hovered edge */
  edgeTip?: (edgeId: string, others: string[]) => string | null;
  onMoveEnd?: (viewport: Viewport) => void;
  /** B7: the room plain cards have for an enlarged name (measured on the drawn cards). */
  onCardRoom?: (room: { p25: number; median: number }) => void;
  onInit?: (instance: ReactFlowInstance) => void;
  onSnapshotReady?: (snapshot: WebglSnapshot | null) => void;
  onVectorReady?: (vector: WebglVector | null) => void;
  /** P24-B9: read-only presentation model + settled state, for exports that need no picture. */
  onProbeReady?: (probe: WebglProbe | null) => void;
  onError?: (error: unknown) => void;
  children?: ReactNode;
  /** P17-A: the canvas's shared Semantic Zoom controller (kept across renderer switches). */
  semanticZoom?: SemanticZoom | null;
  /** Post-study B: density policy (screen-space label scaling) and the zoom-out floor of the folder level (null = none). */
  densityPolicy?: boolean;
  /** Label-scaling parameters of the active policy (B6 or B7). */
  labelParams?: DensityParams;
  zoomOutFloor?: number | null;
  /** P17-F: how the change from the previous nodes/edges is shown (level, group, focus: animated; none: at once). */
  transitionKind?: TransitionKind;
  /** B7 experiment (D2): a visibility change on a fixed geometry is drawn as a Wipe Reveal. */
  visibilityWipe?: boolean;
  /** Scroll-linked Semantic Zoom (adaptive + D2, File -> Symbol): the band of zoom and the hold, read by the scene as the camera moves. Undefined: not in use. */
  scrollBlend?: { band: () => ScrollBand | null; hold: () => ScrollHold; selectionHeld?: () => boolean };
  /** Regional reveal: the file groups the user made the subject explicitly (selection, Focus, selected relation). */
  regionalFiles?: ReadonlySet<string>;
  /** The progress of that picture changed (1 = the Symbol layer itself). */
  onBlendProgress?: (p: number) => void;
  onRegionalFolders?: (ids: ReadonlySet<string>) => void;
  onRegionalFiles?: (ids: ReadonlySet<string>) => void;
  /** Big-file structure: the boxes of every file (from the Symbol layout) and the memory the canvas's layer decision shares. */
  structure?: { files: StructureFile[]; state: StructureState };
  /** The layer the nodes and edges were projected for (scroll-linked picture): the scene draws by it, not by the controller's decision alone. */
  dataLevel?: "folder" | "file" | "symbol" | "detail" | null;
};

declare global {
  interface Window {
    /** P16 diagnostics: read-only renderer statistics for measurement harnesses. */
    __cogicWebglStats?: GraphScene["stats"];
    /** P16 diagnostics: read-only screen geometry (where nodes, headers and badges are drawn). */
    __cogicWebglDebug?: {
      geometry: () => ReturnType<GraphScene["debugGeometry"]>;
      /** P18-C1: canonical routes (world-space commands) per drawn edge. */
      routes?: () => ReturnType<GraphScene["debugRoutes"]>;
      /** P21-A: rendered edge input/style metadata, available only in an opted-in E2E session. */
      edgePresentation?: () => ReturnType<GraphScene["debugEdgePresentation"]>;
      /** P18-D: labels and badges (world-space centre and size, declutter state). */
      labels?: () => ReturnType<GraphScene["debugLabels"]>;
      /** B7 diagnostics: the route refiner's decision per edge (method, reason, obstacle hits before / after). */
      refinerLabels?: () => Array<{ id: string; x: number; y: number; w: number; h: number }>;
      refiner?: (ids: readonly string[]) => Array<{ id: string; method: string; reason: string | null; before: number; after: number; blockers: string[]; hits: Array<{ owner: string; kind: string; own: boolean; at: { x: number; y: number } }> }>;
      /** P18-C1: geometry metrics of the drawn routes (for P18-C2 / C3). */
      metrics?: () => ReturnType<GraphScene["debugMetrics"]>;
      /** P23-C.2: painted group bodies and card positions in world space; available only in an opted-in E2E session (COGIC_E2E_OBSERVABILITY=1). */
      bodies?: () => ReturnType<GraphScene["debugBodies"]>;
      headerAt: (x: number, y: number) => string | null;
      hitAt?: (x: number, y: number) => { type: string; id: string | null; others?: string[] };
      /** P17-G.1c: draw a frame now (a harness arms a frame fault, then asks for a frame). */
      requestRender?: () => void;
      /** P18-E: recent edge hit test times and candidate counts, and the index stats. */
      edgeHits?: (reset?: boolean) => ReturnType<GraphScene["debugEdgeHits"]>;
    };
  }
}

/** The subset of ReactFlowInstance that CanvasPane calls. */
function makeInstance(scene: GraphScene): ReactFlowInstance {
  const inst = {
    fitView: (o?: { padding?: number; duration?: number; minZoom?: number; maxZoom?: number }) => scene.fitView(o),
    setCenter: (x: number, y: number, o?: { zoom?: number; duration?: number }) => scene.setCenter(x, y, o),
    setViewport: (vp: Viewport, o?: { duration?: number; withTransition?: boolean }) => scene.setViewport(vp, o),
    // P17-F: what the layout anchor needs from the scene (not part of React Flow's instance).
    getPointer: () => scene.getPointer(),
    getDisplayedBefore: () => scene.getDisplayedBefore(),
    finishTransition: () => scene.finishTransition(),
    getViewport: () => scene.getViewport(),
    getTargetViewport: () => scene.getTargetViewport(),
    getZoom: () => scene.getViewport().zoom,
    zoomIn: (o?: { duration?: number }) => scene.zoomBy(1.2, o?.duration ?? 0),
    zoomOut: (o?: { duration?: number }) => scene.zoomBy(1 / 1.2, o?.duration ?? 0),
    getNode: (id: string) => scene.getNode(id),
    getNodes: () => scene.getNodes(),
    viewportInitialized: true,
  };
  return inst as unknown as ReactFlowInstance;
}

export function PixiGraphCanvas(props: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<GraphScene | null>(null);
  const propsRef = useRef(props);
  useLayoutEffect(() => {
    propsRef.current = props;
  });
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let scene: GraphScene | null = null;
    GraphScene.create(host, {
      onNodeClick: (e, n) => propsRef.current.onNodeClick(e, n as unknown as Node),
      onNodeHover: (id) => propsRef.current.onNodeHover?.(id),
      onNodeDoubleClick: (e, n) => propsRef.current.onNodeDoubleClick(e, n as unknown as Node),
      onNodeContextMenu: (e, n) => propsRef.current.onNodeContextMenu(e, n as unknown as Node),
      onPaneClick: () => propsRef.current.onPaneClick(),
      onEdgeClick: (_e, id, others) => propsRef.current.onEdgeClick?.(id, others),
      edgeTip: (id, others) => propsRef.current.edgeTip?.(id, others) ?? null,
      onMoveEnd: (vp) => propsRef.current.onMoveEnd?.(vp),
      onCardRoom: (room) => propsRef.current.onCardRoom?.(room),
      onBlendProgress: (p) => propsRef.current.onBlendProgress?.(p),
      onRegionalFolders: (ids) => propsRef.current.onRegionalFolders?.(ids),
      onRegionalFiles: (ids) => propsRef.current.onRegionalFiles?.(ids),
      onError: (error) => {
        if (!disposed) propsRef.current.onError?.(error);
      },
    })
      .then((s) => {
        if (disposed) {
          s.destroy();
          return;
        }
        scene = s;
        sceneRef.current = s;
        s.setSemanticZoom(propsRef.current.semanticZoom ?? null);
        propsRef.current.onSnapshotReady?.((padding, background) => s.exportJpeg(padding, background));
        propsRef.current.onProbeReady?.({ isSettled: () => s.isSettled(), presentation: () => s.presentation() });
        propsRef.current.onVectorReady?.((padding, background, idOf, title) => s.exportVector(padding, background, idOf, title));
        window.__cogicWebglStats = s.stats;
        const debugBridge = { geometry: () => s.debugGeometry(), routes: () => s.debugRoutes(), metrics: () => s.debugMetrics(), labels: () => s.debugLabels(), refinerLabels: () => (getRouteRefiner()?.index.query({ x: -1e6, y: -1e6, w: 2e6, h: 2e6 }) ?? []).filter((o) => o.kind === "label").map((o) => ({ id: o.owner, ...o.box })), refiner: (ids: readonly string[]) => ids.map((id) => { const r = getRouteRefiner()?.result(id); return { id, method: r?.method ?? "none", reason: r?.reason ?? null, before: r?.before.length ?? 0, after: r?.after.length ?? 0, blockers: r?.blockers ?? [], hits: (r?.before ?? []).map((h) => ({ owner: h.owner, kind: h.kind, own: h.own, at: h.at })) }; }), headerAt: (x: number, y: number) => s.debugHeaderAt(x, y), hitAt: (x: number, y: number) => s.debugHitAt(x, y), requestRender: () => s.requestRender(), edgeHits: (reset?: boolean) => s.debugEdgeHits(reset) };
        if (document.querySelector('meta[name="cogic-e2e-observability"][content="on"]')) {
          window.__cogicWebglDebug = { ...debugBridge, edgePresentation: () => s.debugEdgePresentation(), bodies: () => s.debugBodies() };
        } else {
          window.__cogicWebglDebug = debugBridge;
        }
        setReady(true);
      })
      .catch((error) => {
        if (disposed) return;
        setFailure(String(error));
        propsRef.current.onError?.(error);
      });
    return () => {
      disposed = true;
      sceneRef.current = null;
      propsRef.current.onSnapshotReady?.(null);
      propsRef.current.onVectorReady?.(null);
      propsRef.current.onProbeReady?.(null);
      scene?.destroy();
      if (window.__cogicWebglStats === scene?.stats) {
        delete window.__cogicWebglStats;
        delete window.__cogicWebglDebug;
      }
    };
  }, []);

  useEffect(() => {
    if (ready) sceneRef.current?.setSemanticZoom(props.semanticZoom ?? null);
  }, [ready, props.semanticZoom]);
  useEffect(() => {
    if (!ready) return;
    sceneRef.current?.setDensityLabels(Boolean(props.densityPolicy), props.labelParams);
    sceneRef.current?.setZoomOutFloor(props.zoomOutFloor ?? null);
  }, [ready, props.densityPolicy, props.labelParams, props.zoomOutFloor]);
  useEffect(() => {
    if (ready) sceneRef.current?.setVisibilityWipe(Boolean(props.visibilityWipe));
  }, [ready, props.visibilityWipe]);
  useEffect(() => {
    if (ready) sceneRef.current?.setScrollBlend(props.scrollBlend ?? null);
  }, [ready, props.scrollBlend]);
  useEffect(() => {
    if (ready) sceneRef.current?.setStructure(props.structure ?? null);
  }, [ready, props.structure]);
  useEffect(() => {
    if (ready) sceneRef.current?.setRegional(props.regionalFiles ?? EMPTY_FILES);
  }, [ready, props.regionalFiles]);

  // The layer of the data, before the data (same commit, declared first): the scene draws by the layer of what it has.
  useEffect(() => {
    if (ready) sceneRef.current?.setDataLevel(props.dataLevel);
  }, [ready, props.dataLevel]);

  // Data changes go straight to the scene; the first data also frames the graph (React Flow's `fitView`).
  const fittedRef = useRef(false);
  useEffect(() => {
    const scene = sceneRef.current;
    if (!ready || !scene) return;
    try {
      // the layer of this data first: the scene never draws this data by another layer's rules
      scene.setDataLevel(propsRef.current.dataLevel);
      scene.setData(props.nodes as unknown as FlowNode[], props.edges as unknown as FlowEdge[], props.transitionKind ?? "none");
    } catch (error) {
      propsRef.current.onError?.(error);
      return;
    }
    if (!fittedRef.current && props.nodes.length) {
      fittedRef.current = true;
      // P16-D: CanvasPane's onInit frames the graph itself; fit here only when it did not move the camera,
      // so the first frame is not laid out (labels, detail level, atlas resolution) for two viewports.
      const before = scene.getViewport();
      propsRef.current.onInit?.(makeInstance(scene));
      const after = scene.getViewport();
      if (after.x === before.x && after.y === before.y && after.zoom === before.zoom) scene.fitView({ padding: 0.1 });
    }
    // The transition kind belongs to this data change only; it never triggers a setData by itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, props.nodes, props.edges]);

  return (
    <div className="cgWebgl" ref={hostRef} data-renderer="webgl">
      {failure ? (
        <div className="canvasNotice canvasOverlay canvasNotice--error">
          <div className="canvasNoticeTitle">WebGL renderer failed to start</div>
          <div className="canvasNoticeDetail">{failure}</div>
        </div>
      ) : null}
      {props.children}
    </div>
  );
}
