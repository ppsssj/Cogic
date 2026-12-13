// Child process of types.test.mjs: one process per cwd, because ts.sys memoizes the current directory.
// Runs the steps of SPEC against the bundled analyzer and prints what each analysis saw.
const fs = require("fs");
const path = require("path");
const ts = require(process.env.TS_PATH);

const spec = JSON.parse(fs.readFileSync(0, "utf8"));
let program;
const spy = { ...ts, createProgram: (...args) => (program = ts.createProgram(...args)) };
const mod = { exports: {} };
new Function("require", "module", "exports", fs.readFileSync(spec.bundle, "utf8"))((id) => (id === "typescript" ? spy : require(id)), mod, mod.exports);
const analyzer = mod.exports;

const root = spec.root.split(path.sep).join("/");
const rootPattern = new RegExp(root.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\//g, "(?:/|\\\\\\\\)"), "gi");
const portable = (value) => JSON.parse(JSON.stringify(value ?? null).replace(rootPattern, "<root>"));
const sorted = (list) => [...(list ?? [])].map((item) => JSON.stringify(item)).sort().map((item) => JSON.parse(item));

(async () => {
  const results = [];
  for (const step of spec.steps) {
    for (const [file, text] of Object.entries(step.write ?? {})) {
      fs.mkdirSync(path.dirname(path.join(spec.root, file)), { recursive: true });
      fs.writeFileSync(path.join(spec.root, file), text);
    }
    if (!step.api) { continue; }
    const workspaceRoot = step.workspaceRoot ? path.join(spec.root, step.workspaceRoot) : null;
    const fileName = step.untitled ? "Untitled-1" : path.join(spec.root, step.file);
    const code = step.untitled ?? fs.readFileSync(fileName, "utf8");
    const filePaths = (step.filePaths ?? [step.file]).filter(Boolean).map((f) => path.join(spec.root, f));
    const common = { debug: undefined, cacheEnabled: step.cache ?? false };
    let result;
    if (step.api === "single") {
      result = analyzer.analyzeActiveFile({ code, fileName, languageId: "typescript", ...common });
    } else if (step.api === "workspace") {
      result = analyzer.analyzeWorkspaceActive({ active: { code, fileName, languageId: "typescript" }, workspaceRoot, filePaths, ...common });
    } else {
      result = await analyzer.analyzeWorkspaceDepth({ code, fileName, languageId: "typescript", graphDepth: 3, traceMode: false, traceScope: "workspace",
        workspaceRoot, filePaths, readFile: async (f) => fs.readFileSync(f, "utf8"), programSession: step.session, ...common });
    }
    const declarations = program.getSourceFiles().map((f) => f.fileName).filter((f) => f.startsWith(root) && f.endsWith(".d.ts"));
    results.push(portable({
      declarations: declarations.map((f) => f.slice(root.length + 1)).sort(),
      // every semantic diagnostic of the analysed file, not only the ones the product shows
      diagnostics: program.getSemanticDiagnostics(program.getSourceFiles().find((f) => path.resolve(f.fileName) === path.resolve(fileName)))
        .map((d) => `${d.code}: ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`).sort(),
      productDiagnostics: sorted(result.diagnostics),
      nodes: sorted(result.graph?.nodes),
      edges: sorted(result.graph?.edges),
      calls: sorted(result.calls),
      meta: result.meta ?? null,
    }));
  }
  process.stdout.write(JSON.stringify(results));
})();
