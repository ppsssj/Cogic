import * as assert from "assert";
import { PortableIds, escapeXml, findLocalPaths, jsonForHtml, safeHttpsUrl, scrubLabelPath, scrubLocalPaths, stableHash } from "../shared/exportPortable";

suite("P24-B portable ids and escaping", () => {
  test("single root: ids become root-relative, references stay consistent", () => {
    const p = new PortableIds([{ path: "C:\\dev\\proj" }]);
    const a = p.id("file:C:/dev/proj/src/a.ts");
    const b = p.id("C:/dev/proj/src/a.ts#fn");
    assert.strictEqual(a, "file:src/a.ts");
    assert.strictEqual(b, "src/a.ts#fn");
    assert.strictEqual(p.id("file:C:/dev/proj/src/a.ts"), a);
    assert.strictEqual(p.path("c:\\dev\\proj\\src\\a.ts"), "src/a.ts"); // drive letter case-insensitive
  });
  test("two roots with the same relative path never collide", () => {
    const p = new PortableIds([{ path: "/home/u/one" }, { path: "/home/u/two" }]);
    const x = p.id("file:/home/u/one/src/a.ts");
    const y = p.id("file:/home/u/two/src/a.ts");
    assert.notStrictEqual(x, y);
    assert.ok(!/home/.test(x + y));
  });
  test("a nested root wins over its parent", () => {
    const p = new PortableIds([{ path: "/w/repo" }, { path: "/w/repo/packages/lib" }]);
    assert.ok(p.path("/w/repo/packages/lib/x.ts").endsWith("/x.ts") && !p.path("/w/repo/packages/lib/x.ts").includes("packages"));
  });
  test("outside-workspace paths get a deterministic alias without the original path", () => {
    const p = new PortableIds([{ path: "/w/repo" }]);
    const a = p.id("external:/Users/someone/proj/node_modules/x/index.d.ts");
    assert.ok(a.includes("external/") && !a.includes("someone"));
    assert.strictEqual(new PortableIds([{ path: "/w/repo" }]).id("external:/Users/someone/proj/node_modules/x/index.d.ts"), a);
  });
  test("distinct originals that map to the same text get distinct ids", () => {
    const p = new PortableIds([{ path: "/w/r" }]);
    p.assign(["/w/r/a.ts", "/w/r//a.ts", "/w/r/a.ts/"]);
    const set = new Set(["/w/r/a.ts", "/w/r//a.ts", "/w/r/a.ts/"].map((i) => p.id(i)));
    assert.strictEqual(set.size, 3);
  });
  test("unicode, spaces and special characters survive", () => {
    const p = new PortableIds([{ path: "C:/My Projects/프로젝트 #1" }]);
    assert.strictEqual(p.path("C:/My Projects/프로젝트 #1/src/한글.ts"), "src/한글.ts");
  });
  test("scrub and gate find leftovers", () => {
    assert.strictEqual(scrubLocalPaths("at C:\\Users\\me\\x.ts:3").count, 1);
    assert.strictEqual(findLocalPaths("ok /home/zed/code and nothing").length, 1);
    assert.strictEqual(findLocalPaths("src/a.ts#L3").length, 0);
  });
  test("escaping: JSON in HTML cannot close the script; XML drops control chars and bidi overrides", () => {
    const j = jsonForHtml({ n: "</script><img src=x onerror=1>\u2028", t: "<!--" });
    assert.ok(!/[<>&\u2028\u2029]/.test(j));
    assert.strictEqual(JSON.parse(j).n, "</script><img src=x onerror=1>\u2028");
    assert.strictEqual(escapeXml('a<b>&"\'\u0000\u202E'), "a&lt;b&gt;&amp;&quot;&#39;");
  });
  test("urls: only https without credentials", () => {
    assert.strictEqual(safeHttpsUrl("javascript:alert(1)"), null);
    assert.strictEqual(safeHttpsUrl("data:text/html,x"), null);
    assert.strictEqual(safeHttpsUrl("https://tok:x@github.com/a/b"), null);
    assert.ok(safeHttpsUrl("https://github.com/a/b/blob/abc/src/x.ts#L1-L2"));
    assert.strictEqual(stableHash("a"), stableHash("a"));
  });
});

suite("P24-B9 label scrubbing", () => {
  test("shortened absolute folder labels lose the home segment; project-relative labels are untouched", () => {
    assert.strictEqual(scrubLabelPath("home/runner/.../@types/node"), "~/.../@types/node");
    assert.strictEqual(scrubLabelPath("Users/me/.../x"), "~/.../x");
    assert.strictEqual(scrubLabelPath("C:/Users/me/.../x"), "~/.../x");
    assert.strictEqual(scrubLabelPath("<text>home/runner/.../a</text>"), "<text>~/.../a</text>");
    assert.strictEqual(scrubLabelPath("src/home/runner/x"), "src/home/runner/x");
    assert.deepStrictEqual(findLocalPaths("<text>home/runner/.../a</text>", 3).length, 1);
    assert.deepStrictEqual(findLocalPaths(scrubLabelPath("<text>home/runner/.../a</text>"), 3), []);
  });
});

suite("P24-C invisible and override characters", () => {
  const RLO = String.fromCharCode(0x202e), ISO = String.fromCharCode(0x2066), LRM = String.fromCharCode(0x200f), LS = String.fromCharCode(0x2028), BEL = String.fromCharCode(7);
  test("ids lose bidi overrides, control characters and separators once, so every output holds the same id", () => {
    const p = new PortableIds([{ path: "/w/proj" }]);
    const id = p.id("file:/w/proj/src/uni" + RLO + "code.ts:0");
    assert.strictEqual(id, "file:src/unicode.ts:0");
    const cleaned = p.text("a" + ISO + "b" + BEL + "c" + LS + "d" + LRM + "e");
    assert.strictEqual(cleaned, "abcde");
    assert.strictEqual(escapeXml(id), id); // what the SVG writes equals what the JSON holds
  });
  test("two originals that differ only by an invisible character do not collide", () => {
    const p = new PortableIds([{ path: "/w/proj" }]);
    const a = "file:/w/proj/src/a" + RLO + ".ts:0", b = "file:/w/proj/src/a.ts:0";
    p.assign([a, b]);
    assert.notStrictEqual(p.id(a), p.id(b));
  });
});

suite("P24-C path() strips invisible characters too", () => {
  test("a file path field never carries a bidi override", () => {
    const p = new PortableIds([{ path: "/w/proj" }]);
    assert.strictEqual(p.path("/w/proj/src/uni" + String.fromCharCode(0x202e) + "code.ts"), "src/unicode.ts");
  });
});
