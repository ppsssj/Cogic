// Hidden DOM templates with the real Cogic class names (P16). One layout read per variant gives exact
// theme colors, fonts, paddings, heights and handle positions; the WebGL renderer then sizes and paints
// every node from these numbers plus Canvas2D text measurement, without per-node DOM.
import { readBoxStyle, readTextStyle, type BoxStyle, type TextStyle } from "./css";

export type Rect = { x: number; y: number; w: number; h: number };
export type TextSlot = { style: TextStyle; top: number; height: number; left: number };
/** A handle box: left = xa*W + xb, top = ya*H + yb (W, H: the owner's border box). */
export type HandleBox = { xa: number; xb: number; ya: number; yb: number; w: number; h: number; box: BoxStyle };
/**
 * `hidden`: the design hides this badge (visibility: hidden, so the row keeps its height); WebGL then neither paints
 * it nor counts its width (P17-C).
 */
export type BadgeSlot = { box: BoxStyle; text: TextStyle; padX: number; borderX: number; padY: number; borderY: number; top: number; height: number; hidden: boolean };

export type CodeGeometry = {
  height: number;
  minWidth: number;
  maxWidth: number;
  padL: number;
  padR: number;
  borderL: number;
  borderR: number;
  topGap: number;
  badgeGap: number;
  title: { top: number; height: number; left: number };
  sub: { top: number; height: number };
  badges: Array<{ top: number; height: number }>;
  handles: Record<"in-control" | "out-control" | "in-dataflow" | "out-dataflow", HandleBox>;
  /** P17-C.1 symbol icon square (card coordinates), centred on the caption + name block; null: no icon */
  icon: { left: number; top: number; size: number } | null;
};

export type CodeStyle = {
  box: BoxStyle;
  accentBar: { left: number; right: number; top: number; height: number; color: string; opacity: number; radius: number };
  title: TextStyle;
  sub: TextStyle;
  kindBadge: BadgeSlot;
  errorBadge: BadgeSlot;
  warnBadge: BadgeSlot;
  /** P17-C.1: the caption parts (kind, separator, location) and the icon colour */
  caption: CaptionStyle;
  iconColor: string;
  /** connection points in this state (hidden at rest in the WebGL design) */
  handleBox: BoxStyle;
};

export type CaptionStyle = { kind: TextStyle; sep: TextStyle; loc: TextStyle };

export type ChildGeometry = {
  cardWidth: number;
  cardBottom: number;
  listTop: number; // separator line (border-top of cgChildList)
  listBorder: { color: string; width: number; left: number; right: number };
  header: { top: number; height: number; title: TextSlot; count: { box: BoxStyle; text: TextStyle; w: number; h: number; top: number; right: number } };
  firstTop: number;
  pitch: number;
  childH: number;
  childLeft: number;
  childRight: number; // distance from the card's right edge
  title: { top: number; height: number; left: number };
  sub: { top: number; height: number; left: number };
  padR: number;
  badgeGap: number;
  badge: { top: number; height: number };
  inHandle: HandleBox; // relative to the child box
  outHandle: HandleBox;
};

export type ChildStyle = {
  box: BoxStyle;
  title: TextStyle;
  sub: TextStyle;
  kindBadge: BadgeSlot;
  errorBadge: BadgeSlot;
  warnBadge: BadgeSlot;
  opacity: number;
  translateY: number;
  caption: CaptionStyle;
  handleBox: BoxStyle;
};

export type HeaderStyle = {
  box: BoxStyle;
  title: TextSlot;
  meta: { top: number; height: number; gap: number };
  path: TextStyle;
  count: TextStyle;
  padX: number;
  borderX: number;
  height: number;
  minWidth: number;
  /** max-width: min(maxFrac * W, maxPx). */
  maxFrac: number;
  maxPx: number;
  /** left = leftFrac*W + leftPx - widthFrac*headerW; top = -topFrac*headerH. */
  leftFrac: number;
  leftPx: number;
  widthFrac: number;
  topFrac: number;
  align: "center" | "left";
};

export type GroupStyle = {
  body: BoxStyle;
  dashed: boolean;
  header: HeaderStyle;
  headerHover: BoxStyle;
  handles: Record<string, HandleBox>;
};

