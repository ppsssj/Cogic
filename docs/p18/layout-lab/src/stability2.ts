// P18-C2A2 stability of coordinate layouts. For each scenario (state A → state B [→ A]) and candidate:
//   recompute: the candidate runs again in the new state;
//   sticky:    desired centres in the new state = the previous state's final centres (new boxes: C0 centre shifted by
//              the mean offset of common boxes); then the same legalize/compose (no simulation, no re-layout).
// Measures on boxes present in both states: order kept (same-container row-major pairs), mean displacement of cards
// (groups when cards are hidden), displacement with the camera anchored on a selected node (the most connected box),
// sibling-group relative position kept (left/right and above/below relations), and round-trip return error.
import fs from "node:fs";
import path from "node:path";
import { prepareGraph } from "./lab";
import { c5lite, centersOf, compactDesired, compose, directForce, elkDesired, envOf, fcoseDesired, type Env, type Pt } from "./lab2";
import { WEIGHT_PRESETS, type Level } from "./lab";
import type { GraphPayload } from "../../../../src/shared/protocol";
import type { LayoutBox } from "../../../../src/shared/layoutTransition";
import type { LayoutProfile } from "../../../../src/shared/canvasLayout";

const load = (n: string) => { const d = JSON.parse(fs.readFileSync(path.join("graphs", `${n}.json`), "utf8")) as { workspaceRoot: string; graph: GraphPayload }; return { root: d.workspaceRoot, graph: prepareGraph(d.graph) }; };
const P16: LayoutProfile = { aspect: 1.6, revision: 1 }, P10: LayoutProfile = { aspect: 1.0, revision: 1 };

type Cand = { name: string; layout: (env: Env) => Promise<Map<string, LayoutBox>>; coords: boolean };
const CANDS: Cand[] = [
  { name: "C0 baseline", coords: false, layout: async (e) => e.boxes0 },
  { name: "C5-lite (orders, sticky)", coords: false, layout: async (e) => c5lite(e).boxes },
  { name: "C4-Direct uniform s1", coords: true, layout: async (e) => directForce(e, { weights: WEIGHT_PRESETS.uniform, iterations: 3, seed: 1 }).composed.boxes },
  { name: "C4-Direct+compact s1", coords: true, layout: async (e) => compose(e.tree, compactDesired(e.tree, directForce(e, { weights: WEIGHT_PRESETS.uniform, iterations: 3, seed: 1 }).desired)).boxes },
  { name: "C6 fCoSE s1", coords: true, layout: async (e) => compose(e.tree, (await fcoseDesired(e, 1, WEIGHT_PRESETS.uniform)).desired).boxes },
  { name: "C7 ELK RIGHT", coords: true, layout: async (e) => compose(e.tree, (await elkDesired(e)).desired).boxes },
];

function sticky(prev: Map<string, LayoutBox>, envPrev: Env, envNew: Env): Map<string, LayoutBox> {
  const pc = centersOf(prev), c0p = centersOf(envPrev.boxes0), c0n = centersOf(envNew.boxes0);
  const common = [...c0n.keys()].filter((id) => pc.has(id));
  const off = common.length ? { x: common.reduce((s, id) => s + pc.get(id)!.x - c0p.get(id)!.x, 0) / common.length, y: common.reduce((s, id) => s + pc.get(id)!.y - c0p.get(id)!.y, 0) / common.length } : { x: 0, y: 0 };
  const desired = new Map<string, Pt>();
  for (const [id, c] of c0n) desired.set(id, pc.get(id) ?? { x: c.x + off.x, y: c.y + off.y });
  // a group that changed size keeps its centre; its children keep their absolute centres
  return compose(envNew.tree, desired).boxes;
}

