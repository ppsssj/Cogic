// POST-HOC AMENDMENT A1 (see R04_RESULTS.md): the original oracle expected e9 (fa1->fa1) to be 'excluded:self-loop' at File level.
// At File level both ends sit in one collapsed file group, so projectEdges (by its documented order: internal before self-loop) classifies it 'internal'.
// This supplement checks the corrected expectation: Symbol level -> excluded self-loop; File level -> internal.
const C = require("../common.cjs"); const SP = C.load("shared/semanticProjection.js");
const src = require("fs").readFileSync(__dirname + "/run-r04.cjs", "utf8");
const m = src.match(/const F1 = [\s\S]*?\] \};\n/)[0].replace("const F1 = ", "global.F1_ = ");
const at = (l) => ({ start: { line: l, character: 0 }, end: { line: l, character: 1 } });
const n = (id, kind, file, x = {}) => ({ id, kind, name: id, file, range: at(1), ...x });
const e = (id, kind, source, target, label) => ({ id, kind, source, target, ...(label ? { label } : {}) });
const R = "/w", A = "/w/src/a.ts", B = "/w/src/b.ts", Cc = "/w/src/util/c.ts", D = "/w/lib/d.ts";
eval(m);
const files = [A, B, Cc, D];
const res = {};
for (const lv of ["symbol", "file"]) {
  const gs = SP.levelGroupState(lv, files, { files: new Set(), folders: new Set() }, { files: new Set(), folders: new Set() }, R);
  const pr = SP.projectEdges(global.F1_, gs.files, gs.folders, R);
  res[lv] = { e9: pr.excluded.find(x => x.id === "e9")?.reason ?? (pr.internal.find(x => x.id === "e9") ? "internal" : "drawn/other") };
}
const ok = res.symbol.e9 === "self-loop" && res.file.e9 === "internal";
console.log(JSON.stringify({ amendment: "A1", result: res, expected: { symbol: "self-loop", file: "internal" }, pass: ok }));
require("fs").writeFileSync(__dirname + "/out/r04-amendment-A1.json", JSON.stringify({ amendment: "A1", result: res, expected: { symbol: "self-loop", file: "internal" }, pass: ok }, null, 1));
