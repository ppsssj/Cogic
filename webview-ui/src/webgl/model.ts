// Visual model for the WebGL renderer (P16): the same React Flow node and edge arrays CanvasPane passes to
// <ReactFlow>, resolved to absolute boxes, z order, handle anchors and Canvas2D painters.
import { groupCountText } from "../../../src/shared/semanticProjection";
import { controlSpan, groupAnchor } from "../../../src/shared/edgeAnchors";
import { CLASS_HEADER_ANCHOR_Y } from "../../../src/shared/graphSizeSpec";
import { CAPTION_SEPARATOR, splitSymbolCaption } from "../../../src/shared/symbolCaption";
import { fitLabelText } from "../../../src/shared/semanticDensity";
import { nominalFontPx } from "../../../src/shared/jsxPropsEdgeLabel";
import { CENTER_LABEL_GAP, centerLabelBox, centerLabelProtected, centerLabelScale } from "../../../src/shared/centerLabel";
import { cardSizingCaption, centredLineTop, paintedCardSize, plainCardWidth } from "../../../src/shared/cardGeometry";
import { opticalIconScale, OPTICAL } from "../../../src/shared/opticalSizing";
import { FOCUS_EMPHASIS_LEGACY, focusNodeAlpha, type FocusEmphasis } from "../../../src/shared/focusEmphasis";
import { boxOverflow, drawText, ellipsize, heavierStyle, measureText, paintBox, rrectPath, type BoxStyle, type TextStyle } from "./css";
import type { BadgeSlot, CaptionStyle, ChildGeometry, CodeGeometry, GroupStyle, HandleBox, StyleProbe } from "./styleProbe";
import { paintIcon, paintSymbolIcon, symbolIconKind } from "./symbolIcons";
import { DIAG_ICONS, DIAG_ICON_GAP, DIAG_ICON_PX, DIAG_ICON_STROKE, type DiagKind } from "./diagIcons";

export type FlowNode = {
  id: string;
  type?: string;
  position: { x: number; y: number };
  parentNode?: string;
  style?: { width?: number | string; height?: number | string; zIndex?: number | string };
  data: Record<string, unknown> & { kind?: string };
  selected?: boolean;
  className?: string;
  zIndex?: number;
};

export type FlowEdge = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  type?: string;
  style?: { stroke?: string; strokeWidth?: number | string; strokeDasharray?: string; opacity?: number | string };
  markerEnd?: string | { type?: string; width?: number; height?: number; color?: string };
  className?: string;
  zIndex?: number;
  animated?: boolean;
  data?: Record<string, unknown>;
};

export type Box = { x: number; y: number; w: number; h: number };
export type HandlePos = "left" | "right" | "top" | "bottom";

export type ChildItem = {
  id: string;
  kind: string;
  title: string;
  subtitle: string;
  selected?: boolean;
  focusContext?: boolean;
  diagnosticCount?: number;
  warningCount?: number;
  onClick?: (event: unknown) => void;
  onDoubleClick?: () => void;
};

export type VNode = {
  /** Debug/measurement: the name scale the card was last painted with (its own room limits the wanted step). */
  nameScaleUsed?: number;
  /** B7: the largest name scale this plain card's own name area holds (undefined for class cards and groups). */
  nameRoom?: number;
  card?: { w: number; h: number };
  id: string;
  kind: "code" | "file" | "folder";
  flow: FlowNode;
  order: number;
  z: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Target size from the model: unlike w/h it never changes during a transition. Textures are painted at this size (cardGeometry.ts). */
  tw: number;
  th: number;
  alpha: number;
  /** Visual identity: same key, same pixels (without hover). */
  key: string;
  /** Paint margin around the border box (shadows, handles). */
  margin: number;
  // code
  tone?: string;
  states?: string;
  badgeSig?: string;
  children?: Array<{ item: ChildItem; box: Box }>;
  // groups
  header?: Box;
  /** D2: the protected region of the centred label, relative to the group (see centerLabelProtected). */
  labelBlock?: Box;
  collapsed?: boolean;
  groupStates?: string;
};

function num(v: unknown): number | undefined {
  if (typeof v === "number") return v;
  if (typeof v === "string" && v.trim() && !Number.isNaN(Number(v))) return Number(v);
  return undefined;
}

export function toneOf(data: { kind?: string; subkind?: string }): string {
  if (data.kind === "class") return "cgNode--class";
  if (data.kind === "function" || data.kind === "method") return "cgNode--function";
  if (data.kind === "interface") {
    if (data.subkind === "type") return "cgNode--type";
    if (data.subkind === "enum") return "cgNode--enum";
    return "cgNode--interface";
  }
  if (data.kind === "external") return "cgNode--external";
  return "cgNode--default";
}

type CodeData = {
  kind?: string;
  subkind?: string;
  title?: string;
  subtitle?: string;
  /** The caption that sizes the card when the secondary line shows something else (Detail's signature): see cardSizingCaption. */
  sizeCaption?: string;
  /** B7 Focus Detail: what the analysis gives for this focused card (parameters, return type), drawn under the header. */
  detail?: { lines: Array<{ kind: string; text: string }> };
  selected?: boolean;
  highlighted?: boolean;
  searchHit?: boolean;
  transitionState?: string;
  diagnosticCount?: number;
  warningCount?: number;
  architectureClass?: string;
  architectureLabel?: string;
  childItems?: ChildItem[];
};

/** `kindHidden`: the design hides the kind badge (the secondary line already names the kind). */
// P17-G.1d: diagnostic badges are a severity icon and the count (the React Flow card draws the same markup).
function codeBadges(d: CodeData, kindHidden = false): Array<{ k: "e" | "w" | "k"; text: string; icon?: DiagKind }> {
  const out: Array<{ k: "e" | "w" | "k"; text: string; icon?: DiagKind }> = [];
  if ((d.diagnosticCount ?? 0) > 0) out.push({ k: "e", text: String(d.diagnosticCount), icon: "error" });
  if ((d.warningCount ?? 0) > 0) out.push({ k: "w", text: String(d.warningCount), icon: "warning" });
  const badge = d.kind === "interface" ? d.subkind : d.kind === "external" ? "external" : undefined;
  if (badge && !kindHidden) out.push({ k: "k", text: badge.toUpperCase() });
  return out;
}

