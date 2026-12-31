import * as assert from "assert";
import * as os from "os";
import * as path from "path";
import { analyzeWorkspaceDepth } from "../analyzer/depth";
import { detailContentOf, drawnLines } from "../shared/focusDetail";
import type { GraphPayload } from "../shared/protocol";

// Q1: the JSX a function writes is kept as an outline on its node (the survey's ContentLayout: Header and Menu grouped by a Fragment inside main, Footer beside it); the graph itself
// (nodes, relations) is the same with or without it.
const LAYOUT = [
  "import { Header, Menu, Footer } from './components';",
  "",
  "export function ContentLayout() {",
  "  return (",
  "    <main>",
  "      <>",
  "        <Header />",
  "        <Menu />",
  "      </>",
  "      <Footer />",
  "    </main>",
  "  );",
  "}",
].join("\n");
const COMPLEX = [
  "export function List({ items, ok }: { items: string[]; ok: boolean }) {",
  "  if (!items.length) return <p>none</p>;",
  "  const Inner = () => <i />;",
  "  return (",
  "    <ul>",
  "      {ok && <li>a</li>}",
  "      {ok ? <b /> : <u />}",
  "      {items.map((x) => <li key={x}><Inner /></li>)}",
  "    </ul>",
  "  );",
  "}",
  "export const Arrow = () => <React.Fragment><span /></React.Fragment>;",
  "export function NoJsx() { return 1; }",
].join("\n");

async function analyse(code: string, name: string): Promise<GraphPayload> {
  const file = path.join(os.tmpdir(), name);
  const r = await analyzeWorkspaceDepth({ code, fileName: file, languageId: "typescriptreact", traceMode: false, graphDepth: 1, traceScope: "current-depth", workspaceRoot: os.tmpdir(), filePaths: [file], cacheEnabled: false, readFile: async () => code } as never);
  return r.graph as GraphPayload;
}

suite("Q1 JSX outline of a function", function () {
  this.timeout(60_000);
  test("ContentLayout: main > fragment > Header, Menu; Footer beside the fragment; component, fragment and element told apart", async () => {
    const g = await analyse(LAYOUT, "q1-layout.tsx");
    const n = g.nodes.find((x) => x.name === "ContentLayout")!;
    assert.deepStrictEqual(n.jsxOutline?.items.map((i) => [i.depth, i.kind, i.tag]), [[0, "element", "main"], [1, "fragment", "<>"], [2, "component", "Header"], [2, "component", "Menu"], [1, "component", "Footer"]]);
    assert.deepStrictEqual(n.jsxOutline?.items.map((i) => i.line), [5, 6, 7, 8, 10]);
  });

  test("nothing new in the graph: no node for a JSX element, no relation from the outline", async () => {
    const g = await analyse(LAYOUT, "q1-layout2.tsx");
    assert.deepStrictEqual(g.nodes.map((x) => x.kind).sort(), ["file", "function"]);
    assert.strictEqual(g.edges.length, 0);
  });

  test("conditional, repeated and several returned trees are marked, both branches listed, nothing implied", async () => {
    const g = await analyse(COMPLEX, "q1-complex.tsx");
    const list = g.nodes.find((x) => x.name === "List")!.jsxOutline!.items;
    assert.deepStrictEqual(list.map((i) => [i.depth, i.tag, i.via ?? ""]), [
      [0, "p", ""], [0, "ul", ""], [1, "li", "ok &&"], [1, "b", "ok ?"], [1, "u", "ok ?"], [1, "li", "items.map(…)"], [2, "Inner", ""],
    ]);
  });

  test("a nested named function keeps its own JSX; an arrow component and React.Fragment are read; a function without JSX has none", async () => {
    const g = await analyse(COMPLEX, "q1-complex2.tsx");
    assert.strictEqual(g.nodes.find((x) => x.name === "List")!.jsxOutline!.items.some((i) => i.tag === "i"), false);
    assert.deepStrictEqual(g.nodes.find((x) => x.name === "Arrow")?.jsxOutline?.items.map((i) => [i.kind, i.tag]), [["fragment", "React.Fragment"], ["element", "span"]]);
    assert.strictEqual(g.nodes.find((x) => x.name === "NoJsx")?.jsxOutline, undefined);
  });

  test("Focus Detail: folded by default (one line), the outline only when opened, indented; the cap and the 'more' line apply", async () => {
    const g = await analyse(LAYOUT, "q1-layout3.tsx");
    const n = g.nodes.find((x) => x.name === "ContentLayout")!;
    assert.deepStrictEqual(detailContentOf(n)!.lines.filter((l) => l.kind.startsWith("jsx")).map((l) => l.text), ["+ JSX structure (5)"]);
    const open = detailContentOf(n, { jsxOpen: true })!.lines.filter((l) => l.kind.startsWith("jsx")).map((l) => l.text);
    assert.deepStrictEqual(open, ["- JSX structure (5)", "  <main>", "    <>", "      <Header />", "      <Menu />", "    <Footer />"]);
    const many = { ...n, jsxOutline: { items: Array.from({ length: 30 }, (_, i) => ({ kind: "element" as const, tag: "li", depth: 1, line: i + 1, column: 1 })) } };
    const lines = drawnLines(detailContentOf(many, { jsxOpen: true })!);
    assert.strictEqual(lines.length, 12);
    assert.match(lines[11].text, /\.\.\. \d+ more/);
  });
});
