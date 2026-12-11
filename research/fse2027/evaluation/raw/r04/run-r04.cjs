// R04 harness (protocol: ../../R04_PROTOCOL.md). Run: EVAL_OUT=... EVAL_NODE_MODULES=... node run-r04.cjs <outdir>
const fs = require("fs"), path = require("path");
const C = require("../common.cjs");
const SP = C.load("shared/semanticProjection.js"), GT = C.load("shared/groupToggle.js");
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const clone = (o) => JSON.parse(JSON.stringify(o));
const at = (l) => ({ start: { line: l, character: 0 }, end: { line: l, character: 1 } });
const n = (id, kind, file, x = {}) => ({ id, kind, name: id, file, range: at(1), ...x });
const e = (id, kind, source, target, label) => ({ id, kind, source, target, ...(label ? { label } : {}) });
const R = "/w", A = "/w/src/a.ts", B = "/w/src/b.ts", Cc = "/w/src/util/c.ts", D = "/w/lib/d.ts";
const F1 = { nodes: [n("file:a","file",A),n("file:b","file",B),n("file:c","file",Cc),n("file:d","file",D),
  n("fa1","function",A),n("fa2","function",A),n("K","class",B),n("K.m1","method",B,{parentId:"K"}),n("K.m2","method",B,{parentId:"K"}),
  n("fc","function",Cc),n("fd","function",D)],
  edges: [e("e1","calls","fa1","fa2"),e("e2","calls","fa1","K.m1"),e("e3","calls","fa2","K.m2"),e("e4","dataflow","fa1","K.m1"),e("e5","calls","K.m1","fa1"),
  e("e6","references","fc","fd"),e("e7","calls","K.m1","K.m2"),e("e8","calls","fa1","missing"),e("e9","calls","fa1","fa1"),e("e10","references","file:a","fd"),e("e2","calls","fa1","K.m1")] };
const LEVELS = ["folder", "file", "symbol", "detail"];
const results = []; const viol = [];
const fail = (fx, state, level, inv, msg) => viol.push({ fixture: fx, state, level, invariant: inv, msg });
function seedShuffle(a, seed) { const r = a.slice(); let s = seed; for (let i = r.length - 1; i > 0; i--) { s = (s * 1664525 + 1013904223) >>> 0; const j = s % (i + 1); [r[i], r[j]] = [r[j], r[i]]; } return r; }
const canon = (pr) => JSON.stringify({ drawn: pr.drawn.map(d => ({ k: d.kind, s: d.source, t: d.target, m: d.members.map(m => m.id).sort() })).sort((x, y) => JSON.stringify(x) < JSON.stringify(y) ? -1 : 1),
  internal: pr.internal.map(i => i.id).sort(), excluded: pr.excluded.map(x => x.id + ":" + x.reason).sort() });