export type BadgeStyle = { box: BoxStyle; hoverBox: BoxStyle; kind: TextStyle; text: TextStyle; focus: TextStyle; padX: number; borderX: number; height: number; opacity: number; kindHidden: boolean; focusHidden: boolean };

const T = 400; // template size for groups
const TH = 300;

function el(tag: string, className: string, parent?: HTMLElement, text?: string): HTMLElement {
  const e = document.createElement(tag);
  e.className = className;
  if (text !== undefined) e.textContent = text;
  parent?.appendChild(e);
  return e;
}

/** P17-G.1d: a diagnostic badge as the cards draw it: an icon square and the count (the box sets row heights). */
function diagBadge(parent: HTMLElement, className: string) {
  const b = el("div", className, parent);
  el("span", "cgDiagIcon", b);
  b.appendChild(document.createTextNode("1"));
  return b;
}

/** P17-C.1 caption parts inside a secondary line: kind, separator, location (WebGL-only template markup). */
function caption(line: HTMLElement, prefix: "cgNode" | "cgChild") {
  el("span", `${prefix}Kind`, line, "Mg");
  el("span", `${prefix}Sep`, line, " · ");
  el("span", `${prefix}Loc`, line, "Mg");
}

function captionStyle(line: Element, prefix: "cgNode" | "cgChild"): CaptionStyle {
  const part = (n: string) => readTextStyle(getComputedStyle(line.querySelector(`.${prefix}${n}`) as Element));
  return { kind: part("Kind"), sep: part("Sep"), loc: part("Loc") };
}

function rel(child: Element, owner: Element): Rect {
  const a = child.getBoundingClientRect();
  const b = owner.getBoundingClientRect();
  return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height };
}

function px(v: string) {
  return parseFloat(v) || 0;
}

/** The icon square: horizontal place and size from CSS; vertically centred on the caption + name block. */
function iconSlot(icon: HTMLElement, title: Element, sub: Element, node: Element): CodeGeometry["icon"] {
  const cs = getComputedStyle(icon);
  const r = rel(icon, node);
  if (cs.display === "none" || r.w <= 0) return null;
  const t = contentBox(title, node);
  const s = contentBox(sub, node);
  const top = Math.min(t.top, s.top);
  const bottom = Math.max(t.top + t.height, s.top + s.height);
  return { left: r.x, top: (top + bottom) / 2 - r.w / 2, size: r.w };
}

function contentBox(e: Element, owner: Element) {
  const r = rel(e, owner);
  const cs = getComputedStyle(e);
  return {
    top: r.y + px(cs.paddingTop) + px(cs.borderTopWidth),
    height: r.h - px(cs.paddingTop) - px(cs.paddingBottom) - px(cs.borderTopWidth) - px(cs.borderBottomWidth),
    left: r.x + px(cs.paddingLeft) + px(cs.borderLeftWidth),
  };
}

function handleBox(h: Element, owner: Element, xa: number, ya: number, W: number, H: number): HandleBox {
  const r = rel(h, owner);
  return { xa, xb: r.x - xa * W, ya, yb: r.y - ya * H, w: r.w, h: r.h, box: readBoxStyle(getComputedStyle(h)) };
}

function badgeSlot(e: Element, owner: Element): BadgeSlot {
  const cs = getComputedStyle(e);
  const r = rel(e, owner);
  return {
    box: readBoxStyle(cs),
    text: readTextStyle(cs),
    padX: px(cs.paddingLeft),
    borderX: px(cs.borderLeftWidth),
    padY: px(cs.paddingTop),
    borderY: px(cs.borderTopWidth),
    top: r.y,
    height: r.h,
    hidden: cs.display === "none" || cs.visibility === "hidden",
  };
}

function handles(owner: HTMLElement, extra: string, names: Array<[string, string]>) {
  for (const [pos, id] of names) {
    const h = el("div", `react-flow__handle react-flow__handle-${pos} cgHandle ${extra}`, owner);
    h.dataset.probeHandle = id;
  }
}

export class StyleProbe {
  private root: HTMLElement;
  private cache = new Map<string, unknown>();

  constructor(host: HTMLElement) {
    // cgDesign: the WebGL graph design (webgl.css) applies to the templates measured here, not to React Flow (P17-C).
    this.root = el("div", "cgProbeRoot cgDesign", host);
    this.root.setAttribute("aria-hidden", "true");
  }

  dispose() {
    this.root.remove();
    this.cache.clear();
  }