function codeStates(n: FlowNode, d: CodeData): string {
  const selected = Boolean(n.selected || d.selected);
  return [
    d.highlighted ? "cgNode--connected" : "",
    d.searchHit ? "cgNode--searchHit" : "",
    selected ? "cgNode--selected" : "",
    d.architectureClass ?? "",
    // P17-G.1d: a quiet severity ring (webgl.css); selection and search states take precedence there.
    (d.diagnosticCount ?? 0) > 0 ? "cgNode--hasError" : (d.warningCount ?? 0) > 0 ? "cgNode--hasWarning" : "",
  ].filter(Boolean).join(" ");
}

function badgeWidth(slot: BadgeSlot, text: string, icon?: DiagKind) {
  return measureText(text, slot.text) + 2 * slot.padX + 2 * slot.borderX + (icon ? DIAG_ICON_PX + DIAG_ICON_GAP : 0);
}

/** Resolves boxes for every node (layout positions are relative to the parent node). */
/** `growth` (B7 option A, >= 1): plain function cards (no members, size from their text) are drawn larger around their centre. */
export function buildVNodes(nodes: FlowNode[], probe: StyleProbe, overrides?: Map<string, { x: number; y: number }>, growth = 1, growthAxis: "both" | "width" = "both", emphasis: FocusEmphasis = FOCUS_EMPHASIS_LEGACY): Map<string, VNode> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out = new Map<string, VNode>();
  const absCache = new Map<string, { x: number; y: number }>();
  const abs = (n: FlowNode): { x: number; y: number } => {
    const hit = absCache.get(n.id);
    if (hit) return hit;
    const own = overrides?.get(n.id) ?? n.position;
    const parent = n.parentNode ? byId.get(n.parentNode) : undefined;
    const p = parent ? abs(parent) : { x: 0, y: 0 };
    const r = { x: p.x + own.x, y: p.y + own.y };
    absCache.set(n.id, r);
    return r;
  };

  nodes.forEach((n, order) => {
    let { x, y } = abs(n);
    // Focus mode's context nodes (0.25), and P17-D.1 Edge Focus's unrelated nodes (0.5: dim, text still readable).
    const focusAlpha = focusNodeAlpha(n.className, emphasis);
    const z = num(n.style?.zIndex) ?? n.zIndex ?? 0;
    if (n.type === "fileGroup" || n.type === "folderGroup") {
      const kind = n.type === "fileGroup" ? "file" : "folder";
      const d = n.data as { collapsed?: boolean; centerLabel?: boolean; transitionState?: string; title?: string; subtitle?: string; count?: number; summary?: string; architectureClass?: string; architectureLabel?: string };
      const w = num(n.style?.width) ?? 320;
      const h = num(n.style?.height) ?? 160;
      const p = kind === "file" ? "cgGroup" : "cgFolder";
      const groupStates = [n.selected ? `${p}--selected` : "", d.collapsed ? `${p}--collapsed` : "", d.transitionState ? `${p}--${d.transitionState}` : "", d.architectureClass ?? ""].filter(Boolean).join(" ");
      const gs = probe.groupStyle(kind, groupStates);
      const header = d.centerLabel ? centerLabelBox(w, h) : headerBox(gs, w, d.title ?? "", d.subtitle ?? "", countText(kind, d.count ?? 0, Boolean(d.collapsed), d.summary));
      // D2: the region of the centred text that routes and edge labels keep clear of (at the largest scale, so it does not change with the zoom)
      let labelBlock: Box | undefined;
      if (d.centerLabel) {
        const countStr = countText(kind, d.count ?? 0, Boolean(d.collapsed), d.summary) + (d.architectureLabel ? ` · ${d.architectureLabel}` : "");
        labelBlock = centerLabelProtected(w, h, { titleW: measureText(d.title ?? "", gs.header.title.style), countW: measureText(countStr, gs.header.count), lineT: gs.header.title.height, lineC: gs.header.meta.height });
      }
      out.set(n.id, {
        id: n.id, kind, flow: n, order, z, x, y, w, h, tw: w, th: h, alpha: focusAlpha,
        key: `${kind}|${groupStates}|${w}|${d.title}|${d.subtitle}|${d.count}|${d.summary ?? ""}|${d.architectureLabel ?? ""}${d.centerLabel ? `|c${h}` : ""}`,
        margin: Math.max(16, boxOverflow(gs.header.box)),
        header, collapsed: Boolean(d.collapsed), groupStates, labelBlock,
      });
      return;
    }
    const d = n.data as CodeData;
    const tone = toneOf(d);
    const states = codeStates(n, d);
    // Geometry from every badge (a hidden badge still sets the top row's height); width and paint from the visible ones.
    const badges = codeBadges(d, probe.codeStyle(tone, states).kindBadge.hidden);
    const badgeSig = codeBadges(d).map((b) => b.k).join("");
    const geo = probe.codeGeometry(badgeSig);
    const style = probe.codeStyle(tone, states);
    const children = d.childItems ?? [];
    let w = num(n.style?.width);
    let h = num(n.style?.height) ?? geo.height;
    const plainSized = w === undefined && !children.length;
    const slots = { e: style.errorBadge, w: style.warnBadge, k: style.kindBadge };
    const badgesW = badges.reduce((s, b, i) => s + badgeWidth(slots[b.k], b.text, b.icon) + (i ? geo.badgeGap : 0), 0);
    const titleW = measureText(d.title ?? "", style.title);
    if (w === undefined) {
      w = plainCardWidth({
        titleW, badgesW, badgeCount: badges.length, topGap: geo.topGap,
        captionW: captionWidth(cardSizingCaption(d), style.caption),
        padL: geo.padL, padR: geo.padR, borderL: geo.borderL, borderR: geo.borderR, minWidth: geo.minWidth, maxWidth: geo.maxWidth,
      });
    }
    if (plainSized && growth > 1) {
      // Grown around the centre, then moved back inside its group if that crosses the group's border (a card never
      // leaves its file group; it is not shrunk, so every plain card grows by the same factor).
      const w0 = w, h0 = h;
      w = w0 * growth; h = growthAxis === "width" ? h0 : h0 * growth;
      let nx = x - (w - w0) / 2, ny = y - (h - h0) / 2;
      const parent = n.parentNode ? byId.get(n.parentNode) : undefined;
      const pw = num(parent?.style?.width), ph = num(parent?.style?.height);
      if (parent && pw !== undefined && ph !== undefined) {
        const p = abs(parent);
        if (w <= pw) nx = Math.min(Math.max(nx, p.x), p.x + pw - w);
        if (h <= ph) ny = Math.min(Math.max(ny, p.y), p.y + ph - h);
      }
      x = nx; y = ny;
    }
    // How much larger this card's name can be drawn: the card's own name area against the name (measurement for B7).
    const nameRoom = plainSized
      ? Math.min((w - geo.borderL - geo.borderR - geo.padL - geo.padR - (badges.length ? badgesW + geo.topGap : 0)) / Math.max(1, titleW),
        (Math.max(geo.title.top + geo.title.height, geo.sub.top + geo.sub.height) - Math.min(geo.title.top, geo.sub.top)) / geo.title.height)
      : undefined;
    let childBoxes: VNode["children"];
    let card: VNode["card"];
    if (children.length) {
      const cg = probe.childGeometry();
      card = { w: cg.cardWidth, h: cg.firstTop + (children.length - 1) * cg.pitch + cg.childH + cg.cardBottom };
      childBoxes = children.map((item, i) => ({
        item,
        box: { x: cg.childLeft, y: cg.firstTop + i * cg.pitch, w: cg.cardWidth - cg.childLeft - cg.childRight, h: cg.childH },
      }));
    }
    const childKey = children.map((c) => `${c.id}:${c.title}:${c.subtitle}:${c.kind}:${c.selected ? 1 : 0}${c.focusContext ? 1 : 0}:${c.diagnosticCount ?? 0}/${c.warningCount ?? 0}:${(c as ChildItem & { architectureClass?: string; architectureLabel?: string }).architectureClass ?? ""}/${(c as ChildItem & { architectureLabel?: string }).architectureLabel ?? ""}`).join(",");
    out.set(n.id, {
      id: n.id, kind: "code", flow: n, order, z, x, y, w, h, tw: w, th: h, nameRoom,
      alpha: d.transitionState === "collapsing" ? 0 : focusAlpha,
      key: `code|${tone}|${states}|${badgeSig}|${w}|${h}|${d.title}|${d.subtitle}|${badges.map((b) => b.text).join(",")}|${d.architectureLabel ?? ""}|${childKey}${d.detail ? `|dt:${d.detail.lines.map((l) => l.kind[0] + l.text).join("¦")}` : ""}`,
      margin: Math.max(24, boxOverflow(style.box)),
      tone, states, badgeSig, children: childBoxes, card,
    });
  });
  return out;
}

