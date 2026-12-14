import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { assertCacheHit, assertGitlink, assertProvenance, git, HEAD_CHANGED } from "./assertProvenance.mjs";

const require = createRequire(import.meta.url);
const { buildSync } = require("esbuild");
const checkout = fileURLToPath(new URL("../..", import.meta.url));
const { outputFiles } = buildSync({
  absWorkingDir: checkout,
  stdin: {
    contents: `
      export { PortableIds, findLocalPaths } from "./src/shared/exportPortable";
      export { buildExportSnapshot, graphDataJson, sourceLinkFor } from "./src/shared/exportSnapshot";
      export { parseRemote } from "./src/shared/exportProvenance";
      export { buildReportHtml } from "./src/shared/exportReport";
      export { GitTracker, collectExportProvenance } from "./src/panel/exportProvenanceHost";
    `,
    resolveDir: checkout,
  },
  bundle: true, format: "cjs", platform: "node", external: ["vscode"], write: false,
});
const compiled = { exports: {} };
const mockVsCode = { Uri: undefined, extensions: undefined, workspace: undefined };
const loadModule = id => id === "vscode" ? mockVsCode : require(id);
new Function("require", "module", "exports", outputFiles[0].text)(loadModule, compiled, compiled.exports);
const {
  PortableIds, findLocalPaths, buildExportSnapshot, graphDataJson, sourceLinkFor, parseRemote, buildReportHtml,
  GitTracker, collectExportProvenance,
} = compiled.exports;

const source = JSON.parse(readFileSync(new URL("./fixture.json", import.meta.url), "utf8"));
const VERIFIED = "source matches the commit and the commit is in the last-fetched remote-tracking branch (no remote contact was made)";
const DIRTY = "file has uncommitted changes";
const UNSAVED = "the editor holds unsaved changes to this file";
const REVERTED = "the file's uncommitted changes were reverted or committed after the analysis ran";
const NO_UPSTREAM = "no upstream branch to compare with";
const t0 = Date.UTC(2026, 0, 1);
const iso = ms => new Date(ms).toISOString();
const headMovedAt = t0 + 50;
const projects = new Map();

