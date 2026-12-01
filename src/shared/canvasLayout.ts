/**
 * Canvas layout geometry (moved unchanged from CanvasPane in P17-E so it can be tested and reused): where file
 * groups, folder groups and code cards are placed for one graph state. A pure function of (graph, collapsed files,
 * collapsed folders, workspace root): the same state always gives the same layout, so returning to a state restores
 * it exactly (no drift). Both renderers draw what CanvasPane builds from it.
 */
import type { GraphNode, GraphPayload } from "./protocol";
import { CODE_CARD, classCardHeight, codeRowHeight } from "./graphSizeSpec";
import { folderKeyForFile, getFolderPathChain, normalizePath } from "./semanticProjection";
import type { LayoutBox } from "./layoutTransition";

/** Upper bound of a plain code card's drawn height (caption, title, padding); its row is CODE_CARD.minRowHeight. */
export const PLAIN_CARD_HEIGHT = 96;

/** Layout constants (unchanged values). */
export const CANVAS_LAYOUT = {
  pad: 28,
  headerH: 96,
  folderPad: 34,
  folderHeaderH: 88,
  /** collapsed file group */
  collapsedFile: { width: 320, extraH: 24 },
  /** collapsed folder group */
  collapsedFolder: { width: 360, extraH: 18 },
  folderMin: { width: 420, height: 188 },
  local: { gapX: 170, gapY: 180, maxRowWidth: 1800 },
  top: { gapX: 220, gapY: 220, maxRowWidth: 2500 },
} as const;
export type Positioned = { x: number; y: number };

