import * as assert from "assert";
import { PortableIds, findLocalPaths } from "../shared/exportPortable";
import { buildExportSnapshot, graphDataJson, type ExportInput, type ProvenanceFacts } from "../shared/exportSnapshot";
import { buildReportHtml, REPORT_JS } from "../shared/exportReport";
import type { GraphPayload } from "../shared/protocol";

const ROOT = "C:\\dev\\My Proj";
const A = "C:/dev/My Proj/src/a.ts";
const B = "C:/dev/My Proj/src/b.ts";
const EXT = "/Users/someone/node_modules/x/index.d.ts";
const HOSTILE = '</script><img src=x onerror="window.__pwned=1"> \u2028 \u202E';
const range = (a: number, b: number) => ({ start: { line: a, character: 0 }, end: { line: b, character: 0 } });
function graph(): GraphPayload {
  return {
    nodes: [
      { id: `file:${A}`, kind: "file", name: "a.ts", file: A, range: range(0, 20) },
      { id: `${A}#f`, kind: "function", name: HOSTILE, file: A, parentId: `file:${A}`, range: range(1, 3), signature: `(x: string) => void /* ${ROOT}\\secret */` },
      { id: `file:${B}`, kind: "file", name: "b.ts", file: B, range: range(0, 9) },
      { id: `${B}#g`, kind: "function", name: "g", file: B, parentId: `file:${B}`, range: range(2, 4) },
      { id: `external:${EXT}#X`, kind: "external", name: "X", file: EXT, range: range(0, 0) },
    ],
    edges: [
      { id: `calls:${A}#f->${B}#g`, kind: "calls", source: `${A}#f`, target: `${B}#g` },
      { id: `calls:${B}#g->${EXT}#X`, kind: "calls", source: `${B}#g`, target: `external:${EXT}#X` },
    ],
  } as unknown as GraphPayload;
}
const prov: ProvenanceFacts = {
  gitAvailable: true, workspaceRoots: [ROOT],
  repos: [{ index: 0, commit: "abc1234def", hasRemote: true, trackingSince: 1, remote: { host: "github.com", owner: "o", repo: "r", webBase: "https://github.com/o/r" }, containedInUpstream: true }],
  files: [
    { file: A, repoIndex: 0, repoRelative: "src/a.ts", tracked: true, dirty: false, unsavedBuffer: false },
    { file: B, repoIndex: 0, repoRelative: "src/b.ts", tracked: true, dirty: true, unsavedBuffer: false },
  ],
};
function input(over: Partial<ExportInput> = {}): ExportInput {
  return {
    cogicVersion: "0.1.0", exportedAt: "2026-01-01T00:00:00.000Z", renderer: "webgl", roots: [ROOT], graph: graph(),
    identity: { graphRevision: "rev1", graphDepth: 2, analysisAt: 1000 },
    view: { mode: "explorer", semanticLevel: "symbol", semanticSetting: "auto", filter: "all", searchQuery: "", rootTarget: A, focusedIds: [], theme: "dark", collapsedFiles: [], collapsedFolders: [] },
    display: { nodes: [{ id: `${A}#f`, kind: "code" }], edges: [{ id: `agg:${A}->${B}`, source: `${A}#f`, target: `${B}#g`, type: "control", kind: "calls", members: [`calls:${A}#f->${B}#g`] }] },
    provenance: prov, options: { includeProvenance: true }, title: `Cogic graph — ${HOSTILE}`, ...over,
  };
}

