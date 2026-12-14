// PIT-02A: which @types does the product analyzer put into its Program, and does that depend on process.cwd()?
// Runs the unmodified analyzer (bundled from src) on a temporary project, without VS Code. Usage: node types-resolution.mjs [out.json]
import fs from "node:fs";
import os from "node:os";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const checkout = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const ts = require(path.join(checkout, "node_modules", "typescript"));
const { buildSync } = require(path.join(checkout, "webview-ui", "node_modules", "esbuild"));
let bundle = buildSync({ absWorkingDir: checkout, entryPoints: ["src/analyzer/analyze.ts"], bundle: true, format: "cjs", platform: "node", external: ["typescript"], write: false }).outputFiles[0].text;
// FIX_PROBE=1: the proposed fix applied to the in-memory bundle only (src is not modified): pass the tsconfig path as configFileName.

// Each case runs in its own process: ts.sys memoizes the current directory on first use.
if (process.env.FIX_PROBE) {
  const pattern = /(parseJsonConfigFileContent\(\s*cfg\.config,\s*[\w$.]+,\s*configDir)(\s*\))/;
  if (!pattern.test(bundle)) throw new Error("fix probe: call site not found");
  bundle = bundle.replace(pattern, "$1, void 0, tsconfigPath$2");
}
const root = process.env.CASE_ROOT ?? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cogic-types-")));
const write = (file, text) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), text); };
const types = (dir, name) => write(`${dir}/node_modules/@types/${name}/index.d.ts`, `declare const ${name}Global: number;\n`);
if (!process.env.CASE) {
  types("project", "projectdep");   // a legitimate dependency of the analyzed project
  types("elsewhere", "foreigndep"); // belongs to an unrelated directory
  write("project/src/main.ts", "export function main() { return projectdepGlobal; }\n");
}

const run = (cwd, extra) => {
  write("project/tsconfig.json", JSON.stringify({ compilerOptions: { strict: true, ...extra }, include: ["src"] }));
  process.chdir(path.join(root, cwd));
  let program;
  const createProgram = ts.createProgram;
  const spy = { ...ts, createProgram: (...args) => (program = createProgram(...args)) };
  const m = { exports: {} };
    new Function("require", "module", "exports", bundle)((id) => (id === "typescript" ? spy : require(id)), m, m.exports);
    const file = path.join(root, "project/src/main.ts");
    const result = m.exports.analyzeWithWorkspace({ active: { fileName: file, languageId: "typescript", code: fs.readFileSync(file, "utf8") }, workspaceRoot: path.join(root, "project"), filePaths: [file], cacheEnabled: false });
    const included = program.getSourceFiles().map((f) => /node_modules\/@types\/(\w+)/.exec(f.fileName)?.[1]).filter(Boolean);
    return { cwd, tsconfigExtra: extra, atTypesInProgram: included, configFilePathSet: Boolean(program.getCompilerOptions().configFilePath),
      unresolvedName: program.getSemanticDiagnostics().some((d) => d.code === 2304), graphNodes: result.graph?.nodes.length ?? null };
};
if (process.env.CASE) {
  const [cwd, extra] = JSON.parse(process.env.CASE);
  console.log(JSON.stringify(run(cwd, extra)));
  process.exit(0);
}
const cases = [["project", {}], ["elsewhere", {}], ["elsewhere", { types: [] }], ["elsewhere", { types: ["projectdep"] }], ["elsewhere", { typeRoots: ["./node_modules/@types"] }]]
  .map((item) => JSON.parse(execFileSync(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, CASE: JSON.stringify(item), CASE_ROOT: root }, encoding: "utf8" })));
// Reference: what tsc itself does for the same config from the unrelated directory.
write("project/tsconfig.json", JSON.stringify({ compilerOptions: { strict: true }, include: ["src"] }));
process.chdir(path.join(root, "elsewhere"));
const tsconfig = path.join(root, "project/tsconfig.json");
const parsed = ts.parseJsonConfigFileContent(ts.readConfigFile(tsconfig, ts.sys.readFile).config, ts.sys, path.dirname(tsconfig), undefined, tsconfig);
const reference = ts.createProgram(parsed.fileNames, parsed.options).getSourceFiles().map((f) => /node_modules\/@types\/(\w+)/.exec(f.fileName)?.[1]).filter(Boolean);
process.chdir(os.tmpdir());
fs.rmSync(root, { recursive: true, force: true });
const out = { fixProbe: Boolean(process.env.FIX_PROBE), typescript: ts.version, analyzer: cases, referenceWithConfigFileName: reference };
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
