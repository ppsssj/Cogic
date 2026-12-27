import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crosshair,
  GripVertical,
  InspectionPanel,
  Settings,
  Spline,
  Code2,
  FileCode2,
  FolderTree,
  ExternalLink,
  Box,
  Braces,
  Link2,
  X,
} from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  CodeDiagnostic,
  ExtToWebviewMessage,
  GraphEdge,
  GraphNode,
  GraphPayload,
  EdgeSite,
  JsxSite,
  RuntimeDebugPayload,
  UINotice,
} from "../lib/vscode";
import { FlowGroups, MultiSelectionInspector, type RelationDirection } from "./MultiSelectionInspector";
import { ActiveFileSnapshot } from "./ActiveFileSnapshot";
import { AnalysisPanel } from "./AnalysisPanel";
import { AggregatePanel, type AggregateMemberEnd } from "./AggregatePanel";
import { ReferenceContext } from "./ReferenceContext";
import type { AggregateSelection } from "./AggregateEdge";
import { formatSignature } from "../../../src/shared/semanticProjection";
import { inspectorChildren, inspectorRelationCounts } from "../../../src/shared/inspectorStructure";
import type { EdgeMember } from "../../../src/shared/edgeAggregation";
import "./Inspector.css";

type ActiveFilePayload = Extract<
  ExtToWebviewMessage,
  { type: "activeFile" }
>["payload"];
type SelectionPayload = Extract<
  ExtToWebviewMessage,
  { type: "selection" }
>["payload"];
type AnalysisPayload = Extract<
  ExtToWebviewMessage,
  { type: "analysisResult" }
>["payload"];
type RuntimeDebugState = Extract<
  ExtToWebviewMessage,
  { type: "runtimeDebug" }
>["payload"];

export type InspectorPlacement = "auto" | "left" | "right" | "bottom";
export type EffectiveInspectorPlacement = Exclude<InspectorPlacement, "auto">;
type HostMode = "sidebar" | "panel";
type SidebarLocation = "left" | "right";
type CollapseDirection = "vertical" | "horizontal";
type SectionKey =
  | "snapshot"
  | "root"
  | "runtime"
  | "selected"
  | "selection"
  | "flow"
  | "analysis";

type Props = {
  architectureMode?: boolean;
  architectureContent?: ReactNode;
  onExitArchitecture?: () => void;
  graphDebuggerMode?: boolean;
  graphDebuggerContent?: ReactNode;
  graphDebuggerRuntime?: boolean;
  onExitGraphDebugger?: () => void;
  /** P17-D.1 Edge Focus: relation cards can add their other node or the relation itself to the focus. */
  edgeFocus?: { nodes: readonly string[]; edges: readonly string[] };
  /** False while Edge Focus is unavailable (React Flow); the buttons are then hidden. */
  edgeFocusAvailable?: boolean;
  onToggleFocusNode?: (nodeId: string) => void;
  onToggleFocusEdge?: (edgeId: string) => void;
  onPreviewRelation?: (edgeId: string | null) => void;
  onLensSelectionChange?: (edgeId: string | null) => void;
  onRegisterLensClose?: (close: (() => void) | null) => void;
  activeFile: ActiveFilePayload;
  selection: SelectionPayload;
  analysis: AnalysisPayload;
  graph?: GraphPayload;
  selectedNode: GraphNode | null;
  selectedNodeIds: string[];
  onRemoveSelectedNode: (id: string) => void;
  onClearSelectedNodes: () => void;
  selectedFolderPath?: string | null;
  runtimeDebug?: RuntimeDebugState | null;
  runtimeActiveNode?: GraphNode | null;
  runtimeMatch?: {
    mode:
      | "exact-range"
      | "name-fallback"
      | "nearest-fallback"
      | "outside-root"
      | "no-file-in-graph"
      | "no-nearby-match";
    distance?: number | null;
  } | null;
  notice?: UINotice | null;
  onOpenDiagnostic: (diagnostic: CodeDiagnostic) => void;
  /** P17-G.1d: a new value opens and shows the Analysis section (the canvas diagnostics summary was clicked). */
  diagnosticsRequest?: number;
  onSelectGraphNode: (
    nodeId: string,
    origin?:
      | "graph"
      | "runtime"
      | "selected-evidence"
      | "analysis-graph"
      | "analysis-import"
      | "analysis-call"
      | "analysis-diagnostic",
  ) => void;
  onActivateGraphNode: (
    nodeId: string,
    origin?:
      | "graph"
      | "runtime"
      | "selected-evidence"
      | "analysis-graph"
      | "analysis-import"
      | "analysis-call"
      | "analysis-diagnostic",
  ) => void;
  inspectorSelectionOrigin?:
    | "graph"
    | "runtime"
    | "selected-evidence"
    | "analysis-graph"
    | "analysis-import"
    | "analysis-call"
    | "analysis-diagnostic";
  onFocusParamFlow: (flow: {
    edgeId: string;
    sourceId: string;
    targetId: string;
  }) => void;
  activeFlowPreview?: {
    edgeId: string;
    sourceId: string;
    targetId: string;
    origin: "manual" | "trace";
  } | null;
  selectedAggregate: AggregateSelection | null;
  onOpenAggregateMember: (member: EdgeMember, end: AggregateMemberEnd) => void;
  onCloseAggregate: () => void;
  /** P18-E: open a recorded use site of a relation; select another drawn edge from the relation detail */
  onOpenRelationSite?: (site: JsxSite | EdgeSite) => void;
  onSelectRelation?: (id: string) => void;
  onRefreshActive: () => void;
  onResetGraph: () => void;
  onExpandExternal: (filePath: string) => void;
  rootTarget?:
    | {
        kind: "file" | "folder";
        path: string;
      }
    | null;
  onClearRoot?: () => void;
  collapsed?: boolean;
  width?: number;
  height?: number;
  hostMode: HostMode;
  sidebarLocation: SidebarLocation;
  placement: InspectorPlacement;
  effectivePlacement: EffectiveInspectorPlacement;
  onHostModeChange: (mode: HostMode, sidebarLocation?: SidebarLocation) => void;
  onPlacementChange: (placement: InspectorPlacement) => void;
  analysisCacheEnabled: boolean;
  onAnalysisCacheEnabledChange: (enabled: boolean) => void;
  onToggleCollapsed?: () => void;
};

const SECTION_STORAGE_KEY = "cg.inspector.sections";
const SECTION_LAYOUT_STORAGE_KEY = "cg.inspector.section-layout";
const DEFAULT_SECTION_STATE: Record<SectionKey, boolean> = {
  snapshot: false,
  root: true,
  runtime: false,
  selected: true,
  selection: true,
  flow: false,
  analysis: false,
};
const SECTION_DEFS: Array<{
  key: SectionKey;
  title: string;
  summary: string;
}> = [
  { key: "snapshot", title: "Active File Snapshot", summary: "Current file preview and refresh." },
  { key: "root", title: "Root", summary: "Current graph root file and lock status." },
  { key: "runtime", title: "Runtime Frame", summary: "Debugger frame and key variables." },
  { key: "selected", title: "Selected Node", summary: "Selected graph node details." },
  { key: "selection", title: "Selection", summary: "Current editor selection range and text." },
  { key: "flow", title: "Param Flow", summary: "Focused parameter flow and flow list." },
  { key: "analysis", title: "Analysis", summary: "Analyzer findings, diagnostics, and metrics." },
];
const DEFAULT_SECTION_ORDER = SECTION_DEFS.map((section) => section.key);
const DEFAULT_SECTION_VISIBILITY: Record<SectionKey, boolean> = {
  snapshot: true,
  root: true,
  runtime: true,
  selected: true,
  selection: true,
  flow: true,
  analysis: true,
};
const RUNTIME_VAR_HOVER_DELAY_MS = 300;
const AUTO_EXPAND_SECTION_KEYS: SectionKey[] = ["selected"];

function shortFile(p: string) {
  const parts = p.split(/[/\\]/);
  return parts[parts.length - 1] || p;
}

function fmtRange(n: GraphNode) {
  const s = n.range.start;
  const e = n.range.end;
  return `${s.line + 1}:${s.character + 1} -> ${e.line + 1}:${e.character + 1}`;
}

function fmtRuntimeLocation(frame: RuntimeDebugPayload["frame"]) {
  if (!frame) return "(no frame)";
  if (frame.filePath && frame.line !== undefined) {
    const column = frame.column !== undefined ? `:${frame.column + 1}` : "";
    return `${shortFile(frame.filePath)}:${frame.line + 1}${column}`;
  }
  if (frame.sourceName) return frame.sourceName;
  return frame.name;
}

function fmtRuntimeScope(scope: string) {
  const lower = scope.toLowerCase();
  if (lower === "arguments") {
    return "ARG";
  }
  if (lower === "locals") {
    return "LOCAL";
  }
  return scope.toUpperCase();
}

function compactRuntimeValue(value: string, max = 24) {
  if (value.length <= max) {
    return value;
  }
  return `${value.slice(0, max - 3)}...`;
}

type NodeSig = {
  params: Array<{ name: string; type?: string; optional?: boolean }>;
  returnType?: string;
};

type GraphNodeWithSig = GraphNode & { sig?: NodeSig; signature?: string };

function fmtSig(n: GraphNodeWithSig) {
  // Shared with the canvas Detail level (P17-B), so both show the same text.
  return formatSignature(n) ?? "(none)";
}

function fmtAnalyzerMode(mode: string | undefined) {
  if (mode === "workspace") return "Workspace";
  if (mode === "single") return "Single File";
  if (mode === "single-file") return "Single File";
  return mode ?? "Unknown";
}

/**
 * Props as written at each JSX use site (analysis metadata of a JSX calls edge; not positional arguments).
 * These are the expressions in the source, not the final props object: a spread can override them.
 */