export function layoutChildrenByFlow(
  children: GraphNode[],
  graph: GraphPayload,
  opts: { pad: number; headerH: number; colW: number; rowH: number; sizeOf?: (n: GraphNode) => { w: number; h: number } },
): { positions: Map<string, Positioned>; width: number; height: number } {
  const { pad, headerH, colW, rowH } = opts;
  const positions = new Map<string, Positioned>();
  // P17-F.1 (containment fix): centre with each card's drawn size. A fixed 210 x 72 box pushed tall class cards
  // down by half their height, out of the bottom of their file group.
  const sizeOf = opts.sizeOf ?? (() => ({ w: 210, h: 72 }));

  if (children.length === 0) {
    return { positions, width: pad * 2 + colW, height: headerH + pad * 2 + rowH };
  }

  const childIds = new Set(children.map((n) => n.id));
  const childOrder = [...children].sort((a, b) => {
    if (a.range.start.line !== b.range.start.line) {
      return a.range.start.line - b.range.start.line;
    }
    return a.name.localeCompare(b.name);
  });
  const orderIndex = new Map(childOrder.map((n, i) => [n.id, i]));

  // Structural edges only: calls/constructs shape the placement.
  const structural = graph.edges.filter(
    (e) =>
      e.kind !== "dataflow" && childIds.has(e.source) && childIds.has(e.target),
  );

  if (structural.length === 0) {
    const cols = Math.max(1, Math.min(3, Math.ceil(Math.sqrt(children.length))));
    for (let i = 0; i < childOrder.length; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      positions.set(childOrder[i].id, {
        x: pad + col * colW,
        y: headerH + pad + row * rowH,
      });
    }
    const rows = Math.max(1, Math.ceil(children.length / cols));
    return {
      positions,
      width: pad * 2 + cols * colW,
      height: headerH + pad * 2 + rows * rowH,
    };
  }

  const out = new Map<string, Set<string>>();
  const indeg = new Map<string, number>();
  const preds = new Map<string, string[]>();
  for (const n of childOrder) {
    out.set(n.id, new Set());
    indeg.set(n.id, 0);
    preds.set(n.id, []);
  }

  for (const e of structural) {
    if (e.source === e.target) {continue;}
    const set = out.get(e.source);
    if (!set || set.has(e.target)) {continue;}
    set.add(e.target);
    indeg.set(e.target, (indeg.get(e.target) ?? 0) + 1);
    preds.get(e.target)?.push(e.source);
  }

  const level = new Map<string, number>();
  const ready = childOrder
    .filter((n) => (indeg.get(n.id) ?? 0) === 0)
    .map((n) => n.id);
  const seen = new Set<string>();

  while (ready.length) {
    ready.sort((a, b) => (orderIndex.get(a) ?? 0) - (orderIndex.get(b) ?? 0));
    const id = ready.shift()!;
    if (seen.has(id)) {continue;}
    seen.add(id);

    const srcLevel = level.get(id) ?? 0;
    const next = out.get(id);
    if (!next) {continue;}
    for (const t of next) {
      const prev = level.get(t) ?? 0;
      if (srcLevel + 1 > prev) {level.set(t, srcLevel + 1);}
      indeg.set(t, (indeg.get(t) ?? 0) - 1);
      if ((indeg.get(t) ?? 0) === 0) {ready.push(t);}
    }
  }

  // Cycle fallback: keep unresolved nodes in level 0.
  for (const n of childOrder) {
    if (!level.has(n.id)) {level.set(n.id, 0);}
  }

  const byLevel = new Map<number, string[]>();
  for (const n of childOrder) {
    const lv = level.get(n.id) ?? 0;
    if (!byLevel.has(lv)) {byLevel.set(lv, []);}
    byLevel.get(lv)!.push(n.id);
  }

  const maxLevel = Math.max(...byLevel.keys());
  const rankInLevel = new Map<string, number>();
  for (let lv = 0; lv <= maxLevel; lv++) {
    const ids = byLevel.get(lv) ?? [];
    ids.sort((a, b) => {
      const pa = preds.get(a) ?? [];
      const pb = preds.get(b) ?? [];
      const ac =
        pa.length === 0
          ? orderIndex.get(a) ?? 0
          : pa.reduce((s, p) => s + (rankInLevel.get(p) ?? 0), 0) / pa.length;
      const bc =
        pb.length === 0
          ? orderIndex.get(b) ?? 0
          : pb.reduce((s, p) => s + (rankInLevel.get(p) ?? 0), 0) / pb.length;
      return ac - bc;
    });
    ids.forEach((id, i) => rankInLevel.set(id, i));
  }

  let maxRows = 1;
  for (let lv = 0; lv <= maxLevel; lv++) {
    const ids = byLevel.get(lv) ?? [];
    maxRows = Math.max(maxRows, ids.length);
  }

  for (let lv = 0; lv <= maxLevel; lv++) {
    const ids = byLevel.get(lv) ?? [];
    const yStart = ((maxRows - ids.length) * rowH) / 2;
    ids.forEach((id, row) => {
      positions.set(id, {
        x: pad + lv * colW,
        y: headerH + pad + yStart + row * rowH,
      });
    });
  }

  return {
    positions: centerPositionsInGroup(
      positions,
      pad,
      headerH,
      pad * 2 + (maxLevel + 1) * colW,
      headerH + pad * 2 + maxRows * rowH,
      new Map(childOrder.map((n) => [n.id, sizeOf(n)])),
    ),
    width: pad * 2 + (maxLevel + 1) * colW,
    height: headerH + pad * 2 + maxRows * rowH,
  };
}

function centerPositionsInGroup(
  positions: Map<string, Positioned>,
  pad: number,
  headerH: number,
  width: number,
  height: number,
  sizes: ReadonlyMap<string, { w: number; h: number }>,
): Map<string, Positioned> {
  if (positions.size === 0) {return positions;}

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const [id, p] of positions) {
    const s = sizes.get(id) ?? { w: 210, h: 72 };
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x + s.w);
    maxY = Math.max(maxY, p.y + s.h);
  }

  const contentW = Math.max(0, maxX - minX);
  const contentH = Math.max(0, maxY - minY);

  const innerW = Math.max(0, width - pad * 2);
  const innerH = Math.max(0, height - headerH - pad * 2);

  const targetMinX = pad + Math.max(0, (innerW - contentW) / 2);
  const targetMinY = headerH + pad + Math.max(0, (innerH - contentH) / 2);

  const dx = targetMinX - minX;
  const dy = targetMinY - minY;

  const shifted = new Map<string, Positioned>();
  for (const [id, p] of positions.entries()) {
    shifted.set(id, { x: p.x + dx, y: p.y + dy });
  }
  return shifted;
}

