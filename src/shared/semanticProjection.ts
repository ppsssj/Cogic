/**
 * P17-B Semantic Projection: what the canvas draws for the analyzed graph, given the user's group state and the
 * Semantic Zoom level. Shared by React Flow and WebGL (both draw CanvasPane's display nodes and edges), so the
 * representative IDs, aggregate IDs and members are the same in both renderers.
 *
 *   Analyzed graph -> user group state -> semantic projection -> display graph -> React Flow / WebGL
 *
 * The analyzed graph is never changed. Relations are projected onto the visible representative of each endpoint
 * (collapsed file or folder group, or the class card of a member) and aggregated with edgeAggregation.ts; every
 * analyzed relation ends up in exactly one of: a drawn edge's members, a group's internal relations, or the
 * excluded set (existing drawing policy), see checkEdgePartition.
 */
import { aggregateEdges, type DrawnEdge, type VisualEdge } from "./edgeAggregation";
import type { GraphEdge, GraphNode, GraphPayload } from "./protocol";

export const MODULE_CONTROL_HANDLE = "out-module";

// ---------- P18-B (Q3): external duplicates of analyzed declarations ----------

/**
 * At Depth >= 2 one declaration can appear twice: as the analyzed node of its own file (`method:<file>:<pos>`,
 * `class:…`, `function:…`) and as an `external:<file>:<pos>` node created by another file's analysis (both IDs are
 * kind + file + declaration start, `analyze.ts` mkId / declLocation). An external node is resolved to the analyzed
 * node only when that is PROVEN to be the same declaration: same normalized file, same declaration start offset,
 * same start and end range, and exactly one analyzed (non-external) node there. Names are never compared. The
 * analyzer payload is not changed; the display graph drops the duplicate and points its relations at the analyzed
 * node, recording the original endpoint in `resolvedFrom`.
 */
export type ExternalResolution = {
  /** external node ID -> analyzed node ID */
  aliases: Map<string, string>;
  /** externals that matched more than one analyzed node (left as they are) */
  ambiguous: string[];
};

const declPos = (id: string) => {
  const i = id.lastIndexOf(":");
  return i >= 0 ? id.slice(i + 1) : "";
};
const rangeKey = (n: GraphNode) => `${n.range.start.line}:${n.range.start.character}-${n.range.end.line}:${n.range.end.character}`;

export function findExternalDuplicates(graph: GraphPayload | undefined): ExternalResolution {
  const out: ExternalResolution = { aliases: new Map(), ambiguous: [] };
  if (!graph) {return out;}
  const analyzed = new Map<string, GraphNode[]>();
  for (const n of graph.nodes) {
    if (n.kind === "external" || n.kind === "file") {continue;}
    const key = `${normalizePath(n.file)}|${declPos(n.id)}|${rangeKey(n)}`;
    const list = analyzed.get(key);
    if (list) {list.push(n);} else {analyzed.set(key, [n]);}
  }
  for (const n of graph.nodes) {
    if (n.kind !== "external" || declPos(n.id) === "-1") {continue;}
    const matches = analyzed.get(`${normalizePath(n.file)}|${declPos(n.id)}|${rangeKey(n)}`);
    if (!matches) {continue;}
    if (matches.length === 1) {out.aliases.set(n.id, matches[0].id);}
    else {out.ambiguous.push(n.id);}
  }
  return out;
}

/**
 * The display graph without the proven duplicates (relations kept, by ID, with `resolvedFrom`).
 * Q2: a constructor call across files ends at the class; when it carries the declaration of the constructor that receives the arguments (`GraphEdge.ctorTarget`) and that
 * constructor is a node of the graph, the edge ends there, found by its declaration (file and position) as a method is. A constructor that is not in the graph, or an edge
 * without `ctorTarget`, keeps its end: nothing is re-targeted because a class merely has a constructor.
 */