function JsxPropsList({ sites }: { sites: JsxSite[] }) {
  return (
    <div className="jsxProps" data-testid="jsx-props">
      {sites.map((site) => (
        <div key={`${site.file}:${site.line}:${site.column}`} className="jsxPropsSite">
          <div className="mono" style={{ fontSize: 11, opacity: 0.8 }}>
            {`JSX props as written · ${baseNameOf(site.file)}:${site.line}`}
            {site.propsParameter ? ` · received by ${site.propsParameter}` : ""}
          </div>
          {site.props.length === 0 && site.spreads.length === 0 && !site.children ? (
            <div className="mutedText">No props.</div>
          ) : null}
          {site.props.length > 0 && site.spreads.length > 0 ? (
            <div className="mutedText">
              A spread at this site can override written props of the same name; the values below are the
              written expressions, not necessarily the values the component receives.
            </div>
          ) : null}
          {site.props.map((prop) => (
            <div key={prop.name} className="mono jsxProp" style={{ fontSize: 11 }}>
              <b>{prop.name}</b>
              {prop.valueText !== undefined ? ` = ${prop.valueText}` : ""}
              <span style={{ opacity: 0.65 }}>{` (${prop.valueKind})`}</span>
              {prop.delivered === "no"
                ? " · not passed to the component (React key)"
                : prop.delivered === "react-version-dependent"
                  ? " · passed as a prop only in React 19+ function components"
                  : prop.receivedAs
                    ? ` · read as ${prop.receivedAs}`
                    : " · not read by the props parameter"}
            </div>
          ))}
          {site.spreads.map((spread, i) => (
            <div key={`spread-${i}`} className="mono jsxProp" style={{ fontSize: 11 }}>
              <b>{`{...${spread.expression}}`}</b>
              {spread.names ? ` → ${spread.names.join(", ")}` : <span style={{ opacity: 0.65 }}> · properties not known statically</span>}
            </div>
          ))}
          {site.children ? (
            <div className="mono jsxProp" style={{ fontSize: 11 }}>
              <b>children</b>
              <span style={{ opacity: 0.65 }}>{` (${site.children.count} item${site.children.count === 1 ? "" : "s"})`}</span>
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function baseNameOf(file: string) {
  return file.replace(/\\/g, "/").split("/").pop() ?? file;
}

/** A relation whose source is the file node comes from the module's top-level code. */
function relationEndpointName(node: GraphNode | null | undefined, fallbackId: string) {
  if (!node) return fallbackId;
  return node.kind === "file" ? `${node.name} (module top-level code)` : node.name;
}

function describeEdgeReason(
  edge: GraphEdge,
  sourceName: string,
  targetName: string,
) {
  if (edge.kind === "calls") {
    if (edge.label === "jsx") {
      return `${sourceName} renders ${targetName} in JSX.`;
    }
    if (edge.label) {
      return `${sourceName} calls ${targetName} through ${edge.label}.`;
    }
    return `${sourceName} calls ${targetName}.`;
  }
  if (edge.kind === "constructs") {
    return `${sourceName} creates ${targetName}.`;
  }
  if (edge.kind === "dataflow") {
    if (edge.label) {
      return `${sourceName} passes an argument into ${targetName}.`;
    }
    return `${sourceName} passes argument data into ${targetName}.`;
  }
  if (edge.kind === "updates") {
    if (edge.label) {
      return `${sourceName} updates ${targetName} through ${edge.label}.`;
    }
    return `${sourceName} updates ${targetName}.`;
  }
  if (edge.kind === "references") {
    if (edge.label === "reducer") {
      return `${sourceName} uses ${targetName} as its reducer.`;
    }
    if (edge.label === "initializer") {
      return `${sourceName} uses ${targetName} as its initializer.`;
    }
    return `${sourceName} references ${targetName}.`;
  }
  return `${sourceName} is connected to ${targetName}.`;
}

function getEvidenceHeading(
  kind: GraphEdge["kind"],
  direction: "incoming" | "outgoing",
) {
  if (kind === "calls") {
    return direction === "outgoing" ? "Calls From This Node" : "Called By";
  }
  if (kind === "constructs") {
    return direction === "outgoing" ? "Creates From This Node" : "Created By";
  }
  if (kind === "dataflow") {
    return direction === "outgoing" ? "Arguments Passed From Here" : "Arguments Passed Into This Node";
  }
  if (kind === "updates") {
    return direction === "outgoing" ? "Updates From This Node" : "Updated By";
  }
  if (kind === "references") {
    return direction === "outgoing" ? "References From This Node" : "Referenced By";
  }
  return direction === "outgoing" ? "Outgoing Connection" : "Incoming Connection";
}

function getEvidenceLabelText(
  kind: GraphEdge["kind"],
  label: string | null,
) {
  if (!label) {
    return null;
  }
  if (kind === "dataflow") {
    return `Parameter mapping: ${label}`;
  }
  if (kind === "updates") {
    return `Update trigger: ${label}`;
  }
  if (kind === "references" && (label === "reducer" || label === "initializer")) {
    return `Reference role: ${label}`;
  }
  return `Analyzer label: ${label}`;
}

function loadSectionState() {
  try {
    const raw = localStorage.getItem(SECTION_STORAGE_KEY);
    if (!raw) return DEFAULT_SECTION_STATE;
    const parsed = JSON.parse(raw) as Partial<Record<SectionKey, boolean>>;
    return { ...DEFAULT_SECTION_STATE, ...parsed };
  } catch {
    return DEFAULT_SECTION_STATE;
  }
}

function isSectionKey(value: string): value is SectionKey {
  return DEFAULT_SECTION_ORDER.includes(value as SectionKey);
}

function loadSectionLayout() {
  try {
    const raw = localStorage.getItem(SECTION_LAYOUT_STORAGE_KEY);
    if (!raw) {
      return {
        order: DEFAULT_SECTION_ORDER,
        visible: DEFAULT_SECTION_VISIBILITY,
      };
    }

    const parsed = JSON.parse(raw) as {
      order?: string[];
      visible?: Partial<Record<SectionKey, boolean>>;
    };

    const persistedOrder = (parsed.order ?? []).filter(isSectionKey);
    const order = [
      ...persistedOrder,
      ...DEFAULT_SECTION_ORDER.filter((key) => !persistedOrder.includes(key)),
    ];

    return {
      order,
      visible: { ...DEFAULT_SECTION_VISIBILITY, ...(parsed.visible ?? {}) },
    };
  } catch {
    return {
      order: DEFAULT_SECTION_ORDER,
      visible: DEFAULT_SECTION_VISIBILITY,
    };
  }
}

function PanelChevron({
  collapsed,
  collapseDirection,
}: {
  collapsed: boolean;
  collapseDirection: CollapseDirection;
}) {
  if (collapseDirection === "horizontal") {
    return collapsed ? (
      <ChevronRight className="icon" />
    ) : (
      <ChevronLeft className="icon" />
    );
  }

  return collapsed ? (
    <ChevronRight className="icon" />
  ) : (
    <ChevronDown className="icon" />
  );
}

function InspectorPanel({
  title,
  collapsedLabel,
  open,
  onToggle,
  collapseDirection,
  className,
  fullRowToggle = false,
  actions,
  children,
}: {
  title: string;
  collapsedLabel?: string;
  open: boolean;
  onToggle: () => void;
  collapseDirection: CollapseDirection;
  className?: string;
  fullRowToggle?: boolean;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const headerLabel =
    !open && collapseDirection === "horizontal"
      ? (collapsedLabel ?? title)
      : title;
  const titleText = <span className="panelHeaderTitleText" title={title}>{headerLabel}</span>;
  const chevron = <PanelChevron collapsed={!open} collapseDirection={collapseDirection} />;
  const toggle = (
    <button
      className={fullRowToggle ? "panelToggleBtn panelToggleBtn--fullRow" : "panelToggleBtn"}
      type="button"
      aria-expanded={open}
      aria-label={open ? `Collapse ${title}` : `Expand ${title}`}
      title={title}
      onClick={onToggle}
    >
      {fullRowToggle ? <><span className="panelToggleChevron" aria-hidden="true">{chevron}</span>{titleText}</> : chevron}
    </button>
  );
  return (
    <div
      className={[
        "panel",
        className ?? "",
        open ? "" : "panel--collapsed",
      ]
        .join(" ")
        .trim()}
    >
      <div className={fullRowToggle ? "panelHeader panelHeader--collapsible panelHeader--fullRowToggle" : "panelHeader panelHeader--collapsible"}>
        {fullRowToggle ? toggle : <div className="panelHeaderTitleWrap">{toggle}{titleText}</div>}
        {open && actions ? <div className="panelHeaderActions">{actions}</div> : null}
      </div>
      {open ? <div className="panelBody">{children}</div> : null}
    </div>
  );
}

function FolderStructure({ path, graph, onSelect, onOpen }: {
  path: string;
  graph?: GraphPayload;
  onSelect: (id: string, origin?: "selected-evidence") => void;
  onOpen: (id: string, origin?: "selected-evidence") => void;
}) {
  const [trail, setTrail] = useState<Array<{ kind: "folder" | "node"; id: string }>>([{ kind: "folder", id: path }]);
  const current = trail[trail.length - 1];
  const normalized = (value: string) => value.replace(/\\/g, "/").replace(/\/$/, "");
  const currentNode = current.kind === "node" ? graph?.nodes.find((node) => node.id === current.id) : null;
  const folders = new Map<string, string>();
  const files: GraphNode[] = [];
  if (current.kind === "folder") {
    const root = normalized(current.id);
    for (const node of graph?.nodes ?? []) {
      if (node.kind !== "file") continue;
      const file = normalized(node.file);
      if (!file.toLowerCase().startsWith(`${root.toLowerCase()}/`)) continue;
      const rest = file.slice(root.length + 1);
      if (rest.includes("/")) {
        const name = rest.split("/")[0];
        folders.set(`${root}/${name}`, name);
      } else files.push(node);
    }
  }
  const nodes = currentNode ? inspectorChildren(graph, currentNode) : files;
  return <div className="inspectorStructure" aria-label="Folder structure">
    <div className="inspectorIdentity"><FolderTree size={18} aria-hidden="true" /><strong>{currentNode?.name ?? baseNameOf(current.id)}</strong></div>
    {trail.length > 1 ? <button type="button" className="smallBtn" onClick={() => setTrail((value) => value.slice(0, -1))}>← Back</button> : null}
    {[...folders].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => <div className="inspectorStructureRow" key={id}><FolderTree size={14} aria-hidden="true" /><button type="button" className="inspectorStructureName" onClick={() => setTrail((value) => [...value, { kind: "folder", id }])}>{name}</button></div>)}
    {nodes.map((node) => <div className="inspectorStructureRow" key={node.id}><Code2 size={14} aria-hidden="true" /><button type="button" className="inspectorStructureName" onClick={() => setTrail((value) => [...value, { kind: "node", id: node.id }])}>{node.name}</button><button type="button" className="iconBtn subtle" title="Select in graph" aria-label={`Select ${node.name} in graph`} onClick={() => onSelect(node.id, "selected-evidence")}><Crosshair size={14} aria-hidden="true" /></button><button type="button" className="iconBtn subtle" title="Open source" aria-label={`Open ${node.name} source`} onClick={() => onOpen(node.id, "selected-evidence")}><ExternalLink size={14} aria-hidden="true" /></button></div>)}
    {!folders.size && !nodes.length ? <span className="mutedText">No recorded child symbols.</span> : null}
  </div>;
}

function InspectorNodeIcon({ kind }: { kind: GraphNode["kind"] }) {
  const Icon = kind === "file" ? FileCode2 : kind === "class" ? Box : kind === "interface" ? Braces : kind === "external" ? Link2 : Code2;
  return <Icon size={18} aria-hidden="true" />;
}

function InspectorCore({
  architectureMode = false,
  graphDebuggerMode = false,
  graphDebuggerContent,
  graphDebuggerRuntime = false,
  architectureContent,
  onExitArchitecture,
  onExitGraphDebugger,
  edgeFocus,
  edgeFocusAvailable = false,
  onToggleFocusNode,
  onToggleFocusEdge,
  onPreviewRelation,
  onLensSelectionChange,
  onRegisterLensClose,
  activeFile,
  selection,
  analysis,
  graph,
  selectedNode,
  selectedNodeIds,
  onRemoveSelectedNode,
  onClearSelectedNodes,
  selectedFolderPath = null,
  runtimeDebug = null,
  runtimeActiveNode = null,
  runtimeMatch = null,
  notice,
  onOpenDiagnostic,
  diagnosticsRequest = 0,
  onSelectGraphNode,
  onActivateGraphNode,
  inspectorSelectionOrigin = "graph",
  onFocusParamFlow,
  activeFlowPreview = null,
  selectedAggregate,
  onOpenAggregateMember,
  onCloseAggregate,
  onOpenRelationSite,
  onSelectRelation,
  onRefreshActive,
  onResetGraph,
  onExpandExternal,
  rootTarget = null,
  onClearRoot,
  collapsed = false,
  width,
  height,
  hostMode,
  sidebarLocation,
  placement,
  effectivePlacement,
  onHostModeChange,
  onPlacementChange,
  analysisCacheEnabled,
  onAnalysisCacheEnabledChange,
  onToggleCollapsed,
}: Props) {
  const multiDirectionRef = useRef<RelationDirection | null>(null);
  useEffect(() => { if (selectedNodeIds.length < 2) multiDirectionRef.current = null; }, [selectedNodeIds.length]);
  const [settingsMode, setSettingsMode] = useState(false);
  const [architectureSettings, setArchitectureSettings] = useState(false);
  useEffect(() => {
    if (architectureMode) return;
    const frame = requestAnimationFrame(() => setArchitectureSettings(false));
    return () => cancelAnimationFrame(frame);
  }, [architectureMode]);
  const [inspectorArea, setInspectorArea] = useState<"inspect" | "context" | "analysis">("inspect");
  const [inlineSelection, setInlineSelection] = useState<{ id: string; nodeId: string | null; folder: string | null; graph: GraphPayload | undefined } | null>(null);
  const [nodeArea, setNodeArea] = useState<"structure" | "relations">("structure");
  const [structurePath, setStructurePath] = useState<string[]>([]);
  const [relationQuery, setRelationQuery] = useState("");
  const [relationDirection, setRelationDirection] = useState<"all" | "incoming" | "outgoing">("all");
  const [relationLimit, setRelationLimit] = useState(20);
  const [sectionOpen, setSectionOpen] = useState<Record<SectionKey, boolean>>(
    () => loadSectionState(),
  );
  const [collapsedFlowPreview, setCollapsedFlowPreview] = useState<Props["activeFlowPreview"]>(null);
  const [sectionOrder, setSectionOrder] = useState<SectionKey[]>(
    () => loadSectionLayout().order,
  );
  const [sectionVisible, setSectionVisible] = useState<Record<SectionKey, boolean>>(
    () => loadSectionLayout().visible,
  );
  const [draggedSectionKey, setDraggedSectionKey] = useState<SectionKey | null>(null);
  const [dropSectionKey, setDropSectionKey] = useState<SectionKey | null>(null);
  const [hoveredRuntimeVarKey, setHoveredRuntimeVarKey] = useState<string | null>(null);
  const [pinnedRuntimeVarKeys, setPinnedRuntimeVarKeys] = useState<string[]>([]);
  const runtimeVarHoverTimerRef = useRef<number | null>(null);
  const previousAutoExpandFingerprintsRef = useRef<Partial<Record<SectionKey, string>> | null>(
    null,
  );
  const previousSelectedNodeIdRef = useRef<string | null>(selectedNode?.id ?? null);
  const nodeById = new Map((graph?.nodes ?? []).map((n) => [n.id, n]));
  const relationCounts = useMemo(() => inspectorRelationCounts(graph), [graph]);
  const structureNode = nodeById.get(structurePath.at(-1) ?? "") ?? selectedNode;
  const structureChildren = structureNode ? inspectorChildren(graph, structureNode) : [];
  const collapseDirection: CollapseDirection =
    effectivePlacement === "bottom" ? "horizontal" : "vertical";

  const paramFlows = (graph?.edges ?? [])
    .filter((e) => e.kind === "dataflow")
    .filter((e) =>
      selectedNode ? e.source === selectedNode.id || e.target === selectedNode.id : true,
    )
    .slice(0, selectedNode ? 40 : 20)
    .map((e) => ({
      id: e.id,
      sourceId: e.source,
      targetId: e.target,
      from: nodeById.get(e.source)?.name ?? e.source,
      to: nodeById.get(e.target)?.name ?? e.target,
      label: e.label ?? "(param flow)",
    }));
  const activeFlowCard = activeFlowPreview
    ? (() => {
        const activeEdge = graph?.edges.find((edge) => edge.id === activeFlowPreview.edgeId);
        if (!activeEdge || activeEdge.kind !== "dataflow") return null;
        return {
          id: activeFlowPreview.edgeId,
          sourceId: activeFlowPreview.sourceId,
          targetId: activeFlowPreview.targetId,
          from: relationEndpointName(nodeById.get(activeFlowPreview.sourceId), activeFlowPreview.sourceId),
          to: relationEndpointName(nodeById.get(activeFlowPreview.targetId), activeFlowPreview.targetId),
          label: activeEdge.label ?? "(param flow)",
          origin: activeFlowPreview.origin,
        };
      })()
    : null;
  const visibleParamFlows = activeFlowCard && !paramFlows.some((flow) => flow.id === activeFlowCard.id)
    ? [activeFlowCard, ...paramFlows]
    : paramFlows;
  const selectedNodeEvidence = selectedNode
    ? (graph?.edges ?? [])
        .filter((edge) => edge.source === selectedNode.id || edge.target === selectedNode.id)
        .map((edge) => {
          const sourceName = relationEndpointName(nodeById.get(edge.source), edge.source);
          const targetName = relationEndpointName(nodeById.get(edge.target), edge.target);
          const otherId = edge.source === selectedNode.id ? edge.target : edge.source;
          const otherNode = nodeById.get(otherId) ?? null;
          const direction: "incoming" | "outgoing" =
            edge.source === selectedNode.id ? "outgoing" : "incoming";
          return {
            id: edge.id,
            kind: edge.kind,
            label: edge.label ?? null,
            referenceContexts: edge.referenceContexts,
            direction,
            otherId,
            otherName: relationEndpointName(otherNode, otherId),
            otherFile: otherNode?.file ?? null,
            reason: describeEdgeReason(edge, sourceName, targetName),
            jsxSites: edge.jsx?.sites ?? null,
          };
        })
    : [];
  const matchingEvidence = selectedNodeEvidence.filter((edge) =>
    (relationDirection === "all" || edge.direction === relationDirection) && `${edge.otherName} ${edge.kind} ${edge.direction}`.toLowerCase().includes(relationQuery.toLowerCase()),
  );
  const activeFlowEdge =
    activeFlowCard
      ? graph?.edges.find((edge) => edge.id === activeFlowCard.id) ?? null
      : null;
  const activeFlowReason =
    activeFlowCard && activeFlowEdge
      ? describeEdgeReason(activeFlowEdge, activeFlowCard.from, activeFlowCard.to)
      : null;
  const selectedSectionFingerprint = JSON.stringify(
    selectedNode
      ? {
          id: selectedNode.id,
          kind: selectedNode.kind,
          name: selectedNode.name,
          file: selectedNode.file,
          range: selectedNode.range,
          signature: fmtSig(selectedNode as GraphNodeWithSig),
          evidence: selectedNodeEvidence.map((edge) => ({
            id: edge.id,
            kind: edge.kind,
            label: edge.label,
            direction: edge.direction,
            otherId: edge.otherId,
          })),
        }
      : null,
  );
  const flowSectionFingerprint = JSON.stringify({
    active: activeFlowCard
      ? {
          id: activeFlowCard.id,
          sourceId: activeFlowCard.sourceId,
          targetId: activeFlowCard.targetId,
          from: activeFlowCard.from,
          to: activeFlowCard.to,
          label: activeFlowCard.label,
          origin: activeFlowCard.origin,
          kind: activeFlowEdge?.kind ?? null,
          reason: activeFlowReason,
        }
      : null,
    flows: visibleParamFlows.map((flow) => ({
      id: flow.id,
      sourceId: flow.sourceId,
      targetId: flow.targetId,
      from: flow.from,
      to: flow.to,
      label: flow.label,
    })),
  });

  useEffect(() => {
    try {
      localStorage.setItem(SECTION_STORAGE_KEY, JSON.stringify(sectionOpen));
    } catch {
      // ignore
    }
  }, [sectionOpen]);

  useEffect(() => {
    try {
      localStorage.setItem(
        SECTION_LAYOUT_STORAGE_KEY,
        JSON.stringify({
          order: sectionOrder,
          visible: sectionVisible,
        }),
      );
    } catch {
      // ignore
    }
  }, [sectionOrder, sectionVisible]);

  useEffect(() => {
    const currentSelectedNodeId = selectedNode?.id ?? null;
    const previousSelectedNodeId = previousSelectedNodeIdRef.current;
    const previousFingerprints = previousAutoExpandFingerprintsRef.current;
    const currentFingerprints: Partial<Record<SectionKey, string>> = {
      selected: selectedSectionFingerprint,
      flow: flowSectionFingerprint,
    };

    previousSelectedNodeIdRef.current = currentSelectedNodeId;
    previousAutoExpandFingerprintsRef.current = currentFingerprints;

    if (!currentSelectedNodeId || previousFingerprints === null) {
      return;
    }
    if (previousSelectedNodeId === currentSelectedNodeId) {
      return;
    }

    const changedKeys = AUTO_EXPAND_SECTION_KEYS.filter(
      (key) => currentFingerprints[key] !== previousFingerprints[key],
    );
    if (!changedKeys.length) {
      return;
    }

    setSectionOpen((prev) => {
      let next = prev;
      for (const key of changedKeys) {
        if (next[key]) {
          continue;
        }
        if (next === prev) {
          next = { ...prev };
        }
        next[key] = true;
      }
      return next;
    });
  }, [flowSectionFingerprint, selectedNode?.id, selectedSectionFingerprint]);

  useEffect(() => {
    return () => {
      if (runtimeVarHoverTimerRef.current !== null) {
        window.clearTimeout(runtimeVarHoverTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!diagnosticsRequest) return;
    let scroll = 0;
    const raf = requestAnimationFrame(() => {
      setSettingsMode(false);
      setInspectorArea("analysis");
      setSectionVisible((prev) => (prev.analysis ? prev : { ...prev, analysis: true }));
      setSectionOpen((prev) => (prev.analysis ? prev : { ...prev, analysis: true }));
      scroll = requestAnimationFrame(() => {
        document.querySelector(".inspector .panel--analysis")?.scrollIntoView({ block: "nearest" });
      });
    });
    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(scroll);
    };
  }, [diagnosticsRequest]);

  const inlineRelation = inlineSelection?.nodeId === (selectedNode?.id ?? null) && inlineSelection?.folder === selectedFolderPath && inlineSelection?.graph === graph
    ? graph?.edges.find((edge) => edge.id === inlineSelection.id) ?? null : null;
  const activeInlineRelationId = inlineRelation?.id ?? null;
  useEffect(() => {
    if (!activeInlineRelationId) return;
    onLensSelectionChange?.(!architectureMode && !collapsed && !settingsMode && inspectorArea === "inspect" ? activeInlineRelationId : null);
    return () => onLensSelectionChange?.(null);
  }, [activeInlineRelationId, onLensSelectionChange, collapsed, settingsMode, inspectorArea, architectureMode]);
  useEffect(() => {
    if (!activeInlineRelationId || architectureMode || collapsed || settingsMode || inspectorArea !== "inspect") return;
    onRegisterLensClose?.(() => { onPreviewRelation?.(null); setInlineSelection(null); });
    return () => onRegisterLensClose?.(null);
  }, [activeInlineRelationId, architectureMode, collapsed, settingsMode, inspectorArea, onRegisterLensClose, onPreviewRelation]);
  const selectedNodeId = selectedNode?.id ?? selectedFolderPath;
  const selectedAggregateId = selectedAggregate?.id ?? null;
  useEffect(() => () => onPreviewRelation?.(null), [onPreviewRelation, selectedNodeId, selectedAggregateId, inspectorArea, nodeArea, collapsed, selectedNodeIds, settingsMode, sectionOpen, architectureMode]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setStructurePath([]);
      setRelationQuery("");
      setRelationDirection("all");
      setRelationLimit(20);
      setNodeArea("structure");
      if (selectedNodeId || selectedAggregateId) setInspectorArea("inspect");
    });
    return () => cancelAnimationFrame(frame);
  }, [selectedNodeId, selectedAggregateId]);

  const toggleSection = (key: SectionKey) => {
    setSectionOpen((prev) => ({ ...prev, [key]: !prev[key] }));
  };
  const toggleSectionVisibility = (key: SectionKey) => {
    setSectionVisible((prev) => ({ ...prev, [key]: !prev[key] }));
  };
  const moveSection = (key: SectionKey, direction: "up" | "down") => {
    setSectionOrder((prev) => {
      const currentIndex = prev.indexOf(key);
      if (currentIndex < 0) return prev;
      const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const next = [...prev];
      [next[currentIndex], next[targetIndex]] = [next[targetIndex], next[currentIndex]];
      return next;
    });
  };
  const moveSectionToTarget = (sourceKey: SectionKey, targetKey: SectionKey) => {
    if (sourceKey === targetKey) {
      return;
    }

    setSectionOrder((prev) => {
      const sourceIndex = prev.indexOf(sourceKey);
      const targetIndex = prev.indexOf(targetKey);
      if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) {
        return prev;
      }

      const next = [...prev];
      const [source] = next.splice(sourceIndex, 1);
      next.splice(targetIndex, 0, source);
      return next;
    });
  };
  const runtimeVariableKeys = useMemo(
    () =>
      new Set(
        (runtimeDebug?.variables ?? []).map((variable) => `${variable.scope}:${variable.name}`),
      ),
    [runtimeDebug?.variables],
  );
  const effectiveSectionOpen = useMemo(
    () => ({
      ...sectionOpen,
      flow: sectionOpen.flow || Boolean(activeFlowPreview && activeFlowPreview !== collapsedFlowPreview),
      runtime:
        sectionOpen.runtime || Boolean(runtimeDebug && runtimeDebug.state !== "inactive"),
    }),
    [activeFlowPreview, collapsedFlowPreview, runtimeDebug, sectionOpen],
  );
  const toggleFlowSection = () => {
    const open = effectiveSectionOpen.flow;
    setSectionOpen((prev) => ({ ...prev, flow: !open }));
    setCollapsedFlowPreview(open ? activeFlowPreview : null);
  };
  const effectiveHoveredRuntimeVarKey =
    hoveredRuntimeVarKey && runtimeVariableKeys.has(hoveredRuntimeVarKey)
      ? hoveredRuntimeVarKey
      : null;
  const effectivePinnedRuntimeVarKeys = useMemo(
    () => pinnedRuntimeVarKeys.filter((key) => runtimeVariableKeys.has(key)),
    [pinnedRuntimeVarKeys, runtimeVariableKeys],
  );
  const isRuntimeActiveNodeSelected =
    runtimeActiveNode !== null &&
    selectedNode?.id === runtimeActiveNode.id &&
    inspectorSelectionOrigin === "runtime";
  const runtimeMatchLabel =
    runtimeMatch?.mode === "exact-range"
      ? "Matched by exact range"
      : runtimeMatch?.mode === "name-fallback"
      ? "Matched by frame name fallback"
      : runtimeMatch?.mode === "nearest-fallback"
      ? "Matched by nearest in-file node"
      : runtimeMatch?.mode === "outside-root"
      ? "Frame file is outside the current root"
      : runtimeMatch?.mode === "no-file-in-graph"
      ? "Frame file is not in the current graph"
      : runtimeMatch?.mode === "no-nearby-match"
      ? "No nearby node matched this frame"
      : null;
  const runtimeMatchDetail =
    runtimeMatch?.mode === "nearest-fallback" && runtimeMatch.distance
      ? `Fallback distance: ${runtimeMatch.distance}`
      : null;
  const scheduleRuntimeVarHover = (variableKey: string) => {
    if (runtimeVarHoverTimerRef.current !== null) {
      window.clearTimeout(runtimeVarHoverTimerRef.current);
    }
    runtimeVarHoverTimerRef.current = window.setTimeout(() => {
      setHoveredRuntimeVarKey(variableKey);
      runtimeVarHoverTimerRef.current = null;
    }, RUNTIME_VAR_HOVER_DELAY_MS);
  };
  const clearRuntimeVarHover = (variableKey?: string) => {
    if (runtimeVarHoverTimerRef.current !== null) {
      window.clearTimeout(runtimeVarHoverTimerRef.current);
      runtimeVarHoverTimerRef.current = null;
    }
    setHoveredRuntimeVarKey((current) => {
      if (!variableKey || current === variableKey) {
        return null;
      }
      return current;
    });
  };
  const togglePinnedRuntimeVar = (variableKey: string) => {
    const isPinned = effectivePinnedRuntimeVarKeys.includes(variableKey);
    if (isPinned) {
      clearRuntimeVarHover(variableKey);
    }
    setPinnedRuntimeVarKeys((current) => {
      const nextCurrent = current.filter((key) => runtimeVariableKeys.has(key));
      if (nextCurrent.includes(variableKey)) {
        return nextCurrent.filter((key) => key !== variableKey);
      }
      return [...nextCurrent, variableKey];
    });
  };

  const collapseIcon =
    effectivePlacement === "bottom" ? (
      <ChevronDown className="icon" />
    ) : effectivePlacement === "left" ? (
      <ChevronLeft className="icon" />
    ) : (
      <ChevronRight className="icon" />
    );
  const expandIcon =
    effectivePlacement === "bottom" ? (
      <ChevronUp className="icon" />
    ) : effectivePlacement === "left" ? (
      <ChevronRight className="icon" />
    ) : (
      <ChevronLeft className="icon" />
    );
  const expandedStyle =
    effectivePlacement === "bottom"
      ? {
          flexBasis: height ?? 280,
          height: height ?? 280,
          minHeight: 180,
          maxHeight: 520,
          width: "100%",
          maxWidth: "none",
        }
      : width
        ? { width }
        : undefined;
  const hostModeOptions = [
    ["sidebar-left", "Sidebar Left", "Dock Cogic in the left sidebar"],
    ["sidebar-right", "Sidebar Right", "Dock Cogic in the right sidebar"],
    ["panel", "Editor Panel", "Open Cogic as a separate editor tab"],
  ] as const;
  const placementOptions = [
    ["auto", "Auto", "Follow window width"],
    ["left", "Left", "Keep inspector on the left"],
    ["right", "Right", "Keep inspector on the side"],
    ["bottom", "Bottom", "Keep inspector under the canvas"],
  ] as const;
  const sectionNodes: Record<SectionKey, ReactNode> = {
    snapshot: (
      <ActiveFileSnapshot
        className="panel--snapshot"
        collapsedLabel="Active File"
        fileName={activeFile?.fileName}
        languageId={activeFile?.languageId}
        text={activeFile?.text}
        onRefresh={onRefreshActive}
        collapsed={!effectiveSectionOpen.snapshot}
        onToggleCollapsed={() => toggleSection("snapshot")}
        collapseDirection={collapseDirection}
      />
    ),
    root: (
      <InspectorPanel
        className="panel--root"
        title="ROOT"
        collapsedLabel="Root"
        open={effectiveSectionOpen.root}
        onToggle={() => toggleSection("root")}
        collapseDirection={collapseDirection}
        actions={
          rootTarget && onClearRoot ? (
            <button className="smallBtn" type="button" onClick={onClearRoot}>
              Clear Root
            </button>
          ) : null
        }
      >
        {!rootTarget ? (
          <div className="mutedText">No root file locked.</div>
        ) : (
          <div className="kvList">
            <div className="kvRow">
              <div className="kvKey mono">mode</div>
              <div className="kvVal mono">{rootTarget.kind} lock</div>
            </div>
            <div className="kvRow">
              <div className="kvKey mono">{rootTarget.kind}</div>
              <div className="kvVal mono">{shortFile(rootTarget.path)}</div>
            </div>
            <div className="kvRow">
              <div className="kvKey mono">path</div>
              <div className="kvVal mono">{rootTarget.path}</div>
            </div>
            <div className="kvRow">
              <div className="kvKey mono">behavior</div>
              <div className="kvVal">
                {rootTarget.kind === "file"
                  ? "Keep the graph anchored to this file even when another file is opened."
                  : "Allow graph refreshes only for files inside this folder."}
              </div>
            </div>
          </div>
        )}
      </InspectorPanel>
    ),
    runtime: (
      <InspectorPanel
        className="panel--runtime"
        title="RUNTIME FRAME"
        collapsedLabel="Runtime"
        open={effectiveSectionOpen.runtime}
        onToggle={() => toggleSection("runtime")}
        collapseDirection={collapseDirection}
      >
        {!runtimeDebug || runtimeDebug.state === "inactive" ? (
          <div className="mutedText">No active debug session.</div>
        ) : runtimeDebug.state === "running" ? (
          <div className="kvList">
            <div className="kvRow">
              <div className="kvKey mono">status</div>
              <div className="kvVal mono">
                Running{runtimeDebug.session?.name ? ` in ${runtimeDebug.session.name}` : ""}
              </div>
            </div>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            <div
              style={{
                padding: 12,
                borderRadius: 12,
                border: "1px solid rgba(56, 189, 248, 0.28)",
                background: "rgba(56, 189, 248, 0.06)",
                display: "grid",
                gap: 8,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <div className="mono" style={{ fontSize: 11, opacity: 0.75 }}>
                  {runtimeDebug.reason ?? "paused"}
                </div>
                {runtimeActiveNode ? (
                  <button
                    className={["smallBtn", isRuntimeActiveNodeSelected ? "isActive" : ""].join(" ")}
                    type="button"
                    onClick={() => onActivateGraphNode(runtimeActiveNode.id, "runtime")}
                    title={runtimeActiveNode.file}
                  >
                    {runtimeActiveNode.name}
                  </button>
                ) : null}
              </div>
              <div className="mono" style={{ fontSize: 13, fontWeight: 800 }}>
                {runtimeDebug.frame?.name ?? "(unavailable frame)"}
              </div>
              <div className="mono" style={{ fontSize: 12, opacity: 0.8 }}>
                {fmtRuntimeLocation(runtimeDebug.frame)}
              </div>
              {runtimeMatchLabel ? (
                <div className="mono" style={{ fontSize: 11, opacity: 0.78 }}>
                  {runtimeMatchLabel}
                  {runtimeMatchDetail ? ` · ${runtimeMatchDetail}` : ""}
                </div>
              ) : null}
              {!runtimeActiveNode && runtimeDebug.frame?.filePath &&
              (runtimeMatch?.mode === "no-file-in-graph" || runtimeMatch?.mode === "outside-root") ? (
                <button className="smallBtn" type="button" onClick={() => onExpandExternal(runtimeDebug.frame!.filePath!)}>
                  Expand frame file
                </button>
              ) : null}
            </div>

            <div>
              <div className="mono" style={{ fontSize: 11, opacity: 0.75, marginBottom: 8 }}>
                Key Variables
              </div>
              {runtimeDebug.variables && runtimeDebug.variables.length > 0 ? (
                <div className="kvList">
                  {runtimeDebug.variables.map((variable) => {
                    const variableKey = `${variable.scope}:${variable.name}`;
                    const expanded =
                      effectivePinnedRuntimeVarKeys.includes(variableKey) ||
                      effectiveHoveredRuntimeVarKey === variableKey;

                    return (
                      <div
                        className={[
                          "runtimeVarCard",
                          expanded ? "isExpanded" : "",
                          effectivePinnedRuntimeVarKeys.includes(variableKey) ? "isPinned" : "",
                        ].join(" ").trim()}
                        key={variableKey}
                        role="button"
                        tabIndex={0}
                        onMouseEnter={() => scheduleRuntimeVarHover(variableKey)}
                        onMouseLeave={() => clearRuntimeVarHover(variableKey)}
                        onClick={() => togglePinnedRuntimeVar(variableKey)}
                        onKeyDown={(event) => {
                          if (event.key !== "Enter" && event.key !== " ") return;
                          event.preventDefault();
                          togglePinnedRuntimeVar(variableKey);
                        }}
                      >
                        <div className="runtimeVarCardTop">
                          <div className="runtimeVarCardName mono" title={variable.scope}>
                            {fmtRuntimeScope(variable.scope)} {variable.name}
                          </div>
                          <div className="runtimeVarCardValue mono" title={variable.value}>
                            {expanded ? variable.value : compactRuntimeValue(variable.value)}
                          </div>
                        </div>

                        {expanded ? (
                          <div className="runtimeVarCardDetail">
                            {variable.type ? (
                              <div className="runtimeVarCardMeta mono">{variable.type}</div>
                            ) : null}
                            {variable.evaluateName ? (
                              <div className="runtimeVarCardMeta mono">
                                {variable.evaluateName}
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="mutedText">No useful locals or arguments yet.</div>
              )}
            </div>
          </div>
        )}
      </InspectorPanel>
    ),
    selected: (
      <InspectorPanel
        className="panel--selected"
        title="SELECTED NODE"
        collapsedLabel="Selected"
        open={effectiveSectionOpen.selected}
        onToggle={() => toggleSection("selected")}
        collapseDirection={collapseDirection}
      >
        {!selectedNode && selectedFolderPath ? (
          <FolderStructure key={selectedFolderPath} path={selectedFolderPath} graph={graph} onSelect={onSelectGraphNode} onOpen={onActivateGraphNode} />
        ) : !selectedNode ? (
          <div className="mutedText">
            No node selected. Click a node in the graph.
          </div>
        ) : (
          <div className="selectedNodeView" data-node-id={selectedNode.id}>
            <div className="inspectorIdentity">
              <InspectorNodeIcon kind={selectedNode.kind} />
              <div className="inspectorIdentityText"><strong>{selectedNode.name}</strong><span title={selectedNode.file}>{selectedNode.kind} · {shortFile(selectedNode.file)} · {fmtRange(selectedNode)}</span></div>
              <button className="iconBtn subtle" type="button" aria-label="Open source" title="Open source" onClick={() => onActivateGraphNode(selectedNode.id, "selected-evidence")}><ExternalLink size={15} aria-hidden="true" /></button>
              {edgeFocusAvailable && onToggleFocusNode ? <button className="iconBtn subtle" type="button" aria-label="Toggle node focus" aria-pressed={Boolean(edgeFocus?.nodes.includes(selectedNode.id))} title="Toggle node focus" onClick={() => onToggleFocusNode(selectedNode.id)}><Crosshair size={15} aria-hidden="true" /></button> : null}
            </div>
            <div className="inspectorNodeAreas" aria-label="Node details">
              <button type="button" aria-pressed={nodeArea === "structure"} onClick={() => setNodeArea("structure")}>Structure</button>
              <button type="button" aria-pressed={nodeArea === "relations"} onClick={() => setNodeArea("relations")}>Relations <span>{selectedNodeEvidence.length}</span></button>
            </div>
            {nodeArea === "structure" ? <div className="inspectorStructure">
              {structurePath.length > 0 ? <button type="button" className="smallBtn" onClick={() => setStructurePath((path) => path.slice(0, -1))}>← {structureNode?.name}</button> : null}
              {structureNode && formatSignature(structureNode) ? <div className="mono inspectorSignature">{formatSignature(structureNode)}</div> : null}
              {structureChildren.length ? structureChildren.map((child) => {
                const count = relationCounts.get(child.id) ?? 0;
                return <div className="inspectorStructureRow" key={child.id}><FolderTree size={14} aria-hidden="true" /><button type="button" className="inspectorStructureName" onClick={() => setStructurePath((path) => [...path, child.id])} title={`Inspect ${child.name}`}>{child.name}</button><span title="Graph relations">{count}</span><button type="button" className="iconBtn subtle" aria-label={`Select ${child.name} in graph`} title="Select in graph" onClick={() => onSelectGraphNode(child.id, "selected-evidence")}><Crosshair size={14} aria-hidden="true" /></button><button type="button" className="iconBtn subtle" aria-label={`Open ${child.name} source`} title="Open source" onClick={() => onActivateGraphNode(child.id, "selected-evidence")}><ExternalLink size={14} aria-hidden="true" /></button></div>;
              }) : <div className="mutedText">No recorded child symbols.</div>}
            </div> : null}

            {nodeArea === "relations" ? <div className="selectedNodeBlock">
              <div
                className="mono"
                style={{ fontSize: 11, opacity: 0.75, marginBottom: 8 }}
              >
                {selectedNodeEvidence.filter((edge) => edge.direction === "incoming").length} incoming · {selectedNodeEvidence.filter((edge) => edge.direction === "outgoing").length} outgoing
              </div>
              <label className="inspectorRelationSearch">Search relations<input value={relationQuery} onChange={(event) => { onPreviewRelation?.(null); setRelationQuery(event.target.value); setRelationLimit(20); }} /></label>
              <label className="inspectorRelationSearch">Direction<select value={relationDirection} onChange={(event) => { onPreviewRelation?.(null); setRelationDirection(event.target.value as "all" | "incoming" | "outgoing"); setRelationLimit(20); }}><option value="all">All</option><option value="incoming">Incoming</option><option value="outgoing">Outgoing</option></select></label>
              {selectedNodeEvidence.length === 0 ? (
                <div className="mutedText">
                  No graph connections are attached to this node yet.
                </div>
              ) : (
                <div className="selectedNodeEvidenceList">
                  {matchingEvidence.slice(0, relationLimit).map((edge) => (
                    <div
                      key={edge.id}
                      className="selectedNodeEvidenceCard"
                      data-edge-id={edge.id}
                      onMouseEnter={() => onPreviewRelation?.(edge.id)}
                      onMouseLeave={() => onPreviewRelation?.(null)}
                      onFocus={() => onPreviewRelation?.(edge.id)}
                      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) onPreviewRelation?.(null); }}
                    >
                      <div className="selectedNodeEvidenceTop">
                        <div
                          className="mono selectedNodeEvidenceHeading"
                          style={{ fontSize: 11, opacity: 0.8 }}
                        >
                          {getEvidenceHeading(edge.kind, edge.direction)}
                        </div>
                        <div className="evidenceActions">
                          <button className="smallBtn" type="button" onClick={() => { onPreviewRelation?.(null); setInlineSelection({ id: edge.id, nodeId: selectedNode?.id ?? null, folder: selectedFolderPath, graph }); }} aria-label={`Open ${edge.kind} relation`}>Relation</button>
                          <button
                            className="smallBtn"
                            type="button"
                            onClick={() => onSelectGraphNode(edge.otherId, "selected-evidence")}
                            title={edge.otherFile ?? edge.otherName}
                          >
                            {edge.otherName}
                          </button>
                          {edge.otherFile ? <button type="button" className="evidenceFocusBtn" aria-label={`Open ${edge.otherName} source`} title="Open declaration" onClick={() => onActivateGraphNode(edge.otherId, "selected-evidence")}><ExternalLink size={13} aria-hidden="true" /></button> : null}
                          {/* P17-D.1: focus toggles, separate from navigation (the name button selects and moves). */}
                          {edgeFocusAvailable && onToggleFocusNode ? (
                            <button
                              className={["evidenceFocusBtn", edgeFocus?.nodes.includes(edge.otherId) ? "evidenceFocusBtn--on" : ""].join(" ").trim()}
                              type="button"
                              aria-pressed={Boolean(edgeFocus?.nodes.includes(edge.otherId))}
                              aria-label={`${edgeFocus?.nodes.includes(edge.otherId) ? "Remove" : "Add"} ${edge.otherName} ${edgeFocus?.nodes.includes(edge.otherId) ? "from" : "to"} the edge focus`}
                              title={edgeFocus?.nodes.includes(edge.otherId) ? "In focus: click to remove (the selection stays)" : "Add this node's relations to the focus (the selection stays)"}
                              data-focus-node={edge.otherId}
                              onClick={() => onToggleFocusNode(edge.otherId)}
                            >
                              <Crosshair size={13} aria-hidden="true" />
                            </button>
                          ) : null}
                          {edgeFocusAvailable && onToggleFocusEdge ? (
                            <button
                              className={["evidenceFocusBtn", edgeFocus?.edges.includes(edge.id) ? "evidenceFocusBtn--on" : ""].join(" ").trim()}
                              type="button"
                              aria-pressed={Boolean(edgeFocus?.edges.includes(edge.id))}
                              aria-label={`${edgeFocus?.edges.includes(edge.id) ? "Remove this relation from" : "Add this relation to"} the edge focus`}
                              title={edgeFocus?.edges.includes(edge.id) ? "Relation in focus: click to remove" : "Focus this relation and its two ends"}
                              data-focus-edge={edge.id}
                              onClick={() => onToggleFocusEdge(edge.id)}
                            >
                              <Spline size={13} aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      </div>
                      {edge.kind === "references" ? (
                        <>
                          <div className="inspectorReferenceContext">{edge.reason}</div>
                          <ReferenceContext contexts={edge.referenceContexts} />
                        </>
                      ) : null}
                      {getEvidenceLabelText(edge.kind, edge.label) ? (
                        <div className="mono" style={{ fontSize: 11, opacity: 0.72 }}>
                          {getEvidenceLabelText(edge.kind, edge.label)}
                        </div>
                      ) : null}
                      {edge.jsxSites?.length ? <JsxPropsList sites={edge.jsxSites} /> : null}
                    </div>
                  ))}
                </div>
              )}
              {selectedNodeEvidence.length > 0 && matchingEvidence.length === 0 ? <div className="mutedText">No matching relations.</div> : null}
              {matchingEvidence.length > relationLimit ? <button type="button" className="smallBtn" onClick={() => setRelationLimit((limit) => limit + 20)}>Show more</button> : null}
            </div> : null}
          </div>
        )}
      </InspectorPanel>
    ),
    selection: (
      <InspectorPanel
        className="panel--selection"
        title="SELECTION"
        collapsedLabel="Selection"
        open={effectiveSectionOpen.selection}
        onToggle={() => toggleSection("selection")}
        collapseDirection={collapseDirection}
      >
        <div className="mono" style={{ fontSize: 11, opacity: 0.85 }}>
          {selection
            ? `${selection.start.line + 1}:${selection.start.character + 1} -> ${
                selection.end.line + 1
              }:${selection.end.character + 1}`
            : "No selection"}
        </div>

        <pre
          className="mono"
          style={{
            margin: 0,
            maxHeight: 140,
            overflow: "auto",
            padding: 10,
            borderRadius: 10,
            border: "1px solid var(--border)",
            background: "rgba(255,255,255,0.03)",
            fontSize: 12,
            lineHeight: 1.45,
            whiteSpace: "pre",
          }}
        >
          {selection?.selectionText || ""}
        </pre>
      </InspectorPanel>
    ),
    flow: (
      <InspectorPanel
        className="panel--flow"
        title="PARAM FLOW"
        collapsedLabel="Flow"
        fullRowToggle
        open={effectiveSectionOpen.flow}
        onToggle={toggleFlowSection}
        collapseDirection={collapseDirection}
      >
        {activeFlowCard ? (
          <div style={{ display: "grid", gap: 10 }}>
            <div className="inspectorFlowActive">
              <div className="inspectorFlowActiveTop">
                <span className="inspectorFlowActiveTitle">
                  {activeFlowCard.origin === "trace" ? "Current Trace Flow" : "Focused Parameter Flow"}
                </span>
                <span className="inspectorFlowActiveBadge">
                  {activeFlowCard.origin === "trace" ? "TRACE" : "FOCUS"}
                </span>
              </div>
              <div className="mono inspectorFlowActivePath">
                {activeFlowCard.from}
                {" -> "}
                {activeFlowCard.to}
              </div>
              <div className="mutedText mono" title={activeFlowCard.label}>
                {activeFlowCard.label}
              </div>
            </div>

            <div className="kvList">
              <div className="kvRow">
                <div className="kvKey mono">edge type</div>
                <div className="kvVal mono">{activeFlowEdge?.kind ?? "dataflow"}</div>
              </div>
              <div className="kvRow">
                <div className="kvKey mono">meaning</div>
                <div className="kvVal">
                  {activeFlowReason ?? "Analyzer recorded this as the currently focused flow edge."}
                </div>
              </div>
              {activeFlowCard.label ? (
                <div className="kvRow">
                  <div className="kvKey mono">mapping</div>
                  <div className="kvVal mono">{activeFlowCard.label}</div>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
        {visibleParamFlows.length === 0 ? (
          <div className="mutedText">
            {selectedNode
              ? "No parameter flow for selected node."
              : "No parameter flow detected."}
          </div>
        ) : (
          <FlowGroups graph={graph} edges={visibleParamFlows.map((flow) => graph?.edges.find((edge) => edge.id === flow.id)).filter((edge): edge is GraphEdge => Boolean(edge))} onFocus={onFocusParamFlow} onPreview={onPreviewRelation} />
        )}
      </InspectorPanel>
    ),
    analysis: (<>
      <div className="inspectorAnalysisContext">{fmtAnalyzerMode(analysis?.meta?.mode)} · {analysis?.languageId ?? "unknown language"}{analysis?.meta?.mode === "workspace" ? ` · ${analysis.meta.rootFiles} root files · ${analysis.meta.usedTsconfig ? "tsconfig" : "fallback"}` : ""}</div>
      <AnalysisPanel
        analysis={analysis}
        graph={graph}
        selectedNodeId={selectedNode?.id ?? null}
        selectedNodeOrigin={inspectorSelectionOrigin}
        className="panel--analysis"
        collapsedLabel="Analysis"
        onOpenDiagnostic={onOpenDiagnostic}
        onSelectGraphNode={onSelectGraphNode}
        onActivateGraphNode={onActivateGraphNode}
        collapsed={!effectiveSectionOpen.analysis}
        onToggleCollapsed={() => toggleSection("analysis")}
        collapseDirection={collapseDirection}
      />
    </>),
  };
  const areaSections: Record<typeof inspectorArea, SectionKey[]> = {
    inspect: selectedAggregate ? [] : ["selected", "flow"],
    context: ["root", "snapshot", ...(selection?.selectionText ? ["selection" as const] : [])],
    analysis: ["analysis"],
  };
  const visibleOrderedSections = sectionOrder.filter((key) => sectionVisible[key] && areaSections[inspectorArea].includes(key));

  if (collapsed) {
    return (
      <aside
        className={[
          "inspector",
          "inspector--collapsed",
          `inspector--${effectivePlacement}`,
        ].join(" ")}
        style={
          effectivePlacement === "bottom"
            ? { height: 28, minHeight: 28, maxHeight: 28, width: "100%" }
            : { width: 28, minWidth: 28, maxWidth: 28 }
        }
        aria-label="Inspector (collapsed)"
      >
        <button
          className="inspectorCollapsedBtn"
          type="button"
          onClick={onToggleCollapsed}
          title="Show Inspector (I)"
          aria-label="Show Inspector"
        >
          {expandIcon}
        </button>
      </aside>
    );
  }

  if (architectureMode) {
    return <aside className={["inspector", `inspector--${effectivePlacement}`].join(" ")} style={expandedStyle}>
      <div className="inspectorHeader"><div><h1>{architectureSettings ? "Settings" : "Architecture Health"}</h1><p>{architectureSettings ? "INSPECTOR LAYOUT" : "CURRENT GRAPH"}</p></div><div className="inspectorHeaderActions">
        <button className="iconBtn subtle" type="button" title="Hide Inspector (I)" aria-label="Hide Inspector" onClick={onToggleCollapsed}>{collapseIcon}</button>
        <button className="iconBtn subtle" type="button" title={architectureSettings ? "Back to Architecture Health" : "Inspector layout settings"} aria-label={architectureSettings ? "Back to Architecture Health" : "Inspector layout settings"} onClick={() => setArchitectureSettings((value) => !value)}>{architectureSettings ? <InspectionPanel className="icon" /> : <Settings className="icon" />}</button>
        <button className="iconBtn subtle architectureExitButton" type="button" title="Exit Architecture Health" aria-label="Exit Architecture Health" onClick={onExitArchitecture}><X className="icon" aria-hidden="true" /></button>
      </div></div>
      <div className="inspectorBody"><div className="inspectorPad">{architectureSettings ? <div className="inspectorSettingsView">
        <section className="inspectorSettingsCard"><div className="inspectorSettingsCardHeader"><h2>Display Mode</h2></div><div className="inspectorSettingsOptions">{hostModeOptions.map(([value, label, description]) => <button key={value} className="inspectorMenuOption" type="button" onClick={() => value === "panel" ? onHostModeChange("panel") : onHostModeChange("sidebar", value === "sidebar-right" ? "right" : "left")}><span className="inspectorMenuOptionText"><strong>{label}</strong><small>{description}</small></span></button>)}</div></section>
        <section className="inspectorSettingsCard"><div className="inspectorSettingsCardHeader"><h2>Inspector Position</h2></div><div className="inspectorSettingsOptions">{placementOptions.map(([value, label, description]) => <button key={value} className={["inspectorMenuOption", placement === value ? "isActive" : ""].join(" ")} type="button" onClick={() => onPlacementChange(value)}><span className="inspectorMenuOptionText"><strong>{label}</strong><small>{description}</small></span></button>)}</div></section>
      </div> : architectureContent}</div></div>
    </aside>;
  }

  if (graphDebuggerMode) {
    return <aside className={["inspector", `inspector--${effectivePlacement}`].join(" ")} style={expandedStyle}>
      <div className="inspectorHeader"><div><h1>Graph Debugger</h1></div><div className="inspectorHeaderActions">
        <button className="iconBtn subtle" type="button" title="Hide Inspector (I)" aria-label="Hide Inspector" onClick={onToggleCollapsed}>{collapseIcon}</button>
        <button className="iconBtn subtle architectureExitButton" type="button" title="Exit Graph Debugger" aria-label="Exit Graph Debugger" onClick={onExitGraphDebugger}><X className="icon" aria-hidden="true" /></button>
      </div></div>
      <div className="inspectorBody"><div className="inspectorPad">{graphDebuggerContent}{graphDebuggerRuntime && runtimeDebug && runtimeDebug.state !== "inactive" ? sectionNodes.runtime : null}</div></div>
    </aside>;
  }

  return (
    <aside
      className={["inspector", `inspector--${effectivePlacement}`].join(" ")}
      style={expandedStyle}
    >
      <div className="inspectorHeader">
        <div>
          <h1>{settingsMode ? "Settings" : "Inspector"}</h1>
          <p>{settingsMode ? "LAYOUT, SECTIONS, AND ANALYSIS" : "GRAPH EXPLORER"}</p>
        </div>

        <div className="inspectorHeaderActions">
          {!settingsMode ? <button className="iconBtn subtle" type="button" title="Context" aria-label="Context" aria-pressed={inspectorArea === "context"} onClick={() => setInspectorArea(inspectorArea === "context" ? "inspect" : "context")}><FolderTree className="icon" /></button> : null}
          <button
            className="iconBtn subtle"
            type="button"
            title="Hide Inspector (I)"
            onClick={onToggleCollapsed}
          >
            {collapseIcon}
          </button>
          {settingsMode ? (
            <button
              className="iconBtn subtle iconBtn--active"
              type="button"
              title="Back to Inspector"
              onClick={() => setSettingsMode(false)}
            >
              <InspectionPanel className="icon" />
            </button>
          ) : (
            <button
              className="iconBtn subtle"
              type="button"
              title="Settings"
              onClick={() => setSettingsMode(true)}
            >
              <Settings className="icon" />
            </button>
          )}
        </div>
      </div>

      {notice ? (
        <div className={["inspectorNotice", `inspectorNotice--${notice.severity}`].join(" ")}>
          <div className="inspectorNoticeTitle">{notice.message}</div>
          {notice.detail ? (
            <div className="inspectorNoticeDetail">{notice.detail}</div>
          ) : null}
        </div>
      ) : null}

      {!settingsMode ? (
        <nav className="inspectorAreas" aria-label="Inspector views">
          {([['inspect', 'Inspect'], ['analysis', 'Analysis']] as const).map(([key, label]) => (
            <button key={key} type="button" className="inspectorAreaBtn" aria-pressed={inspectorArea === key} onClick={() => setInspectorArea(key)}>{label}</button>
          ))}
        </nav>
      ) : null}
      {!settingsMode && inspectorArea === "context" ? (
        <div className="inspectorActions">
          <button className="smallBtn" type="button" onClick={onRefreshActive}>
            Refresh Active
          </button>
          <button className="smallBtn" type="button" onClick={onResetGraph}>
            Reset Graph
          </button>
          {selectedNode && selectedNode.kind === "external" ? (
            <button
              className="smallBtn"
              type="button"
              onClick={() => onExpandExternal(selectedNode.file)}
              title={selectedNode.file}
            >
              Expand External
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="inspectorBody">
        <div className="inspectorPad">
          {inlineRelation && !selectedAggregate && !settingsMode && inspectorArea === "inspect" ? <AggregatePanel
            selection={{ id: inlineRelation.id, kind: inlineRelation.kind, source: inlineRelation.source, target: inlineRelation.target, members: [{ id: inlineRelation.id, source: inlineRelation.source, target: inlineRelation.target, label: inlineRelation.label }] }}
            graph={graph} activeEdgeId={activeFlowPreview?.edgeId ?? null} onOpenMember={onOpenAggregateMember} onOpenSite={onOpenRelationSite} onPreview={onPreviewRelation}
            edgeFocus={edgeFocus} edgeFocusAvailable={edgeFocusAvailable} onToggleFocusEdge={onToggleFocusEdge} onClose={() => { onPreviewRelation?.(null); setInlineSelection(null); }} /> : null}
          {selectedAggregate && !settingsMode && inspectorArea === "inspect" ? (
            <AggregatePanel
              key={selectedAggregate.id}
              selection={selectedAggregate}
              graph={graph}
              activeEdgeId={activeFlowPreview?.edgeId ?? null}
              onOpenMember={onOpenAggregateMember}
              onClose={onCloseAggregate}
              onOpenSite={onOpenRelationSite}
              onPreview={onPreviewRelation}
              onSelectRelation={onSelectRelation}
              edgeFocus={edgeFocus}
              edgeFocusAvailable={edgeFocusAvailable}
              onToggleFocusEdge={onToggleFocusEdge}
            />
          ) : null}
          {settingsMode ? (
            <div className="inspectorSettingsView">
              <section className="inspectorSettingsCard">
                <div className="inspectorSettingsCardHeader">
                  <div>
                    <h2>Display Mode</h2>
                    <p>
                      {hostMode === "sidebar"
                        ? `Sidebar ${sidebarLocation === "right" ? "Right" : "Left"}`
                        : "Editor Panel"}
                    </p>
                  </div>
                </div>
                <div className="inspectorSettingsOptions">
                  {hostModeOptions.map(([value, label, description]) => {
                    const active =
                      value === "panel"
                        ? hostMode === "panel"
                        : hostMode === "sidebar" &&
                          sidebarLocation ===
                            (value === "sidebar-right" ? "right" : "left");

                    return (
                      <button
                        key={value}
                        className={[
                          "inspectorMenuOption",
                          active ? "isActive" : "",
                        ]
                          .join(" ")
                          .trim()}
                        type="button"
                        onClick={() => {
                          if (value === "panel") {
                            onHostModeChange("panel");
                            return;
                          }

                          onHostModeChange(
                            "sidebar",
                            value === "sidebar-right" ? "right" : "left",
                          );
                        }}
                      >
                        <span className="inspectorMenuOptionText">
                          <strong>{label}</strong>
                          <small>{description}</small>
                        </span>
                        <span className="inspectorMenuCheck" aria-hidden="true">
                          {active ? "ok" : ""}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="inspectorSettingsCard">
                <div className="inspectorSettingsCardHeader">
                  <div>
                    <h2>Inspector Position</h2>
                    <p>
                      {placement === "auto"
                        ? `Auto (${effectivePlacement})`
                        : placement}
                    </p>
                  </div>
                </div>
                <div className="inspectorSettingsOptions">
                  {placementOptions.map(([value, label, description]) => {
                    const active = placement === value;

                    return (
                      <button
                        key={value}
                        className={[
                          "inspectorMenuOption",
                          active ? "isActive" : "",
                        ]
                          .join(" ")
                          .trim()}
                        type="button"
                        onClick={() => onPlacementChange(value)}
                      >
                        <span className="inspectorMenuOptionText">
                          <strong>{label}</strong>
                          <small>{description}</small>
                        </span>
                        <span className="inspectorMenuCheck" aria-hidden="true">
                          {active ? "ok" : ""}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="inspectorSettingsCard inspectorSettingsCard--sections">
                <div className="inspectorSettingsCardHeader">
                  <div>
                    <h2>Inspector Sections</h2>
                    <p>Toggle sections on or off, then adjust the order they appear in.</p>
                  </div>
                </div>
                <div className="inspectorSectionList">
                  {sectionOrder.map((key, index) => {
                    const meta = SECTION_DEFS.find((section) => section.key === key);
                    if (!meta) {
                      return null;
                    }

                    const visible = sectionVisible[key];

                    return (
                      <div
                        key={key}
                        className={[
                          "inspectorSectionRow",
                          visible ? "isVisible" : "isHidden",
                          draggedSectionKey === key ? "isDragging" : "",
                          dropSectionKey === key ? "isDropTarget" : "",
                        ]
                          .join(" ")
                          .trim()}
                        onDragOver={(event) => {
                          event.preventDefault();
                          if (draggedSectionKey && draggedSectionKey !== key) {
                            setDropSectionKey(key);
                          }
                        }}
                        onDragLeave={() => {
                          setDropSectionKey((current) => (current === key ? null : current));
                        }}
                        onDrop={(event) => {
                          event.preventDefault();
                          if (draggedSectionKey && draggedSectionKey !== key) {
                            moveSectionToTarget(draggedSectionKey, key);
                          }
                          setDraggedSectionKey(null);
                          setDropSectionKey(null);
                        }}
                      >
                        <div className="inspectorSectionMeta">
                          <button
                            className="inspectorSectionDragHandle"
                            type="button"
                            draggable
                            title={`Drag to reorder ${meta.title}`}
                            aria-label={`Drag to reorder ${meta.title}`}
                            onDragStart={(event) => {
                              setDraggedSectionKey(key);
                              setDropSectionKey(key);
                              event.dataTransfer.effectAllowed = "move";
                              event.dataTransfer.setData("text/plain", key);
                            }}
                            onDragEnd={() => {
                              setDraggedSectionKey(null);
                              setDropSectionKey(null);
                            }}
                          >
                            <GripVertical className="icon" />
                          </button>
                          <strong>{meta.title}</strong>
                          <small>{meta.summary}</small>
                        </div>
                        <div className="inspectorSectionControls">
                          <button
                            className={[
                              "inspectorToggleChip",
                              visible ? "isActive" : "",
                            ]
                              .join(" ")
                              .trim()}
                            type="button"
                            onClick={() => toggleSectionVisibility(key)}
                          >
                            {visible ? "Shown" : "Hidden"}
                          </button>
                          <button
                            className="smallBtn"
                            type="button"
                            onClick={() => moveSection(key, "up")}
                            disabled={index === 0}
                            title="Move up"
                          >
                            <ChevronUp className="icon" />
                          </button>
                          <button
                            className="smallBtn"
                            type="button"
                            onClick={() => moveSection(key, "down")}
                            disabled={index === sectionOrder.length - 1}
                            title="Move down"
                          >
                            <ChevronDown className="icon" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="inspectorSettingsCard">
                <div className="inspectorSettingsCardHeader">
                  <div>
                    <h2>Analysis Cache</h2>
                    <p>
                      Reuse repeated analysis results and unchanged TypeScript SourceFiles.
                    </p>
                  </div>
                </div>
                <button
                  className="inspectorSettingToggle"
                  type="button"
                  role="switch"
                  aria-checked={analysisCacheEnabled}
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    onAnalysisCacheEnabledChange(!analysisCacheEnabled);
                  }}
                >
                  <span className="inspectorSettingToggleText">
                    <strong>Enable Cache</strong>
                    <small>
                      Turn this off when comparing raw analyzer behavior or debugging stale results.
                    </small>
                  </span>
                  <span
                    className={[
                      "inspectorSwitch",
                      analysisCacheEnabled ? "isActive" : "",
                    ]
                      .join(" ")
                      .trim()}
                    aria-hidden="true"
                  />
                </button>
              </section>
            </div>
          ) : (selectedAggregate || inlineRelation) && inspectorArea === "inspect" ? null : selectedNodeIds.length > 1 && inspectorArea === "inspect" ? (<>
            <MultiSelectionInspector graph={graph} getInitialDirection={() => multiDirectionRef.current} onDirectionChange={(direction) => { multiDirectionRef.current = direction; }} onLensSelectionChange={onLensSelectionChange} onRegisterLensClose={onRegisterLensClose} selectedIds={selectedNodeIds} onRemove={onRemoveSelectedNode} onClear={onClearSelectedNodes} onOpenMember={onOpenAggregateMember} onOpenSite={onOpenRelationSite} edgeFocus={edgeFocus} edgeFocusAvailable={edgeFocusAvailable} onToggleFocusEdge={onToggleFocusEdge} onPreview={onPreviewRelation} onFocus={onFocusParamFlow} />
          </>) : visibleOrderedSections.length > 0 ? (
            visibleOrderedSections.map((key) => (
              <Fragment key={key}>{sectionNodes[key]}</Fragment>
            ))
          ) : (
            <div className="inspectorEmptyState">
              <div className="mutedText">No inspector sections are visible.</div>
              <button
                className="smallBtn"
                type="button"
                onClick={() => setSettingsMode(true)}
              >
                Open Settings
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

type ExportOverlayProps = {
  /** P24-B3: the Export Inspector is a transient overlay: while it is open the current Inspector (node, Graph Debugger or
   *  Architecture Health) stays mounted and hidden, so no state, effect or running analysis is touched. */
  exportMode?: boolean;
  exportContent?: ReactNode;
  onExitExport?: () => void;
};

export function Inspector(props: Props & ExportOverlayProps) {
  const { exportMode = false, exportContent, onExitExport, ...core } = props;
  const placement = core.effectivePlacement;
  const exportAsideRef = useRef<HTMLElement | null>(null);
  // P24-C: keyboard users land inside the Export panel when it opens (the checked output option), and Escape closes it.
  useEffect(() => {
    if (!exportMode) return;
    const target = exportAsideRef.current?.querySelector<HTMLElement>("input[type=radio]:checked") ?? exportAsideRef.current?.querySelector<HTMLElement>("button, input");
    target?.focus();
  }, [exportMode]);
  const style = placement === "bottom"
    ? { flexBasis: core.height ?? 280, height: core.height ?? 280, minHeight: 180, maxHeight: 520, width: "100%", maxWidth: "none" }
    : core.width ? { width: core.width } : undefined;
  return (
    <>
      {/* display: contents keeps the hidden Inspector's own aside as the grid item when the overlay is closed */}
      <div style={{ display: exportMode ? "none" : "contents" }} inert={exportMode ? true : undefined}>
        <InspectorCore {...core} />
      </div>
      {exportMode ? (
        <aside ref={exportAsideRef} className={["inspector", `inspector--${placement}`].join(" ")} style={style} aria-label="Export" onKeyDown={(e) => { if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); onExitExport?.(); } }}>
          <div className="inspectorHeader">
            <div><h1>Export</h1><p>CURRENT GRAPH</p></div>
            <div className="inspectorHeaderActions">
              <button className="iconBtn subtle architectureExitButton" type="button" title="Close Export" aria-label="Close Export" onClick={onExitExport}><X className="icon" aria-hidden="true" /></button>
            </div>
          </div>
          <div className="inspectorBody exportBody"><div className="inspectorPad">{exportContent}</div></div>
        </aside>
      ) : null}
    </>
  );
}
