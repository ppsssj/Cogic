// PIT-02B: what the fix changes on real code. Analyses the same files with the old and new analyzer from
// different cwds and prints the differences. Usage: node compare.mjs <old src> <out.json>
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const checkout = path.resolve(HERE, "..", "..");
const require = createRequire(import.meta.url);
const { buildSync } = require(path.join(checkout, "webview-ui", "node_modules", "esbuild"));
const temp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "cogic-compare-")));
const bundle = (name, source) => {
  const out = path.join(temp, `${name}.cjs`);
  buildSync({ stdin: { contents: `export * from "./analyzer/index"; export { analyzeWorkspaceDepth } from "./analyzer/depth";`, resolveDir: path.resolve(source), loader: "ts" }, bundle: true, format: "cjs", platform: "node", external: ["typescript"], outfile: out, logLevel: "silent" });
  return out;
};
const bundles = { before: bundle("before", process.argv[2]), after: bundle("after", path.join(checkout, "src")) };
const cwds = { outside: temp, repo: checkout }; // "outside" has no node_modules above it, like a VS Code install

fs.cpSync(path.join(checkout, "e2e", "aggregate-inspector", "fixture"), path.join(temp, "fixture"), { recursive: true });
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : /\.ts$/.test(e.name) ? [path.join(dir, e.name)] : []));
const targets = [
  { name: "cogic-depth.ts", root: checkout, file: "src/analyzer/depth.ts", filePaths: walk(path.join(checkout, "src")) },
  { name: "cogic-runtimeDebug.ts", root: checkout, file: "src/panel/runtimeDebug.ts", filePaths: walk(path.join(checkout, "src")) },
  { name: "fixture-main.ts", root: path.join(temp, "fixture"), file: "src/main.ts", filePaths: walk(path.join(temp, "fixture", "src")) },
];
const report = [];
for (const t of targets) {
  const results = {};
  for (const [version, file] of Object.entries(bundles)) {
    for (const [where, cwd] of Object.entries(cwds)) {
      const step = { api: "depth", workspaceRoot: ".", file: t.file, filePaths: t.filePaths.map((f) => path.relative(t.root, f)), session: true, cache: true };
      results[`${version}@${where}`] = JSON.parse(execFileSync(process.execPath, [path.join(HERE, "runner.cjs")], { cwd, encoding: "utf8", maxBuffer: 1 << 28, input: JSON.stringify({ root: t.root, bundle: file, steps: [step] }), env: { ...process.env, TS_PATH: path.join(checkout, "node_modules", "typescript") } }))[0];
    }
  }
  const items = (r, key) => new Set((r[key] ?? []).map((x) => JSON.stringify(x)));
  const diff = (a, b) => Object.fromEntries(["declarations", "diagnostics", "nodes", "edges", "calls"].map((key) => {
    const x = items(results[a], key), y = items(results[b], key);
    const onlyA = [...x].filter((v) => !y.has(v)), onlyB = [...y].filter((v) => !x.has(v));
    const id = (v) => JSON.parse(v).id;
    const after = new Map(onlyB.map((v) => [id(v), JSON.parse(v)]));
    // entries whose id exists on both sides changed in place; the fields that differ are listed
    const changed = key === "nodes" || key === "edges" ? onlyA.filter((v) => after.has(id(v))) : [];
    const changedFields = [...new Set(changed.flatMap((v) => { const o = JSON.parse(v), n = after.get(o.id); return Object.keys({ ...o, ...n }).filter((k) => JSON.stringify(o[k]) !== JSON.stringify(n[k])); }))];
    return [key, { [a]: x.size, [b]: y.size, removed: onlyA.length, added: onlyB.length, changedInPlace: changed.length, changedFields, changedSample: changed.slice(0, 4).map((v) => { const o = JSON.parse(v); return { name: o.name, before: o.signature, after: after.get(o.id).signature }; }), removedSample: onlyA.slice(0, 3), addedSample: onlyB.slice(0, 3) }];
  }));
  report.push({ target: t.name, "before@repo vs after@repo": diff("before@repo", "after@repo"), "before@outside vs after@outside": diff("before@outside", "after@outside"), "after@outside vs after@repo": diff("after@outside", "after@repo") });
}
fs.rmSync(temp, { recursive: true, force: true });
fs.writeFileSync(process.argv[3], JSON.stringify(report, null, 1));
for (const r of report) {
  for (const [pair, d] of Object.entries(r).filter(([k]) => k !== "target")) {
    console.log(r.target.padEnd(24), pair.padEnd(34), Object.entries(d).map(([k, v]) => `${k} -${v.removed}+${v.added}`).join(" "));
  }
}