suite("P24-B2/B4/B6 snapshot, Graph Data and report", () => {
  test("Graph Data: no local path anywhere, ids unique, no dangling references", () => {
    const s = buildExportSnapshot(input());
    const json = graphDataJson(s);
    assert.deepStrictEqual(findLocalPaths(json, 3), [], "local path left in JSON");
    assert.ok(!json.includes("My Proj") && !json.includes("someone"));
    const ids = new Set(s.graph.nodes.map((n) => n.id));
    assert.strictEqual(ids.size, s.graph.nodes.length);
    for (const e of s.graph.edges) assert.ok(ids.has(e.source) && ids.has(e.target), "dangling edge");
    for (const n of s.graph.nodes) if (n.parent) assert.ok(ids.has(n.parent), "dangling parent");
    assert.strictEqual(s.graph.nodes.length, 5);
    assert.strictEqual(s.graph.edges.length, 2);
    assert.ok(s.presentation.display!.edges[0].members.every((m) => s.graph.edges.some((e) => e.id === m)), "aggregate members must be graph edge ids");
    assert.ok(s.presentation.display!.nodeIds.every((id) => ids.has(id)));
  });
  test("two roots with identical relative paths stay distinct", () => {
    const g = { nodes: [{ id: "file:/w/one/src/a.ts", kind: "file", name: "a", file: "/w/one/src/a.ts", range: range(0, 1) }, { id: "file:/w/two/src/a.ts", kind: "file", name: "a", file: "/w/two/src/a.ts", range: range(0, 1) }], edges: [] } as unknown as GraphPayload;
    const s = buildExportSnapshot(input({ graph: g, roots: ["/w/one", "/w/two"], display: null, provenance: null }));
    assert.strictEqual(new Set(s.graph.nodes.map((n) => n.id)).size, 2);
    assert.strictEqual(new Set(s.graph.nodes.map((n) => n.file)).size, 2);
  });
  test("provenance: states are conservative and links only for matching files", async () => {
    const s = buildExportSnapshot(input());
    const a = s.provenance.files.find((f) => f.file === "src/a.ts")!;
    const b = s.provenance.files.find((f) => f.file === "src/b.ts")!;
    assert.strictEqual(a.state, "verified");
    assert.strictEqual(b.state, "modified");
    assert.strictEqual(s.provenance.state, "modified");
    const r = await buildReportHtml(s, { svg: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 10 10\"></svg>" });
    const data = JSON.parse(r.html.match(/id="cogic-data">([\s\S]*?)<\/script>/)![1]);
    const fn = s.graph.nodes.find((n) => n.name.startsWith("</script"))!;
    assert.strictEqual(data.links[fn.id].url, "https://github.com/o/r/blob/abc1234def/src/a.ts#L2-L4");
    const g = s.graph.nodes.find((n) => n.name === "g")!;
    assert.strictEqual(data.links[g.id].url, null);
  });
  test("provenance not included / git unavailable", () => {
    assert.strictEqual(buildExportSnapshot(input({ options: { includeProvenance: false } })).provenance.state, "not-included");
    const s = buildExportSnapshot(input({ provenance: null }));
    assert.strictEqual(s.provenance.state, "unavailable");
    assert.ok(/unavailable/i.test(s.provenance.summary));
  });
  test("mode contracts are stated", () => {
    const run = (mode: ExportInput["view"]["mode"]) => buildExportSnapshot(input({ view: { ...input().view, mode } })).limitations.join(" ");
    assert.ok(/not a complete execution trace/.test(run("runtime")));
    assert.ok(/Execution outside the samples is unknown/.test(run("compare")));
    assert.ok(/limited sample/.test(run("static")));
    assert.ok(/not an assessment of the whole repository/.test(run("architecture")));
  });
  test("report: self-contained, CSP hash matches the script, data cannot break out, nothing local", async () => {
    const s = buildExportSnapshot(input({ view: { ...input().view, mode: "runtime" }, observation: { snapshots: 2, observedAts: [], matchesStatic: 3, runtimeOnly: 1, staticOnly: 9, possiblyObservedStaticRelations: 2, unresolvedObservations: 4 } }));
    const { html } = await buildReportHtml(s, { svg: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 10 10\"><g data-node-id=\"x\"></g></svg>" });
    assert.deepStrictEqual(findLocalPaths(html, 3), []);
    assert.strictEqual((html.match(/<\/script/gi) ?? []).length, 2);
    assert.ok(!/<script[^>]+src=|<link |@import|https?:\/\/(?!github\.com\/o\/r\/blob)[^"'\s<)]*\.(js|css|woff)/i.test(html), "external resource reference");
    assert.ok(!html.includes("onerror=\"window"), "raw handler attribute");
    const dataBlock = html.match(/id="cogic-data">([\s\S]*?)<\/script>/)![1];
    assert.ok(!/[<>&\u2028\u2029]/.test(dataBlock));
    // P24-C: override/invisible characters are removed from ids and names once (a bidi override in a file name would otherwise reorder the text a reader sees, and the
    // id would differ between the picture and the data). Markup characters stay in the data and are escaped at each output boundary.
    const hostileName = JSON.parse(dataBlock).nodes.find((n: { name: string }) => n.name.startsWith("</script")).name as string;
    assert.ok(!hostileName.includes(String.fromCharCode(0x202e)) && hostileName.startsWith("</script"), "override characters removed, markup kept as data");
    const hash = html.match(/script-src &#39;sha256-([^&]+)&#39;/)![1];
    const expected = Buffer.from(await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(REPORT_JS))).toString("base64");
    assert.strictEqual(hash, expected);
    assert.ok(html.includes("not a complete execution trace"));
    assert.ok(html.includes("Unresolved observation relations"));
    assert.ok(!html.includes("Candidate static edges"));
    assert.ok(!/<title>[^<]*<[^/]/.test(html), "title is escaped text");
  });
  test("ids written to a picture and ids in the snapshot agree when they share the mapping", () => {
    const ids = new PortableIds([{ path: ROOT }]);
    ids.assign(graph().nodes.map((n) => n.id));
    const picture = ids.id(`${A}#f`);
    const s = buildExportSnapshot(input({ ids }));
    assert.ok(s.graph.nodes.some((n) => n.id === picture));
  });
});

suite("COMP-S3 call sites in Graph Data", () => {
  test("an edge's call sites are exported with portable files and the real count when capped; an edge without sites has neither field; no local path appears", () => {
    const g = graph();
    g.edges[0].sites = [{ file: A, line: 3, column: 7 }, { file: A, line: 9, column: 2 }];
    g.edges[0].siteCount = 80;
    const s = buildExportSnapshot(input({ graph: g } as Partial<ExportInput>));
    const e0 = s.graph.edges.find((e) => e.kind === "calls" && e.sites)!;
    assert.deepStrictEqual(e0.sites!.map((x) => [x.line, x.column]), [[3, 7], [9, 2]]);
    assert.ok(e0.sites!.every((x) => !/^[A-Za-z]:|^\//.test(x.file) && /a\.ts$/.test(x.file)), "workspace-relative file");
    assert.strictEqual(e0.siteCount, 80);
    const other = s.graph.edges.find((e) => !e.sites)!;
    assert.ok(!("sites" in other) && !("siteCount" in other));
    assert.deepStrictEqual(findLocalPaths(graphDataJson(s), 3), [], "local path left in JSON");
    assert.strictEqual(s.graph.edges.length, 2, "same relations");
  });
});
