import * as assert from "assert";
import type { GraphEdge, GraphNode, GraphPayload } from "../shared/protocol";
import {
  absolutePosition,
  anchorToLayout,
  isGroupOnlySelection,
  NO_VISIBILITY_OVERRIDES,
  toggleGroupVisibility,
  visibilityGroupState,
  regionalGroupState,
  checkDrawnEdgeKinds,
  checkEdgePartition,
  explicitCollapsedPaths,
  recordExplicitGroupState,
  recordExplicitGroupToggle,
  formatSignature,
  groupCountText,
  fileLevelCollapsedFiles,
  folderLevelCollapsedFolders,
  folderTree,
  levelGroupState,
  projectEdges,
  projectNodes,
  semanticallyHidden,
  summarizeFile,
  summarizeFolder,
} from "../shared/semanticProjection";
import { applyGroupToggle } from "../shared/groupToggle";

const R = "/w";
const at = (line: number) => ({ start: { line, character: 0 }, end: { line, character: 1 } });
const node = (id: string, kind: GraphNode["kind"], file: string, extra: Partial<GraphNode> = {}): GraphNode =>
  ({ id, kind, name: id, file, range: at(1), ...extra });
const edge = (id: string, kind: GraphEdge["kind"], source: string, target: string, label?: string): GraphEdge =>
  ({ id, kind, source, target, ...(label ? { label } : {}) });

// /w/src/a.ts, /w/src/b.ts, /w/src/util/c.ts (nested folder), /w/lib/d.ts (other folder)
const A = `${R}/src/a.ts`, B = `${R}/src/b.ts`, C = `${R}/src/util/c.ts`, D = `${R}/lib/d.ts`;
const graph: GraphPayload = {
  nodes: [
    node("file:a", "file", A), node("file:b", "file", B), node("file:c", "file", C), node("file:d", "file", D),
    node("fa1", "function", A), node("fa2", "function", A),
    node("K", "class", B), node("K.m1", "method", B, { parentId: "K" }), node("K.m2", "method", B, { parentId: "K" }),
    node("fc", "function", C, { sig: { params: [{ name: "x", type: "number" }, { name: "y", type: "string", optional: true }], returnType: "void" } }),
    node("fd", "function", D, { signature: "(z) => z" }),
  ],
  edges: [
    edge("e1", "calls", "fa1", "fa2"), // inside a.ts
    edge("e2", "calls", "fa1", "K.m1"), // a -> b
    edge("e3", "calls", "fa2", "K.m2"), // a -> b, same kind and direction: aggregates with e2 when collapsed
    edge("e4", "dataflow", "fa1", "K.m1"), // a -> b, other kind: never merged with calls
    edge("e5", "calls", "K.m1", "fa1"), // b -> a, other direction
    edge("e6", "references", "fc", "fd"), // src/util -> lib
    edge("e7", "calls", "K.m1", "K.m2"), // two members of one class
    edge("e8", "calls", "fa1", "missing"), // endpoint not in the graph
    edge("e9", "calls", "fa1", "fa1"), // true self-loop
    edge("e10", "references", "file:a", "fd"), // module top-level code -> fd
    edge("e2", "calls", "fa1", "K.m1"), // duplicate relation ID: counted once
  ],
};
const set = (...xs: string[]) => new Set(xs);
const allFiles = [A, B, C, D];