export function resolveExternalDuplicates(graph: GraphPayload | undefined): { graph: GraphPayload | undefined; resolution: ExternalResolution } {
  const resolution = findExternalDuplicates(graph);
  if (!graph) {return { graph, resolution };}
  const a = resolution.aliases;
  let ctorByDecl: Map<string, string> | undefined;
  if (graph.edges.some((e) => e.ctorTarget)) {
    ctorByDecl = new Map();
    for (const n of graph.nodes) {if (n.role === "constructor") {ctorByDecl.set(`${normalizePath(n.file)}|${declPos(n.id)}`, n.id);}}
  }
  const ctorOf = (e: GraphEdge) => (e.ctorTarget ? ctorByDecl?.get(`${normalizePath(e.ctorTarget.file)}|${e.ctorTarget.pos}`) : undefined);
  if (!a.size && !graph.edges.some((e) => ctorOf(e))) {return { graph, resolution };}
  return {
    graph: {
      ...graph,
      nodes: graph.nodes.filter((n) => !a.has(n.id)),
      edges: graph.edges.map((e) => {
        const s = a.get(e.source), c = ctorOf(e), t = c ?? a.get(e.target);
        if (!s && !t) {return e;}
        return { ...e, source: s ?? e.source, target: t ?? e.target, resolvedFrom: { ...(s ? { source: e.source } : {}), ...(t ? { target: e.target } : {}) } };
      }),
    },
    resolution,
  };
}
export const MODULE_DATAFLOW_HANDLE = "out-module-dataflow";

// ---------- paths (moved unchanged from CanvasPane) ----------

export function normalizePath(p: string) {
  return p.replace(/\\/g, "/");
}

export function dirName(p: string) {
  const norm = p.replace(/\\/g, "/");
  const i = norm.lastIndexOf("/");
  return i >= 0 ? norm.slice(0, i) : "";
}

export function folderKeyForFile(filePath: string) {
  const normalizedDir = normalizePath(dirName(filePath));
  return normalizedDir || ".";
}

export function getFolderPathChain(folderPath: string, workspaceRoot?: string | null) {
  const normalizedFolder = normalizePath(folderPath) || ".";
  if (normalizedFolder === ".") {return ["."];}

  const normalizedRoot = workspaceRoot
    ? normalizePath(workspaceRoot).replace(/\/+$/, "")
    : null;
  if (normalizedRoot) {
    if (normalizedFolder === normalizedRoot) {
      return [normalizedFolder];
    }

    const rootPrefix = `${normalizedRoot}/`;
    if (normalizedFolder.startsWith(rootPrefix)) {
      const relativePath = normalizedFolder.slice(rootPrefix.length);
      const segments = relativePath.split("/").filter(Boolean);
      if (!segments.length) {
        return [normalizedFolder];
      }

      let currentPath = normalizedRoot;
      return segments.map((segment) => {
        currentPath = `${currentPath}/${segment}`;
        return currentPath;
      });
    }
  }

  return [normalizedFolder];
}

export function getCollapsedFolderAncestorForFile(
  filePath: string,
  collapsedFolders: ReadonlySet<string>,
  workspaceRoot?: string | null,
) {
  const folderPath = folderKeyForFile(filePath);
  const folderChain = getFolderPathChain(folderPath, workspaceRoot);
  return folderChain.find((ancestorPath) => collapsedFolders.has(ancestorPath)) ?? null;
}

export function buildFileGroupIdByFile(graph?: GraphPayload) {
  const map = new Map<string, string>();
  if (!graph) {return map;}

  for (const node of graph.nodes) {
    if (node.kind === "file") {
      map.set(normalizePath(node.file), node.id);
    }
  }

  for (const node of graph.nodes) {
    const fileKey = normalizePath(node.file);
    if (!map.has(fileKey)) {
      map.set(fileKey, `file:${node.file}`);
    }
  }

  return map;
}

// ---------- relations ----------

export type ExcludedReason =
  | "missing-endpoint" // an endpoint is not in the (filtered) graph
  | "self-loop" // both ends map to the same anchor and are not two members of one class
  | "file-endpoint" // a file node endpoint that is drawn only as a collapsed bridge or module top-level source
  | "hidden-member-endpoint"; // an endpoint is a member drawn inside its class card, not as its own node