/** Shared with React Flow's group headers (P17-B): `summary` replaces the count in Overview. */
export function countText(kind: "file" | "folder", count: number, collapsed: boolean, summary?: string) {
  return groupCountText(kind, count, collapsed, summary);
}

/** The header box relative to its group (a centered or left-anchored max-content button). */
function headerBox(gs: GroupStyle, W: number, title: string, path: string, count: string): Box {
  const h = gs.header;
  const content = Math.max(measureText(title, h.title.style), measureText(path, h.path) + h.meta.gap + measureText(count, h.count));
  const maxW = Math.min(h.maxFrac * W, h.maxPx);
  const w = Math.max(h.minWidth, Math.min(maxW, content + 2 * h.padX + 2 * h.borderX));
  return { x: h.leftFrac * W + h.leftPx - h.widthFrac * w, y: -h.topFrac * h.height, w, h: h.height };
}

/** The group's name and its analysed counts (what the projection summarises) in the middle block, as large as the label policy asks and the block holds. */
function paintCenterLabel(ctx: CanvasRenderingContext2D, box: Box, h: GroupStyle["header"], title: string, count: string, wantScale: number) {
  const lineT = h.title.height, lineC = h.meta.height, gap = CENTER_LABEL_GAP;
  const natural = lineT + gap + lineC;
  // the layout rules are shared (src/shared/centerLabel.ts): routing and label placement keep clear of the same block
  const s = centerLabelScale(box, { titleW: measureText(title, h.title.style), countW: measureText(count, h.count), lineT, lineC }, wantScale);
  ctx.save();
  ctx.translate(box.w / 2, (box.h - natural * s) / 2);
  ctx.scale(s, s);
  drawText(ctx, fitLabelText(title, (box.w * 0.96) / s, (t) => measureText(t, h.title.style)), h.title.style, 0, 0, lineT, "center");
  drawText(ctx, ellipsize(count, h.count, (box.w * 0.96) / s), h.count, 0, lineT + gap, lineC, "center");
  ctx.restore();
}

/** Absolute anchor of a handle (React Flow's getHandlePosition on the handle box). */
export function handleAnchor(v: VNode, handleId: string | null | undefined, probe: StyleProbe): { x: number; y: number; pos: HandlePos } | null {
  const fromBox = (hb: HandleBox, pos: HandlePos, ox: number, oy: number, W: number, H: number) => {
    const left = ox + hb.xa * W + hb.xb;
    const top = oy + hb.ya * H + hb.yb;
    switch (pos) {
      case "left": return { x: left, y: top + hb.h / 2, pos };
      case "right": return { x: left + hb.w, y: top + hb.h / 2, pos };
      case "top": return { x: left + hb.w / 2, y: top, pos };
      default: return { x: left + hb.w / 2, y: top + hb.h, pos };
    }
  };
  const id = handleId ?? "";
  const posOf = (hid: string): HandlePos => (hid.startsWith("in-control") || hid.startsWith("in-child") ? "left" : hid.startsWith("out-control") || hid.startsWith("out-child") ? "right" : hid.startsWith("in-dataflow") ? "top" : "bottom");
  if (v.kind === "code") {
    if (id.startsWith("in-child-") || id.startsWith("out-child-")) {
      const childId = id.slice(id.indexOf("-child-") + 7);
      const child = v.children?.find((c) => c.item.id === childId);
      if (!child) return null;
      const cg = probe.childGeometry();
      const hb = id.startsWith("in-") ? cg.inHandle : cg.outHandle;
      return fromBox(hb, posOf(id), v.x + child.box.x, v.y + child.box.y, child.box.w, child.box.h);
    }
    const geo = probe.codeGeometry(v.badgeSig ?? "");
    const hb = geo.handles[id as keyof CodeGeometry["handles"]];
    if (!hb) return null;
    // P17-F.1: the class's own relations attach at its header; members keep their row handles (above).
    // P18-B: at CLASS_HEADER_ANCHOR_Y (shared with React Flow's CSS), not at half a probed plain card.
    const H = v.card?.h ?? v.h;
    const p = fromBox(hb, posOf(id), v.x, v.y, v.card?.w ?? v.w, id.endsWith("control") ? controlSpan({ h: H, members: v.children?.length ?? 0 }, geo.height) : H);
    if (p && id.endsWith("control") && v.children?.length) return { ...p, y: v.y + CLASS_HEADER_ANCHOR_Y };
    return p;
  }
  // P17-F.1 semantic anchors on groups, from the drawn header:
  //   - the file's top-level (module) code starts at its file header: control to the right of the header box, dataflow
  //     below it, so the line never crosses the file name;
  //   - a group's own control relations (collapsed file or folder) attach on its side borders at the header row.
  const gs = probe.groupStyle(v.kind, v.groupStates ?? "");
  const hb = gs.handles[id];
  return groupAnchor(v, v.header, id, hb ? fromBox(hb, posOf(id), v.x, v.y, v.w, v.h) : null);
}

