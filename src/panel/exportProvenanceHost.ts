// P24-B5: collects Git facts for an export through the built-in `vscode.git` API. No shell, no network, no fetch/push.
// Everything is best effort: any failure yields "unavailable" facts and never blocks an export.
import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { parseRemote, type ExportProvenanceReply } from "../shared/exportProvenance";

type GitChange = { uri: vscode.Uri; status: number };
type GitRepo = {
  rootUri: vscode.Uri;
  state: {
    HEAD?: { commit?: string; upstream?: { remote: string; name: string }; ahead?: number };
    remotes: Array<{ name: string; fetchUrl?: string; pushUrl?: string }>;
    workingTreeChanges: GitChange[]; indexChanges: GitChange[]; mergeChanges: GitChange[]; untrackedChanges?: GitChange[];
    onDidChange: vscode.Event<void>;
  };
  /** Re-reads the repository state (a local `git status`; no network). */
  status?(): Promise<void>;
  getObjectDetails?(treeish: string, path: string): Promise<{ object: string }>;
};
type GitApi = { repositories: GitRepo[]; getRepository(uri: vscode.Uri): GitRepo | null };

const UNTRACKED = 7; // vscode.git Status.UNTRACKED
const MAX_FILES = 2000;

/**
 * One key per file. Analyzer paths use forward slashes and may differ in drive-letter case from `uri.fsPath`; comparing the raw
 * strings on Windows matched nothing, so changed and unsaved files were reported as matching the commit.
 */
function fileKey(file: string): string {
  const normalized = vscode.Uri.file(file).fsPath;
  return process.platform === "win32" ? normalized.toLowerCase() : normalized;
}

/** Tracks when each repository's HEAD / working tree last changed since the panel opened (to detect staleness after an analysis). */
export class GitTracker implements vscode.Disposable {
  private readonly subs: vscode.Disposable[] = [];
  private readonly head = new Map<string, { commit?: string; headChangedAt: number; treeKey: string; treeChangedAt: number; trackingSince: number; dirty: Set<string> }>();
  /** when each file last went from changed to clean, as observed (undefined = never observed) */
  private readonly cleaned = new Map<string, number>();
  private api: GitApi | undefined;
  private started = false;

  async getApi(): Promise<GitApi | undefined> {
    if (this.api) return this.api;
    try {
      const ext = vscode.extensions.getExtension("vscode.git");
      if (!ext) return undefined;
      const exports = ext.isActive ? ext.exports : await ext.activate();
      const api = exports?.getAPI?.(1) as GitApi | undefined;
      if (!api) return undefined;
      this.api = api;
      this.start(api);
      return api;
    } catch { return undefined; }
  }
  private treeKey(r: GitRepo) {
    const names = (c: GitChange[]) => c.map((x) => `${x.status}:${x.uri.fsPath}`).sort().join("|");
    return [names(r.state.workingTreeChanges), names(r.state.indexChanges), names(r.state.mergeChanges), names(r.state.untrackedChanges ?? [])].join("#");
  }
  private dirtySet(r: GitRepo) {
    const s = new Set<string>();
    for (const list of [r.state.workingTreeChanges, r.state.indexChanges, r.state.mergeChanges]) for (const c of list) s.add(fileKey(c.uri.fsPath));
    return s;
  }
  cleanedAt(file: string) { return this.cleaned.get(fileKey(file)); }
  private watch(r: GitRepo) {
    const key = r.rootUri.fsPath;
    if (this.head.has(key)) return;
    this.head.set(key, { commit: r.state.HEAD?.commit, headChangedAt: 0, treeKey: this.treeKey(r), treeChangedAt: 0, trackingSince: Date.now(), dirty: this.dirtySet(r) });
    this.subs.push(r.state.onDidChange(() => {
      const h = this.head.get(key);
      if (!h) return;
      const now = Date.now();
      if (r.state.HEAD?.commit !== h.commit) { h.commit = r.state.HEAD?.commit; h.headChangedAt = now; }
      const k = this.treeKey(r);
      if (k !== h.treeKey) {
        h.treeKey = k; h.treeChangedAt = now;
        const next = this.dirtySet(r);
        for (const p of h.dirty) if (!next.has(p)) this.cleaned.set(p, now);
        h.dirty = next;
      }
    }));
  }
  private start(api: GitApi) {
    if (this.started) return;
    this.started = true;
    for (const r of api.repositories) this.watch(r);
  }
  changed(r: GitRepo) { this.watch(r); return this.head.get(r.rootUri.fsPath); }
  dispose() { for (const s of this.subs) s.dispose(); this.subs.length = 0; this.head.clear(); }
}

