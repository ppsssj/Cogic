// P24-B2: the common Export Snapshot. Built once from the live analysis/display state (read-only), mapped to portable ids at this
// boundary, and then written by independent writers (Graph Data JSON, Analysis Report HTML, SVG metadata). Pure: no DOM, no vscode.
import type { GraphEdge, GraphNode, GraphPayload } from "./protocol";
import { COMPARISON_METRICS, UNCERTAINTY_NOTE } from "./runtimeComparisonPresentation";
import { PortableIds, scrubLocalPaths } from "./exportPortable";
import { buildSourceLink, parseRemote, sourceStateFor, type FileFacts, type ParsedRemote, type RepoFacts, type SourceState } from "./exportProvenance";

export const EXPORT_SCHEMA = "cogic.export.v2";
export type ExportMode = "explorer" | "static" | "runtime" | "compare" | "architecture";
export type DisplayInfo = {
  nodes: Array<{ id: string; kind: string; x?: number; y?: number; w?: number; h?: number; parent?: string | null }>;
  edges: Array<{ id: string; source: string; target: string; type: string; kind: string; members: string[] }>;
};
export type ProvenanceFacts = {
  gitAvailable: boolean; reason?: string; workspaceRoots: string[];
  repos: Array<{ index: number; commit?: string; hasRemote: boolean; remote: ParsedRemote | null; containedInUpstream?: boolean; headChangedAt?: number; treeChangedAt?: number; trackingSince?: number }>;
  files: Array<{ file: string; repoIndex?: number; repoRelative?: string; tracked: boolean; dirty: boolean; unsavedBuffer: boolean; modifiedAfterAnalysis?: boolean; cleanedAt?: number; trackedUnknown?: boolean; statusUnknown?: boolean }>;
};
export type StaticSummary = {
  startId: string; endId: string; graphDepth: number; reachable: boolean; nodeIds: string[]; edgeIds: string[];
  branchNodeIds: string[]; mergeNodeIds: string[]; cyclicComponents: string[][]; truncated: boolean; searchSteps: number;
  representativePaths: Array<{ nodeIds: string[]; edgeIds: string[] }>; selectedPathIndex: number | null;
};
export type ObservationSummary = {
  status?: string; captureMode?: string; snapshots: number; observedAts: string[];
  matchesStatic: number; runtimeOnly: number; staticOnly: number; possiblyObservedStaticRelations: number; unresolvedObservations: number;
  startId?: string; endId?: string;
};
export type ArchitectureSummary = {
  level: string; policy: string; scope: { kind: string; description: string }; units: number; edges: number; relations: number;
  unitsInCycles: number; sccs: Array<{ units: string[]; edges: number }>;
  fanIn: { min: number; median: number; p90: number; max: number }; fanOut: { min: number; median: number; p90: number; max: number };
  metrics: Array<{ unit: string; fanIn: number; fanOut: number; instability: number | null; scc: number | null }>; analyzedFiles?: number;
};
export type ExportInput = {
  cogicVersion: string; exportedAt: string; renderer: "webgl" | "reactflow";
  roots: string[]; graph: GraphPayload;
  identity: { graphRevision: string; graphDepth: number; analysisAt: number; runtimeSessionId?: string };
  view: { mode: ExportMode; semanticLevel: string | null; semanticSetting: string; filter: string; searchQuery: string; rootTarget: string | null;
    focusedIds: string[]; theme: "light" | "dark" | "unknown"; collapsedFiles: string[]; collapsedFolders: string[] };
  display: DisplayInfo | null;
  staticAnalysis?: StaticSummary | null; observation?: ObservationSummary | null; architecture?: ArchitectureSummary | null;
  provenance: ProvenanceFacts | null;
  options: { includeProvenance: boolean };
  title: string;
  /** The id mapping already used for the picture (vector SVG data attributes), so both agree. Created when absent. */
  ids?: PortableIds;
};
export type PortableNode = { id: string; kind: string; name: string; subkind?: string; file: string; parent?: string; startLine?: number; endLine?: number; signature?: string };
/** COMP-S3: an optional list; `sites` hold portable (workspace-relative) files, `siteCount` is set when the analysis listed fewer than it found. Older consumers ignore both. */
export type PortableEdge = { id: string; kind: string; source: string; target: string; label?: string; sites?: Array<{ file: string; line: number; column: number }>; siteCount?: number };
export type SourceRef = { file: string; state: SourceState; reason: string; commit?: string; repo?: string; repoPath?: string };
export type ExportSnapshot = {
  schema: typeof EXPORT_SCHEMA; title: string; exportedAt: string; cogicVersion: string;
  identity: { graphRevision: string; graphDepth: number; runtimeSessionId?: string; analysisAt: string };
  scope: { mode: ExportMode; renderer: string; semanticLevel: string | null; semanticSetting: string; filter: string; searchQuery: string; rootTarget: string | null; roots: number; analysisKind: string; nodes: number; edges: number };
  graph: { nodes: PortableNode[]; edges: PortableEdge[] };
  presentation: { theme: string; focusedIds: string[]; collapsedFiles: string[]; collapsedFolders: string[]; display: { nodeIds: string[]; nodes: Array<{ id: string; kind: string; x?: number; y?: number; w?: number; h?: number; parent?: string }>; edges: Array<{ id: string; source: string; target: string; kind: string; members: string[] }> } | null };
  analysis: { static?: unknown; observation?: unknown; architecture?: unknown };
  provenance: { included: boolean; state: SourceState | "not-included"; summary: string; repos: Array<{ id: string; commit?: string; remote?: string; webBase?: string; remoteStatus: string }>; counts: Record<string, number>; files: SourceRef[]; notices: string[] };
  privacy: { absolutePathsRemoved: boolean; scrubbedStrings: number; sourceTextIncluded: false; runtimeValuesIncluded: false; notice: string };
  limitations: string[];
};