export type EdgeProjection = {
  drawn: DrawnEdge[];
  /** Relations with both ends inside one collapsed group: not drawn, kept as that group's internal relations. */
  internal: Array<{ id: string; kind: GraphEdge["kind"]; group: string; source: string; target: string }>;
  /** Relations the existing drawing policy does not draw, with the reason. */
  excluded: Array<{ id: string; kind: GraphEdge["kind"]; reason: ExcludedReason }>;
};

/**
 * The drawn relations for the given collapsed file and folder paths (moved from CanvasPane's buildDrawnEdges;
 * the drawn result is unchanged), plus where every other relation went.
 */
export function projectEdges(
  graph: GraphPayload | undefined,
  collapsedFiles: ReadonlySet<string> = new Set(),
  collapsedFolders: ReadonlySet<string> = new Set(),
  workspaceRoot?: string | null,
): EdgeProjection {
  const out: EdgeProjection = { drawn: [], internal: [], excluded: [] };
  if (!graph) {return out;}

  const existingNodeIds = new Set(graph.nodes.map((n) => n.id));
  const collapsedNodeIds = new Set(
    graph.nodes
      .filter((n) => n.parentId && existingNodeIds.has(n.parentId))
      .map((n) => n.id),
  );
  const parentIdByNodeId = new Map(
    graph.nodes
      .filter((n) => n.parentId && existingNodeIds.has(n.parentId))
      .map((n) => [n.id, n.parentId as string]),
  );

  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
  const fileGroupIdByFile = buildFileGroupIdByFile(graph);
  const visibleNodeKindById = new Map<string, GraphNode["kind"] | "fileGroup" | "folderGroup">();
  for (const node of graph.nodes) {
    const fileKey = normalizePath(node.file);
    const collapsedFolderPath = getCollapsedFolderAncestorForFile(fileKey, collapsedFolders, workspaceRoot);
    const visibleId =
      node.kind !== "file" && collapsedFolderPath
        ? `folder:${collapsedFolderPath}`
        : node.kind !== "file" && collapsedFiles.has(fileKey)
          ? (fileGroupIdByFile.get(fileKey) ?? `file:${node.file}`)
          : (parentIdByNodeId.get(node.id) ?? node.id);
    const visibleKind =
      node.kind !== "file" && collapsedFolderPath
        ? "folderGroup"
        : node.kind !== "file" && collapsedFiles.has(fileKey)
          ? "fileGroup"
          : node.kind;
    if (!visibleNodeKindById.has(visibleId)) {
      visibleNodeKindById.set(visibleId, visibleKind);
    }
  }

  const remapped: VisualEdge[] = [];
  // A repeated relation ID counts once (as in aggregateEdges): classify only its first occurrence as internal or
  // excluded; drawn occurrences are merged into one member by aggregateEdges.
  const classified = new Set<string>();
  for (const e of graph.edges) {
    const sourceNode = nodeById.get(e.source);
    const targetNode = nodeById.get(e.target);
    if (!sourceNode || !targetNode) {
      if (!classified.has(e.id)) {out.excluded.push({ id: e.id, kind: e.kind, reason: "missing-endpoint" });}
      classified.add(e.id);
      continue;
    }

    const sourceFileKey = normalizePath(sourceNode.file);
    const targetFileKey = normalizePath(targetNode.file);
    const sourceCollapsedFolderPath = getCollapsedFolderAncestorForFile(sourceFileKey, collapsedFolders, workspaceRoot);
    const targetCollapsedFolderPath = getCollapsedFolderAncestorForFile(targetFileKey, collapsedFolders, workspaceRoot);
    const sourceFolderCollapsed = Boolean(sourceCollapsedFolderPath);
    const targetFolderCollapsed = Boolean(targetCollapsedFolderPath);
    const sourceFileCollapsed = collapsedFiles.has(sourceFileKey);
    const targetFileCollapsed = collapsedFiles.has(targetFileKey);

    if (sourceFolderCollapsed && targetFolderCollapsed && sourceCollapsedFolderPath === targetCollapsedFolderPath) {
      if (!classified.has(e.id)) {out.internal.push({ id: e.id, kind: e.kind, group: `folder:${sourceCollapsedFolderPath}`, source: e.source, target: e.target });}
      classified.add(e.id);
      continue;
    }

    if (sourceFileCollapsed && targetFileCollapsed && sourceFileKey === targetFileKey) {
      const group = fileGroupIdByFile.get(sourceFileKey) ?? `file:${sourceNode.file}`;
      if (!classified.has(e.id)) {out.internal.push({ id: e.id, kind: e.kind, group, source: e.source, target: e.target });}
      classified.add(e.id);
      continue;
    }

    const edge: VisualEdge = {
      ...e,
      source: sourceFolderCollapsed
        ? `folder:${sourceCollapsedFolderPath}`
        : sourceFileCollapsed
          ? (fileGroupIdByFile.get(sourceFileKey) ?? `file:${sourceNode.file}`)
          : (parentIdByNodeId.get(e.source) ?? e.source),
      target: targetFolderCollapsed
        ? `folder:${targetCollapsedFolderPath}`
        : targetFileCollapsed
          ? (fileGroupIdByFile.get(targetFileKey) ?? `file:${targetNode.file}`)
          : (parentIdByNodeId.get(e.target) ?? e.target),
      originalSource: e.source,
      originalTarget: e.target,
      sourceHandleId: sourceFolderCollapsed
        ? (e.kind === "dataflow" ? "out-dataflow" : "out-control")
        : sourceFileCollapsed
          ? (e.kind === "dataflow" ? "out-dataflow" : "out-control")
          : sourceNode.kind === "file"
            ? (e.kind === "dataflow" ? MODULE_DATAFLOW_HANDLE : MODULE_CONTROL_HANDLE)
            : (parentIdByNodeId.has(e.source) ? `out-child-${e.source}` : undefined),
      targetHandleId: targetFolderCollapsed
        ? (e.kind === "dataflow" ? "in-dataflow" : "in-control")
        : targetFileCollapsed
          ? (e.kind === "dataflow" ? "in-dataflow" : "in-control")
          : (parentIdByNodeId.has(e.target) ? `in-child-${e.target}` : undefined),
      collapsedBridge: sourceFolderCollapsed || targetFolderCollapsed || sourceFileCollapsed || targetFileCollapsed,
    };
    // Distinct members of one class share a rendered parent node but use separate child handles. Keep those
    // edges; suppress true self-loops and collapsed groups that map both endpoints to the same visual anchor.
    // P18-B (Q4): a member and its own class are two real symbols with different anchors (member row vs class
    // header), so member -> own class and class -> own member are drawn too; only one symbol to itself, or two
    // symbols that share one anchor (collapsed group), is a self-loop.
    const memberEnd = (h?: string) => Boolean(h?.startsWith("out-child-") || h?.startsWith("in-child-"));
    const keep = edge.source !== edge.target || (
      edge.originalSource !== edge.originalTarget &&
      (memberEnd(edge.sourceHandleId) || memberEnd(edge.targetHandleId)) &&
      (edge.sourceHandleId ?? "") !== (edge.targetHandleId ?? "")
    );
    if (!keep) {
      if (!classified.has(e.id)) {out.excluded.push({ id: e.id, kind: e.kind, reason: "self-loop" });}
      classified.add(e.id);
      continue;
    }
    remapped.push(edge);
  }

  for (const e of aggregateEdges(remapped)) {
    const srcKind = visibleNodeKindById.get(e.source);
    const tgtKind = visibleNodeKindById.get(e.target);
    let reason: ExcludedReason | null = null;
    if (!srcKind || !tgtKind) {
      reason = "missing-endpoint";
    } else {
      // The file node is drawn as its group. A relation of the module's top-level code (source: the file node)
      // is drawn from the group header; other file endpoints are drawn only as bridges.
      const fromModuleTopLevel = srcKind === "file" && tgtKind !== "file";
      if ((srcKind === "file" || tgtKind === "file") && !e.collapsedBridge && !fromModuleTopLevel) {reason = "file-endpoint";}
      else if (collapsedNodeIds.has(e.source) || collapsedNodeIds.has(e.target)) {reason = "hidden-member-endpoint";}
    }
    if (reason) {
      for (const m of e.members) {out.excluded.push({ id: m.id, kind: e.kind, reason });}
    } else {
      out.drawn.push(e);
    }
  }
  return out;
}

