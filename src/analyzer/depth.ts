import { analyzeWithWorkspace, createAnalysisSession } from "./analyze";
import type { GraphPayload, GraphTraceEvent, TraceScope } from "../shared/protocol";

/**
 * Depth traversal used by the Code Graph panel (`CodeGraphPanel.analyzeWorkspaceWithDepth`), kept free of the VS Code
 * API so the same code path can be measured outside the extension host (P12-B). Behaviour is unchanged from the panel
 * implementation it was moved from, except that a Depth >= 2 run shares one `AnalysisSession` (Program structure reuse
 * with a fresh TypeChecker per analysis).
 */

export type DepthAnalysisResult = ReturnType<typeof analyzeWithWorkspace>;

export class AnalysisCancelledError extends Error {
  constructor() { super("Analysis cancelled"); this.name = "AnalysisCancelledError"; }
}

export function throwIfAnalysisCancelled(isCancelled?: () => boolean) {
  if (isCancelled?.()) {throw new AnalysisCancelledError();}
}

type DebugLogger = (event: string, detail?: Record<string, unknown>) => void;

export function normalizeComparablePath(filePath: string) {
  return filePath.replace(/\\/g, "/").toLowerCase();
}

export function guessLanguageId(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".tsx")) {
    return "typescriptreact";
  }
  if (lower.endsWith(".ts")) {
    return "typescript";
  }
  if (lower.endsWith(".jsx")) {
    return "javascriptreact";
  }
  if (lower.endsWith(".js")) {
    return "javascript";
  }
  return "typescript";
}

export function mergeGraphPayload(
  prev: GraphPayload | undefined,
  next: GraphPayload | undefined,
) {
  if (!next) {return prev;}
  if (!prev) {return next;}

  const nodeById = new Map(
    prev.nodes.map((node) => [String((node as { id: string }).id), node]),
  );
  for (const node of next.nodes) {
    nodeById.set(String((node as { id: string }).id), node);
  }

  const edgeById = new Map(
    prev.edges.map((edge) => [String((edge as { id: string }).id), edge]),
  );
  for (const edge of next.edges) {
    const previous = edgeById.get(edge.id);
    const contexts = new Set([...(previous?.referenceContexts ?? []), ...(edge.referenceContexts ?? [])]);
    edgeById.set(edge.id, contexts.size ? { ...edge, referenceContexts: [...contexts].sort() } : edge);
  }

  const uses = new Map([...(prev.fileValueUses ?? []), ...(next.fileValueUses ?? [])].map((use) => [JSON.stringify([use.source, use.target]), use]));
  return {
    nodes: [...nodeById.values()],
    edges: [...edgeById.values()],
    ...(uses.size ? { fileValueUses: [...uses.values()] } : {}),
  };
}

function getTraceEventKey(event: GraphTraceEvent) {
  return event.type === "node" ? `node:${event.node.id}` : `edge:${event.edge.id}`;
}

export function mergeTracePayload(
  prev: GraphTraceEvent[] | undefined,
  next: GraphTraceEvent[] | undefined,
) {
  if (!next) {return prev;}
  if (!prev) {return next;}

  const merged = [...prev];
  const seen = new Set(prev.map(getTraceEventKey));

  for (const event of next) {
    const key = getTraceEventKey(event);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    merged.push(event);
  }

  return merged;
}

export function pruneGraphToFile(graph: GraphPayload, filePath: string) {
  const comparableFilePath = normalizeComparablePath(filePath);
  const keptNodes = graph.nodes.filter(
    (node) => normalizeComparablePath(node.file) === comparableFilePath,
  );
  const keptNodeIds = new Set(keptNodes.map((node) => node.id));
  const keptEdges = graph.edges.filter(
    (edge) => keptNodeIds.has(edge.source) && keptNodeIds.has(edge.target),
  );

  return {
    nodes: keptNodes,
    edges: keptEdges,
  };
}

export function collectDepthExpansionFiles(
  graph: GraphPayload,
  comparableWorkspacePaths: Set<string>,
  analyzedFiles: Set<string>,
) {
  const discovered = new Set<string>();

  for (const node of graph.nodes) {
    if (node.kind !== "external") {
      continue;
    }

    const comparable = normalizeComparablePath(node.file);
    if (
      analyzedFiles.has(comparable) ||
      !comparableWorkspacePaths.has(comparable) ||
      comparable.endsWith(".d.ts")
    ) {
      continue;
    }

    discovered.add(node.file);
  }

  return [...discovered];
}