const MODE_LIMITATIONS: Record<ExportMode, string[]> = {
  explorer: ["Shows the static analysis graph at the level and filter in effect when exported."],
  static: ["Static analysis: relations are possible calls found in source, not executions.", "Representative paths are a limited sample, not every path between the endpoints."],
  runtime: ["Runtime content is a set of observed stack samples; it is not a complete execution trace.", "Absent observations do not mean a relation never executes."],
  compare: [`Static Only: ${COMPARISON_METRICS.staticOnly.description}`, UNCERTAINTY_NOTE],
  architecture: ["Architecture Health describes only the analysed graph scope and policy shown; it is not an assessment of the whole repository."],
};

function signatureText(n: GraphNode): string | undefined {
  if (typeof n.signature === "string") return n.signature;
  const sig = n.sig;
  if (sig && typeof sig === "object") return `(${sig.params.map((p) => `${p.name}${p.optional ? "?" : ""}: ${p.type}`).join(", ")})${sig.returnType ? `: ${sig.returnType}` : ""}`;
  return undefined;
}

function lines(n: GraphNode): { startLine?: number; endLine?: number } {
  const r = (n as { range?: { start?: { line: number }; end?: { line: number } } }).range;
  return r?.start && r.end ? { startLine: r.start.line + 1, endLine: r.end.line + 1 } : {};
}