/**
 * Every analyzed relation ID in exactly one of drawn members, internal and excluded. Returns the problems found
 * (missing, duplicated across or within classes, unknown), empty when the partition holds.
 */
export function checkEdgePartition(graph: GraphPayload | undefined, projection: EdgeProjection): string[] {
  const problems: string[] = [];
  const all = new Set((graph?.edges ?? []).map((e) => e.id));
  const seen = new Map<string, string>();
  const add = (id: string, where: string) => {
    const before = seen.get(id);
    if (before) {problems.push(`relation ${id} in ${before} and ${where}`);}
    else {seen.set(id, where);}
    if (!all.has(id)) {problems.push(`unknown relation ${id} in ${where}`);}
  };
  for (const e of projection.drawn) {for (const m of e.members) {add(m.id, `drawn ${e.id}`);}}
  for (const e of projection.internal) {add(e.id, `internal ${e.group}`);}
  for (const e of projection.excluded) {add(e.id, `excluded ${e.reason}`);}
  for (const id of all) {if (!seen.has(id)) {problems.push(`relation ${id} missing`);}}
  return problems;
}

/** Drawn edges never merge relations of different kinds or directions, and members keep their real endpoints. */
export function checkDrawnEdgeKinds(graph: GraphPayload | undefined, drawn: readonly DrawnEdge[]): string[] {
  const byId = new Map((graph?.edges ?? []).map((e) => [e.id, e]));
  const problems: string[] = [];
  for (const d of drawn) {
    for (const m of d.members) {
      const e = byId.get(m.id);
      if (!e) {continue;}
      if (e.kind !== d.kind) {problems.push(`${d.id} (${d.kind}) holds ${e.kind} relation ${m.id}`);}
      if (e.source !== m.source || e.target !== m.target) {problems.push(`${d.id} member ${m.id} endpoints changed`);}
    }
  }
  return problems;
}