function runFixture(name, graph, root, userStates) {
  const h0 = C.hash(graph);
  const files = [...new Set(graph.nodes.map(x => SP.normalizePath(x.file)))];
  const ids = graph.nodes.map(x => x.id), idSet = new Set(ids);
  const nodeById = new Map(graph.nodes.map(x => [x.id, x]));
  const uniqueEdgeIds = new Set(graph.edges.map(x => x.id));
  const nroot = SP.normalizePath(root);
  const tree = SP.folderTree(files, nroot);
  // I2 identity
  if (new Set(ids).size !== ids.length) fail(name, "-", "-", "I2", "duplicate node ids");
  for (const [stateName, user] of Object.entries(userStates(files, tree))) {
    const per = {};
    for (const level of LEVELS) {
      const gs = SP.levelGroupState(level, files, user, { files: new Set(), folders: new Set() }, nroot);
      const nodes = SP.projectNodes(graph, gs.files, gs.folders, nroot);
      const pr = SP.projectEdges(graph, gs.files, gs.folders, nroot);
      per[level] = { gs, nodes, pr };
      // I2
      if (nodes.size !== graph.nodes.length) fail(name, stateName, level, "I2", `projectNodes size ${nodes.size} != ${graph.nodes.length}`);
      for (const [id, rep] of nodes) if (!idSet.has(rep.visibleId) && !/^(file|folder):/.test(rep.visibleId)) fail(name, stateName, level, "I2", `rep ${rep.visibleId} of ${id} not node or group id`);
      // I3, I4
      for (const p of SP.checkEdgePartition(graph, pr)) fail(name, stateName, level, "I3", p);
      for (const p of SP.checkDrawnEdgeKinds(graph, pr.drawn)) fail(name, stateName, level, "I4", p);
      // I5
      let memberTotal = 0;
      for (const d of pr.drawn) {
        memberTotal += d.members.length;
        if (d.aggregated !== (d.members.length > 1)) fail(name, stateName, level, "I5", `${d.id} aggregated flag`);
        if (new Set(d.members.map(m => m.id)).size !== d.members.length) fail(name, stateName, level, "I5", `${d.id} duplicate members`);
        // I6 membership
        for (const m of d.members) {
          const s = nodes.get(m.source), t = nodes.get(m.target);
          if (!s || !t) { fail(name, stateName, level, "I6", `${m.id} endpoint missing from nodes map`); continue; }
          if (d.source !== s.visibleId || d.target !== t.visibleId) fail(name, stateName, level, "I6", `${d.id} member ${m.id}: drawn ${d.source}->${d.target} vs reps ${s.visibleId}->${t.visibleId}`);
        }
      }
      if (memberTotal + pr.internal.length + pr.excluded.length !== uniqueEdgeIds.size) fail(name, stateName, level, "I5", `sum ${memberTotal}+${pr.internal.length}+${pr.excluded.length} != ${uniqueEdgeIds.size}`);
      // I9
      for (const f of user.files) if (!gs.files.has(f)) fail(name, stateName, level, "I9", `user file ${f} opened`);
      for (const f of user.folders) if (!gs.folders.has(f)) fail(name, stateName, level, "I9", `user folder ${f} opened`);
      // bookkeeping
      const reasons = {}; for (const x of pr.excluded) reasons[x.reason] = (reasons[x.reason] || 0) + 1;
      const big = Math.max(0, ...pr.drawn.map(d => d.members.length));
      results.push({ fixture: name, state: stateName, level, nodes: graph.nodes.length, edgeIds: uniqueEdgeIds.size, drawnEdges: pr.drawn.length, drawnMembers: memberTotal, aggregateEdges: pr.drawn.filter(d => d.aggregated).length, largestAggregate: big, internal: pr.internal.length, excluded: pr.excluded.length, excludedByReason: reasons, collapsedFiles: gs.files.size, collapsedFolders: gs.folders.size });
    }
    // I7 hierarchy
    const fileLv = per.file, folderLv = per.folder;
    const byRepFile = new Map();
    for (const [id, rep] of fileLv.nodes) { if (!byRepFile.has(rep.visibleId)) byRepFile.set(rep.visibleId, []); byRepFile.get(rep.visibleId).push(id); }
    for (const [rep, members] of byRepFile) { const reps = new Set(members.map(m => folderLv.nodes.get(m).visibleId)); if (reps.size > 1) fail(name, stateName, "file->folder", "I7", `nodes sharing file-level rep ${rep} split at folder level: ${[...reps]}`); }
    const folderInternal = new Set(folderLv.pr.internal.map(i => i.id));
    for (const i of fileLv.pr.internal) if (!folderInternal.has(i.id)) fail(name, stateName, "file->folder", "I7", `${i.id} internal at file level but not at folder level`);
    for (const [id, rep] of folderLv.nodes) if (rep.reason === "folder-collapsed") {
      const p = rep.visibleId.slice("folder:".length), f = SP.normalizePath(nodeById.get(id).file);
      if (!(SP.folderKeyForFile(f) === p || f.startsWith(p + "/"))) fail(name, stateName, "folder", "I7", `${id} (${f}) represented by folder ${p}`);
    }
    // I8 round trip + shuffle
    const seq = ["symbol", "file", "folder", "file", "symbol"]; const firstCanon = {};
    for (const lv of LEVELS) firstCanon[lv] = canon(per[lv].pr);
    for (const lv of seq) {
      const gs = SP.levelGroupState(lv, files, user, { files: new Set(), folders: new Set() }, nroot);
      if (canon(SP.projectEdges(graph, gs.files, gs.folders, nroot)) !== firstCanon[lv]) fail(name, stateName, lv, "I8", "round-trip result differs");
    }
    for (const lv of LEVELS) {
      const g2 = { nodes: seedShuffle(graph.nodes, 7), edges: seedShuffle(graph.edges, 11) };
      const gs = per[lv].gs;
      if (canon(SP.projectEdges(g2, gs.files, gs.folders, nroot)) !== firstCanon[lv]) fail(name, stateName, lv, "I8", "shuffled input order changes projection");
    }
  }
  // I10 group toggle
  const f0 = files[0]; const key = f0;
  let lists = { collapsed: [], collapsing: [], expanding: [] };
  lists = GT.applyGroupToggle(lists, key, false, SP.normalizePath);
  const afterCollapse = JSON.stringify(lists);
  if (!lists.collapsing.includes(key)) fail(name, "-", "-", "I10", "collapse did not start collapsing");
  const user = { files: new Set(lists.collapsing), folders: new Set() };
  for (const level of LEVELS) { const gs = SP.levelGroupState(level, files, user, { files: new Set(), folders: new Set() }, nroot); const pr = SP.projectEdges(graph, gs.files, gs.folders, nroot); for (const p of SP.checkEdgePartition(graph, pr)) fail(name, "toggle", level, "I10", p); }
  lists = GT.applyGroupToggle(lists, key, true, SP.normalizePath);
  if (lists.collapsing.includes(key) || !lists.expanding.includes(key)) fail(name, "-", "-", "I10", "expand did not cancel pending collapse");
  // I1
  if (C.hash(graph) !== h0) fail(name, "-", "-", "I1", "input graph mutated");
  return { name, graphHash: h0, nodes: graph.nodes.length, edges: graph.edges.length, uniqueEdgeIds: uniqueEdgeIds.size };
}
const states = (files, tree) => {
  const leafFolders = [...tree.keys()].filter(f => ![...tree.values()].includes(f));
  return { none: { files: new Set(), folders: new Set() }, userCollapsed: { files: new Set(files.slice(0, 1)), folders: new Set(leafFolders.slice(0, 1)) } };
};
(async () => {
  const meta = [];
  meta.push(runFixture("F1-synthetic", clone(F1), R, states));
  const demo = "<REPO>/docs/demo-workspace";
  const hono = "<HONO>";
  const fx = [["F2-demo-d1", demo, demo + "/src/app/checkout.ts", 1], ["F2-demo-d2", demo, demo + "/src/app/checkout.ts", 2], ["F3-hono-d1", hono, hono + "/src/helper/cookie/index.ts", 1]];
  for (const [name, root, file, depth] of fx) {
    try { const { res, ms } = await C.analyze(root, file, depth); fs.writeFileSync(path.join(out, name + ".graph.json"), JSON.stringify(res.graph));
      for (const rep of [1, 2, 3]) { const m = runFixture(name, clone(res.graph), root, states); if (rep === 1) { m.analysisMs = Math.round(ms); meta.push(m); } }
    } catch (err) { meta.push({ name, status: "BLOCKED", error: String(err && err.message) }); }
  }
  // repetition for F1
  for (let i = 0; i < 2; i++) runFixture("F1-synthetic", clone(F1), R, states);
  // F1 hand-written expectation cross-check (from src/test/semanticProjection.test.ts oracle: e2+e3 aggregate when files collapsed)
  const gsF = SP.levelGroupState("file", ["/w/src/a.ts","/w/src/b.ts","/w/src/util/c.ts","/w/lib/d.ts"], { files: new Set(), folders: new Set() }, { files: new Set(), folders: new Set() }, R);
  const pF = SP.projectEdges(clone(F1), gsF.files, gsF.folders, R);
  const agg = pF.drawn.find(d => d.members.some(m => m.id === "e2"));
  const oracle = { aggregateE2E3: !!agg && agg.members.map(m => m.id).sort().join() === "e2,e3", e4NotMergedWithCalls: !pF.drawn.some(d => d.kind === "calls" && d.members.some(m => m.id === "e4")), selfLoopExcluded: pF.excluded.some(x => x.id === "e9" && x.reason === "self-loop"), missingEndpointExcluded: pF.excluded.some(x => x.id === "e8" && x.reason === "missing-endpoint") };
  for (const [k, v] of Object.entries(oracle)) if (!v) fail("F1-synthetic", "none", "file", "ORACLE", k);
  fs.writeFileSync(path.join(out, "r04-results.json"), JSON.stringify({ meta, oracle, rows: results, violations: viol, violationCount: viol.length, node: process.version }, null, 1));
  console.log(JSON.stringify({ meta, oracle, rows: results.length, violationCount: viol.length }, null, 1));
  if (viol.length) console.log(viol.slice(0, 15));
})();