export function buildExportSnapshot(input: ExportInput): ExportSnapshot {
  const ids = input.ids ?? new PortableIds(input.roots.map((path) => ({ path })));
  const allIds = [...input.graph.nodes.map((n) => n.id), ...input.graph.edges.map((e) => e.id),
    ...(input.display?.nodes.map((n) => n.id) ?? []), ...(input.display?.edges.flatMap((e) => [e.id, ...e.members]) ?? [])];
  ids.assign(allIds);
  let scrubbed = 0;
  const clean = (s: string | undefined) => { if (!s) return s; const r = scrubLocalPaths(ids.text(s)); scrubbed += r.count; return r.text; };
  const P = (id: string) => ids.id(id);
  const nodes: PortableNode[] = input.graph.nodes.map((n) => ({
    id: P(n.id), kind: n.kind, name: clean(n.name) ?? "", ...(n.subkind ? { subkind: n.subkind } : {}), file: n.file ? ids.path(n.file) : "",
    ...(n.parentId ? { parent: P(n.parentId) } : {}), ...lines(n), ...(signatureText(n) ? { signature: clean(signatureText(n)) } : {}),
  }));
  const edges: PortableEdge[] = input.graph.edges.map((e: GraphEdge) => ({ id: P(e.id), kind: e.kind, source: P(e.source), target: P(e.target), ...(e.label ? { label: clean(e.label) } : {}),
    ...(e.sites?.length ? { sites: e.sites.map((x) => ({ file: ids.path(x.file), line: x.line, column: x.column })) } : {}), ...(e.siteCount ? { siteCount: e.siteCount } : {}) }));
  const mapPath = (p: { nodeIds: string[]; edgeIds: string[] }) => ({ nodeIds: p.nodeIds.map(P), edgeIds: p.edgeIds.map(P) });
  const st = input.staticAnalysis;
  const analysis: ExportSnapshot["analysis"] = {};
  if (st) analysis.static = { startId: P(st.startId), endId: P(st.endId), graphDepth: st.graphDepth, reachable: st.reachable, nodeCount: st.nodeIds.length, edgeCount: st.edgeIds.length,
    branchNodes: st.branchNodeIds.map(P), mergeNodes: st.mergeNodeIds.map(P), cyclicComponents: st.cyclicComponents.map((c) => c.map(P)), truncated: st.truncated, searchSteps: st.searchSteps,
    representativePaths: st.representativePaths.map(mapPath), selectedPathIndex: st.selectedPathIndex, pathsAreRepresentative: true };
  if (input.observation) analysis.observation = { ...input.observation, startId: input.observation.startId ? P(input.observation.startId) : undefined, endId: input.observation.endId ? P(input.observation.endId) : undefined,
    kind: "observed-stack-samples", completeTrace: false };
  const ar = input.architecture;
  if (ar) analysis.architecture = { ...ar, sccs: ar.sccs.map((s) => ({ ...s, units: s.units.map((u) => clean(u)!) })), metrics: ar.metrics.slice(0, 500).map((m) => ({ ...m, unit: clean(m.unit)! })), metricsTruncated: ar.metrics.length > 500, wholeRepository: false };

  // provenance
  const pv = input.provenance;
  const files: SourceRef[] = [];
  const counts: Record<string, number> = { verified: 0, unverified: 0, "local-only": 0, modified: 0, unavailable: 0 };
  const notices: string[] = [];
  const repos: ExportSnapshot["provenance"]["repos"] = [];
  let overall: SourceState | "not-included" = "not-included";
  let summary = "Provenance was not included.";
  if (input.options.includeProvenance) {
    const byFile = new Map((pv?.files ?? []).map((f) => [f.file, f]));
    const seen = new Set<string>();
    for (const n of input.graph.nodes) {
      if (!n.file || seen.has(n.file) || n.kind === "external") continue;
      seen.add(n.file);
      const f = byFile.get(n.file);
      const repo = f?.repoIndex !== undefined ? pv?.repos.find((r) => r.index === f.repoIndex) : undefined;
      const repoFacts: RepoFacts | undefined = repo ? { rootPath: "", headCommit: repo.commit, hasRemote: repo.hasRemote, containedInUpstream: repo.containedInUpstream, headChangedAt: repo.headChangedAt, treeChangedAt: repo.treeChangedAt, trackingSince: repo.trackingSince } : undefined;
      const fileFacts: FileFacts | undefined = f ? { repoRelative: f.repoRelative, repoIndex: f.repoIndex, tracked: f.tracked, dirty: f.dirty, unsavedBuffer: f.unsavedBuffer, modifiedAfterAnalysis: f.modifiedAfterAnalysis, cleanedAt: f.cleanedAt, trackedUnknown: f.trackedUnknown, statusUnknown: f.statusUnknown } : undefined;
      const s = sourceStateFor(repoFacts, fileFacts, input.identity.analysisAt);
      counts[s.state]++;
      files.push({ file: ids.path(n.file), state: s.state, reason: s.reason, ...(repo?.commit ? { commit: repo.commit } : {}), ...(repo ? { repo: `repo${repo.index + 1}` } : {}), ...(f?.repoRelative ? { repoPath: ids.text(f.repoRelative) } : {}) });
    }
    for (const r of pv?.repos ?? []) repos.push({ id: `repo${r.index + 1}`, ...(r.commit ? { commit: r.commit } : {}), ...(r.remote?.webBase ? { remote: r.remote.webBase, webBase: r.remote.webBase } : r.remote ? { remote: r.remote.host } : {}),
      remoteStatus: !r.hasRemote ? "no remote" : r.containedInUpstream === true ? "commit in last-fetched remote-tracking branch" : r.containedInUpstream === false ? "ahead of remote-tracking branch (local-only)" : "unknown" });
    const total = files.length;
    overall = !pv || !pv.gitAvailable ? "unavailable" : counts.modified > 0 ? "modified" : counts.unavailable === total ? "unavailable" : counts["local-only"] > 0 ? "local-only" : counts.unverified > 0 ? "unverified" : total > 0 ? "verified" : "unavailable";
    summary = !pv?.gitAvailable ? `Git information is unavailable (${pv?.reason ?? "no response"}). Source links are not included.` : `${counts.verified} of ${total} source files match their commit; ${counts.modified} modified or stale, ${counts["local-only"]} local-only, ${counts.unverified} unverified, ${counts.unavailable} unavailable.`;
    notices.push("Recipients need access to the repository to open source links; private repositories are not reachable without it.",
      "A link only shows where the file was at the recorded commit; Cogic made no network request to check that the commit exists remotely.");
    if (counts.modified) notices.push("Some files differed from their commit when exported; links for those files are omitted.");
  }

  const limitations = [...MODE_LIMITATIONS[input.view.mode]];
  if (input.view.semanticLevel) limitations.push(`Semantic Zoom level in effect: ${input.view.semanticLevel}. Groups collapsed at this level hide the symbols inside them.`);
  if (st?.truncated) limitations.push("The path search reached its limit; the representative paths shown are incomplete.");
  const display = input.display;
  return {
    schema: EXPORT_SCHEMA, title: clean(input.title) ?? "Cogic export", exportedAt: input.exportedAt, cogicVersion: input.cogicVersion,
    identity: { graphRevision: input.identity.graphRevision, graphDepth: input.identity.graphDepth, ...(input.identity.runtimeSessionId ? { runtimeSessionId: input.identity.runtimeSessionId } : {}), analysisAt: new Date(input.identity.analysisAt).toISOString() },
    scope: { mode: input.view.mode, renderer: input.renderer, semanticLevel: input.view.semanticLevel, semanticSetting: input.view.semanticSetting, filter: input.view.filter, searchQuery: clean(input.view.searchQuery) ?? "",
      rootTarget: input.view.rootTarget ? ids.path(input.view.rootTarget) : null, roots: input.roots.length, analysisKind: input.view.mode === "runtime" || input.view.mode === "compare" ? "static graph with runtime observation" : input.view.mode, nodes: nodes.length, edges: edges.length },
    graph: { nodes, edges },
    presentation: { theme: input.view.theme, focusedIds: input.view.focusedIds.map(P), collapsedFiles: input.view.collapsedFiles.map((f) => ids.path(f)), collapsedFolders: input.view.collapsedFolders.map((f) => ids.path(f)),
      display: display ? { nodeIds: display.nodes.map((n) => P(n.id)), nodes: display.nodes.map((n) => ({ id: P(n.id), kind: n.kind, ...(n.x !== undefined ? { x: n.x, y: n.y, w: n.w, h: n.h } : {}), ...(n.parent ? { parent: P(n.parent) } : {}) })), edges: display.edges.map((e) => ({ id: P(e.id), source: P(e.source), target: P(e.target), kind: e.kind, members: e.members.map(P) })) } : null },
    analysis,
    provenance: { included: input.options.includeProvenance, state: overall, summary, repos, counts, files, notices },
    privacy: { absolutePathsRemoved: true, scrubbedStrings: scrubbed, sourceTextIncluded: false, runtimeValuesIncluded: false,
      notice: "Absolute local paths were removed from ids, paths and names. Text you choose to share elsewhere (for example symbol names or comments) is not anonymised." },
    limitations,
  };
}

/** Graph Data v2: the snapshot itself. Differences from codegraph.flow.v1 are listed in docs/p24/P24-B_IMPLEMENTATION_REPORT.md. */
export function graphDataJson(snapshot: ExportSnapshot): string { return JSON.stringify(snapshot, null, 2); }

/** A source link for a node, from the snapshot alone (state, commit, repo-relative path and remote are all recorded in it). */
export function sourceLinkFor(snapshot: ExportSnapshot, node: PortableNode): { url: string | null; reason?: string } {
  const ref = snapshot.provenance.files.find((f) => f.file === node.file);
  if (!ref) return { url: null, reason: "no provenance for this file" };
  const repo = snapshot.provenance.repos.find((r) => r.id === ref.repo);
  return buildSourceLink(repo?.webBase ? parseRemote(repo.webBase) : null, ref.commit, ref.repoPath,
    node.startLine && node.endLine ? { startLine: node.startLine, endLine: node.endLine } : undefined, ref.state);
}
