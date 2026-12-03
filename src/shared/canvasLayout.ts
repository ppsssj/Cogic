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
  /** P17-G.1b: the session's layout profile; without one the earlier fixed-width layout is used (baseline). */
  profile?: LayoutProfile | null,
  /**
   * P18-C2B: stored container orders (src/shared/relationOrder.ts). Absent, empty or without a profile: the layout is
   * exactly the one above (same code path, same coordinates). Orders change only the order in which the same packing
   * places cards in a file, files and sub-folders in a folder, and top-level folders; sizes, gaps, column rules,
   * member order and the hierarchy are unchanged.
   */
  orders?: LayoutOrders | null,
): CanvasLayout {
  return computeCanvasLayoutWith(graph, collapsedFiles, collapsedFolders, workspaceRoot, profile, profile ? layoutHooksFor(orders) : {});
}

/** Order hooks of the packing (internal; relationOrder.ts drives them while it searches, LayoutOrders when stored). */
export type LayoutHooks = {
  /** Card columns of one file (ids, top-down per column), or null for the product's own placement. */
  cardColumns?: (file: string, children: GraphNode[]) => string[][] | null;
  /** Packing order of a folder's items (keys `file:<path>` / `folder:<path>`); returns the reordered items. */
  folderItems?: <T extends { kind: "file" | "folder"; key: string }>(folderPath: string, items: T[]) => T[];
  /** Packing order of the top-level folders. */
  tops?: (paths: string[]) => string[];
};

/** Container orders kept for a layout state (serializable; ids and paths only, never positions). */
export type LayoutOrders = {
  version: 1;
  /** file path → card ids per column, top-down */
  cards: Record<string, string[][]>;
  /** folder path → item keys (`file:<path>` / `folder:<path>`) in packing order */
  folderItems: Record<string, string[]>;
  /** top-level folder paths in packing order, or null */
  tops: string[] | null;
};

/**
 * Stored orders as packing hooks. Items an order does not know (a new node, a new file after a depth change) keep the
 * product's order after the known ones; ids no longer present are skipped. So a stored order never drops or invents a
 * node, and the same orders on the same state always give the same layout.
 */
export function layoutHooksFor(orders: LayoutOrders | null | undefined): LayoutHooks {
  if (!orders) {return {};}
  const hooks: LayoutHooks = {};
  if (Object.keys(orders.cards).length) {
    hooks.cardColumns = (file, children) => {
      const stored = orders.cards[file];
      if (!stored || children.length < 2) {return null;}
      const present = new Set(children.map((n) => n.id));
      const cols = stored.map((c) => c.filter((id) => present.has(id))).filter((c) => c.length);
      const known = new Set(cols.flat());
      const added = [...children].sort((a, b) => a.range.start.line - b.range.start.line || a.name.localeCompare(b.name)).filter((n) => !known.has(n.id)).map((n) => n.id);
      if (!cols.length) {return null;}
      if (added.length) {cols[cols.length - 1] = [...cols[cols.length - 1], ...added];}
      return cols;
    };
  }
  if (Object.keys(orders.folderItems).length) {
    hooks.folderItems = (folderPath, items) => {
      const stored = orders.folderItems[folderPath];
      if (!stored) {return items;}
      const pos = new Map(stored.map((k, i) => [k, i]));
      return [...items].sort((a, b) => (pos.get(`${a.kind}:${a.key}`) ?? 1e9) - (pos.get(`${b.kind}:${b.key}`) ?? 1e9));
    };
  }
  if (orders.tops) {
    const pos = new Map(orders.tops.map((p, i) => [p, i]));
    hooks.tops = (paths) => [...paths].sort((a, b) => (pos.get(a) ?? 1e9) - (pos.get(b) ?? 1e9) || a.localeCompare(b));
  }
  return hooks;
}

