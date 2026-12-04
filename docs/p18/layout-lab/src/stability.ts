// P18-C2A stability: how much of the user's picture survives exploration, per candidate.
// Measures, for nodes present in both states, (a) pairwise ORDER PRESERVATION inside each container (cards in a file,
// file groups in a folder): the share of pairs whose row-major order is unchanged, and (b) the mean displacement of
// card centres (world px) — for collapse/expand, of cards in OTHER files only.
// Two modes: "recompute" (the candidate runs again in the new state) and "sticky" (orders computed once in the first
// state and reused; new items fall back to the product order).
import fs from "node:fs";
import path from "node:path";
import { WEIGHT_PRESETS, candidateOrders, groupState, layoutWith, makeCtx, prepareGraph, type CandidateConfig, type Orders } from "./lab";
import { canvasLayoutBoxes, type LayoutProfile } from "../../../../src/shared/canvasLayout";
import type { GraphPayload } from "../../../../src/shared/protocol";
import type { LayoutBox } from "../../../../src/shared/layoutTransition";
import { normalizePath } from "../../../../src/shared/semanticProjection";

const dir = process.env.GRAPHS ?? "graphs";
const load = (n: string) => { const d = JSON.parse(fs.readFileSync(path.join(dir, `${n}.json`), "utf8")) as { workspaceRoot: string; graph: GraphPayload }; return { root: d.workspaceRoot, graph: prepareGraph(d.graph) }; };
const P16: LayoutProfile = { aspect: 1.6, revision: 1 }, P10: LayoutProfile = { aspect: 1.0, revision: 1 };
const CANDS: Array<[string, CandidateConfig]> = [
  ["C0 baseline", { id: "baseline", weights: WEIGHT_PRESETS.uniform, iterations: 0, seed: 1, swap: false }],
  ["C2 barycenter+swap", { id: "barycenter", weights: WEIGHT_PRESETS.uniform, iterations: 4, seed: 1, swap: true }],
  ["C1 layered", { id: "layered", weights: WEIGHT_PRESETS.uniform, iterations: 1, seed: 1, swap: false }],
  ["C3 force", { id: "force", weights: WEIGHT_PRESETS.uniform, iterations: 3, seed: 1, swap: false }],
  ["C4 force degreeNorm", { id: "force", weights: WEIGHT_PRESETS.degreeNorm, iterations: 3, seed: 1, swap: false }],
  ["C5 hybrid balanced", { id: "hybrid", weights: WEIGHT_PRESETS.balanced, iterations: 4, seed: 1, swap: true }],
];

type State = { files: Set<string>; folders: Set<string>; profile: LayoutProfile };
function boxesFor(g: GraphPayload, root: string, cfg: CandidateConfig, st: State, sticky?: Orders) {
  const ctx = makeCtx(g, root);
  const orders = sticky ?? candidateOrders(ctx, cfg, st.profile, st.files, st.folders).orders;
  return { boxes: canvasLayoutBoxes(g, layoutWith(g, st.files, st.folders, root, st.profile, orders)), orders };
}

/** Share of same-container pairs whose row-major order (by row band, then x) is unchanged; mean centre displacement. */
function compare(a: Map<string, LayoutBox>, b: Map<string, LayoutBox>, include: (id: string, box: LayoutBox) => boolean) {
  const common = [...a.keys()].filter((id) => b.has(id) && include(id, a.get(id)!));
  const byParent = new Map<string, string[]>();
  for (const id of common) { const p = a.get(id)!.parent ?? "(top)"; if (b.get(id)!.parent !== a.get(id)!.parent) continue; (byParent.get(p) ?? byParent.set(p, []).get(p)!).push(id); }
  const rank = (m: Map<string, LayoutBox>, ids: string[]) => { const s = [...ids].sort((x, y) => Math.round(m.get(x)!.y / 40) - Math.round(m.get(y)!.y / 40) || m.get(x)!.x - m.get(y)!.x); return new Map(s.map((id, i) => [id, i])); };
  let pairs = 0, kept = 0;
  for (const ids of byParent.values()) {
    if (ids.length < 2) continue;
    const ra = rank(a, ids), rb = rank(b, ids);
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { pairs++; if (Math.sign(ra.get(ids[i])! - ra.get(ids[j])!) === Math.sign(rb.get(ids[i])! - rb.get(ids[j])!)) kept++; }
  }
  const disp = common.filter((id) => a.get(id)!.kind === "code").map((id) => { const x = a.get(id)!, y = b.get(id)!; return Math.hypot(x.x + x.w / 2 - (y.x + y.w / 2), x.y + x.h / 2 - (y.y + y.h / 2)); });
  return { pairs, orderKept: pairs ? +(kept / pairs).toFixed(3) : null, meanDisp: disp.length ? Math.round(disp.reduce((s, v) => s + v, 0) / disp.length) : 0, nodes: common.length };
}