// ---- painters (origin = the node's border box; the caller adds the margin translate) ----

function paintBadge(ctx: CanvasRenderingContext2D, slot: BadgeSlot, text: string, x: number, top: number, height: number, icon?: DiagKind) {
  const w = badgeWidth(slot, text, icon);
  paintBox(ctx, x, top, w, height, slot.box);
  let tx = x + slot.borderX + slot.padX;
  if (icon) {
    paintIcon(ctx, DIAG_ICONS[icon], tx, top + (height - DIAG_ICON_PX) / 2, DIAG_ICON_PX, slot.text.color, DIAG_ICON_STROKE);
    tx += DIAG_ICON_PX + DIAG_ICON_GAP;
  }
  drawText(ctx, text, slot.text, tx, top + slot.borderY + slot.padY, height - 2 * (slot.borderY + slot.padY));
  return w;
}

function paintHandle(ctx: CanvasRenderingContext2D, hb: HandleBox, ox: number, oy: number, W: number, H: number, box: BoxStyle = hb.box) {
  paintBox(ctx, ox + hb.xa * W + hb.xb, oy + hb.ya * H + hb.yb, hb.w, hb.h, box);
}

/** P17-C.1 caption: kind (caption style), separator, location; the location gives way first when space runs out. */
function captionWidth(subtitle: string, st: CaptionStyle): number {
  const { kind, location } = splitSymbolCaption(subtitle);
  if (!kind) return measureText(location, st.loc);
  return measureText(kind, st.kind) + measureText(CAPTION_SEPARATOR, st.sep) + measureText(location, st.loc);
}

function paintCaption(ctx: CanvasRenderingContext2D, subtitle: string, st: CaptionStyle, x: number, top: number, height: number, max: number) {
  const { kind, location } = splitSymbolCaption(subtitle);
  if (!kind) {
    drawText(ctx, ellipsize(location, st.loc, max), st.loc, x, top, height);
    return;
  }
  const kindText = ellipsize(kind, st.kind, max);
  const kindW = measureText(kindText, st.kind);
  drawText(ctx, kindText, st.kind, x, top, height);
  const sepW = measureText(CAPTION_SEPARATOR, st.sep);
  const rest = max - kindW - sepW;
  if (kindText !== kind || rest <= measureText("…", st.loc)) return;
  drawText(ctx, CAPTION_SEPARATOR, st.sep, x + kindW, top, height);
  drawText(ctx, ellipsize(location, st.loc, rest), st.loc, x + kindW + sepW, top, height);
}

/** `hideSecondary` (P17-A Semantic Zoom Overview) leaves out the secondary text of the card and its rows. */
/**
 * Density policy, Symbol/Detail names: draws `text` enlarged by up to `want` (as far as `availW` x `availH` allow; a
 * name still too long is shortened with an ellipsis). Returns false, drawing nothing, when it cannot be enlarged, so
 * the caller draws the ordinary name. The secondary line is the caller's: it is left out when this returns true.
 */
/** Draws a name enlarged by `want`, limited to what the card's name area holds; returns the scale used (0 = not enlarged). */
function drawScaledName(ctx: CanvasRenderingContext2D, text: string, style: TextStyle, left: number, top: number, lineH: number, availW: number, availH: number, want: number): number {
  if (!(want > 1) || !(availW > 0) || !(availH > 0)) return 0;
  const tw = measureText(text, style);
  const s = Math.max(1, Math.min(want, availW / Math.max(1, tw), availH / lineH));
  if (s <= 1.001) return 0;
  ctx.save();
  ctx.translate(left, top + (availH - lineH * s) / 2);
  ctx.scale(s, s);
  drawText(ctx, fitLabelText(text, availW / s, (t) => measureText(t, style)), style, 0, 0, lineH);
  ctx.restore();
  return s;
}

/**
 * `roomFix` (B7): a plain card's caption sits ABOVE its name, so the vertical room of an enlarged name is the block from the
 * caption's top to the name's bottom. B6 measured `sub.top + sub.height - title.top` (negative for these cards), so its
 * Symbol/Detail card names were never enlarged; that is kept as it was for the B6 baseline.
 */