suite("Regional mixed projection", () => {
  test("opens only the requested file and its folder path, retaining mixed edge partition", () => {
    const groups = regionalGroupState("folder", allFiles, { files: set(), folders: set() }, NO_VISIBILITY_OVERRIDES, set(C), R);
    assert.ok(!groups.files.has(C));
    assert.ok(groups.files.has(A) && groups.files.has(B) && groups.files.has(D));
    assert.ok(!groups.folders.has(`${R}/src/util`));
    assert.ok(groups.folders.has(`${R}/lib`));
    const reps = projectNodes(graph, groups.files, groups.folders, R);
    assert.strictEqual(reps.get("fc")?.visibleId, "fc");
    assert.strictEqual(reps.get("fa1")?.visibleId, "file:a");
    assert.strictEqual(reps.get("fd")?.visibleId, `folder:${R}/lib`);
    assert.deepStrictEqual(checkEdgePartition(graph, projectEdges(graph, groups.files, groups.folders, R)), []);
  });

  test("explicit closures win over regional requests", () => {
    for (const user of [{ files: set(C), folders: set() }, { files: set(), folders: set(`${R}/src`) }]) {
      const groups = regionalGroupState("folder", allFiles, user, NO_VISIBILITY_OVERRIDES, set(C), R);
      assert.ok(groups.files.has(C));
      assert.notStrictEqual(projectNodes(graph, groups.files, groups.folders, R).get("fc")?.visibleId, "fc");
    }
    const overrides = { ...NO_VISIBILITY_OVERRIDES, closeFolders: set(`${R}/src/util`) };
    const groups = regionalGroupState("folder", allFiles, { files: set(), folders: set() }, overrides, set(C), R);
    assert.ok(groups.folders.has(`${R}/src/util`));
    assert.ok(groups.files.has(C));
  });

  test("existing user-open groups are retained", () => {
    const overrides = { ...NO_VISIBILITY_OVERRIDES, openFolders: set(`${R}/lib`), openFiles: set(D) };
    const groups = regionalGroupState("folder", allFiles, { files: set(), folders: set() }, overrides, set(C), R);
    assert.ok(!groups.files.has(D));
    assert.ok(!groups.folders.has(`${R}/lib`));
  });

  test("mixed representatives and edge partition remain correct as the requested set changes", () => {
    for (const requested of [set(), set(A), set(A, C), set(C), set()]) {
      const groups = regionalGroupState("folder", allFiles, { files: set(), folders: set() }, NO_VISIBILITY_OVERRIDES, requested, R);
      const reps = projectNodes(graph, groups.files, groups.folders, R);
      assert.strictEqual(reps.get("fa1")?.visibleId, requested.has(A) ? "fa1" : "file:a");
      assert.strictEqual(reps.get("fc")?.visibleId, requested.has(C) ? "fc" : `folder:${R}/src/util`);
      const projection = projectEdges(graph, groups.files, groups.folders, R);
      assert.deepStrictEqual(checkEdgePartition(graph, projection), []);
      const e6 = projection.drawn.find((e) => e.members.some((m) => m.id === "e6"));
      assert.strictEqual(e6?.source, requested.has(C) ? "fc" : `folder:${R}/src/util`);
      assert.strictEqual(e6?.target, `folder:${R}/lib`);
    }
  });
});

suite("P17-B semantic projection: nodes", () => {
  test("representatives and reasons for nested files and folders", () => {
    const none = projectNodes(graph, set(), set(), R);
    assert.deepStrictEqual(none.get("fa1"), { visibleId: "fa1", reason: "visible" });
    assert.deepStrictEqual(none.get("K.m1"), { visibleId: "K", reason: "class-member" });
    assert.deepStrictEqual(none.get("file:a"), { visibleId: "file:a", reason: "file-node" });
    const files = projectNodes(graph, set(A, B), set(), R);
    assert.deepStrictEqual(files.get("K.m1"), { visibleId: "file:b", reason: "file-collapsed" });
    const folder = projectNodes(graph, set(A), set(`${R}/src`), R);
    for (const id of ["fa1", "K.m2", "fc", "file:c"]) {assert.deepStrictEqual(folder.get(id), { visibleId: `folder:${R}/src`, reason: "folder-collapsed" });}
    assert.deepStrictEqual(folder.get("fd"), { visibleId: "fd", reason: "visible" }, "other folder untouched");
    const inner = projectNodes(graph, set(), set(`${R}/src/util`), R);
    assert.strictEqual(inner.get("fc")?.visibleId, `folder:${R}/src/util`, "nested folder");
    assert.strictEqual(inner.get("fa1")?.visibleId, "fa1", "parent folder's own files stay visible");
  });

  test("a hidden selection maps to its representative group; only semantic hiding is reported as such", () => {
    const user = projectNodes(graph, set(C), set(), R); // the user collapsed c.ts
    const overview = projectNodes(graph, fileLevelCollapsedFiles(allFiles, new Set()), set(), R);
    assert.strictEqual(overview.get("K.m2")?.visibleId, "file:b");
    const hidden = semanticallyHidden(user, overview);
    assert.ok(hidden.has("K.m2") && hidden.has("fa1"));
    assert.ok(!hidden.has("fc"), "c.ts was already collapsed by the user");
  });

  test("Overview collapses every file without touching the user's set", () => {
    const user = set(C);
    const display = fileLevelCollapsedFiles(allFiles, new Set());
    assert.deepStrictEqual([...display].sort(), [...allFiles].sort());
    assert.deepStrictEqual([...user], [C], "user state unchanged");
    assert.deepStrictEqual([...fileLevelCollapsedFiles(allFiles, set(B))].sort(), [A, C, D].sort());
  });
});

