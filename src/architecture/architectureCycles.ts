import type { LevelReport } from "./architectureMetrics";

export type CyclePath = { units: string[]; totalPairs: number };
export type CycleSearchResult = { paths: CyclePath[]; truncated: boolean; expansions: number };
const compareUnitIds = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

/**
 * Deterministic bounded sampling of directed simple cycles inside an existing SCC.
 * The report is the source of truth; this does not run SCC analysis or enumerate without limits.
 */
export function extractArchitectureCycles(report: LevelReport, sccId: number, options: { maxPaths?: number; maxExpansions?: number } = {}): CycleSearchResult {
  const scc = report.sccs.find((candidate) => candidate.id === sccId);
  if (!scc) {return { paths: [], truncated: false, expansions: 0 };}
  const maxPaths = Math.max(1, options.maxPaths ?? 8), maxExpansions = Math.max(1, options.maxExpansions ?? 5000);
  const members = new Set(scc.units), adjacency = new Map<string, string[]>();
  for (const [source, target] of report.edgeList) {
    if (!members.has(source) || !members.has(target)) {continue;}
    const next = adjacency.get(source) ?? [];
    if (!next.includes(target)) {next.push(target);}
    adjacency.set(source, next);
  }
  for (const next of adjacency.values()) {next.sort(compareUnitIds);}
  const canonical = (cycle: string[]) => {
    const open = cycle.slice(0, -1);
    const rotations = open.map((_, index) => [...open.slice(index), ...open.slice(0, index)].join("\u001f"));
    rotations.sort(compareUnitIds);
    return rotations[0] ?? "";
  };
  const found = new Map<string, string[]>();
  let expansions = 0, truncated = false;
  for (const start of [...scc.units].sort(compareUnitIds)) {
    const path = [start], inPath = new Set(path);
    const visit = (current: string): void => {
      for (const target of adjacency.get(current) ?? []) {
        if (found.size >= maxPaths || expansions >= maxExpansions) { truncated = true; return; }
        expansions++;
        if (target === start) {
          const cycle = [...path, start], key = canonical(cycle);
          if (!found.has(key)) {found.set(key, cycle);}
        } else if (target > start && !inPath.has(target)) {
          path.push(target); inPath.add(target); visit(target); inPath.delete(target); path.pop();
        }
      }
    };
    visit(start);
    if (truncated) {break;}
  }
  const paths = [...found.values()].sort((a, b) => compareUnitIds(a.join("\u001f"), b.join("\u001f"))).map((units) => ({ units, totalPairs: units.length - 1 }));
  return { paths, truncated, expansions };
}
