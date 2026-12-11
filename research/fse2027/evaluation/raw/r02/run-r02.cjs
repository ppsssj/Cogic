// R02 harness (protocol: ../../R02_PROTOCOL.md). Real Node execution -> parsed Error.stack frames -> v0.2.0 mapRuntimeFrame/buildRuntimeObservation/projectObservation.
// NOT a VS Code DAP session. Run: EVAL_OUT=... EVAL_NODE_MODULES=... node run-r02.cjs <outdir>
const fs = require("fs"), path = require("path"), cp = require("child_process");
const C = require("../common.cjs");
const RO = C.load("runtime/runtimeObservation.js"), OP = C.load("graphDebugger/observationProjection.js"), CP = C.load("graphDebugger/callPathAnalysis.js");
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const fixture = path.join(__dirname, "fixture"), appFile = path.join(fixture, "src", "app.js");
function execute() { return JSON.parse(cp.execFileSync(process.execPath, [path.join(fixture, "driver.js")], { encoding: "utf8" })); }
let fid = 0;
function parseStack(stack) {
  const frames = [];
  for (const raw of stack.split("\n").slice(1)) {
    const t = raw.trim(); if (!t.startsWith("at ")) continue;
    const body = t.slice(3);
    let m = body.match(/^(?:(async) )?(.*?) \((.*):(\d+):(\d+)\)$/) || body.match(/^(?:(async) )?()(.*):(\d+):(\d+)$/);
    const frame = { id: ++fid, name: m ? (m[2] || "<anonymous>") : body, stackIndex: frames.length, line: 0, column: 0 };
    if (m && /^file:/.test(m[3])) { frame.filePath = m[3]; frame.line = Number(m[4]) - 1; frame.column = Number(m[5]) - 1; }
    frames.push({ ...frame, _raw: t });
  }
  return frames;
}
const snapshotOf = (tag, frames) => ({ sessionId: "r02", threadId: 1, observedAt: "2026-12-11T00:00:00.000Z", frames: frames.map(({ _raw, ...f }) => f), requestedFrameLimit: 50, truncated: false, tag });
const nameOf = (graph) => { const m = new Map(graph.nodes.map(n => [n.id, n.name])); return (id) => m.get(id) ?? id; };
(async () => {
  const report = { node: process.version, reps: [], cases: [], synthetic: [], notes: [] };
  const { res } = await C.analyze(fixture, appFile, 1);
  const graph = res.graph; fs.writeFileSync(path.join(out, "r02-graph.json"), JSON.stringify(graph, null, 1));
  const nm = nameOf(graph);
  const idOf = (name) => { const c = graph.nodes.filter(n => n.name === name && n.kind !== "external" && /app\.js$/.test(n.file)); return c.length === 1 ? c[0].id : null; };
  report.nodes = graph.nodes.map(n => ({ id: n.id, kind: n.kind, name: n.name, file: path.basename(n.file) }));
  report.edges = graph.edges.map(e => ({ id: e.id, kind: e.kind, from: nm(e.source), to: nm(e.target), label: e.label }));
  const reps = [];
  for (let rep = 0; rep < 3; rep++) {
    const samples = execute();
    const snaps = samples.map(s => ({ tag: s.tag, snapshot: snapshotOf(s.tag, parseStack(s.stack)), raw: parseStack(s.stack).map(f => f._raw) }));
    const withObs = snaps.map(s => ({ ...s, observation: RO.buildRuntimeObservation(s.snapshot, graph) }));
    const proj = (startName, endName) => {
      const s = idOf(startName), e = idOf(endName);
      const r = CP.analyzeCallPaths(graph, s, e, 1);
      const scoped = r.ok ? r.analysis.edges : [];
      const view = { snapshots: withObs.map(o => ({ snapshot: o.snapshot, observation: o.observation })) };
      const p = OP.projectObservation(graph, scoped, view);
      const edgeName = (id) => { const ed = graph.edges.find(x => x.id === id); return ed ? `${nm(ed.source)}->${nm(ed.target)}` : id; };
      return { start: startName, end: endName, ok: r.ok, scopedEdges: scoped.map(e => `${nm(e.source)}->${nm(e.target)}`).sort(), observed: [...p.observed].map(edgeName).sort(), staticOnly: p.staticOnly.map(edgeName).sort(), uncertain: [...p.uncertain].map(edgeName).sort(), runtimeOnlyOverlay: p.overlay.map(e => `${nm(e.source)}->${nm(e.target)}`).sort(), unresolved: p.unresolved, mappedNodes: p.nodes.map(nm).sort(), edgeIdsInClasses: { observed: [...p.observed], staticOnly: p.staticOnly, uncertain: [...p.uncertain] }, scopedIds: scoped.map(e => e.id) };
    };
    const scen = { SA: proj("entry", "left"), SB: proj("entry", "dead"), SC: proj("entry", "right"), SD: proj("entry", "direct"), SE: proj("entry", "cb"), SF: proj("entry", "asyncLeaf") };
    const same = (() => { const r = CP.analyzeCallPaths(graph, idOf("entry"), idOf("entry"), 1); return { ok: r.ok, edgeIds: r.ok ? r.analysis.edgeIds : null, reachable: r.ok ? r.analysis.reachable : null }; })();
    reps.push({ scen, same, snaps: withObs.map(o => ({ tag: o.tag, frames: o.raw, mappings: o.observation.mappings.map(m => ({ name: o.snapshot.frames[m.stackIndex].name, status: m.status, node: m.nodeId ? nm(m.nodeId) : undefined, reason: m.reason, cand: m.candidateNodeIds.map(nm) })), relations: o.observation.relations.map(r => ({ rel: `${r.sourceNodeId ? nm(r.sourceNodeId) : "?"}->${r.targetNodeId ? nm(r.targetNodeId) : "?"}`, status: r.status, cls: r.classification, staticEdges: r.staticEdgeIds.length })) })) });
  }
  const canonOf = (r) => JSON.stringify({ scen: Object.fromEntries(Object.entries(r.scen).map(([k, v]) => [k, { o: v.observed, s: v.staticOnly, u: v.uncertain, r: v.runtimeOnlyOverlay, sc: v.scopedEdges }])), same: r.same, rels: r.snaps.map(s => [s.tag, s.relations]) });
  report.repeatIdentical = reps.every(r => canonOf(r) === canonOf(reps[0]));
  report.rep0 = reps[0];
  // ---- graded checks (expected values from R02_PROTOCOL.md, written before measurement)
  const R = reps[0].scen, chk = [];
  const has = (a, x) => a.includes(x);
  const add = (id, desc, pass, detail) => chk.push({ id, desc, pass, detail });
  add("C1", "entry->direct observed (SD)", has(R.SD.observed, "entry->direct"), R.SD.observed);
  add("C2a", "SA: entry->multi & multi->left observed, staticOnly empty", has(R.SA.observed, "entry->multi") && has(R.SA.observed, "multi->left") && R.SA.staticOnly.length === 0, { observed: R.SA.observed, staticOnly: R.SA.staticOnly });
  add("C2b", "SC: entry->multi observed, multi->right Static Only", has(R.SC.observed, "entry->multi") && has(R.SC.staticOnly, "multi->right"), { observed: R.SC.observed, staticOnly: R.SC.staticOnly });
  add("C3", "SB: entry->multi observed, multi->dead Static Only", has(R.SB.observed, "entry->multi") && has(R.SB.staticOnly, "multi->dead"), { observed: R.SB.observed, staticOnly: R.SB.staticOnly });
  const dispatchEdge = report.edges.find(e => e.from === "dispatch" && e.to === "h1" && (e.kind === "calls"));
  add("C4", "dispatch->h1 in Runtime Only overlay (and no static calls edge)", has(R.SA.runtimeOnlyOverlay, "dispatch->h1") && !dispatchEdge, { overlay: R.SA.runtimeOnlyOverlay, staticCallsEdge: !!dispatchEdge });
  add("C5", "SE: no Static+Runtime for any edge into cb", !R.SE.observed.some(x => x.endsWith("->cb")), { scoped: R.SE.scopedEdges, observed: R.SE.observed, staticOnly: R.SE.staticOnly, ok: R.SE.ok });
  const scopedSetA = new Set(R.SA.scopedEdges); const outOfScope = ["entry->direct", "entry->dispatch", "entry->viaCallback", "multi->right", "multi->dead"];
  add("C6", "SA: out-of-scope static relations absent from observed/staticOnly/uncertain", outOfScope.every(x => !scopedSetA.has(x) ? ![...R.SA.observed, ...R.SA.staticOnly, ...R.SA.uncertain].includes(x) : true), { scoped: R.SA.scopedEdges, observed: R.SA.observed, staticOnly: R.SA.staticOnly, uncertain: R.SA.uncertain });
  add("C9", "START=END completes, edgeIds empty", reps[0].same.ok && Array.isArray(reps[0].same.edgeIds) && reps[0].same.edgeIds.length === 0, reps[0].same);
  for (const [k, v] of Object.entries(R)) { const sc = new Set(v.scopedIds); const all = [...v.edgeIdsInClasses.observed, ...v.edgeIdsInClasses.staticOnly, ...v.edgeIdsInClasses.uncertain]; add("S1-" + k, "classes subset of scoped, pairwise disjoint", all.every(i => sc.has(i)) && new Set(all).size === all.length, null); }
  add("S2", "3 repetitions produce identical classification", report.repeatIdentical, null);
  // ---- synthetic C7/C8
  const rg = (nodes, edges = []) => ({ nodes, edges });
  const sn = (id, file, s, e) => ({ id, kind: "function", name: id, file, range: { start: { line: s, character: 0 }, end: { line: e, character: 0 } } });
  const gA = rg([sn("A", "/s/a.ts", 0, 20), sn("B1", "/s/a.ts", 30, 40), sn("B2", "/s/a.ts", 30, 40)], [{ id: "e1", kind: "calls", source: "A", target: "B1" }, { id: "e2", kind: "calls", source: "A", target: "B2" }]);
  const fr = (id, p, l, i) => ({ id, name: "f" + id, filePath: p, line: l, column: 1, stackIndex: i });
  const snap7 = { sessionId: "s", threadId: 1, observedAt: "t", requestedFrameLimit: 20, truncated: false, frames: [fr(1, "/s/a.ts", 35, 0), fr(2, "/s/a.ts", 5, 1)] };
  const o7 = RO.buildRuntimeObservation(snap7, gA); const p7 = OP.projectObservation(gA, gA.edges, { snapshots: [{ observation: o7 }] });
  add("C7", "equal-span nodes -> ambiguous; both scoped edges uncertain; observed 0", o7.mappings[0].status === "ambiguous" && p7.uncertain.size === 2 && p7.observed.size === 0, { mapping0: o7.mappings[0].status, rel: o7.relations.map(r => [r.status, r.classification]), uncertain: [...p7.uncertain], observed: [...p7.observed] });
  const snap8 = { sessionId: "s", threadId: 1, observedAt: "t", requestedFrameLimit: 20, truncated: false, frames: [{ id: 1, name: "native", line: 0, column: 0, stackIndex: 0 }, fr(2, "/nowhere/x.ts", 5, 1), fr(3, "/s/a.ts", 5, 2)] };
  const o8 = RO.buildRuntimeObservation(snap8, gA); const p8 = OP.projectObservation(gA, gA.edges, { snapshots: [{ observation: o8 }] });
  add("C8", "missing-source & unknown-file frames unmapped; no observed; unresolved>0", o8.mappings[0].status === "unmapped" && o8.mappings[1].status === "unmapped" && p8.observed.size === 0 && p8.unresolved > 0, { mappings: o8.mappings.map(m => [m.status, m.reason]), unresolved: p8.unresolved });
  report.checks = chk; report.passCount = chk.filter(c => c.pass).length; report.failCount = chk.filter(c => !c.pass).length;
  // C10 observational
  report.C10 = { SF: R.SF, asyncSnapshot: reps[0].snaps.find(s => s.tag === "C9-async") };
  fs.writeFileSync(path.join(out, "r02-results.json"), JSON.stringify(report, null, 1));
  console.log(JSON.stringify({ pass: report.passCount, fail: report.failCount, repeatIdentical: report.repeatIdentical, failed: chk.filter(c => !c.pass) }, null, 1));
})().catch(e => { console.error("ERR", e); process.exit(1); });
