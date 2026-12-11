// Shared helpers for the R01/R02/R04 harnesses. Loads the v0.2.0 modules compiled out-of-tree by tsc (EVAL_OUT).
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const OUT = process.env.EVAL_OUT;
if (!OUT) throw new Error("set EVAL_OUT to the tsc output dir of v0.2.0 src");
const NM = process.env.EVAL_NODE_MODULES;
if (NM) require("module").globalPaths.push(NM), (process.env.NODE_PATH = NM, require("module")._initPaths());
exports.load = (rel) => require(path.join(OUT, rel));
exports.hash = (o) => crypto.createHash("sha256").update(JSON.stringify(o)).digest("hex");
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".git", "dist", "out", ".vscode-test"].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(e.name) && !/\.d\.ts$/.test(e.name)) out.push(p);
  }
  return out;
}
exports.walk = walk;
exports.analyze = async (root, activeFile, depth) => {
  const { analyzeWorkspaceDepth } = exports.load("analyzer/depth.js");
  const code = fs.readFileSync(activeFile, "utf8");
  const t0 = process.hrtime.bigint();
  const res = await analyzeWorkspaceDepth({
    code, fileName: activeFile, languageId: /\.tsx?$/.test(activeFile) ? "typescript" : "javascript",
    traceMode: false, graphDepth: depth, traceScope: "single-file", workspaceRoot: root, filePaths: walk(root), cacheEnabled: true,
    readFile: async (f) => fs.readFileSync(f, "utf8"),
  });
  return { res, ms: Number(process.hrtime.bigint() - t0) / 1e6 };
};