export async function analyzeWorkspaceDepth(args: {
  code: string;
  fileName: string;
  languageId: string;
  traceMode: boolean;
  graphDepth: number;
  traceScope: TraceScope;
  workspaceRoot: string | null;
  filePaths: string[];
  cacheEnabled: boolean;
  /** Reads an expansion target (the panel uses `vscode.workspace.fs.readFile`). */
  readFile: (filePath: string) => Promise<string>;
  debug?: DebugLogger;
  profile?: DebugLogger;
  isCancelled?: () => boolean;
  /** P12-B Program session for Depth >= 2 runs. Default true; false restores the per-analysis Program path. */
  programSession?: boolean;
}): Promise<DepthAnalysisResult> {
  const { workspaceRoot, filePaths, cacheEnabled, debug } = args;
  const comparableWorkspacePaths = new Set(
    filePaths.map((filePath) => normalizeComparablePath(filePath)),
  );
  const analyzedFiles = new Set<string>([
    normalizeComparablePath(args.fileName),
  ]);
  const expands =
    args.graphDepth >= 2 && !(args.traceMode && args.traceScope === "single-file");
  const session =
    expands && cacheEnabled && args.programSession !== false ? createAnalysisSession() : undefined;

  try {
    throwIfAnalysisCancelled(args.isCancelled);
    const baseResult = analyzeWithWorkspace({
      active: {
        code: args.code,
        fileName: args.fileName,
        languageId: args.languageId,
      },
      workspaceRoot,
      filePaths,
      debug,
      cacheEnabled,
      session,
    });
    throwIfAnalysisCancelled(args.isCancelled);

    if (!baseResult.graph) {
      return baseResult;
    }
    if (args.traceMode && args.traceScope === "single-file") {
      return {
        ...baseResult,
        graph: pruneGraphToFile(baseResult.graph, args.fileName),
      };
    }
    if (args.graphDepth <= 0) {
      return {
        ...baseResult,
        graph: pruneGraphToFile(baseResult.graph, args.fileName),
      };
    }
    if (args.graphDepth === 1) {
      return baseResult;
    }

    let mergedGraph = baseResult.graph;
    let mergedTrace = baseResult.trace;
    let frontier = collectDepthExpansionFiles(
      baseResult.graph,
      comparableWorkspacePaths,
      analyzedFiles,
    );
    args.profile?.("depth.frontier", { hop: 0, files: frontier.length });

    for (let hop = 0; hop < args.graphDepth - 1; hop += 1) {
      if (frontier.length === 0) {
        break;
      }

      const nextFrontier = new Set<string>();

      for (const targetFile of frontier) {
        throwIfAnalysisCancelled(args.isCancelled);
        const targetStart = performance.now();
        const comparable = normalizeComparablePath(targetFile);
        analyzedFiles.add(comparable);

        try {
          const code = await args.readFile(targetFile);
          throwIfAnalysisCancelled(args.isCancelled);
          const expandedResult = analyzeWithWorkspace({
            active: {
              code,
              fileName: targetFile,
              languageId: guessLanguageId(targetFile),
            },
            workspaceRoot,
            filePaths,
            debug,
            cacheEnabled,
            session,
          });
          throwIfAnalysisCancelled(args.isCancelled);

          const mergeStart = performance.now();
          mergedGraph = mergeGraphPayload(mergedGraph, expandedResult.graph) ?? mergedGraph;
          if (args.traceMode) {
            mergedTrace = mergeTracePayload(mergedTrace, expandedResult.trace) ?? mergedTrace;
          }
          args.profile?.("depth.merge", { hop, durationMs: performance.now() - mergeStart });

          for (const discoveredFile of collectDepthExpansionFiles(
            expandedResult.graph,
            comparableWorkspacePaths,
            analyzedFiles,
          )) {
            nextFrontier.add(discoveredFile);
          }
          args.profile?.("depth.target.end", { hop, file: targetFile, durationMs: performance.now() - targetStart });
        } catch (error) {
          if (error instanceof AnalysisCancelledError) {throw error;}
          args.profile?.("depth.target.failed", { hop, file: targetFile, durationMs: performance.now() - targetStart });
          // ignore unreadable expansion targets
        }
      }

      frontier = [...nextFrontier];
      args.profile?.("depth.frontier", { hop: hop + 1, files: frontier.length });
    }

    throwIfAnalysisCancelled(args.isCancelled);

    return {
      ...baseResult,
      graph: mergedGraph,
      trace: args.traceMode ? mergedTrace : baseResult.trace,
    };
  } finally {
    session?.dispose();
  }
}
