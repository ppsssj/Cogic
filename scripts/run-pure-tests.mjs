// Runs the compiled tests that need no VS Code Host (the PR check). Same mocha timeout as the Host runner (scripts/run-vscode-tests.mjs: 20 s). Each out/test/*.test.js file runs in its own mocha process; a file that cannot even load
// because it needs the `vscode` module is a host test (run by `npm test`, kept out of the PR check) and is only listed. Any other failure fails the check.
// Usage: npm run compile && npm run test:pure
import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const TEST_DIR = path.join(ROOT, "out", "test");
const MOCHA = path.join(ROOT, "node_modules", "mocha", "bin", "mocha.js");

async function collect(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map((e) => (e.isDirectory() ? collect(path.join(dir, e.name)) : e.name.endsWith(".test.js") ? [path.join(dir, e.name)] : [])));
  return nested.flat().sort();
}

function runOne(file) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [MOCHA, "--ui", "tdd", "--timeout", "20000", "--reporter", "dot", file], { cwd: ROOT, env: { ...process.env, FORCE_COLOR: "0" } });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("close", (code) => {
      const needsHost = code !== 0 && /Cannot find module 'vscode'/.test(out);
      const passing = /(\d+) passing/.exec(out);
      resolve({ file: path.relative(TEST_DIR, file), code, needsHost, passing: passing ? Number(passing[1]) : 0, out });
    });
  });
}

const files = await collect(TEST_DIR);
const results = [];
const queue = [...files];
await Promise.all(Array.from({ length: Math.max(2, Math.min(4, os.cpus().length)) }, async () => {
  while (queue.length) results.push(await runOne(queue.shift()));
}));
results.sort((a, b) => a.file.localeCompare(b.file));

const failed = results.filter((r) => r.code !== 0 && !r.needsHost);
const host = results.filter((r) => r.needsHost);
const ran = results.filter((r) => r.code === 0);
console.log(`pure tests: ${ran.length} files, ${ran.reduce((n, r) => n + r.passing, 0)} passing`);
console.log(`host-only (need the VS Code Host, run by "npm test"): ${host.length} files`);
if (process.env.PURE_TESTS_VERBOSE) for (const r of host) console.log(`  host-only  ${r.file}`);
for (const r of failed) console.log(`\nFAILED ${r.file}\n${r.out.split("\n").slice(-25).join("\n")}`);
if (ran.length === 0) { console.log("no pure test ran: the compile step probably did not run"); process.exit(1); }
process.exit(failed.length ? 1 : 0);