  /** Theme or CSS may have changed: measure everything again. */
  invalidate() {
    this.cache.clear();
  }

  private memo<V>(key: string, make: () => V): V {
    if (this.cache.has(key)) return this.cache.get(key) as V;
    const v = make();
    this.cache.set(key, v);
    return v;
  }

  private mount(node: HTMLElement) {
    this.root.appendChild(node);
    return () => node.remove();
  }

  private codeTemplate(tone: string, states: string, badgeSig: string) {
    const node = el("div", `cgNode ${tone} ${states}`);
    handles(node, "", [["left", "in-control"], ["right", "out-control"], ["top", "in-dataflow"], ["bottom", "out-dataflow"]]);
    const top = el("div", "cgNodeTop", node);
    el("div", "cgNodeTitle", top, "Mg");
    const badges = el("div", "cgNodeBadges", top);
    if (badgeSig.includes("e")) diagBadge(badges, "cgDiagBadge cgDiagBadge--error");
    if (badgeSig.includes("w")) diagBadge(badges, "cgDiagBadge cgDiagBadge--warning");
    if (badgeSig.includes("k")) el("div", "cgBadge", badges, "EXTERNAL");
    caption(el("div", "cgNodeSub", node), "cgNode");
    el("div", "cgNodeIcon", node);
    return node;
  }

  codeGeometry(badgeSig: string): CodeGeometry {
    return this.memo(`cg|${badgeSig}`, () => {
      const node = this.codeTemplate("cgNode--function", "", badgeSig);
      const unmount = this.mount(node);
      const cs = getComputedStyle(node);
      const r = node.getBoundingClientRect();
      const W = r.width;
      const H = r.height;
      const q = (s: string) => node.querySelector(s) as HTMLElement;
      const hb = (id: string, xa: number, ya: number) => handleBox(q(`[data-probe-handle="${id}"]`), node, xa, ya, W, H);
      const g: CodeGeometry = {
        height: H,
        minWidth: px(cs.minWidth),
        maxWidth: px(cs.maxWidth),
        padL: px(cs.paddingLeft),
        padR: px(cs.paddingRight),
        borderL: px(cs.borderLeftWidth),
        borderR: px(cs.borderRightWidth),
        topGap: px(getComputedStyle(q(".cgNodeTop")).columnGap),
        badgeGap: px(getComputedStyle(q(".cgNodeBadges")).columnGap),
        title: contentBox(q(".cgNodeTitle"), node),
        sub: contentBox(q(".cgNodeSub"), node),
        badges: [...node.querySelectorAll(".cgNodeBadges > *")].map((b) => {
          const br = rel(b, node);
          return { top: br.y, height: br.h };
        }),
        handles: {
          "in-control": hb("in-control", 0, 0.5),
          "out-control": hb("out-control", 1, 0.5),
          "in-dataflow": hb("in-dataflow", 0.5, 0),
          "out-dataflow": hb("out-dataflow", 0.5, 1),
        },
        icon: iconSlot(q(".cgNodeIcon"), q(".cgNodeTitle"), q(".cgNodeSub"), node),
      };
      unmount();
      return g;
    });
  }

  codeStyle(tone: string, states: string): CodeStyle {
    return this.memo(`cs|${tone}|${states}`, () => {
      const node = this.codeTemplate(tone, states, "kew");
      const unmount = this.mount(node);
      const cs = getComputedStyle(node);
      const before = getComputedStyle(node, "::before");
      const q = (s: string) => node.querySelector(s) as HTMLElement;
      const s: CodeStyle = {
        box: readBoxStyle(cs),
        accentBar: {
          left: px(before.left),
          right: px(before.right),
          top: px(before.top),
          height: px(before.height),
          color: before.backgroundColor,
          opacity: parseFloat(before.opacity) || 1,
          radius: px(before.borderTopLeftRadius),
        },
        title: readTextStyle(getComputedStyle(q(".cgNodeTitle"))),
        sub: readTextStyle(getComputedStyle(q(".cgNodeSub"))),
        kindBadge: badgeSlot(q(".cgBadge"), node),
        errorBadge: badgeSlot(q(".cgDiagBadge--error"), node),
        warnBadge: badgeSlot(q(".cgDiagBadge--warning"), node),
        caption: captionStyle(q(".cgNodeSub"), "cgNode"),
        iconColor: getComputedStyle(q(".cgNodeIcon")).color,
        handleBox: readBoxStyle(getComputedStyle(q(".cgHandle"))),
      };
      unmount();
      return s;
    });
  }

