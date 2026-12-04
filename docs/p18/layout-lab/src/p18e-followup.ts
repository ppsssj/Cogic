// P18-E follow-up of P18-D (docs/p18/p18e/P18D-VISUAL-FOLLOWUP.md §2): label search V0 (coarse, as shipped), V1 (fine
// scan fallback), V2 (nearest clear by arc length, px sibling slots) on the P18-D lab states.
import fs from "node:fs";
import path from "node:path";
import { prepareGraph, drawnRoutes, groupState, layoutWith, type Level } from "./lab";
import { canvasLayoutBoxes } from "../../../../src/shared/canvasLayout";
import { ObstacleIndex, routeBatch, type RouteEnds } from "../../../../src/shared/obstacleRoute";
import { ROUTING_CONFIG, routeObstaclesOf } from "../../../../src/shared/routeRefiner";
import { badgeSize, obstacleCounter, placeLabels, type LabelBox, type LabelSearch } from "../../../../src/shared/edgeLabel";
import { flatten, type Cmd } from "../../../../src/shared/pathGeometry";
import type { GraphPayload } from "../../../../src/shared/protocol";
const est = (id: string) => 90 + 6.5 * (id.replace(/:0$/, "").split(/[\/]/).pop() ?? "").length;
const over = (a: LabelBox, b: LabelBox) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const VARIANTS: Array<[string, LabelSearch]> = [["V0", "coarse"], ["V1", "fine"], ["V2", "nearest"]];
const rows: unknown[] = [];
const q = (v: number[], f: number) => { if (!v.length) return 0; const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(f * s.length))]; };
for (const name of process.argv.slice(2)) {
  const d = JSON.parse(fs.readFileSync(path.join("graphs", `${name}.json`), "utf8")) as { workspaceRoot: string; graph: GraphPayload };
  const g = prepareGraph(d.graph); const ids = new Set(g.nodes.map((n) => n.id)); const rowsOf = new Map<string, number>();
  for (const n of g.nodes) if (n.parentId && ids.has(n.parentId)) rowsOf.set(n.parentId, (rowsOf.get(n.parentId) ?? 0) + 1);
  for (const level of ["symbol", "file", "folder"] as Level[]) {
    const st = groupState(g, level, d.workspaceRoot);
    const boxes = canvasLayoutBoxes(g, layoutWith(g, st.files, st.folders, d.workspaceRoot, { aspect: 1.6, revision: 1 }));
    const drawn = drawnRoutes(g, boxes, st.files, st.folders, d.workspaceRoot);
    const obstacles = routeObstaclesOf(boxes, rowsOf, est); const index = new ObstacleIndex(obstacles);
    const blocked = obstacleCounter((b) => index.query(b).map((o) => ({ box: o.box, kind: o.kind })));
    const headers = obstacles.filter((o) => o.kind === "header").map((o) => o.box);
    const labelled = drawn.filter((r) => r.members.length >= 2);
    const pairKey = (r: { source: string; target: string }) => (r.source < r.target ? `${r.source}|${r.target}` : `${r.target}|${r.source}`);
    const sib = new Map<string, typeof labelled>(); for (const r of labelled) (sib.get(pairKey(r)) ?? sib.set(pairKey(r), []).get(pairKey(r))!).push(r);
    const slot = new Map<string, number>(); for (const l of sib.values()) l.sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : a.id < b.id ? -1 : 1)).forEach((r, i) => slot.set(r.id, i));
    const ends: RouteEnds[] = drawn.map((r) => ({ id: r.id, cmds: r.cmds, source: r.source, target: r.target, sameCard: r.source === r.target }));
    for (const routing of ["R0", "R3q"] as const) {
      const final = routing === "R0" ? new Map(ends.map((e) => [e.id, e.cmds as Cmd[]])) : routeBatch(ends, index, ROUTING_CONFIG.refined).final;
      const items = labelled.map((r) => ({ id: r.id, cmds: final.get(r.id)!, size: badgeSize(`${r.kind} ×${r.members.length}`), slot: slot.get(r.id), priority: r.members.length }));
      const res: Record<string, Record<string, number>> = {};
      for (const [vn, search] of VARIANTS) {
        const times: number[] = []; let placed = placeLabels(items, blocked, search);
        for (let k = 0; k < 5; k++) { const t0 = performance.now(); placed = placeLabels(items, blocked, search); times.push(performance.now() - t0); }
        const list = items.map((it) => { const p = placed.get(it.id)!; return { it, p, box: { x: p.x - it.size.w / 2, y: p.y - it.size.h / 2, w: it.size.w, h: it.size.h } }; });
        let nodeCollisions = 0, overlaps = 0, offPath = 0;
        for (const x of list) {
          if (blocked(x.box) > 0) nodeCollisions++;
          const pts = flatten(x.it.cmds as Cmd[], 4); let dmin = Infinity;
          for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k]; const vx = b.x - a.x, vy = b.y - a.y; const L = vx * vx + vy * vy || 1; const t = Math.max(0, Math.min(1, ((x.p.x - a.x) * vx + (x.p.y - a.y) * vy) / L)); dmin = Math.min(dmin, Math.hypot(a.x + t * vx - x.p.x, a.y + t * vy - x.p.y)); }
          if (dmin > 2) offPath++;
        }
        for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (over(list[i].box, list[j].box)) overlaps++;
        const taken: LabelBox[] = [...headers]; let hidden = 0;
        for (const x of [...list].sort((a, b) => b.it.priority - a.it.priority || (a.it.id < b.it.id ? -1 : 1))) { if (taken.some((t) => over(x.box, t))) hidden++; else taken.push(x.box); }
        // sibling dispersion: per pair with ≥ 2 badges, the mean distance between their centres
        const disp: number[] = [];
        for (const l of sib.values()) { if (l.length < 2) continue; const ps = l.map((r) => placed.get(r.id)!); let s = 0, n = 0; for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) { s += Math.hypot(ps[i].x - ps[j].x, ps[i].y - ps[j].y); n++; } disp.push(s / n); }
        res[vn] = { badges: list.length, nodeCollisions, overlaps, hidden, offPath, notClear: list.filter((x) => !x.p.clear).length, ms: +q(times, 0.5).toFixed(2), msMax: +Math.max(...times).toFixed(2), pairs: disp.length, dispMedian: Math.round(q(disp, 0.5)), dispP90: Math.round(q(disp, 0.9)) };
      }
      rows.push({ graph: name, level, routing, ...res });
      const f = (k: string) => `${res.V0[k]}/${res.V1[k]}/${res.V2[k]}`;
      console.log(`${name.padEnd(22)} ${level.padEnd(6)} ${routing.padEnd(3)} n ${res.V0.badges} | node ${f("nodeCollisions")} ovl ${f("overlaps")} hid ${f("hidden")} off ${f("offPath")} disp ${f("dispMedian")} ms ${f("ms")}`);
    }
  }
}
fs.mkdirSync("raw-p18e", { recursive: true }); fs.writeFileSync(`raw-p18e/followup-${process.env.TAG ?? "run"}.json`, JSON.stringify(rows, null, 1));
process.exit(0);
