import * as assert from "assert";
import * as os from "os";
import * as path from "path";
import * as vscode from "vscode";
import { collectExportProvenance, GitTracker } from "../panel/exportProvenanceHost";
import { sourceStateFor, type RepoFacts } from "../shared/exportProvenance";

/** The file as the analyzer spells it (forward slashes) and as `uri.fsPath` spells it (platform separators). */
suite("export provenance: analyzer paths are matched against the Git and editor paths", () => {
  const root = path.join(os.tmpdir(), "cogic-prov");
  const uri = (name: string) => vscode.Uri.file(path.join(root, name));
  const analyzed = (name: string) => uri(name).fsPath.replace(/\\/g, "/").replace(/^[a-z]:/, (drive) => drive.toUpperCase());

  function setup(options: { status?: "missing" | "fails" } = {}) {
    let changed: (() => void) | undefined;
    let pending: (() => void) | undefined;
    const state = {
      HEAD: { commit: "abc1234", upstream: { remote: "origin", name: "main" }, ahead: 0 },
      remotes: [{ name: "origin", fetchUrl: "https://github.com/o/r.git" }],
      workingTreeChanges: [] as { uri: vscode.Uri; status: number }[], indexChanges: [], mergeChanges: [], untrackedChanges: [],
      onDidChange: (listener: () => void) => { changed = listener; return { dispose: () => { changed = undefined; } }; },
    };
    const repo = {
      rootUri: vscode.Uri.file(root), state,
      getObjectDetails: async () => ({ object: "0" }),
      status: options.status === "missing" ? undefined : async () => {
        if (options.status === "fails") { throw new Error("git failed"); }
        pending?.(); pending = undefined; changed?.();
      },
    };
    const tracker = new GitTracker();
    (tracker as unknown as { api: unknown }).api = { repositories: [repo], getRepository: () => repo };
    return {
      tracker, state,
      /** A change on disk that the Git extension has not noticed yet: it appears at the next status(). */
      later: (apply: () => void) => { pending = apply; },
      async state_(name: string, analysisAt = Date.now() + 1000) {
        const reply = await collectExportProvenance(tracker, "r", [analyzed(name)], analysisAt);
        const facts = reply.repos[0], file = reply.files[0];
        const repoFacts: RepoFacts = { rootPath: root, headCommit: facts.commit, hasRemote: facts.hasRemote, containedInUpstream: facts.containedInUpstream, headChangedAt: facts.headChangedAt, trackingSince: 1 };
        return sourceStateFor(repoFacts, file, analysisAt);
      },
    };
  }
  const modified = (name: string) => ({ uri: uri(name), status: 5 });

  test("a committed, unchanged file is verified", async () => {
    assert.strictEqual((await setup().state_("a.ts")).state, "verified");
  });

  test("an uncommitted file is modified", async () => {
    const s = setup(); s.state.workingTreeChanges.push(modified("a.ts"));
    assert.deepStrictEqual(await s.state_("a.ts"), { state: "modified", reason: "file has uncommitted changes" });
  });

  test("a change the Git extension has not noticed yet is read before judging", async () => {
    const s = setup(); s.later(() => s.state.workingTreeChanges.push(modified("a.ts")));
    assert.strictEqual((await s.state_("a.ts")).reason, "file has uncommitted changes");
  });

  test("a file reverted after the analysis stays modified", async () => {
    const s = setup(); s.state.workingTreeChanges.push(modified("a.ts"));
    const analysisAt = Date.now();
    await s.state_("a.ts", analysisAt);
    s.later(() => s.state.workingTreeChanges.length = 0);
    assert.deepStrictEqual(await s.state_("a.ts", analysisAt), { state: "modified", reason: "the file's uncommitted changes were reverted or committed after the analysis ran" });
  });

  for (const status of ["fails", "missing"] as const) {
    test(`Git status that ${status === "fails" ? "cannot be read" : "cannot be requested"} is never verified`, async () => {
      assert.strictEqual((await setup({ status }).state_("a.ts")).state, "unverified");
    });
  }

  test("an unsaved editor buffer is modified", async () => {
    await vscode.workspace.fs.createDirectory(vscode.Uri.file(root));
    const file = uri(`unsaved-${Date.now()}.ts`);
    await vscode.workspace.fs.writeFile(file, Buffer.from("export const a = 1;\n"));
    try {
      const document = await vscode.workspace.openTextDocument(file);
      const edit = new vscode.WorkspaceEdit();
      edit.insert(file, new vscode.Position(0, 0), "// unsaved\n");
      await vscode.workspace.applyEdit(edit);
      assert.ok(document.isDirty);
      assert.strictEqual((await setup().state_(path.relative(root, file.fsPath))).reason, "the editor holds unsaved changes to this file");
      await vscode.commands.executeCommand("workbench.action.files.revert");
    } finally {
      await vscode.workspace.fs.delete(file);
    }
  });
});
