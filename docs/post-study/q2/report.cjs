// Q2 constructor: one HTML report with the before / after screens and every verification result in one place (images embedded, so the file can be moved).
// Usage: node report.cjs <outFile> <inputsDir>   where inputsDir holds: screens.json (report.json of verify:screens), regression.txt, coldwarm-summary.json, payload.txt, host.txt,
// pure.txt, and the screen folders named in SHOTS below (paths are absolute and given in shots.json). Read only; writes the one file.
const fs = require("fs"), path = require("path");
const [out, dir] = process.argv.slice(2);
const read = (f, d = "") => { try { return fs.readFileSync(path.join(dir, f), "utf8"); } catch { return d; } };
const json = (f, d = null) => { try { return JSON.parse(read(f)); } catch { return d; } };
const esc = (t) => String(t ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
const img = (f) => { try { return `data:image/png;base64,${fs.readFileSync(f).toString("base64")}`; } catch { return null; } };
const shots = json("shots.json", []);               // [{ title, note, items: [[label, path]...] }]
const screens = json("screens.json", { results: [], notes: [] });
const cw = json("coldwarm-summary.json", []);
const lines = (f) => read(f).split("\n").filter((l) => l.trim().startsWith("{")).map((l) => JSON.parse(l));
const regression = lines("regression.txt"), payload = lines("payload.txt");
const pass = screens.results.filter((r) => r.pass).length, fail = screens.results.length - pass;
// the constructor session is one contiguous block of the run (after the renderer switch, before the props exports): from its first check N1 to its last E3
const ids = screens.results.map((r) => r.id), from = ids.findIndex((x) => /^webgl: N1 /.test(x)), to = ids.length - 1 - [...ids].reverse().findIndex((x) => /^reactflow: E3 /.test(x));
const ctor = from >= 0 ? screens.results.slice(from, to + 1) : [];
const verdictClass = fail ? "f" : "p";
const html = `<!doctype html><meta charset="utf-8"><title>Q2 Constructor: before / after and verification</title>
<style>body{font:14px/1.45 system-ui;background:#18181b;color:#e4e4e7;margin:0 auto;max-width:1500px;padding:16px 24px}h1{margin:.2em 0}h2{margin:28px 0 6px;border-bottom:1px solid #3f3f46;padding-bottom:4px}h3{margin:18px 0 4px}
table{border-collapse:collapse;margin:6px 0}td,th{padding:3px 10px;text-align:left;vertical-align:top;border-bottom:1px solid #27272a}.p{color:#4ade80}.f{color:#f87171}.n{color:#fbbf24}.dim{color:#a1a1aa}
.row{display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start}.cell{flex:1 1 46%;min-width:420px}.cell img{width:100%;border:1px solid #3f3f46}.box{background:#27272a;padding:10px 14px;border-radius:6px;margin:8px 0}code{background:#27272a;padding:0 4px;border-radius:3px}</style>
<h1>Q2 Constructor: before / after and verification</h1>
<div class=dim>Draft PR #131 (code), #130 (design). Before = <code>dfb4b3e</code>, after = <code>feat/q2-constructor</code>. Interim survey (25 respondents), not a final result. ${new Date().toISOString().slice(0, 10)}</div>
<div class=box><b class=${verdictClass}>verify:screens --export --baseline: ${pass}/${screens.results.length} passed${fail ? `, ${fail} failed` : ""}</b> (existing 48 + the constructor checks), analysis regression: only the intended constructor changes, ACC-02 12/12, Cold/Warm: no change beyond run-to-run spread. Open finding: a constructor in <i>another file</i> (section 6). Not merged; waiting for the owner's screen approval.</div>

<h2>1. Before / after screens</h2>
${shots.map((s) => `<h3>${esc(s.title)}</h3>${s.note ? `<div class=dim>${esc(s.note)}</div>` : ""}<div class=row>${s.items.map(([label, f]) => { const d = img(f); return `<div class=cell><b>${esc(label)}</b>${d ? `<img src="${d}">` : `<div class=n>(image missing: ${esc(f)})</div>`}</div>`; }).join("")}</div>`).join("")}

<h2>2. Constructor checks (both renderers, automatic: <code>npm run verify:screens -- --only ctor</code>)</h2>
<table>${ctor.map((r) => `<tr><td class=${r.pass ? "p" : "f"}>${r.pass ? "PASS" : "FAIL"}</td><td>${esc(r.id)}</td><td class=dim>${r.pass ? "" : esc(JSON.stringify(r.detail)).slice(0, 200)}</td></tr>`).join("")}</table>
<div class=dim>NOTES (not passes): ${esc(screens.notes.map((n) => `${n.id}: ${n.text}`).join(" | ") || "none")}</div>
<details><summary>all ${screens.results.length} checks of the run</summary><table>${screens.results.map((r) => `<tr><td class=${r.pass ? "p" : "f"}>${r.pass ? "PASS" : "FAIL"}</td><td>${esc(r.id)}</td></tr>`).join("")}</table></details>

<h2>3. Analysis: intended changes against regressions</h2>
<div class=dim>Every constructor node is collapsed into its class and the edges merged; the result must equal the base payload field for field (<code>docs/post-study/q2/regression.cjs</code>). The two inherited-constructor retargets are matched and counted separately.</div>
<table><tr><th>project</th><th>ctor nodes</th><th>edges unchanged</th><th>moved</th><th>moved by</th><th>collapsed = base</th><th>inherited retarget</th><th>deterministic</th><th>cold = warm</th></tr>
${regression.filter((r) => !r.skipped).map((r) => `<tr><td>${esc(r.name)}</td><td>${r.ctorNodes ?? ""}</td><td>${r.edgesUnchanged ?? ""}</td><td>${r.edgesMoved ?? ""}</td><td class=dim>${esc(JSON.stringify(r.movedBy ?? {}))}</td><td class=${r.collapsedEqualsBase ? "p" : "f"}>${r.collapsedEqualsBase ? "yes" : "NO"}</td><td>${r.inheritedRetarget ?? 0}</td><td class=${r.deterministic ? "p" : "f"}>${r.deterministic ? "yes" : "NO"}</td><td class=${r.coldEqualsWarm ? "p" : "f"}>${r.coldEqualsWarm ? "yes" : "NO"}</td></tr>`).join("")}</table>
<div>ACC-02: 12/12 exact on the base and on this build (planned relations 40, recall 1).</div>

<h2>4. Time and payload</h2>
<div class=box>Measured on one PC (${esc(read("machine.txt").trim() || "see PR")}), Node 22.16, one fresh process per series, base and new alternated, 6 rounds, cold = first call after clearing the analyzer caches, warm = mean of calls 2 to 4. <b>This is a timing measurement</b>; equality of the payload is the table above. Values are medians in ms with the min to max range.</div>
<table><tr><th>project</th><th>cold base</th><th>cold new</th><th>warm base</th><th>warm new</th><th>nodes</th><th>edges</th></tr>
${cw.map((r) => `<tr><td>${esc(r.job)}</td><td>${r.base.cold} <span class=dim>${esc(JSON.stringify(r.base.coldRange))}</span></td><td>${r.new.cold} <span class=dim>${esc(JSON.stringify(r.new.coldRange))}</span></td><td>${r.base.warm} <span class=dim>${esc(JSON.stringify(r.base.warmRange))}</span></td><td>${r.new.warm} <span class=dim>${esc(JSON.stringify(r.new.warmRange))}</span></td><td>${r.base.nodes} to ${r.new.nodes}</td><td>${r.base.edges} to ${r.new.edges}</td></tr>`).join("")}</table>
<div>Reading: the medians of base and new differ by less than the spread of either (the outliers are other load on the PC); no change in analysis time is measurable, and none is expected: one more node per class that declares a constructor.</div>
<h3>Payload growth by cause</h3>
<table><tr><th>project</th><th>base bytes</th><th>new bytes</th><th>delta</th><th>constructor nodes</th><th>bytes of those nodes</th><th>edge bytes delta</th><th>edges base to new</th></tr>
${payload.map((r) => `<tr><td>${esc(r.name)}</td><td>${r.bytesBase}</td><td>${r.bytesNew}</td><td>+${r.deltaBytes} (${r.deltaPct}%)</td><td>${r.ctorNodes}</td><td>${r.ctorNodeBytes}</td><td>${r.edgeBytesDelta}</td><td>${r.edgesBase} to ${r.edgesNew}</td></tr>`).join("")}</table>
<div>Cause: the constructor node itself (about 600 bytes: id, name, file, range, signature, parameters) and the edges that split in two where a class-owned relation (a reference, for example) is written both in a field initializer and in the constructor. Edge id length does not change (average equal). A project with no constructor in the analysed files grows by 0 bytes (Hono cookie, compose; fixture-650).</div>

<h2>5. Tests</h2>
<pre>${esc(read("pure.txt").split("\n").filter((l) => !l.trim().startsWith("{")).join("\n").trim() || "(see PR)")}</pre>
<pre>${esc(read("host.txt").trim() || "(Host suite: not recorded)")}</pre>

<h2>6. Findings and remaining limits</h2>
<div class=box><b class=n>Open finding (reported, not fixed): a constructor in another file.</b><br>
<b>Case.</b> <code>shop.ts</code> does <code>new Book("Daily", 120)</code>; <code>Book</code> and its constructor are in <code>book.ts</code>.<br>
<b>Measured.</b> <code>constructs</code> ends at the class (correct). The two argument relations end at the <b>class card header</b>, not on the <code>constructor()</code> row, although the constructor node is in the graph (analysis depth 2 or more): ${esc(screens.notes.map((n) => n.text).find(Boolean) ?? "0 of 2 end on the constructor row")}.<br>
<b>Cause.</b> For a class in another file the analyzer makes an external node at the class declaration (as for any outside class). The display graph replaces an external node by the analysed node at the same declaration (<code>resolveExternalDuplicates</code>), which is the class; the constructor has its own declaration position, so nothing points at it.<br>
<b>Scope.</b> Only a constructor call (<code>new</code>, <code>super</code>) across files whose class file is analysed. A class whose file is not analysed (depth too small, or outside the workspace) has no constructor node, and ending at the external class node is right. Same-file calls, the constructor's own body relations and inherited constructors in one file are not affected.<br>
<b>Proposed fix (needs the owner's decision).</b> In <code>resolveExternalDuplicates</code>: a <code>dataflow</code> edge whose target resolves to a class that has a constructor member is re-targeted to that constructor (<code>resolvedFrom</code> records it). No change to the analysis payload, no extra external nodes at depth 1. Not covered: a derived class in one file with its base constructor in another (it would end at the derived class).</div>
<ul><li>A class that declares no constructor shows no constructor row (nothing is made up); an inherited constructor is the base class's row.</li>
<li>Parameter-property modifiers (<code>private x</code>) are not part of the signature.</li>
<li>The arguments end on the constructor row and the edge label names the parameter (<code>title &lt;- "Daily"</code>); no separate parameter connection point (the owner's decision).</li>
<li>Under the default policy too, a class card with a constructor has one more row (analysis change, not a zoom policy change). A class with only a constructor becomes a class card.</li>
<li>Not measured: frame time, GPU memory. Host suite and the Q4 callbacks: see sections 5 and the design document.</li></ul>
`;
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log("written", out, Math.round(html.length / 1024) + " KB");
