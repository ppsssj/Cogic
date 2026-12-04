// P18-D: aggregate badge placement, P0 (route function's label point, canonical even under refined) vs P1 (on the drawn
// route, src/shared/edgeLabel.ts). raw-p18d/PREREGISTRATION.md.
import fs from "node:fs";
import path from "node:path";
import { prepareGraph, drawnRoutes, groupState, layoutWith, type Level } from "./lab";
import { canvasLayoutBoxes } from "../../../../src/shared/canvasLayout";
import { ObstacleIndex, routeBatch, type RouteEnds } from "../../../../src/shared/obstacleRoute";
import { ROUTING_CONFIG, routeObstaclesOf } from "../../../../src/shared/routeRefiner";
import { badgeSize, labelPointOnPath, obstacleCounter, placeLabels, type LabelBox } from "../../../../src/shared/edgeLabel";
import { flatten, type Cmd } from "../../../../src/shared/pathGeometry";
import type { GraphPayload } from "../../../../src/shared/protocol";
const est = (id: string) => 90 + 6.5 * (id.replace(/:0$/, "").split(/[\\/]/).pop() ?? "").length;
const rows: unknown[] = [];
const over = (a: LabelBox, b: LabelBox) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
for (const name of process.argv.slice(2)) {
  const d = JSON.parse(fs.readFileSync(path.join("graphs", `${name}.json`), "utf8")) as { workspaceRoot: string; graph: GraphPayload };
  const g = prepareGraph(d.graph); const ids = new Set(g.nodes.map((n) => n.id)); const rowsOf = new Map<string, number>();
  for (const n of g.nodes) if (n.parentId && ids.has(n.parentId)) rowsOf.set(n.parentId, (rowsOf.get(n.parentId) ?? 0) + 1);
  for (const level of ["symbol", "file", "folder"] as Level[]) {
    const st = groupState(g, level, d.workspaceRoot);
    const boxes = canvasLayoutBoxes(g, layoutWith(g, st.files, st.folders, d.workspaceRoot, { aspect: 1.6, revision: 1 }));
    const drawn = drawnRoutes(g, boxes, st.files, st.folders, d.workspaceRoot);
    const obstacles = routeObstaclesOf(boxes, rowsOf, est); const index = new ObstacleIndex(obstacles);
    const hasChild = new Set<string>(); for (const b of boxes.values()) if (b.parent) hasChild.add(b.parent);
    const blocked = obstacleCounter((b) => index.query(b).map((o) => ({ box: o.box, kind: o.kind })));
    const headers = obstacles.filter((o) => o.kind === "header").map((o) => o.box);
    const labelled = drawn.filter((r) => r.members.length >= 2);
    // slots: labelled siblings between the same unordered node pair, by kind then id
    const pairKey = (r: { source: string; target: string }) => (r.source < r.target ? `${r.source}|${r.target}` : `${r.target}|${r.source}`);
    const sib = new Map<string, typeof labelled>(); for (const r of labelled) (sib.get(pairKey(r)) ?? sib.set(pairKey(r), []).get(pairKey(r))!).push(r);
    const slot = new Map<string, number>(); for (const l of sib.values()) l.sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : a.id < b.id ? -1 : 1)).forEach((r, i) => slot.set(r.id, i));
    const ends: RouteEnds[] = drawn.map((r) => ({ id: r.id, cmds: r.cmds, source: r.source, target: r.target, sameCard: r.source === r.target }));
    for (const routing of ["R0", "R3q"] as const) {
      const final = routing === "R0" ? new Map(ends.map((e) => [e.id, e.cmds as Cmd[]])) : routeBatch(ends, index, ROUTING_CONFIG.refined).final;
      const res: Record<string, Record<string, number>> = {};
      for (const policy of ["P0", "P1", "P2"] as const) {
        const t0 = performance.now();
        // P2 as shipped (shared placeLabels, grid of placed boxes); the lab loop below only reads its result
        const shipped = policy === "P2" ? placeLabels(labelled.map((r) => ({ id: r.id, cmds: final.get(r.id)!, size: badgeSize(`${r.kind} ×${r.members.length}`), slot: slot.get(r.id), priority: r.members.length })), blocked) : null;
        // P2 (post-hoc, PREREGISTRATION addendum): one pass per state in a fixed order (count desc, then id); a candidate
        // also counts the badges already placed as obstacles
        const order = policy === "P2" ? [...labelled].sort((a, b) => b.members.length - a.members.length || (a.id < b.id ? -1 : 1)) : labelled;
        const kept: LabelBox[] = [];
        const placed = order.map((r) => {
          const text = `${r.kind} ×${r.members.length}`; const size = badgeSize(text);
          const blocked2 = policy === "P2" ? (b: LabelBox) => blocked(b) + kept.filter((k) => over(b, k)).length : blocked;
          const p = policy === "P0" ? { x: r.labelX!, y: r.labelY!, clear: true } : shipped ? shipped.get(r.id)! : labelPointOnPath(final.get(r.id)!, size, { slot: slot.get(r.id), blocked: blocked2 });
          const box = { x: p.x - size.w / 2, y: p.y - size.h / 2, w: size.w, h: size.h };
          kept.push(box);
          return { r, box, p, count: r.members.length };
        });
        const ms = performance.now() - t0;
        let nodeCollisions = 0, overlaps = 0, offPath = 0, maxDist = 0;
        for (const q of placed) {
          if (blocked(q.box) > 0) nodeCollisions++;
          const pts = flatten(final.get(q.r.id)!, 4); let dmin = Infinity;
          for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k]; const vx = b.x - a.x, vy = b.y - a.y; const L = vx * vx + vy * vy || 1; const t = Math.max(0, Math.min(1, ((q.p.x - a.x) * vx + (q.p.y - a.y) * vy) / L)); dmin = Math.min(dmin, Math.hypot(a.x + t * vx - q.p.x, a.y + t * vy - q.p.y)); }
          if (dmin > 2) offPath++; maxDist = Math.max(maxDist, dmin);
        }
        for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) if (over(placed[i].box, placed[j].box)) overlaps++;
        // declutter (both renderers' rule): by count desc; hidden if it covers a header or a kept badge
        const taken: LabelBox[] = [...headers]; let hidden = 0;
        for (const q of [...placed].sort((a, b) => b.count - a.count || (a.r.id < b.r.id ? -1 : 1))) { if (taken.some((t) => over(q.box, t))) hidden++; else taken.push(q.box); }
        res[policy] = { badges: placed.length, members: placed.reduce((s, q) => s + q.count, 0), nodeCollisions, overlaps, hidden, offPath, maxDist: +maxDist.toFixed(1), notClear: placed.filter((q) => !q.p.clear).length, ms: +ms.toFixed(2) };
      }
      const row = { graph: name, level, routing, ...Object.fromEntries(Object.entries(res).flatMap(([k, v]) => Object.entries(v).map(([m, x]) => [`${k}.${m}`, x]))) };
      rows.push(row);
      console.log(`${name.padEnd(22)} ${level.padEnd(6)} ${routing.padEnd(3)} badges ${res.P0.badges} | node ${res.P0.nodeCollisions}/${res.P1.nodeCollisions}/${res.P2.nodeCollisions} overlaps ${res.P0.overlaps}/${res.P1.overlaps}/${res.P2.overlaps} hidden ${res.P0.hidden}/${res.P1.hidden}/${res.P2.hidden} offPath ${res.P0.offPath}/${res.P1.offPath}/${res.P2.offPath} ms P2 ${res.P2.ms}`);
    }
  }
}
fs.mkdirSync("raw-p18d", { recursive: true }); fs.writeFileSync(`raw-p18d/badges-${process.env.TAG ?? "run"}.json`, JSON.stringify(rows, null, 1));
process.exit(0);
