import * as assert from "assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { analyzeWorkspaceDepth } from "../analyzer/depth";
import { changedDependency, DependencyRecorder } from "../analyzer/dependencyRecorder";

// A cached analysis result may be served only while every disk answer it was built from is unchanged.
suite("Analysis result dependencies", () => {
  const roots: string[] = [];
  teardown(() => { for (const root of roots.splice(0)) { fs.rmSync(root, { recursive: true, force: true }); } });

  function project(depth = 2) {
    const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "cogic-deps-")));
    roots.push(root);
    const at = (file: string) => path.join(root, file);
    const put = (file: string, text: string) => { fs.mkdirSync(path.dirname(at(file)), { recursive: true }); fs.writeFileSync(at(file), text); };
    const remove = (file: string) => fs.rmSync(at(file), { recursive: true, force: true });
    put("src/helper.ts", "export function helper() { return 1; }\n");
    put("src/main.ts", 'import { helper } from "./helper";\nimport { lib } from "plainlib";\nexport function main() { helper(); lib(); return depFn(); }\n');
    put("tsconfig.json", JSON.stringify({ compilerOptions: { moduleResolution: "node" }, include: ["src"] }));
    fs.mkdirSync(at("node_modules/@types"), { recursive: true });
    const analyze = async () => {
      const recorder = new DependencyRecorder();
      const result = await analyzeWorkspaceDepth({
        code: fs.readFileSync(at("src/main.ts"), "utf8"), fileName: at("src/main.ts"), languageId: "typescript",
        traceMode: false, traceScope: "current-depth", graphDepth: depth, workspaceRoot: root,
        filePaths: [at("src/main.ts"), at("src/helper.ts")], cacheEnabled: true, recorder,
        readFile: async (file) => fs.readFileSync(file, "utf8"),
      });
      return { stamp: recorder.snapshot(), unresolved: (result.diagnostics ?? []).map((d) => d.message).filter((m) => /depFn|plainlib/.test(m)).length };
    };
    return { put, remove, analyze };
  }
  const types = "node_modules/@types/projectdep/index.d.ts";
  const lib = "node_modules/plainlib/index.d.ts";
  const declaration = "declare function depFn(): number;\n";
  const libDeclaration = "export declare function lib(): void;\n";

  test("nothing changed: the stamp holds, also after a change the analysis never looked at", async () => {
    const t = project();
    t.put(types, declaration);
    t.put(lib, libDeclaration);
    const { stamp } = await t.analyze();
    assert.strictEqual(changedDependency(stamp), undefined);
    t.put("node_modules/unused/index.js", "module.exports = 1;\n");
    t.put("notes.txt", "unrelated\n");
    assert.strictEqual(changedDependency(stamp), undefined);
  });

  test("a type package installed, removed as a folder and installed again each invalidate the result before it", async () => {
    const t = project();
    const empty = await t.analyze();
    assert.strictEqual(empty.unresolved, 2);
    t.put(types, declaration);
    t.put(lib, libDeclaration);
    assert.ok(changedDependency(empty.stamp), "install");
    const installed = await t.analyze();
    assert.strictEqual(installed.unresolved, 0);
    t.remove("node_modules/@types/projectdep");
    assert.ok(changedDependency(installed.stamp), "@types folder removed");
    const removed = await t.analyze();
    assert.strictEqual(removed.unresolved, 1);
    t.put(types, declaration);
    assert.ok(changedDependency(removed.stamp), "installed again");
  });

  test("a non-@types package: folder removal, rename and an edited declaration invalidate", async () => {
    const t = project();
    t.put(lib, libDeclaration);
    const first = await t.analyze();
    t.put(lib, "export declare function lib(value: number): void;\n");
    assert.ok(changedDependency(first.stamp), "edited");
    const second = await t.analyze();
    t.remove("node_modules/plainlib");
    assert.ok(changedDependency(second.stamp), "folder removed");
    const third = await t.analyze();
    t.put("node_modules/plainlib/package.json", JSON.stringify({ types: "api.d.ts" }));
    t.put("node_modules/plainlib/api.d.ts", libDeclaration);
    assert.ok(changedDependency(third.stamp), "created with another entry file");
  });

  test("a workspace file reached only through depth expansion is a dependency", async () => {
    const t = project();
    const { stamp } = await t.analyze();
    t.remove("src/helper.ts");
    assert.ok(changedDependency(stamp));
  });
});
