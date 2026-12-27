// COMP-S3 post-study re-evaluation at the data level: the 19 facts of the frozen protocol against the sites the tool now records (Hono cd50668).
const fs = require("fs"), path = require("path");
const { NEW, listTs } = require("./compare.cjs");
const hono = "C:/dev/work/hono-w2", files = listTs(path.join(hono, "src"));
function analyze(active) { const code = fs.readFileSync(active, "utf8"); return NEW.analyzeWithWorkspace({ active: { code, fileName: active, languageId: "typescript" }, workspaceRoot: hono, filePaths: files, cacheEnabled: false }).graph; }
const idx = path.join(hono, "src/helper/cookie/index.ts"), uck = path.join(hono, "src/utils/cookie.ts");
const g1 = analyze(idx), g2 = analyze(uck);
const short = (f) => f.split("hono-w2/").pop();
const nodeName = (g, id) => (g.nodes.find((n) => n.id === id) || {}).name || id;
const edgesBetween = (g, kind, a, b) => g.edges.filter((e) => e.kind === kind && new RegExp(a).test(nodeName(g, e.source)) && new RegExp(b).test(nodeName(g, e.target)));
const sitesOf = (e) => (e ? (e.sites || []).map((s) => short(s.file) + ":" + s.line) : []);
const facts = [];
const add = (id, ok, evidence) => facts.push({ id, ok: Boolean(ok), evidence });
// relations
const e1 = edgesBetween(g1, "calls", "^setCookie", "generateCookie")[0]; add("E1 setCookie->generateCookie", e1, sitesOf(e1));
const e2 = edgesBetween(g1, "calls", "^generateCookie", "serialize")[0]; add("E2 generateCookie->serialize (3 calls)", e2 && sitesOf(e2).length === 3, sitesOf(e2));
const e3 = edgesBetween(g2, "calls", "^serialize", "_serialize")[0]; add("E3 serialize->_serialize", e3, sitesOf(e3));
// argument correspondences per call site
const df = (g, a, b) => g.edges.filter((e) => e.kind === "dataflow" && new RegExp(a).test(nodeName(g, e.source)) && new RegExp(b).test(nodeName(g, e.target)));
const has = (list, labelRe, line) => list.find((e) => labelRe.test(String(e.label)) && sitesOf(e).some((s) => s.endsWith(":" + line)));
const s1 = df(g1, "^setCookie", "generateCookie"); for (const p of ["name", "value", "opt"]) add("S1 " + p + " (setCookie->generateCookie, L100)", has(s1, new RegExp("^" + p + " <- " + p + "$"), 100), sitesOf(has(s1, new RegExp("^" + p + " <- "), 100)));
const s2 = df(g1, "^generateCookie", "serialize");
add("S2 secure name (L85)", has(s2, /^name <- '__Secure-' \+ name$/, 85), ""); add("S2 secure value (L85)", has(s2, /^value <- value$/, 85), sitesOf(has(s2, /^value <- value$/, 85))); add("S2 secure opt (L85)", has(s2, /^opt <- \{ path: '\/', \.\.\.opt, secure: true \}$/, 85), "");
add("S3 host name (L87)", has(s2, /^name <- '__Host-' \+ name$/, 87), ""); add("S3 host value (L87)", has(s2, /^value <- value$/, 87), sitesOf(has(s2, /^value <- value$/, 87))); add("S3 host opt (L87)", has(s2, /^opt <- \{ \.\.\.opt/, 87) || has(s2, /^opt <- \{\s*\.\.\.opt/, 88) || s2.some((e) => /^opt <- \{ \.\.\.opt, path/.test(String(e.label)) && sitesOf(e).some((s) => /:(87|88|89|90|91|92)$/.test(s))), "");
add("S4 default name (L94)", has(s2, /^name <- name$/, 94), ""); add("S4 default value (L94)", has(s2, /^value <- value$/, 94), sitesOf(has(s2, /^value <- value$/, 94))); add("S4 default opt (L94)", has(s2, /^opt <- \{ path: '\/', \.\.\.opt \}$/, 94), "");
const s5 = df(g2, "^serialize", "_serialize"); for (const p of ["name", "value", "opt"]) add("S5 " + p + " (serialize->_serialize, L268)", s5.some((e) => new RegExp("^" + p + " <- ").test(String(e.label)) && sitesOf(e).some((s) => s.endsWith(":268"))), s5.filter((e) => new RegExp("^" + p + " <- ").test(String(e.label))).map(sitesOf));
add("T1 encodeURIComponent transform (L267)", false, "not a relation: stays IDE-assisted as in the frozen study");
const ok = facts.filter((f) => f.ok).length;
console.log(JSON.stringify({ total: facts.length, recovered: ok, facts }, null, 1));
fs.writeFileSync(path.join(__dirname, "facts.json"), JSON.stringify({ total: facts.length, recovered: ok, facts }, null, 1));