// ---------- nodes ----------

export type HiddenReason =
  | "visible" // drawn as its own node
  | "file-node" // a file node, drawn as its file group
  | "class-member" // drawn as a row of its class card
  | "file-collapsed" // inside a collapsed file group
  | "folder-collapsed"; // inside a collapsed folder group

export type NodeRepresentative = { visibleId: string; reason: HiddenReason };

/** The drawn representative of every analyzed node for the given collapsed file and folder paths. */
export function projectNodes(
  graph: GraphPayload | undefined,
  collapsedFiles: ReadonlySet<string>,
  collapsedFolders: ReadonlySet<string>,
  workspaceRoot?: string | null,
): Map<string, NodeRepresentative> {
  const out = new Map<string, NodeRepresentative>();
  if (!graph) {return out;}
  const existing = new Set(graph.nodes.map((n) => n.id));
  const fileGroupIdByFile = buildFileGroupIdByFile(graph);
  for (const n of graph.nodes) {
    const fileKey = normalizePath(n.file);
    const fileGroup = fileGroupIdByFile.get(fileKey) ?? `file:${n.file}`;
    const folder = getCollapsedFolderAncestorForFile(fileKey, collapsedFolders, workspaceRoot);
    if (n.kind === "file") {
      out.set(n.id, folder ? { visibleId: `folder:${folder}`, reason: "folder-collapsed" } : { visibleId: fileGroup, reason: "file-node" });
    } else if (folder) {
      out.set(n.id, { visibleId: `folder:${folder}`, reason: "folder-collapsed" });
    } else if (collapsedFiles.has(fileKey)) {
      out.set(n.id, { visibleId: fileGroup, reason: "file-collapsed" });
    } else if (n.parentId && existing.has(n.parentId)) {
      out.set(n.id, { visibleId: n.parentId, reason: "class-member" });
    } else {
      out.set(n.id, { visibleId: n.id, reason: "visible" });
    }
  }
  return out;
}

/**
 * Nodes hidden by the semantic level and not by the user: drawn (or drawn as a class row) with the user's group
 * state, but represented by a collapsed group in the projection.
 */
