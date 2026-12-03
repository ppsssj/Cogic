// P18-C2B: the product module (src/shared/relationOrder.ts) against the P18-C2A2 lab C5-lite (lab2.ts c5lite) at
// Symbol level: same orders → same boxes (after the local guard, before the global guard).
import fs from "node:fs";
import path from "node:path";
import { prepareGraph } from "./lab";
import { c5lite, envOf } from "./lab2";
import { computeRelationOrders, boxesFor, levelState } from "../../../../src/shared/relationOrder";
import { layoutHooksFor } from "../../../../src/shared/canvasLayout";
import type { GraphPayload } from "../../../../src/shared/protocol";

const PROFILE = { aspect: 1.6, revision: 1 };
for (const name of (process.argv[2] ?? "anchor-fixture,demo-d1,demo-d2,hono-context,query-client,synthetic-650").split(",")) {
  const d = JSON.parse(fs.readFileSync(path.join("graphs", `${name}.json`), "utf8")) as { workspaceRoot: string; graph: GraphPayload };
  const graph = prepareGraph(d.graph);
  const env = envOf(graph, d.workspaceRoot, "symbol", PROFILE);
  const lab = c5lite(env);
  const r = computeRelationOrders({ graph, root: d.workspaceRoot, profile: PROFILE, mode: "guarded", levels: ["symbol"], ignoreBudget: true });
  const prod = boxesFor(graph, levelState(graph, "symbol", d.workspaceRoot), d.workspaceRoot, PROFILE, layoutHooksFor(r.candidates!.c5lite));
  let diff = 0; const ex: string[] = [];
  for (const [id, a] of lab.boxes) { const b = prod.get(id); if (!b || a.x !== b.x || a.y !== b.y || a.w !== b.w || a.h !== b.h) { diff++; if (ex.length < 3) ex.push(id.slice(-60)); } }
  console.log(name, "boxes", lab.boxes.size, prod.size, "differ", diff, "rejected lab", lab.rejected.length, "prod", r.rejectedContainers, ex.join(" | "));
}