suite("P17-B semantic projection: relations", () => {
  const states: Array<[string, Set<string>, Set<string>]> = [
    ["structure", set(), set()],
    ["user collapsed c.ts", set(C), set()],
    ["overview", fileLevelCollapsedFiles(allFiles, new Set()), set()],
    ["overview + collapsed src", fileLevelCollapsedFiles(allFiles, new Set()), set(`${R}/src`)],
    ["collapsed nested util only", set(), set(`${R}/src/util`)],
  ];

  test("every analyzed relation is drawn, internal or excluded, exactly once, in every state", () => {
    for (const [name, files, folders] of states) {
      const p = projectEdges(graph, files, folders, R);
      assert.deepStrictEqual(checkEdgePartition(graph, p), [], name);
      assert.deepStrictEqual(checkDrawnEdgeKinds(graph, p.drawn), [], name);
    }
  });

  test("Overview: same kind and direction aggregate; other kinds and directions stay separate; internal kept", () => {
    const p = projectEdges(graph, fileLevelCollapsedFiles(allFiles, new Set()), set(), R);
    const ab = p.drawn.filter((e) => e.source === "file:a" && e.target === "file:b");
    const calls = ab.find((e) => e.kind === "calls");
    const dataflow = ab.find((e) => e.kind === "dataflow");
    assert.deepStrictEqual(calls?.members.map((m) => m.id).sort(), ["e2", "e3"], "distinct relation IDs, e2 once");
    assert.ok(calls?.aggregated && calls.id.startsWith("aggregate:"));
    assert.deepStrictEqual(dataflow?.members.map((m) => m.id), ["e4"]);
    const ba = p.drawn.filter((e) => e.source === "file:b" && e.target === "file:a");
    assert.deepStrictEqual(ba.map((e) => e.members.map((m) => m.id)), [["e5"]], "reverse direction separate");
    assert.deepStrictEqual(calls?.members.find((m) => m.id === "e3"), { id: "e3", source: "fa2", target: "K.m2", label: undefined }, "real endpoints kept");
    // e9 (fa1 -> fa1) is a self-loop in Structure; in Overview it lies inside the collapsed a.ts, so it is internal.
    assert.deepStrictEqual(p.internal.map((e) => [e.id, e.group]).sort(), [["e1", "file:a"], ["e7", "file:b"], ["e9", "file:a"]]);
    assert.ok(calls?.sourceHandleId === "out-control" && dataflow?.sourceHandleId === "out-dataflow", "handles per kind");
  });

  test("Structure keeps class-member relations and drops true self-loops and missing endpoints", () => {
    const p = projectEdges(graph, set(), set(), R);
    const member = p.drawn.find((e) => e.members.some((m) => m.id === "e7"));
    assert.ok(member && member.sourceHandleId === "out-child-K.m1" && member.targetHandleId === "in-child-K.m2");
    const reasons = Object.fromEntries(p.excluded.map((e) => [e.id, e.reason]));
    assert.strictEqual(reasons.e8, "missing-endpoint");
    assert.strictEqual(reasons.e9, "self-loop");
    assert.strictEqual(p.internal.length, 0);
  });

  test("projection is deterministic and independent of relation order", () => {
    const files = fileLevelCollapsedFiles(allFiles, new Set());
    const a = projectEdges(graph, files, set(), R);
    const b = projectEdges({ ...graph, edges: [...graph.edges].reverse() }, files, set(), R);
    const key = (p: typeof a) => p.drawn.map((e) => `${e.id}=${e.members.map((m) => m.id).sort().join(",")}`).sort();
    assert.deepStrictEqual(key(a), key(b));
    assert.deepStrictEqual(key(a), key(projectEdges(graph, files, set(), R)));
  });

  test("returning to Structure gives exactly the Structure projection back", () => {
    const before = projectEdges(graph, set(C), set(), R);
    projectEdges(graph, fileLevelCollapsedFiles(allFiles, new Set()), set(), R);
    const after = projectEdges(graph, set(C), set(), R);
    assert.deepStrictEqual(after, before);
  });
});

