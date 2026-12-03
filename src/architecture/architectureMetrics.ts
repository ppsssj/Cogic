/**
 * P19-A: architecture metrics over the analyzer's graph (docs/p19/p19a/METRIC-DEFINITIONS.md).
 *
 * A standalone module: it reads a GraphPayload (what the analyzer produces for the canvas) and never changes the
 * analyzer, the graph or any UI. It computes, per level (symbol, file, folder), the unit dependency graph, fan-in /
 * fan-out (distinct units and distinct relations), external dependencies, Martin's instability (file and folder only),
 * strongly connected components (Tarjan, iterative) with one shortest example cycle each, and distributions. It gives
 * no score and no threshold: values are structural facts, not judgements of code quality.
 */
import type { GraphEdgeKind, GraphNode, GraphPayload } from "../shared/protocol";
import { resolveExternalDuplicates } from "../shared/semanticProjection";

export type Level = "symbol" | "file" | "folder";
export type DependencyPolicy = { kinds: readonly GraphEdgeKind[]; name: string };
export const POLICIES: Record<"default" | "value" | "type" | "withDataflow", DependencyPolicy> = {
  default: { name: "default", kinds: ["calls", "constructs", "references", "updates"] },
  value: { name: "value", kinds: ["calls", "constructs", "updates"] },
  type: { name: "type", kinds: ["references"] },
  withDataflow: { name: "withDataflow", kinds: ["calls", "constructs", "references", "updates", "dataflow"] },
};

export type UnitMetrics = {
  unit: string;
  fanIn: number; fanOut: number; relIn: number; relOut: number;
  internal: number; externalOut: number; selfLoops: number;
  /** Martin's I = Ce / (Ca + Ce); file and folder levels only; null when Ca + Ce = 0 */
  instability: number | null;
  /** symbol level only: fanOut / (fanIn + fanOut) — not called instability (Martin defines it for packages) */
  symbolOutRatio: number | null;
  scc: number | null;
};
export type Scc = { id: number; units: string[]; edges: number; exampleCycle: string[] };
export type LevelReport = {
  level: Level; policy: string;
  units: number; edges: number; relations: number; internal: number; selfLoops: number; externalRelations: number;
  unitsInCycles: number; sccs: Scc[];
  fanIn: Distribution; fanOut: Distribution;
  metrics: UnitMetrics[];
  /** unit edges with their relation counts (from, to, relations) */
  edgeList: Array<[string, string, number]>;
};
export type Distribution = { min: number; median: number; p90: number; max: number };

export type ArchitectureInput = {
  graph: GraphPayload;
  /** workspace root (absolute); files outside it, or under node_modules, are external dependencies */
  root: string;
  policy?: DependencyPolicy;
};

const norm = (p: string) => p.replace(/\\/g, "/");

/** A node's place: its workspace-relative file and folder, or null when it is an external dependency. */
function placeOf(node: GraphNode, rootLower: string) {
  const file = norm(node.file);
  const lower = file.toLowerCase();
  if (!lower.startsWith(rootLower) || lower.includes("/node_modules/")) {return null;}
  const rel = file.slice(rootLower.length).replace(/^\/+/, "");
  const i = rel.lastIndexOf("/");
  return { file: rel, folder: i < 0 ? "." : rel.slice(0, i) };
}

/** External dependency key at file / folder level: the package (scoped name kept), or "lib" for other outside files. */
function externalKey(node: GraphNode) {
  const f = norm(node.file);
  const m = f.match(/\/node_modules\/((?:@[^/]+\/)?[^/]+)/);
  return m ? `pkg:${m[1]}` : "lib";
}

function distribution(values: number[]): Distribution {
  if (!values.length) {return { min: 0, median: 0, p90: 0, max: 0 };}
  const s = [...values].sort((a, b) => a - b);
  const q = (f: number) => s[Math.min(s.length - 1, Math.floor(f * s.length))];
  return { min: s[0], median: q(0.5), p90: q(0.9), max: s[s.length - 1] };
}

/** Tarjan's SCC, iterative (no recursion depth limit). Returns component index per node. */
export function tarjan(n: number, adj: ReadonlyArray<readonly number[]>): number[] {
  const index = new Array<number>(n).fill(-1), low = new Array<number>(n).fill(0), comp = new Array<number>(n).fill(-1);
  const onStack = new Array<boolean>(n).fill(false), stack: number[] = [];
  let next = 0, c = 0;
  for (let s = 0; s < n; s++) {
    if (index[s] !== -1) {continue;}
    const work: Array<[number, number]> = [[s, 0]];
    index[s] = low[s] = next++; stack.push(s); onStack[s] = true;
    while (work.length) {
      const top = work[work.length - 1];
      const [v, i] = top;
      if (i < adj[v].length) {
        top[1]++;
        const w = adj[v][i];
        if (index[w] === -1) { index[w] = low[w] = next++; stack.push(w); onStack[w] = true; work.push([w, 0]); }
        else if (onStack[w]) {low[v] = Math.min(low[v], index[w]);}
      } else {
        work.pop();
        if (work.length) { const p = work[work.length - 1][0]; low[p] = Math.min(low[p], low[v]); }
        if (low[v] === index[v]) {
          let w: number;
          do { w = stack.pop()!; onStack[w] = false; comp[w] = c; } while (w !== v);
          c++;
        }
      }
    }
  }
  return comp;
}