export function paintCode(ctx: CanvasRenderingContext2D, v: VNode, probe: StyleProbe, hoverChildId: string | null, hideSecondary = false, hoverCard = false, nameScale = 1, secondaryOff = false, roomFix = false, boldSmall = false, boldScaled = false) {
  const d = v.flow.data as CodeData;
  const geo = probe.codeGeometry(v.badgeSig ?? "");
  const st = probe.codeStyle(v.tone ?? "cgNode--default", `${v.states ?? ""}${hoverCard ? " cgNode--hover" : ""}`);
  // The target size, never v.w/v.h: a transition interpolates those, and the texture is cached under the target's key.
  const { w: W, h: H } = paintedCardSize(v);
  paintBox(ctx, 0, 0, W, H, st.box);
  // ::before accent bar
  const bar = st.accentBar;
  if (bar.height > 0) {
    ctx.save();
    ctx.globalAlpha = bar.opacity;
    ctx.fillStyle = bar.color;
    ctx.beginPath();
    rrectPath(ctx, bar.left, bar.top, W - bar.left - bar.right, bar.height, bar.radius);
    ctx.fill();
    ctx.restore();
  }
  for (const id of ["in-control", "out-control", "in-dataflow", "out-dataflow"] as const) {
    // P17-F.1: a class card's own control points sit at its header (where its relations attach), not mid-card.
    const span = id.endsWith("control") ? controlSpan({ h: H, members: v.children?.length ?? 0 }, geo.height) : H;
    const hb = geo.handles[id];
    // P18-B: on a class card the dot is drawn where its relations attach (CLASS_HEADER_ANCHOR_Y, as handleAnchor).
    const oy = id.endsWith("control") && v.children?.length ? CLASS_HEADER_ANCHOR_Y - (hb.ya * span + hb.yb + hb.h / 2) : 0;
    paintHandle(ctx, hb, 0, oy, W, span, st.handleBox);
  }
  const innerLeft = geo.borderL + geo.padL;
  const innerRight = W - geo.borderR - geo.padR;
  // badges, right-aligned
  const badges = codeBadges(d, st.kindBadge.hidden);
  const slots = { e: st.errorBadge, w: st.warnBadge, k: st.kindBadge };
  const widths = badges.map((b) => badgeWidth(slots[b.k], b.text, b.icon));
  const total = widths.reduce((s, w, i) => s + w + (i ? geo.badgeGap : 0), 0);
  let bx = innerRight - total;
  badges.forEach((b, i) => {
    const slot = geo.badges[i] ?? geo.badges[geo.badges.length - 1] ?? { top: 0, height: 0 };
    paintBadge(ctx, slots[b.k], b.text, bx, slot.top, slot.height, b.icon);
    bx += widths[i] + geo.badgeGap;
  });
  const titleMax = innerRight - innerLeft - (badges.length ? total + geo.topGap : 0);
  const blockTop = roomFix ? Math.min(geo.title.top, geo.sub.top) : geo.title.top;
  const blockH = roomFix ? Math.max(geo.title.top + geo.title.height, geo.sub.top + geo.sub.height) - blockTop : geo.sub.top + geo.sub.height - geo.title.top;
  // Adaptive optical sizing: a name that stays small on screen is drawn one weight heavier (boldScaled: it is enlarged and still small; boldSmall: it keeps its size and is small).
  const scaledName = drawScaledName(ctx, d.title ?? "", boldScaled ? heavierStyle(st.title, OPTICAL.weightStep) : st.title, geo.title.left, blockTop, geo.title.height, titleMax, blockH, nameScale);
  v.nameScaleUsed = scaledName || 1; // the scale this card's name really got (the card's own room), for measurement
  // The icon follows the name's real growth (roomFix = adaptive): it grows about its left edge and its centre line, inside the slot the card keeps for it.
  if (geo.icon) {
    const k = roomFix ? opticalIconScale(scaledName || 1) : 1;
    const size = geo.icon.size * k;
    paintSymbolIcon(ctx, symbolIconKind(v.tone, d.kind), geo.icon.left, geo.icon.top - (size - geo.icon.size) / 2, size, st.iconColor);
  }
  if (!scaledName) {
    // The caption row is left out by the zoom rule and the name could not be enlarged (a long name): it goes to the centre of the caption + name block, where the icon sits,
    // instead of staying on the lower row under an empty one. With the caption drawn (or the Compact card of a global File / Folder layer) the two-row layout is unchanged.
    const top = secondaryOff && !hideSecondary ? centredLineTop(Math.min(geo.title.top, geo.sub.top), Math.max(geo.title.top + geo.title.height, geo.sub.top + geo.sub.height), geo.title.height) : geo.title.top;
    const nameStyle = boldSmall ? heavierStyle(st.title, OPTICAL.weightStep) : st.title;
    drawText(ctx, ellipsize(d.title ?? "", nameStyle, titleMax), nameStyle, geo.title.left, top, geo.title.height);
  }
  const architectureLabel = (d as CodeData & { architectureLabel?: string }).architectureLabel;
  if (!hideSecondary && !scaledName && !secondaryOff) {
    paintCaption(ctx, d.subtitle ?? "", st.caption, innerLeft, geo.sub.top, geo.sub.height, innerRight - innerLeft - (architectureLabel ? 44 : 0));
    if (architectureLabel) drawText(ctx, architectureLabel, st.sub, innerRight - 4, geo.sub.top, geo.sub.height, "right");
  }
  if (v.children?.length) paintChildren(ctx, v, probe, hoverChildId, hideSecondary, nameScale, secondaryOff, roomFix, boldSmall, boldScaled);
  else if (d.detail?.lines.length) paintFocusDetail(ctx, d.detail.lines, st, geo.height, W);
}

/** Scroll-linked zoom: a card too small to read is only its shape (box and accent bar); the name, icon and caption appear when it has grown enough. */
export function paintCodeMark(ctx: CanvasRenderingContext2D, v: VNode, probe: StyleProbe) {
  const st = probe.codeStyle(v.tone ?? "cgNode--default", v.states ?? "");
  const { w: W, h: H } = paintedCardSize(v);
  paintBox(ctx, 0, 0, W, H, st.box);
  const bar = st.accentBar;
  if (bar.height > 0) {
    ctx.save();
    ctx.globalAlpha = bar.opacity;
    ctx.fillStyle = bar.color;
    ctx.beginPath();
    rrectPath(ctx, bar.left, bar.top, W - bar.left - bar.right, bar.height, bar.radius);
    ctx.fill();
    ctx.restore();
  }
}

/** B7 Focus Detail: a divider and the analysed lines under the header (parameters; the return type in the kind style). */
function paintFocusDetail(ctx: CanvasRenderingContext2D, lines: Array<{ kind: string; text: string }>, st: ReturnType<StyleProbe["codeStyle"]>, headerH: number, W: number) {
  const padX = 14, top = headerH + 8, lineH = 17;
  ctx.save();
  ctx.strokeStyle = "rgba(140,140,150,0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, headerH + 3.5);
  ctx.lineTo(W - padX, headerH + 3.5);
  ctx.stroke();
  ctx.restore();
  lines.forEach((line, i) => {
    const style = st.caption.loc; // the kind style is upper-case; a type is shown as written
    drawText(ctx, ellipsize(line.text, style, W - 2 * padX), style, padX, top + i * lineH, lineH);
  });
}