/** Cards of one file in stored columns, with the product's pitch (card height + rowSlack, minimum row height). */
export function placeCardColumns(columns: GraphNode[][], sizeOf: (n: GraphNode) => { w: number; h: number }): { positions: Map<string, Positioned>; width: number; height: number } {
  const { pad, headerH } = CANVAS_LAYOUT;
  const pitch = (n: GraphNode) => Math.max(CODE_CARD.minRowHeight, sizeOf(n).h + CODE_CARD.rowSlack);
  const positions = new Map<string, Positioned>();
  let maxH = 0;
  columns.forEach((col, ci) => {
    let y = 0;
    for (const n of col) {
      positions.set(n.id, { x: pad + ci * CODE_CARD.columnWidth, y: headerH + pad + y });
      y += pitch(n);
    }
    maxH = Math.max(maxH, y);
  });
  return { positions, width: pad * 2 + columns.length * CODE_CARD.columnWidth, height: headerH + pad * 2 + Math.max(CODE_CARD.minRowHeight, maxH) };
}

/** computeCanvasLayout with packing hooks (no hooks: the product layout). */
export function computeCanvasLayoutWith(
  graph: GraphPayload,
  collapsedFiles: ReadonlySet<string>,
  collapsedFolders: ReadonlySet<string>,
  workspaceRoot: string | null | undefined,
  profile: LayoutProfile | null | undefined,
  hooks: LayoutHooks,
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
    const sizeOf = (n: GraphNode) => {
      const members = (childItemsByParentId.get(n.id) ?? []).length;
      return members ? { w: CODE_CARD.classWidth, h: classCardHeight(members) } : { w: CODE_CARD.classWidth, h: PLAIN_CARD_HEIGHT };
    };
    const columns = !collapsed && profile && hooks.cardColumns ? hooks.cardColumns(file, children) : null;
    const byId = columns ? new Map(children.map((n) => [n.id, n])) : null;
    const layout = collapsed
      ? { positions: new Map<string, Positioned>(), width: L.collapsedFile.width, height: L.headerH + L.pad * 2 + L.collapsedFile.extraH }
      : columns && byId
        ? placeCardColumns(columns.map((c) => c.map((id) => byId.get(id)!)), sizeOf)
      : profile
        ? layoutChildrenAdaptive(children, graph, sizeOf, fileTargetAspect(profile))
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
      let items = [
        ...directFileGroups.map((g) => ({ kind: "file" as const, key: g.file, width: g.width, height: g.height })),
        ...childFolderPaths.map((p) => ({ kind: "folder" as const, key: p, width: folders.get(p)?.width ?? 360, height: folders.get(p)?.height ?? 188 })),
      ];
      if (hooks.folderItems) {items = hooks.folderItems(folderPath, items);}
      // P17-G.1b: with a profile, the row width comes from a deterministic search over candidate widths (aspect and
      // area of the packed content) instead of the fixed 1800 px.
      const rowWidth = profile ? chooseRowWidth(items, L.local.gapX, L.local.gapY, folderTargetAspect(profile)) : L.local.maxRowWidth;
      for (const item of items) {
        if (cursorX > 0 && cursorX + item.width > rowWidth) {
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
  let tops = [...folderPathSet].filter((p) => !parentOf.get(p)).sort((a, b) => a.localeCompare(b));
  if (hooks.tops) {tops = hooks.tops(tops);}
  const topRow = profile
    ? chooseRowWidth(tops.map((p) => ({ width: folders.get(p)?.width ?? 0, height: folders.get(p)?.height ?? 0 })), L.top.gapX, L.top.gapY, profile.aspect)
    : L.top.maxRowWidth;
  for (const folderPath of tops) {
    const f = folders.get(folderPath);
    if (!f) {continue;}
    if (x > 0 && x + f.width > topRow) {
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

// ---------- P17-G.1b adaptive layout ----------

/**
 * The layout profile of an exploration session: the aspect (width / height) the layout aims for, taken once from the
 * canvas when the first graph is drawn and kept until the user asks for a re-layout. It fixes the layout's rules,
 * not node positions: the same graph state and profile always give the same positions.
 */
export type LayoutProfile = { aspect: number; revision: number };

/** A profile for a canvas of this size, or null while the canvas has no usable size yet. */
export function layoutProfileFor(width: number, height: number, revision = 1): LayoutProfile | null {
  if (!(width > 0 && height > 0) || !Number.isFinite(width / height)) {return null;}
  return { aspect: Math.min(3, Math.max(0.45, width / height)), revision };
}

/** Folders aim for the canvas shape, but milder (a sub-folder is not forced into a long strip). */
export function folderTargetAspect(p: LayoutProfile): number {
  return Math.min(2.2, Math.max(0.8, p.aspect));
}

/** Files aim for a balanced shape slightly towards the canvas. */
export function fileTargetAspect(p: LayoutProfile): number {
  return Math.min(1.8, Math.max(0.9, Math.sqrt(p.aspect * 1.3)));
}

const aspectMiss = (w: number, h: number, target: number) => Math.abs(Math.log(Math.max(1, w) / Math.max(1, h) / target));

/** Packs items row by row (path order kept) within 
owWidth; returns the packed size. */
function packSize(items: ReadonlyArray<{ width: number; height: number }>, rowWidth: number, gapX: number, gapY: number) {
  let x = 0, y = 0, rowH = 0, w = 0;
  for (const it of items) {
    if (x > 0 && x + it.width > rowWidth) {
      y += rowH + gapY;
      x = 0;
      rowH = 0;
    }
    w = Math.max(w, x + it.width);
    x += it.width + gapX;
    rowH = Math.max(rowH, it.height);
  }
  return { w, h: y + rowH };
}

/**
 * The row width for order-preserving packing, chosen among deterministic candidates (from the widest item to one
 * row): the packed box's aspect closest to 	arget, then the smaller area. No iteration beyond the candidates.
 */
export function chooseRowWidth(items: ReadonlyArray<{ width: number; height: number }>, gapX: number, gapY: number, target: number): number {
  if (items.length <= 1) {return Math.max(1, ...items.map((i) => i.width));}
  const widest = Math.max(...items.map((i) => i.width));
  const oneRow = items.reduce((s, i) => s + i.width, 0) + gapX * (items.length - 1);
  const candidates = new Set<number>([widest, oneRow]);
  for (let k = 1; k <= 14; k++) {candidates.add(Math.round(widest + ((oneRow - widest) * k) / 15));}
  let best = { width: oneRow, score: Infinity };
  for (const width of [...candidates].sort((a, b) => a - b)) {
    const s = packSize(items, width, gapX, gapY);
    // Aspect first; area as a tie-breaker (log scale, so it cannot dominate the shape).
    const score = aspectMiss(s.w, s.h, target) + 0.08 * Math.log(Math.max(1, s.w * s.h));
    if (score < best.score - 1e-9) {best = { width, score };}
  }
  return best.width;
}

/**
 * P17-G.1b in-file layout with real card sizes.
 *  - No structural relations: a grid whose column count gives the file the target aspect; each row is as tall as
 *    its tallest card (not the file's tallest).
 *  - Structural relations: the same depth levels as before, left to right; each level column stacks its cards by
 *    their real heights, and a crowded level is split into adjacent sub-columns (order kept) when that brings the
 *    file closer to the target aspect. Relations keep their direction (depth increases to the right).
 * Cards never overlap: every slot is at least the card's height plus CODE_CARD.rowSlack, and never less than the
 * minimum row height.
 */
export function layoutChildrenAdaptive(
  children: GraphNode[],
  graph: GraphPayload,
  sizeOf: (n: GraphNode) => { w: number; h: number },
  target: number,
): { positions: Map<string, Positioned>; width: number; height: number } {
  const { pad, headerH } = CANVAS_LAYOUT;
  const colW = CODE_CARD.columnWidth;
  const positions = new Map<string, Positioned>();
  if (children.length === 0) {return { positions, width: pad * 2 + colW, height: headerH + pad * 2 + CODE_CARD.minRowHeight };}
  const pitch = (n: GraphNode) => Math.max(CODE_CARD.minRowHeight, sizeOf(n).h + CODE_CARD.rowSlack);
  const order = [...children].sort((a, b) => a.range.start.line - b.range.start.line || a.name.localeCompare(b.name));
  const ids = new Set(children.map((n) => n.id));
  const structural = graph.edges.filter((e) => e.kind !== "dataflow" && ids.has(e.source) && ids.has(e.target) && e.source !== e.target);

  // Columns: arrays of nodes, placed left to right; each column stacks its nodes top-down.
  const place = (columns: GraphNode[][]) => {
    positions.clear();
    let maxH = 0;
    columns.forEach((col, ci) => {
      let y = 0;
      for (const n of col) {
        positions.set(n.id, { x: pad + ci * colW, y: headerH + pad + y });
        y += pitch(n);
      }
      maxH = Math.max(maxH, y);
    });
    return { width: pad * 2 + columns.length * colW, height: headerH + pad * 2 + Math.max(CODE_CARD.minRowHeight, maxH) };
  };

  if (structural.length === 0) {
    // Grid: row-major in source order, rows as tall as their tallest card.
    let best: { cols: number; score: number } | null = null;
    for (let cols = 1; cols <= Math.min(order.length, 12); cols++) {
      const rows = Math.ceil(order.length / cols);
      let h = 0;
      for (let r = 0; r < rows; r++) {h += Math.max(...order.slice(r * cols, r * cols + cols).map(pitch));}
      const score = aspectMiss(pad * 2 + cols * colW, headerH + pad * 2 + h, target);
      if (!best || score < best.score - 1e-9) {best = { cols, score };}
    }
    const cols = best!.cols;
    const rowTops: number[] = [];
    let y = 0;
    for (let r = 0; r * cols < order.length; r++) {
      rowTops.push(y);
      y += Math.max(...order.slice(r * cols, r * cols + cols).map(pitch));
    }
    order.forEach((n, i) => positions.set(n.id, { x: pad + (i % cols) * colW, y: headerH + pad + rowTops[Math.floor(i / cols)] }));
    return { positions, width: pad * 2 + cols * colW, height: headerH + pad * 2 + Math.max(CODE_CARD.minRowHeight, y) };
  }

  // Depth levels (longest-path from sources over structural relations, as layoutChildrenByFlow; cycles at level 0).
  const out = new Map(order.map((n) => [n.id, new Set<string>()]));
  const indeg = new Map(order.map((n) => [n.id, 0]));
  for (const e of structural) {
    const s = out.get(e.source)!;
    if (s.has(e.target)) {continue;}
    s.add(e.target);
    indeg.set(e.target, (indeg.get(e.target) ?? 0) + 1);
  }
  const level = new Map<string, number>();
  const idx = new Map(order.map((n, i) => [n.id, i]));
  const ready = order.filter((n) => (indeg.get(n.id) ?? 0) === 0).map((n) => n.id);
  const seen = new Set<string>();
  while (ready.length) {
    ready.sort((a, b) => (idx.get(a) ?? 0) - (idx.get(b) ?? 0));
    const id = ready.shift()!;
    if (seen.has(id)) {continue;}
    seen.add(id);
    for (const t of out.get(id) ?? []) {
      level.set(t, Math.max(level.get(t) ?? 0, (level.get(id) ?? 0) + 1));
      indeg.set(t, (indeg.get(t) ?? 0) - 1);
      if ((indeg.get(t) ?? 0) === 0) {ready.push(t);}
    }
  }
  const byNode = new Map(order.map((n) => [n.id, n]));
  const levels: GraphNode[][] = [];
  for (const n of order) {
    const lv = level.get(n.id) ?? 0;
    (levels[lv] ??= []).push(n);
  }
  const dense = levels.filter(Boolean).map((l) => l.map((n) => byNode.get(n.id)!));
  // Split crowded levels into sub-columns at a common height cap; candidates from the tallest level down.
  const levelH = dense.map((l) => l.reduce((s, n) => s + pitch(n), 0));
  const tallest = Math.max(...levelH);
  const tallestCard = Math.max(...order.map(pitch));
  let bestCols: GraphNode[][] = dense;
  let bestScore = Infinity;
  for (let k = 1; k <= 6; k++) {
    const cap = Math.max(tallestCard, tallest / k);
    const cols: GraphNode[][] = [];
    for (const l of dense) {
      let cur: GraphNode[] = [];
      let h = 0;
      for (const n of l) {
        if (cur.length && h + pitch(n) > cap + 0.5) {
          cols.push(cur);
          cur = [];
          h = 0;
        }
        cur.push(n);
        h += pitch(n);
      }
      if (cur.length) {cols.push(cur);}
    }
    const maxColH = Math.max(...cols.map((c) => c.reduce((s, n) => s + pitch(n), 0)));
    const score = aspectMiss(pad * 2 + cols.length * colW, headerH + pad * 2 + maxColH, target);
    if (score < bestScore - 1e-9) {
      bestScore = score;
      bestCols = cols;
    }
  }
  const size = place(bestCols);
  return { positions, ...size };
}