// The P17-B graph plus a file directly in the workspace root (/w/e.ts), for the Folder level.
const E = `${R}/e.ts`;
const graph2: GraphPayload = {
  nodes: [...graph.nodes, node("file:e", "file", E), node("fe", "function", E)],
  edges: [...graph.edges, edge("e11", "calls", "fe", "fa1"), edge("e12", "calls", "fe", "fc"), edge("e13", "dataflow", "fe", "fc")],
};
const files2 = [...allFiles, E];
const none = { files: set(), folders: set() };
const folderLevel = (user = none, opened = none) => levelGroupState("folder", files2, user, opened, R);

suite("P17-D Folder level projection", () => {
  test("folder groups are the real folder chains; leaves are folders without folder groups below them", () => {
    const tree = folderTree(files2, R);
    assert.deepStrictEqual(Object.fromEntries(tree), { [`${R}/src`]: null, [`${R}/src/util`]: `${R}/src`, [`${R}/lib`]: null, [R]: null });
    assert.deepStrictEqual([...folderLevelCollapsedFolders(files2, R, set())].sort(), [R, `${R}/lib`, `${R}/src/util`].sort());
    assert.deepStrictEqual([...folderLevelCollapsedFolders(files2, R, set(`${R}/lib`))].sort(), [R, `${R}/src/util`].sort(), "opened in level");
    // Without a workspace root every folder is its own top-level group (no path is invented).
    assert.deepStrictEqual([...folderLevelCollapsedFolders([A, C], null, set())].sort(), [`${R}/src`, `${R}/src/util`].sort());
  });

  test("levels add to the user's group state and never remove from it", () => {
    const user = { files: set(C), folders: set(`${R}/src`) };
    assert.strictEqual(levelGroupState("symbol", files2, user, none, R), user, "Symbol: the user's sets themselves");
    assert.strictEqual(levelGroupState("detail", files2, user, none, R), user);
    assert.strictEqual(levelGroupState(null, files2, user, none, R), user);
    const file = levelGroupState("file", files2, user, none, R);
    assert.deepStrictEqual([...file.files].sort(), [...files2].sort());
    assert.strictEqual(file.folders, user.folders);
    const folder = folderLevel(user);
    assert.ok(folder.folders.has(`${R}/src`), "the user's collapsed container stays collapsed");
    assert.ok(folder.folders.has(`${R}/src/util`) && folder.folders.has(`${R}/lib`) && folder.folders.has(R));
    // Opened within a manual level, but collapsed by the user: still collapsed.
    const opened = levelGroupState("file", files2, user, { files: set(C, A), folders: set() }, R);
    assert.ok(opened.files.has(C) && !opened.files.has(A));
    assert.deepStrictEqual([...user.files], [C], "user state unchanged");
    assert.deepStrictEqual([...user.folders], [`${R}/src`]);
  });

  test("representatives: leaf folders stand for their files and symbols; a container's own files stay file groups", () => {
    const s = folderLevel();
    const p = projectNodes(graph2, new Set(s.files), new Set(s.folders), R);
    assert.deepStrictEqual(p.get("fc"), { visibleId: `folder:${R}/src/util`, reason: "folder-collapsed" });
    assert.deepStrictEqual(p.get("fd"), { visibleId: `folder:${R}/lib`, reason: "folder-collapsed" });
    assert.deepStrictEqual(p.get("fe"), { visibleId: `folder:${R}`, reason: "folder-collapsed" }, "root files: the root folder");
    assert.deepStrictEqual(p.get("K.m1"), { visibleId: "file:b", reason: "file-collapsed" }, "src/b.ts: src has a sub-folder");
    const ids = new Set([...p.values()].map((r) => r.visibleId));
    for (const id of ids) {assert.ok(id.startsWith("folder:") || id.startsWith("file:"), `${id} is a real group`);}
    for (const id of ids) {if (id.startsWith("folder:")) {assert.ok(folderTree(files2, R).has(id.slice(7)), `${id} exists`);}}
  });

  test("relation conservation: every relation drawn, internal or excluded once; kinds and directions separate", () => {
    const states: Array<[string, ReturnType<typeof folderLevel>]> = [
      ["folder", folderLevel()],
      ["folder, user collapsed src", folderLevel({ files: set(), folders: set(`${R}/src`) })],
      ["folder, user collapsed a.ts", folderLevel({ files: set(A), folders: set() })],
      ["folder, lib opened in level", folderLevel(none, { files: set(), folders: set(`${R}/lib`) })],
      ["folder, lib and d.ts opened", folderLevel(none, { files: set(D), folders: set(`${R}/lib`) })],
    ];
    for (const [name, s] of states) {
      const p = projectEdges(graph2, new Set(s.files), new Set(s.folders), R);
      assert.deepStrictEqual(checkEdgePartition(graph2, p), [], name);
      assert.deepStrictEqual(checkDrawnEdgeKinds(graph2, p.drawn), [], name);
      const counted = p.drawn.reduce((n, e) => n + e.members.length, 0) + p.internal.length + p.excluded.length;
      assert.strictEqual(counted, new Set(graph2.edges.map((e) => e.id)).size, `${name}: counts equal distinct relations`);
      for (const e of p.drawn) {assert.strictEqual(new Set(e.members.map((m) => m.id)).size, e.members.length, `${name}: ${e.id} members distinct`);}
    }
    const s = folderLevel();
    const p = projectEdges(graph2, new Set(s.files), new Set(s.folders), R);
    const between = (a: string, b: string) => p.drawn.filter((e) => e.source === a && e.target === b);
    const rootToUtil = between(`folder:${R}`, `folder:${R}/src/util`);
    assert.deepStrictEqual(rootToUtil.map((e) => [e.kind, e.members.map((m) => m.id)]).sort(), [["calls", ["e12"]], ["dataflow", ["e13"]]], "kinds never merged");
    assert.deepStrictEqual(between(`folder:${R}/src/util`, `folder:${R}/lib`).map((e) => e.members.map((m) => m.id)), [["e6"]]);
    assert.deepStrictEqual(between(`folder:${R}`, "file:a").map((e) => e.members.map((m) => m.id)), [["e11"]], "folder to file group");
    assert.deepStrictEqual(between("file:a", "file:b").find((e) => e.kind === "calls")?.members.map((m) => m.id).sort(), ["e2", "e3"]);
    assert.deepStrictEqual(between("file:b", "file:a").map((e) => e.members.map((m) => m.id)), [["e5"]], "reverse direction separate");
    assert.deepStrictEqual(rootToUtil[0].members[0], { id: "e12", source: "fe", target: "fc", label: undefined }, "real endpoints kept");
  });

  test("relations inside one leaf folder are that folder's internal relations", () => {
    const g: GraphPayload = { nodes: graph2.nodes, edges: [...graph2.edges, edge("e14", "calls", "fd", "fd2"), edge("e15", "calls", "fc", "fc")] };
    const withD2 = { ...g, nodes: [...g.nodes, node("fd2", "function", D)] };
    const s = folderLevel();
    const p = projectEdges(withD2, new Set(s.files), new Set(s.folders), R);
    assert.deepStrictEqual(checkEdgePartition(withD2, p), []);
    const internal = Object.fromEntries(p.internal.map((e) => [e.id, e.group]));
    assert.strictEqual(internal.e14, `folder:${R}/lib`);
    assert.strictEqual(internal.e15, `folder:${R}/src/util`);
  });

  test("returning from Folder to Symbol gives exactly the Symbol projection back", () => {
    const before = projectEdges(graph2, set(C), set(), R);
    const s = folderLevel({ files: set(C), folders: set() });
    projectEdges(graph2, new Set(s.files), new Set(s.folders), R);
    assert.deepStrictEqual(projectEdges(graph2, set(C), set(), R), before);
  });
});

