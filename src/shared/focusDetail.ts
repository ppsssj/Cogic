/**
 * Focus Detail (post-study B7): the Detail form of a card the user focuses explicitly. Pure and renderer-independent.
 *
 * Zoom explores the structure (Folder, File, Symbol); Focus explores one piece of code. A focused function (or interface
 * with a signature) is drawn larger with what the analysis knows: parameter names, their types, the return type. Nothing is
 * generated: no runtime values, no counts of relations, nothing the analyzer did not give. A card with nothing to add is not
 * expanded. The sizes here feed expansionLayout.ts, which moves only what the larger card would overlap.
 */
import type { GraphNode } from "./protocol";

export type DetailLine = {
  kind: "param" | "return" | "signature";
  /** The text as drawn: `name?: type`, `-> type`, or the analyzer's own signature text. */
  text: string;
};
export type DetailContent = { lines: DetailLine[] };

/** Detail card metrics in world px (the same in every renderer, so the layout does not depend on one). */
export const DETAIL_METRICS = {
  /** Height of the card's own header (caption, name): the plain card height. */
  headerH: 68,
  /** Gap between the header and the first line, bottom padding, line height. */
  topGap: 8,
  bottomPad: 10,
  lineH: 17,
  /** Horizontal padding each side, and the average width of one character of a line (caption font, px). */
  padX: 14,
  charW: 6.3,
  minW: 260,
  maxW: 440,
  /** Most lines drawn; the rest is summarised as one "... n more" line. */
  maxLines: 12,
} as const;

/** What the analysis gives for a function, method or interface; null when there is nothing to add (no expansion). */
export function detailContentOf(n: Pick<GraphNode, "kind" | "sig" | "signature" | "subkind" | "role">): DetailContent | null {
  if (n.kind === "class" || n.kind === "file" || n.kind === "external") {return null;}
  const lines: DetailLine[] = [];
  if (n.sig && Array.isArray(n.sig.params)) {
    for (const p of n.sig.params) {
      lines.push({ kind: "param", text: `${p.name}${p.optional ? "?" : ""}${p.type ? `: ${p.type}` : ""}` });
    }
    // a constructor returns the instance it makes: not a return type that was written, so it is not listed
    if (n.sig.returnType && n.role !== "constructor") {lines.push({ kind: "return", text: `-> ${n.sig.returnType}` });}
  } else if (n.signature?.trim()) {
    lines.push({ kind: "signature", text: n.signature.trim() });
  }
  return lines.length ? { lines } : null;
}

/** The lines actually drawn: capped, with the remainder as one summary line. */
export function drawnLines(content: DetailContent, max: number = DETAIL_METRICS.maxLines): DetailLine[] {
  if (content.lines.length <= max) {return content.lines;}
  const shown = content.lines.slice(0, max - 1);
  return [...shown, { kind: "signature", text: `... ${content.lines.length - shown.length} more` }];
}

/** The Detail card's size: wide enough for its longest line (up to maxW), tall for its lines. */
export function detailCardSize(content: DetailContent, m = DETAIL_METRICS): { w: number; h: number } {
  const lines = drawnLines(content, m.maxLines);
  const longest = Math.max(0, ...lines.map((l) => l.text.length));
  const w = Math.min(m.maxW, Math.max(m.minW, Math.ceil(longest * m.charW + 2 * m.padX)));
  return { w, h: m.headerH + m.topGap + lines.length * m.lineH + m.bottomPad };
}

/**
 * The cards to expand: the explicitly focused nodes only. A connected neighbour is not focused. A focused method stands for
 * the class card that shows it; ids with no visible card (hidden by a level or filter) are skipped. `visibleCardOf` maps a
 * focused id to the id of the card drawn for it, or null.
 */
export function focusDetailTargets(focused: Iterable<string>, visibleCardOf: (id: string) => string | null): Set<string> {
  const out = new Set<string>();
  for (const id of focused) {
    const card = visibleCardOf(id);
    if (card) {out.add(card);}
  }
  return out;
}