function compare(a: Map<string, LayoutBox>, b: Map<string, LayoutBox>, envB: Env) {
  const common = [...a.keys()].filter((id) => b.has(id) && b.get(id)!.parent === a.get(id)!.parent);
  // order kept
  const byParent = new Map<string, string[]>();
  for (const id of common) { const p = a.get(id)!.parent ?? "(top)"; (byParent.get(p) ?? byParent.set(p, []).get(p)!).push(id); }
  const rank = (m: Map<string, LayoutBox>, ids: string[]) => { const s = [...ids].sort((x, y) => Math.round(m.get(x)!.y / 40) - Math.round(m.get(y)!.y / 40) || m.get(x)!.x - m.get(y)!.x); return new Map(s.map((id, i) => [id, i])); };
  let pairs = 0, kept = 0, relPairs = 0, relKept = 0;
  for (const ids of byParent.values()) {
    if (ids.length < 2) continue;
    const ra = rank(a, ids), rb = rank(b, ids);
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      pairs++; if (Math.sign(ra.get(ids[i])! - ra.get(ids[j])!) === Math.sign(rb.get(ids[i])! - rb.get(ids[j])!)) kept++;
      const A1 = a.get(ids[i])!, A2 = a.get(ids[j])!, B1 = b.get(ids[i])!, B2 = b.get(ids[j])!;
      const side = (p: LayoutBox, q: LayoutBox) => [p.x + p.w <= q.x ? -1 : q.x + q.w <= p.x ? 1 : 0, p.y + p.h <= q.y ? -1 : q.y + q.h <= p.y ? 1 : 0].join();
      relPairs++; if (side(A1, A2) === side(B1, B2)) relKept++;
    }
  }
  const kind = common.some((id) => a.get(id)!.kind === "code") ? "code" : "fileGroup";
  const ids = common.filter((id) => a.get(id)!.kind === kind);
  const ca = centersOf(a), cb = centersOf(b);
  const disp = ids.map((id) => Math.hypot(ca.get(id)!.x - cb.get(id)!.x, ca.get(id)!.y - cb.get(id)!.y));
  // selected node = most connected visible box in both states; camera anchored on it
  const degree = new Map<string, number>();
  for (const p of envB.ctx.pairs) for (const v of [envB.vis(p.a), envB.vis(p.b)]) if (v) degree.set(v, (degree.get(v) ?? 0) + 1);
  const sel = [...ids].sort((x, y) => (degree.get(y) ?? 0) - (degree.get(x) ?? 0) || (x < y ? -1 : 1))[0];
  const sd = sel ? { x: cb.get(sel)!.x - ca.get(sel)!.x, y: cb.get(sel)!.y - ca.get(sel)!.y } : { x: 0, y: 0 };
  const anchored = ids.map((id) => Math.hypot(cb.get(id)!.x - ca.get(id)!.x - sd.x, cb.get(id)!.y - ca.get(id)!.y - sd.y));
  const avg = (v: number[]) => (v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : 0);
  return { orderKept: pairs ? +(kept / pairs).toFixed(3) : null, relativeKept: relPairs ? +(relKept / relPairs).toFixed(3) : null, meanDisp: avg(disp), anchoredDisp: avg(anchored), measuredOn: kind, nodes: ids.length };
}

type Scenario = { name: string; graph: string; a: (g: ReturnType<typeof load>) => Env; b: (g: ReturnType<typeof load>) => Env; roundTrip?: boolean };
const largestFile = (env: Env) => { const n = new Map<string, number>(); for (const [id, b] of env.boxes0) if (b.kind === "code" && b.parent) n.set(b.parent, (n.get(b.parent) ?? 0) + 1); return [...n].sort((x, y) => y[1] - x[1])[0][0]; };
function collapsedEnv(g: ReturnType<typeof load>, base: Env): Env {
  const fid = largestFile(base);
  const file = g.graph.nodes.find((n) => n.id === fid)?.file ?? fid.replace(/^file:/, "");
  const e = envOf(g.graph, g.root, "symbol", P16);
  // rebuild with one more collapsed file (the product's user collapse)
  const files = new Set([...e.files, file.replace(/\\/g, "/")]);
  return envFrom(g, "symbol", P16, files, e.folders);
}
import { canvasLayoutBoxes } from "../../../../src/shared/canvasLayout";
import { layoutWith, makeCtx } from "./lab";
import { treeOf, visibleOf } from "./lab2";
import { normalizePath } from "../../../../src/shared/semanticProjection";
function envFrom(g: ReturnType<typeof load>, level: Level, profile: LayoutProfile, files: Set<string>, folders: Set<string>): Env {
  const nf = new Set([...files].map((f) => normalizePath(f)));
  const boxes0 = canvasLayoutBoxes(g.graph, layoutWith(g.graph, nf, folders, g.root, profile));
  return { graph: g.graph, root: g.root, level, profile, files: nf, folders, ctx: makeCtx(g.graph, g.root), boxes0, tree: treeOf(boxes0), vis: visibleOf(g.graph, boxes0) };
}

