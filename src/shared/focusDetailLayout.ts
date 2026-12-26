/**
 * Glue between the canvas nodes, Focus Detail content and the collision-free layout (expansionLayout.ts). Renderer-independent:
 * it works on the node arrays both renderers draw (id, type, parentNode, position relative to the parent, style sizes, data).
 */
import { CODE_CARD } from "./graphSizeSpec";
import { applyExpansions, type ExpansionOptions, type Size, type XBox, DEFAULT_EXPANSION_OPTIONS } from "./expansionLayout";
import { detailCardSize, drawnLines, type DetailContent, type DetailLine } from "./focusDetail";

export type LayoutNode = {
  id: string;
  type?: string;
  parentNode?: string;
  position: { x: number; y: number };
  style?: { width?: unknown; height?: unknown };
  data?: unknown;
};

/** What a focused card carries for the renderers: the lines to draw. */
export type FocusDetailData = { lines: DetailLine[] };

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : undefined);

/** The cell a plain card is laid out in (the canonical layout reserves this, the card itself is drawn smaller). */
export const PLAIN_CELL = { w: CODE_CARD.classWidth, h: 96 } as const;
const GROUP_FALLBACK = { w: 320, h: 176 } as const;

function kindOf(n: LayoutNode): XBox["kind"] {
  return n.type === "fileGroup" ? "fileGroup" : n.type === "folderGroup" ? "folderGroup" : "code";
}

export function toExpansionBoxes(nodes: readonly LayoutNode[]): XBox[] {
  const ids = new Set(nodes.map((n) => n.id));
  return nodes.map((n) => {
    const kind = kindOf(n);
    const fb = kind === "code" ? PLAIN_CELL : GROUP_FALLBACK;
    return {
      id: n.id,
      parent: n.parentNode && ids.has(n.parentNode) ? n.parentNode : null,
      x: n.position.x, y: n.position.y,
      w: num(n.style?.width) ?? fb.w, h: num(n.style?.height) ?? fb.h,
      kind,
    };
  });
}

export type FocusExpansion<N extends LayoutNode> = {
  nodes: N[];
  /** Ids whose position or size differs from the canonical layout, and the expanded cards. */
  changed: Set<string>;
  expanded: Set<string>;
};

/**
 * `detail`: the content of each focused card that has something to show (cards without content are not expanded). Returns
 * the same node objects for everything that does not change, so memoised rendering is not disturbed.
 */
export function expandFocusedNodes<N extends LayoutNode>(
  nodes: readonly N[],
  detail: ReadonlyMap<string, DetailContent>,
  options: ExpansionOptions = DEFAULT_EXPANSION_OPTIONS,
): FocusExpansion<N> {
  const sizes = new Map<string, Size>();
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const [id, content] of detail) {
    const n = byId.get(id);
    if (n && kindOf(n) === "code") {sizes.set(id, detailCardSize(content));}
  }
  if (!sizes.size) {return { nodes: nodes as N[], changed: new Set(), expanded: new Set() };}
  const result = applyExpansions(toExpansionBoxes(nodes), sizes, options);
  const boxById = new Map(result.boxes.map((b) => [b.id, b]));
  const out = nodes.map((n) => {
    const box = boxById.get(n.id)!;
    const size = sizes.get(n.id);
    const moved = Math.abs(box.x - n.position.x) > 1e-6 || Math.abs(box.y - n.position.y) > 1e-6;
    if (size) {
      const content = detail.get(n.id)!;
      const data = { ...(n.data as object), detail: { lines: drawnLines(content) } as FocusDetailData };
      return { ...n, position: { x: box.x, y: box.y }, style: { ...n.style, width: size.w, height: size.h }, data } as N;
    }
    if (n.type === "fileGroup" || n.type === "folderGroup") {
      const w0 = num(n.style?.width), h0 = num(n.style?.height);
      const resized = (w0 !== undefined && Math.abs(box.w - w0) > 1e-6) || (h0 !== undefined && Math.abs(box.h - h0) > 1e-6);
      if (resized || moved) {
        return { ...n, position: { x: box.x, y: box.y }, style: { ...n.style, width: resized ? box.w : n.style?.width, height: resized ? box.h : n.style?.height } } as N;
      }
      return n;
    }
    return moved ? ({ ...n, position: { x: box.x, y: box.y } } as N) : n;
  });
  return { nodes: out, changed: result.changed, expanded: new Set(sizes.keys()) };
}
