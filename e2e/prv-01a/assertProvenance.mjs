import { execFileSync } from "node:child_process";
import { realpathSync, statSync } from "node:fs";
import { freemem } from "node:os";
import path from "node:path";

export const HEAD_CHANGED = "the repository commit changed after the analysis ran";
const slash = value => value.replaceAll("\\", "/");
const canonical = value => {
  const normalized = slash(path.resolve(value));
  return process.platform === "win32" ? normalized.toLowerCase() : normalized;
};

function requireFact(condition, code, detail) {
  if (!condition) throw Object.assign(new Error(`${code}: ${detail}`), { code });
}

function exactlyOne(matches, code, detail) {
  requireFact(matches.length === 1, code, `${detail} (found ${matches.length})`);
  return matches[0];
}

export function git(cwd, ...args) {
  requireFact(freemem() > 700 * 1048576, "LOW_MEMORY", "700 MiB safety cutoff");
  return execFileSync("git", ["-C", cwd, "-c", "protocol.allow=never", "-c", "core.hooksPath=.git/prv-fixture-no-hooks",
    "-c", "commit.gpgsign=false", ...args], { encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function checkOnDisk(target) {
  const { file, repoRoot, repoPath, commit } = target;
  requireFact(path.isAbsolute(file) && statSync(file, { throwIfNoEntry: false })?.isFile(), "DISK_FILE", file);
  const absolute = realpathSync(file);
  let actualRoot;
  try {
    actualRoot = git(path.dirname(absolute), "rev-parse", "--show-toplevel");
  } catch (error) {
    if (error.code === "LOW_MEMORY") throw error;
    requireFact(false, "DISK_REPO", file);
  }
  requireFact(canonical(actualRoot) === canonical(realpathSync(repoRoot)), "DISK_REPO", file);
  requireFact(slash(path.relative(actualRoot, absolute)) === repoPath, "DISK_REPO_PATH", file);
  requireFact(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit) && git(actualRoot, "rev-parse", "HEAD") === commit, "DISK_COMMIT", file);
  return absolute;
}

function graphDefinition(graph, file, expected, code) {
  return exactlyOne(graph.nodes.filter(node =>
    node.file && canonical(node.file) === canonical(file) &&
    node.name === expected.name && node.kind === expected.kind &&
    !["external", "file"].includes(node.kind) && node.range?.start && node.range?.end),
  code, `${file} · ${expected.name}`);
}

function exportDefinition(snapshot, ids, node) {
  return exactlyOne(snapshot.graph.nodes.filter(portable =>
    portable.id === ids.id(node.id) && portable.file === ids.path(node.file) &&
    portable.kind === node.kind && portable.name === node.name &&
    portable.startLine === node.range.start.line + 1 && portable.endLine === node.range.end.line + 1),
  "EXPORT_DEFINITION", node.id);
}

/** Validate one capture. ids must use the export controller's roots and original graph ID assignment. */
export function assertProvenance({ graph, snapshot, ids, targets, overall, sourceLinkFor }) {
  requireFact(targets.length > 0 && new Set(targets.map(target => canonical(target.file))).size === targets.length,
    "TARGETS", "distinct target files are required");
  const repoIds = new Map();
  const receipts = targets.map(target => {
    const absolute = checkOnDisk(target);
    const definition = graphDefinition(graph, absolute, target.definition, "GRAPH_DEFINITION");
    const caller = graphDefinition(graph, target.caller.file, target.caller, "GRAPH_CALLER");
    const edge = exactlyOne(graph.edges.filter(item =>
      item.source === caller.id && item.target === definition.id && item.kind === target.relationKind &&
      (target.edgeId === undefined || item.id === target.edgeId)),
    "GRAPH_RELATION", `${caller.id} → ${definition.id}`);
    const exported = exportDefinition(snapshot, ids, definition);
    const exportedCaller = exportDefinition(snapshot, ids, caller);
    exactlyOne(snapshot.graph.edges.filter(item => item.id === ids.id(edge.id) &&
      item.kind === edge.kind && item.source === exportedCaller.id && item.target === exported.id),
    "EXPORT_RELATION", edge.id);

    requireFact(snapshot.provenance.included, "EXPORT_PROVENANCE_DISABLED", target.file);
    const row = exactlyOne(snapshot.provenance.files.filter(file => file.file === exported.file),
      "EXPORT_FILE_CARDINALITY", exported.file);
    const repo = exactlyOne(snapshot.provenance.repos.filter(candidate => candidate.id === row.repo),
      "EXPORT_REPOSITORY", exported.file);
    const rootKey = canonical(target.repoRoot);
    requireFact(!repoIds.has(repo.id) || repoIds.get(repo.id) === rootKey, "EXPORT_REPOSITORY", exported.file);
    repoIds.set(repo.id, rootKey);
    requireFact(row.repoPath === target.repoPath, "EXPORT_REPO_PATH", exported.file);
    requireFact(repo.remote === target.remote && repo.webBase === target.webBase &&
      repo.remoteStatus === target.remoteStatus, "EXPORT_REPOSITORY", exported.file);
    requireFact(repo.commit === target.commit && row.commit === target.commit, "EXPORT_COMMIT", exported.file);
    requireFact(row.state === target.state, "EXPORT_STATE", `${exported.file}: ${row.state}`);
    requireFact(row.reason === target.reason, "EXPORT_REASON", `${exported.file}: ${row.reason}`);
    if (target.link !== undefined) {
      requireFact(typeof sourceLinkFor === "function" && sourceLinkFor(snapshot, exported).url === target.link,
        "EXPORT_LINK", exported.file);
    }
    return { file: absolute, repoRoot: target.repoRoot, repoPath: row.repoPath, commit: row.commit, state: row.state, reason: row.reason };
  });
  requireFact(snapshot.provenance.state === overall, "EXPORT_OVERALL", snapshot.provenance.state);
  return { receipts, graph, snapshot };
}

/** A gitlink is read from the parent commit, independently from the child repository's HEAD. */
export function assertGitlink(superRoot, gitlinkPath, childCommit) {
  const [mode, kind, sha] = git(superRoot, "ls-tree", "HEAD", "--", gitlinkPath).split(/\s+/);
  requireFact(mode === "160000" && kind === "commit" && sha === childCommit &&
    git(path.join(superRoot, gitlinkPath), "rev-parse", "HEAD") === childCommit, "SUBMODULE_GITLINK", gitlinkPath);
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sorted = entries => entries.map(entry => JSON.stringify(entry)).sort();
function graphIdentity(graph) {
  return [
    sorted(graph.nodes.map(({ id, name, kind, file, range }) => [id, name, kind, file, range])),
    sorted(graph.edges.map(({ id, source, target, kind, label, referenceContexts }) =>
      [id, source, target, kind, label, referenceContexts])),
  ];
}

/** Check complete traces for two identified Generate requests plus two already-validated captures. */
export function assertCacheHit({ before, after, original, replay, headChangedAt, profile, applied }) {
  requireFact(original.requestId && replay.requestId && original.requestId !== replay.requestId, "CACHE_REQUEST", "distinct request IDs required");
  const lookup = request => profile.filter(event => event.event === "cache.lookup" && event.requestId === request.requestId);
  const originalLookup = exactlyOne(lookup(original), "CACHE_LOOKUP", original.requestId);
  const replayLookup = exactlyOne(lookup(replay), "CACHE_LOOKUP", replay.requestId);
  requireFact(originalLookup.result === "miss" && replayLookup.result === "hit", "CACHE_LOOKUP", "original miss and replay hit required");
  const t0 = original.analyzedAt;
  requireFact(Number.isFinite(t0) && t0 > 0 && Date.parse(originalLookup.wallTime) <= t0 &&
    t0 < headChangedAt && headChangedAt <= Date.parse(replayLookup.wallTime) &&
    replay.analyzedAt === t0 && Date.parse(before.snapshot.identity.analysisAt) === t0 &&
    Date.parse(after.snapshot.identity.analysisAt) === t0 &&
    Date.parse(before.snapshot.exportedAt) >= t0 && Date.parse(after.snapshot.exportedAt) >= Date.parse(replayLookup.wallTime),
  "CACHE_TIME", "analysis, HEAD, cache and export times do not match");
  requireFact(profile.some(event => event.requestId === original.requestId && event.event === "analyzer.program.created") &&
    !profile.some(event => event.requestId === replay.requestId && ["analyzer.program.created", "depth.begin"].includes(event.event)),
  "CACHE_PROGRAM", "instrumented original Program required, replay must skip analysis");
  for (const [request, capture, cacheLookup] of [[original, before, originalLookup], [replay, after, replayLookup]]) {
    const event = exactlyOne(applied.filter(entry => entry.event === "analysisResult.applied.active.graph" &&
      entry.detail?.requestId === request.requestId), "CACHE_APPLIED", request.requestId);
    requireFact(event.detail.hasGraph && event.detail.nodes === capture.graph.nodes.length &&
      event.detail.edges === capture.graph.edges.length && Date.parse(event.at) >= Date.parse(cacheLookup.wallTime) &&
      Date.parse(event.at) <= Date.parse(capture.snapshot.exportedAt) &&
      request.graphRevision === capture.snapshot.identity.graphRevision, "CACHE_APPLIED", request.requestId);
  }
  requireFact(original.graphRevision !== replay.graphRevision && same(graphIdentity(before.graph), graphIdentity(after.graph)) &&
    same(graphIdentity(before.snapshot.graph), graphIdentity(after.snapshot.graph)),
  "CACHE_GRAPH", "original and replay must apply identical graph identities to distinct revisions");
  requireFact(before.receipts.length > 0 && before.receipts.length === after.receipts.length && before.receipts.every(prior =>
    prior.state === "verified" && after.receipts.some(current => canonical(current.file) === canonical(prior.file) &&
      canonical(current.repoRoot) === canonical(prior.repoRoot) && current.repoPath === prior.repoPath &&
      current.commit !== prior.commit && current.state === "modified" && current.reason === HEAD_CHANGED)),
  "CACHE_PROVENANCE", "all captured target files must transition from verified to HEAD-modified");
}