  private cardTemplate(tone: string, states: string, childClasses: string[]) {
    const n = childClasses.length;
    const node = el("div", `cgNode ${tone} ${states}`);
    node.style.width = "272px";
    const top = el("div", "cgNodeTop", node);
    el("div", "cgNodeTitle", top, "Mg");
    el("div", "cgNodeBadges", top);
    caption(el("div", "cgNodeSub", node), "cgNode");
    el("div", "cgNodeIcon", node);
    const list = el("div", "cgChildList", node);
    const header = el("div", "cgChildListHeader", list);
    el("span", "cgChildListTitle", header, "Nested");
    el("span", "cgChildListCount", header, String(n));
    for (const cls of childClasses) {
      const child = el("div", `cgChildNode ${cls}`, list);
      handles(child, "cgHandle--child", [["left", "in-child"], ["right", "out-child"]]);
      const ct = el("div", "cgChildTop", child);
      el("div", "cgChildTitle", ct, "Mg");
      const wrap = el("div", "cgChildBadgeWrap", ct);
      diagBadge(wrap, "cgChildDiagBadge cgChildDiagBadge--error");
      diagBadge(wrap, "cgChildDiagBadge cgChildDiagBadge--warning");
      el("div", "cgChildBadge", wrap, "METHOD");
      caption(el("div", "cgChildSub", child), "cgChild");
    }
    return node;
  }

  childGeometry(): ChildGeometry {
    return this.memo("chg", () => {
      const node = this.cardTemplate("cgNode--class", "", ["", ""]);
      const unmount = this.mount(node);
      const W = node.getBoundingClientRect().width;
      const list = node.querySelector(".cgChildList") as HTMLElement;
      const listCs = getComputedStyle(list);
      const lr = rel(list, node);
      const header = node.querySelector(".cgChildListHeader") as HTMLElement;
      const hr = rel(header, node);
      const ht = node.querySelector(".cgChildListTitle") as HTMLElement;
      const hc = node.querySelector(".cgChildListCount") as HTMLElement;
      const hcr = rel(hc, node);
      const children = [...node.querySelectorAll(".cgChildNode")] as HTMLElement[];
      const c0 = rel(children[0], node);
      const c1 = rel(children[1], node);
      const child = children[0];
      const childW = c0.w;
      const childH = c0.h;
      const cq = (s: string) => child.querySelector(s) as HTMLElement;
      const inner = (e: Element) => {
        const r = rel(e, child);
        const cs = getComputedStyle(e);
        return { top: r.y + px(cs.paddingTop), height: r.h - px(cs.paddingTop) - px(cs.paddingBottom), left: r.x };
      };
      const badge = rel(cq(".cgChildBadge"), child);
      const g: ChildGeometry = {
        cardWidth: W,
        cardBottom: node.getBoundingClientRect().height - c1.y - c1.h,
        listTop: lr.y,
        listBorder: { color: listCs.borderTopColor, width: px(listCs.borderTopWidth), left: lr.x, right: W - lr.x - lr.w },
        header: {
          top: hr.y,
          height: hr.h,
          title: { style: readTextStyle(getComputedStyle(ht)), ...contentBox(ht, node) },
          count: {
            box: readBoxStyle(getComputedStyle(hc)),
            text: readTextStyle(getComputedStyle(hc)),
            w: hcr.w,
            h: hcr.h,
            top: hcr.y,
            right: W - hcr.x - hcr.w,
          },
        },
        firstTop: c0.y,
        pitch: c1.y - c0.y,
        childH,
        childLeft: c0.x,
        childRight: W - c0.x - c0.w,
        title: inner(cq(".cgChildTitle")),
        sub: inner(cq(".cgChildSub")),
        padR: px(getComputedStyle(child).paddingRight),
        badgeGap: px(getComputedStyle(cq(".cgChildBadgeWrap")).columnGap),
        badge: { top: badge.y, height: badge.h },
        inHandle: handleBox(cq('[data-probe-handle="in-child"]'), child, 0, 0.5, childW, childH),
        outHandle: handleBox(cq('[data-probe-handle="out-child"]'), child, 1, 0.5, childW, childH),
      };
      unmount();
      return g;
    });
  }