const out: Record<string, unknown>[] = [];
const scenarios = [
  { name: "Symbol → File (level)", graph: "hono-context" },
  { name: "Symbol → File (level)", graph: "demo-d2" },
  { name: "collapse largest file", graph: "hono-context" },
  { name: "collapse largest file", graph: "synthetic-650" },
  { name: "resize aspect 1.6 → 1.0", graph: "hono-context" },
  { name: "resize aspect 1.6 → 1.0", graph: "demo-d2" },
  { name: "Depth 1 → 2 (graph grows)", graph: "demo-d1" },
];
for (const sc of scenarios) {
  for (const [label, cfg] of CANDS) {
    for (const mode of ["recompute", "sticky"] as const) {
      if (cfg.id === "baseline" && mode === "sticky") continue;
      const { graph, root } = load(sc.graph);
      const sym = groupState(graph, "symbol", root);
      const A: State = { files: sym.files, folders: sym.folders, profile: P16 };
      const a = boxesFor(graph, root, cfg, A);
      let b: Map<string, LayoutBox>; let include = (_id: string, _b: LayoutBox) => true;
      if (sc.name.startsWith("Symbol → File")) {
        const fl = groupState(graph, "file", root);
        b = boxesFor(graph, root, cfg, { files: fl.files, folders: fl.folders, profile: P16 }, mode === "sticky" ? a.orders : undefined).boxes;
        include = (_id, bx) => bx.kind === "fileGroup" || bx.kind === "folderGroup";
      } else if (sc.name.startsWith("collapse")) {
        const counts = new Map<string, number>(); for (const n of graph.nodes) if (n.kind !== "file" && !n.parentId) counts.set(normalizePath(n.file), (counts.get(normalizePath(n.file)) ?? 0) + 1);
        const largest = [...counts].sort((x, y) => y[1] - x[1])[0][0];
        b = boxesFor(graph, root, cfg, { files: new Set([largest]), folders: new Set(), profile: P16 }, mode === "sticky" ? a.orders : undefined).boxes;
        const fileOf = new Map(graph.nodes.map((n) => [n.id, normalizePath(n.file)]));
        include = (id) => fileOf.get(id) !== largest;
      } else if (sc.name.startsWith("resize")) {
        b = boxesFor(graph, root, cfg, { ...A, profile: P10 }, mode === "sticky" ? a.orders : undefined).boxes;
      } else {
        const g2 = load("demo-d2");
        const s2 = groupState(g2.graph, "symbol", g2.root);
        b = boxesFor(g2.graph, g2.root, cfg, { files: s2.files, folders: s2.folders, profile: P16 }, mode === "sticky" ? a.orders : undefined).boxes;
      }
      const r = { scenario: sc.name, graph: sc.graph, candidate: label, mode, ...compare(a.boxes, b, include) };
      out.push(r);
      console.log(`${sc.name.padEnd(26)} ${sc.graph.padEnd(14)} ${label.padEnd(22)} ${mode.padEnd(9)} order kept ${String(r.orderKept).padStart(5)}  mean disp ${String(r.meanDisp).padStart(5)} px  (${r.pairs} pairs)`);
    }
  }
}
fs.mkdirSync("raw", { recursive: true });
fs.writeFileSync("raw/stability.json", JSON.stringify(out, null, 1));