export type FileGroupLayout = {
  file: string;
  /** Code nodes drawn as cards in this file (class members are rows of their card, not listed here). */
  children: GraphNode[];
  collapsed: boolean;
  childRowH: number;
  positions: Map<string, Positioned>;
  width: number;
  height: number;
};

export type FolderLayout = {
  folderPath: string;
  /** Files directly in this folder, sorted. */
  directFiles: string[];
  /** Sub-folder groups, sorted. */
  childFolderPaths: string[];
  parent: string | null;
  collapsed: boolean;
  localFilePositions: Map<string, Positioned>;
  localFolderPositions: Map<string, Positioned>;
  width: number;
  height: number;
  fileCount: number;
};

export type CanvasLayout = {
  groups: FileGroupLayout[];
  groupByFile: Map<string, FileGroupLayout>;
  childItemsByParentId: Map<string, GraphNode[]>;
  folders: Map<string, FolderLayout>;
  /** Top-level folder groups with their absolute positions, in placement order. */
  topLevel: Array<{ folderPath: string; x: number; y: number }>;
};

/**
 * Lays out one graph state. Placement is order-preserving packing: file groups and sub-folders fill a folder row by
 * row (sorted by path), top-level folders fill the canvas row by row. A group that grows moves only what follows it
 * in its row and the rows below it, inside its own ancestors; everything before it keeps its position.
 */
