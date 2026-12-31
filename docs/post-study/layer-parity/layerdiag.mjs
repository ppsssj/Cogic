// Diagnostic only (not product): same project, same wheel path, both renderers; logs the inputs of every layer decision of a build instrumented in C:\dev\cogic-diag.
import fs from "node:fs"; import path from "node:path";
import { openCogic, resourceGuard, sleep } from "file:///C:/dev/Cogic/e2e/screens/session.mjs";
const SRC = process.argv[2], ROOT = process.argv[3], OUT = process.argv[4], STEPS = Number(process.argv[5] ?? 18);
const runs = [["webgl", false], ["reactflow", false], ["webgl", true]];
const result = {};
for (const [renderer, ignore] of runs) {
  for (let t = 0; ; t++) { const g = await resourceGuard(); if (g.ok) break; if (t > 8) throw new Error("guard " + g.problems); await sleep(20000); }
  const name = renderer + (ignore ? "-ignoreRoom" : "");
  const s = await openCogic({ extensionPath: "C:/dev/cogic-diag", workspaceSrc: SRC, outDir: path.join(OUT, name), renderer, rootFile: ROOT, depth: "2" });
  if (ignore) await s.frame.evaluate(() => { window.__diagIgnoreRoom = true; });
  const rows = [];
  for (let i = 0; i <= STEPS; i++) {
    if (i > 0) await s.wheel(-120, { at: [0.5, 0.5] });
    const st = await s.state();
    const log = await s.frame.evaluate(() => { const l = window.__diagLog ?? []; return { n: l.length, last: l[l.length - 1] ?? null }; });
    const pane = await s.canvas.boundingBox();
    rows.push({ step: i, zoom: st.zoom, lod: st.lod, decisions: log.n, last: log.last, pane: [Math.round(pane.width), Math.round(pane.height)] });
    console.log(name, i, st.zoom, st.lod, "room", log.last?.measuredRoom, "vis", JSON.stringify(log.last?.visible), "pane", JSON.stringify(log.last?.pane));
  }
  result[name] = rows; await s.close(); await sleep(3000);
}
fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, "layerdiag.json"), JSON.stringify(result, null, 1));
const a = result.webgl, b = result.reactflow, c = result["webgl-ignoreRoom"];
console.log("step zoom | webgl | reactflow | webgl-ignoreRoom");
a.forEach((r, i) => console.log(i, r.zoom, "|", r.lod, "|", b[i].lod, "|", c[i].lod, r.lod !== b[i].lod ? "  <-- differs" : ""));