suite("Semantic projection separates default and explicit group state", () => {
  test("Symbol and Detail ignore active-file defaults but preserve explicit file and folder collapses", () => {
    const defaultFiles = set(B, C, D);
    const defaultFolders = set(`${R}/src/util`, `${R}/lib`);
    const noExplicitFiles = explicitCollapsedPaths([]);
    const noExplicitFolders = explicitCollapsedPaths([]);
    for (const level of ["symbol", "detail"] as const) {
      const state = levelGroupState(level, allFiles, { files: noExplicitFiles, folders: noExplicitFolders }, none, R);
      const projected = projectNodes(graph, new Set(state.files), new Set(state.folders), R);
      assert.deepStrictEqual([...state.files], [], "default folded files are not mistaken for user intent");
      assert.deepStrictEqual([...state.folders], []);
      assert.strictEqual(projected.get("fc")?.reason, "visible", "inactive file symbol is visible");
      assert.strictEqual(projected.get("fd")?.reason, "visible", "symbol from another inactive folder is visible");
      assert.strictEqual(projected.get("K.m1")?.visibleId, "K", "existing class-member representation is preserved");
      assert.ok(defaultFiles.has(B) && defaultFolders.has(`${R}/lib`), "legacy default state remains distinct");

      const fileStates = recordExplicitGroupState([], C, true);
      const folderStates = recordExplicitGroupState([], `${R}/lib`, true);
      const explicit = levelGroupState(level, allFiles, {
        files: explicitCollapsedPaths(fileStates),
        folders: explicitCollapsedPaths(folderStates),
      }, none, R);
      const explicitProjection = projectNodes(graph, new Set(explicit.files), new Set(explicit.folders), R);
      assert.strictEqual(explicitProjection.get("fc")?.reason, "file-collapsed");
      assert.strictEqual(explicitProjection.get("fd")?.visibleId, `folder:${R}/lib`);
    }
  });

  test("File and Folder LODs use their whole-graph projection instead of default layout folds", () => {
    const emptyUserState = { files: explicitCollapsedPaths([]), folders: explicitCollapsedPaths([]) };
    const file = levelGroupState("file", allFiles, emptyUserState, none, R);
    assert.deepStrictEqual([...file.files].sort(), [...allFiles].sort());
    assert.deepStrictEqual([...file.folders], [], "inactive-folder defaults do not hide file groups");
    const folder = levelGroupState("folder", allFiles, emptyUserState, none, R);
    assert.deepStrictEqual([...folder.folders].sort(), [`${R}/lib`, `${R}/src/util`].sort());
    assert.deepStrictEqual([...folder.files].sort(), [...allFiles].sort());
  });

  test("explicit expand overrides a default fold while explicit collapse survives its default value", () => {
    const openedDefaultFile = recordExplicitGroupState([], B, false);
    const collapsedDefaultFile = recordExplicitGroupState([], B, true);
    assert.deepStrictEqual([...explicitCollapsedPaths(openedDefaultFile)], []);
    assert.deepStrictEqual([...explicitCollapsedPaths(collapsedDefaultFile)], [B]);
    const reopened = recordExplicitGroupState(collapsedDefaultFile, B, false);
    assert.deepStrictEqual([...explicitCollapsedPaths(reopened)], []);
  });

  test("records explicit collapse intent before the layout transition commits", () => {
    const path = `${R}/src/util`;
    const pendingCollapse = applyGroupToggle({ collapsed: [], collapsing: [], expanding: [] }, path, false);
    assert.deepStrictEqual(pendingCollapse.collapsed, [], "the animation has not committed the collapsed list yet");
    const explicit = recordExplicitGroupToggle([], path, false);
    assert.deepStrictEqual([...explicitCollapsedPaths(explicit)], [path]);
    assert.deepStrictEqual([...explicitCollapsedPaths(recordExplicitGroupToggle(explicit, path, true))], []);
  });
});