function paintChildren(ctx: CanvasRenderingContext2D, v: VNode, probe: StyleProbe, hoverChildId: string | null, hideSecondary = false, nameScale = 1, secondaryOff = false, adaptive = false, boldSmall = false, boldScaled = false) {
  const cg: ChildGeometry = probe.childGeometry();
  const W = v.card?.w ?? v.w;
  const tone = v.tone ?? "cgNode--class";
  // list separator
  ctx.fillStyle = cg.listBorder.color;
  ctx.fillRect(cg.listBorder.left, cg.listTop, W - cg.listBorder.left - cg.listBorder.right, cg.listBorder.width);
  // header: "Nested" and the count pill
  const hd = cg.header;
  drawText(ctx, "Nested", hd.title.style, hd.title.left, hd.title.top, hd.title.height);
  const n = String(v.children?.length ?? 0);
  const pillW = Math.max(hd.count.w, measureText(n, hd.count.text) + 2 * hd.count.box.left.width);
  const pillX = W - hd.count.right - pillW;
  paintBox(ctx, pillX, hd.count.top, pillW, hd.count.h, hd.count.box);
  drawText(ctx, n, hd.count.text, pillX + pillW / 2, hd.count.top, hd.count.h, "center");
  for (const { item, box } of v.children ?? []) {
    const interactive = Boolean(item.onClick || item.onDoubleClick);
    const states = [
      (item as ChildItem & { architectureClass?: string }).architectureClass ?? "",
      item.selected ? "cgChildNode--selected" : "",
      item.focusContext ? "cgChildNode--focusContext" : "",
      interactive ? "cgChildNode--interactive" : "",
      interactive && hoverChildId === item.id ? "cgProbeHover" : "",
    ].filter(Boolean).join(" ");
    const cs = probe.childStyle(tone, states);
    ctx.save();
    ctx.globalAlpha *= cs.opacity;
    const y = box.y + cs.translateY;
    paintBox(ctx, box.x, y, box.w, box.h, cs.box);
    paintHandle(ctx, cg.inHandle, box.x, y, box.w, box.h, cs.handleBox);
    paintHandle(ctx, cg.outHandle, box.x, y, box.w, box.h, cs.handleBox);
    const badges: Array<{ slot: BadgeSlot; text: string; icon?: DiagKind }> = [];
    if ((item.diagnosticCount ?? 0) > 0) badges.push({ slot: cs.errorBadge, text: String(item.diagnosticCount), icon: "error" });
    if ((item.warningCount ?? 0) > 0) badges.push({ slot: cs.warnBadge, text: String(item.warningCount), icon: "warning" });
    if (!cs.kindBadge.hidden) badges.push({ slot: cs.kindBadge, text: item.kind.toUpperCase() });
    const widths = badges.map((b) => badgeWidth(b.slot, b.text, b.icon));
    const total = widths.reduce((s, w, i) => s + w + (i ? cg.badgeGap : 0), 0);
    const right = box.x + box.w - cs.box.right.width - cg.padR;
    let bx = right - total;
    badges.forEach((b, i) => {
      const h = b.slot.height;
      const top = y + cg.badge.top + (cg.badge.height - h) / 2;
      paintBadge(ctx, b.slot, b.text, bx, top, h, b.icon);
      bx += widths[i] + cg.badgeGap;
    });
    const left = box.x + cg.title.left;
    const scaledRow = drawScaledName(ctx, item.title, boldScaled ? heavierStyle(cs.title, OPTICAL.weightStep) : cs.title, left, y + cg.title.top, cg.title.height, right - left - total - 8, cg.sub.top + cg.sub.height - cg.title.top, nameScale);
    if (!scaledRow) {
      // Adaptive: with the caption row left out by the zoom rule the row's name goes to the centre of its caption + name block (as a card's does), instead of staying on the lower line.
      const rowTop = adaptive && secondaryOff && !hideSecondary ? centredLineTop(Math.min(cg.title.top, cg.sub.top), Math.max(cg.title.top + cg.title.height, cg.sub.top + cg.sub.height), cg.title.height) : cg.title.top;
      const rowStyle = boldSmall ? heavierStyle(cs.title, OPTICAL.weightStep) : cs.title;
      drawText(ctx, ellipsize(item.title, rowStyle, right - left - total - 8), rowStyle, left, y + rowTop, cg.title.height);
    }
    if (!hideSecondary && !scaledRow && !secondaryOff) {
      const architectureLabel = (item as ChildItem & { architectureLabel?: string }).architectureLabel;
      paintCaption(ctx, item.subtitle, cs.caption, box.x + cg.sub.left, y + cg.sub.top, cg.sub.height, right - left - (architectureLabel ? 40 : 0));
      if (architectureLabel) drawText(ctx, architectureLabel, cs.sub, right - 3, y + cg.sub.top, cg.sub.height, "right");
    }
    ctx.restore();
  }
}