export function computeCanvasLayout(
  graph: GraphPayload,
  collapsedFiles: ReadonlySet<string>,
  collapsedFolders: ReadonlySet<string>,
  workspaceRoot?: string | null,
): CanvasLayout {
  const L = CANVAS_LAYOUT;
  const chainCache = new Map<string, string[]>();
  const chainOf = (folderPath: string) => {
    let c = chainCache.get(folderPath);
    if (!c) {
      c = getFolderPathChain(folderPath, workspaceRoot);
      chainCache.set(folderPath, c);
    }
    return c;
  };
  const existingNodeIds = new Set(graph.nodes.map((n) => n.id));
  const childItemsByParentId = new Map<string, GraphNode[]>();
  for (const n of graph.nodes) {
    if (!n.parentId || !existingNodeIds.has(n.parentId)) {continue;}
    if (!childItemsByParentId.has(n.parentId)) {childItemsByParentId.set(n.parentId, []);}
    childItemsByParentId.get(n.parentId)!.push(n);
  }

  // Group child (non-file) nodes by their owning file path.
  const byFile = new Map<string, GraphNode[]>();
  for (const n of graph.nodes) {
    if (n.kind === "file") {continue;} // file is rendered as a container only
    if (n.parentId && existingNodeIds.has(n.parentId)) {continue;}
    if (!byFile.has(n.file)) {byFile.set(n.file, []);}
    byFile.get(n.file)!.push(n);
  }
  // A file whose code is only top-level statements has no child nodes. Keep its group when the
  // file node is the source of a relation, so that those relations have their anchor (no new node).
  const fileNodeIdsWithRelations = new Set(graph.edges.map((e) => e.source));
  for (const n of graph.nodes) {
    if (n.kind === "file" && !byFile.has(n.file) && fileNodeIdsWithRelations.has(n.id)) {byFile.set(n.file, []);}
  }

  const groups: FileGroupLayout[] = [...byFile.entries()].map(([file, children]) => {
    const collapsed = collapsedFiles.has(normalizePath(file));
    // P17-C: row and class card heights from the shared size spec (what the cards actually draw).
    const childRowH = Math.max(CODE_CARD.minRowHeight, ...children.map((n) => codeRowHeight((childItemsByParentId.get(n.id) ?? []).length)));
    const layout = collapsed
      ? { positions: new Map<string, Positioned>(), width: L.collapsedFile.width, height: L.headerH + L.pad * 2 + L.collapsedFile.extraH }
      : layoutChildrenByFlow(children, graph, {
          pad: L.pad, headerH: L.headerH, colW: CODE_CARD.columnWidth, rowH: childRowH,
          // Drawn sizes: class cards from the size spec, plain cards at most the card width cap and a plain card's height.
          sizeOf: (n) => {
            const members = (childItemsByParentId.get(n.id) ?? []).length;
            return members ? { w: CODE_CARD.classWidth, h: classCardHeight(members) } : { w: CODE_CARD.classWidth, h: PLAIN_CARD_HEIGHT };
          },
        });
    return { file, children, collapsed, childRowH, positions: layout.positions, width: layout.width, height: layout.height };
  });
  const groupByFile = new Map(groups.map((g) => [g.file, g]));

  const directFilesByFolder = new Map<string, FileGroupLayout[]>();
  for (const g of groups) {
    const folderPath = folderKeyForFile(g.file);
    const list = directFilesByFolder.get(folderPath) ?? [];
    list.push(g);
    directFilesByFolder.set(folderPath, list);
  }
  const folderPathSet = new Set<string>();
  for (const folderPath of directFilesByFolder.keys()) {for (const a of chainOf(folderPath)) {folderPathSet.add(a);}}
  const parentOf = new Map<string, string | null>();
  const childFoldersOf = new Map<string, string[]>();
  for (const folderPath of folderPathSet) {
    const chain = chainOf(folderPath);
    const parent = chain.length > 1 ? chain[chain.length - 2] : null;
    parentOf.set(folderPath, parent && folderPathSet.has(parent) ? parent : null);
    childFoldersOf.set(folderPath, []);
  }
  for (const [folderPath, parent] of parentOf) {if (parent) {childFoldersOf.get(parent)?.push(folderPath);}}

  const folders = new Map<string, FolderLayout>();
  const deepestFirst = [...folderPathSet].sort((a, b) => chainOf(b).length - chainOf(a).length || a.localeCompare(b));
  for (const folderPath of deepestFirst) {
    const directFileGroups = [...(directFilesByFolder.get(folderPath) ?? [])].sort((a, b) => a.file.localeCompare(b.file));
    const childFolderPaths = [...(childFoldersOf.get(folderPath) ?? [])].sort((a, b) => a.localeCompare(b));
    const collapsed = collapsedFolders.has(folderPath);
    let cursorX = 0, cursorY = 0, rowH = 0, contentWidth = 0, contentHeight = 0;
    const localFilePositions = new Map<string, Positioned>();
    const localFolderPositions = new Map<string, Positioned>();
    if (!collapsed) {
      const items = [
        ...directFileGroups.map((g) => ({ kind: "file" as const, key: g.file, width: g.width, height: g.height })),
        ...childFolderPaths.map((p) => ({ kind: "folder" as const, key: p, width: folders.get(p)?.width ?? 360, height: folders.get(p)?.height ?? 188 })),
      ];
      for (const item of items) {
        if (cursorX > 0 && cursorX + item.width > L.local.maxRowWidth) {
          cursorX = 0;
          cursorY += rowH + L.local.gapY;
          rowH = 0;
        }
        const p = { x: L.folderPad + cursorX, y: L.folderHeaderH + L.folderPad + cursorY };
        (item.kind === "file" ? localFilePositions : localFolderPositions).set(item.key, p);
        contentWidth = Math.max(contentWidth, p.x + item.width);
        contentHeight = Math.max(contentHeight, p.y + item.height);
        cursorX += item.width + L.local.gapX;
        rowH = Math.max(rowH, item.height);
      }
    }
    const fileCount = directFileGroups.length + childFolderPaths.reduce((s, p) => s + (folders.get(p)?.fileCount ?? 0), 0);
    folders.set(folderPath, {
      folderPath,
      directFiles: directFileGroups.map((g) => g.file),
      childFolderPaths,
      parent: parentOf.get(folderPath) ?? null,
      collapsed,
      localFilePositions,
      localFolderPositions,
      width: collapsed ? L.collapsedFolder.width : Math.max(L.folderMin.width, contentWidth + L.folderPad),
      height: collapsed ? L.folderHeaderH + L.folderPad * 2 + L.collapsedFolder.extraH : Math.max(L.folderMin.height, contentHeight + L.folderPad),
      fileCount,
    });
  }

  const topLevel: CanvasLayout["topLevel"] = [];
  let x = 0, y = 0, rowH = 0;
  for (const folderPath of [...folderPathSet].filter((p) => !parentOf.get(p)).sort((a, b) => a.localeCompare(b))) {
    const f = folders.get(folderPath);
    if (!f) {continue;}
    if (x > 0 && x + f.width > L.top.maxRowWidth) {
      x = 0;
      y += rowH + L.top.gapY;
      rowH = 0;
    }
    topLevel.push({ folderPath, x, y });
    x += f.width + L.top.gapX;
    rowH = Math.max(rowH, f.height);
  }
  return { groups, groupByFile, childItemsByParentId, folders, topLevel };
}