const scenarios: Scenario[] = [];
for (const graph of ["demo-d2", "hono-context", "synthetic-650"]) {
  scenarios.push({ name: "Symbol → File → Symbol", graph, a: (g) => envOf(g.graph, g.root, "symbol", P16), b: (g) => envOf(g.graph, g.root, "file", P16), roundTrip: true });
  scenarios.push({ name: "Symbol → Folder", graph, a: (g) => envOf(g.graph, g.root, "symbol", P16), b: (g) => envOf(g.graph, g.root, "folder", P16) });
  scenarios.push({ name: "collapse largest file → expand", graph, a: (g) => envOf(g.graph, g.root, "symbol", P16), b: (g) => collapsedEnv(g, envOf(g.graph, g.root, "symbol", P16)), roundTrip: true });
  scenarios.push({ name: "resize aspect 1.6 → 1.0 (Re-layout)", graph, a: (g) => envOf(g.graph, g.root, "symbol", P16), b: (g) => envOf(g.graph, g.root, "symbol", P10) });
}

const out: unknown[] = [];
const main = async () => {
  for (const sc of scenarios) {
    const g = load(sc.graph);
    const A = sc.a(g), B = sc.b(g);
    for (const c of CANDS) {
      const la = await c.layout(A);
      const modes: Array<["recompute" | "sticky", () => Promise<Map<string, LayoutBox>>]> = [["recompute", () => c.layout(B)]];
      if (c.coords) modes.push(["sticky", async () => sticky(la, A, B)]);
      for (const [mode, f] of modes) {
        const t0 = performance.now(); const lb = await f(); const ms = Math.round(performance.now() - t0);
        const r: Record<string, unknown> = { scenario: sc.name, graph: sc.graph, candidate: c.name, mode, transitionMs: ms, ...compare(la, lb, B) };
        if (sc.roundTrip) {
          const back = mode === "recompute" ? await c.layout(A) : sticky(lb, B, A);
          r.roundTripDisp = compare(la, back, A).meanDisp;
        }
        out.push(r);
        console.log(`${sc.name.padEnd(36)} ${sc.graph.padEnd(14)} ${c.name.padEnd(26)} ${mode.padEnd(9)} order ${String(r.orderKept).padStart(5)} rel ${String(r.relativeKept).padStart(5)} disp ${String(r.meanDisp).padStart(5)} anchored ${String(r.anchoredDisp).padStart(5)} return ${String(r.roundTripDisp ?? "-").padStart(5)} (${r.measuredOn} ${r.nodes}) ${ms}ms`);
      }
    }
  }
  // depth growth: demo d1 → d2 (graph grows)
  const g1 = load("demo-d1"), g2 = load("demo-d2");
  const A = envOf(g1.graph, g1.root, "symbol", P16), B = envOf(g2.graph, g2.root, "symbol", P16);
  for (const c of CANDS) {
    const la = await c.layout(A);
    for (const [mode, lb] of [["recompute", await c.layout(B)], ...(c.coords ? [["sticky", sticky(la, A, B)]] : [])] as Array<[string, Map<string, LayoutBox>]>) {
      const r = { scenario: "Depth 1 → 2", graph: "demo", candidate: c.name, mode, ...compare(la, lb, B) };
      out.push(r);
      console.log(`${"Depth 1 → 2".padEnd(36)} ${"demo".padEnd(14)} ${c.name.padEnd(26)} ${mode.padEnd(9)} order ${String(r.orderKept).padStart(5)} rel ${String(r.relativeKept).padStart(5)} disp ${String(r.meanDisp).padStart(5)} anchored ${String(r.anchoredDisp).padStart(5)}`);
    }
  }
  fs.mkdirSync("raw2", { recursive: true });
  fs.writeFileSync("raw2/stability2.json", JSON.stringify(out, null, 1));
};
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