/** The shortest cycle through `start` inside its component (BFS over component edges). */
function shortestCycle(start: number, adj: ReadonlyArray<readonly number[]>, comp: readonly number[]): number[] {
  const prev = new Map<number, number>([[start, -1]]);
  const queue = [start];
  for (let h = 0; h < queue.length; h++) {
    const v = queue[h];
    for (const w of adj[v]) {
      if (comp[w] !== comp[start]) {continue;}
      if (w === start) { const path = [v]; let p = prev.get(v)!; while (p !== -1) { path.push(p); p = prev.get(p)!; } return path.reverse(); }
      if (!prev.has(w)) { prev.set(w, v); queue.push(w); }
    }
  }
  return [start];
}

export function analyzeLevel(input: ArchitectureInput, level: Level): LevelReport {
  const policy = input.policy ?? POLICIES.default;
  const kinds = new Set(policy.kinds);
  const rootLower = norm(input.root).toLowerCase().replace(/\/+$/, "") + "/";
  const graph = resolveExternalDuplicates(input.graph).graph ?? input.graph;
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
  const unitOf = (n: GraphNode): string | null => {
    const p = placeOf(n, rootLower);
    if (!p) {return null;}
    return level === "symbol" ? n.id : level === "file" ? p.file : p.folder;
  };
  // units: every node inside the workspace (also those without relations)
  const unitIds = new Map<string, number>();
  const names: string[] = [];
  const addUnit = (u: string) => { let i = unitIds.get(u); if (i === undefined) { i = names.length; unitIds.set(u, i); names.push(u); } return i; };
  for (const n of [...graph.nodes].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) { const u = unitOf(n); if (u !== null) {addUnit(u);} }
  const N = names.length;
  const out = Array.from({ length: N }, () => new Map<number, number>());
  const relIn = new Array<number>(N).fill(0), relOut = new Array<number>(N).fill(0), internal = new Array<number>(N).fill(0), selfLoops = new Array<number>(N).fill(0);
  const ext = Array.from({ length: N }, () => new Set<string>());
  const seen = new Set<string>();
  let relations = 0, externalRelations = 0;
  for (const e of graph.edges) {
    if (!kinds.has(e.kind) || seen.has(e.id)) {continue;}
    seen.add(e.id);
    const s = nodeById.get(e.source), t = nodeById.get(e.target);
    if (!s || !t) {continue;}
    const su = unitOf(s), tu = unitOf(t);
    if (su === null) {continue;} // relations from outside the workspace are not ours
    const si = unitIds.get(su)!;
    if (tu === null) { ext[si].add(level === "symbol" ? t.id : externalKey(t)); externalRelations++; continue; }
    relations++;
    const ti = unitIds.get(tu)!;
    if (si === ti) { if (e.source === e.target) {selfLoops[si]++;} if (level !== "symbol" || e.source !== e.target) {internal[si]++;} continue; }
    out[si].set(ti, (out[si].get(ti) ?? 0) + 1);
    relOut[si]++; relIn[ti]++;
  }
  const adj = out.map((m) => [...m.keys()].sort((a, b) => a - b));
  const fanIn = new Array<number>(N).fill(0);
  for (const l of adj) {for (const w of l) {fanIn[w]++;}}
  const comp = tarjan(N, adj);
  const members = new Map<number, number[]>();
  comp.forEach((c, i) => { const l = members.get(c); if (l) {l.push(i);} else {members.set(c, [i]);} });
  const sccs: Scc[] = [];
  const sccOf = new Array<number | null>(N).fill(null);
  const order = [...members.values()].filter((l) => l.length > 1).map((l) => l.sort((a, b) => (names[a] < names[b] ? -1 : 1))).sort((a, b) => (names[a[0]] < names[b[0]] ? -1 : 1));
  order.forEach((l, id) => {
    let edges = 0; for (const v of l) {for (const w of adj[v]) {if (comp[w] === comp[v]) {edges++;}}}
    for (const v of l) {sccOf[v] = id;}
    sccs.push({ id, units: l.map((v) => names[v]), edges, exampleCycle: shortestCycle(l[0], adj, comp).map((v) => names[v]) });
  });
  const metrics: UnitMetrics[] = names.map((u, i) => {
    const ca = fanIn[i], ce = adj[i].length;
    const ratio = ca + ce ? ce / (ca + ce) : null;
    return { unit: u, fanIn: ca, fanOut: ce, relIn: relIn[i], relOut: relOut[i], internal: internal[i], externalOut: ext[i].size, selfLoops: selfLoops[i], instability: level === "symbol" ? null : ratio, symbolOutRatio: level === "symbol" ? ratio : null, scc: sccOf[i] };
  });
  const edgeList: Array<[string, string, number]> = [];
  out.forEach((m, i) => { for (const [j, c] of m) {edgeList.push([names[i], names[j], c]);} });
  edgeList.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
  return {
    level, policy: policy.name, units: N, edges: edgeList.length, relations, internal: internal.reduce((a, b) => a + b, 0), selfLoops: selfLoops.reduce((a, b) => a + b, 0), externalRelations,
    unitsInCycles: sccs.reduce((s, c) => s + c.units.length, 0), sccs,
    fanIn: distribution(fanIn), fanOut: distribution(adj.map((l) => l.length)), metrics, edgeList,
  };
}

export function analyzeArchitecture(input: ArchitectureInput): Record<Level, LevelReport> {
  return { symbol: analyzeLevel(input, "symbol"), file: analyzeLevel(input, "file"), folder: analyzeLevel(input, "folder") };
}
