// The tests that need no VS Code Host (the PR check). Same mocha timeout as the Host runner (scripts/run-vscode-tests.mjs: 20 s).
// Each out/test/*.test.js file runs in its own mocha process. scripts/pure-tests.json is the explicit record of what is expected:
//   hostOnly  the known files that need the `vscode` module (run by `npm test`, not here)
//   passing   passing tests per file, and webview the counts of the webview-ui tests
// The check FAILS when
//   - a file other than the known host-only ones cannot load because it needs `vscode` (a real regression test must not be skipped by accident);
//   - a known host-only file now runs without the Host, or is gone (the list is out of date);
//   - any test is skipped (pending), or a file has fewer passing tests than recorded, or a recorded file is missing (tests were removed or stopped running);
//   - any other test fails.
// More tests or new files pass and are listed so that the record can be updated:  npm run compile && node scripts/run-pure-tests.mjs --update-baseline
// Usage: npm run compile && npm run test:pure
import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const TEST_DIR = path.join(ROOT, "out", "test");
const MOCHA = path.join(ROOT, "node_modules", "mocha", "bin", "mocha.js");
const RECORD = path.join(ROOT, "scripts", "pure-tests.json");
const update = process.argv.includes("--update-baseline");

async function collect(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map((e) => (e.isDirectory() ? collect(path.join(dir, e.name)) : e.name.endsWith(".test.js") ? [path.join(dir, e.name)] : [])));
  return nested.flat().sort();
}

function run(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd: ROOT, env: { ...process.env, FORCE_COLOR: "0" }, ...opts });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("close", (code) => resolve({ code, out }));
  });
}

async function runOne(file) {
  const { code, out } = await run(process.execPath, [MOCHA, "--ui", "tdd", "--timeout", "20000", "--reporter", "dot", file]);
  const n = (re) => { const m = re.exec(out); return m ? Number(m[1]) : 0; };
  return { file: path.relative(TEST_DIR, file).split(path.sep).join("/"), code, needsHost: code !== 0 && /Cannot find module 'vscode'/.test(out), passing: n(/(\d+) passing/), pending: n(/(\d+) pending/), out };
}

const record = JSON.parse(await fs.readFile(RECORD, "utf8").catch(() => '{"hostOnly":[],"passing":{},"webview":{}}'));
const files = await collect(TEST_DIR);
const results = [];
const queue = [...files];
await Promise.all(Array.from({ length: Math.max(2, Math.min(4, os.cpus().length)) }, async () => { while (queue.length) results.push(await runOne(queue.shift())); }));
results.sort((a, b) => a.file.localeCompare(b.file));

const problems = [];
const info = [];
const known = new Set(record.hostOnly);
const byFile = new Map(results.map((r) => [r.file, r]));
for (const r of results) {
  if (r.needsHost) { if (!known.has(r.file)) problems.push(`UNEXPECTED host dependency: ${r.file} needs the vscode module but is not in hostOnly (a regression test would be skipped). Make it pure, or add it to hostOnly on purpose.`); continue; }
  if (known.has(r.file)) { problems.push(`hostOnly is out of date: ${r.file} runs without the Host now. Remove it from hostOnly.`); continue; }
  if (r.code !== 0) { problems.push(`FAILED ${r.file}\n${r.out.split("\n").slice(-25).join("\n")}`); continue; }
  if (r.pending > 0) problems.push(`SKIPPED tests: ${r.file} has ${r.pending} pending test(s). A skipped test is not a passing test; fix it or record it deliberately.`);
  const was = record.passing[r.file];
  if (was === undefined) info.push(`new file ${r.file}: ${r.passing} passing`);
  else if (r.passing < was) problems.push(`FEWER tests: ${r.file} has ${r.passing} passing, ${was} recorded.`);
  else if (r.passing > was) info.push(`more tests in ${r.file}: ${r.passing} (recorded ${was})`);
}
for (const h of record.hostOnly) if (!byFile.has(h)) problems.push(`hostOnly is out of date: ${h} does not exist any more. Remove it from hostOnly.`);
for (const f of Object.keys(record.passing)) if (!byFile.has(f) || byFile.get(f).needsHost) problems.push(`MISSING pure test file: ${f} is recorded (${record.passing[f]} tests) but did not run.`);

// webview-ui tests (export controller script: one PASS line per check; node:test files: "# tests N")
const wv = await run("npm", ["run", "test:pure", "--prefix", "webview-ui"], { shell: true });
const webview = { exportController: (wv.out.match(/^PASS /gm) ?? []).length, nodeTests: Number(/# tests (\d+)/.exec(wv.out)?.[1] ?? 0), skipped: Number(/# skipped (\d+)/.exec(wv.out)?.[1] ?? 0) };
if (wv.code !== 0) problems.push(`FAILED webview-ui tests\n${wv.out.split("\n").slice(-25).join("\n")}`);
if (webview.skipped > 0) problems.push(`SKIPPED webview-ui tests: ${webview.skipped}`);
for (const k of ["exportController", "nodeTests"]) {
  const was = record.webview?.[k];
  if (was === undefined) info.push(`webview ${k}: ${webview[k]} (not recorded)`);
  else if (webview[k] < was) problems.push(`FEWER webview-ui tests: ${k} ${webview[k]}, ${was} recorded.`);
  else if (webview[k] > was) info.push(`more webview-ui tests: ${k} ${webview[k]} (recorded ${was})`);
}

const ran = results.filter((r) => !r.needsHost && r.code === 0);
const total = ran.reduce((n, r) => n + r.passing, 0);
console.log(`pure tests: ${ran.length} files, ${total} passing; webview-ui: ${webview.exportController} + ${webview.nodeTests}`);
console.log(`known host-only (run by "npm test"): ${results.filter((r) => r.needsHost).map((r) => r.file).join(", ") || "none"}`);
for (const i of info) console.log(`note: ${i}`);
if (info.length && !update) console.log("note: the record is behind; run `node scripts/run-pure-tests.mjs --update-baseline` and commit scripts/pure-tests.json");
if (ran.length === 0) problems.push("no pure test ran: the compile step probably did not run");

if (update) {
  if (problems.length) { console.log(`\nNOT updated: fix these first\n${problems.join("\n")}`); process.exit(1); }
  const next = { hostOnly: results.filter((r) => r.needsHost).map((r) => r.file), passing: Object.fromEntries(ran.map((r) => [r.file, r.passing])), webview: { exportController: webview.exportController, nodeTests: webview.nodeTests } };
  await fs.writeFile(RECORD, JSON.stringify(next, null, 1) + "\n");
  console.log(`recorded ${RECORD}`);
  process.exit(0);
}
if (problems.length) { console.log(`\n${problems.length} problem(s):\n${problems.join("\n")}`); process.exit(1); }