suite("P17-B semantic projection: layout, summaries, signatures", () => {
  test("anchoring: a folder collapsed by the level keeps its own size at its Symbol position", () => {
    const structure = [{ id: "folder:/w/lib", type: "folderGroup", position: { x: 500, y: 40 }, style: { width: 900, height: 700 } }];
    const projected = [{ id: "folder:/w/lib", type: "folderGroup", position: { x: 0, y: 0 }, style: { width: 360, height: 210 }, data: { collapsed: true } }];
    const out = anchorToLayout(projected, structure);
    assert.deepStrictEqual([out[0].position, out[0].style], [{ x: 500, y: 40 }, { width: 360, height: 210 }]);
  });

  test("anchoring keeps Structure positions and folder sizes; a collapsed file keeps its own size", () => {
    const structure = [
      { id: "folder:/w/src", type: "folderGroup", position: { x: 0, y: 0 }, style: { width: 1200, height: 900 } },
      { id: "file:a", type: "fileGroup", parentNode: "folder:/w/src", position: { x: 34, y: 122 }, style: { width: 700, height: 600 } },
    ];
    const projected = [
      { id: "folder:/w/src", type: "folderGroup", position: { x: 0, y: 0 }, style: { width: 420, height: 300 }, data: 1 },
      { id: "file:a", type: "fileGroup", parentNode: "folder:/w/src", position: { x: 34, y: 122 }, style: { width: 320, height: 176 }, data: 2 },
      { id: "x", type: "fileGroup", parentNode: "folder:/w/src", position: { x: 9, y: 9 }, data: 3 },
    ];
    const out = anchorToLayout(projected, structure);
    assert.deepStrictEqual(out[0].style, { width: 1200, height: 900 });
    assert.deepStrictEqual([out[1].position, out[1].style], [{ x: 34, y: 122 }, { width: 320, height: 176 }]);
    assert.strictEqual(out[2], projected[2], "not in Structure: unchanged");
    assert.strictEqual(out[1].data, 2, "data kept");
    assert.deepStrictEqual(absolutePosition(structure, "file:a"), { x: 34, y: 122 });
  });

  test("anchoring with keepGroupSizes (B7 visibility experiment): collapsed groups keep the Symbol size and position too; what is left out is simply absent", () => {
    const structure = [
      { id: "folder:/w/lib", type: "folderGroup", position: { x: 500, y: 40 }, style: { width: 900, height: 700 } },
      { id: "file:a", type: "fileGroup", parentNode: "folder:/w/lib", position: { x: 34, y: 122 }, style: { width: 700, height: 600 } },
      { id: "fn:1", type: "code", parentNode: "file:a", position: { x: 20, y: 90 } },
    ];
    const projected = [
      { id: "folder:/w/lib", type: "folderGroup", position: { x: 0, y: 0 }, style: { width: 360, height: 210 }, data: { collapsed: true } },
    ];
    const folderView = anchorToLayout(projected, structure, { keepGroupSizes: true });
    assert.deepStrictEqual([folderView[0].position, folderView[0].style], [{ x: 500, y: 40 }, { width: 900, height: 700 }]);
    assert.strictEqual(folderView.length, 1, "the files and symbols are not passed on");
    const fileView = anchorToLayout([
      { id: "folder:/w/lib", type: "folderGroup", position: { x: 0, y: 0 }, style: { width: 420, height: 300 }, data: { collapsed: false } },
      { id: "file:a", type: "fileGroup", parentNode: "folder:/w/lib", position: { x: 0, y: 0 }, style: { width: 320, height: 176 }, data: { collapsed: true } },
    ], structure, { keepGroupSizes: true });
    assert.deepStrictEqual([fileView[1].position, fileView[1].style], [{ x: 34, y: 122 }, { width: 700, height: 600 }]);
    const unchanged = anchorToLayout(projected, structure);
    assert.deepStrictEqual(unchanged[0].style, { width: 360, height: 210 }, "without the option the earlier behaviour stands");
  });

  test("a selection of groups only does not hold the Auto layer; any code node does (D2)", () => {
    const kinds: Record<string, string> = { "file:/w/a.ts:0": "file", "function:/w/a.ts:1": "function" };
    const kindOf = (id: string) => kinds[id];
    assert.strictEqual(isGroupOnlySelection([], kindOf), false, "no selection holds nothing here");
    assert.strictEqual(isGroupOnlySelection(["folder:/w/src"], kindOf), true);
    assert.strictEqual(isGroupOnlySelection(["file:/w/a.ts:0", "folder:/w/src"], kindOf), true);
    assert.strictEqual(isGroupOnlySelection(["function:/w/a.ts:1"], kindOf), false);
    assert.strictEqual(isGroupOnlySelection(["folder:/w/src", "function:/w/a.ts:1"], kindOf), false, "a group with a code node: the code node holds");
  });

  test("group visibility within a layer (D2): show and hide one group at a time, nothing else changes", () => {
    const files = [`${R}/src/a.ts`, `${R}/src/util/b.ts`, `${R}/src/util/c.ts`];
    const none = { files: new Set<string>(), folders: new Set<string>() };
    // File layer: every file is drawn hidden (its symbols not shown); folders open. Show one file.
    let o = toggleGroupVisibility(NO_VISIBILITY_OVERRIDES, "file", files[1], true);
    let st = visibilityGroupState("file", files, none, o, R);
    assert.deepStrictEqual([...st.files].sort(), [files[0], files[2]].sort(), "only the clicked file opens");
    // Hide a folder at the same layer: it is added as hidden, the opened file stays opened.
    o = toggleGroupVisibility(o, "folder", `${R}/src/util`, false);
    st = visibilityGroupState("file", files, none, o, R);
    assert.ok(st.folders.has(`${R}/src/util`));
    assert.ok(!st.files.has(files[1]), "the file shown earlier is still shown (its folder is hidden separately)");
    // Show it again, hide the file again: back to the layer's own state.
    o = toggleGroupVisibility(toggleGroupVisibility(o, "folder", `${R}/src/util`, true), "file", files[1], false);
    st = visibilityGroupState("file", files, none, o, R);
    assert.deepStrictEqual([...st.files].sort(), [...files].sort());
    assert.strictEqual(st.folders.size, 0);
    // Symbol layer: nothing hidden by the layer; hiding one file hides only that file's symbols.
    st = visibilityGroupState("symbol", files, none, toggleGroupVisibility(NO_VISIBILITY_OVERRIDES, "file", files[0], false), R);
    assert.deepStrictEqual([...st.files], [files[0]]);
    assert.strictEqual(visibilityGroupState("symbol", files, none, NO_VISIBILITY_OVERRIDES, R).files.size, 0);
    // The inputs are not changed.
    assert.strictEqual(NO_VISIBILITY_OVERRIDES.closeFiles.size, 0);
  });

  test("summaries count only what the graph holds; count text shared by both renderers", () => {
    const inB = graph.nodes.filter((n) => n.file === B && n.kind !== "file");
    assert.strictEqual(summarizeFile(inB), "1 class · 2 methods");
    assert.strictEqual(summarizeFile([]), "module code");
    assert.strictEqual(summarizeFolder(1, 1), "1 file · 1 element");
    assert.strictEqual(groupCountText("file", 3, true), "3 hidden");
    assert.strictEqual(groupCountText("folder", 2, false), "2 files");
    assert.strictEqual(groupCountText("file", 3, true, "1 class · 2 methods"), "1 class · 2 methods");
  });

  test("signatures as the Inspector shows them", () => {
    assert.strictEqual(formatSignature(graph.nodes.find((n) => n.id === "fc")!), "(x: number, y?: string): void");
    assert.strictEqual(formatSignature(graph.nodes.find((n) => n.id === "fd")!), "(z) => z");
    assert.strictEqual(formatSignature(graph.nodes.find((n) => n.id === "fa1")!), null);
  });
});