export function semanticallyHidden(
  user: ReadonlyMap<string, NodeRepresentative>,
  projected: ReadonlyMap<string, NodeRepresentative>,
): Map<string, NodeRepresentative> {
  const out = new Map<string, NodeRepresentative>();
  for (const [id, p] of projected) {
    const u = user.get(id);
    if (u && u.visibleId !== p.visibleId && (p.reason === "file-collapsed" || p.reason === "folder-collapsed")) {out.set(id, p);}
  }
  return out;
}

// ---------- Detail ----------

/**
 * A function or method signature as the Inspector shows it (moved from Inspector's fmtSig): parameters with
 * optional marks and types, and the return type, or the analyzer's signature text. Null when there is none.
 */
export function formatSignature(n: Pick<GraphNode, "sig" | "signature">): string | null {
  if (n.sig && Array.isArray(n.sig.params)) {
    const params = n.sig.params
      .map((p) => {
        const opt = p.optional ? "?" : "";
        const ty = p.type ? `: ${p.type}` : "";
        return `${p.name}${opt}${ty}`;
      })
      .join(", ");
    const ret = n.sig.returnType ? `: ${n.sig.returnType}` : "";
    return `(${params})${ret}`;
  }
  return n.signature?.trim() ? n.signature : null;
}

// ---------- File and Folder levels ----------

/**
 * File (and Folder) level draws every file of the current graph as its collapsed file group, except files opened
 * within the level (`openedInLevel`, a manual level's own state). The user's own collapsed set is not changed.
 */
export function fileLevelCollapsedFiles(visibleFiles: Iterable<string>, openedInLevel: ReadonlySet<string>): Set<string> {
  const out = new Set<string>();
  for (const f of visibleFiles) {if (!openedInLevel.has(f)) {out.add(f);}}
  return out;
}

/**
 * The folder groups the canvas draws for these files, each with its parent folder group (null at the top): the
 * folder chain of every file's real folder, as CanvasPane's layout builds it. Nothing is invented: a folder exists
 * here only if a file of the graph lies in it or below it.
 */
export function folderTree(filePaths: Iterable<string>, workspaceRoot?: string | null): Map<string, string | null> {
  const chains = new Map<string, string[]>();
  for (const file of filePaths) {
    const folder = folderKeyForFile(normalizePath(file));
    if (!chains.has(folder)) {chains.set(folder, getFolderPathChain(folder, workspaceRoot));}
  }
  const all = new Set<string>();
  for (const chain of chains.values()) {for (const f of chain) {all.add(f);}}
  const tree = new Map<string, string | null>();
  for (const folder of all) {
    const chain = getFolderPathChain(folder, workspaceRoot);
    const parent = chain.length > 1 ? chain[chain.length - 2] : null;
    tree.set(folder, parent && all.has(parent) ? parent : null);
  }
  return tree;
}

/**
 * Folder level: every leaf folder group (no folder group below it) is drawn collapsed, so it stands for its files
 * and symbols. A folder with sub-folders stays open as their container, and the files directly in it (and files of
 * the workspace root, whose folder group is the root itself) are drawn as file groups — no synthetic "own files"
 * group or path is created. External nodes have the real file the analyzer gives them and are aggregated with it.
 */
export function folderLevelCollapsedFolders(
  filePaths: Iterable<string>,
  workspaceRoot: string | null | undefined,
  openedInLevel: ReadonlySet<string>,
): Set<string> {
  const tree = folderTree(filePaths, workspaceRoot);
  const parents = new Set([...tree.values()].filter((p): p is string => p !== null));
  const out = new Set<string>();
  for (const folder of tree.keys()) {if (!parents.has(folder) && !openedInLevel.has(folder)) {out.add(folder);}}
  return out;
}

export type GroupSets = { files: ReadonlySet<string>; folders: ReadonlySet<string> };

/** A group state the user explicitly set; the default layout's initial collapse is kept separate. */
export type ExplicitGroupState = { path: string; collapsed: boolean };

export function recordExplicitGroupState(states: readonly ExplicitGroupState[], path: string, collapsed: boolean): ExplicitGroupState[] {
  return [...states.filter((state) => state.path !== path), { path, collapsed }];
}