/** File group node ID as the canvas uses it: the analyzer's file node, else `file:<path>`. */
export function fileGroupNodeId(graph: GraphPayload, file: string): string {
  return graph.nodes.find((n) => n.kind === "file" && n.file === file)?.id ?? `file:${file}`;
}

/**
 * Absolute boxes of everything a layout draws (folder and file groups, code cards with their layout size), with the
 * same IDs the canvas uses. Plain code cards get the class width and the minimum code height as their box.
 */
export function canvasLayoutBoxes(graph: GraphPayload, layout: CanvasLayout, plainCard = { w: CODE_CARD.classWidth, h: PLAIN_CARD_HEIGHT }): Map<string, LayoutBox> {
  const out = new Map<string, LayoutBox>();
  const fileIds = new Map<string, string>();
  for (const n of graph.nodes) {if (n.kind === "file" && !fileIds.has(n.file)) {fileIds.set(n.file, n.id);}}
  const fileId = (file: string) => fileIds.get(file) ?? `file:${file}`;
  const L = CANVAS_LAYOUT;
  const placeFolder = (folderPath: string, px: number, py: number, parent: string | null) => {
    const f = layout.folders.get(folderPath);
    if (!f) {return;}
    const id = `folder:${folderPath}`;
    out.set(id, { id, parent, x: px, y: py, w: f.width, h: f.height, kind: "folderGroup" });
    if (f.collapsed) {return;}
    for (const child of f.childFolderPaths) {
      const p = f.localFolderPositions.get(child) ?? { x: L.folderPad, y: L.folderHeaderH + L.folderPad };
      placeFolder(child, px + p.x, py + p.y, id);
    }
    for (const file of f.directFiles) {
      const g = layout.groupByFile.get(file);
      if (!g) {continue;}
      const p = f.localFilePositions.get(file) ?? { x: L.folderPad, y: L.folderHeaderH + L.folderPad };
      const gid = fileId(file);
      out.set(gid, { id: gid, parent: id, x: px + p.x, y: py + p.y, w: g.width, h: g.height, kind: "fileGroup" });
      if (g.collapsed) {continue;}
      g.children.forEach((n, i) => {
        const cp = g.positions.get(n.id) ?? { x: L.pad, y: L.headerH + L.pad + i * g.childRowH };
        const members = (layout.childItemsByParentId.get(n.id) ?? []).length;
        out.set(n.id, { id: n.id, parent: gid, x: px + p.x + cp.x, y: py + p.y + cp.y, w: members ? CODE_CARD.classWidth : plainCard.w, h: members ? classCardHeight(members) : plainCard.h, kind: "code" });
      });
    }
  };
  for (const t of layout.topLevel) {placeFolder(t.folderPath, t.x, t.y, null);}
  return out;
}