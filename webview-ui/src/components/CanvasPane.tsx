// import "./../App.css";
import { CogicLoader } from "./CogicLoader";
import { isPreviewedRelation, RELATION_PREVIEW_STYLE } from "../../../src/shared/relationPreview";
import "reactflow/dist/style.css";
import "./CanvasPane.css";
import { useMeasuredNodes } from "../lib/useMeasuredNodes";
// P17-G.1c: the graph design (.cgDesign) is shared with React Flow, the compatibility renderer, so it loads with the
// main bundle (it used to arrive with the WebGL chunk only).
import "../webgl/webgl.css";
import {
  memo,
  useCallback,
  useEffect,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent as ReactMouseEvent,
  type MutableRefObject,
  type RefObject,
  type MouseEvent as ReactDomMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import ReactFlow, {
  Background,
  ReactFlowProvider,
  MarkerType,
  Handle,
  Position,
  EdgeLabelRenderer,
  BaseEdge,
  getNodesBounds,
  getViewportForBounds,
  useReactFlow,
  useStoreApi,
  type EdgeProps,
  type Edge,
  type Node,
  // type NodeMouseHandler,
  type ReactFlowInstance,
  type Viewport,
} from "reactflow";

import {
  Crosshair,
  Focus as FocusIcon,
  CircleX,
  Info,
  FileCode2,
  Folder,
  RotateCcw,
  TriangleAlert,
  Network,
  Sigma,
  ZoomIn,
  ZoomOut,
  Spline,
  LayoutGrid,
  X as XIcon,
} from "lucide-react";
import type {
  CodeDiagnostic,
  GraphNode,
  GraphPayload,
  GraphTraceEvent,
  UINotice,
} from "../lib/vscode";
import type { ArchitectureView } from "../../../src/architecture/architectureView";
import { architectureFocusBounds } from "../../../src/architecture/architectureFocus";
import type { ArchitectureMetric } from "../../../src/architecture/architectureViewState";
import { createCallPathDisplayEdgeRoleResolver, type CallPathVisualState } from "../../../src/graphDebugger/callPathVisualization";
import { endpointPickDecision, type EndpointPickingMode } from "../../../src/graphDebugger/endpointPicking";
import { aggregateArchitectureVisualEdges, architectureDependencyEmphasis, architectureFileUnit, architectureFolderUnit, architectureLegendSummary, architectureNodeUnit, architectureNodeVisuals, architectureOverviewEdgeRoles, architecturePairKey, architectureSelectionUnits, type ArchitectureLegendSummary, type ArchitectureNodeVisual, type ArchitecturePairRole } from "../../../src/architecture/architectureVisualization";
import { architectureRelationMemberIds, POLICIES } from "../../../src/architecture/architectureMetrics";
import { createLowDetailMode } from "../../../src/shared/edgeDetail";
import { resolveGroupBodyHit } from "../../../src/shared/groupBodyHit";
import { createDensityIndexCache, DENSITY_PARAMS, estimateVisible, secondaryVisible, framingLevelDensity, nextDensityLod, zoomOutLimit, type DensityParams } from "../../../src/shared/semanticDensity";
import { decoratorCaption, withDecorators } from "../../../src/shared/decoratorInfo";
import { opticalIconScale, opticalWeightAdd } from "../../../src/shared/opticalSizing";
import { cardRoomStats } from "../../../src/shared/cardGeometry";
import { adaptiveBand, type ScrollBand, type ScrollHold } from "../../../src/shared/scrollZoom";
import { DEFAULT_STRUCTURE, evaluateStructure, newStructureState, scrollLinkedLod, structureWanted, type StructureFile, type StructureState } from "../../../src/shared/fileStructure";
import { aggregatesNeeded } from "../../../src/shared/relationPolicy";
import { getScrollTuning, scrollTuningVersion, subscribeScrollTuning } from "../../../src/shared/scrollTuning";
import { ScrollTuningPanel } from "./ScrollTuningPanel";
import type { FlowNode } from "../webgl/model";
import { connectedRelationText, FOCUS_EMPHASIS_ADAPTIVE, focusEmphasisVars } from "../../../src/shared/focusEmphasis";
import { DETAIL_METRICS, detailContentOf, focusDetailTargets, type DetailContent } from "../../../src/shared/focusDetail";
import { expandFocusedNodes } from "../../../src/shared/focusDetailLayout";
import { adaptiveLabelParams, adaptiveZoomOutLimit, cardLevelOf, focusDetailApplies, framingLevelAdaptive, labelStepOf, labelStepStable, leaveZoom, nextAdaptiveLod, resolveAdaptiveParams, withMeasuredRoom, type AdaptiveInputs, type LabelParams } from "../../../src/shared/semanticAdaptive";
import { createSemanticZoom, framingLevel, type SemanticLod, type SemanticViewMode, type SemanticZoom } from "../../../src/shared/semanticZoom";
import {
  shouldAnimateDataflow,
  shouldShowFlowMarker,
  DEFAULT_DATAFLOW_MOTION_POLICY,
  type DataflowMotionPolicy,
} from "../../../src/shared/dataflowMotion";
import { withTemporaryStyles } from "../../../src/shared/temporaryStyles";
import { selectExportStyleProperties, type ExportStyleSelection } from "../../../src/shared/exportStyles";
import {
  classifyFocusEdge,
  computeFocusNeighborhood,
  isDataflowMuted,
  getFocusUiState,
  isFocusPaused,
  type FocusNeighborhood,
} from "../../../src/shared/focusNeighborhood";
import { classCardHeight, CLASS_ROWS, CODE_CARD } from "../../../src/shared/graphSizeSpec";
import { isMemberHandle, portOffset, SAME_CARD_CLASS_TARGET, sameCardMemberTarget } from "../../../src/shared/edgeRoute";
import { useLabelPoint, useRoutedPath, type EdgePortData } from "./routedEdge";
import { splitSymbolCaption, CAPTION_SEPARATOR } from "../../../src/shared/symbolCaption";
import { ICON_STROKE_PX, symbolIconKind } from "../webgl/symbolIcons";
import { SYMBOL_ICONS, type SymbolIconKind } from "../webgl/symbolIconSets";
import { DIAG_ICONS, DIAG_ICON_STROKE, type DiagKind } from "../webgl/diagIcons";
import { ROUTE_HEADER_LEFT, ROUTING_CONFIG, RouteRefiner, routeObstaclesOf, type EdgeRoutingMode, type RefinerMode } from "../../../src/shared/routeRefiner";
import { ObstacleIndex } from "../../../src/shared/obstacleRoute";
import { labelPairKey } from "../../../src/shared/edgeLabel";
import { nominalFontPx, propsEdgeLabelFrom, propsLabelForDrawnEdge, propsLabelVisible, type PropsEdgeLabel } from "../../../src/shared/jsxPropsEdgeLabel";
import { PropsLabelsContext } from "../propsLabelContext";
import { hideEdgeTip, showEdgeTip } from "../edgeHoverTip";
import { setLabelObstacles, setLabelPlacementMode } from "../labelPlacementStore";
import { getHeaderWidths, headerWidthsVersion, reportHeaderWidth, setRouteRefiner, subscribeHeaderWidths, getCenterLabels, centerLabelsVersion, subscribeCenterLabels, setCenterLabels } from "../routeRefinerStore";
import { CENTER_LABEL_PAD } from "../../../src/shared/centerLabel";
import { runGroupWipe, type WipeCard } from "../rfWipe";
import { CANVAS_LAYOUT, canvasLayoutBoxes, computeCanvasLayout, layoutProfileFor, type FolderLayout, type LayoutProfile, type Positioned } from "../../../src/shared/canvasLayout";
import { groupMoveDuration, mapPointAcrossLayouts, minZoomFor, prefersReducedMotion, reactFlowMinZoom, symbolClickZoom, type TransitionKind } from "../../../src/shared/transitionMath";
import { absoluteBoxes, boundingBox, buildTransition, chooseAnchor, compensateViewport, containmentProblems, createLayoutRevisions, findOverlaps, layoutSignature, type LayoutBox, type LayoutTransition } from "../../../src/shared/layoutTransition";
import { computeFocusScope, diffVisibleEdges, EMPTY_EDGE_FOCUS, isFocusEmpty, toggleFocusEdge, toggleFocusNode, visibleDrawnEdges, type EdgeFocus } from "../../../src/shared/edgeFocus";
import type { DrawnEdge, VisualEdge } from "../../../src/shared/edgeAggregation";
import {
  absolutePosition,
  formatSignature,
  buildFileGroupIdByFile,
  checkDrawnEdgeKinds,
  checkEdgePartition,
  dirName,
  folderKeyForFile,
  getCollapsedFolderAncestorForFile,
  getFolderPathChain,
  groupCountText,
  explicitCollapsedPaths,
  MODULE_CONTROL_HANDLE,
  MODULE_DATAFLOW_HANDLE,
  normalizePath,
  anchorToLayout,
  isGroupOnlySelection,
  levelGroupState,
  toggleGroupVisibility as toggleVisibilityOverrides,
  visibilityGroupState,
  type VisibilityOverrides as VisibilitySets,
  projectEdges,
  projectNodes,
  resolveExternalDuplicates,
  recordExplicitGroupToggle,
  semanticallyHidden,
  summarizeFile,
  summarizeFolder,
} from "../../../src/shared/semanticProjection";
import {
  AggregateBadge,
  AggregateBadgeScale,
  AggregateEdge,
  type AggregateEdgeData,
  type AggregateSelection,
} from "./AggregateEdge";
import {
  dumpWebviewDebugBuffer,
  pushWebviewDebugEvent,
} from "../lib/debugLog";
import type { ChipKey } from "./FiltersBar";
import { countProfile, pipelineEnabled, profileWebview } from "../lib/pipelineProfile";
import type { ExportTraceStage, GroupToggleTrace } from "../lib/debugLog";
import { renderJpeg } from "../lib/snapshotJpeg";

/**
 * 2D context settings for the JPEG snapshot canvas. A CPU-backed canvas: with the default GPU canvas, encoding a
 * full-graph snapshot rasterized the SVG image in the GPU process (Hono depth 2, 5260x5324 px: about 1.5 GB of GPU
 * process private memory). The image is read back once, which is what this setting is for.
 */
const SNAPSHOT_CANVAS_SETTINGS: CanvasRenderingContext2DSettings = { willReadFrequently: true };

/** Never mutated: the empty file transition sets of a projected pass. */
const EMPTY_PATHS = new Set<string>();
/** What a group click handler needs from the pointer event: the modifier that means Multi-Focus. */
type GroupClickEvent = { ctrlKey?: boolean; metaKey?: boolean };
const isMultiClick = (event?: GroupClickEvent) => Boolean(event && (event.ctrlKey || event.metaKey));
/** B7 experiment (fixedGeometry "d2"): groups shown or hidden by a click within the current layer; reset when the layer changes. */
type VisibilityOverride = VisibilitySets & { level: SemanticLod | null };
const EMPTY_VISIBILITY: VisibilityOverride = { level: null, openFiles: EMPTY_PATHS, closeFiles: EMPTY_PATHS, openFolders: EMPTY_PATHS, closeFolders: EMPTY_PATHS };

/** Profiling harness only: records the stages of one snapshot export. Returns a no-op otherwise. */
function startExportTrace(detail: Record<string, unknown>) {
  const store = pipelineEnabled ? window.__CODEGRAPH_WEBVIEW_DEBUG__ : undefined;
  if (!store) return () => {};
  const stages: ExportTraceStage[] = [];
  const traces = (store.exportTraces ??= []);
  traces.push(stages);
  if (traces.length > 20) traces.shift();
  const mark = (stage: string, extra: Record<string, unknown> = {}) => {
    const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize;
    const entry = { stage, t: performance.now(), ...(heap ? { heapMiB: Math.round(heap / 1048576) } : {}), ...extra };
    stages.push(entry);
    // Also on the console, so the harness sees each stage while the page is still busy.
    console.debug("[cogic-export]", JSON.stringify(entry));
  };
  mark("start", detail);
  return mark;
}
import { applyGroupToggle, toggleExpandsDisplayed, type GroupToggleView } from "../../../src/shared/groupToggle";

/** The view a toggle leaves behind until React commits it: the key is collapsing, or neither collapsed nor collapsing. */
function nextToggleView(view: GroupToggleView, key: string, expand: boolean): GroupToggleView {
  const collapsed = new Set(view.collapsed);
  const collapsing = new Set(view.collapsing);
  collapsed.delete(key);
  if (expand) collapsing.delete(key);
  else collapsing.add(key);
  return { collapsed, collapsing };
}

/** Profiling harness only: records which group a toggle callback hit and what state it acted on. */
function traceGroupToggle(entry: Omit<GroupToggleTrace, "t">) {
  if (!pipelineEnabled) return;
  const store = window.__CODEGRAPH_WEBVIEW_DEBUG__;
  if (!store) return;
  const list = (store.groupToggles ??= []);
  list.push({ t: performance.now(), ...entry });
  if (list.length > 200) list.splice(0, list.length - 200);
}
import type { WebglProbe, WebglSnapshot, WebglVector } from "../webgl/PixiGraphCanvas";
import type { SnapshotExporter, SnapshotRequest, SnapshotResult } from "../lib/snapshotTypes";
import { loadedWebglRenderer, loadWebglRenderer, type WebglModule } from "../webgl/loadRenderer";
import type { CanvasRenderer } from "../../../src/shared/protocol";

type InterfaceSubkind = "interface" | "type" | "enum";
function getInterfaceSubkind(n: GraphNode): InterfaceSubkind | undefined {
  const v = (n as unknown as { subkind?: unknown }).subkind;
  return v === "interface" || v === "type" || v === "enum" ? v : undefined;
}

type CodeNodeData = {
  title: string;
  subtitle: string;
  /** What sizes the card when the secondary line shows something else (Detail signature, Q5 decorators): see cardSizingCaption. */
  sizeCaption?: string;
  kind: GraphNode["kind"];
  subkind?: InterfaceSubkind;
  transitionState?: "collapsing" | "expanding";
  searchHit?: boolean;
  selected?: boolean;
  highlighted?: boolean;
  focusPulseToken?: number;
  diagnosticSeverity?: "error" | "warning";
  diagnosticCount?: number;
  warningCount?: number;
  architectureClass?: string;
  architectureTitle?: string;
  architectureLabel?: string;
  onDoubleClick?: () => void;
  /** B7 Focus Detail (set by expandFocusedNodes): the analysed lines drawn under the header, the same lines the WebGL card paints. */
  detail?: { lines: Array<{ kind: string; text: string }> };
  childItems?: Array<{
    id: string;
    kind: string;
    title: string;
    subtitle: string;
    selected?: boolean;
    /** Focus is on and this member is not one hop from the center. */
    focusContext?: boolean;
    focusPulseToken?: number;
    diagnosticSeverity?: "error" | "warning";
    diagnosticCount?: number;
    warningCount?: number;
    architectureClass?: string;
    architectureTitle?: string;
    architectureLabel?: string;
    onClick?: (event: ReactDomMouseEvent<HTMLDivElement>) => void;
    onDoubleClick?: () => void;
  }>;
  /** Absolute/relative file path used to expand external nodes. */
  file: string;
};

type DiagnosticSummary = {
  diagnosticSeverity: "error" | "warning";
  diagnosticCount: number;
  warningCount: number;
};

type FileGroupData = {
  title: string;
  subtitle: string;
  subtitleTitle?: string;
  kind: "file";
  file: string;
  count: number;
  /** P17-B Overview: what the current graph holds inside this group, shown instead of the count. */
  summary?: string;
  collapsed?: boolean;
  /** B7 experiment (fixedGeometry "d2"): the group's name and counts are drawn in the middle of its box. */
  centerLabel?: boolean;
  transitionState?: "collapsing" | "expanding";
  onSelect?: (event?: GroupClickEvent) => void;
  onToggleCollapsed?: (event?: GroupClickEvent) => void;
  architectureClass?: string;
  architectureTitle?: string;
  architectureLabel?: string;
};

type FolderGroupData = {
  title: string;
  subtitle: string;
  subtitleTitle?: string;
  kind: "folder";
  path: string;
  count: number;
  /** P17-B Overview: what the current graph holds inside this group, shown instead of the count. */
  summary?: string;
  collapsed?: boolean;
  centerLabel?: boolean;
  transitionState?: "collapsing" | "expanding";
  onSelect?: (event?: GroupClickEvent) => void;
  onToggleCollapsed?: (event?: GroupClickEvent) => void;
  architectureClass?: string;
  architectureTitle?: string;
  architectureLabel?: string;
};

type CanvasNodeData = CodeNodeData | FileGroupData | FolderGroupData;
type CollapseLayoutState = {
  key: string;
  collapsedFilePaths: string[];
  explicitFileStates: Array<{ path: string; collapsed: boolean }>;
  collapsingFilePaths: string[];
  expandingFilePaths: string[];
  collapsedFolderPaths: string[];
  explicitFolderStates: Array<{ path: string; collapsed: boolean }>;
  collapsingFolderPaths: string[];
  expandingFolderPaths: string[];
};

function measureProfile<T>(fn: () => T, record: (duration: number) => void): T {
  if (!pipelineEnabled) return fn();
  const start = performance.now();
  const result = fn();
  record(performance.now() - start);
  return result;
}

type NodeWithAbsolutePosition = Node<CanvasNodeData> & {
  positionAbsolute?: { x: number; y: number };
};

const EXPORT_PADDING = 96;
/** Inline style properties export changes on the canvas elements and the viewport. */
const EXPORT_STYLE_PROPERTIES = ["width", "height", "overflow", "background", "transform"];
/** Fallback only: the export background is the canvas background the user sees (P17-G.2b, see exportBackground). */
const EXPORT_BACKGROUND = "#081226";

/**
 * P17-G.2b: the snapshot background is the canvas's own resolved background (the theme's `--canvasBg`, i.e. the
 * editor background), so a light-theme export is light and a dark one dark. Until G.2a every export used the fixed
 * navy `#081226`, which made light-theme group titles nearly unreadable. The fixed colour remains the fallback when
 * the canvas reports no opaque background.
 */
function exportBackground(canvas: Element | null): string {
  const el = canvas?.closest(".canvas") ?? document.querySelector(".canvas");
  const bg = el ? getComputedStyle(el).backgroundColor : "";
  if (!bg || bg === "transparent" || /rgba\([^)]*,\s*0\)$/.test(bg)) return EXPORT_BACKGROUND;
  return bg;
}

/**
 * P17-G.2b: the style property list html-to-image copies onto each cloned element. html-to-image caches the list of
 * its first call for the page's lifetime, so it is computed once: every standard property of the root's computed
 * style, plus any custom property that something copied verbatim refers to (attributes, inline style attributes and
 * `<style>` text anywhere in the document). The ~1,000 VS Code theme variables are otherwise left out.
 */
let exportStyleSelection: ExportStyleSelection | null = null;
function exportStyleProperties(): ExportStyleSelection {
  if (exportStyleSelection) return exportStyleSelection;
  const texts: string[] = [];
  for (const el of Array.from(document.querySelectorAll("*"))) {
    for (const attr of Array.from(el.attributes)) if (attr.value.includes("var(")) texts.push(attr.value);
    if (el.tagName === "STYLE" && el.textContent?.includes("var(")) texts.push(el.textContent);
  }
  exportStyleSelection = selectExportStyleProperties(Array.from(getComputedStyle(document.documentElement)), texts);
  return exportStyleSelection;
}

function getNodeAbsolutePosition(node: Node<CanvasNodeData>) {
  const absolute = (node as NodeWithAbsolutePosition).positionAbsolute;
  return absolute ?? node.position;
}

/**
 * P17-B: resolves when the finite CSS transitions and animations running under `root` have finished. Used by export
 * after a semantic level is suspended: groups change class (180 ms background transitions) and remounted cards
 * replay the selection pulse (900 ms), which would otherwise be captured midway. Infinite animations (dashes) are
 * not waited for.
 */
async function finishCssTransitions(root: Element) {
  const running = root.getAnimations({ subtree: true }).filter((a) => {
    if (a instanceof CSSTransition) return true;
    const end = a.effect?.getComputedTiming().endTime;
    return a instanceof CSSAnimation && typeof end === "number" && Number.isFinite(end);
  });
  await Promise.all(running.map((a) => a.finished.catch(() => undefined)));
}

function waitForAnimationFrames(count = 1) {
  return new Promise<void>((resolve) => {
    const step = (remaining: number) => {
      window.requestAnimationFrame(() => {
        if (remaining <= 1) {
          resolve();
          return;
        }
        step(remaining - 1);
      });
    };
    step(count);
  });
}

function exportNodeFilter(node: globalThis.Node) {
  if (!(node instanceof HTMLElement)) return true;
  return !(
    node.classList.contains("canvasControls") ||
    node.classList.contains("selectionBanner") ||
    node.classList.contains("rootBanner") ||
    node.classList.contains("canvasNotice") ||
    node.classList.contains("canvasLoading") ||
    node.classList.contains("canvasOverlay") ||
    node.classList.contains("cgFlowMarker")
  );
}

function fitGraphView(inst: ReactFlowInstance | null, duration = 400) {
  if (!inst) return;
  inst.fitView({ padding: 0.12, duration });
}

function focusCanvasNode(
  inst: ReactFlowInstance | null,
  node: Node<CanvasNodeData>,
  zoom: number,
  duration: number,
  focusOffset?: { x?: number; y?: number },
) {
  if (!inst) return;
  const pos = getNodeAbsolutePosition(node);
  inst.setCenter(
    pos.x + (node.width ?? 210) / 2 + (focusOffset?.x ?? 0),
    pos.y + (node.height ?? 72) / 2 + (focusOffset?.y ?? 0),
    { zoom, duration },
  );
}

function focusCanvasNodePair(
  inst: ReactFlowInstance | null,
  firstNode: Node<CanvasNodeData>,
  secondNode: Node<CanvasNodeData>,
  zoom: number,
  duration: number,
) {
  if (!inst) return;

  const firstPos = getNodeAbsolutePosition(firstNode);
  const secondPos = getNodeAbsolutePosition(secondNode);
  const firstWidth = firstNode.width ?? 210;
  const firstHeight = firstNode.height ?? 72;
  const secondWidth = secondNode.width ?? 210;
  const secondHeight = secondNode.height ?? 72;
  const centerX =
    (firstPos.x +
      firstWidth / 2 +
      secondPos.x +
      secondWidth / 2) /
    2;
  const centerY =
    (firstPos.y +
      firstHeight / 2 +
      secondPos.y +
      secondHeight / 2) /
    2;

  inst.setCenter(centerX, centerY, { zoom, duration });
}

function shortFile(p: string) {
  const parts = p.split(/[/\\]/);
  return parts[parts.length - 1] || p;
}

function baseName(p: string) {
  return shortFile(p);
}

function isMultiSelectEvent(
  event:
    | ReactMouseEvent
    | ReactDomMouseEvent<HTMLDivElement>
    | ReactDomMouseEvent<HTMLElement>,
) {
  return event.ctrlKey || event.metaKey;
}


function relativePathFromRoot(path: string, workspaceRoot?: string | null) {
  if (!workspaceRoot) return normalizePath(path);
  const normalizedPath = normalizePath(path);
  const normalizedRoot = normalizePath(workspaceRoot).replace(/\/+$/, "");
  if (!normalizedRoot) return normalizedPath;
  if (normalizedPath === normalizedRoot) return "";
  const prefix = `${normalizedRoot}/`;
  return normalizedPath.startsWith(prefix)
    ? normalizedPath.slice(prefix.length)
    : normalizedPath;
}

function compactDisplayPath(path: string, keepHead = 2, keepTail = 2) {
  const parts = normalizePath(path)
    .split("/")
    .filter(Boolean);
  if (parts.length <= keepHead + keepTail + 1) {
    return parts.join("/");
  }
  return [
    ...parts.slice(0, keepHead),
    "...",
    ...parts.slice(parts.length - keepTail),
  ].join("/");
}

function formatFileGroupSubtitle(filePath: string, workspaceRoot?: string | null) {
  const directoryPath = dirName(filePath);
  const relativeDirectory = relativePathFromRoot(directoryPath, workspaceRoot);
  const fullSubtitle = relativeDirectory || ".";
  return {
    subtitle: compactDisplayPath(fullSubtitle),
    subtitleTitle: fullSubtitle,
  };
}



function getVisibleFolderPathsForFiles(
  filePaths: Iterable<string>,
  workspaceRoot?: string | null,
) {
  const folderPaths = new Set<string>();
  for (const filePath of filePaths) {
    const folderPath = folderKeyForFile(filePath);
    for (const ancestorPath of getFolderPathChain(folderPath, workspaceRoot)) {
      folderPaths.add(ancestorPath);
    }
  }
  return folderPaths;
}


function folderTitleForPath(folderPath: string, workspaceRoot?: string | null) {
  if (folderPath === ".") {
    return workspaceRoot ? baseName(workspaceRoot) : "ROOT";
  }
  return baseName(folderPath);
}

function formatFolderGroupSubtitle(folderPath: string, workspaceRoot?: string | null) {
  if (folderPath === ".") {
    const rootName = workspaceRoot ? baseName(workspaceRoot) : "Workspace root";
    return {
      subtitle: rootName,
      subtitleTitle: workspaceRoot ?? rootName,
    };
  }

  const relativeFolder = relativePathFromRoot(folderPath, workspaceRoot) || ".";
  return {
    subtitle: compactDisplayPath(relativeFolder),
    subtitleTitle: relativeFolder,
  };
}

function getGraphCounts(graph: GraphPayload | undefined) {
  return {
    graphNodes: graph?.nodes.length ?? 0,
    graphEdges: graph?.edges.length ?? 0,
  };
}

function shortenTopologyKey(value: string, max = 96) {
  if (value.length <= max) return value;
  return `${value.slice(0, max)}...(${value.length})`;
}

const ENABLE_AUTO_VIEWPORT_EFFECTS = true;
const ENABLE_CANVAS_DEBUG_SNAPSHOTS = false;

function nodeTitle(n: GraphNode) {
  if (n.kind === "class") return `class ${n.name}`;
  if (n.kind === "function") return `${n.name}()`;
  if (n.kind === "method") return `${n.name}()`;
  return n.name;
}

function childTitle(parent: GraphNode, child: GraphNode) {
  if (child.kind === "method") {
    return child.name.replace(`${parent.name}.`, "") + "()";
  }
  if (child.kind === "function") return `${child.name}()`;
  if (child.kind === "class") return `class ${child.name}`;
  return child.name;
}

function childKindLabel(child: GraphNode) {
  if (child.role === "constructor") return "constructor";
  if (child.kind === "interface" && child.subkind) return child.subkind;
  return child.kind;
}

function formatNodeSubtitle(
  kindLabel: string | undefined,
  filePath: string,
  line: number,
) {
  return `${kindLabel ?? "node"} - ${shortFile(filePath)}:${line + 1}`;
}

function getNodeToneClass(data: CodeNodeData): string {
  if (data.kind === "class") return "cgNode--class";
  if (data.kind === "function" || data.kind === "method") {
    return "cgNode--function";
  }
  if (data.kind === "interface") {
    if (data.subkind === "type") return "cgNode--type";
    if (data.subkind === "enum") return "cgNode--enum";
    return "cgNode--interface";
  }
  if (data.kind === "external") return "cgNode--external";
  return "cgNode--default";
}


function comparePos(
  a: { line: number; character: number },
  b: { line: number; character: number },
) {
  if (a.line !== b.line) return a.line - b.line;
  return a.character - b.character;
}

function rangesOverlap(
  a: GraphNode["range"],
  b: NonNullable<CodeDiagnostic["range"]>,
) {
  return comparePos(a.start, b.end) <= 0 && comparePos(b.start, a.end) <= 0;
}

function rangeSize(
  range:
    | GraphNode["range"]
    | NonNullable<CodeDiagnostic["range"]>,
) {
  return (
    (range.end.line - range.start.line) * 1_000_000 +
    (range.end.character - range.start.character)
  );
}

function distanceToRange(
  pos: { line: number; character: number },
  range: GraphNode["range"],
) {
  if (comparePos(pos, range.start) < 0) {
    return (
      (range.start.line - pos.line) * 1_000_000 +
      (range.start.character - pos.character)
    );
  }
  if (comparePos(pos, range.end) > 0) {
    return (
      (pos.line - range.end.line) * 1_000_000 +
      (pos.character - range.end.character)
    );
  }
  return 0;
}

function pickDiagnosticOwner(
  nodes: GraphNode[],
  diagnostic: CodeDiagnostic,
) {
  if (!nodes.length) return null;

  const orderedNodes = [...nodes].sort((a, b) => {
    const startDiff = comparePos(a.range.start, b.range.start);
    if (startDiff !== 0) return startDiff;
    return rangeSize(a.range) - rangeSize(b.range);
  });

  if (!diagnostic.range) return orderedNodes[0] ?? null;

  const overlapping = orderedNodes
    .filter((node) => rangesOverlap(node.range, diagnostic.range!))
    .sort((a, b) => {
      const sizeDiff = rangeSize(a.range) - rangeSize(b.range);
      if (sizeDiff !== 0) return sizeDiff;
      return comparePos(a.range.start, b.range.start);
    });
  if (overlapping.length) return overlapping[0];

  return (
    orderedNodes
      .map((node) => ({
        node,
        distance: distanceToRange(diagnostic.range!.start, node.range),
      }))
      .sort((a, b) => {
        if (a.distance !== b.distance) return a.distance - b.distance;
        return rangeSize(a.node.range) - rangeSize(b.node.range);
      })[0]?.node ?? null
  );
}

type FramingInputs = {
  graph: GraphPayload | null | undefined;
  files: ReadonlySet<string>;
  folders: ReadonlySet<string>;
  workspaceRoot: string | null | undefined;
  profile: LayoutProfile | null;
  visibleFiles: ReadonlySet<string>;
};

/** The zoom at which `candidate`'s own layout fits the pane (the layout the level draws, from the same inputs as the framing decision). */
function layoutFitZoom(input: FramingInputs, pane: { width: number; height: number }, candidateLevel: SemanticLod, fixedGeometry = false): number {
  const { graph, files, folders, workspaceRoot: root, profile, visibleFiles } = input;
  // Visibility mode: every layer is drawn on the Symbol layout, so that layout is what fits the pane for each of them.
  const candidate: SemanticLod = fixedGeometry ? "symbol" : candidateLevel;
  const groups = levelGroupState(candidate, visibleFiles, { files: files as Set<string>, folders: folders as Set<string> }, { files: EMPTY_PATHS, folders: EMPTY_PATHS }, root);
  countProfile("layoutCalls");
  const layout = computeCanvasLayout(graph as GraphPayload, groups.files as Set<string>, groups.folders as Set<string>, root, profile);
  const rect = boundsOf([...canvasLayoutBoxes(graph as GraphPayload, layout).values()]);
  return rect ? getViewportForBounds(rect, pane.width, pane.height, minZoomFor(fixedGeometry), 2.2, 0.12).zoom : 1;
}

/** Every file group's box on the Symbol layout (D2 draws every layer on it): what the big-file structure judges by size. */
function symbolFileBoxes(input: FramingInputs): StructureFile[] {
  const { graph, files, folders, workspaceRoot: root, profile, visibleFiles } = input;
  if (!graph) return [];
  const groups = levelGroupState("symbol", visibleFiles, { files: files as Set<string>, folders: folders as Set<string> }, { files: EMPTY_PATHS, folders: EMPTY_PATHS }, root);
  const layout = computeCanvasLayout(graph, groups.files as Set<string>, groups.folders as Set<string>, root, profile);
  return [...canvasLayoutBoxes(graph, layout).values()].filter((b) => b.kind === "fileGroup").map((b) => ({ id: b.id, x: b.x, y: b.y, w: b.w, h: b.h }));
}

/** The rectangle around a layout's boxes; null without any. */
function boundsOf(boxes: ReadonlyArray<{ x: number; y: number; w: number; h: number }>) {
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
  return { x, y, width: Math.max(...boxes.map((b) => b.x + b.w)) - x, height: Math.max(...boxes.map((b) => b.y + b.h)) - y };
}

function buildDiagnosticSummaryByNode(
  graph: GraphPayload,
  diagnostics: CodeDiagnostic[] | undefined,
) {
  const summaries = new Map<string, DiagnosticSummary>();
  if (!diagnostics?.length) return summaries;

  const nodesByFile = new Map<string, GraphNode[]>();
  for (const node of graph.nodes) {
    if (node.kind === "file") continue;
    const fileKey = normalizePath(node.file);
    if (!nodesByFile.has(fileKey)) nodesByFile.set(fileKey, []);
    nodesByFile.get(fileKey)!.push(node);
  }

  const countsByNodeId = new Map<
    string,
    { diagnosticCount: number; warningCount: number }
  >();

  for (const diagnostic of diagnostics) {
    if (!diagnostic.filePath) continue;
    const fileNodes = nodesByFile.get(normalizePath(diagnostic.filePath));
    if (!fileNodes?.length) continue;

    const owner = pickDiagnosticOwner(fileNodes, diagnostic);
    if (!owner) continue;

    const counts = countsByNodeId.get(owner.id) ?? {
      diagnosticCount: 0,
      warningCount: 0,
    };
    if (diagnostic.severity === "warning") {
      counts.warningCount += 1;
    } else if (diagnostic.severity === "error") {
      counts.diagnosticCount += 1;
    }
    countsByNodeId.set(owner.id, counts);
  }

  for (const [nodeId, counts] of countsByNodeId.entries()) {
    if (counts.diagnosticCount <= 0 && counts.warningCount <= 0) continue;
    summaries.set(nodeId, {
      diagnosticSeverity:
        counts.diagnosticCount > 0 ? "error" : "warning",
      diagnosticCount: counts.diagnosticCount,
      warningCount: counts.warningCount,
    });
  }

  return summaries;
}

/**
 * P17-G.1c: the symbol icon of a React Flow card, from the same Lucide glyph data and kind mapping WebGL paints
 * (symbolIconSets / symbolIconKind): one small inline SVG, strokes only. Its square is placed by webgl.css
 * (.cgNodeIcon) inside the card's left padding; the vertical slot is measured once from the first card
 * (--cg-icon-top), not per card.
 */
let iconTopMeasured = false;
let childShiftMeasured = false;
function SymbolIconSvg({ kind }: { kind: SymbolIconKind }) {
  const icon = SYMBOL_ICONS[kind];
  const [vx, vy, vw, vh] = icon.viewBox;
  const stroke = (ICON_STROKE_PX * vw) / 18;
  return (
    <svg viewBox={`${vx} ${vy} ${vw} ${vh}`} focusable="false" aria-hidden="true">
      {icon.parts.map((part, i) =>
        part.mode === "stroke" ? (
          <path key={i} d={part.d} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" opacity={part.alpha ?? 1} />
        ) : (
          <path key={i} d={part.d} fill="currentColor" opacity={part.alpha ?? 1} />
        ),
      )}
    </svg>
  );
}

/** P17-G.1d: a diagnostic badge, severity icon and count (the WebGL painter draws the same; diagIcons.ts). */
function DiagBadge({ kind, count, className }: { kind: DiagKind; count: number; className: "cgDiagBadge" | "cgChildDiagBadge" }) {
  const icon = DIAG_ICONS[kind];
  const label = `${count} ${kind === "error" ? (count === 1 ? "error" : "errors") : count === 1 ? "warning" : "warnings"}`;
  return (
    <div className={`${className} ${className}--${kind === "error" ? "error" : "warning"}`} title={label} aria-label={label}>
      <span className="cgDiagIcon" aria-hidden="true">
        <svg viewBox={icon.viewBox.join(" ")} focusable="false">
          {icon.parts.map((part, i) => (
            <path key={i} d={part.d} fill="none" stroke="currentColor" strokeWidth={DIAG_ICON_STROKE} strokeLinecap="round" strokeLinejoin="round" />
          ))}
        </svg>
      </span>
      {count}
    </div>
  );
}

/** Kind · location as separate parts (styled by .cgDesign), the same split WebGL paints. */
function Caption({ text, prefix }: { text: string; prefix: "cgNode" | "cgChild" }) {
  const { kind, location } = splitSymbolCaption(text);
  if (!kind) return <>{text}</>;
  return (
    <>
      <span className={`${prefix}Kind`}>{kind}</span>
      <span className={`${prefix}Sep`}>{CAPTION_SEPARATOR}</span>
      <span className={`${prefix}Loc`}>{location}</span>
    </>
  );
}

function CodeNode({
  data,
  selected,
}: {
  data: CodeNodeData;
  selected?: boolean;
}) {
  const isSelected = Boolean(selected || data.selected);
  const iconRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    // Adaptive, caption row left out: how far a member row's name row lies below the centre of its caption + name block (--cg-child-name-shift), measured once like the icon.
    if (!childShiftMeasured) {
      const row = iconRef.current?.parentElement?.querySelector<HTMLElement>(":scope .cgChildNode");
      const t = row?.querySelector<HTMLElement>(".cgChildTitle"), s = row?.querySelector<HTMLElement>(".cgChildSub");
      if (row?.closest(".cgDesign") && t && s && s.offsetHeight && t.offsetHeight) {
        const y0 = (e: HTMLElement) => e.getBoundingClientRect().top - row.getBoundingClientRect().top;
        const scale = row.getBoundingClientRect().height / Math.max(1, row.offsetHeight);
        const a = Math.min(y0(t), y0(s)) / scale, b = Math.max(y0(t) / scale + t.offsetHeight, y0(s) / scale + s.offsetHeight);
        document.documentElement.style.setProperty("--cg-child-name-shift", `${(y0(t) / scale + t.offsetHeight / 2 - (a + b) / 2).toFixed(2)}px`);
        childShiftMeasured = true;
      }
    }
    if (iconTopMeasured) return;
    const card = iconRef.current?.parentElement;
    if (!card?.closest(".cgDesign")) return;
    const sub = card.querySelector<HTMLElement>(":scope > .cgNodeSub");
    const top = card.querySelector<HTMLElement>(":scope > .cgNodeTop");
    if (!sub || !top || !sub.offsetHeight) return;
    // Centre of the caption + name block, in the card's padding box (offsetTop ignores the zoom transform).
    const a = Math.min(sub.offsetTop, top.offsetTop);
    const b = Math.max(sub.offsetTop + sub.offsetHeight, top.offsetTop + top.offsetHeight);
    document.documentElement.style.setProperty("--cg-icon-top", `${((a + b) / 2 - 9).toFixed(2)}px`);
    // How far the name row's centre lies below that block centre: with the caption row left out (it keeps its box) the name moves up by this, onto the icon's centre (webgl.css, --cg-name-shift)
    document.documentElement.style.setProperty("--cg-name-shift", `${(top.offsetTop + top.offsetHeight / 2 - (a + b) / 2).toFixed(2)}px`);
    iconTopMeasured = true;
  }, []);
  const badge =
    data.kind === "interface"
      ? data.subkind
      : data.kind === "external"
        ? "external"
        : undefined;
  const handleChildClick =
    (onClick?: (event: ReactDomMouseEvent<HTMLDivElement>) => void) =>
    (event: ReactDomMouseEvent<HTMLDivElement>) => {
      event.stopPropagation();
      onClick?.(event);
    };
  const handleChildDoubleClick =
    (onDoubleClick?: () => void) => (event: ReactDomMouseEvent<HTMLDivElement>) => {
      event.stopPropagation();
      onDoubleClick?.();
    };

  return (
    <div
      className={[
        "cgNode",
        getNodeToneClass(data),
        data.architectureClass ?? "",
        data.highlighted ? "cgNode--connected" : "",
        data.searchHit ? "cgNode--searchHit" : "",
        isSelected ? "cgNode--selected" : "",
        (data.diagnosticCount ?? 0) > 0 ? "cgNode--hasError" : (data.warningCount ?? 0) > 0 ? "cgNode--hasWarning" : "",
        data.transitionState ? `cgNode--${data.transitionState}` : "",
        data.detail?.lines.length ? "cgNode--detail" : "",
      ].join(" ")}
      title={data.architectureTitle}
      onDoubleClick={handleChildDoubleClick(data.onDoubleClick)}
    >
      {data.focusPulseToken ? (
        <span key={data.focusPulseToken} className="cgNodePulse" aria-hidden="true" />
      ) : null}
      {/* Structural edges (calls/constructs/references) */}
      <Handle
        id="in-control"
        type="target"
        position={Position.Left}
        className="cgHandle"
      />
      <Handle
        id="out-control"
        type="source"
        position={Position.Right}
        className="cgHandle"
      />
      {/* Dataflow edges use separate lanes to reduce overlap */}
      <Handle
        id="in-dataflow"
        type="target"
        position={Position.Top}
        className="cgHandle"
      />
      <Handle
        id="out-dataflow"
        type="source"
        position={Position.Bottom}
        className="cgHandle"
      />
      {/* P18-B: right-side target for a member -> own class relation (drawn beside the card, never across it). */}
      {data.childItems?.length ? (
        <Handle id="in-control-right" type="target" position={Position.Right} className="cgHandle cgHandle--sameCard" />
      ) : null}

      <div className="cgNodeTop">
        <div className="cgNodeTitle">{data.title}</div>
        <div className="cgNodeBadges">
          {(data.diagnosticCount ?? 0) > 0 ? <DiagBadge kind="error" count={data.diagnosticCount ?? 0} className="cgDiagBadge" /> : null}
          {(data.warningCount ?? 0) > 0 ? <DiagBadge kind="warning" count={data.warningCount ?? 0} className="cgDiagBadge" /> : null}
          {badge ? <div className="cgBadge">{badge.toUpperCase()}</div> : null}
          {data.architectureLabel ? <span className="cgArchitectureValue" title={data.architectureTitle}>{data.architectureLabel}</span> : null}
        </div>
      </div>
      <div className="cgNodeSub" title={data.subtitle}><Caption text={data.subtitle} prefix="cgNode" /></div>
      {data.detail?.lines.length ? (
        <div className="cgNodeDetail" data-detail-lines={data.detail.lines.length}>
          {data.detail.lines.map((line, i) => <div key={i} className={`cgNodeDetailLine cgNodeDetailLine--${line.kind}`} title={line.text}>{line.text}</div>)}
        </div>
      ) : null}
      <div className="cgNodeIcon" ref={iconRef} aria-hidden="true">
        <SymbolIconSvg kind={symbolIconKind(getNodeToneClass(data), data.kind)} />
      </div>
      {data.childItems?.length ? (
        <div className="cgChildList">
          <div className="cgChildListHeader">
            <span className="cgChildListTitle">Nested</span>
            <span className="cgChildListCount">{data.childItems.length}</span>
          </div>
          {data.childItems.map((child) => (
            <div
              key={child.id}
              data-node-id={pipelineEnabled ? child.id : undefined}
              className={[
                "cgChildNode",
                child.architectureClass ?? "",
                child.selected ? "cgChildNode--selected" : "",
                child.focusContext ? "cgChildNode--focusContext" : "",
                child.onClick || child.onDoubleClick ? "cgChildNode--interactive" : "",
              ].join(" ")}
              title={child.architectureTitle}
              onClick={handleChildClick(child.onClick)}
              onDoubleClick={handleChildDoubleClick(child.onDoubleClick)}
            >
              {child.focusPulseToken ? (
                <span
                  key={child.focusPulseToken}
                  className="cgChildPulse"
                  aria-hidden="true"
                />
              ) : null}
              <Handle
                id={`in-child-${child.id}`}
                type="target"
                position={Position.Left}
                className="cgHandle cgHandle--child"
              />
              <Handle
                id={`out-child-${child.id}`}
                type="source"
                position={Position.Right}
                className="cgHandle cgHandle--child"
              />
              {/* P18-B: right-side target of a same-card relation (at the out handle; not drawn twice). */}
              <Handle
                id={`in-child-right-${child.id}`}
                type="target"
                position={Position.Right}
                className="cgHandle cgHandle--child cgHandle--sameCard"
              />
              <div className="cgChildTop">
                <div className="cgChildTitle">{child.title}</div>
                <div className="cgChildBadgeWrap">
                  {(child.diagnosticCount ?? 0) > 0 ? <DiagBadge kind="error" count={child.diagnosticCount ?? 0} className="cgChildDiagBadge" /> : null}
                  {(child.warningCount ?? 0) > 0 ? <DiagBadge kind="warning" count={child.warningCount ?? 0} className="cgChildDiagBadge" /> : null}
                  <div className="cgChildBadge">{child.kind.toUpperCase()}</div>
                  {child.architectureLabel ? <span className="cgArchitectureValue" title={child.architectureTitle}>{child.architectureLabel}</span> : null}
                </div>
              </div>
              <div className="cgChildSub"><Caption text={child.subtitle} prefix="cgChild" /></div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Handles on an expanded file group for relations whose source is the file node (top-level code). */

/**
 * P18-B: the y of a group's header row, relative to the group, as --cg-header-mid: a group's own control relations
 * meet its side border there, as in WebGL (edgeAnchors.ts groupAnchor). offsetTop ignores the header's CSS
 * translate, so the resolved translate is read from the computed matrix (zoom-independent).
 */
function useGroupHeaderMid(headerSelector: string, deps: unknown[], groupId?: string) {
  const ref = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    const header = root?.querySelector<HTMLElement>(`:scope > ${headerSelector}`);
    if (!root || !header) return;
    const m = new DOMMatrixReadOnly(getComputedStyle(header).transform === "none" ? undefined : getComputedStyle(header).transform);
    root.style.setProperty("--cg-header-mid", `${(header.offsetTop + m.f + header.offsetHeight / 2).toFixed(2)}px`);
    // P18-C3C: the drawn header's right edge for the routing obstacle model (layout px, independent of zoom)
    if (groupId) reportHeaderWidth(groupId, root.clientLeft + header.offsetLeft + m.e + header.offsetWidth - ROUTE_HEADER_LEFT);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

function FileGroupNode({
  id,
  data,
  selected,
}: {
  id?: string;
  data: FileGroupData;
  selected?: boolean;
}) {
  const ref = useGroupHeaderMid(".cgGroupHeader", [data.title, data.subtitle, data.count, data.collapsed, data.summary], id);
  return (
    <div
      ref={ref}
      className={[
        "cgGroup",
        data.architectureClass ?? "",
        selected ? "cgGroup--selected" : "",
        data.collapsed ? "cgGroup--collapsed" : "",
        data.transitionState ? `cgGroup--${data.transitionState}` : "",
      ].join(" ")}
      title={data.architectureTitle}
    >
      <Handle
        id="in-control"
        type="target"
        position={Position.Left}
        className="cgHandle cgHandle--group"
      />
      <Handle
        id="out-control"
        type="source"
        position={Position.Right}
        className="cgHandle cgHandle--group"
      />
      <Handle
        id="in-dataflow"
        type="target"
        position={Position.Top}
        className="cgHandle cgHandle--group"
      />
      <Handle
        id="out-dataflow"
        type="source"
        position={Position.Bottom}
        className="cgHandle cgHandle--group"
      />
      <button
        className="cgGroupHeader"
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          data.onSelect?.();
          data.onToggleCollapsed?.();
        }}
        title={data.collapsed ? "Select and expand file group" : "Select and collapse file group"}
      >
        {/* P18-B: invisible anchors ON the header box for the module's top-level code, as in WebGL (groupAnchor):
            control at the header's right edge, dataflow at its bottom centre. */}
        <Handle
          id={MODULE_CONTROL_HANDLE}
          type="source"
          position={Position.Right}
          isConnectable={false}
          className="cgHandle cgHandle--module"
        />
        <Handle
          id={MODULE_DATAFLOW_HANDLE}
          type="source"
          position={Position.Bottom}
          isConnectable={false}
          className="cgHandle cgHandle--module cgHandle--moduleDataflow"
        />
        <div className="cgGroupTitle">{data.title}</div>
        <div className="cgGroupMeta">
          <span className="cgGroupPath" title={data.subtitleTitle ?? data.subtitle}>
            {data.subtitle}
          </span>
          <span className="cgGroupCount">
            {groupCountText("file", data.count, Boolean(data.collapsed), data.summary)}
          </span>
          {data.architectureLabel ? <span className="cgArchitectureValue" title={data.architectureTitle}>{data.architectureLabel}</span> : null}
        </div>
      </button>
    </div>
  );
}

function FolderGroupNode({
  id,
  data,
  selected,
}: {
  id?: string;
  data: FolderGroupData;
  selected?: boolean;
}) {
  const ref = useGroupHeaderMid(".cgFolderHeader", [data.title, data.subtitle, data.count, data.collapsed, data.summary], id);
  return (
    <div
      ref={ref}
      className={[
        "cgFolder",
        data.architectureClass ?? "",
        selected ? "cgFolder--selected" : "",
        data.collapsed ? "cgFolder--collapsed" : "",
        data.transitionState ? `cgFolder--${data.transitionState}` : "",
      ].join(" ")}
      title={data.architectureTitle}
    >
      <Handle
        id="in-control"
        type="target"
        position={Position.Left}
        className="cgHandle cgHandle--folder"
      />
      <Handle
        id="out-control"
        type="source"
        position={Position.Right}
        className="cgHandle cgHandle--folder"
      />
      <Handle
        id="in-dataflow"
        type="target"
        position={Position.Top}
        className="cgHandle cgHandle--folder"
      />
      <Handle
        id="out-dataflow"
        type="source"
        position={Position.Bottom}
        className="cgHandle cgHandle--folder"
      />
      <button
        className="cgFolderHeader"
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          data.onSelect?.();
          data.onToggleCollapsed?.();
        }}
        title={data.collapsed ? "Expand folder group" : "Collapse folder group"}
      >
        <div className="cgFolderTitle">{data.title}</div>
        <div className="cgFolderMeta">
          <span className="cgFolderPath" title={data.subtitleTitle ?? data.subtitle}>
            {data.subtitle}
          </span>
          <span className="cgFolderCount">
            {groupCountText("folder", data.count, Boolean(data.collapsed), data.summary)}
          </span>
          {data.architectureLabel ? <span className="cgArchitectureValue" title={data.architectureTitle}>{data.architectureLabel}</span> : null}
        </div>
      </button>
    </div>
  );
}

const nodeTypes = {
  code: CodeNode,
  fileGroup: FileGroupNode,
  folderGroup: FolderGroupNode,
};
type DataflowEdgeData = EdgePortData & {
  /** Scroll-linked zoom: which set of relations the edge belongs to while the File picture becomes the Symbol picture (the scene fades the sets against each other). */
  blend?: "aggregate" | "individual";
  label?: string;
  highlighted?: boolean;
  muted?: boolean;
  lane?: number;
  collapsedBridge?: boolean;
  aggregate?: AggregateEdgeData;
  /** safe-marker (experimental): the highlighted relation carries one moving marker. */
  marker?: boolean;
  /** Q3 unit 2b: props passed at the use sites of a JSX relation (WebGL detail label). */
  jsxProps?: PropsEdgeLabel;
};

function architectureVisualClass(visual: ArchitectureNodeVisual | null, emphasis: "selected" | "related" | "dim" | null): string {
  if (!visual) return "";
  const state = visual.state === "heat" ? `heat-${visual.bin ?? 0}` : visual.state === "cycle" ? `cycle-${visual.bin ?? 0}` : visual.state === "self-loop" ? "self-loop" : visual.state;
  return [
    `cgArchitecture--${state}`,
    visual.coverage === "referenced-only" ? "cgArchitecture--referenced-only" : "",
    visual.coverage === "unknown" ? "cgArchitecture--coverage-unknown" : "",
    emphasis ? `cgArchitecture--emphasis-${emphasis}` : "",
  ].filter(Boolean).join(" ");
}

function architectureValueLabel(metric: ArchitectureMetric, visual: ArchitectureNodeVisual | null): string | undefined {
  if (!visual) return undefined;
  const suffix = visual.coverage === "unknown" ? "?" : visual.coverage === "referenced-only" ? "*" : "";
  if (metric === "cycles") return `${visual.state === "cycle" ? `SCC ${Number(visual.groupId ?? 0) + 1}` : visual.state === "self-loop" ? "loop" : visual.state === "null" ? "no cycle" : "n/a"}${suffix}`;
  if (visual.state === "null" || visual.state === "unmapped" || visual.value === null) return `n/a${suffix}`;
  if (metric === "fanIn") return `in ${visual.value}${suffix}`;
  if (metric === "fanOut") return `out ${visual.value}${suffix}`;
  return `${visual.value.toFixed(2)}${suffix}`;
}

/**
 * One small dot moving along a static dataflow path (safe-marker, P15-R3). It is an HTML element in
 * React Flow's edge label layer, animated by a transform keyframe list sampled from the path once
 * per path change: a compositor-only animation, with no React state per frame and no change to the
 * edge itself.
 */
function FlowMarker({ path }: { path: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sampler = document.createElementNS("http://www.w3.org/2000/svg", "path");
    sampler.setAttribute("d", path);
    const length = sampler.getTotalLength();
    if (!(length > 0)) return;
    const steps = Math.min(240, Math.max(8, Math.ceil(length / 40)));
    const frames: Keyframe[] = [];
    for (let i = 0; i <= steps; i++) {
      const p = sampler.getPointAtLength((length * i) / steps);
      frames.push({ transform: `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)` });
    }
    const animation = el.animate(frames, {
      duration: Math.min(6000, Math.max(1200, length * 2.5)),
      iterations: Infinity,
      easing: "linear",
    });
    return () => animation.cancel();
  }, [path]);
  return <div ref={ref} className="cgFlowMarker" aria-hidden="true" />;
}


/** P18-B: a control relation (calls, constructs, references, updates) on the shared route (src/shared/edgeRoute.ts). */
function ControlEdge(props: EdgeProps<DataflowEdgeData>) {
  const { d } = useRoutedPath(props, "bezier");
  // Q3 unit 3: a single JSX relation draws its props label while this canvas says they are readable (never on an aggregate: no jsxProps then).
  const labelsOn = useContext(PropsLabelsContext);
  const jsxProps = labelsOn ? props.data?.jsxProps : undefined;
  return (
    <>
      <BaseEdge id={props.id} path={d} markerEnd={props.markerEnd} style={props.style} />
      {jsxProps ? <PropsEdgeLabelView id={props.id} d={d} source={props.source} target={props.target} slot={props.data?.labelSlot} label={jsxProps} /> : null}
    </>
  );
}

/**
 * The props label of a JSX relation edge in React Flow: the lines are those of the shared module (the same text as WebGL), placed on the drawn
 * route by the shared label placement. React Flow draws it as an HTML box, so its size is measured from the box itself (WebGL measures the text
 * with canvas); until measured, a size estimated from the longest row is used. Only mounted while the labels are on.
 */
function PropsEdgeLabelView({ id, d, source, target, slot, label }: { id: string; d: string; source: string; target: string; slot: number | undefined; label: PropsEdgeLabel }) {
  const lines = label.lines.map((l) => l.text);
  const ref = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<{ w: number; h: number } | null>(null);
  const widest = lines.reduce((m, t) => Math.max(m, Array.from(t).length), 0);
  const estimate = { w: Math.ceil(18 + 6.2 * widest), h: 8 + 12 * lines.length };
  const text = lines.join("\n");
  const at = useLabelPoint(id, d, text, slot, 0, labelPairKey(source, target), measured ?? estimate, true);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // offsetWidth / offsetHeight are layout pixels: the label sits inside the zoomed layer, so they are world units, as the placement needs
    const w = el.offsetWidth, h = el.offsetHeight;
    if (w > 0 && h > 0 && (!measured || Math.abs(measured.w - w) > 0.5 || Math.abs(measured.h - h) > 0.5)) setMeasured({ w, h });
  }, [text, measured]);
  return (
    <EdgeLabelRenderer>
      {at?.leader ? (
        // the short line joining a label that sits next to its route to the route (the same line, width and colour as WebGL's leader); world units, so it scales with the zoom
        <svg className="cgPropsLeader" data-testid="jsx-props-leader" width={1} height={1} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", pointerEvents: "none", zIndex: 7000 }}>
          <line x1={at.leader.ax} y1={at.leader.ay} x2={at.leader.bx} y2={at.leader.by} stroke="rgba(56,189,248,0.8)" strokeWidth={1.5} />
          <circle cx={at.leader.ax} cy={at.leader.ay} r={2} fill="rgba(56,189,248,0.8)" />
        </svg>
      ) : null}
      <div
        ref={ref}
        className="cgEdgeLabel cgPropsLabel"
        data-testid="jsx-props-label"
        data-edge-id={id}
        style={{ transform: `translate(-50%, -50%) translate(${at?.x ?? 0}px, ${at?.y ?? 0}px)`, visibility: at ? "visible" : "hidden", zIndex: 7001 }}
      >
        {text}
      </div>
    </EdgeLabelRenderer>
  );
}

function DataflowEdge(props: EdgeProps<DataflowEdgeData>) {
  const { id, markerEnd, style, data } = props;
  // P18-B: the shared route: ports, member-row stubs, and lanes spread ALONG the border as in WebGL (P17-G.1a).
  // Until P18-B React Flow shifted every lane vertically, also at top / bottom handles (P18-A R-10).
  const { d: edgePath } = useRoutedPath(props, "smoothstep");
  // P18-D: the badge or label on the drawn route; a badge is sized by "<kind> ×<count>", a label by its text
  const agg = data?.aggregate;
  const at = useLabelPoint(id, edgePath, agg ? `${agg.kind} ×${agg.members.length}` : data?.label ?? null, data?.labelSlot, agg?.members.length ?? 1, labelPairKey(props.source, props.target));
  const labelX = at?.x ?? 0, labelY = at?.y ?? 0;

  return (
    <>
      <BaseEdge id={id} path={edgePath} markerEnd={markerEnd} style={style} />
      {data?.marker ? (
        <EdgeLabelRenderer>
          <FlowMarker path={edgePath} />
        </EdgeLabelRenderer>
      ) : null}
      {data?.aggregate ? (
        <AggregateBadge data={data.aggregate} x={labelX} y={labelY} />
      ) : data?.label ? (
        <EdgeLabelRenderer>
          <div
            className="cgEdgeLabel"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              opacity: data.muted ? 0.28 : data.collapsedBridge ? 0.55 : 1,
              borderColor: data.highlighted ? "rgba(56,189,248,0.75)" : undefined,
              zIndex: 7001,
            }}
          >
            {data.label}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

const edgeTypes = { dataflow: DataflowEdge, aggregate: AggregateEdge, control: ControlEdge };

const LOW_DETAIL_EDGES_CLASS = "canvasFlow--lowDetailEdges";

/**
 * Toggles the low-detail edge class from React Flow's own zoom. It subscribes to the
 * store directly, so panning and zooming never set React state.
 */
function LowDetailEdges({
  containerRef,
  suspended,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  suspended: boolean;
}) {
  const store = useStoreApi();
  // Survives the pause for export, so the hysteresis goes on from the mode the view had.
  const modeRef = useRef<ReturnType<typeof createLowDetailMode> | null>(null);
  modeRef.current ??= createLowDetailMode();

  useEffect(() => {
    const container = containerRef.current;
    const mode = modeRef.current;
    // Export copies computed styles, so it must see the original strokes.
    if (!container || !mode || suspended) return;

    // Put back the mode from before the pause, then follow the zoom from there.
    if (mode.low) container.classList.add(LOW_DETAIL_EDGES_CLASS);
    const apply = (zoom: number) => {
      const next = mode.update(zoom);
      if (next === null) return;
      container.classList.toggle(LOW_DETAIL_EDGES_CLASS, next);
    };

    apply(store.getState().transform[2]);
    const unsubscribe = store.subscribe((state) => apply(state.transform[2]));
    return () => {
      unsubscribe();
      container.classList.remove(LOW_DETAIL_EDGES_CLASS);
    };
  }, [containerRef, store, suspended]);

  return null;
}

/**
 * P17-A: reports React Flow's zoom to the shared Semantic Zoom controller. Like LowDetailEdges it subscribes to
 * the store directly, so zooming never sets React state. The controller ignores reports until CanvasPane has
 * attached React Flow after its first real camera.
 */
function SemanticZoomReporter({
  semanticZoom,
  restoringRef,
  labelScaling,
  labelParams,
  independentCards,
  onPropsLabels,
}: {
  semanticZoom: SemanticZoom;
  restoringRef: MutableRefObject<Viewport | null>;
  /** Q3 unit 3: told when the JSX props labels become readable or not (the shared rule propsLabelVisible; React state only at the threshold). */
  onPropsLabels?: (on: boolean) => void;
  /** Density policy: file/folder names are enlarged on screen (CSS variable on the canvas, no React state). */
  labelScaling: boolean;
  labelParams: DensityParams;
  /** D2: a shown Symbol is drawn by what it is at every layer (cardLevelOf): its own name step and secondary-line rule, apart from the group headers'. */
  independentCards?: boolean;
}) {
  const store = useStoreApi();
  // A layout effect: its cleanup runs before React Flow's own passive cleanup resets the store transform to
  // zoom 1 on unmount, which would otherwise be reported as a real zoom while switching away.
  useLayoutEffect(() => {
    let live = true;
    let last = store.getState().transform[2];
    // React Flow draws names in the DOM: CSS scales the name and clips/ellipsizes it inside the card (capped per level).
    // the props label's text size, read like WebGL does (a .cgEdgeLabel inside the same design root), once
    let nominalPx: number | null = null;
    const prevSteps = new Map<string, number>();
    let propsOn = false;
    const readNominalPx = (root: HTMLElement) => {
      const probe = document.createElement("div");
      probe.className = "cgEdgeLabel";
      probe.style.visibility = "hidden";
      probe.textContent = "a <- 1";
      root.appendChild(probe);
      const px = nominalFontPx(getComputedStyle(probe).font);
      probe.remove();
      return px;
    };
    const applyLabelScale = (zoom: number) => {
      const el = store.getState().domNode as HTMLElement | null;
      if (!el) return;
      const applied = semanticZoom.applied;
      if (onPropsLabels) {
        nominalPx ??= readNominalPx(el);
        const on = propsLabelVisible({ layer: applied, policyOn: labelScaling, exporting: false, zoom, nominalPx, targetPx: labelParams.scaleTargetPx });
        if (on !== propsOn) { propsOn = on; onPropsLabels(on); }
      }
      // Adaptive (roundUp): the step is kept while the wanted size stays near a boundary (no flicker), the name is drawn one weight heavier while it stays small on screen,
      // and the icon follows the name step. Other policies: labelStepOf as before.
      const optical = labelScaling && Boolean((labelParams as LabelParams).roundUp);
      const stepOf = (lod: SemanticLod | null) => {
        const key = String(lod);
        const s = optical ? labelStepStable(labelParams as LabelParams, lod, zoom, prevSteps.get(key) ?? null) : labelStepOf(labelParams as LabelParams, lod, zoom);
        prevSteps.set(key, s);
        return s;
      };
      const step = labelScaling ? stepOf(applied) : 1;
      const markOptical = (t: HTMLElement, cardLod: SemanticLod | null, cardStep: number) => {
        if (!optical) { delete t.dataset.optical; delete t.dataset.nameBold; t.style.removeProperty("--cg-icon-scale"); return; }
        t.dataset.optical = "on";
        const symbolicCard = cardLod === "symbol" || cardLod === "detail";
        if (symbolicCard && opticalWeightAdd(labelParams.nominalLabelPx[cardLod] * zoom * cardStep) > 0) t.dataset.nameBold = "on"; else delete t.dataset.nameBold;
        t.style.setProperty("--cg-icon-scale", String(symbolicCard ? opticalIconScale(cardStep) : 1));
      };
      markOptical(el, applied, step);
      el.style.setProperty("--cg-label-scale", String(step));
      if (step > 1) el.dataset.labelScale = "on"; else delete el.dataset.labelScale;
      // Symbol/Detail: the secondary line (caption, signature) is never scaled; it is left out when small.
      const symbolic = applied === "symbol" || applied === "detail";
      if (labelScaling && symbolic && !secondaryVisible(zoom, 1, labelParams)) el.dataset.secondaryOff = "on"; else delete el.dataset.secondaryOff;
      if (independentCards) {
        // the centred label of a hidden-content group grows as the view zooms out so its name stays about 12 px on screen (capped at 3x and, per group, by --cg-center-fit)
        const centre = Math.min(3, Math.max(1, 12 / (14 * Math.max(zoom, 0.05))));
        for (const t of [el, el.closest<HTMLElement>(".canvasFlow")]) t?.style.setProperty("--cg-center-scale", String(centre));
        const cardLod = cardLevelOf(applied, true);
        const cardStep = labelScaling ? stepOf(cardLod) : 1;
        const off = labelScaling && (cardLod === "symbol" || cardLod === "detail") && !secondaryVisible(zoom, 1, labelParams);
        // the CSS rules sit on .canvasFlow, the React Flow element may be inside it: set both
        for (const t of [el, el.closest<HTMLElement>(".canvasFlow")]) {
          if (!t) continue;
          t.style.setProperty("--cg-card-label-scale", String(cardStep));
          markOptical(t, cardLod, cardStep);
          if (cardStep > 1) t.dataset.cardLabelScale = "on"; else delete t.dataset.cardLabelScale;
          if (off) t.dataset.cardSecondaryOff = "on"; else delete t.dataset.cardSecondaryOff;
        }
      }
    };
    applyLabelScale(last);
    const unsubscribeApplied = semanticZoom.subscribe(() => applyLabelScale(store.getState().transform[2]));
    const unsubscribe = store.subscribe((state) => {
      const zoom = state.transform[2];
      if (live && zoom !== last) applyLabelScale(zoom);
      if (!live || zoom === last) return;
      last = zoom;
      // A restored camera is pending (see KeepRestoredCamera): React Flow's late initial fit is not a real camera.
      if (restoringRef.current) return;
      semanticZoom.updateZoom("reactflow", zoom);
    });
    return () => {
      live = false;
      unsubscribe();
      unsubscribeApplied();
      if (propsOn) onPropsLabels?.(false);
      const el = store.getState().domNode as HTMLElement | null;
      if (el) { el.style.removeProperty("--cg-label-scale"); delete el.dataset.labelScale; delete el.dataset.secondaryOff; for (const t of [el, el.closest<HTMLElement>(".canvasFlow")]) { if (!t) continue; t.style.removeProperty("--cg-card-label-scale"); delete t.dataset.cardLabelScale; delete t.dataset.cardSecondaryOff; } }
    };
  }, [independentCards, labelParams, labelScaling, onPropsLabels, restoringRef, semanticZoom, store]);
  return null;
}

/**
 * React Flow calls onInit from a timeout, and its `fitView` prop fits once the nodes are measured, so either can
 * come first. When CanvasPane restores a camera in onInit (renderer switch, WebGL context-loss fallback), a late
 * initial fit replaced it (observed 1 in 6 fallbacks). `armRef` lets onInit hand over that camera: if the initial
 * fit has already run there is nothing to guard; otherwise the camera is applied again right after the fit.
 */
function KeepRestoredCamera({
  armRef,
  restoringRef,
}: {
  armRef: MutableRefObject<((viewport: Viewport) => void) | null>;
  restoringRef: MutableRefObject<Viewport | null>;
}) {
  const store = useStoreApi();
  const flow = useReactFlow();
  useLayoutEffect(() => {
    let timer = 0;
    const clear = () => {
      window.clearTimeout(timer);
      restoringRef.current = null;
    };
    armRef.current = (viewport) => {
      if (store.getState().fitViewOnInitDone) return;
      restoringRef.current = viewport;
      // Safety: an initial fit that never comes (no measurable nodes) must not hold zoom reports back.
      timer = window.setTimeout(clear, 3000);
    };
    const unsubscribe = store.subscribe((state, previous) => {
      const viewport = restoringRef.current;
      if (!viewport || !state.fitViewOnInitDone || previous.fitViewOnInitDone) return;
      void flow.setViewport(viewport);
      clear();
      // Profile-only: how often the late initial fit was undone.
      if (pipelineEnabled && window.__CODEGRAPH_WEBVIEW_DEBUG__) {
        const debugStore = window.__CODEGRAPH_WEBVIEW_DEBUG__;
        debugStore.restoredAfterFit = (debugStore.restoredAfterFit ?? 0) + 1;
      }
    });
    return () => {
      unsubscribe();
      clear();
      armRef.current = null;
    };
  }, [armRef, flow, restoringRef, store]);
  return null;
}


/** Maps relations to what is drawn. Depends only on the graph and the collapse state. */

function toReactFlowEdges(
  visibleEdges: DrawnEdge[],
  selectedNodeIds?: string[],
  highlightedEdgeId?: string | null,
  previewEdgeId?: string | null,
  selectedAggregateId?: string | null,
  nodeNameById?: Map<string, string>,
  onSelectAggregate?: (selection: AggregateSelection) => void,
  focus?: FocusNeighborhood | null,
  motionPolicy: DataflowMotionPolicy = DEFAULT_DATAFLOW_MOTION_POLICY,
  /** P17-D.1: relations focused one by one; their edges are drawn stronger than other focus relations. */
  explicitEdgeIds?: ReadonlySet<string>,
  /** P18-B: the layout y of an end (node + handle), to order ports so lines leave in the order of their targets. */
  endY?: (nodeId: string, handleId: string) => number,
  /** P18-B: cards with member rows (a class's own relations, dataflow included, attach at its header). */
  cardHasRows?: (nodeId: string) => boolean,
  /** Q3 unit 2b: the props label of a JSX relation (relation id to label); drawn by the WebGL scene only. */
  propsLabels?: ReadonlyMap<string, PropsEdgeLabel>,
): Array<Edge<DataflowEdgeData>> {
  const selectedNodeIdSet = new Set(selectedNodeIds ?? []);
  const nameOf = (id: string) => {
    const name = nodeNameById?.get(id);
    if (name) return name;
    return id.replace(/:\d+$/, "").split("/").pop() ?? id;
  };

  const dataflowCountByPair = new Map<string, number>();
  for (const e of visibleEdges) {
    if (e.kind !== "dataflow") continue;
    const key = `${e.source}=>${e.target}`;
    dataflowCountByPair.set(key, (dataflowCountByPair.get(key) ?? 0) + 1);
  }
  const dataflowSeenByPair = new Map<string, number>();

  // ---------- P18-B semantic anchors: handles, ports and same-card relations (shared by both renderers) ----------
  // Same-card relations (member -> member, member -> own class, class -> own member) end on the card's RIGHT side,
  // through the right-side target handles, and are drawn as a bracket beside the card.
  const ends = visibleEdges.map((e) => {
    const isDataflow = e.kind === "dataflow";
    const sameCard = e.source === e.target;
    // A class card's top / bottom dataflow handles lie above / below its member rows; its own dataflow uses the
    // header ports instead (the class's own relations attach at its header).
    const classOwnSource = cardHasRows?.(e.source) ?? false;
    const classOwnTarget = cardHasRows?.(e.target) ?? false;
    const sourceHandle = e.sourceHandleId ?? (sameCard || !isDataflow || classOwnSource ? "out-control" : "out-dataflow");
    const targetHandle = sameCard
      ? (e.targetHandleId?.startsWith("in-child-") ? sameCardMemberTarget(e.targetHandleId.slice("in-child-".length)) : SAME_CARD_CLASS_TARGET)
      : (e.targetHandleId ?? (isDataflow && !classOwnTarget ? "in-dataflow" : "in-control"));
    return { sameCard, sourceHandle, targetHandle };
  });
  // A port segment: one side of one member row, or one side of a card / group header. Top / bottom (dataflow)
  // handles keep their lanes; module handles stay single points.
  const portSide = (h: string): string | null => {
    const m = h.match(/^(in|out)-child-(right-)?(.+)$/);
    if (m) {return `row:${m[3]}:${m[1] === "out" || m[2] ? "right" : "left"}`;}
    if (h === "out-control" || h === SAME_CARD_CLASS_TARGET) {return "card:right";}
    if (h === "in-control") {return "card:left";}
    return null;
  };
  const yOf = (node: string, handle: string) => (endY ? endY(node, handle) : 0);
  const segments = new Map<string, Array<{ i: number; end: "s" | "t"; key: number; id: string }>>();
  visibleEdges.forEach((e, i) => {
    const { sourceHandle, targetHandle } = ends[i];
    for (const [end, node, handle, otherNode, otherHandle] of [["s", e.source, sourceHandle, e.target, targetHandle], ["t", e.target, targetHandle, e.source, sourceHandle]] as const) {
      const side = portSide(handle);
      if (!side) {continue;}
      const k = `${node}|${side}`;
      const list = segments.get(k) ?? [];
      list.push({ i, end, key: yOf(otherNode, otherHandle), id: e.id });
      segments.set(k, list);
    }
  });
  const dy = visibleEdges.map(() => ({ s: 0, t: 0 }));
  for (const list of segments.values()) {
    list.sort((a, b) => a.key - b.key || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) || (a.end < b.end ? -1 : 1));
    list.forEach((x, k) => { dy[x.i][x.end] = portOffset(k, list.length); });
  }
  // Same-card lanes: per card, the shortest brackets innermost.
  const sameCardLane = new Map<number, number>();
  const byCard = new Map<string, number[]>();
  visibleEdges.forEach((e, i) => { if (ends[i].sameCard) {byCard.set(e.source, [...(byCard.get(e.source) ?? []), i]);} });
  for (const idx of byCard.values()) {
    const span = (i: number) => Math.abs(yOf(visibleEdges[i].source, ends[i].sourceHandle) - yOf(visibleEdges[i].target, ends[i].targetHandle));
    idx.sort((a, b) => span(a) - span(b) || (visibleEdges[a].id < visibleEdges[b].id ? -1 : 1)).forEach((i, lane) => sameCardLane.set(i, lane));
  }

  // P18-D: labelled siblings between the same node pair get different preferred points on their routes
  // (src/shared/edgeLabel.ts). Badges (aggregates) first, by kind then id, so a dataflow label that appears on focus
  // never moves a badge; dataflow labels take the next slots.
  const labelSlot = new Map<number, number>();
  {
    const byPair = new Map<string, number[]>();
    visibleEdges.forEach((e, i) => { if (e.aggregated || e.kind === "dataflow") {const k = labelPairKey(e.source, e.target); byPair.set(k, [...(byPair.get(k) ?? []), i]);} });
    for (const idx of byPair.values()) {
      idx.sort((a, b) => Number(!visibleEdges[a].aggregated) - Number(!visibleEdges[b].aggregated) || (visibleEdges[a].kind < visibleEdges[b].kind ? -1 : visibleEdges[a].kind > visibleEdges[b].kind ? 1 : 0) || (visibleEdges[a].id < visibleEdges[b].id ? -1 : 1)).forEach((i, slot) => labelSlot.set(i, slot));
    }
  }

  return visibleEdges.map((e, edgeIndex) => {
    const label = e.label ?? e.kind;
    const isDataflow = e.kind === "dataflow";
    const focusedMember = highlightedEdgeId
      ? e.members.find((member) => member.id === highlightedEdgeId)
      : undefined;

    const isSelectedFlow = Boolean(
      selectedNodeIdSet.size > 0 &&
        e.members.some(
          (member) =>
            selectedNodeIdSet.has(member.source) || selectedNodeIdSet.has(member.target),
        ),
    );
    const isFocusedFlow = Boolean(focusedMember);
    const isPreviewed = isPreviewedRelation(e.members, previewEdgeId, e.id);
    const isCollapsedBridge = Boolean(e.collapsedBridge);
    const showDataflowLabel = Boolean(
      isFocusedFlow || (selectedNodeIdSet.size > 0 && isSelectedFlow),
    );
    // P18-E: any drawn edge (single or aggregated) can be the selected relation
    const isSelectedAggregate = e.id === selectedAggregateId;
    // Style only: the edge, its members and its count stay as they are.
    const focusState = classifyFocusEdge(e.members, focus ?? null);
    // P18-E follow-up: while a Focus is active it decides (a focused file group selects the group id, not the symbols
    // its dataflow members start at, so the selection rule muted relations the Focus counts as related).
    const muted = isDataflowMuted({
      isDataflow,
      highlighted: Boolean(highlightedEdgeId),
      isHighlightedFlow: isFocusedFlow,
      focus: focusState,
      anySelected: selectedNodeIdSet.size > 0,
      isSelectedFlow,
    });
    const focusContext = Boolean(focusState && !focusState.related);
    const explicitFocus = Boolean(explicitEdgeIds?.size && e.members.some((m) => explicitEdgeIds.has(m.id)));
    const aggregate: AggregateEdgeData | undefined =
      e.aggregated && onSelectAggregate
        ? {
            id: e.id,
            kind: e.kind,
            architecture: e.architecture,
            kindLabel: e.kindLabel,
            source: e.source,
            target: e.target,
            members: e.members,
            sourceName: nameOf(e.source),
            targetName: nameOf(e.target),
            selected: isSelectedAggregate,
            muted,
            focusRelatedIds: focusState?.relatedIds,
            // While expanded, all members have the same label.
            focusedLabel:
              focusedMember?.label ??
              (isDataflow && !isCollapsedBridge && showDataflowLabel ? e.label : undefined),
            onSelect: onSelectAggregate,
          }
        : undefined;

    const motion = {
      policy: motionPolicy,
      isDataflow,
      muted,
      collapsedBridge: isCollapsedBridge,
      focusContext,
      // A relation highlighted on purpose (Inspector Param Flow, an aggregate member, the
      // trace's current flow), not a node selection.
      explicitlyHighlighted: isFocusedFlow,
    };

    // Q3 unit 2b: a single, not aggregated JSX relation carries its props label.
    const jsxProps = propsLabelForDrawnEdge({ aggregated: e.aggregated, isDataflow, memberIds: e.members.map((m) => m.id) }, propsLabels);

    let lane = 0;
    if (isDataflow) {
      const key = `${e.source}=>${e.target}`;
      const seen = dataflowSeenByPair.get(key) ?? 0;
      const total = dataflowCountByPair.get(key) ?? 1;
      dataflowSeenByPair.set(key, seen + 1);
      if (total % 2 === 1) {
        lane = seen - Math.floor(total / 2);
      } else {
        // even count: avoid lane 0 so parallel edges don't sit on top of each other
        const half = total / 2;
        lane = seen < half ? seen - half : seen - half + 1;
      }
    }

    return {
      id: e.id,
      source: e.source,
      target: e.target,
      className: explicitFocus || isPreviewed || (!isDataflow && isFocusedFlow)
        ? "cgFocus--related cgFocus--explicit"
        : focusState
          ? focusState.related
            ? "cgFocus--related"
            : "cgFocus--context"
          : undefined,
      type: isDataflow ? "dataflow" : aggregate ? "aggregate" : "control",
      zIndex: isDataflow ? 3000 : isCollapsedBridge ? 1200 : 1,
      sourceHandle: ends[edgeIndex].sourceHandle,
      targetHandle: ends[edgeIndex].targetHandle,
      markerEnd: isDataflow
        ? {
            type: MarkerType.ArrowClosed,
            width: 18,
            height: 18,
            color: isPreviewed ? RELATION_PREVIEW_STYLE.stroke : isFocusedFlow || isSelectedFlow || explicitFocus ? "#38bdf8" : "#60a5fa",
          }
        : { type: MarkerType.ArrowClosed, width: 18, height: 18, ...(isPreviewed ? { color: RELATION_PREVIEW_STYLE.stroke } : {}) },
      style: isPreviewed ? { ...RELATION_PREVIEW_STYLE, ...(isDataflow ? { strokeDasharray: "8 6" } : isCollapsedBridge ? { strokeDasharray: "6 6" } : {}) } : isDataflow
        ? {
            stroke: isFocusedFlow || isSelectedFlow || explicitFocus ? "#38bdf8" : "#60a5fa",
            strokeWidth: explicitFocus ? 3.4 : isFocusedFlow || isSelectedFlow || isSelectedAggregate ? 2.8 : 1.8,
            strokeDasharray: "8 6",
            opacity: isSelectedAggregate || explicitFocus ? 0.92 : muted ? 0.16 : isCollapsedBridge ? 0.26 : 0.92,
          }
        : explicitFocus || isFocusedFlow
          ? {
              // P17-D.1/E: a relation focused on its own reads stronger than the other focus relations by width only:
              // it keeps its kind's colour, dash and arrow (blue is dataflow's colour, so a control edge stays grey).
              ...(isCollapsedBridge ? { stroke: "rgba(226, 232, 240, 0.58)" } : {}),
              strokeWidth: 2.6,
              ...(isCollapsedBridge ? { strokeDasharray: "6 6" } : {}),
              opacity: 1,
            }
          : isCollapsedBridge
            ? {
                stroke: "rgba(226, 232, 240, 0.58)",
                strokeWidth: isSelectedAggregate ? 2.6 : 1.7,
                strokeDasharray: "6 6",
                opacity: isSelectedAggregate ? 0.92 : 0.28,
              }
            : isSelectedAggregate
              ? { strokeWidth: 2.6, opacity: 1 } // P18-E: the selected relation reads stronger by width only (keeps its kind)
              : undefined,
      animated: shouldAnimateDataflow(motion),
      data: {
        // P18-B anchors (both renderers): port offsets, member-row ends, same-card bracket lane.
        sourceDy: dy[edgeIndex].s || undefined,
        targetDy: dy[edgeIndex].t || undefined,
        sourceMember: !ends[edgeIndex].sameCard && isMemberHandle(ends[edgeIndex].sourceHandle) ? true : undefined,
        targetMember: !ends[edgeIndex].sameCard && isMemberHandle(ends[edgeIndex].targetHandle) ? true : undefined,
        sameCardLane: sameCardLane.get(edgeIndex),
        labelSlot: labelSlot.get(edgeIndex),
        ...(isDataflow
          ? {
              label: showDataflowLabel ? label : undefined,
              highlighted: isFocusedFlow || isSelectedFlow,
              muted,
              lane,
              collapsedBridge: isCollapsedBridge,
              aggregate,
              marker: shouldShowFlowMarker(motion) || undefined,
            }
          : aggregate
            ? { aggregate, collapsedBridge: isCollapsedBridge }
            : {}),
        ...(jsxProps ? { jsxProps } : {}),
      },
      label: undefined, // keep non-dataflow labels hidden to prevent clutter
    };
  });
}

function matchesChipFilter(node: GraphNode, chip: ChipKey): boolean {
  if (chip === "all") return true;
  if (node.kind === "file") return true;
  if (chip === "files") return true;
  if (chip === "functions") return node.kind === "function" || node.kind === "method";
  if (chip === "classes") return node.kind === "class";
  if (chip === "interfaces") return node.kind === "interface";
  if (chip === "variables") return node.kind === "external";
  return true;
}

function matchesAnyChipFilter(node: GraphNode, chips: ChipKey[]): boolean {
  if (chips.length === 0 || chips.includes("all")) {
    return true;
  }

  return chips.some((chip) => matchesChipFilter(node, chip));
}

function filterGraph(
  graph: GraphPayload | undefined,
  chips: ChipKey[],
): GraphPayload | undefined {
  if (!graph) return undefined;

  const matched = graph.nodes.filter((n) => matchesAnyChipFilter(n, chips));
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const nodeMap = new Map(matched.map((n) => [n.id, n]));

  for (const node of matched) {
    let parentId = node.parentId;
    while (parentId) {
      const parent = byId.get(parentId);
      if (!parent) break;
      nodeMap.set(parent.id, parent);
      parentId = parent.parentId;
    }
  }

  const nodes = [...nodeMap.values()];

  const idSet = new Set(nodes.map((n) => n.id));
  const edges = graph.edges.filter(
    (e) => idSet.has(e.source) && idSet.has(e.target),
  );

  return { nodes, edges };
}

function getSearchHitIds(
  graph: GraphPayload | undefined,
  searchQuery: string,
): Set<string> {
  const ids = new Set<string>();
  if (!graph) return ids;

  const q = searchQuery.trim().toLowerCase();
  if (!q) return ids;

  const matchedFiles = new Set<string>();
  const parentIdByNodeId = new Map(
    graph.nodes
      .filter((n) => n.parentId)
      .map((n) => [n.id, n.parentId as string]),
  );
  for (const n of graph.nodes) {
    const fileText = `${n.file} ${shortFile(n.file)}`.toLowerCase();
    if (fileText.includes(q)) matchedFiles.add(n.file);
  }

  for (const n of graph.nodes) {
    if (n.kind === "file") continue;
    const text = `${n.name} ${n.kind} ${n.file} ${n.signature ?? ""}`.toLowerCase();
    if (text.includes(q) || matchedFiles.has(n.file)) {
      ids.add(n.id);
      let parentId = parentIdByNodeId.get(n.id);
      while (parentId) {
        ids.add(parentId);
        parentId = parentIdByNodeId.get(parentId);
      }
    }
  }

  return ids;
}

/**
 * Core change:
 * - file nodes are NOT rendered as normal nodes.
 * - we synthesize a fileGroup parent per file path, then place all nodes under it
 *   via parentNode + extent:"parent".
 */
function toReactFlowNodes(
  graph?: GraphPayload,
  searchHitIds?: Set<string>,
  diagnostics?: CodeDiagnostic[],
  highlightedNodeIds?: Set<string>,
  selectedNodeIds?: string[],
  collapsedFilePaths?: Set<string>,
  collapsingFilePaths?: Set<string>,
  expandingFilePaths?: Set<string>,
  collapsedFolderPaths?: Set<string>,
  collapsingFolderPaths?: Set<string>,
  expandingFolderPaths?: Set<string>,
  workspaceRoot?: string | null,
  traceActiveNodeId?: string | null,
  runtimeActiveNodeId?: string | null,
  focusPulseRequests?: Array<{
    nodeId: string;
    visibleNodeId: string;
    token: number;
  }>,
  onSelectChildNode?: (
    nodeId: string,
    visibleNodeId: string,
    options?: { toggle?: boolean; focusOffsetY?: number },
  ) => void,
  onOpenChildNode?: (nodeId: string) => void,
  onSelectFileGroup?: (nodeId: string, event?: GroupClickEvent) => void,
  onSelectFolderGroup?: (nodeId: string, event?: GroupClickEvent) => void,
  onToggleFileGroup?: (filePath: string, event?: GroupClickEvent) => void,
  onToggleFolderGroup?: (folderPath: string, event?: GroupClickEvent) => void,
  /** P17-G.1b: the session's layout profile (null: the earlier fixed-width layout). */
  layoutProfile?: LayoutProfile | null,
): Array<Node<CanvasNodeData>> {
  if (!graph) return [];
  const folderChainCache = new Map<string, string[]>();
  const getCachedFolderChain = (folderPath: string) => {
    const cached = folderChainCache.get(folderPath);
    if (cached) return cached;
    const chain = getFolderPathChain(folderPath, workspaceRoot);
    folderChainCache.set(folderPath, chain);
    return chain;
  };
  const orderedFocusPulseRequests = [...(focusPulseRequests ?? [])].reverse();
  const focusPulseRequestByVisibleNodeId = new Map(
    orderedFocusPulseRequests.map((request) => [request.visibleNodeId, request] as const),
  );
  const focusPulseRequestByNodeId = new Map(
    orderedFocusPulseRequests.map((request) => [request.nodeId, request] as const),
  );
  const existingNodeIds = new Set(graph.nodes.map((n) => n.id));
  const selectedNodeIdSet = new Set(selectedNodeIds ?? []);
  const collapsedFiles = collapsedFilePaths ?? new Set<string>();
  const collapsingFiles = collapsingFilePaths ?? new Set<string>();
  const expandingFiles = expandingFilePaths ?? new Set<string>();
  const collapsedFolders = collapsedFolderPaths ?? new Set<string>();
  const collapsingFolders = collapsingFolderPaths ?? new Set<string>();
  const expandingFolders = expandingFolderPaths ?? new Set<string>();

  // Reuse existing file-node ids if analyzer already created them.
  const fileNodeByPath = new Map<string, GraphNode>();
  for (const n of graph.nodes) {
    if (n.kind === "file") fileNodeByPath.set(n.file, n);
  }

  const childItemsByParentId = new Map<string, GraphNode[]>();
  for (const n of graph.nodes) {
    if (!n.parentId) continue;
    if (!existingNodeIds.has(n.parentId)) continue;
    if (!childItemsByParentId.has(n.parentId)) childItemsByParentId.set(n.parentId, []);
    childItemsByParentId.get(n.parentId)!.push(n);
  }

  const diagnosticSummaryByNode = buildDiagnosticSummaryByNode(graph, diagnostics);

  // P17-E: the geometry comes from the shared canvas layout (moved unchanged from here, see canvasLayout.ts);
  // this function adds node data, selection and transition states.
  countProfile("layoutCalls");
  const layout = computeCanvasLayout(graph, collapsedFiles, collapsedFolders, workspaceRoot, layoutProfile);
  const { pad, headerH, folderPad, folderHeaderH } = CANVAS_LAYOUT;

  const hasSelectedDescendant = (children: GraphNode[]) =>
    children.some((child) => {
      const childItems = childItemsByParentId.get(child.id) ?? [];
      return (
        selectedNodeIdSet.has(child.id) ||
        traceActiveNodeId === child.id ||
        runtimeActiveNodeId === child.id ||
        childItems.some(
          (grandchild) =>
            selectedNodeIdSet.has(grandchild.id) ||
            traceActiveNodeId === grandchild.id ||
            runtimeActiveNodeId === grandchild.id,
        )
      );
    });

  const groupsWithSelection = layout.groups.map((group) => {
    const fileKey = normalizePath(group.file);
    const transitionState: CodeNodeData["transitionState"] = collapsingFiles.has(fileKey)
      ? "collapsing"
      : expandingFiles.has(fileKey)
        ? "expanding"
        : undefined;
    return { ...group, transitionState, hasSelectedDescendant: hasSelectedDescendant(group.children) };
  });
  const groupWithSelectionByFile = new Map(groupsWithSelection.map((group) => [group.file, group]));

  const folderLayoutStateByPath = new Map<
    string,
    FolderLayout & {
      directFileGroups: typeof groupsWithSelection;
      transitionState?: FolderGroupData["transitionState"];
      hasSelectedDescendant: boolean;
      hasSelectedGroup: boolean;
    }
  >();
  // Deepest first, so a folder reads its sub-folders' states.
  const sortedFolderPaths = [...layout.folders.keys()].sort((a, b) => {
    const depthDiff = getCachedFolderChain(b).length - getCachedFolderChain(a).length;
    if (depthDiff !== 0) return depthDiff;
    return a.localeCompare(b);
  });
  for (const folderPath of sortedFolderPaths) {
    const folder = layout.folders.get(folderPath)!;
    const directFileGroups = folder.directFiles
      .map((file) => groupWithSelectionByFile.get(file))
      .filter((group): group is (typeof groupsWithSelection)[number] => Boolean(group));
    const transitionState: FolderGroupData["transitionState"] = collapsingFolders.has(folderPath)
      ? "collapsing"
      : expandingFolders.has(folderPath)
        ? "expanding"
        : undefined;
    const hasNestedSelection =
      directFileGroups.some((group) => group.hasSelectedDescendant) ||
      folder.childFolderPaths.some(
        (childFolderPath) =>
          folderLayoutStateByPath.get(childFolderPath)?.hasSelectedDescendant ?? false,
      );
    // P17-D: a selected file or folder group inside this folder. Shown on the folder only while it is collapsed
    // (it then stands for the selected group, e.g. at the Folder level); open folders keep the existing highlight.
    const hasSelectedGroup =
      directFileGroups.some((group) => selectedNodeIdSet.has(fileNodeByPath.get(group.file)?.id ?? `file:${group.file}`)) ||
      folder.childFolderPaths.some(
        (childFolderPath) =>
          selectedNodeIdSet.has(`folder:${childFolderPath}`) ||
          (folderLayoutStateByPath.get(childFolderPath)?.hasSelectedGroup ?? false),
      );
    folderLayoutStateByPath.set(folderPath, {
      ...folder,
      directFileGroups,
      transitionState,
      hasSelectedDescendant: hasNestedSelection,
      hasSelectedGroup,
    });
  }

  const reactFlowNodes: Array<Node<CanvasNodeData>> = [];

  const appendCodeNodesForFileGroup = (
    group: (typeof groupsWithSelection)[number],
    parentId: string,
  ) => {
    if (group.collapsed) return;

    for (let i = 0; i < group.children.length; i++) {
      const n = group.children[i];
      const childItems = childItemsByParentId.get(n.id) ?? [];
      const sk = getInterfaceSubkind(n);
      const kindLabel = String(n.kind) === "interface" && sk ? sk : n.kind;
      const baseSubtitle = formatNodeSubtitle(kindLabel, n.file, n.range.start.line);
      // Q5: the decorators written on a class go after its location in the caption: the caption policy (hidden at the low zoom steps) is theirs too, and the card is sized from the caption without them
      const decorated = decoratorCaption(n);
      const subtitle = decorated ? `${baseSubtitle} · ${decorated}` : baseSubtitle;
      const pos = group.positions.get(n.id) ?? {
        x: pad,
        y: headerH + pad + i * group.childRowH,
      };
      const hasSelectedChild = childItems.some((child) => selectedNodeIdSet.has(child.id));
      const hasTraceActiveChild = childItems.some((child) => child.id === traceActiveNodeId);
      const hasRuntimeActiveChild = childItems.some((child) => child.id === runtimeActiveNodeId);
      const visiblePulseRequest = focusPulseRequestByVisibleNodeId.get(n.id);

      const data: CodeNodeData = {
        ...(diagnosticSummaryByNode.get(n.id) ?? {}),
        title: nodeTitle(n),
        subtitle,
        ...(decorated ? { sizeCaption: baseSubtitle } : {}),
        kind: n.kind,
        subkind: sk,
        transitionState: group.transitionState,
        highlighted: Boolean(highlightedNodeIds?.has(n.id)),
        searchHit: Boolean(searchHitIds?.has(n.id)),
        selected:
          selectedNodeIdSet.has(n.id) ||
          traceActiveNodeId === n.id ||
          runtimeActiveNodeId === n.id ||
          hasSelectedChild ||
          hasTraceActiveChild ||
          hasRuntimeActiveChild,
        onDoubleClick: onOpenChildNode ? () => onOpenChildNode(n.id) : undefined,
        focusPulseToken: visiblePulseRequest?.token,
        childItems: childItems.map((child) => {
          const childPulseRequest = focusPulseRequestByNodeId.get(child.id);
          return {
            id: child.id,
            kind: childKindLabel(child),
            title: childTitle(n, child),
            selected:
              selectedNodeIdSet.has(child.id) ||
              traceActiveNodeId === child.id ||
              runtimeActiveNodeId === child.id,
            focusPulseToken: childPulseRequest?.token,
            subtitle: formatNodeSubtitle(
              childKindLabel(child),
              child.file,
              child.range.start.line,
            ) + (decoratorCaption(child) ? ` · ${decoratorCaption(child)}` : ""),
            ...(diagnosticSummaryByNode.get(child.id) ?? {}),
            onClick:
              onSelectChildNode
                ? (event) =>
                    onSelectChildNode(child.id, n.id, {
                      toggle: isMultiSelectEvent(event),
                      focusOffsetY:
                        (() => {
                          const childEl = event.currentTarget;
                          const parentNodeEl = childEl.closest(".cgNode") as HTMLElement | null;
                          if (!parentNodeEl) return 0;
                          const childRect = childEl.getBoundingClientRect();
                          const parentRect = parentNodeEl.getBoundingClientRect();
                          const childCenterDelta =
                            childRect.top +
                            childRect.height / 2 -
                            (parentRect.top + parentRect.height / 2);
                          return childCenterDelta + 78;
                        })(),
                    })
                : undefined,
            onDoubleClick:
              onOpenChildNode ? () => onOpenChildNode(child.id) : undefined,
          };
        }),
        file: n.file,
      };
      const nodeHeight = childItems.length > 0 ? classCardHeight(childItems.length) : undefined;

      reactFlowNodes.push({
        id: n.id,
        position: pos,
        type: "code",
        data,
        parentNode: parentId,
        extent: "parent",
        style: {
          zIndex: 2,
          width: childItems.length > 0 ? CODE_CARD.classWidth : undefined,
          height: nodeHeight,
        },
      });
    }
  };

  const appendFileGroupNode = (
    group: (typeof groupsWithSelection)[number],
    folderId: string,
    position: Positioned,
  ) => {
    const existingFileNode = fileNodeByPath.get(group.file);
    const parentId = existingFileNode?.id ?? `file:${group.file}`;
    const groupSubtitle = formatFileGroupSubtitle(group.file, workspaceRoot);

    reactFlowNodes.push({
      id: parentId,
      type: "fileGroup",
      position,
      parentNode: folderId,
      extent: "parent",
      draggable: false,
      selectable: true,
      focusable: true,
        selected: group.hasSelectedDescendant || selectedNodeIdSet.has(parentId),
      data: {
        title: baseName(group.file),
        subtitle: groupSubtitle.subtitle,
        subtitleTitle: groupSubtitle.subtitleTitle,
        kind: "file",
        file: group.file,
        count: group.children.length,
        collapsed: group.collapsed,
        transitionState: group.transitionState,
        onSelect: onSelectFileGroup ? (event?: GroupClickEvent) => onSelectFileGroup(parentId, event) : undefined,
        onToggleCollapsed: onToggleFileGroup
          ? (event?: GroupClickEvent) => onToggleFileGroup(group.file, event)
          : undefined,
      },
      style: {
        width: group.width,
        height: group.height,
        zIndex: 1,
      },
    });

    appendCodeNodesForFileGroup(group, parentId);
  };

  const appendFolderNode = (
    folderPath: string,
    position: Positioned,
    parentFolderId?: string,
  ) => {
    const folderState = folderLayoutStateByPath.get(folderPath);
    if (!folderState) return;

    const folderId = `folder:${folderPath}`;
    const folderSubtitle = formatFolderGroupSubtitle(folderPath, workspaceRoot);

    reactFlowNodes.push({
      id: folderId,
      type: "folderGroup",
      position,
      parentNode: parentFolderId,
      extent: parentFolderId ? "parent" : undefined,
      draggable: false,
      selectable: true,
      focusable: true,
      selected:
        folderState.hasSelectedDescendant ||
        (folderState.collapsed && folderState.hasSelectedGroup) ||
        selectedNodeIdSet.has(folderId),
      data: {
        title: folderTitleForPath(folderPath, workspaceRoot),
        subtitle: folderSubtitle.subtitle,
        subtitleTitle: folderSubtitle.subtitleTitle,
        kind: "folder",
        path: folderPath,
        count: folderState.fileCount,
        collapsed: folderState.collapsed,
        transitionState: folderState.transitionState,
        onSelect: onSelectFolderGroup ? (event?: GroupClickEvent) => onSelectFolderGroup(folderId, event) : undefined,
        onToggleCollapsed: onToggleFolderGroup
          ? (event?: GroupClickEvent) => onToggleFolderGroup(folderPath, event)
          : undefined,
      },
      style: {
        width: folderState.width,
        height: folderState.height,
        zIndex: 0,
      },
    });

    if (folderState.collapsed) return;

    for (const childFolderPath of folderState.childFolderPaths) {
      appendFolderNode(
        childFolderPath,
        folderState.localFolderPositions.get(childFolderPath) ?? {
          x: folderPad,
          y: folderHeaderH + folderPad,
        },
        folderId,
      );
    }

    for (const directFileGroup of folderState.directFileGroups) {
      appendFileGroupNode(
        directFileGroup,
        folderId,
        folderState.localFilePositions.get(directFileGroup.file) ?? {
          x: folderPad,
          y: folderHeaderH + folderPad,
        },
      );
    }
  };

  for (const top of layout.topLevel) {
    appendFolderNode(top.folderPath, { x: top.x, y: top.y });
  }

  return reactFlowNodes;
}

type FocusTarget = { type: "node" | "edge"; id: string; label: string; kind?: string; /** Q1: the focused function writes JSX; whether its JSX structure is open in the Focus Detail card. */ jsx?: { open: boolean } };

/** Targets shown as chips before the rest collapse into "+N" (the bar never grows without bound). */
const FOCUS_BAR_CHIPS = 3;

/**
 * P17-D.1 Focus bar: what Edge Focus is scoped to, each target removable on its own, Clear for all (Esc too).
 * Small and quiet (theme variables, Lucide icons); the full list opens in a bounded, scrollable list.
 */
function FocusBar({ targets, paused, raised, onRemove, onToggleJsx, onClear }: {
  targets: FocusTarget[];
  paused: boolean;
  raised: boolean;
  onRemove: (target: FocusTarget) => void;
  onToggleJsx: (id: string) => void;
  onClear: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const nodes = targets.filter((t) => t.type === "node").length;
  const edgesCount = targets.length - nodes;
  const shown = expanded ? targets : targets.slice(0, FOCUS_BAR_CHIPS);
  const rest = targets.length - shown.length;
  const summary = [nodes ? `${nodes} node${nodes === 1 ? "" : "s"}` : "", edgesCount ? `${edgesCount} relation${edgesCount === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ");
  return (
    <div
      className={["cgFocusBar", "canvasOverlay", raised ? "cgFocusBar--raised" : "", paused ? "cgFocusBar--paused" : ""].join(" ").trim()}
      role="region"
      aria-label={`Edge focus: ${summary}${paused ? " (paused)" : ""}`}
      data-focus-nodes={nodes}
      data-focus-edges={edgesCount}
    >
      <span className="cgFocusBarTitle" title={paused ? "Paused while a trace, debug session, flow highlight or export is shown" : "Only relations of these targets are drawn"}>
        Focus <span className="cgFocusBarCount">{summary}</span>{paused ? <span className="cgFocusBarPaused"> · paused</span> : null}
      </span>
      <div className={["cgFocusBarChips", expanded ? "cgFocusBarChips--expanded" : ""].join(" ").trim()}>
        {shown.map((t) => (
          <span key={`${t.type}:${t.id}`} className={`cgFocusChip cgFocusChip--${t.type}`} data-focus-id={t.id} title={t.type === "edge" ? `${t.kind ?? "relation"}: ${t.label}` : t.label}>
            {t.type === "edge" ? <Spline size={12} aria-hidden="true" /> : null}
            <span className="cgFocusChipLabel">{t.label}</span>
            {t.jsx ? (
              <button type="button" className="cgFocusChipJsx" data-jsx-structure={t.jsx.open ? "open" : "closed"} aria-pressed={t.jsx.open} title={t.jsx.open ? "Hide the JSX structure in the focused card" : "Show the JSX structure in the focused card"} onClick={() => onToggleJsx(t.id)}>
                {"</>"}
              </button>
            ) : null}
            <button type="button" className="cgFocusChipRemove" aria-label={`Remove ${t.label} from focus`} onClick={() => onRemove(t)}>
              <XIcon size={12} aria-hidden="true" />
            </button>
          </span>
        ))}
        {rest > 0 ? (
          <button type="button" className="cgFocusMore" aria-expanded={false} onClick={() => setExpanded(true)} title={targets.slice(FOCUS_BAR_CHIPS).map((t) => t.label).join("\n")}>
            +{rest}
          </button>
        ) : expanded && targets.length > FOCUS_BAR_CHIPS ? (
          <button type="button" className="cgFocusMore" aria-expanded onClick={() => setExpanded(false)}>
            Less
          </button>
        ) : null}
      </div>
      <button type="button" className="cgFocusClear" onClick={onClear} title="Clear focus (Esc)" aria-label="Clear focus">
        Clear
      </button>
    </div>
  );
}

export const CanvasPane = memo(function CanvasPane({
  architectureMode = false,
  graphDebuggerMode = false,
  graphDebuggerVisual = null,
  graphDebuggerPickingEndpoint = null,
  graphDebuggerPickableNodeIds,
  graphDebuggerPickHoverId = null,
  onGraphDebuggerPickHover,
  onGraphDebuggerPickEndpoint,
  onGraphDebuggerPickRejected,
  graphDebuggerFocusRequest = null,
  onGraphDebuggerDisplayedEdges,
  onGraphDebuggerRelationSelect,
  architectureMetric = "fanIn",
  architecturePolicy = "default",
  architectureView = null,
  architectureExplorerSelection = null,
  architectureFocusRequest = null,
  onArchitectureSummary,
  profileRequestId,
  hasData,
  graph,
  loadingState,
  activeFilePath,
  activeFilter,
  searchQuery,
  searchSubmitToken = 0,
  rootTarget,
  graphDepth,
  onClearRoot,
  selectedNodeId,
  selectedNodeIds,
  onSelectNode,
  onReleaseGroupNodes,
  onClearSelection,
  onOpenNode,
  onGenerateFromActive,
  onUseSelectedFileAsRoot,
  onUseSelectedFolderAsRoot,
  analysisDiagnostics,
  highlightedNodeIds,
  highlightedEdgeId,
  previewEdgeId,
  traceActiveNodeId,
  runtimeActiveNodeId,
  runtimeFocusRequest,
  runtimeSessionActive,
  inspectorFocusRequest,
  notice,
  traceVisible,
  traceCursor,
  traceFocusEvent,
  onShowDiagnostics,
  workspaceRoot,
  onRegisterSnapshotExporter,
  selectedAggregate,
  onSelectAggregate,
  edgeSelectorRef,
  onClearAggregate,
  dataflowMotion = DEFAULT_DATAFLOW_MOTION_POLICY,
  renderer = "reactflow",
  semanticZoomEnabled = false,
  semanticPolicy = "fixed",
  adaptiveParams,
  edgeRoutingMode = "canonical",
  semanticViewMode = "auto",
  onSemanticViewStatus,
  edgeFocus,
  onEdgeFocusChange,
}: Props) {
  const rfRef = useRef<ReactFlowInstance | null>(null);
  // P17-A: one Semantic Zoom controller per canvas, kept across renderer switches and WebGL fallback.
  const semanticZoomRef = useRef<SemanticZoom | null>(null);
  semanticZoomRef.current ??= createSemanticZoom();
  const semanticZoom = semanticZoomRef.current;
  // "density" (B6, comparison baseline) and "adaptive" (B7) share the plumbing; `adaptiveOn` picks B7's rules and parameters.
  const adaptiveOn = semanticZoomEnabled && semanticPolicy === "adaptive";
  const densityOn = semanticZoomEnabled && (semanticPolicy === "density" || adaptiveOn);
  const adaptiveBase = useMemo(() => resolveAdaptiveParams(adaptiveParams), [adaptiveParams]);
  // B7: what the drawn plain cards really have room for (WebGL; React Flow has no measurement and keeps the cap).
  const [cardRoom, setCardRoom] = useState<{ p25: number; median: number } | null>(null);
  const adaptiveResolved = useMemo(() => withMeasuredRoom(adaptiveBase, cardRoom ? (adaptiveBase.roomQuantile <= 0.25 ? cardRoom.p25 : cardRoom.median) : null), [adaptiveBase, cardRoom]);
  // Read through a ref where a changing identity would re-run effects: framing (a new decideFramingLevel re-fits the camera).
  const adaptiveRef = useRef(adaptiveResolved);
  adaptiveRef.current = adaptiveResolved;
  const adaptiveOnRef = useRef(adaptiveOn);
  adaptiveOnRef.current = adaptiveOn;
  // B7 experiment: "d1" / "d2" draw every layer on the Symbol layout's geometry (visibility only); "off" is the adaptive layouts.
  const fixedGeometry = adaptiveOn ? adaptiveResolved.fixedGeometry : "off";
  const policyParams: DensityParams = adaptiveOn ? adaptiveLabelParams(adaptiveResolved) : DENSITY_PARAMS;
  const [densityIndexOf] = useState(createDensityIndexCache);
  // P17-G.1b: the session's layout profile (target aspect), taken once from the canvas when a graph is first drawn
  // and kept while exploring (Inspector, window and camera changes are viewport changes); only Re-layout replaces it.
  const [layoutProfile, setLayoutProfile] = useState<LayoutProfile | null>(null);
  // Harness only: draw the earlier fixed-width layout (comparison baseline) without the effect taking a new profile.
  const layoutBaselineRef = useRef(false);
  // React Flow camera restore guard (see KeepRestoredCamera).
  const restoredCameraArmRef = useRef<((viewport: Viewport) => void) | null>(null);
  const restoringCameraRef = useRef<Viewport | null>(null);
  // Profile-only: counts CanvasPane renders so a harness can show zooming does not render React.
  if (pipelineEnabled) {
    const debugStore = window.__CODEGRAPH_WEBVIEW_DEBUG__;
    if (debugStore) debugStore.canvasRenders = (debugStore.canvasRenders ?? 0) + 1;
  }
  const webglSnapshotRef = useRef<WebglSnapshot | null>(null);
  const webglVectorRef = useRef<WebglVector | null>(null);
  const webglProbeRef = useRef<WebglProbe | null>(null);
  const fallbackViewportRef = useRef<Viewport | null>(null);
  // P17-G.1c: why WebGL stopped (null while it runs). A fallback keeps every exploration state here and in App; only
  // the drawing moves to React Flow, the compatibility renderer, until the user retries.
  const [webglFailure, setWebglFailure] = useState<WebglFailure | null>(null);
  const webglFailed = webglFailure !== null;
  const activeWebgl = renderer === "webgl" && !webglFailed;
  /** Retry WebGL: pending until the new scene has drawn; one attempt at a time; never retried automatically. */
  const [retryState, setRetryState] = useState<"idle" | "pending">("idle");
  const retryRef = useRef<{ startedAt: number; viewport: Viewport | null } | null>(null);
  const webglErrorHandledRef = useRef(false);
  const recoveryLogRef = useRef<Array<{ event: string; reason?: string; ms?: number; at: number }>>([]);
  const failWebgl = useCallback((error: unknown, stage: WebglFailure["stage"]) => {
    const retry = retryRef.current;
    retryRef.current = null;
    setRetryState("idle");
    const failure: WebglFailure = {
      stage,
      message: describeWebglFailure(error, stage),
      retryFailed: Boolean(retry),
      at: Date.now(),
    };
    recoveryLogRef.current.push({ event: retry ? "retry-failed" : "fallback", reason: String(error).slice(0, 200), ms: retry ? Math.round(performance.now() - retry.startedAt) : undefined, at: failure.at });
    // A failing frame can report more than once before the scene unmounts: keep the first report.
    setWebglFailure((current) => current ?? failure);
  }, []);
  /** The retried scene counts as recovered once it has drawn frames with the graph in it; a failure before that
   *  (init, first frames) goes back to React Flow through failWebgl. */
  const confirmRetry = useCallback((retry: { startedAt: number }) => {
    let frames = 0;
    const tick = () => {
      if (retryRef.current !== retry) return; // failed meanwhile, or superseded
      const s = window.__cogicWebglStats;
      if (s && s.frames > 1 && (s.nodes > 0 || !hasData)) {
        retryRef.current = null;
        const ms = Math.round(performance.now() - retry.startedAt);
        recoveryLogRef.current.push({ event: "retry-ok", ms, at: Date.now() });
        pushWebviewDebugEvent("canvas.webgl.retry", { ok: true, ms });
        setRetryState("idle");
        return;
      }
      if (++frames > 600) {
        failWebgl(new Error("WebGL did not draw after a retry"), "init");
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [failWebgl, hasData]);
  /** Retry WebGL: the same graph (no new analysis), the camera React Flow shows now, every exploration state kept. */
  const retryWebgl = useCallback(() => {
    if (retryRef.current || !webglFailure) return; // one attempt at a time; repeated clicks are ignored
    retryRef.current = { startedAt: performance.now(), viewport: rfRef.current?.getViewport() ?? null };
    recoveryLogRef.current.push({ event: "retry", reason: webglFailure.stage, at: Date.now() });
    pushWebviewDebugEvent("canvas.webgl.retry", { stage: webglFailure.stage });
    setRetryState("pending");
    webglErrorHandledRef.current = false;
    setWebglFailure(null);
  }, [webglFailure]);
  const exportFlowRef = useRef<HTMLDivElement | null>(null);
  const [exportFlow, setExportFlow] = useState<{ onInit: (instance: ReactFlowInstance) => void } | null>(null);
  // Q3 unit 3: the JSX props labels of the live React Flow canvas (this canvas only; false whenever WebGL draws)
  const [propsLabelsOn, setPropsLabelsOn] = useState(false);

  useEffect(() => {
    // Choosing React Flow (or WebGL again) in settings is not a failure: no notice, no pending retry.
    webglErrorHandledRef.current = false;
    if (renderer !== "webgl") {
      setWebglFailure(null);
      retryRef.current = null;
      setRetryState("idle");
    }
  }, [renderer]);
  // P16-D: the WebGL chunk loads on demand. Until it arrives the canvas area stays empty (the graph and its
  // React state live here, not in the renderer); a failed load uses the existing fallback to React Flow.
  const [webglModule, setWebglModule] = useState<WebglModule | null>(() => loadedWebglRenderer());
  // The chunk is fetched, and one renderer warmed (context + first-frame programs), as soon as WebGL is the
  // active renderer, so both overlap the analysis. prewarmRenderer() does nothing while a scene is live; when
  // WebGL stops being active (switch or fallback) an unused warm renderer is released.
  useEffect(() => {
    if (!activeWebgl) {
      loadedWebglRenderer()?.releaseWarmRenderer();
      return;
    }
    if (webglModule) {
      webglModule.prewarmRenderer();
      return;
    }
    let cancelled = false;
    loadWebglRenderer().then(
      (mod) => {
        if (!cancelled) setWebglModule(mod);
      },
      (error: unknown) => {
        if (cancelled) return;
        pushWebviewDebugEvent("canvas.webgl.fallback", { error: String(error), stage: "chunk" });
        failWebgl(error, "chunk");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [activeWebgl, webglModule, hasData, failWebgl]);
  const PixiGraphCanvas = webglModule?.PixiGraphCanvas ?? null;
  const profileTimes = useRef({ nodesMs: 0, drawnEdgesMs: 0, edgesMs: 0 });
  const explorationViewportRef = useRef<{ x: number; y: number; zoom: number } | null>(null);
  const canvasFlowRef = useRef<HTMLDivElement | null>(null);
  const graphDebuggerPickStampRef = useRef<HTMLDivElement | null>(null);
  const graphDebuggerPickHoverRef = useRef<string | null>(null);
  const lastVisibleHasDataRef = useRef<boolean | null>(null);
  const lastRecoveryAtRef = useRef(0);
  const snapshotTimersRef = useRef<number[]>([]);
  // P17-A: export draws the complete representation; trace and runtime debug never hide information.
  // P24-B1: an export never suspends the level; it is a snapshot of the current state (QA-007/013).
  const semanticSuspension = traceVisible ? "trace" : runtimeSessionActive ? "runtime" : null;
  const reportGraphDebuggerPickHover = useCallback((nodeId: string | null) => {
    const next = graphDebuggerPickingEndpoint ? nodeId : null;
    if (graphDebuggerPickHoverRef.current === next) return;
    graphDebuggerPickHoverRef.current = next;
    onGraphDebuggerPickHover?.(next);
  }, [graphDebuggerPickingEndpoint, onGraphDebuggerPickHover]);
  const handleGraphDebuggerPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (!graphDebuggerPickingEndpoint) return;
    const host = canvasFlowRef.current, stamp = graphDebuggerPickStampRef.current;
    if (!host || !stamp) return;
    const rect = host.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    const inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
    if (!inside) { stamp.style.visibility = "hidden"; reportGraphDebuggerPickHover(null); return; }
    const left = Math.max(0, Math.min(rect.width - stamp.offsetWidth, x + 16));
    const top = Math.max(0, Math.min(rect.height - stamp.offsetHeight, y + 16));
    stamp.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    stamp.style.visibility = "visible";
    if (activeWebgl) return;
    const target = event.target as HTMLElement | null;
    const child = target?.closest<HTMLElement>(".cgChildNode[data-node-id]");
    const node = target?.closest<HTMLElement>(".react-flow__node[data-id]");
    reportGraphDebuggerPickHover(child?.dataset.nodeId ?? node?.dataset.id ?? null);
  }, [activeWebgl, graphDebuggerPickingEndpoint, reportGraphDebuggerPickHover]);
  const handleGraphDebuggerPointerLeave = useCallback(() => {
    if (graphDebuggerPickStampRef.current) graphDebuggerPickStampRef.current.style.visibility = "hidden";
    reportGraphDebuggerPickHover(null);
  }, [reportGraphDebuggerPickHover]);
  const handleGraphDebuggerPickClick = useCallback((nodeId: string, event?: { preventDefault?: () => void; stopPropagation?: () => void }) => {
    const decision = endpointPickDecision(graphDebuggerPickingEndpoint, nodeId, graphDebuggerPickableNodeIds ?? new Set<string>());
    if (decision.kind === "ignore") return false;
    if (decision.kind === "reject") { onGraphDebuggerPickRejected?.(decision.endpoint, decision.nodeId); return false; }
    event?.preventDefault?.(); event?.stopPropagation?.();
    onGraphDebuggerPickEndpoint?.(decision.endpoint, decision.nodeId);
    return true;
  }, [graphDebuggerPickableNodeIds, graphDebuggerPickingEndpoint, onGraphDebuggerPickEndpoint, onGraphDebuggerPickRejected]);
  useEffect(() => {
    if (graphDebuggerPickingEndpoint) return;
    graphDebuggerPickHoverRef.current = null;
    if (graphDebuggerPickStampRef.current) graphDebuggerPickStampRef.current.style.visibility = "hidden";
    onGraphDebuggerPickHover?.(null);
  }, [graphDebuggerPickingEndpoint, onGraphDebuggerPickHover]);
  useEffect(() => { reportGraphDebuggerPickHover(null); }, [activeWebgl, reportGraphDebuggerPickHover]);
  useLayoutEffect(() => {
    semanticZoom.setEnabled(semanticZoomEnabled);
    semanticZoom.setSuspended(semanticSuspension);
    // P17-D: the mode is kept on React Flow too (setting or fallback): the projection is shared, so a fallback draws
    // the same level; only the View control is WebGL-only.
    // The adaptive policy has no global Detail: a Detail view kept from another policy is Symbol here.
    semanticZoom.setMode(adaptiveOn && semanticViewMode === "detail" ? "symbol" : semanticViewMode);
  }, [adaptiveOn, semanticZoom, semanticZoomEnabled, semanticSuspension, semanticViewMode]);
  // D2: a selection made only of groups (file / folder) does not hold the Auto layer: a group stays reachable by its representative, and the click that
  // shows or hides it must not stop the zoom from changing layers. A selected code node (Symbol Focus, Multi-Focus) holds the layer as before.
  const groupOnlySelection = fixedGeometry === "d2" && !(architectureMode && architectureExplorerSelection) && (() => {
    return isGroupOnlySelection([...(selectedNodeId ? [selectedNodeId] : []), ...(selectedNodeIds ?? [])], (id) => graph?.nodes.find((n) => n.id === id)?.kind);
  })();
  const hasSelectedNodes = Boolean(selectedNodeId || selectedNodeIds?.length || (architectureMode && architectureExplorerSelection)) && !groupOnlySelection;
  useLayoutEffect(() => {
    semanticZoom.setSelectionLocked(hasSelectedNodes);
  }, [hasSelectedNodes, semanticZoom]);
  useEffect(() => {
    const onKeyUp = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Alt" || event.key === "AltGraph") semanticZoom.setGeometricZoomActive(false);
    };
    const onBlur = () => semanticZoom.setGeometricZoomActive(false);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [semanticZoom]);
  useEffect(() => {
    semanticZoom.resetLodHolds();
  }, [graph, graphDepth, rootTarget?.kind, rootTarget?.path, semanticZoom]);
  const [semanticInputRevision, setSemanticInputRevision] = useState(0);
  useEffect(() => semanticZoom.subscribeState(() => setSemanticInputRevision((v) => v + 1)), [semanticZoom]);
  // The applied level is a container attribute (CSS for React Flow cards; read by diagnostics), never React state.
  useLayoutEffect(() => {
    const apply = (lod: string | null) => {
      const container = canvasFlowRef.current;
      if (!container) return;
      if (lod) container.dataset.semanticLod = lod;
      else delete container.dataset.semanticLod;
    };
    apply(semanticZoom.applied);
    return semanticZoom.subscribe(apply);
  });
  // The view of the normal graph (not of a trace step), by graph signature.
  const normalViewportRef = useRef<{ signature: string; viewport: Viewport } | null>(null);
  const traceExitViewportRef = useRef<{ signature: string; viewport: Viewport } | null>(null);
  // P16-D: a renderer switch on the same graph keeps the camera instead of framing the graph again. A layout
  // effect marks the switch before the incoming renderer's onInit (React Flow calls it from a passive effect;
  // the WebGL scene after its asynchronous start).
  // The outgoing camera is read from its instance: React Flow's store and the WebGL scene stay readable after
  // unmount, and programmatic moves (the zoom buttons) do not always report a move end.
  const previousRendererRef = useRef<boolean | null>(null);
  const switchViewportRef = useRef<{ signature: string; viewport: Viewport } | null>(null);
  const switchSignatureRef = useRef("empty");
  useLayoutEffect(() => {
    if (previousRendererRef.current !== null && previousRendererRef.current !== activeWebgl) {
      const viewport = rfRef.current?.getViewport() ?? null;
      switchViewportRef.current = viewport ? { signature: switchSignatureRef.current, viewport } : null;
    }
    previousRendererRef.current = activeWebgl;
  }, [activeWebgl]);
  const wasTraceVisibleRef = useRef(traceVisible);
  // Focus + Context is a style over the graph: nothing is added, removed or moved.
  const [focusMode, setFocusMode] = useState(false);
  const [recoveryTick, setRecoveryTick] = useState(0);
  const [topologyFitSuppressedUntil, setTopologyFitSuppressedUntil] = useState(0);
  const [canvasFocusRequest, setCanvasFocusRequest] = useState<{
    visibleNodeId: string;
    token: number;
    focusOffsetY?: number;
    /** Ctrl/Cmd click (Multi-Focus): the focus set changes later than for a plain click, so its camera move keeps the short wait. */
    toggle?: boolean;
  } | null>(null);
  const lastArchitectureCameraFocusTokenRef = useRef(0);
  const architectureCameraAnimationRef = useRef(false);
  const latestArchitectureFocusRequestRef = useRef(architectureFocusRequest);
  latestArchitectureFocusRequestRef.current = architectureFocusRequest;
  const [focusPulseRequest, setFocusPulseRequest] = useState<{
    nodeId: string;
    visibleNodeId: string;
    token: number;
  } | null>(null);
  const handledGroupFollowTokenRef = useRef<number>(0);
  const [groupFollowRequest, setGroupFollowRequest] = useState<{
    nodeId: string;
    token: number;
  } | null>(null);
  // P17-G.1d: collapse state per layout key (a few recent keys). A trace shows other files under another key; its
  // expansions no longer replace the explored graph's manual collapse state, so leaving the trace restores it.
  const [layoutStates, setLayoutStates] = useState<Record<string, CollapseLayoutState>>({});
  const cancelCanvasFocus = useCallback(() => {
    setCanvasFocusRequest(null);
  }, []);
  const suppressTopologyFit = useCallback((ms = 320) => {
    setTopologyFitSuppressedUntil(Date.now() + ms);
  }, []);
  // P18-B (Q3): the display graph resolves proven external duplicates of analyzed declarations (Depth >= 2) to the
  // analyzed node (semanticProjection.ts resolveExternalDuplicates). Trace replays the analyzer's own steps, so
  // it keeps the payload as it is.
  const { filteredGraph, analyzedGraph, externalResolution } = useMemo(() => {
    const filtered = filterGraph(graph, activeFilter);
    if (traceVisible) return { filteredGraph: filtered, analyzedGraph: filtered, externalResolution: null };
    const r = resolveExternalDuplicates(filtered);
    return { filteredGraph: r.graph, analyzedGraph: filtered, externalResolution: r.resolution };
  }, [graph, activeFilter, traceVisible]);
  const visibleFilePathSet = useMemo(() => {
    if (!filteredGraph) return new Set<string>();
    return new Set(filteredGraph.nodes.map((node) => normalizePath(node.file)));
  }, [filteredGraph]);
  const visibleFolderPathSet = useMemo(() => {
    if (!filteredGraph) return new Set<string>();
    return getVisibleFolderPathsForFiles(
      filteredGraph.nodes.map((node) => node.file),
      workspaceRoot,
    );
  }, [filteredGraph, workspaceRoot]);
  const activeFolderPaths = useMemo(
    () =>
      activeFilePath
        ? getFolderPathChain(folderKeyForFile(activeFilePath), workspaceRoot)
        : [],
    [activeFilePath, workspaceRoot],
  );
  const activeFileKey = useMemo(
    () => (activeFilePath ? normalizePath(activeFilePath) : null),
    [activeFilePath],
  );
  const visibleFilePaths = useMemo(
    () => [...visibleFilePathSet].sort((a, b) => a.localeCompare(b)),
    [visibleFilePathSet],
  );
  const visibleFolderPaths = useMemo(
    () => [...visibleFolderPathSet].sort((a, b) => a.localeCompare(b)),
    [visibleFolderPathSet],
  );
  const layoutRootKey = rootTarget ? `${rootTarget.kind}:${normalizePath(rootTarget.path)}` : null;
  const layoutWorkspaceRootKey = workspaceRoot ? normalizePath(workspaceRoot) : null;
  const layoutStateKey = useMemo(
    () =>
      JSON.stringify({
        hasGraph: Boolean(filteredGraph),
        root: layoutRootKey,
        workspaceRoot: layoutWorkspaceRootKey,
        depth: graphDepth ?? null,
        activeFileKey,
        activeFolderPaths,
        visibleFilePaths,
        visibleFolderPaths,
      }),
    [activeFileKey, activeFolderPaths, filteredGraph, graphDepth, layoutRootKey, layoutWorkspaceRootKey, visibleFilePaths, visibleFolderPaths],
  );
  const defaultLayoutState = useMemo<CollapseLayoutState>(
    () => ({
      key: layoutStateKey,
      collapsedFilePaths: filteredGraph
        ? visibleFilePaths.filter((filePath) => filePath !== activeFileKey)
        : [],
      explicitFileStates: [],
      collapsingFilePaths: [],
      expandingFilePaths: [],
      collapsedFolderPaths: filteredGraph
        ? visibleFolderPaths.filter((folderPath) => !activeFolderPaths.includes(folderPath))
        : [],
      explicitFolderStates: [],
      collapsingFolderPaths: [],
      expandingFolderPaths: [],
    }),
    [
      activeFileKey,
      activeFolderPaths,
      filteredGraph,
      layoutStateKey,
      visibleFilePaths,
      visibleFolderPaths,
    ],
  );
  const baseLayoutState = layoutStates[layoutStateKey] ?? defaultLayoutState;
  const updateLayoutState = useCallback(
    (updater: (current: CollapseLayoutState) => CollapseLayoutState) => {
      setLayoutStates((all) => {
        const current = all[layoutStateKey] ?? defaultLayoutState;
        const next = updater(current);
        if (next === current) return all;
        const out: Record<string, CollapseLayoutState> = { ...all, [layoutStateKey]: next };
        const keys = Object.keys(out);
        for (const k of keys.slice(0, Math.max(0, keys.length - LAYOUT_STATE_KEYS_KEPT))) delete out[k];
        return out;
      });
    },
    [defaultLayoutState, layoutStateKey],
  );
  const effectiveLayoutState = useMemo(() => {
    if (!graph || !traceVisible || traceCursor <= 0 || !traceActiveNodeId) {
      return baseLayoutState;
    }

    const traceNode = graph.nodes.find((node) => node.id === traceActiveNodeId);
    if (!traceNode) {
      return baseLayoutState;
    }

    const targetFilePath = normalizePath(traceNode.file);
    const targetFolderPaths = getFolderPathChain(
      folderKeyForFile(traceNode.file),
      workspaceRoot,
    );
    const nextCollapsedFiles = baseLayoutState.collapsedFilePaths.filter(
      (item) => normalizePath(item) !== targetFilePath,
    );
    const nextCollapsingFiles = baseLayoutState.collapsingFilePaths.filter(
      (item) => normalizePath(item) !== targetFilePath,
    );
    const nextExpandingFiles = baseLayoutState.expandingFilePaths.some(
      (item) => normalizePath(item) === targetFilePath,
    )
      ? baseLayoutState.expandingFilePaths
      : [...baseLayoutState.expandingFilePaths, targetFilePath];

    const targetFolderSet = new Set(targetFolderPaths);
    const nextCollapsedFolders = baseLayoutState.collapsedFolderPaths.filter(
      (item) => !targetFolderSet.has(item),
    );
    const nextCollapsingFolders = baseLayoutState.collapsingFolderPaths.filter(
      (item) => !targetFolderSet.has(item),
    );
    const nextExpandingFolders = [...baseLayoutState.expandingFolderPaths];
    for (const folderPath of targetFolderPaths) {
      if (!nextExpandingFolders.includes(folderPath)) {
        nextExpandingFolders.push(folderPath);
      }
    }

    const changed =
      nextCollapsedFiles.length !== baseLayoutState.collapsedFilePaths.length ||
      nextCollapsingFiles.length !== baseLayoutState.collapsingFilePaths.length ||
      nextExpandingFiles.length !== baseLayoutState.expandingFilePaths.length ||
      nextCollapsedFolders.length !== baseLayoutState.collapsedFolderPaths.length ||
      nextCollapsingFolders.length !== baseLayoutState.collapsingFolderPaths.length ||
      nextExpandingFolders.length !== baseLayoutState.expandingFolderPaths.length;

    if (!changed) {
      return baseLayoutState;
    }

    return {
      ...baseLayoutState,
      collapsedFilePaths: nextCollapsedFiles,
      collapsingFilePaths: nextCollapsingFiles,
      expandingFilePaths: nextExpandingFiles,
      collapsedFolderPaths: nextCollapsedFolders,
      collapsingFolderPaths: nextCollapsingFolders,
      expandingFolderPaths: nextExpandingFolders,
    };
  }, [baseLayoutState, graph, traceActiveNodeId, traceCursor, traceVisible, workspaceRoot]);
  const {
    collapsedFilePaths,
    collapsingFilePaths,
    expandingFilePaths,
    collapsedFolderPaths,
    collapsingFolderPaths,
    expandingFolderPaths,
  } = effectiveLayoutState;
  const collapsedFilePathSet = useMemo(() => {
    if (!filteredGraph) return new Set<string>();
    return new Set(
      collapsedFilePaths
        .map((filePath) => normalizePath(filePath))
        .filter((filePath) => visibleFilePathSet.has(filePath)),
    );
  }, [collapsedFilePaths, filteredGraph, visibleFilePathSet]);
  const collapsingFilePathSet = useMemo(
    () =>
      new Set(
        collapsingFilePaths
          .map((filePath) => normalizePath(filePath))
          .filter((filePath) => visibleFilePathSet.has(filePath)),
      ),
    [collapsingFilePaths, visibleFilePathSet],
  );
  const expandingFilePathSet = useMemo(
    () =>
      new Set(
        expandingFilePaths
          .map((filePath) => normalizePath(filePath))
          .filter((filePath) => visibleFilePathSet.has(filePath)),
      ),
    [expandingFilePaths, visibleFilePathSet],
  );
  const collapsedFolderPathSet = useMemo(() => {
    if (!filteredGraph) return new Set<string>();
    return new Set(
      collapsedFolderPaths.filter((folderPath) => visibleFolderPathSet.has(folderPath)),
    );
  }, [collapsedFolderPaths, filteredGraph, visibleFolderPathSet]);
  const collapsingFolderPathSet = useMemo(
    () =>
      new Set(
        collapsingFolderPaths.filter((folderPath) => visibleFolderPathSet.has(folderPath)),
      ),
    [collapsingFolderPaths, visibleFolderPathSet],
  );
  const expandingFolderPathSet = useMemo(
    () =>
      new Set(
        expandingFolderPaths.filter((folderPath) => visibleFolderPathSet.has(folderPath)),
      ),
    [expandingFolderPaths, visibleFolderPathSet],
  );
  const fileGroupIdByFile = useMemo(() => buildFileGroupIdByFile(graph), [graph]);

  // ---------- P17-B semantic projection ----------
  // The applied Semantic Zoom level as React state: it changes only at level boundaries (the controller hears every
  // zoom), so zooming within a level renders nothing. Null = existing representation (off, suspended, no camera).
  const [semanticLod, setSemanticLod] = useState<SemanticLod | null>(() => semanticZoom.applied);
  const semanticLodRef = useRef(semanticLod);
  useLayoutEffect(() => {
    semanticLodRef.current = semanticLod;
  }, [semanticLod]);
  useLayoutEffect(() => {
    setSemanticLod(semanticZoom.applied);
    return semanticZoom.subscribe(setSemanticLod);
  }, [semanticZoom]);
  // P17-D: File and Folder levels draw aggregated groups (P17-B's Overview is the File level).
  const levelProjected = semanticLod === "file" || semanticLod === "folder";
  const manualView = semanticViewMode !== "auto";
  // Groups opened within a manual level: projection state, never the user's group state; valid only for the level
  // (and manual mode) they were opened in, so a level change starts from the level's own representation again.
  const [levelOpened, setLevelOpened] = useState<{ level: SemanticLod | null; files: Set<string>; folders: Set<string> }>(
    () => ({ level: null, files: EMPTY_PATHS, folders: EMPTY_PATHS }),
  );
  // Leaving the level (or manual mode) discards what was opened in it, so returning starts from the level itself.
  useLayoutEffect(() => {
    if (levelOpened.level !== null && (levelOpened.level !== semanticLod || !manualView)) {
      setLevelOpened({ level: null, files: EMPTY_PATHS, folders: EMPTY_PATHS });
    }
  }, [levelOpened.level, manualView, semanticLod]);
  const openedInLevel = useMemo(
    () => (manualView && levelOpened.level === semanticLod ? levelOpened : { files: EMPTY_PATHS, folders: EMPTY_PATHS }),
    [levelOpened, manualView, semanticLod],
  );
  // B7 experiment (D2): a click on a group shows or hides what is inside it, within the layer, with no layout change (the group keeps its
  // size and place; hidden nodes are not passed on). A layer change by zoom or View starts from the layer's own representation again.
  const visibilityOn = fixedGeometry === "d2";
  const [visibilityOverride, setVisibilityOverride] = useState<VisibilityOverride>(EMPTY_VISIBILITY);
  useLayoutEffect(() => {
    if (visibilityOverride.level !== null && (visibilityOverride.level !== semanticLod || !visibilityOn)) setVisibilityOverride(EMPTY_VISIBILITY);
  }, [semanticLod, visibilityOn, visibilityOverride.level]);
  // Regional Folder -> File (WebGL scene decides; see folderReveal.ts): folders shown before the global layer reaches File. What the user hid by a click stays hidden.
  const [regionalFolderIds, setRegionalFolderIds] = useState<ReadonlySet<string>>(EMPTY_PATHS);
  const userVisibility = visibilityOn && visibilityOverride.level === semanticLod ? visibilityOverride : EMPTY_VISIBILITY;
  const visibilityActive = useMemo<VisibilityOverride>(() => {
    if (!visibilityOn || semanticLod !== "folder" || regionalFolderIds.size === 0) return userVisibility;
    const open = new Set(userVisibility.openFolders);
    for (const id of regionalFolderIds) { const path = id.slice("folder:".length); if (!userVisibility.closeFolders.has(path)) open.add(path); }
    return { ...userVisibility, level: userVisibility.level ?? semanticLod, openFolders: open };
  }, [regionalFolderIds, semanticLod, userVisibility, visibilityOn]);
  const explicitCollapsedFilePathSet = useMemo(
    () => new Set([...explicitCollapsedPaths(effectiveLayoutState.explicitFileStates)].filter((path) => visibleFilePathSet.has(path))),
    [effectiveLayoutState.explicitFileStates, visibleFilePathSet],
  );
  const explicitCollapsedFolderPathSet = useMemo(
    () => new Set([...explicitCollapsedPaths(effectiveLayoutState.explicitFolderStates)].filter((path) => visibleFolderPathSet.has(path))),
    [effectiveLayoutState.explicitFolderStates, visibleFolderPathSet],
  );
  const semanticUserCollapsedFiles = semanticLod === null ? collapsedFilePathSet : explicitCollapsedFilePathSet;
  const semanticUserCollapsedFolders = semanticLod === null ? collapsedFolderPathSet : explicitCollapsedFolderPathSet;
  // What the canvas draws as collapsed files and folders: the user's state plus what the level aggregates (never
  // less, so an explicitly collapsed group stays collapsed). Default layout folds are kept for non-semantic mode,
  // but are not mistaken for explicit user intent by Symbol or Detail.
  const displayGroups = useMemo(
    () => visibilityOn
      ? visibilityGroupState(semanticLod, visibleFilePathSet, { files: semanticUserCollapsedFiles, folders: semanticUserCollapsedFolders }, visibilityActive, workspaceRoot)
      : levelGroupState(semanticLod, visibleFilePathSet, { files: semanticUserCollapsedFiles, folders: semanticUserCollapsedFolders }, openedInLevel, workspaceRoot),
    [openedInLevel, semanticLod, semanticUserCollapsedFiles, semanticUserCollapsedFolders, visibilityActive, visibilityOn, visibleFilePathSet, workspaceRoot],
  );
  // The projection runs for the File and Folder layers, and (D2) for any layer where a group was hidden by a click.
  const viewProjected = levelProjected || (visibilityOn && (visibilityActive.closeFiles.size > 0 || visibilityActive.closeFolders.size > 0));
  const displayCollapsedFilePathSet = displayGroups.files as Set<string>;
  const displayCollapsedFolderPathSet = displayGroups.folders as Set<string>;
  const displayGroupsRef = useRef(displayGroups);
  // D2: what a click on a group header does to the selection / Focus (read when the click happens: the state before the click).
  const selectedIdsRef = useRef<ReadonlySet<string>>(new Set());
  selectedIdsRef.current = new Set([...(selectedNodeId ? [selectedNodeId] : []), ...(selectedNodeIds ?? [])]);
  const groupHiddenNow = useCallback((nodeId: string): boolean => {
    if (nodeId.startsWith("folder:")) return displayGroupsRef.current.folders.has(nodeId.slice("folder:".length));
    const file = graph?.nodes.find((n) => n.id === nodeId)?.file ?? (nodeId.startsWith("file:") ? nodeId.slice("file:".length) : null);
    return file ? displayGroupsRef.current.files.has(normalizePath(file)) : false;
  }, [graph]);
  /** A direct click on a group header (D2): a hidden group is shown and focused; a shown group is hidden and only its own Focus is released (the other selected / focused nodes stay). */
  const selectOnGroupClick = useCallback((nodeId: string, event?: GroupClickEvent) => {
    if (isMultiClick(event)) onSelectNode(nodeId, { toggle: true }); // Ctrl/Cmd: the existing Multi-Focus, no Show/Hide tied to it
    else if (groupHiddenNow(nodeId)) onSelectNode(nodeId);
    else onReleaseGroupNodes?.(nodeId); // a shown group is being hidden: its own selection / Focus and that of everything inside it go; the rest of a Multi-Focus stays
  }, [groupHiddenNow, onReleaseGroupNodes, onSelectNode]);
  const openedInLevelRef = useRef(openedInLevel);
  useLayoutEffect(() => {
    displayGroupsRef.current = displayGroups;
    openedInLevelRef.current = openedInLevel;
  }, [displayGroups, openedInLevel]);
  const manualViewRef = useRef(manualView);
  useLayoutEffect(() => {
    manualViewRef.current = manualView;
  }, [manualView]);
  useEffect(() => {
    if (!collapsingFilePaths.length) return;

    const timerIds = collapsingFilePaths.map((filePath) =>
      window.setTimeout(() => {
        const normalized = normalizePath(filePath);
        updateLayoutState((current) => ({
          ...current,
          collapsingFilePaths: current.collapsingFilePaths.filter(
            (item) => normalizePath(item) !== normalized,
          ),
          collapsedFilePaths: current.collapsedFilePaths.some(
            (item) => normalizePath(item) === normalized,
          )
            ? current.collapsedFilePaths
            : [...current.collapsedFilePaths, normalized],
        }));
      }, 180),
    );

    return () => {
      for (const timerId of timerIds) {
        window.clearTimeout(timerId);
      }
    };
  }, [collapsingFilePaths, updateLayoutState]);

  useEffect(() => {
    if (!expandingFilePaths.length) return;

    const timerIds = expandingFilePaths.map((filePath) =>
      window.setTimeout(() => {
        const normalized = normalizePath(filePath);
        updateLayoutState((current) => ({
          ...current,
          expandingFilePaths: current.expandingFilePaths.filter(
            (item) => normalizePath(item) !== normalized,
          ),
        }));
      }, 220),
    );

    return () => {
      for (const timerId of timerIds) {
        window.clearTimeout(timerId);
      }
    };
  }, [expandingFilePaths, updateLayoutState]);

  useEffect(() => {
    if (!collapsingFolderPaths.length) return;

    const timerIds = collapsingFolderPaths.map((folderPath) =>
      window.setTimeout(() => {
        updateLayoutState((current) => ({
          ...current,
          collapsingFolderPaths: current.collapsingFolderPaths.filter(
            (item) => item !== folderPath,
          ),
          collapsedFolderPaths: current.collapsedFolderPaths.includes(folderPath)
            ? current.collapsedFolderPaths
            : [...current.collapsedFolderPaths, folderPath],
        }));
      }, 180),
    );

    return () => {
      for (const timerId of timerIds) {
        window.clearTimeout(timerId);
      }
    };
  }, [collapsingFolderPaths, updateLayoutState]);

  useEffect(() => {
    if (!expandingFolderPaths.length) return;

    const timerIds = expandingFolderPaths.map((folderPath) =>
      window.setTimeout(() => {
        updateLayoutState((current) => ({
          ...current,
          expandingFolderPaths: current.expandingFolderPaths.filter(
            (item) => item !== folderPath,
          ),
        }));
      }, 220),
    );

    return () => {
      for (const timerId of timerIds) {
        window.clearTimeout(timerId);
      }
    };
  }, [expandingFolderPaths, updateLayoutState]);

  // The latest committed group state. Toggle callbacks read it instead of their render-time sets: the WebGL
  // keyboard layer swaps its controls on the next animation frame, so a second key press in the same frame calls
  // the previous render's callback (P16-E-F1).
  const groupToggleViewRef = useRef<{ file: GroupToggleView; folder: GroupToggleView; explicitFiles: Set<string>; explicitFolders: Set<string> }>({
    file: { collapsed: displayCollapsedFilePathSet, collapsing: collapsingFilePathSet },
    folder: { collapsed: displayCollapsedFolderPathSet, collapsing: collapsingFolderPathSet },
    explicitFiles: explicitCollapsedFilePathSet,
    explicitFolders: explicitCollapsedFolderPathSet,
  });
  useLayoutEffect(() => {
    groupToggleViewRef.current = {
      file: { collapsed: displayCollapsedFilePathSet, collapsing: collapsingFilePathSet },
      folder: { collapsed: displayCollapsedFolderPathSet, collapsing: collapsingFolderPathSet },
      explicitFiles: explicitCollapsedFilePathSet,
      explicitFolders: explicitCollapsedFolderPathSet,
    };
  }, [displayCollapsedFilePathSet, collapsingFilePathSet, displayCollapsedFolderPathSet, collapsingFolderPathSet, explicitCollapsedFilePathSet, explicitCollapsedFolderPathSet]);

  // P17-E: the group the user just toggled anchors the layout change it causes (consumed once, 1.5 s at most), and a
  // programmatic camera move in progress (Focus Selection, group follow) suspends the layout's camera correction.
  const pendingLayoutAnchorRef = useRef<{ id: string; at: number } | null>(null);
  const cameraIntentUntilRef = useRef(0);
  // P23-QA-F1: camera framing contract. A framing (first Generate, a new analysis, Fit Graph) puts the whole graph in view.
  // While the user has not moved the camera since, a later layout change that follows from the framing itself (Auto level
  // flips because the fit changed the zoom, the layout is replaced) re-frames against the final layout, at most twice,
  // and stops. A user's own pan/zoom/Focus ends the contract, so their view is never overwritten.
  const framingRef = useRef<{ key: string; refits: number; at: number; duration: number; settling: boolean } | null>(null);
  const layoutKeyRef = useRef("");
  const userCameraRef = useRef(false);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const activeWebglRef = useRef(activeWebgl);
  useLayoutEffect(() => {
    activeWebglRef.current = activeWebgl;
  }, [activeWebgl]);
  const layoutBoxesRef = useRef<ReadonlyMap<string, LayoutBox>>(new Map());
  // PIT-02E: one framing policy for both renderers. The level is chosen first (framingStep, one layout per step, in the
  // effect below) and the camera moves once, when it stands. Only the camera call differs by renderer.
  const layoutRect = useCallback(() => {
    return boundsOf([...layoutBoxesRef.current.values()]);
  }, []);
  const frameCamera = useCallback((inst: ReactFlowInstance, duration: number) => {
    const rect = activeWebglRef.current ? null : layoutRect();
    // React Flow: the layout's own boxes (measured sizes lag behind a level change). WebGL frames its own boxes.
    if (rect) inst.fitBounds(rect, { padding: 0.12, duration });
    else fitGraphView(inst, duration);
  }, [layoutRect]);
  // PIT-02F: the level is decided from the layouts' sizes before anything is drawn, so no other level appears on the
  // way. The inputs below are the whole argument list of that layout, set on each render; the decision is kept while
  // every one of them (and the pane size) is the same.
  const framingInputsRef = useRef<FramingInputs | null>(null);
  const framingDecisionRef = useRef<{ inputs: readonly unknown[]; level: SemanticLod } | null>(null);
  const decideFramingLevel = useCallback(() => {
    const input = framingInputsRef.current;
    const pane = canvasFlowRef.current?.getBoundingClientRect();
    if (!input?.graph?.nodes.length || !pane?.width || !pane.height) return null;
    const key = [input.graph, input.files, input.folders, input.workspaceRoot, input.profile, pane.width, pane.height, densityOn, adaptiveOn, adaptiveRef.current.fixedGeometry] as const;
    const kept = framingDecisionRef.current;
    if (kept && kept.inputs.every((value, i) => value === key[i])) return kept.level;
    countProfile("framingDecisions");
    const { graph } = input;
    const fixedLayers = adaptiveOn && adaptiveRef.current.fixedGeometry !== "off";
    const fitAt = (candidate: SemanticLod) => layoutFitZoom(input, pane, candidate, fixedLayers);
    const level = adaptiveOn
      ? framingLevelAdaptive((candidate) => ({ zoom: fitAt(candidate), units: densityIndexOf(graph).totals[candidate] }), adaptiveRef.current)
      : densityOn
      ? framingLevelDensity((candidate) => ({ zoom: fitAt(candidate), units: densityIndexOf(graph).totals[candidate] }))
      : framingLevel(fitAt, semanticZoom.thresholds);
    framingDecisionRef.current = { inputs: key, level };
    return level;
  }, [adaptiveOn, densityIndexOf, densityOn, semanticZoom]);
  // Post-study B: with the density policy the level decision reads what is on screen (units of the target level that
  // would be in view). Fixed thresholds stay the default and are restored by null.
  // The graph's structure is indexed once per graph; what is in view is counted from the drawn layout boxes on a zoom
  // change (never a new layout, and not on a pan: the controller skips the decision when the zoom is unchanged).
  // The zoom at which each layer's own layout fits the pane, kept while the graph, the collapsed state, the profile and the pane size are the same.
  const levelFitsRef = useRef<{ key: readonly unknown[]; fits: Record<SemanticLod, number> } | null>(null);
  // Big-file structure: every file's box on the Symbol layout (D2: the same boxes at every layer) and the on / favoured memory; the scene reads the same object (fileStructure.ts).
  const structureRef = useRef<{ files: StructureFile[]; state: StructureState }>({ files: [], state: newStructureState() });
  const levelFits = useCallback((): Record<SemanticLod, number> | undefined => {
    const input = framingInputsRef.current;
    const pane = canvasFlowRef.current?.getBoundingClientRect();
    if (!input?.graph?.nodes.length || !pane?.width || !pane.height) return undefined;
    const fixed = adaptiveRef.current.fixedGeometry !== "off";
    const key = [input.graph, input.files, input.folders, input.workspaceRoot, input.profile, pane.width, pane.height, fixed] as const;
    const kept = levelFitsRef.current;
    if (kept && kept.key.every((value, i) => value === key[i])) return kept.fits;
    structureRef.current.files = symbolFileBoxes(input);
    structureRef.current.state.on.clear();
    const fits = { folder: layoutFitZoom(input, pane, "folder", fixed), file: layoutFitZoom(input, pane, "file", fixed), symbol: layoutFitZoom(input, pane, "symbol", fixed), detail: 0 };
    fits.detail = fits.symbol;
    levelFitsRef.current = { key, fits };
    return fits;
  }, []);
  // The zoom the Folder layer is entered at on the way out (the File layer's leave zoom): the zoom-out limit keeps a range below it.
  const folderEntryZoom = useCallback((): number | undefined => {
    const index = densityIndexOf(framingInputsRef.current?.graph);
    return leaveZoom("file", { visible: index.totals, totals: index.totals, fits: levelFits() }, adaptiveRef.current);
  }, [densityIndexOf, levelFits]);
  const densityInputs = useCallback((): AdaptiveInputs => {
    const index = densityIndexOf(framingInputsRef.current?.graph);
    const pane = canvasFlowRef.current?.getBoundingClientRect();
    const vp = rfRef.current?.getViewport();
    if (!pane?.width || !pane.height || !vp || !(vp.zoom > 0)) return { visible: index.totals, totals: index.totals };
    return { ...estimateVisible(layoutBoxesRef.current.values(), vp, pane, index), totals: index.totals, fits: adaptiveOn ? levelFits() : undefined };
  }, [adaptiveOn, densityIndexOf, levelFits]);
  // D2: the card room measured once cards are drawn (after a Show) is not a policy change: it must not end a level hold (a group click's camera move
  // holds the layer), so the effect depends on the parameters without it and the decision reads the latest through the ref.
  const decisionParams = fixedGeometry === "d2" ? adaptiveBase : adaptiveResolved;
  // Scroll-linked Semantic Zoom: adaptive + D2 + WebGL + Auto. The band of zoom over which the File picture becomes the Symbol picture comes from the policy's own thresholds
  // (scrollZoom.ts); it depends on the graph's totals and the layouts' fits, never on the pan, so it is cached by them.
  const scrollLinked = adaptiveOn && fixedGeometry === "d2" && activeWebgl && semanticViewMode === "auto";
  const scrollLinkedRef = useRef(scrollLinked);
  scrollLinkedRef.current = scrollLinked;
  const scrollBandCache = useRef<{ key: string; band: ScrollBand | null }>({ key: "", band: null });
  const scrollBandRef = useRef<() => ScrollBand | null>(() => null);
  const scrollCardHeight = useRef<{ size: number; h: number | null }>({ size: -1, h: null });
  scrollBandRef.current = () => {
    if (!scrollLinkedRef.current) return null;
    const index = densityIndexOf(framingInputsRef.current?.graph);
    const fits = levelFits();
    const params = adaptiveRef.current;
    // the drawn height of a plain card (world px; the layout cell is taller: it holds the gap), for the mode that places the band by the card's size on screen
    scrollCardHeight.current = { size: 0, h: DETAIL_METRICS.headerH };
    const tuning = getScrollTuning();
    const key = `${index.totals.file}/${index.totals.symbol}|${fits?.file ?? ""}/${fits?.symbol ?? ""}|${params.earlyShare}/${params.arrivalShare}/${params.minLabelPx.symbol}|${scrollTuningVersion()}|${scrollCardHeight.current.h ?? ""}`;
    if (scrollBandCache.current.key !== key) scrollBandCache.current = { key, band: adaptiveBand({ visible: index.totals, totals: index.totals, fits }, params, tuning, { cardHeight: scrollCardHeight.current.h ?? undefined }) };
    return scrollBandCache.current.band;
  };
  const scrollBlendConfig = useMemo(() => scrollLinked ? {
    band: () => scrollBandRef.current(),
    // a pinned View, an Alt / Ctrl zoom, a framing or a selection hold show the layer itself, never an intermediate picture
    hold: (): ScrollHold => { const s = semanticZoom.state; return s.mode !== "auto" || s.geometricLodHeld || s.framingLodHeld ? "symbol" : "none"; },
    // the selection lock keeps the files of what is selected or focused open; the other files follow the progress (the scene)
    selectionHeld: () => semanticZoom.state.selectionLodHeld,
  } : undefined, [scrollLinked, semanticZoom]);
  const [blendProgress, setBlendProgress] = useState(1);
  const [tuningTick, setTuningTick] = useState(0);
  useEffect(() => {
    if (!scrollLinked) return;
    // development panel: a changed band moves the point where Symbol is applied, so the decision is taken again from the camera (the scene redraws itself)
    return subscribeScrollTuning(() => { semanticZoom.resetLodHolds(); setTuningTick((n) => n + 1); });
  }, [scrollLinked, semanticZoom]);
  // P17-D: the View control shows the applied level (Auto's current level) and is enabled only while WebGL draws.
  useEffect(() => {
    onSemanticViewStatus?.({ applied: semanticLod, webgl: activeWebgl, suspended: semanticSuspension,
      geometricZoomActive: semanticZoom.state.geometricZoomActive, geometricLodHeld: semanticZoom.state.geometricLodHeld,
      selectionLodHeld: semanticZoom.state.selectionLodHeld,
      // Scroll-linked zoom: while Symbol is applied and the picture has not reached it, how far it has come (0 = still the File picture)
      ...(scrollLinked && semanticLod === "symbol" && blendProgress < 1 ? { blend: blendProgress } : {}) });
  }, [activeWebgl, blendProgress, onSemanticViewStatus, scrollLinked, semanticInputRevision, semanticLod, semanticSuspension, semanticZoom]);
  useLayoutEffect(() => {
    semanticZoom.setDecision(adaptiveOn ? (current, zoom) => {
      const params = fixedGeometry === "d2" ? adaptiveRef.current : decisionParams;
      const base = nextAdaptiveLod(current, zoom, densityInputs(), params);
      // Scroll-linked zoom (adaptive + D2 + WebGL): between File and Symbol the layer whose data is prepared is Symbol from the START of the band, so the picture can grow into it;
      // what the picture shows at each zoom is scrollProgress (a function of the zoom), not this state. Folder and Detail are decided as before.
      if (!scrollLinkedRef.current) return base;
      const t = getScrollTuning();
      // a file that fills the pane asks for its inside by its own size (fileStructure.ts): the layer's data is prepared for it, at any zoom above the outline limit
      let wantsStructure = false;
      if (t.regional && t.structOn && (base === "folder" || base === "file" || base === "symbol")) {
        levelFits();
        const pane = canvasFlowRef.current?.getBoundingClientRect(), s = structureRef.current;
        if (pane?.width && pane.height && s.files.length) wantsStructure = structureWanted(evaluateStructure(s.files, zoom, { w: pane.width, h: pane.height }, s.state, { ...DEFAULT_STRUCTURE, max: t.structMax, s0: t.structS0, s1: t.structS1, markMin: t.structMark }));
      }
      return scrollLinkedLod({ base, current, zoom, band: base === "file" || base === "symbol" ? scrollBandRef.current() : null, earliestFactor: t.regional && (t.interestOn || t.occupancyOn) ? 1 - t.earlier : 1, wantsStructure });
    } : densityOn ? (current, zoom) => nextDensityLod(current, zoom, densityInputs()) : null);
    // A policy change decides again from the camera we have; the level does not change by itself otherwise.
    semanticZoom.resetLodHolds();
  }, [adaptiveOn, decisionParams, densityInputs, densityOn, fixedGeometry, levelFits, scrollLinked, semanticZoom]);
  const [framingTick, setFramingTick] = useState(0);
  const beginFraming = useCallback((inst: ReactFlowInstance, duration: number, refits: number) => {
    countProfile("framingRequests");
    const drawn = semanticZoom.applied;
    const level = semanticZoom.canHoldFraming() ? decideFramingLevel() : null;
    // Held also when it is the level on screen: the camera move must not change it. `settling`: its layout is not
    // committed yet, so the camera waits for it.
    const settling = level !== null && semanticZoom.holdFraming(level) && level !== drawn;
    framingRef.current = { key: layoutKeyRef.current, refits, at: Date.now(), duration, settling };
    if (settling) setFramingTick((tick) => tick + 1);
    else frameCamera(inst, duration);
  }, [decideFramingLevel, frameCamera, semanticZoom]);
  const frameGraph = useCallback((inst: ReactFlowInstance | null, duration = 400) => {
    if (!inst) return;
    userCameraRef.current = false;
    beginFraming(inst, duration, 0);
  }, [beginFraming]);
  /** WebGL: keep the toggled group in place on screen. React Flow: the existing follow (when follow is set). */
  const anchorOrFollowGroup = useCallback((nodeId: string, follow: boolean) => {
    if (activeWebglRef.current) {
      pendingLayoutAnchorRef.current = { id: nodeId, at: Date.now() };
      return;
    }
    if (follow) setGroupFollowRequest((current) => ({ nodeId, token: (current?.token ?? 0) + 1 }));
  }, []);

  /** B7 experiment (D2): show or hide what a group holds, within the layer. No layout, camera or group state (collapsed paths) changes; Focus is untouched. */
  const visibilityOnRef = useRef(false);
  visibilityOnRef.current = visibilityOn;
  const rfWipeShowRef = useRef<{ id: string; oldLook: WipeCard | null } | null>(null);
  /** The group's box and the code cards inside it (layout boxes, world units): what a Wipe of this group changes. */
  const rfGroupCards = useCallback((groupNodeId: string) => {
    const gb = layoutBoxesRef.current.get(groupNodeId);
    if (!gb) return null;
    const cards: Array<{ id: string; left: number; width: number }> = [];
    for (const [id, b] of layoutBoxesRef.current) {
      if (b.kind !== "code") continue;
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      if (cx > gb.x && cx < gb.x + gb.w && cy > gb.y && cy < gb.y + gb.h) cards.push({ id, left: b.x, width: b.w });
    }
    return { left: gb.x, right: gb.x + gb.w, cards };
  }, []);
  const toggleGroupVisibility = useCallback((kind: "file" | "folder", path: string, direct = false) => {
    semanticZoom.releaseFraming();
    const lod = semanticLodRef.current;
    const drawnCollapsed = (kind === "file" ? displayGroupsRef.current.files : displayGroupsRef.current.folders).has(path);
    // React Flow: the Wipe Reveal of this group (WebGL animates inside its scene). Hide: the cards that are about to leave are cloned and wiped away; Show: the cards that arrive are wiped in (effect below).
    if (!activeWebglRef.current && visibilityOnRef.current) {
      const groupNodeId = kind === "file" ? (fileGroupIdByFile.get(path) ?? `file:${path}`) : `folder:${path}`;
      const geo = rfGroupCards(groupNodeId);
      const holder = canvasFlowRef.current?.querySelector<HTMLElement>(".react-flow__nodes");
      const groupEl = holder?.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(groupNodeId)}"]`);
      if (geo && holder) {
        const gb = layoutBoxesRef.current.get(groupNodeId);
        // the group's own old look is kept as a clone (the real element turns into the new look when the state commits)
        let groupClone: WipeCard | null = null;
        if (groupEl && gb) {
          const clone = groupEl.cloneNode(true) as HTMLElement;
          clone.removeAttribute("data-id"); clone.setAttribute("data-wipe-ghost", ""); clone.style.pointerEvents = "none";
          holder.appendChild(clone);
          groupClone = { el: clone, left: gb.x, width: gb.w };
        }
        const groupReal: WipeCard | null = groupEl && gb ? { el: groupEl, left: gb.x, width: gb.w } : null;
        if (drawnCollapsed) rfWipeShowRef.current = { id: groupNodeId, oldLook: groupClone };
        else {
          const ghosts: WipeCard[] = groupClone ? [groupClone] : [];
          for (const c of geo.cards) {
            const el = holder.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(c.id)}"]`);
            if (!el) continue;
            const clone = el.cloneNode(true) as HTMLElement;
            clone.removeAttribute("data-id"); clone.setAttribute("data-wipe-ghost", ""); clone.style.pointerEvents = "none";
            holder.appendChild(clone);
            ghosts.push({ el: clone, left: c.left, width: c.width });
          }
          runGroupWipe(groupNodeId, geo.left, geo.right, ghosts, true, prefersReducedMotion(), () => ghosts.forEach((g) => g.el.remove()), groupReal ? [groupReal] : []);
        }
      }
    }
    setVisibilityOverride((current) => ({ level: lod, ...toggleVisibilityOverrides(current.level === lod ? current : EMPTY_VISIBILITY, kind, path, drawnCollapsed) }));
    suppressTopologyFit();
    // A direct click that shows a group brings it into view, big enough to read. The layer is held (no Auto change from this move, so no other
    // group opens); the next wheel input by the user releases the hold and Auto decides again. Hiding a group never moves the camera.
    if (direct && drawnCollapsed && lod) {
      const nodeId = kind === "file" ? (fileGroupIdByFile.get(path) ?? `file:${path}`) : `folder:${path}`;
      const inst = rfRef.current;
      const box = layoutBoxesRef.current.get(nodeId);
      const pane = canvasFlowRef.current?.getBoundingClientRect();
      if (inst && box && pane?.width && pane.height) {
        // Size-aware: the zoom that shows the whole group, never below the current zoom and never above the 1.2 a node click uses.
        const fit = getViewportForBounds({ x: box.x, y: box.y, width: box.w, height: box.h }, pane.width, pane.height, 0.05, 2.2, 0.18).zoom;
        const vp = inst.getViewport();
        const zoom = Math.max(vp.zoom, Math.min(fit, 1.2));
        const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
        // The move starts with the wipe and takes as long as its distance asks: a long move 450 ms, a short one as little as 180 ms, none at all when the group
        // is already in place. It uses the scene's in-out curve (soft start, slowing to a stop). A wheel or a pan cancels it at once (the scene drops its animation).
        const diag = Math.hypot(pane.width, pane.height);
        const panFraction = Math.hypot((cx - (pane.width / 2 - vp.x) / vp.zoom) * vp.zoom, (cy - (pane.height / 2 - vp.y) / vp.zoom) * vp.zoom) / diag;
        const motion = panFraction + 0.5 * Math.abs(Math.log(zoom / vp.zoom));
        semanticZoom.holdFraming(lod);
        cameraIntentUntilRef.current = Date.now() + 1200;
        userCameraRef.current = true;
        const duration = groupMoveDuration(motion);
        if (duration > 0) void inst.setCenter(cx, cy, { zoom, duration });
      }
    }
  }, [fileGroupIdByFile, rfGroupCards, semanticZoom, suppressTopologyFit]);

  const handleToggleFileGroup = useCallback(
    (filePath: string, event?: GroupClickEvent) => {
      if (visibilityOn) { if (!isMultiClick(event)) toggleGroupVisibility("file", normalizePath(filePath), true); return; }
      semanticZoom.releaseFraming();
      const normalized = normalizePath(filePath);
      const groupNodeId = fileGroupIdByFile.get(normalized) ?? `file:${filePath}`;
      const view = groupToggleViewRef.current.file;
      const lod = semanticLodRef.current;
      const userCollapsed = groupToggleViewRef.current.explicitFiles.has(normalized);
      // P17-D, manual File or Folder level: the level is kept. A file the level draws collapsed opens within the level
      // (projection state; also in the user's state if the user had collapsed it, an explicit command); a file opened
      // within the level closes within it. The user's state is never collapsed from here.
      if ((lod === "file" || lod === "folder") && manualViewRef.current) {
        const drawnCollapsed = displayGroupsRef.current.files.has(normalized);
        traceGroupToggle({ kind: "file", path: normalized, sawCollapsed: view.collapsed.has(normalized), sawCollapsing: view.collapsing.has(normalized), branch: drawnCollapsed ? (userCollapsed ? "level-open-expand" : "level-open") : "level-close" });
        setLevelOpened((current) => {
          const same = current.level === lod;
          const files = new Set(same ? current.files : EMPTY_PATHS);
          if (drawnCollapsed) files.add(normalized);
          else files.delete(normalized);
          return { level: lod, files, folders: same ? current.folders : EMPTY_PATHS };
        });
        suppressTopologyFit();
        if (drawnCollapsed) anchorOrFollowGroup(groupNodeId, true);
        if (!drawnCollapsed || !userCollapsed) return;
      }
      // P17-B, Auto File or Folder level: every file is drawn collapsed by the projection, so activating one means
      // "open this file": it is expanded in the user's state if the user had it collapsed (an explicit user command)
      // and followed by the camera, which leaves the level. It never collapses the user's state from a group that
      // only looks collapsed.
      const drill = lod === "file" || lod === "folder";
      const expand = drill ? userCollapsed : toggleExpandsDisplayed(view, normalized, userCollapsed, displayGroupsRef.current.files.has(normalized));
      if (!manualViewRef.current || !drill) traceGroupToggle({ kind: "file", path: normalized, sawCollapsed: view.collapsed.has(normalized), sawCollapsing: view.collapsing.has(normalized), branch: drill ? (expand ? "drill-expand" : "drill") : expand ? "expand" : "collapse" });
      if (drill && !expand) {
        suppressTopologyFit();
        const drillToken = semanticZoom.requestSelectionDrill();
        window.setTimeout(() => semanticZoom.cancelSelectionDrill(drillToken), 900);
        setGroupFollowRequest((current) => ({ nodeId: groupNodeId, token: (current?.token ?? 0) + 1 }));
        return;
      }
      suppressTopologyFit();
      // P17-E: on WebGL the toggled group keeps its place on screen (layout anchor); the Auto drill-down still
      // follows the group, since that camera move is what leaves the level. React Flow keeps following on expand.
      if (drill) {
        if (expand) setGroupFollowRequest((current) => ({ nodeId: groupNodeId, token: (current?.token ?? 0) + 1 }));
      } else {
        anchorOrFollowGroup(groupNodeId, expand);
      }
      // Mark the decision as seen at once, so a further press before the next commit continues from it.
      groupToggleViewRef.current = {
        ...groupToggleViewRef.current,
        file: nextToggleView(view, normalized, expand),
        explicitFiles: new Set(expand
          ? [...groupToggleViewRef.current.explicitFiles].filter((path) => path !== normalized)
          : [...groupToggleViewRef.current.explicitFiles, normalized]),
      };
      updateLayoutState((current) => {
        const next = applyGroupToggle(
          { collapsed: current.collapsedFilePaths, collapsing: current.collapsingFilePaths, expanding: current.expandingFilePaths },
          normalized,
          expand,
          normalizePath,
        );
        return {
          ...current,
          collapsedFilePaths: next.collapsed,
          explicitFileStates: recordExplicitGroupToggle(current.explicitFileStates, normalized, expand),
          collapsingFilePaths: next.collapsing,
          expandingFilePaths: next.expanding,
        };
      });
    },
    [anchorOrFollowGroup, fileGroupIdByFile, semanticZoom, suppressTopologyFit, toggleGroupVisibility, updateLayoutState, visibilityOn],
  );

  const handleToggleFolderGroup = useCallback(
    (folderPath: string, event?: GroupClickEvent) => {
      if (visibilityOn) { if (!isMultiClick(event)) toggleGroupVisibility("folder", folderPath, true); return; }
      semanticZoom.releaseFraming();
      const view = groupToggleViewRef.current.folder;
      const lod = semanticLodRef.current;
      const userCollapsed = groupToggleViewRef.current.explicitFolders.has(folderPath);
      const drawnCollapsed = lod === "folder" && displayGroupsRef.current.folders.has(folderPath);
      if (lod === "folder" && manualViewRef.current) {
        // P17-D, manual Folder level: as for files, a folder the level collapsed opens (and closes) within the level.
        const openedHere = openedInLevelRef.current.folders.has(folderPath);
        if (drawnCollapsed || openedHere) {
          traceGroupToggle({ kind: "folder", path: folderPath, sawCollapsed: view.collapsed.has(folderPath), sawCollapsing: view.collapsing.has(folderPath), branch: drawnCollapsed ? (userCollapsed ? "level-open-expand" : "level-open") : "level-close" });
          setLevelOpened((current) => {
            const same = current.level === lod;
            const folders = new Set(same ? current.folders : EMPTY_PATHS);
            if (drawnCollapsed) folders.add(folderPath);
            else folders.delete(folderPath);
            return { level: lod, files: same ? current.files : EMPTY_PATHS, folders };
          });
          suppressTopologyFit();
          if (drawnCollapsed) anchorOrFollowGroup(`folder:${folderPath}`, true);
          if (!drawnCollapsed || !userCollapsed) return;
        }
      } else if (drawnCollapsed && !userCollapsed) {
        // P17-D, Auto Folder level: a folder collapsed only by the level is opened by following it with the camera,
        // which leaves the Folder level; the user's state is never collapsed from a group that only looks collapsed.
        traceGroupToggle({ kind: "folder", path: folderPath, sawCollapsed: false, sawCollapsing: false, branch: "drill" });
        suppressTopologyFit();
        const drillToken = semanticZoom.requestSelectionDrill();
        window.setTimeout(() => semanticZoom.cancelSelectionDrill(drillToken), 900);
        setGroupFollowRequest((current) => ({ nodeId: `folder:${folderPath}`, token: (current?.token ?? 0) + 1 }));
        return;
      }
      const expand = toggleExpandsDisplayed(view, folderPath, userCollapsed, displayGroupsRef.current.folders.has(folderPath));
      traceGroupToggle({ kind: "folder", path: folderPath, sawCollapsed: view.collapsed.has(folderPath), sawCollapsing: view.collapsing.has(folderPath), branch: expand ? "expand" : "collapse" });
      suppressTopologyFit();
      anchorOrFollowGroup(`folder:${folderPath}`, expand);
      groupToggleViewRef.current = {
        ...groupToggleViewRef.current,
        folder: nextToggleView(view, folderPath, expand),
        explicitFolders: new Set(expand
          ? [...groupToggleViewRef.current.explicitFolders].filter((path) => path !== folderPath)
          : [...groupToggleViewRef.current.explicitFolders, folderPath]),
      };
      updateLayoutState((current) => {
        const next = applyGroupToggle(
          { collapsed: current.collapsedFolderPaths, collapsing: current.collapsingFolderPaths, expanding: current.expandingFolderPaths },
          folderPath,
          expand,
        );
        return {
          ...current,
          collapsedFolderPaths: next.collapsed,
          explicitFolderStates: recordExplicitGroupToggle(current.explicitFolderStates, folderPath, expand),
          collapsingFolderPaths: next.collapsing,
          expandingFolderPaths: next.expanding,
        };
      });
    },
    [anchorOrFollowGroup, semanticZoom, suppressTopologyFit, toggleGroupVisibility, updateLayoutState, visibilityOn],
  );

  const resolveVisibleNodeId = useCallback(
    (requestedId: string | null | undefined) => {
      // P18-B: an external duplicate is drawn as its analyzed declaration.
      const nodeId = (requestedId && externalResolution?.aliases.get(requestedId)) || requestedId;
      if (!graph || !nodeId) return nodeId ?? null;
      const target = graph.nodes.find((node) => node.id === nodeId);
      if (!target) return nodeId;

      const normalizedFile = normalizePath(target.file);
      const collapsedFolderPath = getCollapsedFolderAncestorForFile(
        normalizedFile,
        displayCollapsedFolderPathSet,
        workspaceRoot,
      );
      const collapsedFileGroupId = fileGroupIdByFile.get(normalizePath(target.file));
      if (collapsedFolderPath) {
        return `folder:${collapsedFolderPath}`;
      }

      if (target.kind === "file") {
        return collapsedFileGroupId ?? nodeId;
      }

      if (displayCollapsedFilePathSet.has(normalizedFile)) {
        return collapsedFileGroupId ?? nodeId;
      }

      const hasParent = Boolean(
        target.parentId && graph.nodes.some((node) => node.id === target.parentId),
      );
      return hasParent ? (target.parentId as string) : target.id;
    },
    [displayCollapsedFilePathSet, displayCollapsedFolderPathSet, externalResolution, fileGroupIdByFile, graph, workspaceRoot],
  );
  const searchHitIds = useMemo(
    () => getSearchHitIds(filteredGraph, searchQuery),
    [filteredGraph, searchQuery],
  );
  const visibleHighlightedNodeIds = useMemo(() => {
    if (!graph || !highlightedNodeIds?.length) return new Set<string>();
    return new Set(
      highlightedNodeIds
        .map((nodeId) => resolveVisibleNodeId(nodeId))
        .filter((nodeId): nodeId is string => Boolean(nodeId)),
    );
  }, [graph, highlightedNodeIds, resolveVisibleNodeId]);
  const visibleInspectorFocusNodeId = useMemo(() => {
    return resolveVisibleNodeId(inspectorFocusRequest?.nodeId);
  }, [inspectorFocusRequest?.nodeId, resolveVisibleNodeId]);
  const visibleSelectedNodeId = useMemo(() => {
    return resolveVisibleNodeId(selectedNodeId);
  }, [resolveVisibleNodeId, selectedNodeId]);
  const visibleTraceActiveNodeId = useMemo(() => {
    return resolveVisibleNodeId(traceActiveNodeId);
  }, [resolveVisibleNodeId, traceActiveNodeId]);
  const visibleRuntimeActiveNodeId = useMemo(() => {
    return resolveVisibleNodeId(runtimeActiveNodeId);
  }, [resolveVisibleNodeId, runtimeActiveNodeId]);
  const inspectorPulseRequest = useMemo(() => {
    if (!inspectorFocusRequest || !visibleInspectorFocusNodeId) return null;
    return {
      nodeId: inspectorFocusRequest.nodeId,
      visibleNodeId: visibleInspectorFocusNodeId,
      token: inspectorFocusRequest.token,
    };
  }, [inspectorFocusRequest, visibleInspectorFocusNodeId]);
  const tracePulseRequest = useMemo(() => {
    if (!traceVisible || traceCursor <= 0 || !traceActiveNodeId || !visibleTraceActiveNodeId) {
      return null;
    }
    return {
      nodeId: traceActiveNodeId,
      visibleNodeId: visibleTraceActiveNodeId,
      token: traceCursor,
    };
  }, [traceActiveNodeId, traceCursor, traceVisible, visibleTraceActiveNodeId]);
  const runtimePulseRequest = useMemo(() => {
    if (!runtimeFocusRequest || !visibleRuntimeActiveNodeId) return null;
    return {
      nodeId: runtimeFocusRequest.nodeId,
      visibleNodeId: visibleRuntimeActiveNodeId,
      token: runtimeFocusRequest.token,
    };
  }, [runtimeFocusRequest, visibleRuntimeActiveNodeId]);
  const focusPulseRequests = useMemo(
    () =>
      [
        focusPulseRequest,
        inspectorPulseRequest,
        tracePulseRequest,
        runtimePulseRequest,
      ].filter(
        (
          request,
        ): request is {
          nodeId: string;
          visibleNodeId: string;
          token: number;
        } => Boolean(request),
      ),
    [focusPulseRequest, inspectorPulseRequest, runtimePulseRequest, tracePulseRequest],
  );

  const singleSelectedId =
    selectedNodeIds.length === 1 && selectedNodeIds[0] === selectedNodeId ? selectedNodeId : null;
  const canFocusSelection = useMemo(() => {
    if (!singleSelectedId) return false;
    const node = filteredGraph?.nodes.find((candidate) => candidate.id === singleSelectedId);
    return Boolean(node && node.kind !== "file");
  }, [filteredGraph, singleSelectedId]);
  const focusCenterId = focusMode && canFocusSelection ? singleSelectedId : null;
  // Computed from the filtered graph, only when the center, the graph or the filter changes.
  const focusNeighborhood = useMemo(
    () => computeFocusNeighborhood(filteredGraph, focusCenterId),
    [filteredGraph, focusCenterId],
  );
  const focusPaused = isFocusPaused({
    traceVisible,
    runtimeSessionActive,
    runtimeActiveNodeId,
    flowHighlightId: highlightedEdgeId,
    exporting: false, // P24-B1: the export shows the current focus/highlight state
  });
  // P17-D.1 Edge Focus (WebGL): the focus set chooses which relations are drawn. It is presentation state from App;
  // the analyzed graph, filters and projection are untouched. Paused like Focus mode (trace, runtime debug, an
  // explicit flow highlight, export), so those keep their own emphasis; the set itself is kept and comes back.
  const edgeFocusTimes = useRef({ scopeMs: 0, computations: 0 });
  const edgeFocusScope = useMemo(() => {
    // The Edge Focus scope is a WebGL feature, except under D2, where Focus, Multi-Focus and Focus Detail are part of the contract on both renderers.
    if ((!activeWebgl && !visibilityOn) || focusPaused || isFocusEmpty(edgeFocus)) return null;
    const t0 = performance.now();
    const scope = computeFocusScope(filteredGraph, edgeFocus, workspaceRoot);
    edgeFocusTimes.current = { scopeMs: performance.now() - t0, computations: edgeFocusTimes.current.computations + 1 };
    return scope;
  }, [activeWebgl, edgeFocus, filteredGraph, focusPaused, visibilityOn, workspaceRoot]);
  // Regional reveal: the files the user made the subject explicitly. Read only: selection, Focus and the selected relation are never changed by the zoom.
  const regionalFiles = useMemo<ReadonlySet<string>>(() => {
    if (!scrollLinked || !graph) return EMPTY_PATHS;
    const out = new Set<string>();
    const byId = new Map(graph.nodes.map((n) => [n.id, n]));
    const addNode = (id: string) => {
      const n = byId.get(id);
      if (!n) { if (id.startsWith("folder:") || (fileGroupIdByFile.size && [...fileGroupIdByFile.values()].includes(id))) out.add(id); return; }
      const fid = fileGroupIdByFile.get(normalizePath(n.file));
      if (fid) out.add(fid);
    };
    for (const id of selectedNodeIds ?? []) addNode(id);
    if (selectedNodeId) addNode(selectedNodeId);
    for (const id of edgeFocusScope?.focusedNodeIds ?? []) addNode(id);
    if (selectedAggregate) {
      const edgeById = new Map(graph.edges.map((e) => [e.id, e]));
      for (const m of selectedAggregate.members) { const e = edgeById.get(m.id); if (e) { addNode(e.source); addNode(e.target); } }
    }
    return out.size ? out : EMPTY_PATHS;
  }, [edgeFocusScope, fileGroupIdByFile, graph, scrollLinked, selectedAggregate, selectedNodeId, selectedNodeIds]);
  // Edge Focus takes the place of Focus mode's neighbourhood while it has a scope (same display path: node classes,
  // aggregate "in focus" counts); Focus mode works as before otherwise.
  const activeFocus: FocusNeighborhood | null = useMemo(
    () => (edgeFocusScope
      ? { centerId: "", nodeIds: edgeFocusScope.nodeIds, edgeIds: edgeFocusScope.edgeIds }
      : focusPaused ? null : focusNeighborhood),
    [edgeFocusScope, focusNeighborhood, focusPaused],
  );
  const focusUiState = getFocusUiState(focusMode, Boolean(focusNeighborhood), focusPaused);

  // P17-B: one node builder for the Structure pass (the user's group state) and the Overview pass (projected file
  // state); everything but the file sets is shared, so both passes describe the same graph.
  const buildNodesFor = useCallback(
    (
      files: { collapsed: Set<string>; collapsing: Set<string>; expanding: Set<string> },
      folders: { collapsed: Set<string>; collapsing: Set<string>; expanding: Set<string> } = {
        collapsed: collapsedFolderPathSet,
        collapsing: collapsingFolderPathSet,
        expanding: expandingFolderPathSet,
      },
    ) =>
      toReactFlowNodes(
        filteredGraph,
        searchHitIds,
        analysisDiagnostics,
        visibleHighlightedNodeIds,
        selectedNodeIds,
        files.collapsed,
        files.collapsing,
        files.expanding,
        folders.collapsed,
        folders.collapsing,
        folders.expanding,
        workspaceRoot,
        traceActiveNodeId,
        runtimeActiveNodeId,
        focusPulseRequests,
        (nodeId, visibleNodeId, options) => {
          if (handleGraphDebuggerPickClick(nodeId)) return;
          const target = graph?.nodes.find((node) => node.id === nodeId);
          pushWebviewDebugEvent("canvas.embedded-node.click", {
            nodeId,
            visibleNodeId,
            nodeKind: target?.kind ?? null,
            filePath: target?.file ?? null,
            isExternal: target?.kind === "external",
            toggle: options?.toggle ?? false,
            focusOffsetY: options?.focusOffsetY ?? 0,
            ...getGraphCounts(graph),
          });
          setFocusPulseRequest((current) => ({
            nodeId,
            visibleNodeId,
            token: (current?.token ?? 0) + 1,
          }));
          onSelectNode(nodeId, options);
          // The click's camera move is the one camera move of this click: a layout change it causes (Focus Detail) does not add a compensation move of its own.
          if (adaptiveOnRef.current) cameraIntentUntilRef.current = Date.now() + 900;
          setCanvasFocusRequest((current) => ({
            visibleNodeId,
            token: (current?.token ?? 0) + 1,
            focusOffsetY: options?.focusOffsetY,
            toggle: options?.toggle,
          }));
        },
        (nodeId) => {
          const target = graph?.nodes.find((node) => node.id === nodeId);
          pushWebviewDebugEvent("canvas.embedded-node.doubleClick", {
            nodeId,
            nodeKind: target?.kind ?? null,
            filePath: target?.file ?? null,
          });
          cancelCanvasFocus();
          if (!target) return;
          onOpenNode?.(target);
        },
        (nodeId, event) => {
          const target = graph?.nodes.find((node) => node.id === nodeId);
          pushWebviewDebugEvent("canvas.file-group.select", {
            nodeId,
            nodeKind: target?.kind ?? null,
            filePath: target?.file ?? null,
            ...getGraphCounts(graph),
          });
          if (visibilityOn) { selectOnGroupClick(nodeId, event); return; }
          onSelectNode(nodeId);
        },
        (nodeId, event) => {
          pushWebviewDebugEvent("canvas.folder-group.select", {
            nodeId,
            ...getGraphCounts(graph),
          });
          if (visibilityOn) { selectOnGroupClick(nodeId, event); return; }
          onSelectNode(nodeId);
        },
        handleToggleFileGroup,
        handleToggleFolderGroup,
        layoutProfile,
      ),
    [
      analysisDiagnostics,
      cancelCanvasFocus,
      collapsedFolderPathSet,
      collapsingFolderPathSet,
      expandingFolderPathSet,
      filteredGraph,
      graph,
      handleGraphDebuggerPickClick,
      handleToggleFileGroup,
      handleToggleFolderGroup,
      onOpenNode,
      onSelectNode,
      selectedNodeIds,
      traceActiveNodeId,
      runtimeActiveNodeId,
      searchHitIds,
      focusPulseRequests,
      visibleHighlightedNodeIds,
      selectOnGroupClick,
      visibilityOn,
      workspaceRoot,
      layoutProfile,
    ],
  );
  const structureCollapsedFilePaths = semanticLod === null ? collapsedFilePathSet : explicitCollapsedFilePathSet;
  const structureCollapsedFolderPaths = semanticLod === null ? collapsedFolderPathSet : explicitCollapsedFolderPathSet;
  const structureNodes = useMemo(
    () =>
      measureProfile(
        () => buildNodesFor({ collapsed: structureCollapsedFilePaths, collapsing: collapsingFilePathSet, expanding: expandingFilePathSet }, { collapsed: structureCollapsedFolderPaths, collapsing: collapsingFolderPathSet, expanding: expandingFolderPathSet }),
        (duration) => { profileTimes.current.nodesMs = duration; },
      ),
    [buildNodesFor, structureCollapsedFilePaths, collapsingFilePathSet, expandingFilePathSet, structureCollapsedFolderPaths, collapsingFolderPathSet, expandingFolderPathSet],
  );
  const graphNodeById = useMemo(
    () => new Map((filteredGraph?.nodes ?? []).map((node) => [node.id, node])),
    [filteredGraph],
  );
  // File / Folder level summaries: what the current graph contains per file and folder (never more than analyzed).
  const levelSummaries = useMemo(() => {
    if (!viewProjected || !filteredGraph) return null;
    const nodesByFile = new Map<string, GraphNode[]>();
    for (const node of filteredGraph.nodes) {
      const key = normalizePath(node.file);
      const list = nodesByFile.get(key) ?? [];
      if (node.kind !== "file") list.push(node);
      nodesByFile.set(key, list);
    }
    const folderTotals = new Map<string, { files: number; elements: number }>();
    for (const [file, list] of nodesByFile) {
      for (const folder of getFolderPathChain(folderKeyForFile(file), workspaceRoot)) {
        const t = folderTotals.get(folder) ?? { files: 0, elements: 0 };
        t.files += 1;
        t.elements += list.length;
        folderTotals.set(folder, t);
      }
    }
    return {
      file: (file: string) => summarizeFile(nodesByFile.get(normalizePath(file)) ?? []),
      folder: (folder: string) => {
        const t = folderTotals.get(folder);
        return t ? summarizeFolder(t.files, t.elements) : undefined;
      },
    };
  }, [filteredGraph, viewProjected, workspaceRoot]);
  // The same per-file summaries for the scroll-linked closed look while Symbol is applied (levelSummaries is built only for File / Folder).
  const fileSummaries = useMemo(() => {
    if (!scrollLinked || !filteredGraph || levelSummaries) return levelSummaries?.file ?? null;
    const nodesByFile = new Map<string, GraphNode[]>();
    for (const node of filteredGraph.nodes) {
      const key = normalizePath(node.file);
      const list = nodesByFile.get(key) ?? [];
      if (node.kind !== "file") list.push(node);
      nodesByFile.set(key, list);
    }
    return (file: string) => summarizeFile(nodesByFile.get(normalizePath(file)) ?? []);
  }, [filteredGraph, levelSummaries, scrollLinked]);
  const projectionTimes = useRef({ levelMs: 0, detailMs: 0, levelPasses: 0 });
  // File / Folder pass: the same builder with the level's collapsed files and folders (user state included),
  // anchored to the Symbol layout (no relayout), and group headers carrying their summary. Computed only while one
  // of these levels is applied; a manual level never recomputes it on pan or zoom.
  const levelNodes = useMemo(() => {
    if (!viewProjected || !levelSummaries) return null;
    return measureProfile(() => {
      projectionTimes.current.levelPasses++;
      const projected = buildNodesFor(
        { collapsed: displayCollapsedFilePathSet, collapsing: EMPTY_PATHS, expanding: EMPTY_PATHS },
        { collapsed: displayCollapsedFolderPathSet, collapsing: EMPTY_PATHS, expanding: EMPTY_PATHS },
      );
      // P17-E: the level's own canonical layout (its collapsed groups packed), not the Symbol layout: hidden symbols
      // keep no space. The user's place is kept by the camera (layout anchor), not by pinning positions.
      const center = fixedGeometry === "d2";
      const summarised = projected.map((node) => {
        if (node.type === "fileGroup") {
          const data = node.data as FileGroupData;
          return data.collapsed ? { ...node, data: { ...data, summary: levelSummaries.file(data.file), ...(center ? { centerLabel: true } : {}) } as CanvasNodeData } : node;
        }
        if (node.type === "folderGroup") {
          const data = node.data as FolderGroupData;
          return { ...node, data: { ...data, summary: levelSummaries.folder(data.path), ...(center && data.collapsed ? { centerLabel: true } : {}) } as CanvasNodeData };
        }
        return node;
      });
      // B7 experiment (Visibility): the Symbol layout's geometry is kept for every layer; only the nodes the projection leaves out are gone.
      return fixedGeometry !== "off" ? anchorToLayout(summarised, structureNodes, { keepGroupSizes: true }) : summarised;
    }, (duration) => { projectionTimes.current.levelMs = duration; });
  }, [buildNodesFor, displayCollapsedFilePathSet, displayCollapsedFolderPathSet, fixedGeometry, levelSummaries, structureNodes, viewProjected]);
  // Detail pass: the Structure layout with each function's and method's signature (as the Inspector shows it) in
  // the secondary line. Cards keep their size (the line ellipsizes), so nothing moves: `sizeCaption` keeps the
  // Symbol caption as what sizes a plain card in WebGL (src/shared/cardGeometry.ts cardSizingCaption).
  const detailNodes = useMemo(() => {
    if (semanticLod !== "detail") return null;
    return measureProfile(() => structureNodes.map((node) => {
      if (node.type !== "code") return node;
      const data = node.data as CodeNodeData;
      const own = graphNodeById.get(node.id);
      const signature = own ? formatSignature(own) : null;
      // Q5: the signature takes the place of the location in this caption, the decorators stay after it
      const childItems = data.childItems?.map((child) => {
        const c = graphNodeById.get(child.id);
        const childSignature = c ? formatSignature(c) : null;
        return childSignature ? { ...child, subtitle: withDecorators(childSignature, c!) } : child;
      });
      return { ...node, data: { ...data, subtitle: signature && own ? withDecorators(signature, own) : data.subtitle, sizeCaption: data.sizeCaption ?? data.subtitle, childItems } as CanvasNodeData };
    }), (duration) => { projectionTimes.current.detailMs = duration; });
  }, [graphNodeById, semanticLod, structureNodes]);
  const baseUnexpandedNodes = levelNodes ?? detailNodes ?? structureNodes;
  // Scroll-linked zoom: while Symbol is applied each file also carries what its closed look says (the summary), so the scene can draw the File picture from the Symbol data (0 %).
  const unexpandedNodes = useMemo(() => {
    if (!scrollLinked || semanticLod !== "symbol" || !fileSummaries) return baseUnexpandedNodes;
    return baseUnexpandedNodes.map((node) => {
      if (node.type !== "fileGroup") return node;
      const data = node.data as FileGroupData;
      return { ...node, data: { ...data, closedLook: { summary: fileSummaries(data.file) } } as CanvasNodeData };
    });
  }, [baseUnexpandedNodes, fileSummaries, scrollLinked, semanticLod]);
  // Adaptive, React Flow: measure the cards' real room for an enlarged name the way WebGL does (the same pure builder, webgl/model.ts nameRoom, and the same style probe, on the node arrays
  // React Flow draws), so the layer decision gets the same input in both renderers (docs/post-study/LAYER-PARITY.md). Once per layout change, after it has settled; text is measured on a
  // canvas, no DOM layout is read. Lazy-loaded: only React Flow with the adaptive policy pays for it.
  useEffect(() => {
    if (activeWebgl || !adaptiveOn) return;
    let cancelled = false;
    let probe: { dispose: () => void } | null = null;
    const timer = window.setTimeout(async () => {
      const host = canvasFlowRef.current;
      if (!host) return;
      const [model, probeModule] = await Promise.all([import("../webgl/model"), import("../webgl/styleProbe")]);
      if (cancelled || !canvasFlowRef.current) return;
      const styleProbe = new probeModule.StyleProbe(host);
      probe = styleProbe;
      const rooms: number[] = [];
      for (const v of model.buildVNodes(unexpandedNodes as unknown as FlowNode[], styleProbe).values()) if (v.kind === "code" && v.nameRoom !== undefined && !v.collapsed) rooms.push(v.nameRoom);
      styleProbe.dispose();
      probe = null;
      const room = cardRoomStats(rooms);
      if (room) setCardRoom((prev) => (prev && prev.p25 === room.p25 && prev.median === room.median ? prev : room));
    }, 150);
    return () => { cancelled = true; window.clearTimeout(timer); probe?.dispose(); };
  }, [activeWebgl, adaptiveOn, unexpandedNodes]);
  // B7 Focus Detail (adaptive policy, Symbol level): the explicitly focused cards are drawn in their Detail form and the layout
  // makes room for them (expansionLayout.ts: only what they would overlap moves). A function or interface card shows its
  // parameters and return type; a class card shows each member's signature in its rows (a focused method stands for its class).
  // Connected neighbours are not focused and do not expand. No focus: the canonical layout, as it was.
  // Q1: the functions whose JSX structure the user opened in their Focus Detail card (folded unless asked for)
  const [jsxOpen, setJsxOpen] = useState<ReadonlySet<string>>(() => new Set());
  const focusDetailNodes = useMemo(() => {
    // Focus Detail follows the Focus of a card that is shown. Adaptive: at the Symbol layer; D2: at every layer (a Symbol shown by Show at the File or Folder layer is a Symbol too;
    // a focused node whose card is hidden resolves to its group, which is no card, and is skipped below).
    if (!focusDetailApplies(adaptiveOn, semanticLod, visibilityOn) || !edgeFocusScope || edgeFocusScope.focusedNodeIds.size === 0) return null;
    return measureProfile(() => {
      const cardIds = focusDetailTargets(edgeFocusScope.focusedNodeIds, (id) => resolveVisibleNodeId(id));
      const byId = new Map(unexpandedNodes.map((node) => [node.id, node]));
      const content = new Map<string, DetailContent>();
      const classCards = new Set<string>();
      for (const id of cardIds) {
        const node = byId.get(id);
        if (!node || node.type !== "code") continue;
        if ((node.data as CodeNodeData).childItems?.length) { classCards.add(id); continue; }
        const own = graphNodeById.get(id);
        const c = own ? detailContentOf(own, { jsxOpen: jsxOpen.has(id) }) : null;
        if (c) content.set(id, c);
      }
      if (!content.size && !classCards.size) return null;
      const base = classCards.size
        ? unexpandedNodes.map((node) => {
          if (!classCards.has(node.id)) return node;
          const data = node.data as CodeNodeData;
          const childItems = data.childItems?.map((child) => {
            const c = graphNodeById.get(child.id);
            const signature = c ? formatSignature(c) : null;
            return signature ? { ...child, subtitle: withDecorators(signature, c!) } : child;
          });
          return { ...node, data: { ...data, sizeCaption: data.sizeCaption ?? data.subtitle, childItems } as CanvasNodeData };
        })
        : unexpandedNodes;
      return content.size ? expandFocusedNodes(base, content).nodes : base;
    }, (duration) => { projectionTimes.current.detailMs = duration; });
  }, [adaptiveOn, edgeFocusScope, graphNodeById, jsxOpen, resolveVisibleNodeId, semanticLod, unexpandedNodes, visibilityOn]);
  const nodes = focusDetailNodes ?? unexpandedNodes;
  // React Flow D2: a group that was just shown reveals its cards with the Wipe (the state is already committed; this is its picture).
  useEffect(() => {
    const pending = rfWipeShowRef.current;
    if (!pending || activeWebgl || !visibilityOn) return;
    const id = pending.id;
    const geo = rfGroupCards(id);
    const holder = canvasFlowRef.current?.querySelector<HTMLElement>(".react-flow__nodes");
    if (!geo || !holder) return;
    const cards: WipeCard[] = [];
    for (const c of geo.cards) {
      const el = holder.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(c.id)}"]`);
      if (el) cards.push({ el, left: c.left, width: c.width });
    }
    if (!cards.length) return;
    rfWipeShowRef.current = null;
    const gb = layoutBoxesRef.current.get(id);
    const groupEl = holder.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(id)}"]`);
    if (groupEl && gb) cards.push({ el: groupEl, left: gb.x, width: gb.w });
    const old = pending.oldLook;
    runGroupWipe(id, geo.left, geo.right, cards, false, prefersReducedMotion(), () => old?.el.remove(), old ? [old] : []);
  }, [nodes, activeWebgl, visibilityOn, rfGroupCards]);
  // Sets a class on each drawn node. Collapsed groups and class cards stand for the members
  // they hide, and the groups around a kept node stay readable.
  const focusedDisplayNodes = useMemo(() => {
    if (!activeFocus) return nodes;
    const parentById = new Map(nodes.map((node) => [node.id, node.parentNode]));
    // P17-D.1: Edge Focus has several centers (its focused nodes and groups, by their drawn representative); the
    // ends of explicitly focused relations are emphasised. Unrelated nodes are dimmed less than Focus mode's
    // context (cgFocus--dim), so their text stays readable.
    const centers = new Set<string>();
    const emphasised = new Set<string>();
    if (edgeFocusScope) {
      for (const id of edgeFocusScope.focusedNodeIds) {
        const visibleId = resolveVisibleNodeId(id);
        if (visibleId) centers.add(visibleId);
      }
      for (const id of edgeFocusScope.explicitEndpointIds) {
        const visibleId = resolveVisibleNodeId(id);
        if (visibleId) emphasised.add(visibleId);
      }
    } else {
      const centerVisibleId = resolveVisibleNodeId(activeFocus.centerId);
      if (centerVisibleId) centers.add(centerVisibleId);
    }
    const kept = new Set<string>();
    for (const id of [...activeFocus.nodeIds, ...(edgeFocusScope?.focusedNodeIds ?? [])]) {
      for (
        let visibleId = resolveVisibleNodeId(id) ?? undefined;
        visibleId && !kept.has(visibleId);
        visibleId = parentById.get(visibleId)
      ) {
        kept.add(visibleId);
      }
    }
    const unrelated = edgeFocusScope ? "dim" : "context";
    // Adaptive, Foveated Focus: a plain card directly connected to the focus says how (`calls save`, `called by process +1`) in its caption, in place of its location, while the caption is shown
    // (the caption policy hides it at the low zoom steps). The union of all Focus targets (Multi-Focus) counts as the focus; the card keeps its size (sizeCaption); classes and groups are not changed.
    const focusedAnalysed = new Set<string>();
    if (adaptiveOn && graph) {
      for (const id of edgeFocusScope ? edgeFocusScope.focusedNodeIds : [activeFocus.centerId]) if (graphNodeById.has(id)) focusedAnalysed.add(id);
    }
    const scopeEdges = focusedAnalysed.size && graph ? graph.edges.filter((e) => activeFocus.edgeIds.has(e.id)) : [];
    return nodes.map((node) => {
      const state = centers.has(node.id) ? "center" : kept.has(node.id) ? "connected" : unrelated;
      const data = node.data as CodeNodeData;
      const childItems =
        node.type === "code" && data.childItems?.length && !(edgeFocusScope ? edgeFocusScope.focusedNodeIds.has(node.id) : node.id === activeFocus.centerId)
          ? data.childItems.map((child) => ({
              ...child,
              focusContext: !activeFocus.nodeIds.has(child.id),
            }))
          : undefined;
      const highlight = node.type === "code" && emphasised.has(node.id) && !data.highlighted;
      const relation = state === "connected" && node.type === "code" && !data.childItems?.length && focusedAnalysed.size && graphNodeById.has(node.id)
        ? connectedRelationText(node.id, focusedAnalysed, scopeEdges, (id) => graphNodeById.get(id)?.name)
        : null;
      const caption = relation ? `${splitSymbolCaption(data.subtitle).kind ?? data.kind} - ${relation}` : null;
      return {
        ...node,
        className: `cgFocus--${state}`,
        data: childItems || highlight || caption
          ? ({ ...data, ...(childItems ? { childItems } : {}), ...(highlight ? { highlighted: true } : {}), ...(caption ? { subtitle: caption, sizeCaption: data.sizeCaption ?? data.subtitle } : {}) } as CanvasNodeData)
          : node.data,
      };
    });
  }, [activeFocus, adaptiveOn, edgeFocusScope, graph, graphNodeById, nodes, resolveVisibleNodeId]);
  // Adaptive: the shared focus emphasis table reaches the React Flow stylesheet (and the WebGL probe, which reads the same variables) as variables on the canvas root.
  useEffect(() => {
    const root = canvasFlowRef.current;
    if (!root || !adaptiveOn) return;
    const vars = focusEmphasisVars(FOCUS_EMPHASIS_ADAPTIVE);
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
    root.dataset.focusEmphasis = "adaptive";
    return () => { for (const k of Object.keys(vars)) root.style.removeProperty(k); delete root.dataset.focusEmphasis; };
  }, [adaptiveOn, hasData]);
  const architectureActive = Boolean(architectureMode && architectureView);
  const architectureSelectedIds = useMemo(
    () => [...new Set([...(selectedNodeId ? [selectedNodeId] : []), ...selectedNodeIds])],
    [selectedNodeId, selectedNodeIds],
  );
  const validArchitectureSelectedIds = useMemo(() => {
    const graphIds = new Set(graph?.nodes.map((node) => node.id) ?? []);
    const visibleIds = new Set(nodes.map((node) => node.id));
    return architectureSelectedIds.filter((id) => graphIds.has(id) || visibleIds.has(id));
  }, [architectureSelectedIds, graph, nodes]);
  const hasArchitectureSelection = validArchitectureSelectedIds.length > 0 || Boolean(architectureExplorerSelection);
  const architectureSelectedUnits = useMemo(
    () => architectureActive && architectureView && workspaceRoot
      ? architectureSelectionUnits(architectureView, workspaceRoot, validArchitectureSelectedIds)
      : new Set<string>(),
    [architectureActive, validArchitectureSelectedIds, architectureView, workspaceRoot],
  );
  const architectureCyclePathUnits = useMemo(() => new Set(architectureExplorerSelection?.pathUnits ?? []), [architectureExplorerSelection]);
  const architectureCycleContextUnits = useMemo(() => new Set(architectureExplorerSelection?.pathUnits
    ? architectureExplorerSelection.sccUnits.filter((unit) => !architectureCyclePathUnits.has(unit))
    : []), [architectureCyclePathUnits, architectureExplorerSelection]);
  const architectureVisuals = useMemo(
    () => architectureActive && architectureView ? architectureNodeVisuals(architectureView.report, architectureMetric) : new Map<string, ArchitectureNodeVisual>(),
    [architectureActive, architectureMetric, architectureView],
  );
  const architectureEmphasis = useMemo(
    () => architectureActive && architectureView
      ? (() => {
        const selected = new Set([...architectureSelectedUnits, ...(architectureExplorerSelection?.units ?? [])]);
        const emphasis = architectureDependencyEmphasis(architectureView.report, architectureMetric, selected);
        if (architectureExplorerSelection?.pathUnits) {
          emphasis.units = new Set([...architectureSelectedUnits, ...architectureExplorerSelection.pathUnits]);
        }
        if (architectureExplorerSelection?.pathPairs.length) {
          emphasis.pairs = new Map(architectureExplorerSelection.pathPairs.map(([source, target]) => [architecturePairKey(source, target), "cycle" as const]));
        }
        return emphasis;
      })()
      : { units: new Set<string>(), pairs: new Map<string, ArchitecturePairRole>(), selectedSccs: new Set<number>() },
    [architectureActive, architectureExplorerSelection, architectureMetric, architectureSelectedUnits, architectureView],
  );
  const displayNodes = useMemo(() => {
    if (!architectureActive || !architectureView || !workspaceRoot) return focusedDisplayNodes;
    const level = architectureView.report.level;
    const decorate = (node: Node<CanvasNodeData>, data: CanvasNodeData): CanvasNodeData => {
      let unit: string | null = null;
      let isUnmappedRepresentative = false;
      if (level === "symbol") {
        if (node.type === "code") {
          unit = architectureView.nodeUnits.get(node.id) ?? null;
          isUnmappedRepresentative = !unit;
        }
      } else if (level === "file" && node.type === "fileGroup") {
        unit = architectureFileUnit((data as FileGroupData).file, workspaceRoot);
        isUnmappedRepresentative = !unit;
      } else if (level === "folder" && node.type === "folderGroup") {
        unit = architectureFolderUnit((data as FolderGroupData).path, workspaceRoot);
        isUnmappedRepresentative = !unit;
      }
      const visual = unit ? architectureVisuals.get(unit) ?? null : null;
      const unmapped: ArchitectureNodeVisual | null = !visual && isUnmappedRepresentative
        ? { state: "unmapped", value: null, coverage: "unmapped", title: `${node.id}: no single ${level} Architecture unit maps to this visual representative.` }
        : null;
      const nodeVisual = visual ?? unmapped;
      if (!nodeVisual) return data;
      const codeRows = level === "symbol" && node.type === "code" ? (data as CodeNodeData).childItems ?? [] : [];
      const selectedChild = codeRows.some((child) => validArchitectureSelectedIds.includes(child.id));
      const relatedChild = codeRows.some((child) => {
        const childUnit = architectureView.nodeUnits.get(child.id);
        return Boolean(childUnit && architectureEmphasis.units.has(childUnit));
      });
      const selectedRepresentative = Boolean(validArchitectureSelectedIds.includes(node.id) || (!selectedChild && node.selected) || validArchitectureSelectedIds.some((id) => resolveVisibleNodeId(id) === node.id));
      const pathChild = codeRows.some((child) => architectureCyclePathUnits.has(architectureView.nodeUnits.get(child.id) ?? ""));
      const contextChild = codeRows.some((child) => architectureCycleContextUnits.has(architectureView.nodeUnits.get(child.id) ?? ""));
      const emphasis = (unit && architectureSelectedUnits.has(unit)) || (!unit && selectedRepresentative)
        ? "selected"
        : (unit && architectureEmphasis.units.has(unit)) || selectedChild || relatedChild
          ? "related"
          : hasArchitectureSelection ? "dim" : null;
      return {
        ...data,
        architectureClass: [architectureVisualClass(nodeVisual, emphasis), unit && architectureCyclePathUnits.has(unit) ? "cgArchitecture--cycle-path-unit" : pathChild ? "cgArchitecture--cycle-path-container" : "", unit && architectureExplorerSelection?.pathStartUnit === unit ? "cgArchitecture--cycle-path-terminal" : "", unit && architectureCycleContextUnits.has(unit) ? "cgArchitecture--cycle-context-unit" : contextChild ? "cgArchitecture--cycle-context-container" : ""].filter(Boolean).join(" "),
        architectureTitle: `${nodeVisual.title}${unit && architectureExplorerSelection?.pathStartUnit === unit ? "; cycle starts and closes here" : unit && architectureCyclePathUnits.has(unit) ? "; selected cycle path unit" : unit && architectureCycleContextUnits.has(unit) ? "; other unit in the selected SCC" : ""}`,
        architectureLabel: architectureValueLabel(architectureMetric, nodeVisual),
      } as CanvasNodeData;
    };
    return focusedDisplayNodes.map((node) => {
      const data = node.data as CanvasNodeData;
      let nextData = decorate(node, data);
      if (level === "symbol" && node.type === "code" && (data as CodeNodeData).childItems?.length) {
        const childItems = (data as CodeNodeData).childItems!.map((child) => {
          const unit = architectureView.nodeUnits.get(child.id) ?? null;
          const visual = unit ? architectureVisuals.get(unit) ?? null : null;
          if (!visual) return { ...child, architectureClass: "cgArchitecture--unmapped", architectureTitle: `${child.id}: no Architecture unit mapping.` };
          const selectedRow = Boolean(child.selected || validArchitectureSelectedIds.includes(child.id));
          const emphasis = (unit && architectureSelectedUnits.has(unit)) || (!unit && selectedRow) ? "selected" : unit && architectureEmphasis.units.has(unit) ? "related" : hasArchitectureSelection ? "dim" : null;
          const cycleClass = [unit && architectureCyclePathUnits.has(unit) ? "cgArchitecture--cycle-path-unit" : "", unit && architectureExplorerSelection?.pathStartUnit === unit ? "cgArchitecture--cycle-path-terminal" : "", unit && architectureCycleContextUnits.has(unit) ? "cgArchitecture--cycle-context-unit" : ""].filter(Boolean).join(" ");
          const cycleTitle = unit && architectureExplorerSelection?.pathStartUnit === unit ? "; cycle starts and closes here" : unit && architectureCyclePathUnits.has(unit) ? "; selected cycle path unit" : unit && architectureCycleContextUnits.has(unit) ? "; other unit in the selected SCC" : "";
          return { ...child, architectureClass: [architectureVisualClass(visual, emphasis), cycleClass].filter(Boolean).join(" "), architectureTitle: `${visual.title}${cycleTitle}`, architectureLabel: architectureValueLabel(architectureMetric, visual) };
        });
        nextData = { ...nextData, childItems } as CanvasNodeData;
      }
      return nextData === data ? node : { ...node, data: nextData };
    });
  }, [architectureActive, architectureCycleContextUnits, architectureCyclePathUnits, architectureEmphasis.units, architectureExplorerSelection, architectureMetric, architectureSelectedUnits, architectureView, architectureVisuals, focusedDisplayNodes, hasArchitectureSelection, resolveVisibleNodeId, validArchitectureSelectedIds, workspaceRoot]);
  const graphDebuggerDisplayNodes = useMemo(() => {
    if ((!graphDebuggerMode || !graphDebuggerVisual) && !graphDebuggerPickingEndpoint) return displayNodes;
    const visual = graphDebuggerMode ? graphDebuggerVisual : null;
    const related = new Set(visual?.nodeIds ?? []);
    for (const id of visual?.nodeIds ?? []) { const representative = resolveVisibleNodeId(id); if (representative) related.add(representative); }
    const startDisplayId = resolveVisibleNodeId(visual?.startId ?? null), endDisplayId = resolveVisibleNodeId(visual?.endId ?? null);
    const decorate = <T extends { architectureClass?: string; architectureTitle?: string; architectureLabel?: string }>(id: string, data: T): T => {
      const isStart = id === visual?.startId || id === startDisplayId, isEnd = id === visual?.endId || id === endDisplayId;
      const pickingHover = Boolean(graphDebuggerPickingEndpoint && graphDebuggerPickHoverId === id && graphDebuggerPickableNodeIds?.has(id));
      const classes = [visual ? !related.has(id) ? "cgGraphDebugger--dim" : "cgGraphDebugger--related" : "", visual?.phase === "candidate" ? "cgGraphDebugger--candidate" : "", pickingHover ? "cgEndpointPick--hover" : "", isStart ? "cgGraphDebugger--start" : "", isEnd ? "cgGraphDebugger--end" : ""].filter(Boolean).join(" ");
      const label = isStart && isEnd ? "START / END" : isStart ? "START" : isEnd ? "END" : undefined;
      const reachabilityLabel = visual?.mode === "from-start" ? `${visual.phase === "candidate" ? "Candidate preview: " : ""}Statically reachable from Start in current GraphPayload` : visual?.mode === "to-end" ? `${visual.phase === "candidate" ? "Candidate preview: " : ""}Can statically reach End in current GraphPayload` : undefined;
      return { ...data, architectureClass: [data.architectureClass, classes].filter(Boolean).join(" "), architectureTitle: [data.architectureTitle, label, reachabilityLabel].filter(Boolean).join(" · "), architectureLabel: label ?? data.architectureLabel };
    };
    return displayNodes.map((node) => {
      const data = node.data as CodeNodeData | FileGroupData | FolderGroupData;
      let next = decorate(node.id, data);
      if (node.type === "code" && (data as CodeNodeData).childItems?.length) {
        next = { ...next, childItems: (data as CodeNodeData).childItems!.map((child) => decorate(child.id, child)) } as unknown as typeof next;
      }
      return { ...node, data: next };
    });
  }, [displayNodes, graphDebuggerMode, graphDebuggerVisual, graphDebuggerPickingEndpoint, graphDebuggerPickHoverId, graphDebuggerPickableNodeIds, resolveVisibleNodeId]);
  // React Flow rebuilds controlled node internals on decoration updates. Preserve the
  // last measured box: unchanged DOM sizes do not trigger a new ResizeObserver event.
  const { nodes: compatibilityNodes, onNodesChange: handleCompatibilityNodesChange } = useMeasuredNodes(
    graphDebuggerDisplayNodes,
    !activeWebgl,
  );
  const nodeTopologyKey = useMemo(
    () =>
      nodes
        .map((node) => `${node.id}:${node.parentNode ?? ""}`)
        .sort()
        .join("|"),
    [nodes],
  );

  const nodeNameById = useMemo(
    () => new Map((graph?.nodes ?? []).map((node) => [node.id, node.name])),
    [graph],
  );
  // P17-D.1 Focus bar entries: every focus target with a readable name (a target outside the current graph keeps its
  // ID as name until the next prune).
  const focusTargets = useMemo<FocusTarget[]>(() => {
    if (!edgeFocus || isFocusEmpty(edgeFocus)) return [];
    const edgeById = new Map((graph?.edges ?? []).map((e) => [e.id, e]));
    const nodeLabel = (id: string) => {
      if (id.startsWith("folder:")) return `${id.slice(7).split("/").filter(Boolean).pop() ?? id}/`;
      return nodeNameById.get(id) ?? id;
    };
    return [
      ...edgeFocus.nodes.map((id): FocusTarget => ({ type: "node", id, label: nodeLabel(id), ...(graphNodeById.get(id)?.jsxOutline?.items.length ? { jsx: { open: jsxOpen.has(id) } } : {}) })),
      ...edgeFocus.edges.map((id): FocusTarget => {
        const e = edgeById.get(id);
        return { type: "edge", id, label: e ? `${nodeLabel(e.source)} → ${nodeLabel(e.target)}` : id, kind: e?.kind };
      }),
    ];
  }, [edgeFocus, graph, graphNodeById, jsxOpen, nodeNameById]);
  const edgeProjection = useMemo(
    () =>
      measureProfile(() => projectEdges(
        filteredGraph,
        displayCollapsedFilePathSet,
        displayCollapsedFolderPathSet,
        workspaceRoot,
      ), (duration) => { profileTimes.current.drawnEdgesMs = duration; }),
    [displayCollapsedFilePathSet, displayCollapsedFolderPathSet, filteredGraph, workspaceRoot],
  );
  const drawnEdges = edgeProjection.drawn;
  // Representatives with the user's group state, and with the projection: what the semantic level hides (and why).
  const userProjection = useMemo(
    () => projectNodes(filteredGraph, collapsedFilePathSet, collapsedFolderPathSet, workspaceRoot),
    [collapsedFilePathSet, collapsedFolderPathSet, filteredGraph, workspaceRoot],
  );
  // P17-D.1: the effective visible edges. Under Edge Focus only drawn edges holding a relation in scope are passed on,
  // so a hidden edge has no geometry, arrowhead, label, badge, hit target or hover in the renderer. The projection
  // (members, counts, partition) is not changed; an aggregate's badge shows "N in focus" of its total.
  const visibleEdges = useMemo(() => visibleDrawnEdges(drawnEdges, edgeFocusScope), [drawnEdges, edgeFocusScope]);
  const architectureEdgeModel = useMemo(() => {
    const roles = new Map<string, ArchitecturePairRole>();
    const selections = new Map<string, AggregateSelection>();
    const result: DrawnEdge[] = [];
    if (!architectureActive || !architectureView || !graph || !workspaceRoot) {
      return { edges: result, roles, selections, unrepresented: 0, visiblePairs: [] as string[] };
    }
    const targetRoles = hasArchitectureSelection
      ? architectureEmphasis.pairs
      : architectureOverviewEdgeRoles(architectureView.report, architectureMetric);
    if (targetRoles.size === 0) return { edges: result, roles, selections, unrepresented: 0, visiblePairs: [] as string[] };
    const level = architectureView.report.level;
    const eligibleIds = architectureRelationMemberIds(graph, workspaceRoot, level, POLICIES[architecturePolicy]);
    const allDisplayNodes = new Map(displayNodes.map((node) => [node.id, node]));
    const nodeIsVisible = (node: Node<CanvasNodeData>) => {
      if (node.hidden) return false;
      let parentId = node.parentNode;
      for (let guard = 0; parentId && guard < 64; guard++) {
        const parent = allDisplayNodes.get(parentId);
        if (!parent || parent.hidden || (parent.data as { collapsed?: boolean } | undefined)?.collapsed) return false;
        parentId = parent.parentNode;
      }
      return true;
    };
    const nodeById = new Map([...allDisplayNodes].filter(([, node]) => nodeIsVisible(node)));
    const nodesByUnit = new Map<string, string[]>();
    if (level !== "symbol") {
      for (const node of nodeById.values()) {
        const unit = architectureNodeUnit(architectureView, workspaceRoot, { id: node.id, type: node.type, data: node.data as Record<string, unknown> });
        if (unit) nodesByUnit.set(unit, [...(nodesByUnit.get(unit) ?? []), node.id]);
      }
    }
    const symbolEndpoint = (edge: DrawnEdge, memberId: string, unit: string, end: "source" | "target") => {
      const nodeId = end === "source" ? edge.source : edge.target;
      const handle = end === "source" ? edge.sourceHandleId : edge.targetHandleId;
      const node = nodeById.get(nodeId);
      if (!node) return null;
      if (nodeId === memberId && node.type === "code" && architectureView.nodeUnits.get(memberId) === unit) {
        return { nodeId, handle: handle ?? (end === "source" ? "out-control" : "in-control") };
      }
      const rows = (node.data as CodeNodeData).childItems ?? [];
      const childHandle = end === "source"
        ? handle === `out-child-${memberId}` || handle === `out-child-right-${memberId}`
        : handle === `in-child-${memberId}` || handle === `in-child-right-${memberId}`;
      return rows.some((row) => row.id === memberId) && childHandle
        ? { nodeId, handle: handle! }
        : null;
    };
    const endpoint = (edge: DrawnEdge, member: DrawnEdge["members"][number], unit: string, end: "source" | "target") => {
      if (level === "symbol") return symbolEndpoint(edge, end === "source" ? member.source : member.target, unit, end);
      const ids = nodesByUnit.get(unit);
      if (!ids || ids.length !== 1) return null;
      return { nodeId: ids[0], handle: end === "source" ? "out-control" : "in-control" };
    };
    const candidates = new Map<string, { role: ArchitecturePairRole; source: string; target: string; sourceHandle: string; targetHandle: string; members: VisualEdge[]; invalid: boolean }>();
    const seenMemberIds = new Set<string>();
    for (const visible of visibleEdges) {
      for (const member of visible.members) {
        if (seenMemberIds.has(member.id) || !eligibleIds.has(member.id) || (edgeFocusScope && !edgeFocusScope.edgeIds.has(member.id))) continue;
        const sourceUnit = architectureView.nodeUnits.get(member.source), targetUnit = architectureView.nodeUnits.get(member.target);
        if (!sourceUnit || !targetUnit) continue;
        const pair = architecturePairKey(sourceUnit, targetUnit);
        const role = targetRoles.get(pair);
        if (!role) continue;
        const source = endpoint(visible, member, sourceUnit, "source"), target = endpoint(visible, member, targetUnit, "target");
        if (!source || !target) continue;
        seenMemberIds.add(member.id);
        const candidate: VisualEdge = {
          id: member.id,
          kind: "calls",
          source: source.nodeId,
          target: target.nodeId,
          originalSource: member.source,
          originalTarget: member.target,
          sourceHandleId: source.handle,
          targetHandleId: target.handle,
          collapsedBridge: true,
          architecture: true,
          kindLabel: "dependency",
        };
        const current = candidates.get(pair);
        if (!current) {
          candidates.set(pair, { role, source: source.nodeId, target: target.nodeId, sourceHandle: source.handle, targetHandle: target.handle, members: [candidate], invalid: false });
        } else if (current.role !== role || current.source !== source.nodeId || current.target !== target.nodeId || current.sourceHandle !== source.handle || current.targetHandle !== target.handle) {
          current.invalid = true;
        } else {
          current.members.push(candidate);
        }
      }
    }
    const representedPairs = new Set<string>();
    for (const [pair, candidate] of candidates) {
      if (candidate.invalid) continue;
      const aggregate = aggregateArchitectureVisualEdges(candidate.members);
      if (aggregate.length !== 1) continue;
      const id = `architecture:${pair}`;
      const edge: DrawnEdge = { ...aggregate[0], id, kind: "calls", label: undefined, architecture: true, kindLabel: "dependency", aggregated: true, collapsedBridge: true };
      result.push(edge);
      roles.set(id, candidate.role);
      selections.set(id, { id, kind: "calls", kindLabel: "dependency", architecture: true, source: edge.source, target: edge.target, members: edge.members });
      representedPairs.add(pair);
    }
    return { edges: result, roles, selections, unrepresented: [...targetRoles.keys()].filter((pair) => !representedPairs.has(pair)).length, visiblePairs: [...representedPairs] };
  }, [architectureActive, architectureEmphasis.pairs, architectureMetric, architecturePolicy, displayNodes, edgeFocusScope, graph, hasArchitectureSelection, visibleEdges, architectureView, workspaceRoot]);
  const currentArchitectureSummary = useMemo(() => architectureActive && architectureView
    ? { ...architectureLegendSummary(architectureView, architectureMetric, hasArchitectureSelection, architectureSelectedUnits.size, architectureEdgeModel.unrepresented, architectureEmphasis.selectedSccs.size), visiblePairs: architectureEdgeModel.visiblePairs }
    : null,
  [architectureActive, architectureEdgeModel.unrepresented, architectureEdgeModel.visiblePairs, architectureEmphasis.selectedSccs.size, architectureMetric, architectureSelectedUnits.size, architectureView, hasArchitectureSelection]);
  const architectureSummarySignature = useRef<string | null>(null);
  useEffect(() => {
    const signature = currentArchitectureSummary ? JSON.stringify(currentArchitectureSummary) : null;
    if (signature === architectureSummarySignature.current) return;
    architectureSummarySignature.current = signature;
    onArchitectureSummary?.(currentArchitectureSummary);
  }, [currentArchitectureSummary, onArchitectureSummary]);
  // P18-E: a drawn edge as the Inspector's relation selection (its members are the original relations), with the other
  // drawn edges between the same two ends. One builder for a line click, a badge click and the keyboard.
  const drawnEdgeById = useMemo(() => new Map(drawnEdges.map((e) => [e.id, e])), [drawnEdges]);
  const edgeSelectionOf = useCallback((id: string, overlappingIds: readonly string[] = []): AggregateSelection | null => {
    const architectureSelection = architectureEdgeModel.selections.get(id);
    if (architectureSelection) return architectureSelection;
    const e = drawnEdgeById.get(id);
    if (!e) return null;
    const ref = (x: DrawnEdge) => ({ id: x.id, kind: x.kind, count: x.members.length, source: x.source, target: x.target });
    const pair = labelPairKey(e.source, e.target);
    const siblings = drawnEdges.filter((x) => x.id !== id && labelPairKey(x.source, x.target) === pair).map(ref);
    const overlapping = overlappingIds.map((o) => drawnEdgeById.get(o)).filter((x): x is DrawnEdge => Boolean(x)).map(ref);
    return { id: e.id, kind: e.kind, kindLabel: e.kindLabel, architecture: e.architecture, source: e.source, target: e.target, members: e.members, siblings, overlapping };
  }, [architectureEdgeModel.selections, drawnEdgeById, drawnEdges]);
  const selectEdge = useCallback((id: string, overlappingIds: readonly string[] = []) => {
    if (graphDebuggerMode && graphDebuggerVisual?.observation?.overlay.some(e => e.id === id)) {
      onGraphDebuggerRelationSelect?.([id]);
      return;
    }
    const sel = edgeSelectionOf(id, overlappingIds);
    pushWebviewDebugEvent("canvas.edge.select", { edgeId: id, members: sel?.members.length ?? null, overlapping: overlappingIds.length });
    if (graphDebuggerMode && sel) {
      const activeIds = new Set([...(graphDebuggerVisual?.edgeIds ?? []), ...(graphDebuggerVisual?.dataflowEdgeIds ?? [])]);
      const ids = sel.members.map((member) => member.id).filter((memberId) => activeIds.has(memberId));
      if (ids.length) onGraphDebuggerRelationSelect?.(ids);
      return;
    }
    if (sel) onSelectAggregate(sel);
  }, [edgeSelectionOf, graphDebuggerMode, graphDebuggerVisual, onGraphDebuggerRelationSelect, onSelectAggregate]);
  useEffect(() => {
    if (!edgeSelectorRef) return;
    edgeSelectorRef.current = (id: string) => selectEdge(id);
    return () => { if (edgeSelectorRef.current) edgeSelectorRef.current = null; };
  }, [edgeSelectorRef, selectEdge]);
  // badges hand over their own selection; it gets the same context as a line click
  const selectAggregateWithContext = useCallback((sel: AggregateSelection) => graphDebuggerMode ? selectEdge(sel.id) : onSelectAggregate(edgeSelectionOf(sel.id) ?? sel), [graphDebuggerMode, selectEdge, edgeSelectionOf, onSelectAggregate]);
  const endName = useCallback((id: string) => {
    const n = nodeNameById.get(id);
    if (n) return n;
    if (id.startsWith("folder:")) return id.slice("folder:".length).replace(/\\/g, "/").split("/").filter(Boolean).pop() ?? id;
    return id.replace(/:\d+$/, "").replace(/\\/g, "/").split("/").pop() ?? id;
  }, [nodeNameById]);
  /** P18-E: the one-line hover text: kind (×count), the dataflow mapping of a single relation, ends, overlap */
  const edgeTipText = useCallback((id: string, others: readonly string[]) => {
    const architecture = architectureEdgeModel.selections.get(id);
    if (architecture) return `dependency ×${architecture.members.length} · ${endName(architecture.source)} → ${endName(architecture.target)}`;
    const e = drawnEdgeById.get(id);
    if (!e) return null;
    const count = e.members.length;
    const what = count > 1 ? `${e.kind} ×${count}` : e.kind === "dataflow" && e.members[0]?.label ? `dataflow ${e.members[0].label}` : e.kind;
    const more = others.length ? ` · +${others.length} more here` : "";
    return `${what} · ${endName(e.source)} → ${endName(e.target)}${more}`;
  }, [architectureEdgeModel.selections, drawnEdgeById, endName]);
  /**
   * P18-E, React Flow: the edge under a client point, from its rendered interaction paths (isPointInStroke works on
   * the pointer-transparent paths). Called only from pane events, so a node under the pointer always wins. The top-most
   * path wins; React Flow does not report overlaps (WebGL does).
   */
  const rfEdgeAt = useCallback((clientX: number, clientY: number): string | null => {
    const host = canvasFlowRef.current;
    if (!host) return null;
    const paths = host.querySelectorAll<SVGPathElement>(".react-flow__edge-interaction");
    for (let i = paths.length - 1; i >= 0; i--) {
      const path = paths[i];
      const m = path.getScreenCTM();
      if (!m) continue;
      const pt = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
      if (!path.isPointInStroke(pt)) continue;
      const id = path.closest(".react-flow__edge")?.getAttribute("data-testid")?.replace(/^rf__edge-/, "");
      if (id && (drawnEdgeById.has(id) || architectureEdgeModel.selections.has(id) || graphDebuggerVisual?.observation?.overlay.some(edge => edge.id === id))) return id;
    }
    return null;
  }, [architectureEdgeModel.selections, drawnEdgeById, graphDebuggerVisual]);
  /** P18-E, React Flow: the pointer is on an expanded group's body (not its header, not a card inside it) */
  const rfGroupBody = useCallback((event: ReactMouseEvent, node: Node) => {
    if (node.type !== "fileGroup" && node.type !== "folderGroup") return false;
    if ((node.data as { collapsed?: boolean } | undefined)?.collapsed) return false;
    const t = event.target as Element | null;
    return !t?.closest(".cgGroupHeader, .cgFolderHeader, button, [role=\"button\"], .react-flow__handle");
  }, []);
  const rfHoverRef = useRef<{ id: string | null; frame: number }>({ id: null, frame: 0 });
  const rfEdgeHover = useCallback((clientX: number | null, clientY: number | null) => {
    const state = rfHoverRef.current;
    cancelAnimationFrame(state.frame);
    state.frame = requestAnimationFrame(() => {
      const host = canvasFlowRef.current;
      const id = clientX === null || clientY === null ? null : rfEdgeAt(clientX, clientY);
      if (id !== state.id) {
        host?.querySelector(".react-flow__edge.cgEdgeHover")?.classList.remove("cgEdgeHover");
        if (id) host?.querySelector(`.react-flow__edge[data-testid="rf__edge-${CSS.escape(id)}"]`)?.classList.add("cgEdgeHover");
        state.id = id;
      }
      if (host) host.style.cursor = id ? "pointer" : "";
      if (!host || !id || clientX === null || clientY === null) { hideEdgeTip(); return; }
      const r = host.getBoundingClientRect();
      const text = edgeTipText(id, []);
      if (text) showEdgeTip(host, text, clientX - r.left, clientY - r.top);
    });
  }, [edgeTipText, rfEdgeAt]);
  // For a later transition engine (P17-F): the previous and next visible edge sets of the last focus change.
  const visibleEdgeHistoryRef = useRef<{ previous: Set<string>; next: Set<string> }>({ previous: new Set(), next: new Set() });
  // Profile-only: each focus change from App's request to its commit and the frame after it.
  useLayoutEffect(() => {
    if (!pipelineEnabled) return;
    const store = window.__CODEGRAPH_WEBVIEW_DEBUG__;
    if (!store) return;
    const entry = { requestedAt: store.focusRequestedAt ?? null, committedAt: performance.now(), visibleEdges: visibleEdges.length, scopeMs: edgeFocusTimes.current.scopeMs } as NonNullable<typeof store.focusChanges>[number];
    (store.focusChanges ??= []).push(entry);
    if (store.focusChanges.length > 80) store.focusChanges.shift();
    requestAnimationFrame(() => requestAnimationFrame(() => { entry.stableAt = performance.now(); }));
    // Only focus changes; counts are read at that commit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edgeFocus]);
  useLayoutEffect(() => {
    const next = new Set(visibleEdges.map((e) => e.id));
    visibleEdgeHistoryRef.current = { previous: visibleEdgeHistoryRef.current.next, next };
  }, [visibleEdges]);
  // P18-B: the layout y of an edge end (a card, or one of its member rows), to order ports along a border.
  const edgeEndY = useMemo(() => {
    const byId = new Map(displayNodes.map((n) => [n.id, n]));
    const abs = new Map<string, number>();
    const absY = (id: string): number => {
      const known = abs.get(id);
      if (known !== undefined) return known;
      let y = 0;
      let n = byId.get(id);
      for (let guard = 0; n && guard < 64; guard++) { y += n.position.y; n = n.parentNode ? byId.get(n.parentNode) : undefined; }
      abs.set(id, y);
      return y;
    };
    const rowIndex = new Map<string, number>();
    for (const n of displayNodes) {
      const items = (n.data as { childItems?: Array<{ id: string }> } | undefined)?.childItems;
      items?.forEach((c, i) => rowIndex.set(c.id, i));
    }
    return (nodeId: string, handleId: string) => {
      const m = handleId.match(/^(?:in|out)-child-(?:right-)?(.+)$/);
      const row = m ? rowIndex.get(m[1]) : undefined;
      return absY(nodeId) + (row !== undefined ? CLASS_ROWS.firstTop + row * CLASS_ROWS.pitch + CLASS_ROWS.rowHeight / 2 : 40);
    };
  }, [displayNodes]);
  const cardHasRows = useMemo(() => {
    const withRows = new Set(displayNodes.filter((n) => ((n.data as { childItems?: unknown[] } | undefined)?.childItems?.length ?? 0) > 0).map((n) => n.id));
    return (id: string) => withRows.has(id);
  }, [displayNodes]);
  const propsLabels = useMemo(() => {
    const map = new Map<string, PropsEdgeLabel>();
    for (const edge of graph?.edges ?? []) {
      if (!edge.jsx?.sites?.length) continue;
      const label = propsEdgeLabelFrom(edge.jsx.sites);
      if (label) map.set(edge.id, label);
    }
    return map;
  }, [graph]);
  const edges = useMemo<Array<Edge<DataflowEdgeData>>>(
    () =>
      measureProfile(
        () => {
          const baseEdges = toReactFlowEdges(
            architectureActive ? architectureEdgeModel.edges : visibleEdges,
            architectureActive ? [] : selectedNodeIds,
            architectureActive ? null : previewEdgeId ?? highlightedEdgeId,
            architectureActive ? null : previewEdgeId,
            selectedAggregate?.id,
            nodeNameById,
            selectAggregateWithContext,
            architectureActive ? null : activeFocus,
            dataflowMotion,
            architectureActive ? undefined : edgeFocusScope?.explicitEdgeIds,
            edgeEndY,
            cardHasRows,
            propsLabels,
          );
          if (!architectureActive) return baseEdges;
          return baseEdges.map((edge) => {
            const role = architectureEdgeModel.roles.get(edge.id);
            if (role) {
              const overview = role === "overview" || role === "overviewCycle";
              const stroke = role === "overviewCycle" ? "var(--cg-architecture-cycle)" : role === "overview" ? "var(--cg-architecture-overview)" : `var(--cg-architecture-${role})`;
              return {
                ...edge,
                className: [edge.className, `cgArchitectureEdge--${role}`].filter(Boolean).join(" "),
                style: { ...edge.style, stroke, strokeWidth: overview ? 1.4 : 2.2, opacity: overview ? 0.5 : 1 },
                markerEnd: edge.markerEnd && typeof edge.markerEnd === "object" ? { ...edge.markerEnd, color: stroke } : edge.markerEnd,
              };
            }
            return edge;
          });
        },
        (duration) => { profileTimes.current.edgesMs = duration; },
      ),
    [
      activeFocus,
      architectureActive,
      architectureEdgeModel.roles,
      dataflowMotion,
      edgeEndY,
      cardHasRows,
      propsLabels,
      edgeFocusScope,
      highlightedEdgeId,
      previewEdgeId,
      nodeNameById,
      selectAggregateWithContext,
      selectedAggregate?.id,
      selectedNodeIds,
      visibleEdges,
      architectureEdgeModel.edges,
    ],
  );
  const renderedEdges = useMemo(() => {
    if (!graphDebuggerMode || !graphDebuggerVisual) return edges;
    const displayEdgeRole = createCallPathDisplayEdgeRoleResolver(graphDebuggerVisual);
    const projection = graphDebuggerVisual.observation;
    const overlays: Edge<DataflowEdgeData>[] = (projection?.overlay ?? []).flatMap(e => {
      const source = resolveVisibleNodeId(e.source), target = resolveVisibleNodeId(e.target);
      return source && target ? [{ id: e.id, source, target, style: { stroke: "#c091ff", strokeWidth: 3, strokeDasharray: "7 4" } }] : [];
    });
    const styled = edges.map((edge) => {
      const members = edge.data?.aggregate?.members ?? [];
      const role = displayEdgeRole({ id: edge.id, members });
      const ids = [edge.id, ...members.map(m => m.id)];
      const color = ids.some(id => projection?.observed.has(id)) ? "#43c989" : ids.some(id => projection?.uncertain.has(id)) ? "#ffbd52" : "#4da3ff";
      const call = role === "call";
      const flow = role === "dataflow";
      return {
        ...edge,
        className: [edge.className, graphDebuggerVisual.phase === "candidate" && call ? "cgGraphDebuggerEdge--candidate" : call ? "cgGraphDebuggerEdge--call" : flow ? "cgGraphDebuggerEdge--dataflow" : "cgGraphDebuggerEdge--dim"].filter(Boolean).join(" "),
        style: { ...edge.style, stroke: call ? color : flow ? "#b98eff" : "#7d8590", strokeWidth: call || flow ? 2.4 : 1, strokeDasharray: flow ? "6 5" : edge.style?.strokeDasharray, opacity: call || flow ? 1 : 0.14 },
        data: edge.data ? { ...edge.data, marker: flow ? false : edge.data.marker } : edge.data,
      };
    });
    return [...styled, ...overlays];
  }, [edges, graphDebuggerMode, graphDebuggerVisual, resolveVisibleNodeId]);
  // Scroll-linked zoom: while Symbol is applied the File layer's relations (the aggregates between files) are prepared too, from the same projection with the File layer's collapsed sets
  // (pure, once per graph / focus change, not per zoom). The scene draws them at the progress's aggregate alpha and the individual relations at theirs; the relation set itself is not changed.
  const blendEdges = useMemo<Array<Edge<DataflowEdgeData>>>(() => {
    if (!scrollLinked || semanticLod !== "symbol" || !filteredGraph || architectureActive) return [];
    const file = visibilityGroupState("file", visibleFilePathSet, { files: semanticUserCollapsedFiles, folders: semanticUserCollapsedFolders }, EMPTY_VISIBILITY, workspaceRoot);
    const projection = projectEdges(filteredGraph, file.files as Set<string>, file.folders as Set<string>, workspaceRoot);
    const own = new Set(drawnEdges.map((e) => e.id));
    const aggregates = visibleDrawnEdges(projection.drawn, edgeFocusScope).filter((e) => !own.has(e.id));
    if (!aggregates.length) return [];
    return toReactFlowEdges(aggregates, selectedNodeIds, null, null, selectedAggregate?.id, nodeNameById, selectAggregateWithContext, activeFocus, dataflowMotion, edgeFocusScope?.explicitEdgeIds, edgeEndY, cardHasRows, propsLabels)
      .map((edge) => ({ ...edge, data: { ...(edge.data as DataflowEdgeData), blend: "aggregate" as const } }));
  }, [activeFocus, architectureActive, cardHasRows, dataflowMotion, drawnEdges, edgeEndY, edgeFocusScope, filteredGraph, nodeNameById, propsLabels, scrollLinked, selectAggregateWithContext, selectedAggregate?.id, selectedNodeIds, semanticLod, semanticUserCollapsedFiles, semanticUserCollapsedFolders, visibleFilePathSet, workspaceRoot]);
  // DATA, not drawing: the File layer's aggregates are prepared while any file can still be between the layers (a function of the zoom and the band, never of the drawn progress, so handing
  // the data over does not feed back). How strong each relation is drawn is the scene's decision by the progress of its two files (relationPolicy.ts).
  const aggregatesWanted = scrollLinked && semanticLod === "symbol" && (semanticZoom.state.zoom === null || aggregatesNeeded(semanticZoom.state.zoom, scrollBandRef.current(), getScrollTuning().later));
  const sceneEdges = useMemo(() => {
    if (!scrollLinked || semanticLod !== "symbol" || architectureActive) return renderedEdges;
    return [
      ...renderedEdges.map((edge) => ({ ...edge, data: { ...(edge.data as DataflowEdgeData | undefined), blend: "individual" as const } })),
      ...(aggregatesWanted ? blendEdges : []),
    ] as typeof renderedEdges;
  }, [aggregatesWanted, architectureActive, blendEdges, renderedEdges, scrollLinked, semanticLod]);
  const displayedGraphDebuggerEdgeSignature = useRef("");
  useEffect(() => {
    if (!graphDebuggerMode) { displayedGraphDebuggerEdgeSignature.current = ""; onGraphDebuggerDisplayedEdges?.([]); return; }
    const ids = [...new Set(visibleEdges.flatMap((edge) => edge.members.map((member) => member.id)))].sort();
    const signature = ids.join("\n");
    if (signature === displayedGraphDebuggerEdgeSignature.current) return;
    displayedGraphDebuggerEdgeSignature.current = signature;
    onGraphDebuggerDisplayedEdges?.(ids);
  }, [graphDebuggerMode, onGraphDebuggerDisplayedEdges, visibleEdges]);
  useEffect(() => {
    const request = architectureFocusRequest;
    if (!request || request.token <= lastArchitectureCameraFocusTokenRef.current) return;
    lastArchitectureCameraFocusTokenRef.current = request.token;
    const focusFrame = requestAnimationFrame(() => requestAnimationFrame(() => {
      if (latestArchitectureFocusRequestRef.current?.token !== request.token) return;
      if (!architectureActive || !workspaceRoot || request.graph !== graph || request.level !== architectureView?.report.level || request.metric !== architectureMetric || request.policy !== architecturePolicy || !hasArchitectureSelection) return;
      const inst = rfRef.current, canvas = canvasFlowRef.current;
      if (!inst || !canvas || !architectureView) return;
      const selectedUnits = new Set(request.units);
      const pairs = architectureEmphasis.pairs;
      const targetEdges = architectureEdgeModel.edges.filter((edge) => {
        if (!edge.id.startsWith("architecture:")) return false;
        try {
          const pair: unknown = JSON.parse(edge.id.slice("architecture:".length));
          return Array.isArray(pair) && typeof pair[0] === "string" && typeof pair[1] === "string" && pairs.has(architecturePairKey(pair[0], pair[1]));
        }
        catch { return false; }
      });
      const displayById = new Map(displayNodes.map((node) => [node.id, node]));
      const isDisplayed = (node: Node<CanvasNodeData>) => {
        if (node.hidden) return false;
        let parent = node.parentNode;
        for (let guard = 0; parent && guard < 64; guard++) {
          const ancestor = displayById.get(parent);
          if (!ancestor || ancestor.hidden || (ancestor.data as { collapsed?: boolean } | undefined)?.collapsed) return false;
          parent = ancestor.parentNode;
        }
        return true;
      };
      const focusNodeIds = new Set<string>();
      const focusRowIds = new Set<string>();
      for (const node of displayNodes) {
        if (!isDisplayed(node)) continue;
        const unit = architectureNodeUnit(architectureView, workspaceRoot, { id: node.id, type: node.type, data: node.data as Record<string, unknown> });
        if (unit && selectedUnits.has(unit)) focusNodeIds.add(node.id);
        for (const child of (node.data as CodeNodeData).childItems ?? []) {
          if (selectedUnits.has(architectureView.nodeUnits.get(child.id) ?? "")) focusRowIds.add(child.id);
        }
      }
      for (const edge of targetEdges) { focusNodeIds.add(edge.source); focusNodeIds.add(edge.target); }
      const canvasRect = canvas.getBoundingClientRect();
      const viewport = inst.getViewport();
      const toWorldRect = (rect: { x: number; y: number; width: number; height: number }) => ({
        x: (rect.x - canvasRect.left - viewport.x) / viewport.zoom,
        y: (rect.y - canvasRect.top - viewport.y) / viewport.zoom,
        width: rect.width / viewport.zoom,
        height: rect.height / viewport.zoom,
      });
      const screenRects = new Map<string, { x: number; y: number; width: number; height: number }>();
      const screenRows = new Map<string, { x: number; y: number; width: number; height: number }>();
      if (activeWebgl) {
        const geometry = window.__cogicWebglDebug?.geometry();
        for (const node of geometry?.nodes ?? []) screenRects.set(node.id, { x: node.rect.x, y: node.rect.y, width: node.rect.w, height: node.rect.h });
        for (const node of geometry?.nodes ?? []) for (const child of node.children ?? []) screenRows.set(child.id, { x: child.rect.x, y: child.rect.y, width: child.rect.w, height: child.rect.h });
      } else {
        for (const node of canvas.querySelectorAll<HTMLElement>(".react-flow__node[data-id]")) {
          const rect = node.getBoundingClientRect(), id = node.dataset.id;
          if (id) screenRects.set(id, { x: rect.x, y: rect.y, width: rect.width, height: rect.height });
        }
        for (const row of canvas.querySelectorAll<HTMLElement>(".cgChildNode[data-node-id]")) {
          const rect = row.getBoundingClientRect(), id = row.dataset.nodeId;
          if (id) screenRows.set(id, { x: rect.x, y: rect.y, width: rect.width, height: rect.height });
        }
      }
      const worldRects = [...focusNodeIds].map((id) => screenRects.get(id)).filter((rect): rect is NonNullable<typeof rect> => Boolean(rect)).map(toWorldRect);
      for (const id of focusRowIds) {
        const rect = screenRows.get(id);
        if (rect) worldRects.push(toWorldRect(rect));
      }
      const targetEdgeIds = new Set(targetEdges.map((edge) => edge.id));
      const worldPoints: Array<{ x: number; y: number }> = [];
      if (activeWebgl) {
        for (const edge of window.__cogicWebglDebug?.geometry()?.edges ?? []) {
          if (!targetEdgeIds.has(edge.id)) continue;
          for (const point of edge.points) worldPoints.push({ x: (point.x - canvasRect.left - viewport.x) / viewport.zoom, y: (point.y - canvasRect.top - viewport.y) / viewport.zoom });
        }
      } else {
        for (const path of canvas.querySelectorAll<SVGPathElement>(".react-flow__edge-interaction")) {
          const id = path.closest(".react-flow__edge")?.getAttribute("data-testid")?.replace(/^rf__edge-/, "");
          const matrix = path.getScreenCTM();
          if (!id || !targetEdgeIds.has(id) || !matrix) continue;
          try {
            const length = path.getTotalLength();
            for (let index = 0; index <= 32; index++) {
              const point = path.getPointAtLength(length * index / 32), screen = new DOMPoint(point.x, point.y).matrixTransform(matrix);
              worldPoints.push({ x: (screen.x - canvasRect.left - viewport.x) / viewport.zoom, y: (screen.y - canvasRect.top - viewport.y) / viewport.zoom });
            }
          } catch { /* A renderer may detach a route while an edge is being replaced. */ }
        }
      }
      const bounds = architectureFocusBounds(worldRects, worldPoints);
      architectureCameraAnimationRef.current = false;
      if (!bounds) {
        const nodeId = [...focusNodeIds][0];
        const node = nodeId ? inst.getNode(nodeId) : null;
        if (node) { architectureCameraAnimationRef.current = true; focusCanvasNode(inst, node, 1.2, 320); }
        return;
      }
      const target = getViewportForBounds(bounds, Math.max(1, canvasRect.width), Math.max(1, canvasRect.height), minZoomFor(visibilityOnRef.current), 1.05, 0.18);
      cameraIntentUntilRef.current = Date.now() + 500;
      architectureCameraAnimationRef.current = true;
      void inst.setViewport(target, { duration: 360 });
    }));
    void focusFrame;
    // A focus is an explicit Inspector selection intent. Metric/filter/camera changes do not create a new token.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [architectureFocusRequest]);
  const lastGraphDebuggerFocusTokenRef = useRef(0);
  useEffect(() => {
    const request = graphDebuggerFocusRequest;
    if (!request || !graphDebuggerMode || request.token <= lastGraphDebuggerFocusTokenRef.current) return;
    let cancelled = false;
    let firstFrame = 0;
    let secondFrame = 0;
    firstFrame = requestAnimationFrame(() => {
      if (cancelled) return;
      secondFrame = requestAnimationFrame(() => {
        if (cancelled || request.graph !== graph) return;
        const inst = rfRef.current, canvas = canvasFlowRef.current;
        if (!inst || !canvas) return;
        const targetIds = new Set(request.nodeIds);
        const targetEdges = visibleEdges.filter((edge) => edge.members.some((member) => request.edgeIds.includes(member.id)));
        for (const edge of targetEdges) { targetIds.add(edge.source); targetIds.add(edge.target); }
        const flowNodes = new Map(inst.getNodes().map((node) => [node.id, node]));
        const screenRects = new Map<string, { x: number; y: number; width: number; height: number }>();
        const screenRows = new Map<string, { x: number; y: number; width: number; height: number }>();
        if (activeWebgl) {
          for (const node of window.__cogicWebglDebug?.geometry()?.nodes ?? []) {
            screenRects.set(node.id, { x: node.rect.x, y: node.rect.y, width: node.rect.w, height: node.rect.h });
            for (const child of node.children ?? []) screenRows.set(child.id, { x: child.rect.x, y: child.rect.y, width: child.rect.w, height: child.rect.h });
          }
        } else {
          for (const el of canvas.querySelectorAll<HTMLElement>(".react-flow__node[data-id]")) { const r = el.getBoundingClientRect(); if (el.dataset.id) screenRects.set(el.dataset.id, { x: r.x, y: r.y, width: r.width, height: r.height }); }
          for (const el of canvas.querySelectorAll<HTMLElement>(".cgChildNode[data-node-id]")) { const r = el.getBoundingClientRect(); if (el.dataset.nodeId) screenRows.set(el.dataset.nodeId, { x: r.x, y: r.y, width: r.width, height: r.height }); }
        }
        const canvasRect = canvas.getBoundingClientRect(), viewport = inst.getViewport();
        const world = (point: { x: number; y: number }) => ({ x: (point.x - canvasRect.left - viewport.x) / viewport.zoom, y: (point.y - canvasRect.top - viewport.y) / viewport.zoom });
        const worldRects: Array<{ x: number; y: number; width: number; height: number }> = [];
        for (const node of graphDebuggerDisplayNodes) if (targetIds.has(node.id) && !node.hidden) {
          const rect = screenRects.get(node.id);
          if (rect) worldRects.push({ ...world(rect), width: rect.width / viewport.zoom, height: rect.height / viewport.zoom });
          else {
            // React Flow virtualizes offscreen nodes. A focus request must still include
            // their model bounds; otherwise a path can be focused only around its visible
            // endpoint. Internal positions are absolute even for nodes nested in groups.
            const flowNode = flowNodes.get(node.id);
            const position = flowNode?.positionAbsolute ?? flowNode?.position;
            const width = flowNode?.width ?? Number(flowNode?.style?.width);
            const height = flowNode?.height ?? Number(flowNode?.style?.height);
            if (position && Number.isFinite(width) && Number.isFinite(height) && width! > 0 && height! > 0) {
              worldRects.push({ x: position.x, y: position.y, width: width!, height: height! });
            }
          }
          for (const child of (node.data as CodeNodeData).childItems ?? []) if (request.nodeIds.includes(child.id)) {
            const row = screenRows.get(child.id); if (row) worldRects.push({ ...world(row), width: row.width / viewport.zoom, height: row.height / viewport.zoom });
          }
        }
        const targetDrawnIds = new Set(targetEdges.map((edge) => edge.id)), worldPoints: Array<{ x: number; y: number }> = [];
        if (activeWebgl) {
          for (const edge of window.__cogicWebglDebug?.geometry()?.edges ?? []) {
            if (targetDrawnIds.has(edge.id)) for (const point of edge.points) worldPoints.push(world(point));
          }
        } else for (const path of canvas.querySelectorAll<SVGPathElement>(".react-flow__edge-interaction")) {
          const id = path.closest(".react-flow__edge")?.getAttribute("data-testid")?.replace(/^rf__edge-/, ""), matrix = path.getScreenCTM();
          if (!id || !targetDrawnIds.has(id) || !matrix) continue;
          try { const length = path.getTotalLength(); for (let i = 0; i <= 24; i++) worldPoints.push(world(path.getPointAtLength(length * i / 24).matrixTransform(matrix))); } catch { /* Edge route is being replaced. */ }
        }
        const bounds = architectureFocusBounds(worldRects, worldPoints);
        if (!bounds || cancelled) return;
        const target = getViewportForBounds(bounds, Math.max(1, canvasRect.width), Math.max(1, canvasRect.height), minZoomFor(visibilityOnRef.current), 1.05, 0.18);
        cameraIntentUntilRef.current = Date.now() + 500;
        architectureCameraAnimationRef.current = true;
        lastGraphDebuggerFocusTokenRef.current = request.token;
        void inst.setViewport(target, { duration: 360 });
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(firstFrame);
      if (secondFrame) cancelAnimationFrame(secondFrame);
    };
  }, [graphDebuggerFocusRequest, graphDebuggerMode, graph, graphDebuggerDisplayNodes, visibleEdges, activeWebgl]);
  // ---------- P17-G.1b layout profile ----------
  const hasNodesForProfile = nodes.length > 0;
  // Taken once, before paint, as soon as the canvas has a usable size; never replaced by a resize, an Inspector change
  // or a new analysis of the same session. Only Re-layout (below) sets a new one.
  useLayoutEffect(() => {
    if (layoutProfile || layoutBaselineRef.current) return;
    const el = canvasFlowRef.current;
    if (!el) return;
    const take = () => {
      const r = el.getBoundingClientRect();
      const p = layoutProfileFor(r.width, r.height, 1);
      if (p) setLayoutProfile(p);
      return Boolean(p);
    };
    if (take()) return;
    const ro = new ResizeObserver(() => { if (take()) ro.disconnect(); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [layoutProfile, hasNodesForProfile]);
  /** Re-layout: the current canvas shape becomes the profile (a new revision); selection, focus and groups are kept. */
  const relayoutToCanvas = useCallback(() => {
    const r = canvasFlowRef.current?.getBoundingClientRect();
    const p = r ? layoutProfileFor(r.width, r.height, (layoutProfile?.revision ?? 0) + 1) : null;
    if (p) setLayoutProfile(p);
  }, [layoutProfile]);

  // ---------- P17-E focus-preserving layout ----------
  // Every graph state has one canonical layout (canvasLayout.ts), so a layout change never accumulates moves. The
  // user's place is kept by the camera: after a layout change the anchor's world point is put back where it was on
  // screen (toggled group > primary selection's representative > what was at the viewport centre). Focus changes
  // do not touch positions, so they never reach this.
  const layoutBoxes = useMemo(
    () => absoluteBoxes(nodes, (n) => (n.type === "code" ? { w: CODE_CARD.classWidth, h: 96 } : { w: 320, h: 176 })),
    [nodes],
  );
  const layoutKey = useMemo(() => layoutSignature(layoutBoxes), [layoutBoxes]);
  layoutKeyRef.current = layoutKey;
  framingInputsRef.current = { graph: filteredGraph, files: explicitCollapsedFilePathSet, folders: explicitCollapsedFolderPathSet, workspaceRoot, profile: layoutProfile, visibleFiles: visibleFilePathSet };
  layoutBoxesRef.current = layoutBoxes;
  // Post-study B: zoom-out stops near the zoom that fits the drawn layout once nothing more can merge or be shown
  // (the folder level; one file; a Symbol view whose files hold one symbol each).
  const [zoomOutFloor, setZoomOutFloor] = useState<number | null>(null);
  useEffect(() => {
    const pane = canvasFlowRef.current?.getBoundingClientRect();
    const rect = densityOn && semanticLod ? boundsOf([...layoutBoxes.values()]) : null;
    const fit = rect && pane?.width && pane.height ? getViewportForBounds(rect, pane.width, pane.height, minZoomFor(visibilityOnRef.current), 2.2, 0.12).zoom : NaN;
    // fixed: no limit applies (zoomOutLimit returns null for a null level), so the density index is not built at all
    setZoomOutFloor(adaptiveOn ? adaptiveZoomOutLimit(semanticLod, fit, { levelFollowsZoom: semanticViewMode === "auto", entryZoom: folderEntryZoom() }, adaptiveResolved) : densityOn ? zoomOutLimit(semanticLod, fit, densityIndexOf(filteredGraph).totals) : null);
  }, [adaptiveOn, adaptiveResolved, densityIndexOf, densityOn, filteredGraph, folderEntryZoom, layoutBoxes, semanticLod, semanticViewMode]);
  // P18-C3A: hybrid routing — one refiner per displayed layout state, shared by both renderers; a new state keeps the
  // routes whose corridor saw no obstacle change (spatial invalidation). Canonical mode: no refiner, P18-C1 routes.
  const routeRefinerRef = useRef<RouteRefiner | null>(null);
  const memberRows = useMemo(() => {
    const ids = new Set((filteredGraph?.nodes ?? []).map((n) => n.id));
    const m = new Map<string, number>();
    for (const n of filteredGraph?.nodes ?? []) if (n.parentId && ids.has(n.parentId)) m.set(n.parentId, (m.get(n.parentId) ?? 0) + 1);
    return m;
  }, [filteredGraph]);
  // P18-C3C: header obstacles use the drawn header widths the renderer reports. The refiner waits for the widths of
  // every displayed group (canonical routes stay drawn meanwhile, so there is still one swap); after 1 s without them
  // it starts with the width's upper bound for the missing ones.
  const headerVersion = useSyncExternalStore(subscribeHeaderWidths, headerWidthsVersion);
  // D2: routes and edge labels keep clear of the centred File / Folder labels. In the canonical mode that is the only thing refined (the "labels" mode: a canonical
  // route changes only where it crosses a label's protected region); the host's hybrid / refined settings keep their own models, with the label regions in place of the hidden groups' boxes.
  const routingMode: RefinerMode | "canonical" = edgeRoutingMode !== "canonical" ? edgeRoutingMode : visibilityOn && adaptiveResolved.labelAvoid ? "labels" : "canonical";
  const centerLabelVersion = useSyncExternalStore(subscribeCenterLabels, centerLabelsVersion);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const centerLabelMap = useMemo(() => (visibilityOn && adaptiveResolved.labelAvoid ? new Map(getCenterLabels()) : undefined), [centerLabelVersion, visibilityOn, adaptiveResolved.labelAvoid]);
  // D2 on React Flow: a group whose content is hidden shows its name and counts in the middle (CSS, canvasFlow--d2); that block is the protected region for routes, reported to the
  // same store the WebGL scene reports to (world units, relative to the group), so the refiner's labels mode and the label placement keep clear of it.
  useEffect(() => {
    if (activeWebgl || !visibilityOn) return;
    const timer = window.setTimeout(() => {
      const root = canvasFlowRef.current, inst = rfRef.current;
      if (!root || !inst) return;
      const pad = CENTER_LABEL_PAD;
      const map = new Map<string, { x: number; y: number; w: number; h: number }>();
      for (const el of Array.from(root.querySelectorAll<HTMLElement>(".react-flow__node"))) {
        const group = el.querySelector<HTMLElement>(":scope > .cgGroup--collapsed, :scope > .cgFolder--collapsed");
        const header = group?.querySelector<HTMLElement>(":scope > .cgGroupHeader, :scope > .cgFolderHeader");
        const id = el.getAttribute("data-id");
        if (!group || !header || !id) continue;
        // layout sizes (CSS px inside the viewport transform = world units; the header's own scale does not enter): the label is drawn up to 3x, never beyond its group
        const gw = group.offsetWidth, gh = group.offsetHeight, hw = header.offsetWidth, hh = header.offsetHeight;
        if (!gw || !gh || !hw || !hh) continue;
        const fit = Math.max(1, Math.min(3, (gw * 0.92) / hw, (gh * 0.8) / hh));
        group.style.setProperty("--cg-center-fit", String(fit));
        const w = hw * fit, h = hh * fit;
        map.set(id, { x: (gw - w) / 2 - pad, y: (gh - h) / 2 - pad, w: w + 2 * pad, h: h + 2 * pad });
      }
      setCenterLabels(map);
    }, 300);
    return () => { window.clearTimeout(timer); };
  }, [activeWebgl, visibilityOn, layoutBoxes, nodes]);
  useEffect(() => () => { setCenterLabels(new Map()); }, []);
  const [headerWaitOver, setHeaderWaitOver] = useState(false);
  useEffect(() => {
    setHeaderWaitOver(false);
    if (routingMode === "canonical") return;
    const t = window.setTimeout(() => setHeaderWaitOver(true), 1000);
    return () => window.clearTimeout(t);
  }, [routingMode, layoutBoxes]);
  const headerSnapshot = useMemo(() => {
    const all = getHeaderWidths();
    const m = new Map<string, number>();
    let missing = 0;
    for (const [id, b] of layoutBoxes) {
      if (b.kind === "code") continue;
      const w = all.get(id);
      if (w === undefined) missing++;
      else m.set(id, w);
    }
    return { widths: m, missing, key: [...m].map(([id, w]) => `${id}:${w}`).join("|") };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutBoxes, headerVersion]);
  const headerKeyRef = useRef<{ key: string; widths: Map<string, number> } | null>(null);
  if (!headerKeyRef.current || headerKeyRef.current.key !== headerSnapshot.key) headerKeyRef.current = { key: headerSnapshot.key, widths: headerSnapshot.widths };
  const headerWidthsForRouting = headerKeyRef.current.widths;
  const headersReady = headerSnapshot.missing === 0 || headerWaitOver;
  // P18-D: what labels and badges avoid (cards, member rows, group headers at their drawn width, collapsed groups), for
  // both renderers; one index per layout state (src/shared/edgeLabel.ts, labelPlacementStore).
  const labelObstacleIndex = useMemo(
    () => (layoutBoxes.size ? new ObstacleIndex(routeObstaclesOf(layoutBoxes, memberRows, (id) => headerWidthsForRouting.get(id), centerLabelMap)) : null),
    [layoutBoxes, memberRows, headerWidthsForRouting, centerLabelMap],
  );
  useEffect(() => { setLabelObstacles(labelObstacleIndex); }, [labelObstacleIndex]);
  // React Flow renders every element only for an export: then it places the labels in one pass like WebGL.
  // P24-B1: only the hidden export tree (WebGL SVG) uses the one-pass placement; the live canvas never changes mode.
  useEffect(() => { setLabelPlacementMode(exportFlow !== null ? "global" : "edge"); }, [exportFlow]);
  const routeRefiner = useMemo(() => {
    if (routingMode === "canonical" || !layoutBoxes.size || !headersReady) return null;
    const config = ROUTING_CONFIG[routingMode];
    const prev = routeRefinerRef.current;
    return prev && prev.config === config ? prev.next(layoutBoxes, memberRows, config, headerWidthsForRouting, centerLabelMap) : new RouteRefiner(layoutBoxes, memberRows, config, () => performance.now(), undefined, headerWidthsForRouting, centerLabelMap);
  }, [routingMode, layoutBoxes, memberRows, headersReady, headerWidthsForRouting, centerLabelMap]);
  useEffect(() => {
    // P18-C3C: while a state waits for its header widths the drawn routes are canonical, but the last refiner is kept
    // so the next one still carries its unchanged candidates
    if (routeRefiner || routingMode === "canonical") routeRefinerRef.current = routeRefiner;
    setRouteRefiner(routeRefiner);
  }, [routeRefiner, routingMode]);
  useEffect(() => () => setRouteRefiner(null), []);
  const fixedGeometryRef = useRef(fixedGeometry);
  fixedGeometryRef.current = fixedGeometry;
  const layoutRevisionsRef = useRef(createLayoutRevisions());
  const layoutPrevRef = useRef<{ boxes: Map<string, LayoutBox>; key: string; graph: string; selectionRep: string | null; edges: Array<[string, string, string]>; lod: SemanticLod | null; mode: string } | null>(null);
  const lastLayoutTransitionRef = useRef<(LayoutTransition & { compensated: boolean; skipped?: string; cameraBefore?: Viewport; cameraAfter?: Viewport; edges: { previous: Array<[string, string, string]>; next: Array<[string, string, string]> }; layoutMs: number }) | null>(null);
  const layoutStatsRef = useRef({ changes: 0, compensations: 0 });
  const layoutHistoryRef = useRef<Array<{ cursorVia?: string | null; revision: number; reason: string | null; anchorId: string | null; compensated: boolean; skipped: string | null; moved: number; at: number }>>([]);
  useEffect(() => {
    const prev = layoutPrevRef.current;
    const edgesNow = visibleEdges.map((e): [string, string, string] => [e.id, e.source, e.target]);
    const current = { boxes: layoutBoxes, key: layoutKey, graph: filteredGraphSignature, selectionRep: visibleSelectedNodeId ?? null, edges: edgesNow, lod: semanticLod, mode: semanticViewMode };
    layoutPrevRef.current = current;
    if (!prev || prev.key === layoutKey) return;
    const revision = layoutRevisionsRef.current.begin();
    const t0 = performance.now();
    const inst = rfRef.current;
    const viewport = inst?.getViewport?.() ?? null;
    const paneRect = canvasFlowRef.current?.getBoundingClientRect();
    const pending = pendingLayoutAnchorRef.current && Date.now() - pendingLayoutAnchorRef.current.at < 1500 ? pendingLayoutAnchorRef.current : null;
    pendingLayoutAnchorRef.current = null;
    // P17-F: start from what was on screen (mid-transition included), not from the previous target layout.
    const webglInst = inst as unknown as { getPointer?: () => { x: number; y: number } | null; getDisplayedBefore?: () => ReadonlyMap<string, { x: number; y: number; w: number; h: number; parent: string | null }> } | null;
    const shown = webglInst?.getDisplayedBefore?.();
    const before = shown && shown.size
      ? new Map([...shown].map(([id, b]): [string, LayoutBox] => [id, {
        id,
        parent: b.parent,
        x: b.x,
        y: b.y,
        w: b.w,
        h: b.h,
        kind: prev.boxes.get(id)?.kind ?? (id.startsWith("folder:") ? "folderGroup" : id.startsWith("file:") ? "fileGroup" : ""),
      }]))
      : prev.boxes;
    // P17-F anchor policy: a toggled group keeps its place; a level change by wheel in Auto keeps the point under the
    // cursor (mapped through the same element, its representative, or an enclosing group); a level change by a View
    // button keeps the selection's representative; otherwise the selection, then the viewport centre.
    const levelChanged = prev.lod !== semanticLod;
    const byWheel = levelChanged && semanticViewMode === "auto" && prev.mode === "auto";
    const framing = framingRef.current;
    if (pending) framingRef.current = null; // a group toggle is a user action: the framing contract ends
    const reframe = Boolean(framingRef.current) && !framingRef.current?.settling && Boolean(inst) && !traceVisible && !userCameraRef.current && framing!.refits < 2 && !pending
      && (framing!.key !== layoutKey) && Date.now() >= cameraIntentUntilRef.current;
    let anchor = pending ? chooseAnchor(before, layoutBoxes, { toggled: pending.id }) : null;
    let cursorVia: string | null = null;
    if (!anchor && byWheel && viewport) {
      const pointer = webglInst?.getPointer?.();
      if (pointer) {
        const world = { x: (pointer.x - viewport.x) / viewport.zoom, y: (pointer.y - viewport.y) / viewport.zoom };
        const mapped = mapPointAcrossLayouts(world, before, layoutBoxes, (id) => resolveVisibleNodeId(id));
        cursorVia = mapped.via;
        if (mapped.via !== "none" && mapped.fromId && mapped.toId) anchor = { reason: "cursor", previousId: mapped.fromId, nextId: mapped.toId, previous: world, next: mapped.point };
      }
    }
    // Adaptive (Focus Detail): releasing one card's Detail while another card is clicked changes the layout and the selection together. The selection anchor maps the
    // previous selection to the new one; for two different cards that is not "the same element" (the camera would pan by the distance between them), so only the same
    // selection (or a level change, where the representative differs by design) anchors; otherwise the point the user looks at does.
    const sameSelection = prev.selectionRep === (visibleSelectedNodeId ?? null);
    anchor ??= chooseAnchor(before, layoutBoxes, {
      selection: adaptiveOn && !levelChanged && !sameSelection ? null : { previousId: prev.selectionRep, nextId: visibleSelectedNodeId ?? null },
      viewport,
      pane: paneRect ? { w: paneRect.width, h: paneRect.height } : null,
    });
    const transition = buildTransition(revision, prev.boxes, layoutBoxes, anchor);
    layoutStatsRef.current.changes++;
    let skipped: string | undefined;
    let cameraAfter: Viewport | undefined;
    if (reframe && framing && inst) {
      // The framed layout was replaced (it was preliminary): choose again for the new one instead of compensating.
      beginFraming(inst, 240, framing.refits + 1);
      skipped = "reframed";
    } else if (!activeWebgl) skipped = "react-flow";
    else if (prev.graph !== filteredGraphSignature) skipped = "graph changed";
    else if (traceVisible) skipped = "trace";
    else if (Date.now() < cameraIntentUntilRef.current) skipped = "camera move in progress";
    else if (!anchor || !viewport || !inst) skipped = "no anchor";
    else if (fixedGeometryRef.current !== "off" && (levelChanged || fixedGeometryRef.current === "d2") && transition.moved.length === 0) skipped = "fixed geometry";
    if (!skipped && anchor && viewport && inst && layoutRevisionsRef.current.isCurrent(revision)) {
      cameraAfter = compensateViewport(viewport, anchor);
      // On the running transition's clock (WebGL), so the anchor does not move while nodes do.
      void (inst as unknown as { setViewport: (vp: Viewport, o?: { withTransition?: boolean }) => Promise<boolean> }).setViewport(cameraAfter, { withTransition: true });
      layoutStatsRef.current.compensations++;
    }
    layoutHistoryRef.current.push({ cursorVia, revision, reason: anchor?.reason ?? null, anchorId: anchor ? `${anchor.previousId} -> ${anchor.nextId}` : null, compensated: Boolean(cameraAfter), skipped: skipped ?? null, moved: transition.moved.length, at: Math.round(performance.now()) });
    if (layoutHistoryRef.current.length > 60) layoutHistoryRef.current.shift();
    lastLayoutTransitionRef.current = {
      ...transition, compensated: Boolean(cameraAfter), skipped, cameraBefore: viewport ?? undefined, cameraAfter,
      edges: { previous: prev.edges, next: edgesNow }, layoutMs: performance.now() - t0,
    };
    // Positions only: selection and edges are read at the change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutKey]);
  // PIT-02F: the camera of a framing whose level needed another layout, once that layout is committed (declared after
  // the layout effect, which leaves the camera alone meanwhile).
  useEffect(() => {
    const framing = framingRef.current;
    const inst = rfRef.current;
    if (!framing?.settling || !inst || semanticLod !== semanticZoom.applied) return;
    framing.settling = false;
    framing.key = layoutKey;
    framing.at = Date.now();
    if (!userCameraRef.current) frameCamera(inst, framing.duration);
  }, [framingTick, semanticLod, layoutKey, semanticZoom, frameCamera]);
  // P23-QA-F1: the canvas changes size (Inspector or Architecture Health opens/closes/moves, panel resized). Contract: the world
  // point that was at the canvas centre stays at the centre; zoom and layout are untouched and nothing is fitted. Exceptions:
  // a framing request that is still in flight (its target was computed for the old size) is re-evaluated for the new size,
  // and a user-moved camera is never fitted. Selection visibility is a separate policy applied afterwards (below).
  const selectionBoxRef = useRef<LayoutBox | null>(null);
  selectionBoxRef.current = visibleSelectedNodeId ? layoutBoxes.get(visibleSelectedNodeId) ?? null : null;
  useEffect(() => {
    const el = canvasFlowRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let last = el.getBoundingClientRect();
    let timer = 0;
    const ro = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const next = el.getBoundingClientRect();
        const dw = next.width - last.width, dh = next.height - last.height;
        if (Math.abs(dw) < 2 && Math.abs(dh) < 2) return;
        const prev = last;
        last = next;
        const inst = rfRef.current;
        if (!inst || next.width < 2 || next.height < 2 || traceVisible) return;
        const framing = framingRef.current;
        if (framing && !userCameraRef.current && Date.now() - framing.at < 700) {
          framing.at = Date.now();
          if (!framing.settling) frameCamera(inst, 160);
          return;
        }
        if (Date.now() < cameraIntentUntilRef.current) return;
        const vp = inst.getViewport();
        let x = vp.x + dw / 2, y = vp.y + dh / 2;
        const box = selectionBoxRef.current;
        if (box) {
          // Selection policy: only when the resize itself hid a node that was fully in view.
          const m = 24;
          const fits = (vx: number, vy: number, w: number, h: number) => {
            const l = box.x * vp.zoom + vx, t = box.y * vp.zoom + vy;
            return l >= 0 && t >= 0 && l + box.w * vp.zoom <= w && t + box.h * vp.zoom <= h;
          };
          if (fits(vp.x, vp.y, prev.width, prev.height) && !fits(x, y, next.width, next.height)) {
            const l = box.x * vp.zoom + x, t = box.y * vp.zoom + y, r = l + box.w * vp.zoom, b = t + box.h * vp.zoom;
            if (r > next.width - m) x -= r - (next.width - m);
            if (l < m) x += m - l;
            if (b > next.height - m) y -= b - (next.height - m);
            if (t < m) y += m - t;
          }
        }
        void inst.setViewport({ x, y, zoom: vp.zoom }, { duration: 160 } as never);
      }, 120);
    });
    ro.observe(el);
    return () => { window.clearTimeout(timer); ro.disconnect(); };
  }, [activeWebgl, traceVisible, hasNodesForProfile, frameCamera]); // the canvas element only exists once there is a graph
  // P23-QA-F4: Enter in the search box moves the camera to the first match drawn at the current level (zoom unchanged).
  const lastSearchSubmitRef = useRef(searchSubmitToken);
  useEffect(() => {
    if (searchSubmitToken === lastSearchSubmitRef.current) return;
    lastSearchSubmitRef.current = searchSubmitToken;
    const inst = rfRef.current;
    if (!inst || !searchHitIds.size) return;
    let target: string | null = null;
    for (const n of nodes) {
      if (n.type !== "code") continue;
      if (searchHitIds.has(n.id)) { target = n.id; break; }
    }
    if (!target) for (const id of searchHitIds) { const visible = resolveVisibleNodeId(id); if (visible && inst.getNode(visible)) { target = visible; break; } }
    const node = target ? inst.getNode(target) : null;
    if (!node) return;
    cameraIntentUntilRef.current = Date.now() + 700;
    userCameraRef.current = true;
    focusCanvasNode(inst, node, inst.getViewport().zoom, 320);
  }, [searchSubmitToken]); // eslint-disable-line react-hooks/exhaustive-deps
  // The visible edge set changes without a layout change too (focus): keep the "previous" side current.
  useEffect(() => {
    if (layoutPrevRef.current) layoutPrevRef.current.edges = visibleEdges.map((e): [string, string, string] => [e.id, e.source, e.target]);
  }, [visibleEdges]);
  // A selection change without a layout change moves the selection anchor; with a layout change the handler above
  // needs the representative from before it, so it is left alone here.
  useLayoutEffect(() => {
    const prev = layoutPrevRef.current;
    if (prev && prev.key === layoutKey) prev.selectionRep = visibleSelectedNodeId ?? null;
  }, [layoutKey, visibleSelectedNodeId]);

  // The selected relation can disappear (group expanded, filter, search, level) or change members. P18-E: when the
  // same set of relations is still drawn as one edge under another id (a level change, a regenerated graph), the
  // selection moves to it; otherwise it is cleared, so the Inspector never shows a relation the canvas does not draw.
  useEffect(() => {
    if (!selectedAggregate) return;
    if (architectureActive) {
      const currentArchitecture = architectureEdgeModel.selections.get(selectedAggregate.id);
      if (currentArchitecture) {
        const sameMembers = currentArchitecture.members.length === selectedAggregate.members.length && currentArchitecture.members.every((member, index) => member.id === selectedAggregate.members[index].id);
        if (!sameMembers) onSelectAggregate(currentArchitecture);
        return;
      }
      const memberKey = JSON.stringify(selectedAggregate.members.map((member) => member.id).sort());
      const exactArchitectureEdge = [...architectureEdgeModel.selections.values()].find((selection) => selection.members.length === selectedAggregate.members.length && JSON.stringify(selection.members.map((member) => member.id).sort()) === memberKey);
      if (exactArchitectureEdge) onSelectAggregate(exactArchitectureEdge);
      else onClearAggregate();
      return;
    }
    const current = drawnEdges.find((edge) => edge.id === selectedAggregate.id);
    const unchanged =
      current?.members.length === selectedAggregate.members.length &&
      current.members.every((member, index) => member.id === selectedAggregate.members[index].id);
    if (unchanged) return;
    const key = JSON.stringify(selectedAggregate.members.map((m) => m.id).sort());
    const moved = drawnEdges.find((edge) => edge.members.length === selectedAggregate.members.length && JSON.stringify(edge.members.map((m) => m.id).sort()) === key);
    const next = moved ? edgeSelectionOf(moved.id) : null;
    if (next) onSelectAggregate(next);
    else onClearAggregate();
  }, [architectureActive, architectureEdgeModel.selections, drawnEdges, edgeSelectionOf, onClearAggregate, onSelectAggregate, selectedAggregate]);
  const edgeTopologyKey = useMemo(
    () =>
      edges
        .map((edge) => `${edge.id}:${edge.source}->${edge.target}`)
        .sort()
        .join("|"),
    [edges],
  );
  const visibleHasData = nodes.length > 0;
  const filteredGraphSignature = useMemo(
    () =>
      filteredGraph
        ? `${filteredGraph.nodes.length}:${filteredGraph.edges.length}:${filteredGraph.nodes
            .map((node) => node.id)
            .sort()
            .join("|")}`
        : "empty",
    [filteredGraph],
  );
  // Profile-only: when a level change is committed and when the frame after it has been drawn.
  useLayoutEffect(() => {
    if (!pipelineEnabled) return;
    const store = window.__CODEGRAPH_WEBVIEW_DEBUG__;
    if (!store) return;
    const entry = { lod: semanticLod, changedAt: semanticZoom.state.lastChangeAt, committedAt: performance.now(), displayNodes: displayNodes.length, displayEdges: edges.length } as NonNullable<typeof store.lodTransitions>[number];
    (store.lodTransitions ??= []).push(entry);
    if (store.lodTransitions.length > 50) store.lodTransitions.shift();
    requestAnimationFrame(() => requestAnimationFrame(() => { entry.stableAt = performance.now(); }));
    // Only level changes; display counts are read at that commit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [semanticLod]);
  // Generate semantic diagnostics only when the profiling harness requests them.
  useLayoutEffect(() => {
    if (!pipelineEnabled) return;
    const store = window.__CODEGRAPH_WEBVIEW_DEBUG__;
    if (!store) return;
    const p21aE2EObservability = document.querySelector('meta[name="cogic-e2e-observability"][content="on"]') !== null;
    const snapshot = () => ({
      renderer: activeWebgl ? "webgl" : "reactflow", requestedRenderer: renderer,
      semanticZoom: { ...semanticZoom.state, attribute: canvasFlowRef.current?.dataset.semanticLod ?? null },
      graphDebugger: p21aE2EObservability && graphDebuggerMode && graphDebuggerVisual ? {
        phase: graphDebuggerVisual.phase,
        startId: graphDebuggerVisual.startId,
        endId: graphDebuggerVisual.endId,
        nodeIds: [...graphDebuggerVisual.nodeIds],
        edgeIds: [...graphDebuggerVisual.edgeIds],
        dataflowEdgeIds: [...graphDebuggerVisual.dataflowEdgeIds],
        selectedPathEdgeIds: graphDebuggerVisual.selectedPath?.edgeIds ?? null,
      } : null,
      graphDebuggerFocusRequest: p21aE2EObservability && graphDebuggerFocusRequest ? {
        token: graphDebuggerFocusRequest.token,
        graphIsCurrent: graphDebuggerFocusRequest.graph === graph,
        nodeIds: [...graphDebuggerFocusRequest.nodeIds],
        edgeIds: [...graphDebuggerFocusRequest.edgeIds],
      } : null,
      projection: (() => {
        const projected = projectNodes(filteredGraph, displayCollapsedFilePathSet, displayCollapsedFolderPathSet, workspaceRoot);
        const hidden = semanticallyHidden(userProjection, projected);
        const excluded: Record<string, number> = {};
        for (const e of edgeProjection.excluded) excluded[e.reason] = (excluded[e.reason] ?? 0) + 1;
        const relationById = new Map((filteredGraph?.edges ?? []).map((edge) => [edge.id, edge]));
        return {
          level: semanticLod,
          // The analyzer's graph (after the user's filter), as exported; the display graph may resolve external
          // duplicates (P18-B), counted separately.
          analyzed: {
            nodes: analyzedGraph?.nodes.length ?? 0,
            edges: analyzedGraph?.edges.length ?? 0,
            distinctEdges: new Set(analyzedGraph?.edges.map((e) => e.id)).size,
            resolvedDuplicates: externalResolution?.aliases.size ?? 0,
            // P21-A lifecycle evidence only: bounded identity snapshot, read on demand by the E2E harness.
            nodeIds: p21aE2EObservability && analyzedGraph && analyzedGraph.nodes.length <= 5000 ? analyzedGraph.nodes.map((n) => ({ id: n.id, kind: n.kind, name: n.name })) : null,
            edgeIds: p21aE2EObservability && analyzedGraph && analyzedGraph.edges.length <= 5000 ? analyzedGraph.edges.map((e) => ({ id: e.id, source: e.source, target: e.target, kind: e.kind })) : null,
          },
          display: { nodes: displayNodes.length, edges: edges.length, codeNodes: displayNodes.filter((n) => n.type === "code").length },
          drawnEdges: edgeProjection.drawn.length,
          aggregated: edgeProjection.drawn.filter((e) => e.aggregated).length,
          internal: edgeProjection.internal.length,
          excluded,
          partitionProblems: checkEdgePartition(filteredGraph, edgeProjection),
          kindProblems: checkDrawnEdgeKinds(filteredGraph, edgeProjection.drawn),
          aggregates: edgeProjection.drawn.filter((e) => e.aggregated).map((e) => ({ id: e.id, kind: e.kind, source: e.source, target: e.target, members: e.members.map((m) => m.id).sort() })).sort((a, b) => a.id.localeCompare(b.id)),
          architecture: architectureActive && architectureView ? {
            metric: architectureMetric,
            policy: architecturePolicy,
            level: architectureView.report.level,
            hasSelection: hasArchitectureSelection,
            selectedUnits: [...architectureSelectedUnits].sort(),
            selectedSccs: [...architectureEmphasis.selectedSccs].sort((a, b) => a - b),
            summary: currentArchitectureSummary,
            edges: architectureEdgeModel.edges.map((edge) => ({
              id: edge.id,
              unitPair: JSON.parse(edge.id.slice("architecture:".length)) as [string, string],
              source: edge.source,
              target: edge.target,
              sourceHandle: edge.sourceHandleId ?? null,
              targetHandle: edge.targetHandleId ?? null,
              role: architectureEdgeModel.roles.get(edge.id) ?? null,
              members: edge.members.map((member) => ({
                id: member.id,
                sourceUnit: (() => {
                  const relation = relationById.get(member.id);
                  return relation ? architectureView.nodeUnits.get(relation.source) ?? null : null;
                })(),
                targetUnit: (() => {
                  const relation = relationById.get(member.id);
                  return relation ? architectureView.nodeUnits.get(relation.target) ?? null : null;
                })(),
              })).sort((a, b) => a.id.localeCompare(b.id)),
            })).sort((a, b) => a.id.localeCompare(b.id)),
            nodeVisuals: [...architectureVisuals].map(([unit, visual]) => ({ unit, ...visual })).sort((a, b) => a.unit.localeCompare(b.unit)),
            displayNodes: displayNodes.map((node) => {
              const data = node.data as CanvasNodeData;
              return {
                id: node.id,
                type: node.type,
                parent: node.parentNode ?? null,
                unit: architectureNodeUnit(architectureView!, workspaceRoot!, { id: node.id, type: node.type, data: node.data as Record<string, unknown> }),
                collapsed: "collapsed" in data ? Boolean(data.collapsed) : null,
                architectureClass: data.architectureClass ?? null,
                architectureLabel: data.architectureLabel ?? null,
                children: (data as CodeNodeData).childItems?.map((child) => ({ id: child.id, unit: architectureView!.nodeUnits.get(child.id) ?? null, architectureClass: child.architectureClass ?? null, architectureLabel: child.architectureLabel ?? null })) ?? [],
              };
            }),
          } : null,
          hiddenBySemanticLevel: hidden.size,
          selectedRepresentative: selectedNodeId ? { id: selectedNodeId, user: userProjection.get(selectedNodeId) ?? null, projected: projected.get(selectedNodeId) ?? null } : null,
          userCollapsedFiles: [...collapsedFilePathSet].sort(),
          explicitCollapsedFiles: [...explicitCollapsedFilePathSet].sort(),
          explicitCollapsedFolders: [...explicitCollapsedFolderPathSet].sort(),
          displayNodeIds: displayNodes.map((n) => n.id).sort(),
          drawnEdgeIds: edges.map((e) => e.id).sort(),
          rendererNodeIds: (rfRef.current?.getNodes() ?? []).map((n) => n.id).sort(),
          selectedDisplayIds: displayNodes.filter((n) => n.selected || (n.data as { selected?: boolean }).selected).map((n) => n.id).sort(),
          selectedSubtitle: (() => {
            if (!selectedNodeId) return null;
            for (const n of displayNodes) {
              const data = n.data as CodeNodeData;
              if (n.id === selectedNodeId) return data.subtitle ?? null;
              const child = data.childItems?.find((c) => c.id === selectedNodeId);
              if (child) return child.subtitle;
            }
            return null;
          })(),
          selectedSignature: selectedNodeId && graphNodeById.get(selectedNodeId) ? formatSignature(graphNodeById.get(selectedNodeId)!) : null,
          displayCollapsedFiles: displayCollapsedFilePathSet.size,
          displayCollapsedFolders: [...displayCollapsedFolderPathSet].sort(),
          userCollapsedFolders: [...collapsedFolderPathSet].sort(),
          // A level only adds collapsed groups: every group the user collapsed is drawn collapsed.
          userCollapsedKept: [...explicitCollapsedFilePathSet].every((f) => displayCollapsedFilePathSet.has(f)) &&
            [...explicitCollapsedFolderPathSet].every((f) => displayCollapsedFolderPathSet.has(f)),
          viewMode: semanticViewMode,
          openedInLevel: { files: [...openedInLevel.files].sort(), folders: [...openedInLevel.folders].sort() },
          internalByGroup: (() => {
            const out: Record<string, number> = {};
            for (const e of edgeProjection.internal) out[e.group] = (out[e.group] ?? 0) + 1;
            return out;
          })(),
          // Every drawn edge's count is its members (distinct analyzed relation IDs), as its badge shows.
          drawnMembers: edgeProjection.drawn.reduce((n, e) => n + e.members.length, 0),
          drawnCounts: Object.fromEntries(edges.filter((e) => e.data?.aggregate).map((e) => [e.id, e.data!.aggregate!.members.length])),
          times: { ...projectionTimes.current, edgesMs: profileTimes.current.drawnEdgesMs },
        };
      })(),
      // P18-E: the selected relation (drawn edge id and member relation ids), for the live checks
      selectedRelation: selectedAggregate ? { id: selectedAggregate.id, kind: selectedAggregate.kind, members: selectedAggregate.members.map((m) => m.id).sort(), siblings: (selectedAggregate.siblings ?? []).map((r) => r.id), overlapping: (selectedAggregate.overlapping ?? []).map((r) => r.id) } : null,
      // P17-D.1 Edge Focus: the focus set, its scope, the representatives drawn for it and the effective edges.
      edgeFocus: {
        focus: edgeFocus ?? null,
        applied: Boolean(edgeFocusScope),
        paused: focusPaused,
        scope: edgeFocusScope ? {
          focusedNodeIds: [...edgeFocusScope.focusedNodeIds].sort(),
          explicitEdgeIds: [...edgeFocusScope.explicitEdgeIds].sort(),
          relations: edgeFocusScope.edgeIds.size,
          nodes: edgeFocusScope.nodeIds.size,
          representatives: [...edgeFocusScope.focusedNodeIds].map((id) => [id, resolveVisibleNodeId(id)]),
        } : null,
        drawnEdges: drawnEdges.length,
        visibleEdges: visibleEdges.length,
        visibleEdgeIds: visibleEdges.map((e) => e.id).sort(),
        // Each visible drawn edge with its member relation IDs (a single relation is its own member).
        visibleEdgeMembers: Object.fromEntries(visibleEdges.map((e) => [e.id, e.members.map((m) => m.id)])),
        drawnMemberIds: drawnEdges.flatMap((e) => e.members.map((m) => m.id)),
        visibleMembers: visibleEdges.reduce((n, e) => n + e.members.length, 0),
        focusedMembers: edgeFocusScope ? visibleEdges.reduce((n, e) => n + e.members.filter((m) => edgeFocusScope.edgeIds.has(m.id)).length, 0) : null,
        explicitDrawnIds: edges.filter((e) => e.className?.includes("cgFocus--explicit")).map((e) => e.id).sort(),
        nodeStates: Object.fromEntries(displayNodes.filter((n) => n.className?.startsWith("cgFocus--")).map((n) => [n.id, n.className])),
        highlightedIds: displayNodes.filter((n) => (n.data as { highlighted?: boolean }).highlighted).map((n) => n.id).sort(),
        lastChange: (() => {
          const h = visibleEdgeHistoryRef.current;
          const d = diffVisibleEdges(h.previous, h.next);
          return { previous: h.previous.size, next: h.next.size, added: d.added.length, removed: d.removed.length };
        })(),
        times: { ...edgeFocusTimes.current },
        // The analyzed relations of the current (filtered) graph, so a harness can check the scope independently.
        relations: (filteredGraph?.edges ?? []).map((e) => [e.id, e.source, e.target, e.kind]),
      },
      // P17-G.1c: renderer recovery (why WebGL stopped, a pending retry, and the fallback / retry history).
      webglRecovery: { renderer, active: activeWebgl ? "webgl" : "reactflow", failure: webglFailure, retry: retryState, log: [...recoveryLogRef.current] },
      // P17-G.1b (profile-only): the current profile, and a comparison of layouts for the current state.
      layoutProfile,
      // P18-C3A: hybrid routing state (mode, methods, cache hits, deferred, refine time, pending).
      routing: { mode: edgeRoutingMode, stats: routeRefiner ? { ...routeRefiner.stats, pending: routeRefiner.pending } : null },
      // P17-E layout: canonical boxes of the current state, their consistency, and the last layout change (the
      // transition contract for P17-F: previous / target boxes, entering / persisting / exiting, anchor, camera).
      layout: (() => {
        const last = lastLayoutTransitionRef.current;
        const overlaps = findOverlaps(layoutBoxes);
        return {
          revision: layoutRevisionsRef.current.latest,
          stats: { ...layoutStatsRef.current },
          history: layoutHistoryRef.current.slice(-30),
          boxes: layoutBoxes.size,
          bbox: boundingBox(layoutBoxes),
          overlapCount: overlaps.length,
          overlaps: overlaps.slice(0, 12),
          containment: containmentProblems(layoutBoxes).slice(0, 12),
          positions: Object.fromEntries([...layoutBoxes].map(([id, b]) => [id, [Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h)]])),
          last: last ? {
            revision: last.revision, entering: last.entering.length, persisting: last.persisting.length, exiting: last.exiting.length,
            moved: last.moved.length, maxShift: Math.round(last.maxShift), meanShift: Math.round(last.meanShift), anchor: last.anchor,
            compensated: last.compensated, skipped: last.skipped ?? null, cameraBefore: last.cameraBefore ?? null, cameraAfter: last.cameraAfter ?? null,
            edges: { previous: last.edges.previous.length, next: last.edges.next.length }, layoutMs: last.layoutMs,
            contract: { hasPrevious: Object.keys(last.previous).length, hasNext: Object.keys(last.next).length },
          } : null,
        };
      })(),
      canvasRenders: store.canvasRenders ?? 0,
      restoredAfterFit: store.restoredAfterFit ?? 0,
      graph: filteredGraphSignature,
      selectedNodeId, selectedNodeIds: [...selectedNodeIds].sort(),
      rendererSelection: (rfRef.current?.getNodes() ?? []).filter((n) => n.selected).map((n) => n.id).sort(),
      effective: {
        files: [...effectiveLayoutState.collapsedFilePaths].sort(), folders: [...effectiveLayoutState.collapsedFolderPaths].sort(),
        collapsingFiles: [...effectiveLayoutState.collapsingFilePaths].sort(), expandingFiles: [...effectiveLayoutState.expandingFilePaths].sort(),
        collapsingFolders: [...effectiveLayoutState.collapsingFolderPaths].sort(), expandingFolders: [...effectiveLayoutState.expandingFolderPaths].sort(),
      },
      files: [...collapsedFilePathSet].sort(), folders: [...collapsedFolderPathSet].sort(),
      groups: displayNodes.filter((n) => n.type === "fileGroup" || n.type === "folderGroup")
        .map((n) => ({ id: n.id, parent: n.parentNode ?? null, kind: n.data.kind, collapsed: Boolean((n.data as FileGroupData | FolderGroupData).collapsed) })).sort((a, b) => a.id.localeCompare(b.id)),
      nodes: displayNodes.map((n) => ({ id: n.id, parent: n.parentNode ?? null, type: n.type })).sort((a, b) => a.id.localeCompare(b.id)),
      edges: edges.map((e) => ({ id: e.id, source: e.source, target: e.target, aggregate: e.data?.aggregate ? { kind: e.data.aggregate.kind, members: e.data.aggregate.members.map((m) => m.id).sort() } : null })).sort((a, b) => a.id.localeCompare(b.id)),
      rendererGroups: (rfRef.current?.getNodes() ?? []).filter((n) => n.type === "fileGroup" || n.type === "folderGroup")
        .map((n) => ({ id: n.id, collapsed: Boolean((n.data as FileGroupData | FolderGroupData).collapsed) })).sort((a, b) => a.id.localeCompare(b.id)),
    });
    store.canvasSnapshot = snapshot;
    (store as unknown as Record<string, unknown>).setLayoutProfile = (p: LayoutProfile | null) => { layoutBaselineRef.current = p === null; setLayoutProfile(p); };
    (store as unknown as Record<string, unknown>).layoutCompare = (opts: { aspects?: number[]; toggleFile?: string; canvas?: { w: number; h: number } } = {}) => {
      if (!filteredGraph) return null;
      const r = canvasFlowRef.current?.getBoundingClientRect();
      const cw = opts.canvas?.w ?? r?.width ?? 1, ch = opts.canvas?.h ?? r?.height ?? 1;
      const measure = (profile: LayoutProfile | null, files: ReadonlySet<string>) => {
        const t0 = performance.now();
        const lay = computeCanvasLayout(filteredGraph, files, displayCollapsedFolderPathSet, workspaceRoot, profile);
        const boxes = canvasLayoutBoxes(filteredGraph, lay);
        const ms = performance.now() - t0;
        const bb = boundingBox(boxes);
        const fit = Math.min(2.2, Math.max(minZoomFor(visibilityOnRef.current), Math.min((cw * 0.8) / Math.max(1, bb.w), (ch * 0.8) / Math.max(1, bb.h))));
        return { boxes, metrics: { w: Math.round(bb.w), h: Math.round(bb.h), area: Math.round(bb.area), aspect: +(bb.w / Math.max(1, bb.h)).toFixed(3), fitZoom: +fit.toFixed(4), cardScreenW: +(CODE_CARD.classWidth * fit).toFixed(1), layoutMs: +ms.toFixed(2), overlaps: findOverlaps(boxes).length, containment: containmentProblems(boxes).length, boxes: boxes.size } };
      };
      const files = displayCollapsedFilePathSet;
      const profiles: Array<[string, LayoutProfile | null]> = [["baseline", null], ["session", layoutProfile], ...(opts.aspects ?? []).map((a): [string, LayoutProfile] => ["aspect " + a, { aspect: a, revision: 0 }])];
      const out: Record<string, unknown> = { canvas: { w: Math.round(cw), h: Math.round(ch) } };
      for (const [name, p] of profiles) {
        const a = measure(p, files);
        let toggle: unknown = null;
        if (opts.toggleFile) {
          const suffix = opts.toggleFile;
          const file = filteredGraph.nodes.find((n) => n.kind === "file" && normalizePath(n.file).endsWith(suffix))?.file ?? suffix;
          const key = normalizePath(file);
          const other = new Set(files);
          if (other.has(key)) other.delete(key); else other.add(key);
          const b = measure(p, other);
          const tr = buildTransition(0, a.boxes, b.boxes, null);
          toggle = { maxShift: Math.round(tr.maxShift), moved: tr.moved.length, persisting: tr.persisting.length, afterAspect: b.metrics.aspect, afterArea: b.metrics.area };
        }
        out[name] = { ...a.metrics, toggle };
      }
      return out;
    };
    return () => { if (store.canvasSnapshot === snapshot) delete store.canvasSnapshot; };
  });
  /** The camera of the outgoing renderer, once, when a renderer switch shows the same graph. */
  const takeSwitchViewport = (): Viewport | null => {
    const kept = switchViewportRef.current;
    switchViewportRef.current = null;
    return !traceVisible && kept?.signature === filteredGraphSignature ? kept.viewport : null;
  };
  useLayoutEffect(() => {
    switchSignatureRef.current = filteredGraphSignature;
  }, [filteredGraphSignature]);
  const selectedVisibleNode = useMemo(
    () => (selectedNodeId ? nodes.find((node) => node.id === selectedNodeId) ?? null : null),
    [nodes, selectedNodeId],
  );

  const clearSnapshotTimers = useCallback(() => {
    for (const timerId of snapshotTimersRef.current) {
      window.clearTimeout(timerId);
    }
    snapshotTimersRef.current = [];
  }, []);

  const requestCanvasRecovery = useCallback((reason: string, detail: Record<string, unknown>) => {
    const now = Date.now();
    if (now - lastRecoveryAtRef.current < 1500) {
      pushWebviewDebugEvent("canvas.recovery.skipped.cooldown", {
        reason,
        recoveryTick,
      });
      return;
    }

    lastRecoveryAtRef.current = now;
    pushWebviewDebugEvent("canvas.recovery.requested", {
      reason,
      recoveryTick,
      ...detail,
    });
    setRecoveryTick((tick) => tick + 1);
  }, [recoveryTick]);

  const collectCanvasSnapshot = useCallback((reason: string, extra?: Record<string, unknown>) => {
    if (!ENABLE_CANVAS_DEBUG_SNAPSHOTS) {
      return;
    }
    const container = canvasFlowRef.current;
    const reactFlowRoot = container?.querySelector(".react-flow") as HTMLElement | null;
    const viewportEl = container?.querySelector(".react-flow__viewport") as HTMLElement | null;
    const domNodes = container?.querySelectorAll(".react-flow__node").length ?? 0;
    const domEdges = container?.querySelectorAll(".react-flow__edge").length ?? 0;
    const rect = reactFlowRoot?.getBoundingClientRect();
    const viewport = (
      rfRef.current as unknown as {
        getViewport?: () => { x: number; y: number; zoom: number };
      } | null
    )?.getViewport?.();
    const detail = {
      reason,
      hasData,
      visibleHasData,
      renderedNodes: nodes.length,
      renderedEdges: edges.length,
      domNodes,
      domEdges,
      rootWidth: rect ? Math.round(rect.width) : null,
      rootHeight: rect ? Math.round(rect.height) : null,
      viewportTransform: viewportEl?.style.transform ?? null,
      viewportX: viewport?.x ?? null,
      viewportY: viewport?.y ?? null,
      viewportZoom: viewport?.zoom ?? null,
      selectedNodeId,
      rootTarget,
      ...getGraphCounts(graph),
      ...(extra ?? {}),
    };

    pushWebviewDebugEvent("canvas.dom.snapshot", detail);

    const hasDomAnomaly =
      hasData &&
      (domNodes === 0 ||
        !rect ||
        rect.width <= 0 ||
        rect.height <= 0 ||
        viewport?.zoom === 0);
    if (hasDomAnomaly) {
      dumpWebviewDebugBuffer("canvas.dom.anomaly", detail, 35);
      requestCanvasRecovery(reason, detail);
    }
  }, [
    edges.length,
    graph,
    hasData,
    nodes.length,
    requestCanvasRecovery,
    rootTarget,
    selectedNodeId,
    visibleHasData,
  ]);

  const scheduleCanvasSnapshots = useCallback((reason: string, extra?: Record<string, unknown>) => {
    if (!ENABLE_CANVAS_DEBUG_SNAPSHOTS) {
      return;
    }
    clearSnapshotTimers();
    for (const delay of [0, 80, 240, 500]) {
      const timerId = window.setTimeout(() => {
        collectCanvasSnapshot(`${reason}@${delay}ms`, extra);
      }, delay);
      snapshotTimersRef.current.push(timerId);
    }
  }, [clearSnapshotTimers, collectCanvasSnapshot]);

  const handleNodeClick = (
    event: ReactMouseEvent,
    node: Node<CanvasNodeData>,
  ) => {
    if (handleGraphDebuggerPickClick(node.id, event)) return;
    const toggle = isMultiSelectEvent(event);
    const graphNode = graph?.nodes.find((n) => n.id === node.id);
    pushWebviewDebugEvent("canvas.node.click", {
      nodeId: node.id,
      visibleNodeId: node.id,
      visibleKind: node.data.kind,
      graphNodeKind: graphNode?.kind ?? null,
      filePath: "file" in node.data ? node.data.file : null,
      isExternal: node.data.kind === "external",
      toggle,
      renderedNodes: nodes.length,
      renderedEdges: edges.length,
      ...getGraphCounts(graph),
    });
    scheduleCanvasSnapshots("node-click", {
      nodeId: node.id,
      visibleKind: node.data.kind,
    });
    // D2: a click on a group node (the body of a hidden group) selects it and, without a modifier, shows what it holds. No camera move, no pulse.
    if (visibilityOn && (node.data.kind === "file" || node.data.kind === "folder")) {
      const group = node.data as FileGroupData | FolderGroupData;
      if (!toggle && group.collapsed) toggleGroupVisibility(group.kind, group.kind === "file" ? normalizePath((group as FileGroupData).file) : (group as FolderGroupData).path, true);
      onSelectNode(node.id, { toggle });
      return;
    }
    if (
      event.detail >= 2 &&
      node.data.kind !== "file" &&
      node.data.kind !== "folder" &&
      graphNode
    ) {
      cancelCanvasFocus();
      onOpenNode?.(graphNode);
      return;
    }
    setFocusPulseRequest((current) => ({
      nodeId: node.id,
      visibleNodeId: node.id,
      token: (current?.token ?? 0) + 1,
    }));
    onSelectNode(node.id, { toggle });
    if (adaptiveOnRef.current) cameraIntentUntilRef.current = Date.now() + 900; // see the embedded-card click above
    setCanvasFocusRequest((current) => ({
      visibleNodeId: node.id,
      token: (current?.token ?? 0) + 1,
      toggle,
    }));
  };

  const handleNodeDoubleClick = (
    event: ReactMouseEvent,
    node: Node<CanvasNodeData>,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    cancelCanvasFocus();
    const graphNode = graph?.nodes.find((n) => n.id === node.id);
    pushWebviewDebugEvent("canvas.node.doubleClick", {
      nodeId: node.id,
      visibleKind: node.data.kind,
      graphNodeKind: graphNode?.kind ?? null,
      filePath: graphNode?.file ?? ("file" in node.data ? node.data.file : null),
    });
    if (node.data.kind === "file" || node.data.kind === "folder" || !graphNode) return;
    onOpenNode?.(graphNode);
  };

  // P17-G.1d: the canvas context menu opened Scaffold Lab, which is removed. The browser menu stays suppressed on the
  // canvas (as before), and a right click on a code node still selects it.
  const handleCanvasContextMenu = (event: ReactDomMouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, input, textarea, select, a")) {
      return;
    }
    event.preventDefault();
  };

  const handleNodeContextMenu = (
    event: ReactMouseEvent,
    node: Node<CanvasNodeData>,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    pushWebviewDebugEvent("canvas.node.contextMenu", { nodeId: node.id, visibleKind: node.data.kind, selectedNodeId });
    if (node.data.kind !== "folder") {
      onSelectNode(node.id);
    }
  };

  const onZoomIn = () => { userCameraRef.current = true; semanticZoom.releaseFraming(); rfRef.current?.zoomIn?.(); };
  const onZoomOut = () => { userCameraRef.current = true; semanticZoom.releaseFraming(); rfRef.current?.zoomOut?.(); };
  const onFocusSelection = () => {
    // P17-E: the move itself may cross a level (Auto); the layout must not correct the camera meanwhile.
    cameraIntentUntilRef.current = Date.now() + 900;
    userCameraRef.current = true;
    const inst = rfRef.current;
    if (!inst || !visibleSelectedNodeId) return;
    // P17-B/D, Auto: File and Folder levels anchor to the Symbol layout, so the hidden element's Symbol position is
    // where it appears once the camera's zoom (1.2) brings Symbol back. Focus there instead of on its group.
    // Manual: the user's level is kept, so the camera goes to what is drawn — the element or its representative.
    if (levelProjected && !manualView && selectedNodeId) {
      const structureId = userProjection.get(selectedNodeId)?.visibleId ?? selectedNodeId;
      const target = structureNodes.find((node) => node.id === structureId);
      const pos = target ? absolutePosition(structureNodes, structureId) : null;
      if (target && pos) {
        const width = Number(target.style?.width) || target.width || 210;
        const height = Number(target.style?.height) || target.height || 72;
        void inst.setCenter(pos.x + width / 2, pos.y + height / 2, { zoom: 1.2, duration: 320 });
        return;
      }
    }

    const node = inst.getNode(visibleSelectedNodeId);
    if (!node) return;
    focusCanvasNode(inst, node, 1.2, 320);
  };

  // P24-B9: canvas-owned view state, read at the moment an export reads the canvas (latest render, no effect dependencies).
  const exportViewRef = useRef({ collapsedFiles: [] as string[], collapsedFolders: [] as string[], level: null as string | null });
  exportViewRef.current = { collapsedFiles: collapsedFilePaths, collapsedFolders: collapsedFolderPaths, level: semanticZoom.applied ?? null };
  // DOM-measured sizes are noisy (sub-pixel re-measurement), so for the React Flow renderer the key uses node positions rounded to whole pixels
  // and ignores sizes; the WebGL scene's own geometry is exact and is hashed in full.
  const readExportView = useCallback((display: SnapshotResult["display"], coarse = !activeWebgl): SnapshotResult["view"] => {
    const v = exportViewRef.current;
    let h = 5381;
    const mix = (s: string) => { for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; };
    for (const n of display?.nodes ?? []) mix(coarse ? `${n.id}|${Math.round(n.x ?? 0)}|${Math.round(n.y ?? 0)};` : `${n.id}|${n.x ?? ""}|${n.y ?? ""}|${n.w ?? ""}|${n.h ?? ""};`);
    for (const e of display?.edges ?? []) mix(`${e.id}|${e.members.length};`);
    return { collapsedFiles: v.collapsedFiles, collapsedFolders: v.collapsedFolders, semanticLevel: v.level, key: `${v.level}|${v.collapsedFiles.join(",")}|${v.collapsedFolders.join(",")}|${display?.nodes.length ?? 0}|${display?.edges.length ?? 0}|${h}` };
  }, [activeWebgl]);
  const waitUntilSettled = async () => {
    const probe = webglProbeRef.current;
    if (!probe) return;
    const t0 = performance.now();
    // A running transition, camera animation or route refinement is never forced to finish: wait for it (bounded).
    while (!probe.isSettled()) {
      if (performance.now() - t0 > 6000) throw new Error("The graph kept moving for 6 s; export was not started. Try again when it is still.");
      await new Promise((r) => window.setTimeout(r, 40));
    }
  };

  const exportFullGraphSnapshot = useCallback(async (request: SnapshotRequest): Promise<SnapshotResult> => {
    const { format } = request;
    const notes: string[] = [];
    if (!visibleHasData) throw new Error("Graph canvas is not ready");
    if (format === "presentation") {
      // Graph Data: the displayed model, read-only; no picture is produced.
      if (activeWebgl && webglProbeRef.current) {
        const p = webglProbeRef.current.presentation();
        const display = { nodes: p.nodes.map((n) => ({ id: n.id, kind: n.kind, x: n.x, y: n.y, w: n.w, h: n.h, parent: n.parent })), edges: p.edges.map((e) => ({ id: e.id, source: e.source, target: e.target, type: e.type, kind: e.kind, members: e.members })) };
        return { data: "", engine: "webgl-vector", display, notes, view: readExportView(display) };
      }
      const inst = rfRef.current;
      if (!inst) throw new Error("Graph canvas is not ready");
      const display = {
        nodes: inst.getNodes().map((n) => ({ id: n.id, kind: String(n.type ?? ""), x: Math.round(n.position.x * 100) / 100, y: Math.round(n.position.y * 100) / 100, w: n.width ?? undefined, h: n.height ?? undefined, parent: n.parentNode ?? null })),
        edges: inst.getEdges().map((e) => { const d = (e.data ?? {}) as { aggregate?: { kind?: string; members?: Array<{ id: string }> }; kind?: string }; return { id: e.id, source: e.source, target: e.target, type: String(e.type ?? ""), kind: String(d.aggregate?.kind ?? d.kind ?? e.type ?? ""), members: d.aggregate?.members?.map((m) => m.id) ?? [] }; }),
      };
      return { data: "", engine: "dom-svg", display, notes, view: readExportView(display) };
    }
    if (activeWebgl) await waitUntilSettled();
    const mark = startExportTrace({ format, renderer: activeWebgl ? "webgl" : "reactflow" });
    if (activeWebgl && format === "jpg") {
      const snapshot = webglSnapshotRef.current;
      if (!snapshot) throw new Error("Graph canvas is not ready");
      const background = exportBackground(canvasFlowRef.current);
      // P24-B1: the export contract is the current state (level, groups, focus, theme). Nothing is switched for the
      // export, so the camera, level and layout cannot change (no suspension, no re-layout, no camera compensation).
      return { data: snapshot(EXPORT_PADDING, background), engine: "webgl-jpg", display: null, notes, view: readExportView(null) };
    }
    if (activeWebgl && format === "svg" && webglVectorRef.current) {
      // P24-B7: vector SVG painted by the scene's own painters; the live scene is untouched (read-only settle step).
      try {
        // Test-only hook: lets a harness prove that a fallback to the DOM exporter is announced to the user.
        if ((window as unknown as { __cogicForceVectorFailure?: boolean }).__cogicForceVectorFailure) throw new Error("forced for a test");
        const out = webglVectorRef.current(EXPORT_PADDING, exportBackground(canvasFlowRef.current), request.idOf ?? ((id) => id), request.title ?? "Cogic graph");
        mark("encoded", { length: out.svg.length, vector: true, nodes: out.nodeCount, edges: out.edgeCount, labels: out.labelCount });
        if (out.edgesWithoutRoute) notes.push(`${out.edgesWithoutRoute} relation(s) had no drawn route and are not in the picture.`);
        return { data: out.svg, engine: "webgl-vector", display: out.display, notes, view: readExportView(out.display) };
      } catch (error) {
        notes.push(`Vector export was not possible (${error instanceof Error ? error.message : String(error)}); the DOM export was used instead.`);
      }
    }

    // P24-B9: the level is kept and the live canvas is not touched: both renderers draw into a separate hidden React Flow tree.
    const levelWasApplied = semanticZoom.applied !== null;
    try {
      const inst = await new Promise<ReactFlowInstance>((resolve, reject) => {
        const timeout = window.setTimeout(() => reject(new Error("SVG export canvas did not initialize")), 5000);
        setExportFlow({ onInit: (instance) => {
          window.clearTimeout(timeout);
          resolve(instance);
        } });
      });
      const container = exportFlowRef.current;
      if (!inst || !container) throw new Error("Graph canvas is not ready");
      await waitForAnimationFrames(2);

      const reactFlowRoot = container.querySelector(".react-flow") as HTMLElement | null;
      if (levelWasApplied && reactFlowRoot) {
        await waitForAnimationFrames(1);
        await finishCssTransitions(reactFlowRoot);
      }
      const exportViewport = reactFlowRoot?.querySelector(".react-flow__viewport") as HTMLElement | null;
      const renderedNodes = inst.getNodes();
      if (!reactFlowRoot || !exportViewport || renderedNodes.length === 0) {
        throw new Error("Graph canvas is not ready");
      }

      const displayInfo: SnapshotResult["display"] = {
        nodes: renderedNodes.map((n) => ({ id: n.id, kind: String(n.type ?? "") })),
        edges: inst.getEdges().map((e) => {
          const d = (e.data ?? {}) as { aggregate?: { kind?: string; members?: Array<{ id: string }> }; kind?: string };
          return { id: e.id, source: e.source, target: e.target, type: String(e.type ?? ""), kind: String(d.aggregate?.kind ?? d.kind ?? e.type ?? ""), members: d.aggregate?.members?.map((m) => m.id) ?? [] };
        }),
      };
      mark("mounted", { nodes: renderedNodes.length, edges: inst.getEdges().length, domElements: reactFlowRoot.querySelectorAll("*").length });
      const bounds = getNodesBounds(renderedNodes);
      if (
        !Number.isFinite(bounds.x) ||
        !Number.isFinite(bounds.y) ||
        !Number.isFinite(bounds.width) ||
        !Number.isFinite(bounds.height)
      ) {
        throw new Error("Graph bounds are invalid");
      }

      const exportWidth = Math.max(320, Math.ceil(bounds.width + EXPORT_PADDING * 2));
      const exportHeight = Math.max(240, Math.ceil(bounds.height + EXPORT_PADDING * 2));
      const resizeTargets = [
        reactFlowRoot,
        ...Array.from(
          reactFlowRoot.querySelectorAll<HTMLElement>(
            ".react-flow__renderer, .react-flow__pane, .react-flow__selectionpane, .react-flow__edges, .react-flow__edgelabel-renderer, .react-flow__nodes",
          ),
        ),
      ];
      // The viewport is restored too: React Flow writes its transform only when the view moves,
      // so an export transform left behind would stay on screen. Every change below happens
      // inside withTemporaryStyles, so every exit path puts the inline styles back.
      try {
        return await withTemporaryStyles(
          [...resizeTargets, exportViewport],
          EXPORT_STYLE_PROPERTIES,
          async () => {
            const background = exportBackground(canvasFlowRef.current);
            Object.assign(reactFlowRoot.style, {
              width: `${exportWidth}px`,
              height: `${exportHeight}px`,
              overflow: "hidden",
              background,
            });

            resizeTargets.slice(1).forEach((element) => {
              element.style.width = `${exportWidth}px`;
              element.style.height = `${exportHeight}px`;
            });

            exportViewport.style.transform = `translate(${Math.round(EXPORT_PADDING - bounds.x)}px, ${Math.round(EXPORT_PADDING - bounds.y)}px) scale(1)`;
            await waitForAnimationFrames(2);
            const pixelRatio = format === "jpg" ? 2 : 1;
            mark("sized", {
              bounds: { x: Math.round(bounds.x), y: Math.round(bounds.y), width: Math.round(bounds.width), height: Math.round(bounds.height) },
              cssPx: [exportWidth, exportHeight], pixelRatio, outputPx: [exportWidth * pixelRatio, exportHeight * pixelRatio],
              rgbaMiB: Math.round((exportWidth * pixelRatio * exportHeight * pixelRatio * 4) / 1048576),
            });

            // P16-D: the export library loads on the first export only.
            const { toSvg } = await import("html-to-image");
            const styles = exportStyleProperties();
            mark("library", { background, styleProperties: styles.properties.length, customKept: styles.customKept, customDropped: styles.customDropped });
            if (format === "svg") {
              const svg = await toSvg(reactFlowRoot, {
                cacheBust: true,
                backgroundColor: background,
                includeStyleProperties: styles.properties,
                width: exportWidth,
                height: exportHeight,
                filter: exportNodeFilter,
              });
              mark("encoded", { length: svg.length });
              return { data: svg, engine: "dom-svg" as const, display: displayInfo, notes, view: readExportView(displayInfo) };
            }

            const jpg = await renderJpeg(toSvg, reactFlowRoot, {
              cacheBust: true,
              pixelRatio,
              quality: 0.94,
              backgroundColor: background,
              includeStyleProperties: styles.properties,
              width: exportWidth,
              height: exportHeight,
              canvasWidth: exportWidth,
              canvasHeight: exportHeight,
              filter: exportNodeFilter,
            }, mark, SNAPSHOT_CANVAS_SETTINGS);
            mark("encoded", { length: jpg.length });
            return { data: jpg, engine: "dom-jpg" as const, display: displayInfo, notes, view: readExportView(displayInfo) };
          },
        );
      } finally {
        // The store is the truth: if the view moved during the export, the restored inline value
        // is stale. Same format as React Flow's own viewport, so its next render agrees.
        const { x, y, zoom } = inst.getViewport();
        exportViewport.style.transform = `translate(${x}px,${y}px) scale(${zoom})`;
      }
    } finally {
      setExportFlow(null);
      mark("restored");
    }
  }, [activeWebgl, readExportView, semanticZoom, visibleHasData]);

  useEffect(() => {
    onRegisterSnapshotExporter?.(exportFullGraphSnapshot);
    return () => {
      onRegisterSnapshotExporter?.(null);
    };
  }, [exportFullGraphSnapshot, onRegisterSnapshotExporter]);

  useEffect(() => {
    pushWebviewDebugEvent("canvas.reactflow.topology-changed", {
      visibleHasData,
      renderedNodes: nodes.length,
      renderedEdges: edges.length,
      recoveryTick,
      nodeTopologyKey: shortenTopologyKey(nodeTopologyKey),
      edgeTopologyKey: shortenTopologyKey(edgeTopologyKey),
    });
    scheduleCanvasSnapshots("topology-changed");
  }, [
    edgeTopologyKey,
    nodeTopologyKey,
    visibleHasData,
    nodes.length,
    edges.length,
    recoveryTick,
    scheduleCanvasSnapshots,
  ]);

  useEffect(() => {
    if (!pipelineEnabled || !profileRequestId || !graph) return;
    profileWebview("canvas.commit", profileRequestId, {
      nodesMs: profileTimes.current.nodesMs, drawnEdgesMs: profileTimes.current.drawnEdgesMs, edgesMs: profileTimes.current.edgesMs,
      flowNodes: nodes.length, flowEdges: edges.length,
      graphNodes: graph.nodes.length, graphEdges: graph.edges.length,
    });
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        profileWebview("canvas.twoAnimationFrames", profileRequestId, {
          visible: document.visibilityState, domNodes: canvasFlowRef.current?.querySelectorAll(".react-flow__node").length ?? 0,
        });
      });
    });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
  }, [profileRequestId, graph, nodes, edges]);

  useEffect(() => {
    return () => {
      clearSnapshotTimers();
    };
  }, [clearSnapshotTimers]);

  // When a trace ends and the same graph as before it comes back, the view goes back to where it
  // was instead of being fitted again. Any other graph is fitted as usual.
  useEffect(() => {
    if (wasTraceVisibleRef.current && !traceVisible) {
      traceExitViewportRef.current = normalViewportRef.current;
    } else if (traceVisible) {
      traceExitViewportRef.current = null;
    }
    wasTraceVisibleRef.current = traceVisible;
  }, [traceVisible]);

  useEffect(() => {
    if (!ENABLE_AUTO_VIEWPORT_EFFECTS) return;
    if (!visibleHasData) return;
    if (topologyFitSuppressedUntil > Date.now()) return;

    const rafId = window.requestAnimationFrame(() => {
      const saved = traceExitViewportRef.current;
      traceExitViewportRef.current = null;
      if (saved && saved.signature === filteredGraphSignature && rfRef.current) {
        // Also stops the fit that React Flow's mount may have started.
        void rfRef.current.setViewport(saved.viewport);
        return;
      }
      frameGraph(rfRef.current, 160);
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [filteredGraphSignature, topologyFitSuppressedUntil, visibleHasData, frameGraph]);

  useEffect(() => {
    if (lastVisibleHasDataRef.current === visibleHasData) return;
    lastVisibleHasDataRef.current = visibleHasData;

    const detail = {
      visibleHasData,
      hasData,
      renderedNodes: nodes.length,
      renderedEdges: edges.length,
      filteredNodes: filteredGraph?.nodes.length ?? 0,
      filteredEdges: filteredGraph?.edges.length ?? 0,
      selectedNodeId,
      rootTarget,
      highlightedEdgeId,
      nodeTopologyKey: shortenTopologyKey(nodeTopologyKey),
      edgeTopologyKey: shortenTopologyKey(edgeTopologyKey),
      ...getGraphCounts(graph),
    };

    pushWebviewDebugEvent("canvas.visibleHasData.changed", detail);
    if (!visibleHasData && hasData) {
      dumpWebviewDebugBuffer("canvas.visibleHasData.false", detail, 35);
    }
  }, [
    edgeTopologyKey,
    filteredGraph,
    graph,
    hasData,
    highlightedEdgeId,
    nodeTopologyKey,
    nodes.length,
    edges.length,
    rootTarget,
    selectedNodeId,
    visibleHasData,
  ]);

  useEffect(() => {
    if (!ENABLE_AUTO_VIEWPORT_EFFECTS) return;
    const inst = rfRef.current;
    if (!inst || !traceVisible || !traceFocusEvent || traceCursor <= 0) return;

    if (traceFocusEvent.type === "node") {
      if (!visibleTraceActiveNodeId) return;
      const rfNode = inst.getNode(visibleTraceActiveNodeId);
      if (!rfNode) return;
      focusCanvasNode(inst, rfNode, 1.15, 350);
      return;
    }

    const sourceNodeId = resolveVisibleNodeId(traceFocusEvent.edge.source);
    const targetNodeId = resolveVisibleNodeId(traceFocusEvent.edge.target);
    if (!sourceNodeId || !targetNodeId) return;
    const sourceNode = inst.getNode(sourceNodeId);
    const targetNode = inst.getNode(targetNodeId);
    if (!sourceNode || !targetNode) return;

    if (sourceNode.id === targetNode.id) {
      focusCanvasNode(inst, sourceNode, 1.05, 320);
      return;
    }

    focusCanvasNodePair(inst, sourceNode, targetNode, 0.9, 350);
  }, [
    nodes,
    resolveVisibleNodeId,
    traceCursor,
    traceFocusEvent,
    traceVisible,
    visibleTraceActiveNodeId,
  ]);

  // P17-B: a level change moves the visible representative of a highlighted edge or Inspector target; that alone
  // must not move the camera (the request did not change).
  const highlightFocusLodRef = useRef(semanticLod);
  const inspectorFocusLodRef = useRef(semanticLod);
  useEffect(() => {
    if (!ENABLE_AUTO_VIEWPORT_EFFECTS) return;
    const lodChanged = highlightFocusLodRef.current !== semanticLod;
    highlightFocusLodRef.current = semanticLod;
    if (lodChanged) return;
    const inst = rfRef.current;
    if (!inst || !highlightedEdgeId || visibleHighlightedNodeIds.size === 0) return;

    const [firstId, secondId] = [...visibleHighlightedNodeIds];
    const firstNode = firstId ? inst.getNode(firstId) : null;
    const secondNode = secondId ? inst.getNode(secondId) : null;
    if (!firstNode && !secondNode) return;

    if (firstNode && secondNode) {
      focusCanvasNodePair(inst, firstNode, secondNode, 1.05, 320);
      return;
    }

    const node = firstNode ?? secondNode;
    if (!node) return;
    focusCanvasNode(inst, node, 1.15, 320);
  }, [highlightedEdgeId, semanticLod, visibleHighlightedNodeIds]);

  useEffect(() => {
    if (!ENABLE_AUTO_VIEWPORT_EFFECTS) return;
    const lodChanged = inspectorFocusLodRef.current !== semanticLod;
    inspectorFocusLodRef.current = semanticLod;
    if (lodChanged) return;
    const inst = rfRef.current;
    if (!inst || !visibleInspectorFocusNodeId || !inspectorFocusRequest) return;

    const node = inst.getNode(visibleInspectorFocusNodeId);
    if (!node) return;
    focusCanvasNode(inst, node, 1.18, 320);
  }, [inspectorFocusRequest, semanticLod, visibleInspectorFocusNodeId]);

  useEffect(() => {
    const inst = rfRef.current;
    if (!inst) return;
    if (graphDebuggerMode) {
      explorationViewportRef.current = null;
      return;
    }
    if (runtimeSessionActive) {
      explorationViewportRef.current ??= inst.getViewport();
    } else if (explorationViewportRef.current) {
      void inst.setViewport(explorationViewportRef.current);
      explorationViewportRef.current = null;
    }
  }, [graphDebuggerMode, runtimeSessionActive]);

  useEffect(() => {
    if (!ENABLE_AUTO_VIEWPORT_EFFECTS) return;
    const inst = rfRef.current;
    if (!inst || !visibleRuntimeActiveNodeId || !runtimeFocusRequest) return;

    const node = inst.getNode(visibleRuntimeActiveNodeId);
    if (!node) return;
    focusCanvasNode(inst, node, 1.2, 320);
  }, [runtimeFocusRequest, visibleRuntimeActiveNodeId]);

  useEffect(() => {
    if (!runtimeFocusRequest || !visibleRuntimeActiveNodeId) return;

    pushWebviewDebugEvent("canvas.runtime-focus.changed", {
      runtimeNodeId: runtimeFocusRequest.nodeId,
      visibleRuntimeNodeId: visibleRuntimeActiveNodeId,
      runtimeToken: runtimeFocusRequest.token,
      visibleHasData,
      renderedNodes: nodes.length,
      renderedEdges: edges.length,
      ...getGraphCounts(graph),
    });
    scheduleCanvasSnapshots("runtime-focus", {
      runtimeNodeId: runtimeFocusRequest.nodeId,
      visibleRuntimeNodeId: visibleRuntimeActiveNodeId,
      runtimeToken: runtimeFocusRequest.token,
    });
  }, [
    graph,
    nodes.length,
    edges.length,
    runtimeFocusRequest,
    scheduleCanvasSnapshots,
    visibleHasData,
    visibleRuntimeActiveNodeId,
  ]);

  useEffect(() => {
    const inst = rfRef.current;
    if (!inst || !canvasFocusRequest) return;

    const run = () => {
      const currentInst = rfRef.current;
      if (!currentInst) return;
      const node = currentInst.getNode(canvasFocusRequest.visibleNodeId);
      if (!node) return;
      // Adaptive, plain click (both renderers): a zoom below 1.2 is raised to it, a zoom at or above it is kept (the click centres the card, it never zooms out). Everything else: 1.2 as before.
      const zoom = adaptiveOnRef.current && !canvasFocusRequest.toggle ? symbolClickZoom(currentInst.getViewport().zoom) : 1.2;
      focusCanvasNode(currentInst, node, zoom, 260, {
        y: canvasFocusRequest.focusOffsetY ?? 0,
      });
    };
    // The 150 ms wait is for DOM measuring (React Flow). The WebGL scene has the clicked card's final size (the Focus Detail form included) in the same commit,
    // so with it the move starts two frames after the click instead of after a wait that runs before it: the card expands and the camera moves together.
    if (adaptiveOnRef.current && activeWebglRef.current && !canvasFocusRequest.toggle) {
      let r2 = 0;
      const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(run); });
      return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); };
    }
    const timerId = window.setTimeout(run, 150);

    return () => window.clearTimeout(timerId);
  }, [canvasFocusRequest]);

  useEffect(() => {
    const inst = rfRef.current;
    if (!inst || !groupFollowRequest) return;
    if (handledGroupFollowTokenRef.current === groupFollowRequest.token) return;

    const node = inst.getNode(groupFollowRequest.nodeId);
    if (!node) return;

    cameraIntentUntilRef.current = Date.now() + 700;
    focusCanvasNode(inst, node, 1.02, 140);
    handledGroupFollowTokenRef.current = groupFollowRequest.token;
  }, [groupFollowRequest, nodeTopologyKey]);

  const renderEmptyState = (mode: "no-graph" | "no-visible") =>
    (
      <div className={["emptyState", mode === "no-visible" ? "emptyState--overlay" : ""].join(" ")}>
        {notice && mode === "no-graph" ? (
          <div
            className={[
              "canvasNotice",
              "canvasNotice--inline",
              `canvasNotice--${notice.severity}`,
            ].join(" ")}
          >
            <div className="canvasNoticeTitle">{notice.message}</div>
            {notice.detail ? (
              <div className="canvasNoticeDetail">{notice.detail}</div>
            ) : null}
          </div>
        ) : null}
        <div className="emptyIcon">
          <Sigma size={20} />
        </div>
        <div className="emptyTitle">
          {mode === "no-visible" ? "No visible nodes" : "No graph yet"}
        </div>
        <div className="emptySub">
          {mode === "no-visible"
            ? "Graph data exists, but the current render pass found no visible nodes."
            : "Open a TypeScript/JavaScript file, then click Generate."}
        </div>
        <div className="emptyActions">
          <button className="btnPrimary" onClick={onGenerateFromActive}>
            Generate from active file
          </button>
        </div>
      </div>
    );

  const renderLoadingState = (mode: "overlay" | "inline") => (
    <div
      className={[
        "canvasLoading",
        mode === "overlay" ? "canvasLoading--overlay" : "canvasLoading--inline",
      ].join(" ")}
    >
      <div className="canvasLoadingIcon">
        <CogicLoader size="lg" />
      </div>
      <div className="canvasLoadingBody">
        <div className="canvasLoadingTitle">
          {loadingState?.message ?? "Rendering graph..."}
        </div>
        <div className="canvasLoadingDetail">
          {loadingState?.detail ?? "Analyzing files and preparing the graph view."}
        </div>
      </div>
    </div>
  );

  // P17-F: how the scene shows the change it is about to receive, judged against the last committed scene. A new
  // graph, a trace, export and React Flow change at once; a level change, a group toggle or an Edge Focus change
  // animate (the scene picks the timing; reduced motion turns it off).
  const focusKey = edgeFocusScope
    ? `${[...edgeFocusScope.focusedNodeIds].join(",")}|${[...edgeFocusScope.explicitEdgeIds].join(",")}`
    : "";
  const committedSceneRef = useRef<{ lod: SemanticLod | null; layoutKey: string; graph: string; focus: string } | null>(null);
  const transitionKind: TransitionKind = (() => {
    const h = committedSceneRef.current;
    // P17-F: only with Semantic Zoom or Edge Focus on (both on by default since 0.1.0; each can be set to false).
    if (!semanticZoomEnabled && edgeFocus === undefined) return "none";
    if (!h || !activeWebgl || traceVisible || h.graph !== filteredGraphSignature) return "none";
    if (h.lod !== semanticLod) return scrollLinked && (h.lod === "file" || h.lod === "symbol") && (semanticLod === "file" || semanticLod === "symbol") ? "none" : "level";
    if (h.layoutKey !== layoutKey) return "group";
    if (h.focus !== focusKey) return "focus";
    return "none";
  })();
  useLayoutEffect(() => {
    committedSceneRef.current = { lod: semanticLod, layoutKey, graph: filteredGraphSignature, focus: focusKey };
  });
  // Overlays shared by both renderers (P16): zoom/focus/fit controls, banners, notices, trace controls.
  const canvasOverlays = (
    <>
      {scrollLinked ? <ScrollTuningPanel tick={tuningTick} band={scrollBandRef.current()} cardHeight={scrollCardHeight.current.h} progress={blendProgress} zoom={semanticZoom.state.zoom} layer={semanticLod} openFolders={regionalFolderIds.size} /> : null}

              <div className="canvasControls canvasOverlay">
                <button className="iconBtn" onClick={onZoomIn} title="Zoom in">
                  <ZoomIn size={16} />
                </button>
                <button
                  className="iconBtn"
                  onClick={onZoomOut}
                  title="Zoom out"
                >
                  <ZoomOut size={16} />
                </button>
                <button
                  className="iconBtn"
                  onClick={onFocusSelection}
                  title={
                    selectedNodeId ? "Focus Selection" : "Focus Selection (select a node first)"
                  }
                  disabled={!selectedNodeId}
                >
                  <Crosshair size={16} />
                </button>
                <button
                  className={["iconBtn", focusMode ? "iconBtn--active" : ""].join(" ")}
                  onClick={() => setFocusMode((current) => !current)}
                  aria-pressed={focusMode}
                  data-focus-state={focusUiState}
                  disabled={!focusMode && !canFocusSelection}
                  title={
                    focusUiState === "active"
                      ? "Focus 1-hop: on (click to turn off)"
                      : focusUiState === "paused"
                        ? "Focus 1-hop: paused while a trace, debug session or flow highlight is shown"
                        : focusUiState === "idle"
                          ? "Focus 1-hop: on, select one code node"
                          : canFocusSelection
                            ? "Focus 1-hop: highlight what the selection connects to directly"
                            : "Focus 1-hop (select one code node first)"
                  }
                >
                  <FocusIcon size={16} />
                </button>
                <button
                  className="iconBtn"
                  onClick={() => frameGraph(rfRef.current, 400)}
                  title="Fit Graph"
                >
                  <Network size={16} />
                </button>
                {/* P17-G.1b: Fit moves the camera only; Re-layout arranges the graph for the canvas as it is now. */}
                {activeWebgl ? (
                  <button
                    className="iconBtn"
                    onClick={relayoutToCanvas}
                    title="Re-layout for this canvas shape"
                    aria-label="Re-layout for this canvas shape"
                    data-layout-revision={layoutProfile?.revision ?? 0}
                  >
                    <LayoutGrid size={16} />
                  </button>
                ) : null}
              </div>

              {/* Root bar (G.1b composition: the current root and Clear root; P17-G.1d minimal surface) */}
              {rootTarget ? (
                <div className="rootBanner canvasOverlay">
                  {rootTarget.kind === "folder" ? <Folder size={13} className="rootIcon" aria-hidden="true" /> : <FileCode2 size={13} className="rootIcon" aria-hidden="true" />}
                  <div className="rootText">
                    Root {rootTarget.kind}: <b>{baseName(rootTarget.path)}</b>
                  </div>
                  <button className="btnGhost" onClick={onClearRoot}>
                    Clear root
                  </button>
                </div>
              ) : null}

              {renderer === "webgl" && (webglFailure || retryState === "pending") ? (
                <CompatibilityNotice failure={webglFailure} pending={retryState === "pending"} onRetry={retryWebgl} />
              ) : null}


              {notice?.source === "typescript-diagnostics" ? (
                <DiagnosticsSummary notice={notice} onShow={onShowDiagnostics} />
              ) : notice ? (
                <div
                  className={[
                    "canvasNotice",
                    "canvasOverlay",
                    `canvasNotice--${notice.severity}`,
                  ].join(" ")}
                >
                  <div className="canvasNoticeTitle">{notice.message}</div>
                  {notice.detail ? (
                    <div className="canvasNoticeDetail">{notice.detail}</div>
                  ) : null}
                </div>
              ) : null}

              {/* Filter/search props are currently handled upstream or will be applied later */}
              <div style={{ display: "none" }}>
                {activeFilter.join(",")} {searchQuery}
              </div>

              {/* Selection actions */}
              {selectedVisibleNode?.data.kind === "file" || selectedVisibleNode?.data.kind === "folder" ? (
                <div className="selectionBanner canvasOverlay">
                  {selectedVisibleNode?.data.kind === "file" ? (
                    <button className="btnGhost" onClick={onUseSelectedFileAsRoot}>
                      Use selected file as root
                    </button>
                  ) : (
                    <button
                      className="btnGhost"
                      onClick={() => onUseSelectedFolderAsRoot((selectedVisibleNode.data as FolderGroupData).path)}
                    >
                      Use selected folder as root
                    </button>
                  )}
                </div>
              ) : null}

              {focusTargets.length ? (
                <FocusBar
                  targets={focusTargets}
                  paused={focusPaused}
                  raised={selectedVisibleNode?.data.kind === "file" || selectedVisibleNode?.data.kind === "folder"}
                  onRemove={(target) => {
                    if (!edgeFocus) return;
                    onEdgeFocusChange?.(target.type === "node" ? toggleFocusNode(edgeFocus, target.id) : toggleFocusEdge(edgeFocus, target.id));
                  }}
                  onToggleJsx={(id) => setJsxOpen((cur) => { const next = new Set(cur); if (!next.delete(id)) next.add(id); return next; })}
                  onClear={() => onEdgeFocusChange?.(EMPTY_EDGE_FOCUS)}
                />
              ) : null}



    </>
  );

  return (
    <section className="canvas" onContextMenu={handleCanvasContextMenu}>
      {!hasData ? (
        loadingState?.active ? renderLoadingState("overlay") : renderEmptyState("no-graph")
      ) : (
        <div className={`canvasFlow${architectureActive ? " canvasFlow--architecture" : ""}${visibilityOn && !activeWebgl ? " canvasFlow--d2" : ""}`} ref={canvasFlowRef} onPointerDownCapture={(event) => { dragStartRef.current = { x: event.clientX, y: event.clientY }; }} onPointerUpCapture={() => { dragStartRef.current = null; }} onPointerMoveCapture={(event) => {
          const start = dragStartRef.current;
          if (start && event.buttons && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4) { userCameraRef.current = true; dragStartRef.current = null; }
        }} onPointerMove={handleGraphDebuggerPointerMove} onPointerLeave={handleGraphDebuggerPointerLeave} onWheelCapture={(event) => {
          userCameraRef.current = true;
          if (activeWebgl) return;
          const target = event.target;
          if (!(target instanceof Element) || !target.closest(".react-flow__renderer, .react-flow__pane")) return;
          const token = semanticZoom.noteWheelInput("reactflow", event.altKey);
          requestAnimationFrame(() => semanticZoom.clearPendingWheel(token));
        }}>
          {graphDebuggerPickingEndpoint ? <div ref={graphDebuggerPickStampRef} className={`cgEndpointPickStamp cgEndpointPickStamp--${graphDebuggerPickingEndpoint}${graphDebuggerPickHoverId ? graphDebuggerPickableNodeIds?.has(graphDebuggerPickHoverId) ? " is-valid" : " is-invalid" : ""}`} aria-hidden="true"><strong>{graphDebuggerPickingEndpoint.toUpperCase()}</strong><small>{graphDebuggerPickHoverId ? graphDebuggerPickableNodeIds?.has(graphDebuggerPickHoverId) ? "Select this symbol" : "Unavailable" : "Choose a symbol"}</small></div> : null}
          {loadingState?.active ? renderLoadingState("inline") : null}
          {activeWebgl && !PixiGraphCanvas ? (
            <div className="cgWebgl" data-renderer="webgl" data-loading="true">
              {canvasOverlays}
            </div>
          ) : activeWebgl && PixiGraphCanvas ? (
            <PixiGraphCanvas
              transitionKind={transitionKind}
              visibilityWipe={visibilityOn}
              onSnapshotReady={(snapshot) => { webglSnapshotRef.current = snapshot; }}
              onVectorReady={(vector) => { webglVectorRef.current = vector; }}
              onProbeReady={(probe) => { webglProbeRef.current = probe; }}
              onError={(error) => {
                // P17-G.1c: only the first report of a failure counts. A failing scene can report again from later
                // frames before it unmounts; that must not replace the camera saved for React Flow.
                if (webglErrorHandledRef.current) return;
                webglErrorHandledRef.current = true;
                // P17-G.1c: the camera's destination, not a frame of its animation: React Flow draws the final layout at
                // once, and a mid-animation camera of a level change could look at an empty part of it (the 0-node fallback).
                // A failed retry returns to the camera React Flow showed when the retry started (the new scene may have
                // failed before it took that camera over).
                fallbackViewportRef.current = retryRef.current?.viewport ?? (rfRef.current as { getTargetViewport?: () => Viewport } | null)?.getTargetViewport?.() ?? rfRef.current?.getViewport() ?? null;
                // P17-F.1: the stack and the scene's context-loss count say whether this was an exception or a lost context.
                pushWebviewDebugEvent("canvas.webgl.fallback", { error: String(error), stack: error instanceof Error ? (error.stack ?? null)?.slice(0, 2000) : null, contextLost: window.__cogicWebglStats?.contextLost ?? null, transitions: window.__cogicWebglStats?.transitions ?? null, retry: Boolean(retryRef.current) });
                failWebgl(error, /did not recover/.test(String(error)) ? "context" : retryRef.current && !window.__cogicWebglStats ? "init" : "render");
              }}
              nodes={graphDebuggerDisplayNodes}
              edges={sceneEdges}
              semanticZoom={semanticZoom}
              densityPolicy={densityOn}
              labelParams={policyParams}
              onCardRoom={adaptiveOn ? setCardRoom : undefined}
              scrollBlend={scrollBlendConfig}
              regionalFiles={regionalFiles}
              structure={scrollLinked ? structureRef.current : undefined}
              onRegionalFolders={scrollLinked ? setRegionalFolderIds : undefined}
              dataLevel={scrollLinked ? semanticLod : undefined}
              onBlendProgress={scrollLinked ? (p) => setBlendProgress(Math.round(p * 20) / 20) : undefined}
              zoomOutFloor={zoomOutFloor}
              onNodeClick={(event, node) => handleNodeClick(event as unknown as ReactMouseEvent, node as Node<CanvasNodeData>)}
              onNodeHover={reportGraphDebuggerPickHover}
              onNodeDoubleClick={(event, node) => handleNodeDoubleClick(event as unknown as ReactMouseEvent, node as Node<CanvasNodeData>)}
              onNodeContextMenu={(event, node) => handleNodeContextMenu(event as unknown as ReactMouseEvent, node as Node<CanvasNodeData>)}
              onPaneClick={onClearSelection}
              onEdgeClick={selectEdge}
              edgeTip={edgeTipText}
              onMoveEnd={(viewport) => {
                architectureCameraAnimationRef.current = false;
                if (!traceVisible) {
                  normalViewportRef.current = { signature: filteredGraphSignature, viewport };
                }
              }}
              onInit={(inst) => {
                rfRef.current = inst;
                pushWebviewDebugEvent("canvas.webgl.init", {
                  renderedNodes: nodes.length,
                  renderedEdges: edges.length,
                  visibleHasData,
                });
                // P17-G.1c: a retry returns to the camera React Flow showed (no fit, no new analysis).
                const retry = retryRef.current;
                const kept = retry?.viewport ?? takeSwitchViewport();
                if (kept) void inst.setViewport(kept);
                else if (ENABLE_AUTO_VIEWPORT_EFFECTS) frameGraph(inst, 0);
                semanticZoom.attach("webgl", kept?.zoom ?? inst.getZoom());
                if (retry) confirmRetry(retry);
              }}
            >
              {canvasOverlays}
            </PixiGraphCanvas>
          ) : (
          <PropsLabelsContext.Provider value={propsLabelsOn}>
          <ReactFlowProvider key={`provider:recovery:${recoveryTick}`}>
            <ReactFlow
              key={`flow:recovery:${recoveryTick}`}
              // P17-G.1c: React Flow is the compatibility renderer: the WebGL graph design (webgl.css .cgDesign), its
              // symbol icons and captions; no transition engine, Edge Focus rendering or View UI here.
              className="cgDesign cgCompat"
              nodes={compatibilityNodes}
              onNodesChange={handleCompatibilityNodesChange}
              edges={renderedEdges}
              nodeTypes={nodeTypes}
              onEdgeClick={(_, edge) => { if (graphDebuggerVisual?.observation?.overlay.some(e => e.id === edge.id)) selectEdge(edge.id); }}
              edgeTypes={edgeTypes}
              nodesDraggable={false}
              panOnDrag
              selectionOnDrag={false}
              zoomOnDoubleClick={false}
              onNodeClick={(event, node) => {
                // P18-E: inside an expanded group's empty body an edge comes first (as in WebGL); a header never
                const groupBody = rfGroupBody(event, node);
                const id = groupBody ? rfEdgeAt(event.clientX, event.clientY) : null;
                const hit = resolveGroupBodyHit(groupBody, id);
                if (hit.type === "edge") selectEdge(hit.edgeId);
                else if (hit.type === "background") onClearSelection();
                else handleNodeClick(event, node);
              }}
              onNodeMouseMove={(event, node) => rfEdgeHover(rfGroupBody(event, node) ? event.clientX : null, rfGroupBody(event, node) ? event.clientY : null)}
              onNodeMouseLeave={() => rfEdgeHover(null, null)}
              onNodeDoubleClick={handleNodeDoubleClick}
              onNodeContextMenu={handleNodeContextMenu}
              onPaneClick={(event) => { const id = rfEdgeAt(event.clientX, event.clientY); if (id) selectEdge(id); else onClearSelection(); }}
              // P18-E: edges are hit only where React Flow reports the pane (no node under the pointer), so nodes keep
              // their clicks even under elevated edges (dataflow is drawn above nodes); see rfEdgeAt
              onPaneMouseMove={(event) => rfEdgeHover(event.clientX, event.clientY)}
              onPaneMouseLeave={() => rfEdgeHover(null, null)}
              onMoveStart={(event) => {
                if (!event || !architectureCameraAnimationRef.current) return;
                architectureCameraAnimationRef.current = false;
                const current = rfRef.current?.getViewport();
                if (current) void rfRef.current?.setViewport(current, { duration: 0 });
              }}
              onMoveEnd={(_, viewport) => {
                architectureCameraAnimationRef.current = false;
                if (!traceVisible) {
                  normalViewportRef.current = { signature: filteredGraphSignature, viewport };
                }
              }}
              fitView
              // D2 on React Flow: React Flow's own culling rejected every node of the D2 layout at the first frame (0 nodes until Fit Graph, observed; a later switch-on
              // rejected them again), so every node the projection passes on is rendered. The hidden ones are not passed on, so this is only what the layer shows.
              onlyRenderVisibleElements={!visibilityOn}
              minZoom={reactFlowMinZoom(zoomOutFloor, rfRef.current?.getViewport().zoom, visibilityOn)}
              maxZoom={2.2}
              proOptions={{ hideAttribution: true }}
              onInit={(inst) => {
                rfRef.current = inst;
                pushWebviewDebugEvent("canvas.reactflow.init", {
                  renderedNodes: nodes.length,
                  renderedEdges: edges.length,
                  visibleHasData,
                  recoveryTick,
                  autoViewportEffects: ENABLE_AUTO_VIEWPORT_EFFECTS,
                });
                scheduleCanvasSnapshots("reactflow-init");
                const fallbackViewport = fallbackViewportRef.current;
                fallbackViewportRef.current = null;
                const kept = takeSwitchViewport();
                let restored = fallbackViewport ?? kept;
                // P17-G.1c safeguard: a restored camera that shows no node of the layout at all is not kept (it would
                // leave an empty canvas); the graph is framed instead and the event logged.
                const pane = canvasFlowRef.current?.getBoundingClientRect();
                if (restored && pane && layoutBoxes.size && !viewShowsAnyBox(restored, pane.width, pane.height, layoutBoxes)) {
                  pushWebviewDebugEvent("canvas.reactflow.emptyView", { viewport: restored, boxes: layoutBoxes.size });
                  restored = null;
                }
                if (restored) {
                  void inst.setViewport(restored);
                  restoredCameraArmRef.current?.(restored);
                } else if (ENABLE_AUTO_VIEWPORT_EFFECTS) {
                  // Initial mount frames the whole graph, same role as Fit Graph.
                  frameGraph(inst, 250);
                }
                // React Flow applies setViewport after onInit returns, so take the zoom from the camera set here.
                semanticZoom.attach("reactflow", (fallbackViewport ?? kept)?.zoom ?? inst.getZoom());
              }}
            >
              <LowDetailEdges containerRef={canvasFlowRef} suspended={false} />
              <KeepRestoredCamera armRef={restoredCameraArmRef} restoringRef={restoringCameraRef} />
              <SemanticZoomReporter semanticZoom={semanticZoom} restoringRef={restoringCameraRef} labelScaling={densityOn} labelParams={policyParams} independentCards={visibilityOn} onPropsLabels={setPropsLabelsOn} />
              <AggregateBadgeScale containerRef={canvasFlowRef} suspended={false} />
              {canvasOverlays}
            </ReactFlow>
          </ReactFlowProvider>
          </PropsLabelsContext.Provider>
          )}
          {exportFlow && (
            <div
              ref={exportFlowRef}
              // P24-B9: every DOM export is drawn by this temporary, hidden React Flow canvas, so the live canvas is never touched.
              // WebGL gets the WebGL design (P17-C); the React Flow renderer gets its own screen styling.
              className={activeWebgl ? "cgDesign" : `canvasFlow${architectureActive ? " canvasFlow--architecture" : ""}`}
              inert
              aria-hidden="true"
              style={{ position: "fixed", left: -100000, top: 0, width: 320, height: 240, pointerEvents: "none" }}
            >
              <ReactFlowProvider>
                <ReactFlow
                  nodes={graphDebuggerDisplayNodes}
                  edges={renderedEdges}
                  nodeTypes={nodeTypes}
                  edgeTypes={edgeTypes}
                  onInit={exportFlow.onInit}
                  proOptions={{ hideAttribution: true }}
                >
                  <Background gap={24} size={1} />
                </ReactFlow>
              </ReactFlowProvider>
            </div>
          )}
          {!visibleHasData ? renderEmptyState("no-visible") : null}
        </div>
      )}
    </section>
  );
});

type Props = {
  architectureMode?: boolean;
  graphDebuggerMode?: boolean;
  graphDebuggerVisual?: CallPathVisualState | null;
  graphDebuggerPickingEndpoint?: EndpointPickingMode | null;
  graphDebuggerPickableNodeIds?: ReadonlySet<string>;
  graphDebuggerPickHoverId?: string | null;
  onGraphDebuggerPickHover?: (nodeId: string | null) => void;
  onGraphDebuggerPickEndpoint?: (endpoint: EndpointPickingMode, nodeId: string) => void;
  onGraphDebuggerPickRejected?: (endpoint: EndpointPickingMode, nodeId: string) => void;
  graphDebuggerFocusRequest?: { token: number; graph: GraphPayload; nodeIds: string[]; edgeIds: string[] } | null;
  onGraphDebuggerDisplayedEdges?: (ids: string[]) => void;
  onGraphDebuggerRelationSelect?: (ids: string[]) => void;
  architectureMetric?: ArchitectureMetric;
  architecturePolicy?: "default" | "value" | "type";
  architectureView?: ArchitectureView | null;
  architectureExplorerSelection?: { units: string[]; sccUnits: string[]; pathUnits: string[] | null; pathStartUnit: string | null; pathPairs: Array<[string, string]> } | null;
  architectureFocusRequest?: { token: number; units: string[]; metric: ArchitectureMetric; level: "symbol" | "file" | "folder"; policy: "default" | "value" | "type"; graph: GraphPayload } | null;
  onArchitectureSummary?: (summary: ArchitectureLegendSummary | null) => void;
  profileRequestId: string | null;
  hasData: boolean;
  graph?: GraphPayload;
  loadingState?: {
    active: boolean;
    message: string;
    detail?: string;
  } | null;

  activeFilePath?: string | null;
  activeFilter: ChipKey[];
  searchQuery: string;
  searchSubmitToken?: number;
  rootTarget:
    | {
        kind: "file" | "folder";
        path: string;
      }
    | null;
  graphDepth?: number;
  onClearRoot: () => void;

  selectedNodeId: string | null;
  selectedNodeIds: string[];
  onSelectNode: (nodeId: string, options?: { toggle?: boolean }) => void;
  /** D2: a group was hidden by hand: its nodes leave the selection and the focus. */
  onReleaseGroupNodes?: (groupId: string) => void;
  onClearSelection: () => void;

  onOpenNode?: (node: GraphNode) => void;

  onGenerateFromActive: () => void;
  onUseSelectedFileAsRoot: () => void;
  onUseSelectedFolderAsRoot: (folderPath: string) => void;

  analysisDiagnostics?: CodeDiagnostic[];
  highlightedNodeIds?: string[];
  highlightedEdgeId?: string | null;
  previewEdgeId?: string | null;
  traceActiveNodeId?: string | null;
  runtimeActiveNodeId?: string | null;
  runtimeFocusRequest?: { nodeId: string; token: number } | null;
  runtimeSessionActive?: boolean;
  inspectorFocusRequest?: { nodeId: string; token: number } | null;
  notice?: UINotice | null;
  /** P17-G.1d: open the Inspector's Analysis diagnostics (the compact canvas summary was clicked). */
  onShowDiagnostics?: () => void;
  traceVisible: boolean;
  traceCursor: number;
  traceTotal: number;
  traceFocusEvent: GraphTraceEvent | null;
  workspaceRoot?: string | null;
  selectedAggregate: AggregateSelection | null;
  onSelectAggregate: (selection: AggregateSelection) => void;
  /** P18-E: set to a function that selects a drawn edge by id (used by the Inspector's relation detail) */
  edgeSelectorRef?: MutableRefObject<((id: string) => void) | null>;
  onClearAggregate: () => void;
  /** Which dataflow edges move (P15-R1); safe (none) by default (P15-RC). */
  dataflowMotion?: DataflowMotionPolicy;
  /** Experimental renderer (P16): React Flow by default; "webgl" draws the same nodes and edges with PixiJS. */
  renderer?: CanvasRenderer;
  /** Setting cogic.experimental.semanticZoom (P17-A); on unless explicitly false (0.1.0). */
  semanticZoomEnabled?: boolean;
  /** Post-study B, setting cogic.experimental.semanticZoomPolicy: "fixed" thresholds (default) or the "density" policy. */
  semanticPolicy?: "fixed" | "density" | "adaptive";
  /** B7: overrides for the adaptive policy from the hidden setting cogic.experimental.adaptiveParams (undefined = defaults). */
  adaptiveParams?: unknown;
  /** P18-C3A / C3A2 hidden setting cogic.experimental.edgeRouting: "canonical" (P18-C1 routes), "hybrid" (C3A) or "refined" (C3A2). */
  edgeRoutingMode?: EdgeRoutingMode;
  /** P17-D View control: Auto follows the camera, a level is kept whatever the zoom. */
  semanticViewMode?: SemanticViewMode;
  /** P17-D: what the View control shows; called only when the applied level, renderer or suspension changes. */
  onSemanticViewStatus?: (status: SemanticViewStatus) => void;
  /** P17-D.1 Edge Focus set (App state, separate from the selection); applied on WebGL only. */
  edgeFocus?: EdgeFocus;
  /** The focus bar's own edits: removing one target, clearing all. */
  onEdgeFocusChange?: (next: EdgeFocus) => void;
  onRegisterSnapshotExporter?: (exporter: SnapshotExporter | null) => void;
};

/** P17-G.1d: how many layout keys keep their collapse state (the explored graph, a trace, a few filter changes). */
const LAYOUT_STATE_KEYS_KEPT = 8;

/** P17-G.1c: whether a camera shows any part of any layout box (world boxes, screen size in px). */
function viewShowsAnyBox(vp: Viewport, width: number, height: number, boxes: ReadonlyMap<string, LayoutBox>): boolean {
  const x0 = -vp.x / vp.zoom, y0 = -vp.y / vp.zoom, x1 = x0 + width / vp.zoom, y1 = y0 + height / vp.zoom;
  for (const b of boxes.values()) if (b.x < x1 && b.x + b.w > x0 && b.y < y1 && b.y + b.h > y0) return true;
  return false;
}

/** P17-G.1c: why WebGL stopped. The message is for people; the error and its stack stay in the diagnostics log. */
export type WebglFailure = { stage: "context" | "render" | "init" | "chunk"; message: string; retryFailed: boolean; at: number };

function describeWebglFailure(error: unknown, stage: WebglFailure["stage"]): string {
  void error;
  switch (stage) {
    case "context": return "The graphics context was lost and did not come back.";
    case "chunk": return "The WebGL renderer could not be loaded.";
    case "init": return "WebGL could not start.";
    default: return "WebGL stopped after a rendering error.";
  }
}

/**
 * P17-G.1d: TypeScript diagnostics as a compact canvas summary (severity icons and counts). The first message stays
 * in the tooltip; every diagnostic, attributed to a node or not, is listed in the Inspector's Analysis section, which a
 * click opens. Separate from the WebGL compatibility notice (a renderer state, bottom right).
 */
function DiagnosticsSummary({ notice, onShow }: { notice: UINotice; onShow?: () => void }) {
  const c = notice.counts ?? { errors: 0, warnings: 0, other: 0 };
  return (
    <button
      type="button"
      className="cgDiagSummary canvasOverlay"
      data-severity={notice.severity}
      onClick={onShow}
      title={notice.detail ? `${notice.message}
${notice.detail}` : notice.message}
      aria-label={`${notice.message}. Show diagnostics in the Inspector`}
    >
      {c.errors ? <span className="cgDiagSummaryPart cgDiagSummaryPart--error"><CircleX size={13} aria-hidden="true" />{c.errors}</span> : null}
      {c.warnings ? <span className="cgDiagSummaryPart cgDiagSummaryPart--warning"><TriangleAlert size={13} aria-hidden="true" />{c.warnings}</span> : null}
      {!c.errors && !c.warnings ? <span className="cgDiagSummaryPart"><Info size={13} aria-hidden="true" />{c.other || ""}</span> : null}
    </button>
  );
}

/** P17-G.1c: compact, non-modal notice while React Flow draws because WebGL failed (never for a chosen React Flow). */
function CompatibilityNotice({ failure, pending, onRetry }: { failure: WebglFailure | null; pending: boolean; onRetry: () => void }) {
  return (
    <div className="cgCompatNotice canvasOverlay" role="status" aria-live="polite" data-state={pending ? "retrying" : failure?.retryFailed ? "retry-failed" : "fallback"} data-stage={failure?.stage ?? ""}>
      {pending ? <CogicLoader size="sm" className="cgCompatNoticeIcon" /> : <TriangleAlert size={14} className="cgCompatNoticeIcon" />}
      <div className="cgCompatNoticeText">
        <span className="cgCompatNoticeTitle">{pending ? "Restarting WebGL…" : failure?.retryFailed ? "Retry failed · compatibility mode" : "Compatibility mode"}</span>
        {!pending && failure ? <span className="cgCompatNoticeDetail">{failure.message}</span> : null}
      </div>
      <button type="button" className="cgCompatRetry" onClick={onRetry} disabled={pending} aria-disabled={pending} title="Start the WebGL renderer again with the same graph">
        <RotateCcw size={13} />
        Retry WebGL
      </button>
    </div>
  );
}

export type SemanticViewStatus = {
  applied: SemanticLod | null;
  /** The View control is a WebGL feature: false while React Flow draws (setting or fallback). */
  webgl: boolean;
  suspended: "export" | "trace" | "runtime" | null;
  geometricZoomActive?: boolean;
  geometricLodHeld?: boolean;
  selectionLodHeld?: boolean;
  /** Scroll-linked zoom: progress of the File -> Symbol picture while Symbol is applied and not yet reached (0 to under 1); absent otherwise. */
  blend?: number;
};
