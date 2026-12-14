// PIT-02B: type lookup of the analyzer must depend on the analysed project, not on the process cwd.
// Run: node --test e2e/pit-02b/types.test.mjs        Negative control: ANALYZER_SRC=<src of 28db3d1> (same command)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const checkout = path.resolve(HERE, "..", "..");
const require = createRequire(import.meta.url);
const { buildSync } = require(path.join(checkout, "webview-ui", "node_modules", "esbuild"));
const source = path.resolve(process.env.ANALYZER_SRC ?? path.join(checkout, "src"));

let temp, bundle;
before(() => {
  temp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "cogic-types-")));
  bundle = path.join(temp, "analyzer.cjs");
  buildSync({ stdin: { contents: `export * from "./analyzer/index"; export { analyzeWorkspaceDepth } from "./analyzer/depth";`, resolveDir: source, loader: "ts" },
    bundle: true, format: "cjs", platform: "node", external: ["typescript"], outfile: bundle, logLevel: "silent" });
});
after(() => fs.rmSync(temp, { recursive: true, force: true }));

const json = JSON.stringify;
const types = (at, name, text) => ({ [`${at}/node_modules/@types/${name}/index.d.ts`]: text });
const MAIN = `import { ext } from "extlib";
import { helper } from "./helper";
export function main() { ext(); const n: number = depFn(); return helper(n); }
`;
function project(at, tsconfig) {
  return {
    ...types(at, "projectdep", "declare function depFn(): number;\n"),
    [`${at}/node_modules/extlib/package.json`]: json({ name: "extlib", version: "1.0.0", types: "index.d.ts" }),
    [`${at}/node_modules/extlib/index.d.ts`]: "export declare function ext(): void;\n",
    [`${at}/src/main.ts`]: MAIN,
    [`${at}/src/helper.ts`]: "export function helper(n: number) { return n + depFn(); }\n",
    ...(tsconfig === null ? {} : { [`${at}/tsconfig.json`]: json(tsconfig ?? { compilerOptions: { strict: true }, include: ["src"] }) }),
  };
}
// "install" stands for the VS Code install directory; both foreign folders declare a conflicting depFn.
const FOREIGN = { ...types("elsewhere", "foreigndep", "declare function depFn(): string;\n"), ...types("install", "installdep", "declare function depFn(): boolean;\n"), "empty/keep": "" };
const FILES = ["proj/src/main.ts", "proj/src/helper.ts"];
const workspace = (extra = {}) => ({ api: "workspace", workspaceRoot: "proj", file: FILES[0], filePaths: FILES, ...extra });

let serial = 0;
/** Writes the files into a fresh root and runs the steps in a process whose cwd is `<root>/<cwd>`. */
function run(files, cwd, steps) {
  const root = path.join(temp, `case${serial++}`);
  for (const [file, text] of Object.entries({ ...FOREIGN, ...files })) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
  fs.mkdirSync(path.join(root, cwd), { recursive: true });
  return JSON.parse(execFileSync(process.execPath, [path.join(HERE, "runner.cjs")], {
    cwd: path.join(root, cwd), encoding: "utf8", input: json({ root, bundle, steps }),
    env: { ...process.env, TS_PATH: path.join(checkout, "node_modules", "typescript") },
  }));
}
const atTypes = (r) => r.declarations.map((d) => /@types\/(\w+)/.exec(d)?.[1] ?? (/custom-types\/(\w+)/.exec(d)?.[1])).filter(Boolean);
const unresolved = (r) => r.diagnostics.filter((d) => d.startsWith("2304:"));

test("T01 the whole result is the same from the project, an unrelated folder, an install folder and an empty folder", () => {
  const [base, ...others] = ["proj", "elsewhere", "install", "empty"].map((cwd) => run(project("proj"), cwd, [workspace(), { api: "depth", workspaceRoot: "proj", file: FILES[0], filePaths: FILES, session: true }]));
  for (const other of others) { assert.deepEqual(other, base); }
});

test("T02 T03 project @types and external modules are used, unrelated @types are not", () => {
  const [r] = run(project("proj"), "elsewhere", [workspace()]);
  assert.deepEqual(atTypes(r), ["projectdep"]);
  assert.ok(r.declarations.includes("proj/node_modules/extlib/index.d.ts"));
  assert.deepEqual(unresolved(r), []);
  const relations = json([r.nodes, r.edges, r.calls]);
  assert.match(relations, /extlib\/index\.d\.ts/);
  assert.match(relations, /@types\/projectdep\/index\.d\.ts/);
  assert.doesNotMatch(relations, /foreigndep|installdep/);
});

const two = (compilerOptions) => ({ ...project("proj", { compilerOptions: { strict: true, ...compilerOptions }, include: ["src"] }), ...types("proj", "otherdep", "declare const other: number;\n") });

test("T04 explicit types selects from the project", () => {
  const [r] = run(two({ types: ["projectdep"] }), "elsewhere", [workspace()]);
  assert.deepEqual(atTypes(r), ["projectdep"]);
  assert.deepEqual(unresolved(r), []);
});

test("T05 types: [] includes none", () => {
  const [r] = run(two({ types: [] }), "elsewhere", [workspace()]);
  assert.deepEqual(atTypes(r), []);
  assert.equal(unresolved(r).length, 1);
});

