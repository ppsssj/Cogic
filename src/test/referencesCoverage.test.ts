import * as assert from "assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { analyzeWithWorkspace } from "../analyzer/analyze";
import type { GraphPayload } from "../shared/protocol";

// References that C1 already defines but the analyzer did not extract:
// D1 targets in another file, D2 references inside an anonymous callback, D3 module top-level code.
suite("References coverage (D1 cross-file, D2 anonymous callback, D3 top-level)", function () {
  this.timeout(30_000);

  function analyze(files: Record<string, string>, active: string) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "codegraph-references-"));
    const paths: string[] = [];
    for (const [name, code] of Object.entries(files)) {
      const p = path.join(root, name);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, code, "utf8");
      paths.push(p);
    }
    const activePath = path.join(root, active);
    const result = analyzeWithWorkspace({
      active: { fileName: activePath, languageId: active.endsWith(".tsx") ? "typescriptreact" : "typescript", code: files[active] },
      workspaceRoot: root,
      filePaths: paths,
      cacheEnabled: false,
    });
    return result.graph;
  }

  /** Edges of a kind as "sourceName -> targetName [targetFile]" (file nodes are named "<file>"). */
  function edges(graph: GraphPayload, kind: string) {
    const byId = new Map(graph.nodes.map((n) => [n.id, n]));
    return graph.edges
      .filter((e) => e.kind === kind)
      .map((e) => {
        const s = byId.get(e.source)!;
        const t = byId.get(e.target)!;
        const sName = s.kind === "file" ? "<file>" : s.name;
        const tName = t.name.replace(/ \(.*\)( \[lib\])?$/, "");
        return `${sName} -> ${tName} [${path.basename(t.file)}]`;
      })
      .sort();
  }

  const handlers = `export function handler() {}\nexport const unused = () => 1;\nexport interface Payload { id: number }\n`;

  test("D1: a reference to a function declared in another file", () => {
    const graph = analyze({
      "handlers.ts": handlers,
      "main.ts": `import { handler } from "./handlers";\n\nfunction register() {\n  const callbacks = [handler];\n  return callbacks;\n}\nexport { register };\n`,
    }, "main.ts");
    assert.deepStrictEqual(edges(graph, "references"), ["register -> handler [handlers.ts]"]);
  });

  test("D2: a reference inside an anonymous callback belongs to the enclosing owner", () => {
    const graph = analyze({
      "main.ts": `function handler() {}\n\nfunction process() {\n  [1, 2].forEach(() => {\n    const callback = handler;\n    return callback;\n  });\n}\nexport { process };\n`,
    }, "main.ts");
    assert.deepStrictEqual(edges(graph, "references"), ["process -> handler [main.ts]"]);
  });

  test("D3: module top-level references, same file and other file, come from the file node", () => {
    const same = analyze({ "main.ts": `function handler() {}\n\nexport const callbacks = [handler];\n` }, "main.ts");
    assert.deepStrictEqual(edges(same, "references"), ["<file> -> handler [main.ts]"]);
    const other = analyze({
      "handlers.ts": handlers,
      "main.ts": `import { handler } from "./handlers";\n\nexport const callbacks = [handler];\n`,
    }, "main.ts");
    assert.deepStrictEqual(edges(other, "references"), ["<file> -> handler [handlers.ts]"]);
  });

  test("no references for direct calls, unused or aliased import names, export specifiers, shadowed names, plain variables; duplicates collapse", () => {
    const graph = analyze({
      "handlers.ts": handlers,
      "other.ts": `export function handler() {}\n`,
      "main.ts": [
        `import { handler, unused, Payload } from "./handlers";`,
        `import { handler as otherHandler } from "./other";`,
        `const plain = 1;`,
        `function direct() { handler(); handler(); }`,
        `function shadow() { const handler = 2; return handler + plain; }`,
        `function twice() { const list = [handler, handler]; return list; }`,
        `function typed(p: Payload) { return p.id; }`,
        `function aliased() { return [otherHandler]; }`,
        `export { direct, shadow, twice, typed, aliased };`,
      ].join("\n"),
    }, "main.ts");
    assert.deepStrictEqual(edges(graph, "references"), [
      "aliased -> handler [other.ts]",
      "twice -> handler [handlers.ts]",
      "typed -> Payload [handlers.ts]",
    ]);
    assert.deepStrictEqual(edges(graph, "calls"), ["direct -> handler [handlers.ts]"]);
  });

  test("a JSX tag of a component in another file stays a JSX call, not a reference", () => {
    const graph = analyze({
      "Card.tsx": `export function Card() { return null; }\n`,
      "main.tsx": `import { Card } from "./Card";\n\nexport function Page() {\n  return <Card />;\n}\n`,
    }, "main.tsx");
    assert.deepStrictEqual(edges(graph, "references"), []);
  });
});