function write(root, relative, text) {
  const file = path.join(root, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
  return file;
}

function makeRepo(root, name, files) {
  mkdirSync(root, { recursive: true });
  git(root, "init", "-q", "-b", "main", "--template=");
  git(root, "config", "user.name", "Provenance Fixture");
  git(root, "config", "user.email", "fixture@example.invalid");
  git(root, "config", "core.autocrlf", "false");
  for (const [file, content] of Object.entries(files)) write(root, file, content);
  git(root, "add", "--all");
  git(root, "commit", "-qm", "local fixture");
  git(root, "remote", "add", "origin", `https://fixture-user:fixture-secret@github.com/provenance-fixture/${name}.git`);
  return root;
}

function setLocalUpstream(repo) {
  git(repo, "update-ref", "refs/remotes/origin/main", "HEAD");
  git(repo, "branch", "--set-upstream-to=origin/main", "main");
}

function workspace(key) {
  const sandbox = mkdtempSync(path.join(os.tmpdir(), `cogic-prv-${key}-`));
  projects.set(key, sandbox);
  const a = makeRepo(path.join(sandbox, "root-a"), "root-a", {
    "src/shared.ts": source.rootAShared, "src/multi.ts": source.multiEntry, "src/sub.ts": source.submoduleEntry,
    "src/extra.ts": source.rootAExtra,
  });
  setLocalUpstream(a);
  return { sandbox, a };
}

// Only the unique temp dirs created above are ever removed.
after(() => {
  const tempRoot = realpathSync(os.tmpdir());
  for (const sandbox of projects.values()) {
    const resolved = realpathSync(sandbox);
    const relative = path.relative(tempRoot, resolved);
    assert.match(relative, /^cogic-prv-[a-z0-9-]+$/i, "cleanup must stay in the fixture temp directory");
    rmSync(resolved, { recursive: true });
  }
});

function declaration(file, text, name) {
  const line = text.split("\n").findIndex(row => row.includes(`function ${name}(`));
  assert.ok(line >= 0, `fixture declaration missing: ${name}`);
  return { id: `${file}#${name}`, kind: "function", name, file, range: { start: { line, character: 0 }, end: { line, character: text.split("\n")[line].length } } };
}

function pair(root, { relative = "src/shared.ts", text = source.rootAShared, name = "sourceA", caller } = {}) {
  const definition = declaration(path.join(root, relative), text, name);
  const entry = caller ?? declaration(definition.file, text, "callA");
  const edge = { id: `calls:${entry.id}->${definition.id}`, kind: "calls", source: entry.id, target: definition.id };
  return { definition, entry, edge };
}

function factsFor(root, files, history = {}) {
  const commit = git(root, "rev-parse", "HEAD");
  const remote = parseRemote(git(root, "remote", "get-url", "origin"));
  let containedInUpstream;
  if (git(root, "for-each-ref", "--format=%(upstream)", "refs/heads/main")) {
    containedInUpstream = git(root, "rev-list", "--count", "@{upstream}..HEAD") === "0";
  }
  return {
    repo: { commit, hasRemote: true, containedInUpstream, remote, trackingSince: t0 - 10, headChangedAt: history.headChangedAt },
    files: files.map(file => {
      const repoRelative = path.relative(root, file).replaceAll("\\", "/");
      return {
        file, repoRelative, tracked: Boolean(git(root, "ls-files", "--", repoRelative)),
        dirty: Boolean(git(root, "status", "--porcelain", "--", repoRelative)),
        unsavedBuffer: file === history.unsaved,
        cleanedAt: file === history.cleanedFile ? history.cleanedAt : undefined,
      };
    }),
  };
}

function expected(root, mapping, { state = "verified", reason = VERIFIED, link, name = path.basename(root), upstream = true } = {}) {
  const commit = git(root, "rev-parse", "HEAD");
  const repoPath = path.relative(root, mapping.definition.file).replaceAll("\\", "/");
  const webBase = `https://github.com/provenance-fixture/${name}`;
  return {
    file: mapping.definition.file, repoRoot: root, repoPath, commit, definition: mapping.definition, caller: mapping.entry,
    relationKind: "calls", edgeId: mapping.edge.id, state, reason, webBase, remote: webBase,
    remoteStatus: upstream ? "commit in last-fetched remote-tracking branch" : "unknown",
    link: link === undefined ? `${webBase}/blob/${commit}/${repoPath}#L${mapping.definition.range.start.line + 1}` : link,
  };
}

function capture({ pairs, payload, repos, targets, overall = "verified", roots, revision = "initial", analysisAt = t0, exportedAt = t0 + 20 }) {
  const graph = structuredClone(payload ?? {
    nodes: [...new Map(pairs.flatMap(p => [p.definition, p.entry]).map(node => [node.id, node])).values()],
    edges: pairs.map(p => p.edge),
  });
  const facts = {
    gitAvailable: true, workspaceRoots: roots,
    repos: repos.map(({ repo }, index) => ({ ...repo, index })),
    files: repos.flatMap(({ files }, repoIndex) => files.map(file => ({ ...file, repoIndex }))),
  };
  const ids = new PortableIds(roots.map(root => ({ path: root })));
  ids.assign([...graph.nodes.map(n => n.id), ...graph.edges.map(e => e.id)]);
  const snapshot = JSON.parse(graphDataJson(buildExportSnapshot({
    title: "Provenance verification fixture", cogicVersion: "0.2.0", exportedAt: iso(exportedAt), renderer: "webgl",
    roots, graph, ids, identity: { graphRevision: revision, analysisAt, graphDepth: 2 },
    view: { mode: "explorer", semanticLevel: null, semanticSetting: "auto", filter: "all", searchQuery: "", rootTarget: null,
      focusedIds: [], theme: "light", collapsedFiles: [], collapsedFolders: [] },
    display: null, provenance: facts, options: { includeProvenance: true },
  })));
  const input = { graph, snapshot, ids, targets, overall, sourceLinkFor };
  return { input, receipt: assertProvenance(input) };
}

test("T1 clean tracked baseline and independent negative controls", () => {
  const { a } = workspace("clean");
  const mapping = pair(a);
  const target = expected(a, mapping);
  const { input } = capture({ pairs: [mapping], repos: [factsFor(a, [target.file])], targets: [target], roots: [a] });
  const negative = (code, change) => {
    const candidate = { ...structuredClone({ ...input, ids: undefined, sourceLinkFor: undefined }), ids: input.ids, sourceLinkFor };
    change(candidate);
    assert.throws(() => assertProvenance(candidate), { code });
  };
  negative("DISK_FILE", c => { c.targets[0].file = path.join(a, "missing", "shared.ts"); });
  negative("DISK_COMMIT", c => { c.targets[0].commit = "f".repeat(40); });
  negative("DISK_REPO_PATH", c => { c.targets[0].repoPath = "elsewhere/shared.ts"; });
  negative("GRAPH_DEFINITION", c => { c.graph.nodes = c.graph.nodes.filter(n => n.id !== mapping.definition.id); });
  negative("GRAPH_DEFINITION", c => { c.graph.nodes[0].kind = "external"; });
  negative("GRAPH_RELATION", c => { c.graph.edges = []; });
  negative("EXPORT_DEFINITION", c => { c.snapshot.graph.nodes = c.snapshot.graph.nodes.filter(n => n.name !== "sourceA"); });
  negative("EXPORT_RELATION", c => { c.snapshot.graph.edges = []; });
  negative("EXPORT_FILE_CARDINALITY", c => { c.snapshot.provenance.files = []; });
  negative("EXPORT_FILE_CARDINALITY", c => { c.snapshot.provenance.files[0].file = "elsewhere/shared.ts"; });
  negative("EXPORT_FILE_CARDINALITY", c => { c.snapshot.provenance.files.push({ ...c.snapshot.provenance.files[0] }); });
  negative("EXPORT_REPO_PATH", c => { c.snapshot.provenance.files[0].repoPath = "other/shared.ts"; });
  negative("EXPORT_REPOSITORY", c => {
    c.snapshot.provenance.repos.push({ ...c.snapshot.provenance.repos[0], id: "wrong-repo", remote: "https://github.com/wrong/repo" });
    c.snapshot.provenance.files[0].repo = "wrong-repo";
  });
  negative("EXPORT_COMMIT", c => { c.snapshot.provenance.repos[0].commit = "a".repeat(40); });
  negative("EXPORT_COMMIT", c => { c.snapshot.provenance.files[0].commit = "b".repeat(40); });
  negative("EXPORT_STATE", c => { c.snapshot.provenance.files[0].state = "modified"; });
  negative("EXPORT_REASON", c => { c.snapshot.provenance.files[0].reason = "another reason"; });
  negative("EXPORT_LINK", c => { c.targets[0].link = null; });
  negative("EXPORT_OVERALL", c => { c.snapshot.provenance.state = "modified"; });
});

test("T2/T3 buffer-shaped graph, unchanged disk then save with the same graph identity", () => {
  const { a } = workspace("buffer");
  const file = path.join(a, "src/shared.ts");
  const original = readFileSync(file, "utf8");
  const buffer = source.unsavedShared;
  const mapping = pair(a, { text: buffer, name: "sourceUnsaved", caller: declaration(file, buffer, "callUnsaved") });
  assert.notEqual(buffer, original);
  const before = capture({ pairs: [mapping], repos: [factsFor(a, [file], { unsaved: file })],
    targets: [expected(a, mapping, { state: "modified", reason: UNSAVED, link: null })], overall: "modified", roots: [a] });
  assert.equal(readFileSync(file, "utf8"), original);
  assert.ok(!original.includes("sourceUnsaved"));
  write(a, "src/shared.ts", buffer);
  const saved = factsFor(a, [file]);
  assert.deepEqual([saved.files[0].dirty, saved.files[0].unsavedBuffer], [true, false]);
  const afterSave = capture({ pairs: [mapping], repos: [saved],
    targets: [expected(a, mapping, { state: "modified", reason: DIRTY, link: null })], overall: "modified", roots: [a], exportedAt: t0 + 80 });
  assert.deepEqual(afterSave.input.graph, before.input.graph);
  assert.deepEqual(afterSave.input.snapshot.identity, before.input.snapshot.identity);
});

test("T4 actual Git dirty/clean transitions, with a replayed cleanedAt observation", () => {
  const { a } = workspace("revert");
  const mapping = pair(a);
  const file = mapping.definition.file;
  capture({ pairs: [mapping], repos: [factsFor(a, [file])], targets: [expected(a, mapping)], roots: [a] });
  write(a, "src/shared.ts", source.rootAShared + "// edited after analysis\n");
  const dirty = factsFor(a, [file]);
  assert.equal(dirty.files[0].dirty, true);
  capture({ pairs: [mapping], repos: [dirty], targets: [expected(a, mapping, { state: "modified", reason: DIRTY, link: null })], overall: "modified", roots: [a] });
  git(a, "restore", "--", "src/shared.ts");
  const clean = factsFor(a, [file], { cleanedFile: file, cleanedAt: t0 + 40 });
  assert.equal(clean.files[0].dirty, false);
  assert.equal(readFileSync(file, "utf8"), source.rootAShared);
  capture({ pairs: [mapping], repos: [clean], targets: [expected(a, mapping, { state: "modified", reason: REVERTED, link: null })], overall: "modified", roots: [a] });
});

test("T4 GitTracker sees dirty and clean through a Git API test double backed by real Git state", async () => {
  const { a } = workspace("tracker");
  const file = path.join(a, "src/shared.ts");
  const uri = fsPath => ({ fsPath });
  let listener;
  const repository = {
    rootUri: uri(a),
    state: {
      HEAD: { commit: git(a, "rev-parse", "HEAD"), upstream: { remote: "origin", name: "origin/main" }, ahead: 0 },
      remotes: [{ name: "origin", fetchUrl: git(a, "remote", "get-url", "origin") }],
      workingTreeChanges: [], indexChanges: [], mergeChanges: [],
      onDidChange(callback) { listener = callback; return { dispose() { listener = undefined; } }; },
    },
    async getObjectDetails(treeish, filePath) { return { object: git(a, "rev-parse", `${treeish}:${filePath}`) }; },
  };
  const api = { repositories: [repository], getRepository: input => input.fsPath === file ? repository : null };
  Object.assign(mockVsCode, {
    Uri: { file: uri },
    extensions: { getExtension: () => ({ isActive: true, exports: { getAPI: () => api } }) },
    workspace: { workspaceFolders: [{ uri: uri(a) }], textDocuments: [] },
  });
  const tracker = new GitTracker();
  try {
    assert.equal(await tracker.getApi(), api);
    const analysisAt = Date.now();
    write(a, "src/shared.ts", source.rootAShared + "// edit\n");
    const syncGitStatus = () => {
      repository.state.workingTreeChanges = git(a, "status", "--porcelain", "--", "src/shared.ts") ? [{ uri: uri(file), status: 5 }] : [];
      listener();
    };
    syncGitStatus();
    const dirty = await collectExportProvenance(tracker, "dirty", [file], analysisAt);
    assert.equal(dirty.files[0].dirty, true);
    assert.equal(dirty.files[0].cleanedAt, undefined);
    git(a, "restore", "--", "src/shared.ts");
    syncGitStatus();
    const clean = await collectExportProvenance(tracker, "clean", [file], analysisAt);
    assert.ok(clean.repos[0].trackingSince <= analysisAt);
    assert.equal(clean.files[0].dirty, false);
    assert.equal(clean.files[0].tracked, true);
    assert.ok(clean.files[0].cleanedAt >= analysisAt);
  } finally {
    tracker.dispose();
  }
});

test("T5/T6 HEAD moves with identical bytes; request and cache evidence replay rejects false positives", () => {
  const { a } = workspace("cache");
  const mapping = pair(a);
  const extra = pair(a, { relative: "src/extra.ts", text: source.rootAExtra, name: "sourceExtra",
    caller: declaration(path.join(a, "src/extra.ts"), source.rootAExtra, "callExtra") });
  const pairs = [mapping, extra];
  const files = pairs.map(item => item.definition.file);
  const contents = files.map(file => [readFileSync(file), statSync(file).mtimeMs]);
  const before = capture({ pairs, repos: [factsFor(a, files)], targets: pairs.map(item => expected(a, item)), roots: [a] });
  git(a, "commit", "--allow-empty", "-qm", "move HEAD without a source change");
  setLocalUpstream(a);
  assert.deepEqual(files.map(file => [readFileSync(file), statSync(file).mtimeMs]), contents);
  const repos = [factsFor(a, files, { headChangedAt: headMovedAt })];
  const targets = pairs.map(item => expected(a, item, { state: "modified", reason: HEAD_CHANGED, link: null }));
  const common = { pairs, repos, targets, overall: "modified", roots: [a], exportedAt: t0 + 90 };
  const sameGraph = capture(common);
  assert.deepEqual(sameGraph.input.snapshot.identity, before.input.snapshot.identity);
  const afterReplay = capture({ ...common, revision: "cache-replay" });
  const original = { requestId: "original", analyzedAt: t0, graphRevision: "initial" };
  const replay = { requestId: "replay", analyzedAt: t0, graphRevision: "cache-replay" };
  const applied = (requestId, at) => ({
    event: "analysisResult.applied.active.graph", at: iso(at),
    detail: { requestId, hasGraph: true, nodes: 4, edges: 2 },
  });
  const trace = {
    before: before.receipt, after: afterReplay.receipt, original, replay, headChangedAt: headMovedAt,
    profile: [
      { event: "cache.lookup", requestId: "original", result: "miss", wallTime: iso(t0 - 1) },
      { event: "analyzer.program.created", requestId: "original", wallTime: iso(t0 + 1) },
      { event: "cache.lookup", requestId: "replay", result: "hit", wallTime: iso(t0 + 60) },
    ],
    applied: [applied("original", t0 + 10), applied("replay", t0 + 65)],
  };
  assertCacheHit(trace);
  for (const [code, mutate] of [
    ["CACHE_LOOKUP", c => { c.profile[2].requestId = "different-request"; }],
    ["CACHE_LOOKUP", c => { c.profile[2].result = "miss"; }],
    ["CACHE_PROGRAM", c => { c.profile.push({ event: "analyzer.program.created", requestId: "replay" }); }],
    ["CACHE_APPLIED", c => { c.applied.pop(); }],
    ["CACHE_TIME", c => { c.after.snapshot.identity.analysisAt = iso(t0 + 65); }],
    ["CACHE_GRAPH", c => { c.after.graph.edges[0].id = "different-edge"; }],
    ["CACHE_PROVENANCE", c => { c.after.receipts[1].reason = DIRTY; }],
  ]) {
    const altered = structuredClone(trace);
    mutate(altered);
    assert.throws(() => assertCacheHit(altered), { code }, code);
  }
});

test("T7 same-basename multi-root files use their own repo and full commit", () => {
  const { sandbox, a } = workspace("multi");
  const b = makeRepo(path.join(sandbox, "root-b"), "root-b", { "src/shared.ts": source.rootBShared });
  setLocalUpstream(b);
  write(sandbox, "fixture.code-workspace", JSON.stringify({ folders: [{ path: "root-a" }, { path: "root-b" }] }));
  const one = pair(a);
  const crossCaller = declaration(path.join(a, "src/multi.ts"), source.multiEntry, "callB");
  const two = pair(b, { text: source.rootBShared, name: "sourceB", caller: crossCaller });
  for (const roots of [[a, b], [a]]) {
    const args = {
      pairs: [one, two], roots,
      repos: [factsFor(a, [one.definition.file, crossCaller.file]), factsFor(b, [two.definition.file])],
      targets: [expected(a, one), expected(b, two)],
    };
    assert.notEqual(args.targets[0].commit, args.targets[1].commit);
    const { input } = capture(args);
    const copies = input.snapshot.provenance.files.filter(row => row.repoPath === "src/shared.ts");
    assert.equal(new Set(copies.map(row => row.file)).size, 2);
    assert.equal(new Set(copies.map(row => row.repo)).size, 2);
    const wrongOwner = { ...input, targets: [args.targets[0], { ...args.targets[1], repoRoot: a }] };
    assert.throws(() => assertProvenance(wrongOwner), { code: "DISK_REPO" });
    write(b, "src/shared.ts", source.rootBShared + "// dirty B only\n");
    const modified = expected(b, two, { state: "modified", reason: DIRTY, link: null });
    capture({ ...args, targets: [args.targets[0], modified], overall: "modified",
      repos: [args.repos[0], factsFor(b, [two.definition.file])] });
    git(b, "restore", "--", "src/shared.ts");
  }
});

test("T8 initialized submodule gitlink and child-only provenance", () => {
  const { sandbox, a } = workspace("submodule");
  const local = makeRepo(path.join(sandbox, "child-source"), "child", { "lib.ts": source.childLib });
  git(a, "-c", "protocol.file.allow=always", "submodule", "add", "-q", local, "vendor/child");
  git(a, "commit", "-qm", "add child gitlink");
  setLocalUpstream(a);
  const child = path.join(a, "vendor/child");
  git(child, "remote", "set-url", "origin", "https://github.com/provenance-fixture/child.git");
  git(child, "branch", "--unset-upstream", "main");
  const childCommit = git(child, "rev-parse", "HEAD");
  assert.notEqual(childCommit, git(a, "rev-parse", "HEAD"));
  assertGitlink(a, "vendor/child", childCommit);
  assert.throws(() => assertGitlink(a, "vendor/child", git(a, "rev-parse", "HEAD")), { code: "SUBMODULE_GITLINK" });
  const caller = declaration(path.join(a, "src/sub.ts"), source.submoduleEntry, "callChild");
  const mapping = pair(child, { relative: "lib.ts", text: source.childLib, name: "childSource", caller });
  const target = expected(child, mapping, { state: "unverified", reason: NO_UPSTREAM, upstream: false });
  capture({ pairs: [mapping], repos: [factsFor(a, [caller.file]), factsFor(child, [target.file])], targets: [target], overall: "unverified", roots: [a] });
  setLocalUpstream(child);
  capture({ pairs: [mapping], repos: [factsFor(a, [caller.file]), factsFor(child, [target.file])], targets: [expected(child, mapping)], roots: [a] });
});

test("T9 links from same snapshot and no absolute local paths or fixture credentials", async () => {
  const { a } = workspace("privacy");
  const mapping = pair(a);
  const target = expected(a, mapping);
  const { input } = capture({ pairs: [mapping], repos: [factsFor(a, [target.file])], targets: [target], roots: [a] });
  const { html } = await buildReportHtml(input.snapshot, {});
  const data = JSON.parse(html.match(/id="cogic-data">([\s\S]*?)<\/script>/)[1]);
  assert.equal(data.links[input.ids.id(mapping.definition.id)].url, target.link);
  for (const output of [JSON.stringify(input.snapshot), html]) {
    assert.deepEqual(findLocalPaths(output, 3), []);
    assert.doesNotMatch(output, /fixture-user|fixture-secret|cogic-prv-privacy/);
  }
});

test("T1 optional one-file analyzer GraphPayload without VS Code", { skip: process.env.COGIC_PRV_ANALYZER !== "1" }, () => {
  assert.ok(os.freemem() >= 1050 * 1048576, "insufficient headroom for the optional analyzer run");
  const { a } = workspace("analyzer");
  const file = path.join(a, "src/shared.ts");
  write(a, "tsconfig.json", JSON.stringify({ compilerOptions: { noLib: true, types: [] }, files: ["src/shared.ts"] }));
  const { outputFiles: analyzer } = buildSync({
    absWorkingDir: checkout, entryPoints: ["src/analyzer/analyze.ts"],
    bundle: true, format: "cjs", platform: "node", packages: "external", write: false,
  });
  const analyzed = { exports: {} };
  new Function("require", "module", "exports", analyzer[0].text)(require, analyzed, analyzed.exports);
  const analysisAt = Date.now();
  const { graph } = analyzed.exports.analyzeWithWorkspace({
    active: { fileName: file, languageId: "typescript", code: readFileSync(file, "utf8") },
    workspaceRoot: a, filePaths: [file], cacheEnabled: false,
  });
  assert.ok(os.freemem() > 700 * 1048576, "700 MiB safety cutoff");
  const definition = graph.nodes.find(node => node.kind === "function" && node.name === "sourceA");
  const entry = graph.nodes.find(node => node.kind === "function" && node.name === "callA");
  assert.ok(definition && entry, "actual analyzer must emit both definitions");
  const edge = graph.edges.find(item => item.source === entry.id && item.target === definition.id && item.kind === "calls");
  assert.ok(edge, "actual analyzer must emit the call between the real declarations");
  const mapping = { definition, entry, edge };
  const { input } = capture({ payload: graph, repos: [factsFor(a, [definition.file])], targets: [expected(a, mapping)],
    roots: [a], analysisAt, exportedAt: Date.now() });
  assert.equal(input.snapshot.provenance.files.find(row => row.repoPath === "src/shared.ts").state, "verified");
});