/** Record the user's target state when a toggle starts; the collapse list is committed after its animation. */
export function recordExplicitGroupToggle(states: readonly ExplicitGroupState[], path: string, expand: boolean): ExplicitGroupState[] {
  return recordExplicitGroupState(states, path, !expand);
}

export function explicitCollapsedPaths(states: readonly ExplicitGroupState[]): Set<string> {
  return new Set(states.filter((state) => state.collapsed).map((state) => state.path));
}

/**
 * The collapsed file and folder sets a level draws. Always the user's state plus what the level aggregates, never
 * less: a group the user collapsed is never drawn open by a level. Symbol, Detail and no level return the user's
 * sets themselves.
 */
export function levelGroupState(
  level: "folder" | "file" | "symbol" | "detail" | null,
  visibleFiles: Iterable<string>,
  user: GroupSets,
  opened: GroupSets,
  workspaceRoot?: string | null,
): GroupSets {
  if (level !== "file" && level !== "folder") {return user;}
  const visible = [...visibleFiles];
  const files = fileLevelCollapsedFiles(visible, opened.files);
  for (const f of user.files) {files.add(f);}
  if (level === "file") {return { files, folders: user.folders };}
  const folders = folderLevelCollapsedFolders(visible, workspaceRoot, opened.folders);
  for (const f of user.folders) {folders.add(f);}
  return { files, folders };
}

// ---------- group visibility within a layer (B7 experiment, fixedGeometry "d2") ----------

/**
 * Groups the user showed or hid by a click, within the layer they are in. This is projection state only: no layout, no user group
 * state (collapsed paths) and no Focus is touched. `open*`: shown although the layer hides them; `close*`: hidden although the layer shows them.
 */
export type VisibilityOverrides = {
  openFiles: ReadonlySet<string>;
  closeFiles: ReadonlySet<string>;
  openFolders: ReadonlySet<string>;
  closeFolders: ReadonlySet<string>;
};

export const NO_VISIBILITY_OVERRIDES: VisibilityOverrides = { openFiles: new Set(), closeFiles: new Set(), openFolders: new Set(), closeFolders: new Set() };

/** A click on a group: a group drawn hidden (its content not shown) is shown, a shown one is hidden. Pure; the sets are copied. */
export function toggleGroupVisibility(current: VisibilityOverrides, kind: "file" | "folder", path: string, drawnHidden: boolean): VisibilityOverrides {
  const openFiles = new Set(current.openFiles), closeFiles = new Set(current.closeFiles);
  const openFolders = new Set(current.openFolders), closeFolders = new Set(current.closeFolders);
  const open = kind === "file" ? openFiles : openFolders, close = kind === "file" ? closeFiles : closeFolders;
  if (drawnHidden) {close.delete(path); open.add(path);} else {open.delete(path); close.add(path);}
  return { openFiles, closeFiles, openFolders, closeFolders };
}

/** The collapsed (content hidden) file and folder sets a layer draws once the shown/hidden groups are applied: the layer's own sets with the opened groups left out, plus the closed ones. */
export function visibilityGroupState(
  level: "folder" | "file" | "symbol" | "detail" | null,
  visibleFiles: Iterable<string>,
  user: GroupSets,
  overrides: VisibilityOverrides,
  workspaceRoot?: string | null,
): GroupSets {
  const base = levelGroupState(level, visibleFiles, user, { files: overrides.openFiles, folders: overrides.openFolders }, workspaceRoot);
  if (!overrides.closeFiles.size && !overrides.closeFolders.size) {return base;}
  return { files: new Set([...base.files, ...overrides.closeFiles]), folders: new Set([...base.folders, ...overrides.closeFolders]) };
}

/** A mixed projection opens requested files and their ancestors while preserving explicit user closures. */
export function regionalGroupState(
  level: "folder" | "file",
  visibleFiles: Iterable<string>,
  user: GroupSets,
  overrides: VisibilityOverrides,
  requestedFiles: ReadonlySet<string>,
  workspaceRoot?: string | null,
): GroupSets {
  const files = [...visibleFiles];
  const openFiles = new Set(overrides.openFiles);
  const openFolders = new Set(overrides.openFolders);
  for (const file of files) {
    if (!requestedFiles.has(file) || user.files.has(file) || overrides.closeFiles.has(file)) {continue;}
    const chain = getFolderPathChain(folderKeyForFile(file), workspaceRoot);
    if (chain.some((folder) => user.folders.has(folder) || overrides.closeFolders.has(folder))) {continue;}
    openFiles.add(file);
    for (const folder of chain) {openFolders.add(folder);}
  }
  return visibilityGroupState(level, files, user, { ...overrides, openFiles, openFolders }, workspaceRoot);
}