  childStyle(tone: string, childStates: string): ChildStyle {
    return this.memo(`chs|${tone}|${childStates}`, () => {
      const node = this.cardTemplate(tone, "", [childStates]);
      const unmount = this.mount(node);
      const child = node.querySelector(".cgChildNode") as HTMLElement;
      const cs = getComputedStyle(child);
      const q = (s: string) => child.querySelector(s) as HTMLElement;
      const matrix = new DOMMatrixReadOnly(cs.transform === "none" ? undefined : cs.transform);
      const s: ChildStyle = {
        box: readBoxStyle(cs),
        title: readTextStyle(getComputedStyle(q(".cgChildTitle"))),
        sub: readTextStyle(getComputedStyle(q(".cgChildSub"))),
        kindBadge: badgeSlot(q(".cgChildBadge"), child),
        errorBadge: badgeSlot(q(".cgChildDiagBadge--error"), child),
        warnBadge: badgeSlot(q(".cgChildDiagBadge--warning"), child),
        opacity: parseFloat(cs.opacity) || 1,
        translateY: matrix.m42,
        caption: captionStyle(q(".cgChildSub"), "cgChild"),
        handleBox: readBoxStyle(getComputedStyle(q(".cgHandle--child"))),
      };
      unmount();
      return s;
    });
  }

  private groupTemplate(kind: "file" | "folder", states: string) {
    const p = kind === "file" ? "cgGroup" : "cgFolder";
    const node = el("div", `${p} ${states}`);
    node.style.width = `${T}px`;
    node.style.height = `${TH}px`;
    const extra = kind === "file" ? "cgHandle--group" : "cgHandle--folder";
    handles(node, extra, [["left", "in-control"], ["right", "out-control"], ["top", "in-dataflow"], ["bottom", "out-dataflow"]]);
    if (kind === "file") {
      el("div", "react-flow__handle react-flow__handle-bottom cgHandle cgHandle--module", node).dataset.probeHandle = "out-module";
      el("div", "react-flow__handle react-flow__handle-bottom cgHandle cgHandle--module cgHandle--moduleDataflow", node).dataset.probeHandle = "out-module-dataflow";
    }
    const header = el("button", `${p}Header`, node);
    el("div", `${p}Title`, header, "Mg");
    const meta = el("div", `${p}Meta`, header);
    el("span", `${p}Path`, meta, "Mg");
    el("span", `${p}Count`, meta, "1");
    return node;
  }

  groupStyle(kind: "file" | "folder", states: string): GroupStyle {
    return this.memo(`gs|${kind}|${states}`, () => {
      const p = kind === "file" ? "cgGroup" : "cgFolder";
      const node = this.groupTemplate(kind, states);
      const unmount = this.mount(node);
      const q = (s: string) => node.querySelector(s) as HTMLElement;
      const cs = getComputedStyle(node);
      const header = q(`.${p}Header`);
      const hcs = getComputedStyle(header);
      const hr = rel(header, node);
      const title = q(`.${p}Title`);
      const meta = q(`.${p}Meta`);
      const mr = rel(meta, node);
      // The header's width cap, as laid out (P17-C): a very long title fills the header to its max-width, read as
      // the border-box width at two template widths (percentage cap at 100 px, pixel cap at 4000 px). Parsing the
      // computed max-width failed for `min(f%, Npx)` (an unparsed string, read as 0).
      const titleText = title.textContent;
      title.textContent = "M".repeat(400);
      const maxAt = (w: number) => {
        node.style.width = `${w}px`;
        return header.getBoundingClientRect().width;
      };
      const big = maxAt(4000);
      const small = maxAt(100);
      title.textContent = titleText;
      // Where the header sits: measured at two widths. If it moves with the width it is centred (left 50%,
      // translate -50%); otherwise it is anchored at a fixed offset from the left edge (P17-C design).
      node.style.width = `${T * 2}px`;
      const xWide = rel(header, node).x;
      node.style.width = `${T}px`;
      const centred = Math.abs(xWide - hr.x) > 1;
      header.classList.add("cgProbeHover");
      const headerHover = readBoxStyle(getComputedStyle(header));
      header.classList.remove("cgProbeHover");
      const hb = (id: string, xa: number, ya: number) => handleBox(q(`[data-probe-handle="${id}"]`), node, xa, ya, T, TH);
      const handleMap: Record<string, HandleBox> = {
        "in-control": hb("in-control", 0, 0.5),
        "out-control": hb("out-control", 1, 0.5),
        "in-dataflow": hb("in-dataflow", 0.5, 0),
        "out-dataflow": hb("out-dataflow", 0.5, 1),
      };
      if (kind === "file") {
        handleMap["out-module"] = hb("out-module", 0.5, 0);
        handleMap["out-module-dataflow"] = hb("out-module-dataflow", 0.5, 0);
      }
      const align = hcs.alignItems === "center" ? "center" : "left";
      const g: GroupStyle = {
        body: readBoxStyle(cs),
        dashed: cs.borderTopStyle === "dashed",
        header: {
          box: readBoxStyle(hcs),
          title: { style: readTextStyle(getComputedStyle(title)), ...contentBox(title, header) },
          meta: { top: mr.y - hr.y, height: mr.h, gap: px(getComputedStyle(meta).columnGap) },
          path: readTextStyle(getComputedStyle(q(`.${p}Path`))),
          count: readTextStyle(getComputedStyle(q(`.${p}Count`))),
          padX: px(hcs.paddingLeft),
          borderX: px(hcs.borderLeftWidth),
          height: hr.h,
          minWidth: px(hcs.minWidth),
          maxFrac: small / 100,
          maxPx: big,
          leftFrac: centred ? 0.5 : 0,
          leftPx: centred ? 0 : hr.x,
          widthFrac: centred ? 0.5 : 0,
          topFrac: -hr.y / hr.h,
          align,
        },
        headerHover,
        handles: handleMap,
      };
      unmount();
      return g;
    });
  }