test("T06 explicit typeRoots replaces the default roots", () => {
  const files = { ...project("proj", { compilerOptions: { typeRoots: ["./custom-types"] }, include: ["src"] }), "proj/custom-types/customdep/index.d.ts": "declare function depFn(): number;\n" };
  const [r] = run(files, "elsewhere", [workspace()]);
  assert.deepEqual(atTypes(r), ["customdep"]);
  assert.deepEqual(unresolved(r), []);
});

test("T07a inherited types and typeRoots", () => {
  const byTypes = { ...two({}), "proj/config/base.json": json({ compilerOptions: { types: ["projectdep"] } }), "proj/tsconfig.json": json({ extends: "./config/base.json", include: ["src"] }) };
  assert.deepEqual(atTypes(run(byTypes, "elsewhere", [workspace()])[0]), ["projectdep"]);
  const byRoots = { ...project("proj"), "proj/shared/types/customdep/index.d.ts": "declare function depFn(): number;\n",
    "proj/config/base.json": json({ compilerOptions: { typeRoots: ["../shared/types"] } }), "proj/tsconfig.json": json({ extends: "./config/base.json", include: ["src"] }) };
  const [r] = run(byRoots, "elsewhere", [workspace()]);
  assert.ok(r.declarations.includes("proj/shared/types/customdep/index.d.ts"));
  assert.deepEqual(unresolved(r), []);
});

test("T07b a solution config still merges its referenced configs", () => {
  const solution = { files: [], references: [{ path: "./tsconfig.app.json" }] };
  const files = { ...two({}), "proj/tsconfig.json": json(solution), "proj/tsconfig.app.json": json({ compilerOptions: { types: ["projectdep"], noUnusedLocals: true }, include: ["src"] }),
    "proj/src/main.ts": MAIN + "function f() { const unused = 1; }\n" };
  const [r] = run(files, "elsewhere", [workspace()]);
  assert.deepEqual(atTypes(r), ["projectdep"]);
  assert.ok(r.diagnostics.some((d) => d.startsWith("6133:")), "the referenced config's options must apply: " + r.diagnostics);
});

test("T07c references without settings keep the project's types", () => {
  const files = { ...project("proj", { files: [], references: [{ path: "./tsconfig.app.json" }] }), "proj/tsconfig.app.json": json({ include: ["src"] }) };
  const [r] = run(files, "elsewhere", [workspace()]);
  assert.deepEqual(atTypes(r), ["projectdep"]);
});

test("T08 without tsconfig.json the lookup starts at the workspace", () => {
  const results = ["proj", "elsewhere"].map((cwd) => run(project("proj", null), cwd, [workspace()])[0]);
  assert.deepEqual(results[1], results[0]);
  assert.deepEqual(atTypes(results[1]), ["projectdep"]);
  assert.equal(results[1].meta.usedTsconfig, false);
});

test("T09 single file: lookup starts at the file; an untitled buffer gets no automatic types", () => {
  const [single, untitled] = run(project("proj"), "elsewhere", [{ api: "single", file: FILES[0] }, { api: "single", untitled: "export function u() { return depFn(); }\n" }]);
  assert.deepEqual(atTypes(single), ["projectdep"]);
  assert.deepEqual(atTypes(untitled), []);
});

test("T09 multi-root: each workspace root brings its own types", () => {
  const files = { ...project("proj"), ...project("second"), ...types("second", "seconddep", "declare const second: number;\n") };
  const [a, b, crossed] = run(files, "elsewhere", [
    workspace(),
    { api: "workspace", workspaceRoot: "second", file: "second/src/main.ts", filePaths: ["second/src/main.ts", "second/src/helper.ts"] },
    // What the panel does today: the first folder is the root even for a file of another folder.
    workspace({ file: "second/src/main.ts" }),
  ]);
  assert.deepEqual(atTypes(a), ["projectdep"]);
  assert.deepEqual(atTypes(b).sort(), ["projectdep", "seconddep"]);
  assert.ok(crossed.declarations.includes("proj/node_modules/@types/projectdep/index.d.ts"));
  assert.ok(!crossed.declarations.some((d) => d.includes("seconddep")));
});

test("T10 cache and Program session do not change the result, and new or edited types are picked up", () => {
  const depth = (cache, session) => ({ api: "depth", workspaceRoot: "proj", file: FILES[0], filePaths: FILES, cache, session });
  const r = run(project("proj"), "elsewhere", [
    workspace({ cache: false }), workspace({ cache: true }), workspace({ cache: true }),
    depth(false, false), depth(true, false), depth(true, true),
    { write: types("proj", "laterdep", "declare const later: number;\n") }, workspace({ cache: true }),
    { write: types("proj", "projectdep", "declare function depFn(): string; // edited\n") }, workspace({ cache: true }),
  ]);
  assert.deepEqual(r[1], r[0]); assert.deepEqual(r[2], r[0]);
  assert.deepEqual(r[4], r[3]); assert.deepEqual(r[5], r[3]);
  assert.deepEqual(atTypes(r[6]).sort(), ["laterdep", "projectdep"]);
  assert.ok(r[7].diagnostics.some((d) => d.startsWith("2322:")), "edited declaration must be re-read");
});