export function paintHeader(ctx: CanvasRenderingContext2D, v: VNode, probe: StyleProbe, hover: boolean, wantScale = 1, hideName = false) {
  const kind = v.kind as "file" | "folder";
  const gs = probe.groupStyle(kind, v.groupStates ?? "");
  const h = gs.header;
  const d = v.flow.data as { title?: string; subtitle?: string; count?: number; collapsed?: boolean; centerLabel?: boolean; summary?: string; architectureLabel?: string };
  const box = v.header!;
  // the name is drawn on the screen instead (groupName.ts): a closed group keeps no text, an open one keeps its header box
  if (hideName) {
    if (!d.centerLabel) paintBox(ctx, 0, 0, box.w, box.h, hover ? gs.headerHover : h.box);
    return;
  }
  if (d.centerLabel) {
    paintCenterLabel(ctx, box, h, d.title ?? "", countText(kind, d.count ?? 0, Boolean(d.collapsed), d.summary) + (d.architectureLabel ? ` · ${d.architectureLabel}` : ""), wantScale);
    return;
  }
  const bs: BoxStyle = hover ? gs.headerHover : h.box;
  paintBox(ctx, 0, 0, box.w, box.h, bs);
  const inner = box.w - 2 * h.padX - 2 * h.borderX;
  const count = countText(kind, d.count ?? 0, Boolean(d.collapsed), d.summary) + (d.architectureLabel ? ` · ${d.architectureLabel}` : "");
  const countW = measureText(count, h.count);
  const path = ellipsize(d.subtitle ?? "", h.path, Math.max(0, inner - h.meta.gap - countW));
  const pathW = measureText(path, h.path);
  const title = d.title ?? "";
  ctx.save();
  ctx.beginPath();
  ctx.rect(h.borderX, 0, box.w - 2 * h.borderX, box.h);
  ctx.clip();
  if (wantScale > 1) {
    // Density policy, screen-space label scaling: the name alone, enlarged as far as the header box allows (the
    // path and count are unreadable at this zoom); a name that still does not fit is shortened with an ellipsis.
    const lineH = h.title.height;
    const textW = measureText(title, h.title.style);
    const fit = Math.min(((box.w - 2 * h.borderX) * 0.92) / Math.max(1, textW), (box.h * 0.9) / lineH);
    const s = Math.max(1, Math.min(wantScale, fit));
    if (s > 1) {
      ctx.translate(box.w / 2, (box.h - lineH * s) / 2);
      ctx.scale(s, s);
      drawText(ctx, fitLabelText(title, (box.w - 2 * h.borderX - 2 * h.padX) * 0.96 / s, (t) => measureText(t, h.title.style)), h.title.style, 0, 0, lineH, "center");
      ctx.restore();
      return;
    }
  }
  if (h.align === "center") {
    drawText(ctx, title, h.title.style, box.w / 2, h.title.top, h.title.height, "center");
    const rowW = pathW + h.meta.gap + countW;
    const start = box.w / 2 - rowW / 2;
    drawText(ctx, path, h.path, start, h.meta.top, h.meta.height);
    drawText(ctx, count, h.count, start + pathW + h.meta.gap, h.meta.top, h.meta.height);
  } else {
    const left = h.borderX + h.padX;
    drawText(ctx, wantScale > 1 ? ellipsize(title, h.title.style, inner) : title, h.title.style, left, h.title.top, h.title.height);
    drawText(ctx, path, h.path, left, h.meta.top, h.meta.height);
    drawText(ctx, count, h.count, left + pathW + h.meta.gap, h.meta.top, h.meta.height);
  }
  ctx.restore();
}

export type BadgeInfo = {
  id: string;
  kind: string;
  /** Displayed kind word when it differs from `kind` (Architecture Health: "dependency"); `kind` stays the style key. */
  kindLabel?: string;
  count: number;
  focusedLabel?: string;
  focusRelated?: number;
  selected: boolean;
  muted: boolean;
};

export function badgeStates(b: BadgeInfo, lowDetail: boolean) {
  return [
    b.selected ? "cgAggregateBadge--selected" : "",
    b.focusRelated === undefined ? "" : b.focusRelated > 0 ? "cgAggregateBadge--focusRelated" : "cgAggregateBadge--focusContext",
    lowDetail ? "lowDetail" : "",
  ].filter(Boolean).join(" ");
}

export function badgeParts(b: BadgeInfo, probe: StyleProbe, lowDetail: boolean) {
  const st = probe.badgeStyle(b.kind, badgeStates(b, lowDetail));
  const kindText = st.kindHidden ? "" : `${b.focusedLabel ? `${b.focusedLabel} · ` : ""}${b.kindLabel ?? b.kind} `;
  const countText = `×${b.count}`;
  const focusText = b.focusRelated && !st.focusHidden ? ` · ${b.focusRelated} in focus` : "";
  const w = measureText(kindText, st.kind) + measureText(countText, st.text) + measureText(focusText, st.focus) + 2 * st.padX + 2 * st.borderX;
  return { st, kindText, countText, focusText, w, h: st.height };
}

export function paintAggregateBadge(ctx: CanvasRenderingContext2D, b: BadgeInfo, probe: StyleProbe, lowDetail: boolean, hover: boolean) {
  const p = badgeParts(b, probe, lowDetail);
  paintBox(ctx, 0, 0, p.w, p.h, hover ? p.st.hoverBox : p.st.box);
  const lineTop = p.st.borderX;
  const lineH = p.h - 2 * p.st.borderX;
  let x = p.st.borderX + p.st.padX;
  const parts: Array<[string, TextStyle]> = [[p.kindText, p.st.kind], [p.countText, p.st.text], [p.focusText, p.st.focus]];
  for (const [t, s] of parts) {
    if (!t) continue;
    drawText(ctx, t, s, x, lineTop, lineH);
    x += measureText(t, s);
  }
}

export function paintEdgeLabel(ctx: CanvasRenderingContext2D, text: string, slot: BadgeSlot, borderColor?: string) {
  const w = measureText(text, slot.text) + 2 * slot.padX + 2 * slot.borderX;
  const box = borderColor
    ? { ...slot.box, top: { ...slot.box.top, color: borderColor }, right: { ...slot.box.right, color: borderColor }, bottom: { ...slot.box.bottom, color: borderColor }, left: { ...slot.box.left, color: borderColor } }
    : slot.box;
  paintBox(ctx, 0, 0, w, slot.height, box);
  drawText(ctx, text, slot.text, slot.borderX + slot.padX, slot.borderY + slot.padY, slot.height - 2 * (slot.borderY + slot.padY));
  return w;
}

/** The two-line form of a data-flow label (labelWrapLines): the same box style, two text rows. Returns the box size. */
export function paintEdgeLabelLines(ctx: CanvasRenderingContext2D, lines: readonly [string, string], slot: BadgeSlot, borderColor?: string) {
  const w = Math.max(measureText(lines[0], slot.text), measureText(lines[1], slot.text)) + 2 * slot.padX + 2 * slot.borderX;
  const rowH = slot.height - 2 * (slot.borderY + slot.padY);
  const h = 2 * rowH + 2 * (slot.borderY + slot.padY);
  const box = borderColor
    ? { ...slot.box, top: { ...slot.box.top, color: borderColor }, right: { ...slot.box.right, color: borderColor }, bottom: { ...slot.box.bottom, color: borderColor }, left: { ...slot.box.left, color: borderColor } }
    : slot.box;
  paintBox(ctx, 0, 0, w, h, box);
  lines.forEach((t, i) => drawText(ctx, t, slot.text, slot.borderX + slot.padX, slot.borderY + slot.padY + i * rowH, rowH));
  return { w, h };
}