  badgeStyle(kind: string, states: string): BadgeStyle {
    return this.memo(`bs|${kind}|${states}`, () => {
      const lowDetail = states.includes("lowDetail");
      const wrap = el("div", lowDetail ? "canvasFlow--lowDetailEdges" : "");
      const b = el("button", `cgAggregateBadge cgAggregateBadge--${kind} ${states.replace("lowDetail", "")}`, wrap);
      const k = el("span", "cgAggregateBadgeKind", b, `${kind} `);
      b.appendChild(document.createTextNode("×2"));
      const f = el("span", "cgAggregateBadgeFocus", b, " · 1 in focus");
      const unmount = this.mount(wrap);
      const cs = getComputedStyle(b);
      b.classList.add("cgProbeHover");
      const hoverBox = readBoxStyle(getComputedStyle(b));
      b.classList.remove("cgProbeHover");
      const s: BadgeStyle = {
        box: readBoxStyle(cs),
        hoverBox,
        kind: readTextStyle(getComputedStyle(k)),
        text: readTextStyle(cs),
        focus: readTextStyle(getComputedStyle(f)),
        padX: px(cs.paddingLeft),
        borderX: px(cs.borderLeftWidth),
        height: b.getBoundingClientRect().height,
        opacity: parseFloat(cs.opacity) || 1,
        kindHidden: getComputedStyle(k).display === "none",
        focusHidden: getComputedStyle(f).display === "none",
      };
      unmount();
      return s;
    });
  }

  edgeLabelStyle(): BadgeSlot {
    return this.memo("el", () => {
      const wrap = el("div", "");
      // .cgEdgeLabel is absolutely positioned. In React Flow its containing block is the full-size label layer;
      // a zero-width probe wrapper made the sample wrap onto three lines, and every WebGL label three lines tall.
      wrap.style.width = "4096px";
      const b = el("div", "cgEdgeLabel", wrap, "a <- 1");
      const unmount = this.mount(wrap);
      const s = badgeSlot(b, wrap);
      unmount();
      return s;
    });
  }

  /** The default edge stroke from `.react-flow__edge-path`. */
  edgeStroke(): { color: string; width: number } {
    return this.memo("es", () => {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.setAttribute("class", "react-flow__edge");
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("class", "react-flow__edge-path");
      g.appendChild(path);
      svg.appendChild(g);
      this.root.appendChild(svg);
      const cs = getComputedStyle(path);
      const s = { color: cs.stroke, width: px(cs.strokeWidth) || 1 };
      svg.remove();
      return s;
    });
  }
}