/** True when every selected id is a file or folder group (D2: such a selection does not hold the Auto layer; a selected code node does). `kindOf`: the analysed kind of a graph node id. */
export function isGroupOnlySelection(ids: readonly string[], kindOf: (id: string) => string | undefined): boolean {
  return ids.length > 0 && ids.every((id) => id.startsWith("folder:") || id.startsWith("file:") || kindOf(id) === "file");
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Counts of what a file of the current graph contains (its file node excluded). */
export function summarizeFile(nodes: readonly GraphNode[]): string {
  let functions = 0, classes = 0, methods = 0, types = 0, external = 0;
  for (const n of nodes) {
    if (n.kind === "function") {functions++;}
    else if (n.kind === "class") {classes++;}
    else if (n.kind === "method") {methods++;}
    else if (n.kind === "interface") {types++;}
    else if (n.kind === "external") {external++;}
  }
  const parts = [
    functions && plural(functions, "fn", "fn"),
    classes && plural(classes, "class", "classes"),
    methods && plural(methods, "method"),
    types && plural(types, "type"),
    external && plural(external, "external", "external"),
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "module code";
}

/** Files and code elements of the current graph inside a folder (recursively). */
export function summarizeFolder(files: number, elements: number): string {
  return `${plural(files, "file")} · ${plural(elements, "element")}`;
}

/** The count line of a group header, shared by both renderers; `summary` replaces it in Overview. */
export function groupCountText(kind: "file" | "folder", count: number, collapsed: boolean, summary?: string) {
  if (summary) {return summary;}
  return kind === "file" ? (collapsed ? `${count} hidden` : `${count} nodes`) : collapsed ? `${count} files hidden` : `${count} files`;
}

// ---------- layout anchoring ----------

type LayoutNode = {
  id: string;
  type?: string;
  parentNode?: string;
  position: { x: number; y: number };
  style?: { width?: unknown; height?: unknown };
  data?: unknown;
};

/**
 * Keeps the Symbol layout under the projection: every projected node that also exists in the Symbol layout under
 * the same parent takes its Symbol position, and open folder groups keep their Symbol size. A file or folder group
 * collapsed by the projection keeps its own (small) size at its Symbol position, so headers do not move and the
 * layout engine is not run again for a level change.
 */
export function anchorToLayout<T extends LayoutNode>(projected: readonly T[], structure: readonly LayoutNode[], options: { keepGroupSizes?: boolean } = {}): T[] {
  const byId = new Map(structure.map((n) => [n.id, n]));
  return projected.map((n): T => {
    const s = byId.get(n.id);
    if (!s || s.parentNode !== n.parentNode) {return n;}
    // Visibility mode (B7 experiment): every group keeps the Symbol layout's size, a collapsed one too, so a layer only changes what is shown.
    const keepSize = options.keepGroupSizes
      ? n.type === "folderGroup" || n.type === "fileGroup"
      : n.type === "folderGroup" && !(n.data as { collapsed?: boolean } | undefined)?.collapsed;
    return {
      ...n,
      position: { ...s.position },
      style: keepSize ? { ...n.style, width: s.style?.width, height: s.style?.height } : n.style,
    } as T;
  });
}

/** Absolute position of a node in a layout whose child positions are relative to their parent node. */
export function absolutePosition(nodes: readonly LayoutNode[], id: string): { x: number; y: number } | null {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  let node = byId.get(id);
  if (!node) {return null;}
  let x = 0, y = 0;
  for (let guard = 0; node && guard < 64; guard++) {
    x += node.position.x;
    y += node.position.y;
    node = node.parentNode ? byId.get(node.parentNode) : undefined;
  }
  return { x, y };
}
