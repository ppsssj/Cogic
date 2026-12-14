import * as assert from "assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { analyzeWithWorkspace } from "../analyzer/analyze";

// PIT-02B: automatic @types follow the analysed project, not the process cwd. In this runner the cwd is the
// downloaded VS Code under .vscode-test, so before the fix the repository's own @types leaked into the result.
suite("PIT-02B type resolution context", () => {
  for (const tsconfig of [true, false]) {
    test(`project @types are used and foreign ones are not (${tsconfig ? "tsconfig.json" : "no tsconfig"})`, () => {
      const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "cogic-types-")));
      try {
        const write = (file: string, text: string) => {
          fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
          fs.writeFileSync(path.join(root, file), text);
        };
        write("node_modules/@types/projectdep/index.d.ts", "declare function depFn(): number;\n");
        write("src/main.ts", "export function main() { console.log(1); return depFn(); }\n");
        if (tsconfig) { write("tsconfig.json", JSON.stringify({ include: ["src"] })); }
        const file = path.join(root, "src", "main.ts");
        const { graph } = analyzeWithWorkspace({
          active: { fileName: file, languageId: "typescript", code: fs.readFileSync(file, "utf8") },
          workspaceRoot: root, filePaths: [file], cacheEnabled: false,
        });
        const files = graph.nodes.map((node) => node.file.replace(/\\/g, "/"));
        assert.ok(files.some((f) => f.includes("@types/projectdep/")), `project types: ${files.join(", ")}`);
        const own = root.replace(/\\/g, "/").toLowerCase();
        assert.deepStrictEqual(files.filter((f) => f.includes("/@types/") && !f.toLowerCase().startsWith(own)), []);
      } finally {
        fs.rmSync(root, { recursive: true, force: true });
      }
    });
  }
});
