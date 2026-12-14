// P24-B5: pure provenance rules. The extension host gathers plain facts through the `vscode.git` API (no shell, no network);
// these functions turn them into a state and, only when justified, a GitHub permalink. Nothing here guesses a position or version.
import { safeHttpsUrl } from "./exportPortable";

export type SourceState = "verified" | "unverified" | "local-only" | "modified" | "unavailable";

export type RepoFacts = {
  /** Repository root (absolute, host-side only; never exported). */
  rootPath: string;
  headCommit?: string;
  /** true when a remote-tracking upstream exists and HEAD is not ahead of it */
  containedInUpstream?: boolean;
  hasRemote: boolean;
  remoteUrl?: string;
  /** timestamps (ms) of the last observed HEAD change and working-tree change, tracked by the host since activation */
  headChangedAt?: number;
  treeChangedAt?: number;
  /** when the host started watching this repository (ms). Nothing before this moment is known. */
  trackingSince?: number;
};
export type FileFacts = {
  /** path relative to the repository root, forward slashes; undefined when the file is outside every repository */
  repoRelative?: string;
  repoIndex?: number;
  tracked: boolean;
  dirty: boolean;
  unsavedBuffer: boolean;
  modifiedAfterAnalysis?: boolean;
  /** last time (ms) the host saw this file go from "has uncommitted changes" to clean; undefined if never observed */
  cleanedAt?: number;
  /** the Git API could not tell whether the file is tracked */
  trackedUnknown?: boolean;
  /** the repository state could not be re-read, so an older, possibly clean, state may be showing */
  statusUnknown?: boolean;
};

export type ExportProvenanceReply = {
  requestId: string;
  gitAvailable: boolean;
  reason?: string;
  workspaceRoots: string[];
  repos: Array<{ index: number; commit?: string; hasRemote: boolean; remote: ParsedRemote | null; containedInUpstream?: boolean; headChangedAt?: number; treeChangedAt?: number; trackingSince?: number }>;
  files: Array<{ file: string; repoIndex?: number; repoRelative?: string; tracked: boolean; dirty: boolean; unsavedBuffer: boolean; modifiedAfterAnalysis?: boolean; cleanedAt?: number; trackedUnknown?: boolean; statusUnknown?: boolean }>;
};

export type ParsedRemote = { host: string; owner: string; repo: string; webBase: string } | { host: string; webBase: null };

/** Parses https / ssh / scp-like remotes; credentials, tokens and query strings are dropped. GitHub only builds a web base. */
export function parseRemote(raw: string | undefined): ParsedRemote | null {
  if (!raw) return null;
  let host = "", path = "";
  const scp = /^(?:[^@/\s]+@)?([^:/\s]+):(?!\/\/)([^\s]+)$/.exec(raw.trim());
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw.trim())) {
    try { const u = new URL(raw.trim()); host = u.hostname.toLowerCase(); path = u.pathname; } catch { return null; }
  } else if (scp) { host = scp[1].toLowerCase(); path = "/" + scp[2]; } else return null;
  path = path.replace(/\.git$/i, "").replace(/^\/+|\/+$/g, "");
  const parts = path.split("/");
  if (host === "github.com" && parts.length === 2 && parts.every((p) => /^[A-Za-z0-9._-]+$/.test(p))) {
    return { host, owner: parts[0], repo: parts[1], webBase: `https://github.com/${parts[0]}/${parts[1]}` };
  }
  return { host, webBase: null };
}

export function sourceStateFor(repo: RepoFacts | undefined, file: FileFacts | undefined, analysisAt: number): { state: SourceState; reason: string } {
  if (!repo || !file || file.repoRelative === undefined) return { state: "unavailable", reason: "file is not in a Git repository known to VS Code" };
  if (!repo.headCommit) return { state: "unavailable", reason: "repository has no commit yet" };
  if (file.unsavedBuffer) return { state: "modified", reason: "the editor holds unsaved changes to this file" };
  if (file.trackedUnknown) return { state: "unverified", reason: "this Git API version cannot tell whether the file is tracked" };
  if (!file.tracked) return { state: "modified", reason: "file is untracked" };
  if (file.dirty) return { state: "modified", reason: "file has uncommitted changes" };
  if (file.statusUnknown) return { state: "unverified", reason: "the current Git status could not be read" };
  // The analysis time is when the graph reached the panel; Git changes before the host started watching, or an uncommitted state that
  // was reverted/committed after the analysis, cannot be ruled out, so they are never reported as a match.
  if (repo.trackingSince === undefined || analysisAt < repo.trackingSince) return { state: "unverified", reason: "the analysis started before Git changes were being observed, so earlier source changes cannot be ruled out" };
  if (file.cleanedAt !== undefined && file.cleanedAt >= analysisAt) return { state: "modified", reason: "the file's uncommitted changes were reverted or committed after the analysis ran" };
  if (file.modifiedAfterAnalysis) return { state: "modified", reason: "file changed after the analysis ran" };
  if ((repo.headChangedAt ?? 0) > analysisAt) return { state: "modified", reason: "the repository commit changed after the analysis ran" };
  if (!repo.hasRemote) return { state: "local-only", reason: "repository has no remote" };
  if (repo.containedInUpstream === false) return { state: "local-only", reason: "commit is ahead of its remote-tracking branch (not pushed)" };
  if (repo.containedInUpstream === true) return { state: "verified", reason: "source matches the commit and the commit is in the last-fetched remote-tracking branch (no remote contact was made)" };
  return { state: "unverified", reason: "no upstream branch to compare with" };
}

/** A GitHub permalink, or null with the reason. The URL does not prove the commit is reachable by the reader. */
export function buildSourceLink(remote: ParsedRemote | null, commit: string | undefined, repoRelative: string | undefined, range: { startLine: number; endLine: number } | undefined, state: SourceState): { url: string | null; reason?: string } {
  if (state === "unavailable") return { url: null, reason: "no repository information" };
  if (state === "modified" && !repoRelative) return { url: null, reason: "no repository path" };
  if (!remote || remote.webBase === null) return { url: null, reason: remote ? `remote host ${remote.host} is not supported for line links` : "no remote" };
  if (!commit || !/^[0-9a-f]{7,64}$/i.test(commit) || !repoRelative) return { url: null, reason: "no commit or path" };
  if (state === "modified") return { url: null, reason: "source differs from the commit; a link would point at different lines" };
  const path = repoRelative.split("/").map(encodeURIComponent).join("/");
  const lines = range && range.startLine > 0 && range.endLine >= range.startLine ? `#L${range.startLine}${range.endLine > range.startLine ? `-L${range.endLine}` : ""}` : "";
  const url = safeHttpsUrl(`${remote.webBase}/blob/${commit}/${path}${lines}`);
  return url ? { url } : { url: null, reason: "link failed validation" };
}