/** Size of that two-line form. */
export function edgeLabelLinesSize(lines: readonly [string, string], slot: BadgeSlot) {
  const rowH = slot.height - 2 * (slot.borderY + slot.padY);
  return { w: Math.max(measureText(lines[0], slot.text), measureText(lines[1], slot.text)) + 2 * slot.padX + 2 * slot.borderX, h: 2 * rowH + 2 * (slot.borderY + slot.padY) };
}

/** A label with one text row per line (the props label): the same box style, the width of the widest row. Returns the box size. */
export function paintEdgeLabelRows(ctx: CanvasRenderingContext2D, lines: readonly string[], slot: BadgeSlot, borderColor?: string) {
  const { w, h } = edgeLabelRowsSize(lines, slot);
  const rowH = slot.height - 2 * (slot.borderY + slot.padY);
  const box = borderColor
    ? { ...slot.box, top: { ...slot.box.top, color: borderColor }, right: { ...slot.box.right, color: borderColor }, bottom: { ...slot.box.bottom, color: borderColor }, left: { ...slot.box.left, color: borderColor } }
    : slot.box;
  paintBox(ctx, 0, 0, w, h, box);
  lines.forEach((t, i) => drawText(ctx, t, slot.text, slot.borderX + slot.padX, slot.borderY + slot.padY + i * rowH, rowH));
  return { w, h };
}

/** Size of that multi-row form. */
export function edgeLabelRowsSize(lines: readonly string[], slot: BadgeSlot) {
  const rowH = slot.height - 2 * (slot.borderY + slot.padY);
  const widest = lines.reduce((m, t) => Math.max(m, measureText(t, slot.text)), 0);
  return { w: widest + 2 * slot.padX + 2 * slot.borderX, h: Math.max(1, lines.length) * rowH + 2 * (slot.borderY + slot.padY) };
}

export function edgeLabelWidth(text: string, slot: BadgeSlot) {
  return measureText(text, slot.text) + 2 * slot.padX + 2 * slot.borderX;
}

/** What the screen-space name of a group needs: its own name's size on screen (as the group's label draws it now), the name, the summary and the style pieces. */
export type GroupNameInfo = {
  closed: boolean;
  title: string;
  summary: string;
  /** The title's font size (px) at scale 1, and the scale the group's own label draws it at for `wantScale`. */
  nominalPx: number;
  ownScale: number;
  /** Mean width of a character of the title at scale 1 (px). */
  charPx: number;
};

export function groupNameInfo(v: VNode, probe: StyleProbe, wantScale: number): GroupNameInfo | null {
  if ((v.kind !== "file" && v.kind !== "folder") || !v.header) return null;
  const kind = v.kind;
  const gs = probe.groupStyle(kind, v.groupStates ?? "");
  const h = gs.header;
  const d = v.flow.data as { title?: string; count?: number; collapsed?: boolean; centerLabel?: boolean; summary?: string; architectureLabel?: string };
  const title = d.title ?? "";
  if (!title) return null;
  const box = v.header;
  const nominalPx = nominalFontPx(h.title.style.font);
  const textW = measureText(title, h.title.style);
  const summary = countText(kind, d.count ?? 0, Boolean(d.collapsed), d.summary);
  let ownScale = 1;
  if (d.centerLabel) {
    ownScale = centerLabelScale(box, { titleW: textW, countW: measureText(summary, h.count), lineT: h.title.height, lineC: h.meta.height }, wantScale);
  } else if (wantScale > 1) {
    const fit = Math.min(((box.w - 2 * h.borderX) * 0.92) / Math.max(1, textW), (box.h * 0.9) / h.title.height);
    ownScale = Math.max(1, Math.min(wantScale, fit));
  }
  return { closed: Boolean(d.centerLabel), title, summary, nominalPx, ownScale, charPx: textW / Math.max(1, title.length) };
}

/**
 * The screen-space name as a texture painted 1:1 (screen px): the title at `px` in the group's own title style; an open group's is on its header's box style, a closed group's has the
 * summary line below (smaller) when `withSummary`. Returns the painted size; `maxW` shortens the title with an ellipsis.
 */
export function measureGroupName(v: VNode, probe: StyleProbe, info: GroupNameInfo, px: number, maxW: number, withSummary: boolean): { w: number; h: number; text: string; s: number } {
  const gs = probe.groupStyle(v.kind as "file" | "folder", v.groupStates ?? "");
  const h = gs.header;
  const s = px / info.nominalPx;
  const pad = info.closed ? 1 : 5;
  const text = fitLabelText(info.title, Math.max(1, (maxW - 2 * pad) / s), (t) => measureText(t, h.title.style));
  const tw = measureText(text, h.title.style) * s;
  const sumS = s * 0.82;
  const sw = withSummary ? Math.min(maxW - 2 * pad, measureText(info.summary, h.count) * sumS) : 0;
  const lineT = h.title.height * s, lineC = withSummary ? h.meta.height * sumS : 0;
  const w = Math.ceil(Math.max(tw, sw) + 2 * pad), hh = Math.ceil(lineT + (withSummary ? 2 * s + lineC : 0) + 2 * (info.closed ? 1 : 2));
  return { w, h: hh, text, s };
}

export function paintGroupName(ctx: CanvasRenderingContext2D, v: VNode, probe: StyleProbe, info: GroupNameInfo, m: { w: number; h: number; text: string; s: number }, withSummary: boolean, hover: boolean) {
  const gs = probe.groupStyle(v.kind as "file" | "folder", v.groupStates ?? "");
  const h = gs.header;
  if (!info.closed) paintBox(ctx, 0, 0, m.w, m.h, hover ? gs.headerHover : h.box);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, m.w, m.h);
  ctx.clip();
  ctx.translate(m.w / 2, info.closed ? 1 : 2);
  ctx.scale(m.s, m.s);
  drawText(ctx, m.text, h.title.style, 0, 0, h.title.height, "center");
  if (withSummary) {
    ctx.restore();
    ctx.save();
    const sumS = m.s * 0.82;
    ctx.translate(m.w / 2, 1 + h.title.height * m.s + 2 * m.s);
    ctx.scale(sumS, sumS);
    drawText(ctx, ellipsize(info.summary, h.count, (m.w - 2) / sumS), h.count, 0, 0, h.meta.height, "center");
  }
  ctx.restore();
}