export async function collectExportProvenance(tracker: GitTracker, requestId: string, files: string[], analysisAt: number): Promise<ExportProvenanceReply> {
  const workspaceRoots = (vscode.workspace.workspaceFolders ?? []).map((f) => f.uri.fsPath);
  const base: ExportProvenanceReply = { requestId, gitAvailable: false, workspaceRoots, repos: [], files: [] };
  const api = await tracker.getApi();
  if (!api) return { ...base, reason: "the built-in Git extension is not available or is disabled" };
  const list = [...new Set(files)].slice(0, MAX_FILES);
  const repoIndex = new Map<string, number>();
  const repos: ExportProvenanceReply["repos"] = [];
  const out: ExportProvenanceReply["files"] = [];
  const dirtyDocs = new Set(vscode.workspace.textDocuments.filter((d) => d.isDirty).map((d) => fileKey(d.uri.fsPath)));
  const stale = new Set<number>(); // repositories whose state could not be re-read
  let probes = 0;
  for (const file of list) {
    const entry: ExportProvenanceReply["files"][number] = { file, tracked: false, dirty: false, unsavedBuffer: dirtyDocs.has(fileKey(file)) };
    try {
      const repo = api.getRepository(vscode.Uri.file(file));
      if (repo) {
        const root = repo.rootUri.fsPath;
        let idx = repoIndex.get(root);
        if (idx === undefined) {
          idx = repos.length;
          repoIndex.set(root, idx);
          const t = tracker.changed(repo); // subscribe first, so that what the refresh reveals is observed
          try { if (!repo.status) { throw new Error("no status()"); } await repo.status(); } catch { stale.add(idx); }
          const remotes = repo.state.remotes;
          const preferred = remotes.find((r) => r.name === repo.state.HEAD?.upstream?.remote) ?? remotes.find((r) => r.name === "origin") ?? remotes[0];
          const up = repo.state.HEAD?.upstream;
          repos.push({
            index: idx, commit: repo.state.HEAD?.commit, hasRemote: remotes.length > 0,
            // credentials/tokens are dropped by parseRemote; the raw URL never leaves this function
            remote: parseRemote(preferred?.fetchUrl ?? preferred?.pushUrl),
            containedInUpstream: up ? (repo.state.HEAD?.ahead ?? 0) === 0 : undefined,
            headChangedAt: t?.headChangedAt, treeChangedAt: t?.treeChangedAt, trackingSince: t?.trackingSince,
          });
        }
        const rel = path.relative(root, file).split(path.sep).join("/");
        if (!rel.startsWith("..") && !path.isAbsolute(rel)) {
          entry.repoIndex = idx; entry.repoRelative = rel;
          const key = fileKey(file);
          const same = (c: GitChange) => fileKey(c.uri.fsPath) === key;
          if (stale.has(idx)) { entry.statusUnknown = true; }
          const untracked = repo.state.workingTreeChanges.some((c) => same(c) && c.status === UNTRACKED) || (repo.state.untrackedChanges ?? []).some(same);
          entry.dirty = !untracked && (repo.state.workingTreeChanges.some(same) || repo.state.indexChanges.some(same) || repo.state.mergeChanges.some(same));
          if (untracked) entry.tracked = false;
          else if (entry.dirty) entry.tracked = true;
          else if (repo.getObjectDetails && probes++ < MAX_FILES) {
            // a clean file is tracked if HEAD has it; an ignored/untracked file is not listed above, so ask Git (local object lookup)
            try { await repo.getObjectDetails("HEAD", rel); entry.tracked = true; } catch { entry.tracked = false; }
          } else { entry.tracked = false; entry.trackedUnknown = true; }
        }
      }
      entry.cleanedAt = tracker.cleanedAt(file);
      try { entry.modifiedAfterAnalysis = fs.statSync(file).mtimeMs > analysisAt; } catch { /* file missing: leave undefined */ }
    } catch { /* leave the entry unavailable */ }
    out.push(entry);
  }
  return { ...base, gitAvailable: true, repos, files: out };
}
