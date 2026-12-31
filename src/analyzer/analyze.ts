import * as path from "path";
import * as fs from "fs";
import * as ts from "typescript";
import {
  defaultFrameworkSemanticAdapters,
  resolveFrameworkCallbackHook,
  resolveFrameworkDecoratedMethodOwner,
  resolveFrameworkStateHook,
} from "./adapters";
import type { FrameworkSemanticAdapter } from "./adapters";
import type {
  AnalysisCallV2,
  CodeDiagnostic,
  EdgeSite,
  GraphEdge,
  GraphEdgeKind,
  GraphNode,
  GraphNodeKind,
  GraphPayload,
  GraphTraceEvent,
  JsxProp,
  JsxPropValueKind,
  JsxSite,
  JsxSpreadProp,
} from "../shared/protocol";
import { EDGE_SITE_CAP } from "../shared/protocol";
import { compareEdgeSites } from "../shared/graphMerge";

import type { DependencyRecorder } from "./dependencyRecorder";
import { decoratorsOf } from "./decorators";

type AnalyzerDebugLogger = (
  event: string,
  detail?: Record<string, unknown>,
) => void;

type CachedDiskSourceFile = {
  fileName: string;
  mtimeMs: number;
  size: number;
  scriptKind: ts.ScriptKind;
  languageVersionKey: string;
  sourceFile: ts.SourceFile;
  lastAccessedAt: number;
  lastPass: number;
};

const MAX_DISK_SOURCE_FILE_CACHE_ENTRIES = 800;
/**
 * Disk SourceFile cache policy (P9):
 * - Recency order is kept by Map insertion order (O(1) touch and eviction instead of sorting on every insert).
 * - Adaptive capacity: an analysis pass of a program with N root files may keep up to max(800, 1.1N + 200)
 *   entries (hard limit 4,400), so the whole working set fits and cyclic re-analysis does not thrash an LRU.
 * - Memory guard: the cached source text is bounded by SOURCE_FILE_CACHE_CHAR_BUDGET. Under pressure (entry or
 *   text budget exceeded) entries used in the current pass are never evicted; the new SourceFile is simply not
 *   cached (scan-resistant fallback), which keeps hits for the files that are already cached.
 */
const ADAPTIVE_MAX_ENTRIES = 4400;
const SOURCE_FILE_CACHE_CHAR_BUDGET = 24_000_000;
const diskSourceFileCache = new Map<string, CachedDiskSourceFile>();
let sourceFileCachePass = 0;
let sourceFileCacheCapacity = MAX_DISK_SOURCE_FILE_CACHE_ENTRIES;
let sourceFileCacheChars = 0;

/** Marks the start of one analysis (one ts.Program build) for the SourceFile cache policy. */
function beginSourceFileCachePass(rootFileCount: number) {
  sourceFileCachePass += 1;
  sourceFileCacheCapacity = Math.min(
    ADAPTIVE_MAX_ENTRIES,
    Math.max(MAX_DISK_SOURCE_FILE_CACHE_ENTRIES, Math.ceil(rootFileCount * 1.1) + 200),
  );
}

function deleteCachedSourceFile(cacheKey: string) {
  const entry = diskSourceFileCache.get(cacheKey);
  if (!entry) {return false;}
  sourceFileCacheChars -= entry.sourceFile.text.length;
  return diskSourceFileCache.delete(cacheKey);
}

/** Test/diagnostic view of the cache state. */
export function getAnalyzerCacheStats() {
  return {
    entries: diskSourceFileCache.size,
    capacity: sourceFileCacheCapacity,
    chars: sourceFileCacheChars,
    charBudget: SOURCE_FILE_CACHE_CHAR_BUDGET,
  };
}

export function clearAnalyzerCaches(debug?: AnalyzerDebugLogger) {
  const sourceFiles = diskSourceFileCache.size;
  diskSourceFileCache.clear();
  sourceFileCacheChars = 0;
  for (const session of liveAnalysisSessions) {
    session.poison("caches-cleared");
  }
  debug?.("analyzer.sourceFileCache.clear", { sourceFiles });
}

export function invalidateAnalyzerFileCaches(
  filePaths: readonly string[],
  debug?: AnalyzerDebugLogger,
) {
  let sourceFiles = 0;

  for (const filePath of filePaths) {
    const cacheKey = normalizeCachePath(filePath);
    if (deleteCachedSourceFile(cacheKey)) {
      sourceFiles += 1;
    }
  }
  for (const session of liveAnalysisSessions) {
    session.noteInvalidated(filePaths);
  }

  debug?.("analyzer.sourceFileCache.invalidate", {
    files: filePaths.length,
    sourceFiles,
  });
}

/** A disk SourceFile served to a Program, with the file version it was read at. */
type ServedSourceFile = {
  sourceFile: ts.SourceFile;
  mtimeMs: number;
  size: number;
  scriptKind: ts.ScriptKind;
  languageVersionKey: string;
};

const liveAnalysisSessions = new Set<AnalysisSession>();

/** Paths whose creation, deletion or change can alter Program structure or module resolution. */
const PROGRAM_RELEVANT_PATH = /\.(?:[cm]?[jt]sx?|json)$/i;

/**
 * P12-B: Program session for one Depth run (`analyzeWorkspaceWithDepth`). Each analysis in the session still builds
 * its own ts.Program and therefore gets a fresh TypeChecker (sharing a checker changes graph output, see
 * docs/thesis-experiments/p12-depth-performance). What is reused is the *structure*: the previous Program is passed
 * to ts.createProgram as `oldProgram`, and every unchanged disk SourceFile of the previous Program is handed back so
 * TypeScript can reuse module resolution (StructureIsReused.Completely / SafeModules).
 *
 * Safety rules:
 * - A SourceFile is reused only when its path was not invalidated (`invalidateAnalyzerFileCaches`) since it was
 *   served, and its mtime, size, script kind and language-version key still match.
 * - SourceFiles created from an editor buffer (the active file) are never reused.
 * - `oldProgram` is passed only when root names, compiler options and the workspace root are identical.
 * - The session stops reusing (falls back to the normal path) after `clearAnalyzerCaches`, after the invalidation of a
 *   program-relevant path it has not served (e.g. a created file or a tsconfig), or after a failed reuse attempt.
 * - The session holds one Program at most and is not shared between Depth runs; call `dispose()` when done.
 */
export class AnalysisSession {
  private previousProgram: ts.Program | undefined;
  private previousKey: string | undefined;
  private served = new Map<string, ServedSourceFile>();
  private bufferFiles = new Set<string>();
  private invalidated = new Set<string>();
  private poisonReason: string | undefined;
  private disposed = false;

  constructor() {
    liveAnalysisSessions.add(this);
  }

  get isReusable() {
    return !this.disposed && this.poisonReason === undefined;
  }

  get stopReason() {
    return this.disposed ? "disposed" : this.poisonReason;
  }

  poison(reason: string) {
    if (this.poisonReason === undefined) {
      this.poisonReason = reason;
    }
    this.release();
  }

  noteInvalidated(filePaths: readonly string[]) {
    for (const filePath of filePaths) {
      const key = normalizeCachePath(filePath);
      this.invalidated.add(key);
      if (!this.served.has(key) && !this.bufferFiles.has(key) && PROGRAM_RELEVANT_PATH.test(filePath)) {
        this.poison("unknown-file-invalidated");
      }
    }
  }

  dispose() {
    this.disposed = true;
    this.release();
    liveAnalysisSessions.delete(this);
  }

  /** The previous Program, when it may be passed as `oldProgram` for a Program with this structure key. */
  oldProgramFor(structureKey: string) {
    return this.isReusable && this.previousKey === structureKey ? this.previousProgram : undefined;
  }

  /** The previous Program's SourceFile for `requested`, if the file is provably unchanged; otherwise undefined. */
  reuseSourceFile(
    requested: string,
    languageVersion: ts.ScriptTarget | ts.CreateSourceFileOptions,
    shouldCreateNewSourceFile: boolean | undefined,
  ): ServedSourceFile | undefined {
    if (shouldCreateNewSourceFile || !this.isReusable) {return undefined;}
    const key = normalizeCachePath(requested);
    if (this.invalidated.has(key)) {return undefined;}
    const entry = this.served.get(key);
    if (!entry) {return undefined;}
    if (
      entry.scriptKind !== diskScriptKind(requested) ||
      entry.languageVersionKey !== getLanguageVersionCacheKey(languageVersion)
    ) {
      return undefined;
    }
    let stat: fs.Stats;
    try {
      stat = fs.statSync(requested);
    } catch {
      return undefined;
    }
    if (!stat.isFile() || stat.mtimeMs !== entry.mtimeMs || stat.size !== entry.size) {
      return undefined;
    }
    return entry;
  }

  /** Records the Program just built so the next analysis of the session can reuse its structure. */
  commit(
    program: ts.Program,
    structureKey: string,
    served: Map<string, ServedSourceFile>,
    bufferFile: string,
  ) {
    this.bufferFiles.add(normalizeCachePath(bufferFile));
    if (!this.isReusable) {return;}
    this.previousProgram = program;
    this.previousKey = structureKey;
    this.served = served;
    // Invalidations up to now were applied while building `program` (no reuse of invalidated paths, and the disk
    // cache entries were deleted), so the served versions are current.
    this.invalidated.clear();
  }

  private release() {
    this.previousProgram = undefined;
    this.previousKey = undefined;
    this.served = new Map();
  }
}

export function createAnalysisSession() {
  return new AnalysisSession();
}

const STRUCTURE_REUSE_NAMES = ["not", "safeModules", "completely"] as const;

/** TypeScript's internal `structureIsReused` of a Program built with `oldProgram` (diagnostics only). */
function structureReuseName(program: ts.Program) {
  const value = (program as unknown as { structureIsReused?: number }).structureIsReused;
  return typeof value === "number" ? STRUCTURE_REUSE_NAMES[value] ?? String(value) : "unknown";
}

/**
 * Single-file analysis (in-memory program with only the active file as root).
 * Keeps behavior stable for MVP / fallback.
 */
export function analyzeTypeScriptWithTypes(args: {
  code: string;
  fileName: string;
  languageId: string;
  adapters?: readonly FrameworkSemanticAdapter[];
  debug?: AnalyzerDebugLogger;
  cacheEnabled?: boolean;
  recorder?: DependencyRecorder;
}): {
  imports: Array<{
    source: string;
    specifiers: string[];
    kind: "named" | "default" | "namespace" | "side-effect" | "unknown";
  }>;
  exports: Array<{
    name: string;
    kind: "function" | "class" | "type" | "interface" | "const" | "unknown";
  }>;
  calls: Array<AnalysisCallV2>;
  diagnostics: CodeDiagnostic[];
  graph: GraphPayload;
  trace: GraphTraceEvent[];
  meta: { mode: "single-file" };
} {
  const {
    code,
    fileName,
    languageId,
    adapters = defaultFrameworkSemanticAdapters,
    debug,
    cacheEnabled = true,
    recorder,
  } = args;

  const scriptKind = pickScriptKind(fileName, languageId);

  const compilerOptions: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
    moduleResolution: ts.ModuleResolutionKind.NodeJs,
    jsx: ts.JsxEmit.React,
    allowJs: true,
    checkJs: false,
    esModuleInterop: true,
    skipLibCheck: true,
    noEmit: true,
    strict: false,
  };

  const defaultHost = ts.createCompilerHost(compilerOptions, true);
  const inMemoryFileName = fileName;

  // No config here: type lookup starts at the host's current directory. Anchor it to the file, never the process cwd.
  // A buffer without a location (untitled) has no project, so no automatic @types apply to it.
  const baseDirectory = path.isAbsolute(fileName) ? path.dirname(fileName) : undefined;
  if (!baseDirectory) {compilerOptions.types = [];}

  const bufferHost: ts.CompilerHost = {
    ...defaultHost,
    ...(baseDirectory ? { getCurrentDirectory: () => baseDirectory } : null),
    getSourceFile: (
      requested,
      languageVersion,
      onError,
      shouldCreateNewSourceFile,
    ) => {
      if (path.resolve(requested) === path.resolve(inMemoryFileName)) {
        return ts.createSourceFile(
          requested,
          code,
          languageVersion,
          true,
          scriptKind,
        );
      }
      return getCachedDiskSourceFile(
        requested,
        languageVersion,
        onError,
        shouldCreateNewSourceFile,
        defaultHost,
        debug,
        cacheEnabled,
      );
    },
  };

  const host = recorder ? recorder.wrap(bufferHost) : bufferHost;
  beginSourceFileCachePass(1);
  const program = ts.createProgram([inMemoryFileName], compilerOptions, host);
  const checker = program.getTypeChecker();
  const sf = program.getSourceFile(inMemoryFileName);
  const resolveModuleLocation = createModuleLocationResolver(
    program,
    compilerOptions,
    host,
  );

  if (!sf) {
    return {
      imports: [],
      exports: [],
      calls: [],
      diagnostics: [],
      graph: { nodes: [], edges: [] },
      trace: [],
      meta: { mode: "single-file" },
    };
  }

  const imports = extractImports(sf);
  const exports = extractExports(sf);
  const calls = extractCallsResolved(sf, checker, resolveModuleLocation);
  const diagnostics = collectDiagnostics(program, sf);

  // single-file graph: external nodes still possible (but likely null since program has one file)
  const { graph, trace } = buildActiveFileGraph(
    sf,
    checker,
    resolveModuleLocation,
    adapters,
  );

  return {
    imports,
    exports,
    calls,
    diagnostics,
    graph,
    trace,
    meta: { mode: "single-file" },
  };
}

/**
 * Workspace-aware analysis. Builds a multi-file Program so declarations can resolve across files.
 * - Uses tsconfig.json in workspaceRoot if present (preferred)
 * - Otherwise uses filePaths as program roots (fallback)
 * - Always overrides active file source with in-memory code (so unsaved edits are included)
 */
export function analyzeWithWorkspace(args: {
  active: { code: string; fileName: string; languageId: string };
  workspaceRoot: string | null;
  filePaths: string[];
  adapters?: readonly FrameworkSemanticAdapter[];
  debug?: AnalyzerDebugLogger;
  cacheEnabled?: boolean;
  /** P12-B: reuse Program structure within one Depth run. Ignored when `cacheEnabled` is false. */
  session?: AnalysisSession;
  /** Collects the disk answers this result depends on. */
  recorder?: DependencyRecorder;
}): {
  imports: Array<{
    source: string;
    specifiers: string[];
    kind: "named" | "default" | "namespace" | "side-effect" | "unknown";
  }>;
  exports: Array<{
    name: string;
    kind: "function" | "class" | "type" | "interface" | "const" | "unknown";
  }>;
  calls: Array<AnalysisCallV2>;
  diagnostics: CodeDiagnostic[];
  graph: GraphPayload;
  trace: GraphTraceEvent[];
  meta: {
    mode: "workspace";
    rootFiles: number;
    usedTsconfig: boolean;
    projectRoot?: string;
  };
} {
  const {
    active,
    workspaceRoot,
    filePaths,
    adapters = defaultFrameworkSemanticAdapters,
    debug,
    cacheEnabled = true,
    recorder,
  } = args;
  // The Program session is a cache: it is disabled together with the analysis cache setting.
  const session = cacheEnabled ? args.session : undefined;
  const activeFile = active.fileName;

  // no workspace: fall back to single-file behavior
  if (!workspaceRoot) {
    const r = analyzeTypeScriptWithTypes({
      code: active.code,
      fileName: active.fileName,
      languageId: active.languageId,
      adapters,
      debug,
      cacheEnabled,
      recorder,
    });
    return {
      ...r,
      trace: r.trace,
      meta: { mode: "workspace", rootFiles: 1, usedTsconfig: false },
    };
  }

  const { rootNames, options, usedTsconfig, projectRoot } = buildWorkspaceRoots(
    {
      workspaceRoot,
      filePaths,
      recorder,
    },
  );

  // Ensure the active file is part of the Program roots.
  // In strict tsconfig setups, the active file may be excluded and `program.getSourceFile(activeFile)` would be null.
  if (!rootNames.some((p) => samePath(p, activeFile))) {
    rootNames.push(activeFile);
  }

  const scriptKind = pickScriptKind(active.fileName, active.languageId);

  // P12-B session: structure key of this Program, the previous Program of the session if it has the same structure,
  // and the disk SourceFiles served to this Program (recorded for the next analysis of the session).
  const structureKey = session
    ? JSON.stringify({ workspaceRoot: normalizeCachePath(workspaceRoot), rootNames, options })
    : "";
  let oldProgram = session?.oldProgramFor(structureKey);
  const served = new Map<string, ServedSourceFile>();
  let reusedSourceFiles = 0;
  const recordServed = session
    ? (key: string, entry: ServedSourceFile) => { served.set(key, entry); }
    : undefined;

  const defaultHost = ts.createCompilerHost(options, true);
  const bufferHost: ts.CompilerHost = {
    ...defaultHost,
    // Used where no config path exists (no tsconfig.json): type lookup starts at the workspace, not the process cwd.
    getCurrentDirectory: () => workspaceRoot,
    fileExists: (fileName) => {
      if (samePath(fileName, activeFile)) {return true;}
      return defaultHost.fileExists(fileName);
    },
    readFile: (fileName) => {
      if (samePath(fileName, activeFile)) {return active.code;}
      return defaultHost.readFile(fileName);
    },
    getSourceFile: (
      requested,
      languageVersion,
      onError,
      shouldCreateNewSourceFile,
    ) => {
      if (samePath(requested, activeFile)) {
        return ts.createSourceFile(
          requested,
          active.code,
          languageVersion,
          true,
          scriptKind,
        );
      }
      if (oldProgram && session) {
        const reused = session.reuseSourceFile(requested, languageVersion, shouldCreateNewSourceFile);
        if (reused) {
          reusedSourceFiles += 1;
          served.set(normalizeCachePath(requested), reused);
          return reused.sourceFile;
        }
      }
      return getCachedDiskSourceFile(
        requested,
        languageVersion,
        onError,
        shouldCreateNewSourceFile,
        defaultHost,
        debug,
        cacheEnabled,
        recordServed,
      );
    },
  };

  const host = recorder ? recorder.wrap(bufferHost) : bufferHost;
  beginSourceFileCachePass(rootNames.length);
  const programStart = performance.now();
  let program: ts.Program;
  try {
    program = ts.createProgram(rootNames, options, host, oldProgram);
  } catch (error) {
    if (!oldProgram || !session) {throw error;}
    // Never let structure reuse break an analysis: drop the session and build the Program the normal way.
    session.poison("create-program-failed");
    debug?.("analyzer.session.fallback", {
      reason: "create-program-failed",
      error: error instanceof Error ? error.message : String(error),
    });
    oldProgram = undefined;
    served.clear();
    reusedSourceFiles = 0;
    program = ts.createProgram(rootNames, options, host);
  }
  const createProgramMs = performance.now() - programStart;
  session?.commit(program, structureKey, served, activeFile);
  debug?.("analyzer.program.created", {
    activeFile,
    rootFiles: rootNames.length,
    sourceFiles: program.getSourceFiles().length,
    createProgramMs,
    session: Boolean(session),
    oldProgram: Boolean(oldProgram),
    structureReuse: oldProgram ? structureReuseName(program) : "none",
    reusedSourceFiles,
    sessionStopReason: session?.stopReason ?? null,
  });
  const checker = program.getTypeChecker();
  const sf = program.getSourceFile(activeFile);
  const resolveModuleLocation = createModuleLocationResolver(
    program,
    options,
    host,
  );

  if (!sf) {
    // rare: if activeFile not in roots, still try single-file
    const r = analyzeTypeScriptWithTypes({
      code: active.code,
      fileName: active.fileName,
      languageId: active.languageId,
      adapters,
      debug,
      cacheEnabled,
      recorder,
    });
    return {
      ...r,
      meta: {
        mode: "workspace",
        rootFiles: rootNames.length,
        usedTsconfig,
        projectRoot,
      },
    };
  }

  const imports = extractImports(sf);
  const exports = extractExports(sf);
  const calls = extractCallsResolved(sf, checker, resolveModuleLocation);
  const diagnostics = collectDiagnostics(program, sf);

  // workspace graph (external nodes enabled)
  const { graph, trace } = buildActiveFileGraph(
    sf,
    checker,
    resolveModuleLocation,
    adapters,
  );

  return {
    imports,
    exports,
    calls,
    diagnostics,
    graph,
    trace,
    meta: {
      mode: "workspace",
      rootFiles: rootNames.length,
      usedTsconfig,
      projectRoot,
    },
  };
}

function collectDiagnostics(
  program: ts.Program,
  sourceFile: ts.SourceFile,
): CodeDiagnostic[] {
  const all = [
    ...program.getOptionsDiagnostics(),
    ...program.getGlobalDiagnostics(),
    ...program.getSyntacticDiagnostics(sourceFile),
    ...program.getSemanticDiagnostics(sourceFile),
  ];

  const seen = new Set<string>();
  const out: CodeDiagnostic[] = [];

  for (const diagnostic of all) {
    const message = ts.flattenDiagnosticMessageText(
      diagnostic.messageText,
      "\n",
    ).trim();
    const filePath = diagnostic.file?.fileName;
    const key = [
      diagnostic.code,
      diagnostic.category,
      filePath ?? "global",
      diagnostic.start ?? -1,
      message,
    ].join("@@");

    if (seen.has(key)) {continue;}
    seen.add(key);

    const severity: CodeDiagnostic["severity"] =
      diagnostic.category === ts.DiagnosticCategory.Error
        ? "error"
        : diagnostic.category === ts.DiagnosticCategory.Warning
          ? "warning"
          : "info";

    let range: CodeDiagnostic["range"] | undefined;
    if (
      diagnostic.file &&
      typeof diagnostic.start === "number" &&
      typeof diagnostic.length === "number"
    ) {
      const start = diagnostic.file.getLineAndCharacterOfPosition(
        diagnostic.start,
      );
      const end = diagnostic.file.getLineAndCharacterOfPosition(
        diagnostic.start + diagnostic.length,
      );
      range = {
        start: { line: start.line, character: start.character },
        end: { line: end.line, character: end.character },
      };
    }

    out.push({
      code: diagnostic.code,
      source: "typescript",
      severity,
      message,
      ...(filePath ? { filePath } : null),
      ...(range ? { range } : null),
    });
  }

  return out;
}

function readParsedTsConfig(tsconfigPath: string, recorder?: DependencyRecorder) {
  // `extends` may point into node_modules, so the configuration reads are dependencies too.
  const sys = recorder ? recorder.wrap(ts.sys) : ts.sys;
  const cfg = ts.readConfigFile(tsconfigPath, (file) => sys.readFile(file));
  if (cfg.error) {
    throw new Error(
      ts.flattenDiagnosticMessageText(cfg.error.messageText, "\n"),
    );
  }

  const configDir = path.dirname(tsconfigPath);
  const parsed = ts.parseJsonConfigFileContent(
    cfg.config,
    sys,
    configDir,
    undefined,
    // Sets `options.configFilePath`: automatic @types and `types` entries then resolve from the config's directory
    // (as in tsc) instead of the process cwd, which in the extension host is the VS Code install directory.
    tsconfigPath,
  );

  return {
    raw: cfg.config as {
      references?: Array<{
        path?: string;
      }>;
    },
    parsed,
    configDir,
  };
}

function resolveReferencedTsconfigPath(
  baseDir: string,
  refPath: string | undefined,
) {
  if (!refPath) {return null;}
  const resolved = path.resolve(baseDir, refPath);
  const tsconfigPath = resolved.endsWith(".json")
    ? resolved
    : path.join(resolved, "tsconfig.json");
  return fs.existsSync(tsconfigPath) ? tsconfigPath : null;
}

/** Whether a parsed config set anything itself; `configFilePath` is bookkeeping that is always present. */
function hasCompilerSettings(options: ts.CompilerOptions) {
  return Object.keys(options).some((key) => key !== "configFilePath");
}

function buildWorkspaceRoots(args: {
  workspaceRoot: string;
  filePaths: string[];
  recorder?: DependencyRecorder;
}): {
  rootNames: string[];
  options: ts.CompilerOptions;
  usedTsconfig: boolean;
  projectRoot?: string;
} {
  const { workspaceRoot, filePaths, recorder } = args;

  const tsconfigPath = path.join(workspaceRoot, "tsconfig.json");
  recorder?.note("file", tsconfigPath);
  if (fs.existsSync(tsconfigPath)) {
    try {
      const { raw, parsed, configDir } = readParsedTsConfig(tsconfigPath, recorder);
      const rootNames = parsed.fileNames.length ? parsed.fileNames : filePaths;
      const options: ts.CompilerOptions = {
        ...parsed.options,
        noEmit: true,
        skipLibCheck: parsed.options.skipLibCheck ?? true,
      };

      const hasResolvedConfig =
        parsed.fileNames.length > 0 || hasCompilerSettings(parsed.options);

      if (hasResolvedConfig) {
        return {
          rootNames,
          options,
          usedTsconfig: true,
          projectRoot: workspaceRoot,
        };
      }

      const referenceConfigs = (raw.references ?? [])
        .map((ref) => resolveReferencedTsconfigPath(configDir, ref.path))
        .filter((refPath): refPath is string => Boolean(refPath));

      if (referenceConfigs.length > 0) {
        const mergedReferenceOptions = referenceConfigs.reduce<ts.CompilerOptions>(
          (acc, refPath) => {
            try {
              const refParsed = readParsedTsConfig(refPath, recorder);
              return { ...acc, ...refParsed.parsed.options };
            } catch {
              return acc;
            }
          },
          {},
        );

        if (hasCompilerSettings(mergedReferenceOptions)) {
          return {
            rootNames: filePaths,
            options: {
              ...mergedReferenceOptions,
              // One Program for all references: type lookup starts at the solution config, not at whichever
              // referenced config happened to be merged last.
              configFilePath: options.configFilePath,
              noEmit: true,
              skipLibCheck: mergedReferenceOptions.skipLibCheck ?? true,
            },
            usedTsconfig: true,
            projectRoot: workspaceRoot,
          };
        }
      }

      return {
        rootNames,
        options,
        usedTsconfig: true,
        projectRoot: workspaceRoot,
      };
    } catch {
      // fallback
    }
  }

  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
    moduleResolution: ts.ModuleResolutionKind.NodeJs,
    jsx: ts.JsxEmit.React,
    allowJs: true,
    checkJs: false,
    esModuleInterop: true,
    skipLibCheck: true,
    noEmit: true,
    strict: false,
  };

  return {
    rootNames: filePaths,
    options,
    usedTsconfig: false,
    projectRoot: workspaceRoot,
  };
}

function samePath(a: string, b: string) {
  return path.resolve(a) === path.resolve(b);
}

function normalizeCachePath(fileName: string) {
  const normalized = path.resolve(fileName);
  return process.platform === "win32" ? normalized.toLowerCase() : normalized;
}

function getCachedDiskSourceFile(
  requested: string,
  languageVersion: ts.ScriptTarget | ts.CreateSourceFileOptions,
  onError: ((message: string) => void) | undefined,
  shouldCreateNewSourceFile: boolean | undefined,
  defaultHost: ts.CompilerHost,
  debug?: AnalyzerDebugLogger,
  cacheEnabled = true,
  onServed?: (cacheKey: string, entry: ServedSourceFile) => void,
) {
  if (!cacheEnabled) {
    debug?.("analyzer.sourceFileCache.disabled", {
      filePath: requested,
    });
    return defaultHost.getSourceFile(
      requested,
      languageVersion,
      onError,
      shouldCreateNewSourceFile,
    );
  }

  if (shouldCreateNewSourceFile) {
    debug?.("analyzer.sourceFileCache.bypass", {
      filePath: requested,
      reason: "shouldCreateNewSourceFile",
    });
    return defaultHost.getSourceFile(
      requested,
      languageVersion,
      onError,
      shouldCreateNewSourceFile,
    );
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(requested);
  } catch {
    return defaultHost.getSourceFile(
      requested,
      languageVersion,
      onError,
      shouldCreateNewSourceFile,
    );
  }

  if (!stat.isFile()) {
    return defaultHost.getSourceFile(
      requested,
      languageVersion,
      onError,
      shouldCreateNewSourceFile,
    );
  }

  const cacheKey = normalizeCachePath(requested);
  const scriptKind = diskScriptKind(requested);
  const languageVersionKey = getLanguageVersionCacheKey(languageVersion);
  const cached = diskSourceFileCache.get(cacheKey);

  if (
    cached &&
    cached.mtimeMs === stat.mtimeMs &&
    cached.size === stat.size &&
    cached.scriptKind === scriptKind &&
    cached.languageVersionKey === languageVersionKey
  ) {
    cached.lastAccessedAt = Date.now();
    cached.lastPass = sourceFileCachePass;
    // move to the most-recently-used end (Map keeps insertion order)
    diskSourceFileCache.delete(cacheKey);
    diskSourceFileCache.set(cacheKey, cached);
    debug?.("analyzer.sourceFileCache.hit", {
      filePath: requested,
      mtimeMs: stat.mtimeMs,
      size: stat.size,
      scriptKind,
    });
    onServed?.(cacheKey, {
      sourceFile: cached.sourceFile,
      mtimeMs: cached.mtimeMs,
      size: cached.size,
      scriptKind,
      languageVersionKey,
    });
    return cached.sourceFile;
  }

  debug?.(cached ? "analyzer.sourceFileCache.stale" : "analyzer.sourceFileCache.miss", {
    filePath: requested,
    mtimeMs: stat.mtimeMs,
    size: stat.size,
    scriptKind,
  });

  const sourceText = defaultHost.readFile(requested);
  if (sourceText === undefined) {
    onError?.(`File not found: ${requested}`);
    return undefined;
  }

  const sourceFile = ts.createSourceFile(
    requested,
    sourceText,
    languageVersion,
    true,
    scriptKind,
  );

  deleteCachedSourceFile(cacheKey);
  diskSourceFileCache.set(cacheKey, {
    fileName: requested,
    mtimeMs: stat.mtimeMs,
    size: stat.size,
    scriptKind,
    languageVersionKey,
    sourceFile,
    lastAccessedAt: Date.now(),
    lastPass: sourceFileCachePass,
  });
  sourceFileCacheChars += sourceFile.text.length;
  pruneDiskSourceFileCache(cacheKey, debug);
  debug?.("analyzer.sourceFileCache.store", {
    filePath: requested,
    entries: diskSourceFileCache.size,
  });
  // Served even when the cache had no room for it (skipFull): the session reuses it from the Program, not the cache.
  onServed?.(cacheKey, {
    sourceFile,
    mtimeMs: stat.mtimeMs,
    size: stat.size,
    scriptKind,
    languageVersionKey,
  });

  return sourceFile;
}

function getLanguageVersionCacheKey(
  languageVersion: ts.ScriptTarget | ts.CreateSourceFileOptions,
) {
  if (typeof languageVersion === "number") {
    return `target:${languageVersion}`;
  }

  return [
    `target:${languageVersion.languageVersion}`,
    `module:${languageVersion.impliedNodeFormat ?? "default"}`,
    `jsdoc:${languageVersion.jsDocParsingMode ?? "default"}`,
    `external:${languageVersion.setExternalModuleIndicator ? "custom" : "default"}`,
  ].join("|");
}

function pruneDiskSourceFileCache(insertedKey: string, debug?: AnalyzerDebugLogger) {
  while (
    diskSourceFileCache.size > sourceFileCacheCapacity ||
    sourceFileCacheChars > SOURCE_FILE_CACHE_CHAR_BUDGET
  ) {
    const oldestKey = diskSourceFileCache.keys().next().value as string;
    const oldest = diskSourceFileCache.get(oldestKey)!;
    if (oldest.lastPass === sourceFileCachePass) {
      // Every cached entry was used in this pass: keep them and do not cache the new SourceFile.
      deleteCachedSourceFile(insertedKey);
      debug?.("analyzer.sourceFileCache.skipFull", { entries: diskSourceFileCache.size });
      return;
    }
    deleteCachedSourceFile(oldestKey);
    debug?.("analyzer.sourceFileCache.evict", { entries: diskSourceFileCache.size });
  }
}

type FileTargetLocation = {
  fileName: string;
  pos: number;
  range: {
    start: { line: number; character: number };
    end: { line: number; character: number };
  };
};

function sourceFileLocation(sf: ts.SourceFile): FileTargetLocation {
  const endPos = sf.getEnd();
  const endLC = sf.getLineAndCharacterOfPosition(endPos);
  return {
    fileName: sf.fileName,
    pos: 0,
    range: {
      start: { line: 0, character: 0 },
      end: { line: endLC.line, character: endLC.character },
    },
  };
}

function formatSafeDataflowLabel(
  argumentSourceFile: ts.SourceFile,
  parameter: ts.ParameterDeclaration,
  argument: ts.Expression,
  tupleIndex?: number,
) {
  const clampText = (value: string, max = 80) =>
    value.length <= max ? value : `${value.slice(0, max - 3)}...`;

  const parameterSourceFile = parameter.getSourceFile();
  const rawName = parameter.name
    .getText(parameterSourceFile)
    .replace(/\s+/g, " ")
    .trim();
  const parameterName = clampText(
    parameter.dotDotDotToken ? `...${rawName}` : rawName,
    60,
  );
  const argumentText = clampText(
    (tupleIndex !== undefined && ts.isSpreadElement(argument)
      ? `${argument.expression.getText(argumentSourceFile)}[${tupleIndex}]`
      : argument.getText(argumentSourceFile)).replace(/\s+/g, " ").trim(),
    80,
  );

  return `${parameterName} <- ${argumentText}`;
}

function createModuleLocationResolver(
  program: ts.Program,
  options: ts.CompilerOptions,
  host: ts.ModuleResolutionHost,
) {
  return (moduleText: string, containingFile: string): FileTargetLocation | null => {
    const resolved = ts.resolveModuleName(
      moduleText,
      containingFile,
      options,
      host,
    ).resolvedModule;
    if (!resolved?.resolvedFileName) {return null;}

    const targetSourceFile = program.getSourceFile(resolved.resolvedFileName);
    if (targetSourceFile) {
      return sourceFileLocation(targetSourceFile);
    }

    if (!fs.existsSync(resolved.resolvedFileName)) {
      return null;
    }

    try {
      const sourceText = fs.readFileSync(resolved.resolvedFileName, "utf8");
      const fallbackSourceFile = ts.createSourceFile(
        resolved.resolvedFileName,
        sourceText,
        ts.ScriptTarget.ES2022,
        true,
        diskScriptKind(resolved.resolvedFileName),
      );
      return sourceFileLocation(fallbackSourceFile);
    } catch {
      return null;
    }
  };
}

/**
 * ScriptKind of a file read from disk, chosen from its extension the same way TypeScript's default compiler host does
 * (createSourceFile without an explicit kind). Used for cached and fallback SourceFiles so that cache on and off parse
 * a file identically; `pickScriptKind` treated every non-.tsx/.jsx/.js file as TS, which parsed .json modules and
 * .mjs/.cjs files as TypeScript.
 */
export function diskScriptKind(fileName: string): ts.ScriptKind {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".json")) {return ts.ScriptKind.JSON;}
  if (lower.endsWith(".tsx")) {return ts.ScriptKind.TSX;}
  if (lower.endsWith(".jsx")) {return ts.ScriptKind.JSX;}
  if (lower.endsWith(".js") || lower.endsWith(".mjs") || lower.endsWith(".cjs")) {return ts.ScriptKind.JS;}
  return ts.ScriptKind.TS;
}

function pickScriptKind(fileName: string, languageId: string): ts.ScriptKind {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".tsx") || languageId === "typescriptreact")
    {return ts.ScriptKind.TSX;}
  if (lower.endsWith(".jsx") || languageId === "javascriptreact")
    {return ts.ScriptKind.JSX;}
  if (lower.endsWith(".js") || languageId === "javascript")
    {return ts.ScriptKind.JS;}
  return ts.ScriptKind.TS;
}

function isExported(node: ts.Node): boolean {
  const mods = ts.getCombinedModifierFlags(node as ts.Declaration);
  return (mods & ts.ModifierFlags.Export) !== 0;
}

function hasDefaultModifier(node: ts.Node): boolean {
  const mods = ts.getCombinedModifierFlags(node as ts.Declaration);
  return (mods & ts.ModifierFlags.Default) !== 0;
}

function extractImports(sf: ts.SourceFile): Array<{
  source: string;
  specifiers: string[];
  kind: "named" | "default" | "namespace" | "side-effect" | "unknown";
}> {
  const imports: Array<{
    source: string;
    specifiers: string[];
    kind: "named" | "default" | "namespace" | "side-effect" | "unknown";
  }> = [];

  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st)) {continue;}

    const source = ts.isStringLiteral(st.moduleSpecifier)
      ? st.moduleSpecifier.text
      : st.moduleSpecifier.getText(sf);

    if (!st.importClause) {
      imports.push({ source, specifiers: [], kind: "side-effect" });
      continue;
    }

    const specifiers: string[] = [];
    const { name, namedBindings } = st.importClause;

    if (name) {specifiers.push(name.text);}

    if (namedBindings) {
      if (ts.isNamespaceImport(namedBindings)) {
        specifiers.push(namedBindings.name.text);
        imports.push({ source, specifiers, kind: "namespace" });
        continue;
      }
      if (ts.isNamedImports(namedBindings)) {
        for (const el of namedBindings.elements) {
          const imported = el.propertyName?.text ?? el.name.text;
          const local = el.name.text;
          specifiers.push(
            imported === local ? imported : `${imported} as ${local}`,
          );
        }
        imports.push({ source, specifiers, kind: "named" });
        continue;
      }
    }

    if (name && !namedBindings) {
      imports.push({ source, specifiers, kind: "default" });
      continue;
    }

    imports.push({ source, specifiers, kind: "unknown" });
  }

  return imports;
}

function extractExports(sf: ts.SourceFile): Array<{
  name: string;
  kind: "function" | "class" | "type" | "interface" | "const" | "unknown";
}> {
  const exports: Array<{
    name: string;
    kind: "function" | "class" | "type" | "interface" | "const" | "unknown";
  }> = [];

  const push = (
    name: string,
    kind: "function" | "class" | "type" | "interface" | "const" | "unknown",
  ) => {
    if (!name) {return;}
    exports.push({ name, kind });
  };

  for (const st of sf.statements) {
    if (ts.isFunctionDeclaration(st) && isExported(st)) {
      push(
        hasDefaultModifier(st) ? "default" : (st.name?.text ?? ""),
        "function",
      );
      continue;
    }
    if (ts.isClassDeclaration(st) && isExported(st)) {
      push(hasDefaultModifier(st) ? "default" : (st.name?.text ?? ""), "class");
      continue;
    }
    if (ts.isTypeAliasDeclaration(st) && isExported(st)) {
      push(st.name.text, "type");
      continue;
    }
    if (ts.isInterfaceDeclaration(st) && isExported(st)) {
      push(st.name.text, "interface");
      continue;
    }
    if (ts.isVariableStatement(st) && isExported(st)) {
      for (const decl of st.declarationList.declarations) {
        push(
          ts.isIdentifier(decl.name) ? decl.name.text : decl.name.getText(sf),
          "const",
        );
      }
      continue;
    }

    if (ts.isExportDeclaration(st)) {
      if (!st.exportClause) {
        push("*", "unknown");
        continue;
      }
      if (ts.isNamedExports(st.exportClause)) {
        for (const el of st.exportClause.elements) {
          const exported = el.name.text;
          const local = el.propertyName?.text ?? el.name.text;
          push(
            exported === local ? exported : `${local} as ${exported}`,
            "unknown",
          );
        }
      }
      continue;
    }

    if (ts.isExportAssignment(st)) {
      push("default", "unknown");
      continue;
    }
  }

  return exports;
}

/**
 * Graph builder (active-file centered)
 * - Always includes file node + local decl nodes
 * - If a call/new resolves to a declaration in another file:
 *   - create an `external` node, and connect edges to it
 */
function buildActiveFileGraph(
  sf: ts.SourceFile,
  checker: ts.TypeChecker,
  resolveModuleLocation?: (moduleText: string, containingFile: string) => FileTargetLocation | null,
  adapters: readonly FrameworkSemanticAdapter[] = defaultFrameworkSemanticAdapters,
): { graph: GraphPayload; trace: GraphTraceEvent[] } {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const trace: GraphTraceEvent[] = [];
  const fileValueUses = new Map<string, { source: string; target: string }>();
  const nodeNameById = new Map<string, string>();

  // declStartPos -> nodeId (only for active file decls)
  const idByDeclPos = new Map<number, string>();
  const ownerDeclById = new Map<string, ts.Node>();
  const hookSourceIdByDeclPos = new Map<number, string>();
  // Decl positions of setter/dispatch bindings of registered state hooks (subset of the map above).
  const hookUpdaterDeclPos = new Set<number>();
  const pendingHookReferences: Array<{
    hookId: string;
    parentId: string;
    expr: ts.Expression;
    label: string;
  }> = [];
  const pendingSyntheticOwnerEdges: Array<{
    sourceId: string;
    targetId: string;
  }> = [];
  const pendingSyntheticOwnerCalls: Array<{
    ownerId: string;
    expr: ts.Expression;
  }> = [];

  // IMPORTANT: Node IDs must be stable. Never derive IDs from display names.
  // Use only kind + filePath + position (or range) so merges/expansions don't create duplicates.
  const mkId = (kind: GraphNodeKind, file: string, pos: number) =>
    `${kind}:${file}:${pos}`;

  const sourceFileRange = () => {
    const endPos = sf.getEnd();
    const endLC = sf.getLineAndCharacterOfPosition(endPos);
    return {
      start: { line: 0, character: 0 },
      end: { line: endLC.line, character: endLC.character },
    };
  };

  // file root node (top-level owner)
  const filePos = 0;
  const fileNameBase = path.basename(sf.fileName);
  const fileNodeId = mkId("file", sf.fileName, filePos);
  nodes.push({
    id: fileNodeId,
    kind: "file",
    name: fileNameBase,
    file: sf.fileName,
    range: sourceFileRange(),
  });
  trace.push({
    type: "node",
    node: {
      id: fileNodeId,
      kind: "file",
      name: fileNameBase,
      file: sf.fileName,
      range: sourceFileRange(),
    },
  });

  type SigParts = {
    params: Array<{ name: string; type: string; optional?: boolean }>;
    returnType?: string;
  };

  const getSigParts = (
    decl: ts.SignatureDeclarationBase,
  ): SigParts | undefined => {
    try {
      const sig = checker.getSignatureFromDeclaration(
        decl as ts.SignatureDeclaration,
      );
      if (!sig) {return undefined;}
      const params = sig.getParameters().map((sym) => {
        const name = sym.getName();
        const t = checker.getTypeOfSymbolAtLocation(sym, decl);
        const optional = Boolean(
          (sym.flags & ts.SymbolFlags.Optional) !== 0 ||
          decl.parameters.some((p) =>
            ts.isIdentifier(p.name)
              ? p.name.text === name && (!!p.questionToken || !!p.initializer)
              : false,
          ),
        );
        return {
          name,
          type: checker.typeToString(t),
          ...(optional ? { optional } : null),
        } as { name: string; type: string; optional?: boolean };
      });
      const returnType = checker.typeToString(sig.getReturnType());
      return { params, returnType };
    } catch {
      return undefined;
    }
  };

  const pushNode = (
    decl: ts.Declaration,
    kind: GraphNodeKind,
    name: string,
    extra?: Partial<GraphNode>,
  ) => {
    const loc = declLocation(decl);
    const id = mkId(kind, loc.fileName, loc.pos);
    idByDeclPos.set(loc.pos, id);
    ownerDeclById.set(id, decl as ts.Node);

    let signature: string | undefined = undefined;
    let sigParts: SigParts | undefined = undefined;
    try {
      // ArrowFunction / FunctionExpression / MethodDeclaration / FunctionDeclaration etc.
      if (ts.isFunctionLike(decl as ts.Node)) {
        const sig = checker.getSignatureFromDeclaration(
          decl as unknown as ts.SignatureDeclaration,
        );
        if (sig) {signature = checker.signatureToString(sig);}
        sigParts = getSigParts(decl as unknown as ts.SignatureDeclarationBase);
      }
    } catch {
      // ignore signature extraction failures
    }

    const decorators = kind === "class" || kind === "method" ? decoratorsOf(decl as ts.Node, (decl as ts.Node).getSourceFile()) : undefined;
    nodes.push({
      id,
      kind,
      name,
      file: loc.fileName,
      range: loc.range,
      signature,
      sig: sigParts,
      ...(decorators ? { decorators } : {}),
      ...(extra ?? {}),
    });
    trace.push({
      type: "node",
      node: {
        id,
        kind,
        name,
        file: loc.fileName,
        range: loc.range,
        signature,
        sig: sigParts,
        ...(extra ?? {}),
      },
    });
    nodeNameById.set(id, name);

    return id;
  };

  const pushSyntheticNode = (
    anchor: ts.Node,
    kind: GraphNodeKind,
    name: string,
    extra?: Partial<GraphNode>,
  ) => {
    const loc = declLocation(anchor as ts.Declaration);
    const id = mkId(kind, loc.fileName, loc.pos);
    if (nodeNameById.has(id)) {
      return id;
    }

    nodes.push({
      id,
      kind,
      name,
      file: loc.fileName,
      range: loc.range,
      ...(extra ?? {}),
    });
    trace.push({
      type: "node",
      node: {
        id,
        kind,
        name,
        file: loc.fileName,
        range: loc.range,
        ...(extra ?? {}),
      },
    });
    nodeNameById.set(id, name);

    return id;
  };

  const propertyNameText = (name: ts.PropertyName): string | null => {
    if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) {
      return name.text;
    }
    return null;
  };

  const hookCallbackCountByOwner = new Map<string, Map<string, number>>();
  const hookSourceCountByOwner = new Map<string, Map<string, number>>();

  const getHookCallbackName = (ownerId: string, hookName: string) => {
    const ownerName = nodeNameById.get(ownerId) ?? "scope";
    const countByHook = hookCallbackCountByOwner.get(ownerId) ?? new Map<string, number>();
    const nextCount = (countByHook.get(hookName) ?? 0) + 1;
    countByHook.set(hookName, nextCount);
    hookCallbackCountByOwner.set(ownerId, countByHook);
    return `${ownerName}.${hookName}#${nextCount}`;
  };

  const getHookSourceName = (ownerId: string, hookName: string) => {
    const ownerName = nodeNameById.get(ownerId) ?? "scope";
    const countByHook = hookSourceCountByOwner.get(ownerId) ?? new Map<string, number>();
    const nextCount = (countByHook.get(hookName) ?? 0) + 1;
    countByHook.set(hookName, nextCount);
    hookSourceCountByOwner.set(ownerId, countByHook);
    return `${ownerName}.${hookName}#${nextCount}`;
  };

  const registerStateHookSource = (
    decl: ts.VariableDeclaration,
    call: ts.CallExpression,
    parentId: string,
  ) => {
    const stateHook = resolveFrameworkStateHook({
      adapters,
      checker,
      expression: call.expression,
    });
    if (!stateHook) {
      return false;
    }
    const hookName = stateHook.name;

    let signature: string | undefined;
    try {
      const sig = checker.getResolvedSignature(call);
      if (sig) {
        signature = checker.signatureToString(sig);
      }
    } catch {
      signature = undefined;
    }

    const hookId = pushSyntheticNode(
      call,
      "function",
      getHookSourceName(parentId, hookName),
      {
        parentId,
        signature,
      },
    );
    if (stateHook.bindingKind === "tuple") {
      if (!ts.isArrayBindingPattern(decl.name)) {
        return false;
      }
      const stateBinding = decl.name.elements[0];
      const setterBinding = decl.name.elements[1];
      if (!setterBinding || ts.isOmittedExpression(setterBinding)) {
        return false;
      }
      if (
        !ts.isBindingElement(setterBinding) ||
        !ts.isIdentifier(setterBinding.name)
      ) {
        return false;
      }
      if (
        stateBinding &&
        !ts.isOmittedExpression(stateBinding) &&
        ts.isBindingElement(stateBinding) &&
        ts.isIdentifier(stateBinding.name)
      ) {
        hookSourceIdByDeclPos.set(declLocation(stateBinding).pos, hookId);
      }
      hookSourceIdByDeclPos.set(declLocation(setterBinding).pos, hookId);
      hookUpdaterDeclPos.add(declLocation(setterBinding).pos);
    } else if (stateHook.bindingKind === "identifier") {
      if (!ts.isIdentifier(decl.name)) {
        return false;
      }
      hookSourceIdByDeclPos.set(declLocation(decl).pos, hookId);
    }

    if (hookName === "useReducer") {
      const reducerArg = call.arguments[0];
      if (reducerArg) {
        pendingHookReferences.push({
          hookId,
          parentId,
          expr: reducerArg,
          label: "reducer",
        });
      }

      const initializerArg = call.arguments[2];
      if (initializerArg) {
        pendingHookReferences.push({
          hookId,
          parentId,
          expr: initializerArg,
          label: "initializer",
        });
      }
    }

    return true;
  };

  const visitHookCallback = (
    call: ts.CallExpression,
    parentId: string,
  ) => {
    const callbackHook = resolveFrameworkCallbackHook({
      adapters,
      checker,
      call,
      expression: call.expression,
    });
    if (!callbackHook) {
      return false;
    }
    const hookName = callbackHook.name;
    const callback = call.arguments[callbackHook.callbackArgIndex];
    if (!callback) {
      return false;
    }

    const callbackName = getHookCallbackName(parentId, hookName);
    if (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback)) {
      const callbackId = pushNode(
        callback as unknown as ts.Declaration,
        "function",
        callbackName,
        { parentId },
      );

      if (ts.isBlock(callback.body)) {
        ts.forEachChild(callback.body, (child) => visitDecls(child, callbackId));
      }

      return true;
    }

    if (
      ts.isIdentifier(callback) ||
      ts.isPropertyAccessExpression(callback) ||
      ts.isElementAccessExpression(callback)
    ) {
      const callbackId = pushSyntheticNode(call, "function", callbackName, {
        parentId,
      });
      pendingSyntheticOwnerCalls.push({
        ownerId: callbackId,
        expr: callback,
      });
      return true;
    }

    return false;
  };

  const visitObjectLiteralMembers = (
    literal: ts.ObjectLiteralExpression,
    ownerPath: string,
    parentId?: string,
  ) => {
    for (const prop of literal.properties) {
      if (ts.isMethodDeclaration(prop) && prop.name && prop.body) {
        const memberName = propertyNameText(prop.name);
        if (!memberName) {continue;}

        const methodId = pushNode(prop, "method", `${ownerPath}.${memberName}`, {
          ...(parentId ? { parentId } : {}),
        });
        ts.forEachChild(prop.body, (child) => visitDecls(child, methodId));
        continue;
      }

      if (ts.isPropertyAssignment(prop) && prop.name) {
        const memberName = propertyNameText(prop.name);
        if (!memberName) {continue;}

        const nextOwnerPath = `${ownerPath}.${memberName}`;
        const init = prop.initializer;
        if (ts.isObjectLiteralExpression(init)) {
          visitObjectLiteralMembers(init, nextOwnerPath, parentId);
          continue;
        }

        const isFnInit =
          ts.isArrowFunction(init) || ts.isFunctionExpression(init);
        if (!isFnInit) {continue;}

        const hasBody = ts.isArrowFunction(init)
          ? !!init.body
          : ts.isFunctionExpression(init)
            ? !!init.body
            : false;
        if (!hasBody) {continue;}

        const methodId = pushNode(
          init as unknown as ts.Declaration,
          "method",
          nextOwnerPath,
          {
            ...(parentId ? { parentId } : {}),
          },
        );

        if (ts.isBlock(init.body)) {
          ts.forEachChild(init.body, (child) => visitDecls(child, methodId));
        }
      }
    }
  };

  const visitDecls = (node: ts.Node, parentId?: string) => {
    if (parentId && ts.isCallExpression(node) && visitHookCallback(node, parentId)) {
      return;
    }

    if (ts.isFunctionDeclaration(node) && node.name && node.body) {
      const fnId = pushNode(node, "function", node.name.text, {
        ...(parentId ? { parentId } : {}),
      });
      ts.forEachChild(node.body, (child) => visitDecls(child, fnId));
      return;
    }

    if (ts.isVariableStatement(node)) {
      for (const d of node.declarationList.declarations) {
        if (!d.initializer) {continue;}

        const init = d.initializer;
        if (ts.isCallExpression(init)) {
          registerStateHookSource(d, init, parentId ?? fileNodeId);
        }

        if (!ts.isIdentifier(d.name)) {
          visitDecls(init, parentId);
          continue;
        }

        const varName = d.name.text;
        if (ts.isObjectLiteralExpression(init)) {
          visitObjectLiteralMembers(init, varName, parentId);
          continue;
        }

        const isFnInit =
          ts.isArrowFunction(init) || ts.isFunctionExpression(init);
        if (isFnInit) {
          // Only include implementations (body)
          const hasBody = ts.isArrowFunction(init)
            ? !!init.body
            : ts.isFunctionExpression(init)
              ? !!init.body
              : false;
          if (hasBody) {
            // NOTE: Use initializer node for stable body-owner switching during walk()
            const fnId = pushNode(
              init as unknown as ts.Declaration,
              "function",
              varName,
              {
                ...(parentId ? { parentId } : {}),
              },
            );

            if (ts.isBlock(init.body)) {
              ts.forEachChild(init.body, (child) => visitDecls(child, fnId));
            }
          }
          continue;
        }

        visitDecls(init, parentId);
      }
      return;
    }

    if (ts.isClassDeclaration(node) && node.name) {
      const className = node.name.text;
      const classId = pushNode(node, "class", className, {
        ...(parentId ? { parentId } : {}),
      });

      for (const m of node.members) {
        if (
          ts.isMethodDeclaration(m) &&
          m.name &&
          (ts.isIdentifier(m.name) || ts.isPrivateIdentifier(m.name)) &&
          m.body
        ) {
          const methodId = pushNode(m, "method", `${className}.${m.name.text}`, {
            parentId: classId,
          });
          const decoratedOwner = resolveFrameworkDecoratedMethodOwner({
            adapters,
            checker,
            classDecl: node,
            methodDecl: m,
          });
          if (decoratedOwner) {
            const routeOwnerId = pushSyntheticNode(
              m,
              "function",
              getHookCallbackName(classId, decoratedOwner.name),
              { parentId: classId },
            );
            pendingSyntheticOwnerEdges.push({
              sourceId: routeOwnerId,
              targetId: methodId,
            });
          }
          if (m.body) {
            ts.forEachChild(m.body, (child) => visitDecls(child, methodId));
          }
          continue;
        }

        // Q2: an explicitly declared constructor (with a body: overload signatures are not declarations of their own, as for methods) is a member of the class like a method.
        if (ts.isConstructorDeclaration(m) && m.body) {
          const ctorId = pushNode(m, "method", `${className}.constructor`, { parentId: classId, role: "constructor" });
          ts.forEachChild(m.body, (child) => visitDecls(child, ctorId));
          continue;
        }

        if (ts.isPropertyDeclaration(m) && m.initializer && m.name) {
          const init = m.initializer;
          const memberName = ts.isIdentifier(m.name)
            ? m.name.text
            : ts.isStringLiteral(m.name)
              ? m.name.text
              : null;
          if (!memberName) {continue;}

          if (ts.isObjectLiteralExpression(init)) {
            visitObjectLiteralMembers(init, `${className}.${memberName}`, classId);
            continue;
          }

          const isFnInit =
            ts.isArrowFunction(init) || ts.isFunctionExpression(init);
          if (!isFnInit) {continue;}

          const hasBody = ts.isArrowFunction(init)
            ? !!init.body
            : ts.isFunctionExpression(init)
              ? !!init.body
              : false;
          if (!hasBody) {continue;}

          const methodId = pushNode(
            init as unknown as ts.Declaration,
            "method",
            `${className}.${memberName}`,
            {
              parentId: classId,
            },
          );
          if (ts.isBlock(init.body)) {
            ts.forEachChild(init.body, (child) => visitDecls(child, methodId));
          }
        }
      }
      return;
    }

    if (ts.isInterfaceDeclaration(node) && node.name) {
      pushNode(node, "interface" as GraphNodeKind, node.name.text, {
        ...(parentId ? { parentId } : {}),
        subkind: "interface",
        signature: `interface ${node.name.text}`,
      });
      return;
    }

    if (ts.isTypeAliasDeclaration(node) && node.name) {
      const name = node.name.text;
      let rhs = "";
      try {
        rhs = node.type.getText(sf);
      } catch {
        rhs = "";
      }
      const short = rhs && rhs.length > 120 ? rhs.slice(0, 117) + "..." : rhs;
      pushNode(node, "interface" as GraphNodeKind, name, {
        ...(parentId ? { parentId } : {}),
        subkind: "type",
        signature: short ? `type ${name} = ${short}` : `type ${name}`,
      });
      return;
    }

    if (ts.isEnumDeclaration(node) && node.name) {
      const name = node.name.text;
      pushNode(node, "interface" as GraphNodeKind, name, {
        ...(parentId ? { parentId } : {}),
        subkind: "enum",
        signature: `enum ${name}`,
      });
      return;
    }

    ts.forEachChild(node, (child) => visitDecls(child, parentId));
  };
  visitDecls(sf);

  // external node cache (by decl file+pos)
  const externalIdByDecl = new Map<string, string>();
  const externalModuleIdByFile = new Map<string, string>();

  const ensureExternalNode = (
    name: string,
    loc: ReturnType<typeof declLocation>,
    signature?: string,
  ) => {
    const key = `${loc.fileName}:${loc.pos}`;
    const existing = externalIdByDecl.get(key);
    if (existing) {return existing;}

    const base = path.basename(loc.fileName);
    const tag = isExternalFile(loc.fileName) ? " [lib]" : "";
    const displayName = `${name} (${base})${tag}`;

    // Stable ID: do not include displayName.
    const id = mkId("external", loc.fileName, loc.pos);
    externalIdByDecl.set(key, id);
    nodes.push({
      id,
      kind: "external",
      name: displayName,
      file: loc.fileName,
      range: loc.range,
      signature,
    });
    trace.push({
      type: "node",
      node: {
        id,
        kind: "external",
        name: displayName,
        file: loc.fileName,
        range: loc.range,
        signature,
      },
    });
    return id;
  };

  const ensureExternalModuleNode = (
    moduleText: string,
    loc: FileTargetLocation,
  ) => {
    const existing = externalModuleIdByFile.get(loc.fileName);
    if (existing) {return existing;}

    const base = path.basename(loc.fileName);
    const displayName = `import("${moduleText}") (${base})`;
    const id = mkId("external", loc.fileName, -1);
    externalModuleIdByFile.set(loc.fileName, id);
    nodes.push({
      id,
      kind: "external",
      name: displayName,
      file: loc.fileName,
      range: loc.range,
      signature: "module",
    });
    trace.push({
      type: "node",
      node: {
        id,
        kind: "external",
        name: displayName,
        file: loc.fileName,
        range: loc.range,
        signature: "module",
      },
    });
    return id;
  };

  // edge helper
  const edgeByKey = new Map<string, GraphEdge>();
  /** COMP-S3: the distinct source positions of each relation, collected while walking and written to `edge.sites` once, sorted, before the graph is returned. */
  const siteSets = new Map<GraphEdge, Map<string, EdgeSite>>();
  /**
   * Q4: the anonymous callbacks around `node`, between it and the node that owns the relation, outermost first: a function expression or arrow function that is not a node of its own and
   * is a direct argument of a call (`items.forEach(item => { save(item); })`). `via` is the callee as written, `callback` the function's header and a body marker. Only what the source
   * says: nothing is inferred about when or how often the callback runs.
   */
  const callbackChainOf = (node: ts.Node): Array<{ via: string; callback: string }> => {
    const one = (t: string, max: number) => { const x = t.replace(/\s+/g, " ").trim(); return x.length <= max ? x : `${x.slice(0, max - 1)}…`; };
    const chain: Array<{ via: string; callback: string }> = [];
    for (let cur: ts.Node | undefined = node.parent; cur && !ts.isSourceFile(cur); cur = cur.parent) {
      if (ts.isFunctionLike(cur) && idByDeclPos.has(cur.getStart(sf, false))) {break;}   // the owner of the relation: a node
      if ((ts.isArrowFunction(cur) || ts.isFunctionExpression(cur)) && cur.parent && (ts.isCallExpression(cur.parent) || ts.isNewExpression(cur.parent)) && (cur.parent.arguments ?? []).some((a) => a === cur)) {
        const header = sf.text.slice(cur.getStart(sf, false), cur.body.getStart(sf, false));
        const body = ts.isBlock(cur.body) ? "{ … }" : one(cur.body.getText(sf), 40);
        chain.unshift({ via: one(cur.parent.expression.getText(sf), 80), callback: one(`${header} ${body}`, 100) });
      }
    }
    return chain;
  };
  const callbackSets = new Map<GraphEdge, Map<string, { line: number; column: number; chain: Array<{ via: string; callback: string }> }>>();
  const recordSite = (edge: GraphEdge, node: ts.Node) => {
    const file = node.getSourceFile();
    const at = file.getLineAndCharacterOfPosition(node.getStart(file));
    const site: EdgeSite = { file: file.fileName, line: at.line + 1, column: at.character + 1 };
    let set = siteSets.get(edge);
    if (!set) { set = new Map(); siteSets.set(edge, set); }
    set.set(`${site.file} ${site.line} ${site.column}`, site);
    if (edge.kind === "calls") {
      const chain = callbackChainOf(node);
      if (chain.length) {
        const cm = callbackSets.get(edge) ?? new Map();
        callbackSets.set(edge, cm);
        cm.set(`${site.line} ${site.column}`, { line: site.line, column: site.column, chain });
      }
    }
  };
  const finalizeSites = () => {
    for (const [edge, set] of siteSets) {
      const sorted = [...set.values()].sort(compareEdgeSites);
      edge.sites = sorted.slice(0, EDGE_SITE_CAP);
      if (sorted.length > EDGE_SITE_CAP) {edge.siteCount = sorted.length;}
    }
    siteSets.clear();
    for (const [edge, cm] of callbackSets) {edge.callbackSites = [...cm.values()].sort((a, b) => a.line - b.line || a.column - b.column).slice(0, EDGE_SITE_CAP);}
    callbackSets.clear();
  };
  /** Adds a relation once (same kind, endpoints, label and hint) and returns the stored edge. `site`: where this occurrence is written (kept per edge, never creating an edge). */
  const addEdge = (
    edgeKind: GraphEdgeKind,
    srcId: string,
    tgtId: string,
    label?: string,
    dedupeHint?: string,
    site?: ts.Node,
  ): GraphEdge => {
    const key = `${edgeKind}:${srcId}->${tgtId}@@${label ?? ""}@@${dedupeHint ?? ""}`;
    let edge = edgeByKey.get(key);
    if (!edge) {
      edge = {
        id: key,
        kind: edgeKind,
        source: srcId,
        target: tgtId,
        label,
      };
      edgeByKey.set(key, edge);
      edges.push(edge);
      trace.push({ type: "edge", edge });
    }
    if (site) {
      try { recordSite(edge, site); } catch { /* the position is optional metadata; the relation stays */ }
    }
    return edge;
  };
  /** The name a call is written with: `serialize` in `serialize(...)`, `m` in `a.b.m(...)`; what an IDE's call hierarchy points at. */
  const calleeNode = (expr: ts.Expression): ts.Node => (ts.isPropertyAccessExpression(expr) ? expr.name : ts.isElementAccessExpression(expr) ? expr.argumentExpression : expr);

  const addReference = (source: string, target: string, context: "type" | "value" | "unknown", label?: string) => {
    const edge = addEdge("references", source, target, label);
    const contexts = edge.referenceContexts ?? (edge.referenceContexts = []);
    if (!contexts.includes(context)) { contexts.push(context); contexts.sort(); }
  };
  const referenceContext = (node: ts.Identifier): "type" | "value" | "unknown" => {
    if (ts.isPartOfTypeNode(node)) {return "type";}
    return ts.isExpression(node) ? "value" : "unknown";
  };

  const isDeclarationName = (n: ts.Identifier): boolean => {
    const p = n.parent;
    if (!p) {return false;}
    if (
      (ts.isFunctionDeclaration(p) ||
        ts.isClassDeclaration(p) ||
        ts.isInterfaceDeclaration(p) ||
        ts.isTypeAliasDeclaration(p) ||
        ts.isEnumDeclaration(p) ||
        ts.isMethodDeclaration(p) ||
        ts.isPropertyDeclaration(p) ||
        ts.isParameter(p) ||
        ts.isVariableDeclaration(p)) &&
      p.name === n
    ) {
      return true;
    }
    if (
      (ts.isImportSpecifier(p) ||
        ts.isImportClause(p) ||
        ts.isNamespaceImport(p) ||
        ts.isBindingElement(p)) &&
      p.name === n
    ) {
      return true;
    }
    // Import/export specifiers, including the original name in `{ a as b }`, are not references
    // (C1 / definitions §4.3).
    if ((ts.isImportSpecifier(p) || ts.isExportSpecifier(p)) && (p.name === n || p.propertyName === n)) {
      return true;
    }
    return false;
  };

  /** The tag name of a JSX element (`<Card />`): a component use, represented by the JSX calls edge. */
  const isJsxTagName = (n: ts.Identifier): boolean => {
    const isTag = (x: ts.Node) =>
      (ts.isJsxOpeningElement(x.parent) || ts.isJsxSelfClosingElement(x.parent) || ts.isJsxClosingElement(x.parent)) &&
      x.parent.tagName === x;
    // `<Card />`, or the member name in `<UI.Button />` (the receiver `UI` stays a receiver reference)
    return isTag(n) || (ts.isPropertyAccessExpression(n.parent) && n.parent.name === n && isTag(n.parent));
  };

  // A nested declaration that is its own graph node owns its references. A function expression or
  // arrow function that is not a node (an anonymous callback) is transparent: its references belong
  // to the enclosing owner, as its calls already do (C1-3).
  const isNodeBoundaryForOwner = (node: ts.Node, ownerRoot: ts.Node): boolean =>
    node !== ownerRoot &&
    // Decorator expressions belong to the owner around the class (C1-4), collected separately.
    (ts.isDecorator(node) ||
      ts.isFunctionDeclaration(node) ||
      ts.isMethodDeclaration(node) ||
      ts.isClassDeclaration(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isEnumDeclaration(node) ||
      ((ts.isArrowFunction(node) || ts.isFunctionExpression(node)) &&
        idByDeclPos.has(declLocation(node).pos)));

  /**
   * The graph-node declaration that a declaration in another file stands for, or null when it is
   * not a node (plain variables, parameters, properties, interface members: C1 definitions §2).
   * A variable or property initialized with a function is the node of that function, as in this file.
   */
  const externalNodeDeclaration = (decl: ts.Declaration): ts.Declaration | null => {
    if (
      ts.isFunctionDeclaration(decl) ||
      ts.isClassDeclaration(decl) ||
      ts.isInterfaceDeclaration(decl) ||
      ts.isTypeAliasDeclaration(decl) ||
      ts.isEnumDeclaration(decl) ||
      ts.isMethodDeclaration(decl) ||
      ts.isArrowFunction(decl) ||
      ts.isFunctionExpression(decl)
    ) {
      return decl;
    }
    if (
      (ts.isVariableDeclaration(decl) ||
        ts.isPropertyDeclaration(decl) ||
        ts.isPropertyAssignment(decl)) &&
      decl.initializer &&
      (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer))
    ) {
      return decl.initializer;
    }
    return null;
  };
  /** References to nodes in other files, resolved after calls/constructs so external nodes keep their names. */
  const pendingExternalReferences: Array<{ ownerId: string; decl: ts.Declaration; target: ts.Declaration; context: "type" | "value" | "unknown" }> = [];

  const resolveLocalNodeIdForDeclaration = (decl: ts.Declaration | undefined) => {
    if (!decl) {return null;}

    const directId = idByDeclPos.get(declLocation(decl).pos);
    if (directId) {return directId;}

    const hookSourceId = hookSourceIdByDeclPos.get(declLocation(decl).pos);
    if (hookSourceId) {return hookSourceId;}

    if (ts.isBindingElement(decl)) {
      return hookSourceIdByDeclPos.get(declLocation(decl).pos) ?? null;
    }

    if (
      (ts.isVariableDeclaration(decl) ||
        ts.isPropertyDeclaration(decl) ||
        ts.isPropertyAssignment(decl)) &&
      decl.initializer &&
      (ts.isArrowFunction(decl.initializer) ||
        ts.isFunctionExpression(decl.initializer))
    ) {
      return idByDeclPos.get(declLocation(decl.initializer).pos) ?? null;
    }

    return null;
  };

  const expressionReferenceName = (expr: ts.Expression) =>
    expr.getText(sf).replace(/\s+/g, " ").trim();

  const resolveExpressionSymbol = (expr: ts.Expression) =>
    checker.getSymbolAtLocation(expr) ??
    (ts.isPropertyAccessExpression(expr)
      ? checker.getSymbolAtLocation(expr.name)
      : undefined);

  const addHookReferenceEdge = (
    hookId: string,
    parentId: string,
    expr: ts.Expression,
    label: string,
  ) => {
    try {
      if (ts.isArrowFunction(expr) || ts.isFunctionExpression(expr)) {
        const hookName = nodeNameById.get(hookId) ?? "hook";
        const targetId = pushNode(
          expr as unknown as ts.Declaration,
          "function",
          `${hookName}.${label}`,
          { parentId },
        );
        if (targetId !== hookId) {
          addReference(hookId, targetId, "value", label);
        }
        return;
      }

      const sym = resolveExpressionSymbol(expr);
      const decl = sym ? pickBestDeclaration(sym, checker) : undefined;
      if (!decl) {
        return;
      }

      const localId = resolveLocalNodeIdForDeclaration(decl);
      if (localId) {
        if (localId !== hookId) {
          addReference(hookId, localId, "value", label);
        }
        return;
      }

      const loc = declLocation(decl);
      if (isTypeScriptLibFile(loc.fileName)) {
        return;
      }

      if (loc.fileName === sf.fileName) {
        const targetId = idByDeclPos.get(loc.pos);
        if (targetId && targetId !== hookId) {
          addReference(hookId, targetId, "value", label);
        }
        return;
      }

      let signature: string | undefined;
      try {
        if (ts.isFunctionLike(decl as ts.Node)) {
          const sig = checker.getSignatureFromDeclaration(
            decl as ts.SignatureDeclaration,
          );
          signature = sig ? checker.signatureToString(sig) : undefined;
        }
      } catch {
        signature = undefined;
      }

      const targetId = ensureExternalNode(
        expressionReferenceName(expr),
        loc,
        signature,
      );
      if (targetId !== hookId) {
        addReference(hookId, targetId, "value", label);
      }
    } catch {
      // ignore reducer/init lookup failures
    }
  };

  const addSyntheticOwnerCallEdge = (
    ownerId: string,
    expr: ts.Expression,
  ) => {
    try {
      const sym = resolveExpressionSymbol(expr);
      const decl = sym ? pickBestDeclaration(sym, checker) : undefined;
      if (!decl) {
        return;
      }

      const localId = resolveLocalNodeIdForDeclaration(decl);
      if (localId) {
        if (localId !== ownerId) {
          addEdge("calls", ownerId, localId, undefined, undefined, calleeNode(expr));
        }
        return;
      }

      const loc = declLocation(decl);
      if (isTypeScriptLibFile(loc.fileName)) {
        return;
      }

      let signature: string | undefined;
      try {
        if (ts.isFunctionLike(decl as ts.Node)) {
          const sig = checker.getSignatureFromDeclaration(
            decl as ts.SignatureDeclaration,
          );
          signature = sig ? checker.signatureToString(sig) : undefined;
        }
      } catch {
        signature = undefined;
      }

      const targetId = ensureExternalNode(
        expressionReferenceName(expr),
        loc,
        signature,
      );
      if (targetId !== ownerId) {
        addEdge("calls", ownerId, targetId, undefined, undefined, calleeNode(expr));
      }
    } catch {
      // ignore handler lookup failures
    }
  };

  const resolveJsxTarget = (
    node: ts.JsxSelfClosingElement | ts.JsxOpeningElement,
  ) => {
    try {
      const resolved = resolveJsxTagToDeclaration(node.tagName, sf, checker);
      if (!resolved?.declFile) {
        return null;
      }

      if (resolved.declFile === sf.fileName) {
        const sym = checker.getSymbolAtLocation(node.tagName);
        const decl = sym ? pickBestDeclaration(sym, checker) : undefined;
        const tgtId = resolveLocalNodeIdForDeclaration(decl);
        return tgtId ? { tgtId } : null;
      }

      if (!resolved.declRange || resolved.declPos === null) {
        return null;
      }

      const extId = ensureExternalNode(
        resolved.calleeName,
        {
          fileName: resolved.declFile,
          pos: resolved.declPos,
          range: resolved.declRange,
        },
      );
      return { tgtId: extId };
    } catch {
      return null;
    }
  };

  const addReferenceEdgesForOwner = (ownerId: string, root?: ts.Node) => {
    const ownerRoot = root ?? ownerDeclById.get(ownerId);
    if (!ownerRoot) {return;}

    const visit = (node: ts.Node) => {
      if (isNodeBoundaryForOwner(node, ownerRoot)) {return;}

      if (ts.isIdentifier(node)) {
        if (isDeclarationName(node)) {
          ts.forEachChild(node, visit);
          return;
        }

        // property access right side (obj.foo) tends to be noisy for "reference" edges
        if (ts.isPropertyAccessExpression(node.parent) && node.parent.name === node) {
          const maybeCallParent = node.parent.parent;
          const isInvokedMember =
            (ts.isCallExpression(maybeCallParent) ||
              ts.isNewExpression(maybeCallParent)) &&
            maybeCallParent.expression === node.parent;
          if (isInvokedMember) {
            ts.forEachChild(node, visit);
            return;
          }
        }
        if (ts.isCallExpression(node.parent) && node.parent.expression === node) {
          ts.forEachChild(node, visit);
          return;
        }
        if (ts.isNewExpression(node.parent) && node.parent.expression === node) {
          ts.forEachChild(node, visit);
          return;
        }

        try {
          // In a shorthand property `{ count }` the identifier resolves to the property symbol, whose
          // only declaration is the shorthand itself (no graph node). The referenced value is the
          // shorthand value symbol; if it cannot be resolved, no edge is added.
          const sym =
            ts.isShorthandPropertyAssignment(node.parent) && node.parent.name === node
              ? checker.getShorthandAssignmentValueSymbol(node.parent)
              : checker.getSymbolAtLocation(node);
          const decl = sym ? pickBestDeclaration(sym, checker) : undefined;
          if (!decl) {
            ts.forEachChild(node, visit);
            return;
          }

          const loc = declLocation(decl);
          if (isTypeScriptLibFile(loc.fileName)) {
            ts.forEachChild(node, visit);
            return;
          }
          // A JSX tag name is a component use, represented by the JSX calls edge, not a reference (D-4).
          if (isJsxTagName(node)) {
            ts.forEachChild(node, visit);
            return;
          }
          if (loc.fileName !== sf.fileName) {
            // A node declared in another file (import resolved to the real symbol above).
            const target = externalNodeDeclaration(decl);
            if (target) {pendingExternalReferences.push({ ownerId, decl, target, context: referenceContext(node) });}
            else if (referenceContext(node) === "value" && (ts.isVariableDeclaration(decl) || ts.isBindingElement(decl))) {
              const use = { source: sf.fileName, target: loc.fileName };
              fileValueUses.set(JSON.stringify([use.source, use.target]), use);
            }
            ts.forEachChild(node, visit);
            return;
          }

          const targetId = resolveLocalNodeIdForDeclaration(decl);
          if (!targetId || targetId === ownerId) {
            ts.forEachChild(node, visit);
            return;
          }

          addReference(ownerId, targetId, referenceContext(node));
        } catch {
          // ignore lookup failures
        }
      }

      ts.forEachChild(node, visit);
    };

    visit(ownerRoot);
  };

  const clampText = (s: string, max = 80) =>
    s.length <= max ? s : `${s.slice(0, max - 1)}…`;

  const buildDataflowLabel = (
    p: ts.ParameterDeclaration,
    arg: ts.Expression,
  ) => {
    const clampText = (s: string, max = 80) =>
      s.length <= max ? s : `${s.slice(0, max - 1)}…`;

    const rawName = p.name.getText(sf).replace(/\s+/g, " ").trim();
    const paramName = clampText(
      p.dotDotDotToken ? `...${rawName}` : rawName,
      60,
    );

    const argText = clampText(arg.getText(sf).replace(/\s+/g, " ").trim(), 80);

    return `${paramName} ← ${argText}`;
  };

  /**
   * Parameters that receive call arguments by position. A TypeScript `this` parameter only types the
   * receiver and takes no argument, so it is not counted (argIndex rule: ANNOTATION_GUIDE §4.5).
   */
  const positionalParameters = (sigDecl: ts.SignatureDeclaration): ts.ParameterDeclaration[] =>
    (sigDecl.parameters ?? []).filter((p) => !(ts.isIdentifier(p.name) && p.name.text === "this"));

  /**
   * Q2: the node of the constructor that a `new` or `super(...)` runs: the declared constructor with a body of the class that declares the resolved signature (an overload
   * signature stands for its implementation; an inherited constructor is the base class's). Undefined when no constructor is declared, it is in another file or the class is not a
   * node: the relation then keeps ending at the class, as before. Nothing is made up for a default constructor.
   */
  const ctorImplOf = (sigDecl: ts.SignatureDeclaration | undefined): ts.ConstructorDeclaration | undefined => {
    if (!sigDecl || !ts.isConstructorDeclaration(sigDecl) || !ts.isClassLike(sigDecl.parent)) {return undefined;}
    return sigDecl.parent.members.find((m): m is ts.ConstructorDeclaration => ts.isConstructorDeclaration(m) && Boolean(m.body));
  };
  const ctorNodeIdOf = (sigDecl: ts.SignatureDeclaration | undefined): string | undefined => {
    const impl = ctorImplOf(sigDecl);
    if (!impl) {return undefined;}
    const loc = declLocation(impl);
    return loc.fileName === sf.fileName ? idByDeclPos.get(loc.pos) : undefined;
  };
  /**
   * Q2: where the constructor that receives the arguments is declared, when it is not a node of this file (another file, analysed or not): the relation keeps ending at the class
   * and carries this declaration, which the display graph resolves like a method's (`GraphEdge.ctorTarget`). Not for a constructor of the TypeScript library.
   */
  const ctorRefOf = (sigDecl: ts.SignatureDeclaration | undefined): { file: string; pos: number } | undefined => {
    const impl = ctorImplOf(sigDecl);
    if (!impl || ctorNodeIdOf(sigDecl)) {return undefined;}
    const loc = declLocation(impl);
    return isTypeScriptLibFile(loc.fileName) ? undefined : { file: loc.fileName, pos: loc.pos };
  };
  const markCtorTarget = (edge: GraphEdge, ref: { file: string; pos: number } | undefined) => {
    if (!ref) {return;}
    if (!edge.ctorTarget) {edge.ctorTarget = ref; return;}
    if (edge.ctorTarget.file !== ref.file || edge.ctorTarget.pos !== ref.pos) {delete edge.ctorTarget;}   // two occurrences disagree: say nothing rather than guess
  };

  const addDataflowEdgesFromSignature = (
    ownerId: string,
    targetId: string,
    sigDecl: ts.SignatureDeclaration | undefined,
    callArgs: readonly ts.Expression[] | undefined,
    /** First parameter that receives `callArgs[0]` (a bound function's call: after the bound arguments). */
    startParam = 0,
    /** Q2: a constructor call whose constructor is declared in another file (see `ctorRefOf`): the argument edges carry its declaration. */
    ctorRef?: { file: string; pos: number },
  ) => {
    if (!sigDecl) {return;}
    const params = positionalParameters(sigDecl);
    const args = callArgs ?? [];

    // Bound arguments that reach a rest parameter leave it as the receiver of every later argument.
    const restIndex = params.findIndex((p) => p.dotDotDotToken);
    let parameterIndex = restIndex >= 0 ? Math.min(startParam, restIndex) : startParam;
    for (let i = 0; i < args.length && parameterIndex < params.length; i++) {
      const p = params[parameterIndex];
      const a = args[i];
      if (ts.isSpreadElement(a)) {
        // A final spread directly into a rest parameter is an array-to-rest flow.
        if (p.dotDotDotToken && i === args.length - 1) {
          markCtorTarget(addEdge("dataflow", ownerId, targetId, formatSafeDataflowLabel(sf, p, a), `arg#${parameterIndex}`, a), ctorRef);
          break;
        }
        // Only fixed tuples with required elements have unambiguous positions.
        const type = checker.getTypeAtLocation(a.expression);
        if (!checker.isTupleType(type)) {break;}
        const flags = (type as ts.TupleTypeReference).target.elementFlags;
        if (!flags.every((flag) => flag === ts.ElementFlags.Required) ||
            flags.some((_, j) => !params[parameterIndex + j] || params[parameterIndex + j].dotDotDotToken)) {break;}
        for (let j = 0; j < flags.length; j++) {
          const label = formatSafeDataflowLabel(sf, params[parameterIndex + j], a, j);
          markCtorTarget(addEdge("dataflow", ownerId, targetId, label, `arg#${parameterIndex + j}`, a), ctorRef);
        }
        parameterIndex += flags.length;
        continue;
      }
      const label = formatSafeDataflowLabel(sf, p, a);
      markCtorTarget(addEdge("dataflow", ownerId, targetId, label, `arg#${parameterIndex}`, a), ctorRef);
      if (p.dotDotDotToken) {break;}
      parameterIndex++;
    }
  };

  /** `f.apply(thisArg, t)` with a fixed tuple `t` of required elements: element j goes to parameter j. */
  const addApplyTupleDataflow = (ownerId: string, targetId: string, sigDecl: ts.SignatureDeclaration, tuple: ts.Expression) => {
    const type = checker.getTypeAtLocation(tuple);
    if (!checker.isTupleType(type)) {return;}
    const flags = (type as ts.TupleTypeReference).target.elementFlags;
    const params = positionalParameters(sigDecl);
    if (!flags.every((flag) => flag === ts.ElementFlags.Required) || flags.some((_, j) => !params[j] || params[j].dotDotDotToken)) {return;}
    const text = tuple.getText(sf).replace(/\s+/g, " ").trim();
    for (let j = 0; j < flags.length; j++) {
      const p = params[j];
      const pName = p.name.getText(p.getSourceFile()).replace(/\s+/g, " ").trim();
      addEdge("dataflow", ownerId, targetId, `${pName} <- ${text}[${j}]`, `arg#${j}`, tuple);
    }
  };

  type CallTarget = {
    tgtId: string;
    sigDecl: ts.SignatureDeclaration | undefined;
    edgeKind?: GraphEdgeKind;
    label?: string;
    /** Arguments to map to parameters instead of the call's own (call: after thisArg; apply: the array literal). */
    args?: readonly ts.Expression[];
    startParam?: number;
    /** apply with a fixed tuple: elements map to parameters 0.. */
    tupleArg?: ts.Expression;
  };

  /** `x.call` / `x.apply` / `x.bind` declared by the TypeScript lib's Function interfaces (not a user method). */
  const functionPrototypeMethod = (expr: ts.Expression): "call" | "apply" | "bind" | null => {
    if (!ts.isPropertyAccessExpression(expr)) {return null;}
    const name = expr.name.text;
    if (name !== "call" && name !== "apply" && name !== "bind") {return null;}
    const decl = checker.getSymbolAtLocation(expr.name)?.declarations?.[0];
    if (!decl || !isTypeScriptLibFile(decl.getSourceFile().fileName)) {return null;}
    const owner = decl.parent;
    return ts.isInterfaceDeclaration(owner) && ["Function", "CallableFunction", "NewableFunction"].includes(owner.name.text)
      ? name
      : null;
  };

  /** The function node a value expression names (`greet`, `obj.method`), with its signature, or null. */
  const resolveFunctionValue = (expr: ts.Expression): { tgtId: string; sigDecl: ts.SignatureDeclaration } | null => {
    const sym = checker.getSymbolAtLocation(expr) ?? (ts.isPropertyAccessExpression(expr) ? checker.getSymbolAtLocation(expr.name) : undefined);
    const decl = sym ? pickBestDeclaration(sym, checker) : undefined;
    if (!decl) {return null;}
    const fnDecl = externalNodeDeclaration(decl);
    if (!fnDecl || !ts.isFunctionLike(fnDecl)) {return null;}
    const loc = declLocation(fnDecl);
    if (isTypeScriptLibFile(loc.fileName)) {return null;}
    const sigDecl = fnDecl as ts.SignatureDeclaration;
    if (loc.fileName === sf.fileName) {
      const tgtId = resolveLocalNodeIdForDeclaration(decl);
      return tgtId ? { tgtId, sigDecl } : null;
    }
    const sig = checker.getSignatureFromDeclaration(sigDecl);
    const name = ts.getNameOfDeclaration(decl)?.getText() ?? normalizeCalleeName(expr, sf, checker);
    return { tgtId: ensureExternalNode(name, loc, sig ? checker.signatureToString(sig) : undefined), sigDecl };
  };

  /**
   * Calls whose target is not the callee expression itself:
   * - `f.call(thisArg, ...args)`: calls f; args map to f's parameters (thisArg is not a parameter).
   * - `f.apply(thisArg, array)`: calls f; dataflow only for an array literal without spread or a fixed tuple.
   * - `f.bind(...)` itself is not a call of f (it returns a new function): no relation here.
   * - calling a bound function (`const g = f.bind(thisArg, ...bound); g(...)` or `f.bind(...)(...)`):
   *   calls f; the call's arguments start at the parameter after the bound arguments.
   * - `super(...)`: calls the base class (its constructor is not a node), args to the base constructor.
   * Returns undefined when the call is none of these.
   */
  const resolveIndirectCall = (node: ts.CallExpression): CallTarget | null | undefined => {
    const callee = node.expression;
    if (callee.kind === ts.SyntaxKind.SuperKeyword) {
      let cls: ts.Node | undefined = node.parent;
      while (cls && !ts.isClassLike(cls)) {cls = cls.parent;}
      const base = cls && ts.isClassLike(cls)
        ? cls.heritageClauses?.find((h) => h.token === ts.SyntaxKind.ExtendsKeyword)?.types[0]?.expression
        : undefined;
      const baseSym = base ? checker.getSymbolAtLocation(base) : undefined;
      const baseDecl = baseSym ? pickBestDeclaration(baseSym, checker) : undefined;
      if (!baseDecl || !ts.isClassDeclaration(baseDecl)) {return null;}
      const loc = declLocation(baseDecl);
      if (isTypeScriptLibFile(loc.fileName)) {return null;}
      const resolved = checker.getResolvedSignature(node)?.getDeclaration();
      const sigDecl = resolved && (ts.isConstructorDeclaration(resolved) || ts.isConstructSignatureDeclaration(resolved)) ? resolved : undefined;
      const tgtId = loc.fileName === sf.fileName
        ? idByDeclPos.get(loc.pos)
        : ensureExternalNode(baseDecl.name?.text ?? "(base class)", loc);
      return tgtId ? { tgtId, sigDecl } : null;
    }
    const method = functionPrototypeMethod(callee);
    if (method && ts.isPropertyAccessExpression(callee)) {
      if (method === "bind") {return null;}
      const fv = resolveFunctionValue(callee.expression);
      if (!fv) {return null;}
      if (method === "call") {return { ...fv, args: node.arguments.slice(1) };}
      const arr = node.arguments[1];
      if (!arr) {return { ...fv, args: [] };}
      if (ts.isArrayLiteralExpression(arr)) {
        return { ...fv, args: arr.elements.some(ts.isSpreadElement) ? [] : arr.elements };
      }
      return { ...fv, args: [], tupleArg: arr };
    }
    // a bound function: `f.bind(...)(...)` or a const initialized with `f.bind(...)`
    let bindCall: ts.CallExpression | undefined;
    if (ts.isCallExpression(callee)) {
      bindCall = callee;
    } else if (ts.isIdentifier(callee)) {
      const decl = checker.getSymbolAtLocation(callee)?.valueDeclaration;
      if (decl && ts.isVariableDeclaration(decl) && decl.initializer && ts.isCallExpression(decl.initializer) &&
          functionPrototypeMethod(decl.initializer.expression) === "bind") {
        // Only a const is traced; a let/var holding a bound function may be reassigned (indeterminate),
        // so no relation is made (the type checker alone would name the first initializer's target).
        if (!ts.isVariableDeclarationList(decl.parent) || (decl.parent.flags & ts.NodeFlags.Const) === 0) {return null;}
        bindCall = decl.initializer;
      }
    }
    if (bindCall && functionPrototypeMethod(bindCall.expression) === "bind" && ts.isPropertyAccessExpression(bindCall.expression)) {
      const fv = resolveFunctionValue(bindCall.expression.expression);
      if (!fv) {return null;}
      const bound = bindCall.arguments.slice(1);
      // a spread among the bound arguments leaves the positions unknown: the call, but no dataflow
      if (bound.some(ts.isSpreadElement)) {return { ...fv, args: [] };}
      return { ...fv, args: node.arguments, startParam: bound.length };
    }
    return undefined;
  };

  const resolveCallTarget = (node: ts.CallExpression): CallTarget | null => {
    try {
      const indirect = resolveIndirectCall(node);
      if (indirect !== undefined) {return indirect;}

      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        const firstArg = node.arguments[0];
        if (!firstArg || !ts.isStringLiteralLike(firstArg) || !resolveModuleLocation) {
          return null;
        }

        const loc = resolveModuleLocation(firstArg.text, sf.fileName);
        if (!loc || isTypeScriptLibFile(loc.fileName)) {return null;}

        return {
          tgtId: ensureExternalModuleNode(firstArg.text, loc),
          sigDecl: undefined,
        };
      }

      const calleeName = normalizeCalleeName(node.expression, sf, checker);
      const sig = checker.getResolvedSignature(node);
      const declFromSig = sig?.getDeclaration();

      const sym = checker.getSymbolAtLocation(node.expression);
      const declFromSym = sym ? pickBestDeclaration(sym, checker) : undefined;

      // A setter/dispatch bound by a registered state hook is an update even when the hook is typed:
      // the resolved signature then points at the function type in the hook's declaration file
      // (e.g. `[S, (next: S) => void]` or `Dispatch<A>`), not at the binding.
      if (declFromSym && ts.isBindingElement(declFromSym)) {
        const pos = declLocation(declFromSym).pos;
        const hookSourceId = hookSourceIdByDeclPos.get(pos);
        if (hookSourceId && hookUpdaterDeclPos.has(pos)) {
          return {
            tgtId: hookSourceId,
            sigDecl: undefined,
            edgeKind: "updates" as GraphEdgeKind,
            label: calleeName,
          };
        }
      }

      // A property annotated with a function type resolves its signature to the
      // type declaration rather than the initializer used as the graph node.
      // Use the property symbol only for a local, function-valued field; retain
      // the selected signature for argument mapping and overload semantics.
      if (declFromSym && ts.isPropertyDeclaration(declFromSym) &&
          declFromSym.getSourceFile() === sf && declFromSym.initializer &&
          (ts.isArrowFunction(declFromSym.initializer) || ts.isFunctionExpression(declFromSym.initializer))) {
        const targetId = resolveLocalNodeIdForDeclaration(declFromSym);
        if (targetId) {
          return { tgtId: targetId, sigDecl: sig?.getDeclaration() as ts.SignatureDeclaration | undefined };
        }
      }

      const decl = (declFromSig ?? declFromSym) as ts.Declaration | undefined;
      if (!decl) {return null;}

      if (ts.isBindingElement(decl)) {
        const hookSourceId = hookSourceIdByDeclPos.get(declLocation(decl).pos);
        if (hookSourceId) {
          return {
            tgtId: hookSourceId,
            sigDecl: undefined,
            edgeKind: "updates" as GraphEdgeKind,
            label: calleeName,
          };
        }
      }

      const loc = declLocation(decl);
      if (isTypeScriptLibFile(loc.fileName)) {return null;}

      let signature: string | undefined = undefined;
      try {
        const sigDecl = sig?.getDeclaration() as
          | ts.SignatureDeclaration
          | undefined;
        if (sigDecl) {
          const s = checker.getSignatureFromDeclaration(sigDecl);
          signature = s ? checker.signatureToString(s) : undefined;
        }
      } catch {}

      if (loc.fileName === sf.fileName) {
        const tgtId = idByDeclPos.get(loc.pos);
        return tgtId
          ? {
              tgtId,
              sigDecl: sig?.getDeclaration() as
                | ts.SignatureDeclaration
                | undefined,
            }
          : null;
      }

      const extId = ensureExternalNode(calleeName, loc, signature);
      return {
        tgtId: extId,
        sigDecl: sig?.getDeclaration() as ts.SignatureDeclaration | undefined,
      };
    } catch {
      return null;
    }
  };

  const resolveNewTarget = (node: ts.NewExpression) => {
    try {
      const ctorExpr = node.expression;
      const calleeName = `new ${normalizeCtorName(ctorExpr, sf, checker)}`;

      // `new C(...)` where C names a class: the target is the class declaration and the parameters
      // come from the constructor signature the checker selected for this call. With an explicit,
      // inherited or overloaded constructor these are different declarations (the first construct
      // signature is the constructor, possibly of a base class). Anything else (a variable holding a
      // constructor, a constructor type) keeps the generic resolution below.
      const ctorSym = checker.getSymbolAtLocation(ctorExpr);
      const classSym =
        ctorSym && ctorSym.flags & ts.SymbolFlags.Alias
          ? checker.getAliasedSymbol(ctorSym)
          : ctorSym;
      const classDecl = classSym?.declarations?.find(ts.isClassDeclaration);
      if (classDecl) {
        const classLoc = declLocation(classDecl);
        if (isTypeScriptLibFile(classLoc.fileName)) {return null;}
        const resolvedDecl = checker.getResolvedSignature(node)?.getDeclaration();
        const sigDecl =
          resolvedDecl &&
          (ts.isConstructorDeclaration(resolvedDecl) ||
            ts.isConstructSignatureDeclaration(resolvedDecl))
            ? resolvedDecl
            : undefined;
        if (classLoc.fileName === sf.fileName) {
          const tgtId = idByDeclPos.get(classLoc.pos);
          return tgtId ? { tgtId, sigDecl } : null;
        }
        return { tgtId: ensureExternalNode(calleeName, classLoc), sigDecl };
      }

      const t = checker.getTypeAtLocation(ctorExpr);
      const declFromSig = t.getConstructSignatures()[0]?.getDeclaration();

      const sym = checker.getSymbolAtLocation(ctorExpr);
      const declFromSym = sym ? pickBestDeclaration(sym, checker) : undefined;

      const decl = (declFromSig ?? declFromSym) as ts.Declaration | undefined;
      if (!decl) {return null;}

      const loc = declLocation(decl);
      if (isTypeScriptLibFile(loc.fileName)) {return null;}

      let sigDecl: ts.SignatureDeclaration | undefined = undefined;
      try {
        sigDecl = t.getConstructSignatures()[0]?.getDeclaration() as
          | ts.SignatureDeclaration
          | undefined;
      } catch {}

      if (loc.fileName === sf.fileName) {
        const tgtId = idByDeclPos.get(loc.pos);
        return tgtId ? { tgtId, sigDecl } : null;
      }

      const extId = ensureExternalNode(calleeName, loc);
      return { tgtId: extId, sigDecl };
    } catch {
      return null;
    }
  };

  const resolveHookSourceIdForExpression = (
    expr: ts.Expression,
  ): string | null => {
    const rootExpr = ts.isPropertyAccessExpression(expr) ||
      ts.isElementAccessExpression(expr)
      ? expr.expression
      : expr;

    if (ts.isIdentifier(rootExpr)) {
      const symbol = checker.getSymbolAtLocation(rootExpr);
      const decl = symbol ? pickBestDeclaration(symbol, checker) : undefined;
      return resolveLocalNodeIdForDeclaration(decl);
    }

    if (
      ts.isPropertyAccessExpression(rootExpr) ||
      ts.isElementAccessExpression(rootExpr)
    ) {
      return resolveHookSourceIdForExpression(rootExpr.expression);
    }

    return null;
  };

  const isAssignmentOperator = (kind: ts.SyntaxKind) =>
    kind >= ts.SyntaxKind.FirstAssignment &&
    kind <= ts.SyntaxKind.LastAssignment;

  const buildUpdateLabel = (
    expr: ts.Expression,
    suffix: string,
  ) => `${expr.getText(sf).replace(/\s+/g, " ").trim()}${suffix}`;

  // same-file declaration references: class<->class, class->interface, function->function, etc.
  for (const relation of pendingHookReferences) {
    addHookReferenceEdge(
      relation.hookId,
      relation.parentId,
      relation.expr,
      relation.label,
    );
  }

  for (const relation of pendingSyntheticOwnerCalls) {
    addSyntheticOwnerCallEdge(relation.ownerId, relation.expr);
  }

  for (const relation of pendingSyntheticOwnerEdges) {
    addEdge("calls", relation.sourceId, relation.targetId);
  }

  for (const ownerId of ownerDeclById.keys()) {
    addReferenceEdgesForOwner(ownerId);
  }
  // Module top-level code: the file node is the owner (C1-3); nested nodes stop at their boundary.
  addReferenceEdgesForOwner(fileNodeId, sf);
  // Decorator expressions (class, member, parameter): legacy decorators are evaluated where the class
  // is defined, so their references belong to the owner around the class (C1-4 rules 1-3).
  {
    const ownerIdByRoot = new Map<ts.Node, string>([...ownerDeclById].map(([id, root]) => [root, id]));
    const ownerAroundClass = (decorator: ts.Decorator): string => {
      let n: ts.Node = decorator;
      while (n && !ts.isClassLike(n)) {n = n.parent;}
      for (let a: ts.Node | undefined = n?.parent; a; a = a.parent) {
        const id = ownerIdByRoot.get(a);
        if (id) {return id;}
      }
      return fileNodeId;
    };
    const visitDecorators = (node: ts.Node) => {
      if (ts.isDecorator(node)) {
        addReferenceEdgesForOwner(ownerAroundClass(node), node.expression);
      }
      ts.forEachChild(node, visitDecorators);
    };
    visitDecorators(sf);
  }

  // walk bodies with owner tracking
  const classOwnerId = (cls: ts.Node): string | undefined =>
    ts.isClassDeclaration(cls) && cls.name
      ? idByDeclPos.get(declLocation(cls).pos)
      : undefined;

  /**
   * Props of one JSX use site (JP-0 stage 1). Attributes are named properties of the props object,
   * never positional arguments. Spread names are listed only for an object literal; React's `key` is not
   * passed to the component and `ref` depends on the React version. No relation is created here.
   */
  const buildJsxSite = (el: ts.JsxSelfClosingElement | ts.JsxOpeningElement): JsxSite => {
    const clip = (t: string) => {
      const one = t.replace(/\s+/g, " ").trim();
      return one.length <= 80 ? one : `${one.slice(0, 77)}...`;
    };
    // the component's props parameter (function: first parameter; class: this.props)
    const sym = checker.getSymbolAtLocation(el.tagName);
    const decl = sym ? pickBestDeclaration(sym, checker) : undefined;
    const fnDecl = decl ? externalNodeDeclaration(decl) : null;
    let receive: (name: string) => string | null = () => null;
    let propsParameter: string | null = null;
    if (decl && ts.isClassDeclaration(decl)) {
      propsParameter = "this.props";
      receive = (name) => `this.props.${name}`;
    } else if (fnDecl && ts.isFunctionLike(fnDecl) && fnDecl.parameters[0]) {
      const param = fnDecl.parameters[0];
      const paramSf = param.getSourceFile();
      propsParameter = clip(param.name.getText(paramSf));
      if (ts.isIdentifier(param.name)) {
        const base = param.name.text;
        receive = (name) => `${base}.${name}`;
      } else if (ts.isObjectBindingPattern(param.name)) {
        const pattern = param.name;
        receive = (name) => {
          for (const el2 of pattern.elements) {
            if (el2.dotDotDotToken) {continue;}
            const key = el2.propertyName ? el2.propertyName.getText(paramSf) : el2.name.getText(paramSf);
            if (key === name) {return el2.name.getText(paramSf);}
          }
          const rest = pattern.elements.find((x) => x.dotDotDotToken);
          return rest ? `...${rest.name.getText(paramSf)}` : null;
        };
      }
    }
    const props: JsxProp[] = [];
    const spreads: JsxSpreadProp[] = [];
    for (const attr of el.attributes.properties) {
      if (ts.isJsxSpreadAttribute(attr)) {
        const e = attr.expression;
        let names: string[] | null = null;
        if (ts.isObjectLiteralExpression(e) && e.properties.every((p) => (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) && !ts.isComputedPropertyName(p.name))) {
          names = e.properties.map((p) => (p.name as ts.Identifier | ts.StringLiteral).text);
        }
        spreads.push({ expression: clip(e.getText(sf)), names });
        continue;
      }
      const name = attr.name.getText(sf);
      const init = attr.initializer;
      let valueKind: JsxPropValueKind;
      let valueText: string | undefined;
      if (!init) {
        valueKind = "boolean-shorthand";
      } else if (ts.isStringLiteral(init)) {
        valueKind = "string";
        valueText = clip(init.getText(sf));
      } else if (ts.isJsxExpression(init)) {
        if (!init.expression) {continue;}
        const x = init.expression;
        valueKind = ts.isNumericLiteral(x) ? "number"
          : ts.isStringLiteral(x) || ts.isNoSubstitutionTemplateLiteral(x) ? "string"
            : ts.isIdentifier(x) ? "identifier"
              : ts.isJsxElement(x) || ts.isJsxSelfClosingElement(x) || ts.isJsxFragment(x) ? "jsx"
                : "expression";
        valueText = clip(x.getText(sf));
      } else {
        valueKind = "jsx";
        valueText = clip(init.getText(sf));
      }
      const delivered: JsxProp["delivered"] = name === "key" ? "no" : name === "ref" ? "react-version-dependent" : "yes";
      props.push({ name, valueKind, ...(valueText !== undefined ? { valueText } : {}), delivered, receivedAs: delivered === "no" ? null : receive(name) });
    }
    let children: JsxSite["children"] = null;
    if (ts.isJsxOpeningElement(el) && ts.isJsxElement(el.parent)) {
      const count = el.parent.children.filter((c) =>
        ts.isJsxText(c) ? c.text.trim().length > 0 : ts.isJsxExpression(c) ? Boolean(c.expression) : true,
      ).length;
      if (count > 0) {children = { count };}
    }
    const start = sf.getLineAndCharacterOfPosition(el.getStart(sf));
    return { file: sf.fileName, line: start.line + 1, column: start.character + 1, props, spreads, children, propsParameter };
  };

  // Default values of parameters (and of destructured parameters) are evaluated when the callable is
  // invoked, in its own scope, so they belong to that callable, like its body. Only when no argument
  // is given for that parameter; the relation is still a static "may" relation (C1-1).
  const walkParameterValues = (params: readonly ts.ParameterDeclaration[], ownerId: string) => {
    for (const p of params) {
      walk(p.name, ownerId);
      if (p.initializer) {walk(p.initializer, ownerId);}
    }
  };

  const walkDecorators = (node: ts.Node, ownerId: string) => {
    for (const d of (ts.canHaveDecorators(node) ? ts.getDecorators(node) : undefined) ?? []) {
      walk(d.expression, ownerId);
    }
  };

  const walk = (node: ts.Node, ownerId: string) => {
    // owner switches
    if (ts.isFunctionDeclaration(node) && node.name && node.body) {
      const pos = node.getStart(sf, false);
      const id = idByDeclPos.get(pos);
      const nextOwner = id ?? ownerId;
      walkParameterValues(node.parameters, nextOwner);
      walk(node.body, nextOwner);
      return;
    }

    if (
      ts.isMethodDeclaration(node) &&
      node.body &&
      node.name &&
      (ts.isIdentifier(node.name) || ts.isPrivateIdentifier(node.name))
    ) {
      const pos = node.getStart(sf, false);
      const id = idByDeclPos.get(pos);
      const nextOwner = id ?? ownerId;
      // Method and method-parameter decorators are evaluated with the class definition, not in the
      // method body (C1-4): their owner is the owner around the class.
      walkDecorators(node, ownerId);
      for (const p of node.parameters) {walkDecorators(p, ownerId);}
      walkParameterValues(node.parameters, nextOwner);
      walk(node.body, nextOwner);
      return;
    }

    // Q2: a declared constructor is a node (a member of its class, like a method): its body and its parameter defaults belong to it. Instance field initializers still run
    // when an instance is created but are not written in the constructor: their owner stays the class. Parameter decorators: the owner around the class (C1-4).
    if (ts.isConstructorDeclaration(node) && node.body) {
      const classId = classOwnerId(node.parent);
      const ctorId = idByDeclPos.get(node.getStart(sf, false));
      const nextOwner = ctorId ?? classId ?? ownerId;
      for (const p of node.parameters) {walkDecorators(p, ownerId);}
      walkParameterValues(node.parameters, nextOwner);
      walk(node.body, nextOwner);
      return;
    }

    if (
      ts.isPropertyDeclaration(node) &&
      node.initializer &&
      !ts.isArrowFunction(node.initializer) &&
      !ts.isFunctionExpression(node.initializer) &&
      !node.modifiers?.some((m) => m.kind === ts.SyntaxKind.StaticKeyword)
    ) {
      const classId = classOwnerId(node.parent);
      const initializer = node.initializer;
      ts.forEachChild(node, (child) =>
        walk(child, child === initializer ? (classId ?? ownerId) : ownerId),
      );
      return;
    }

    // owner switches for const foo = () => {} / function() {} and class field initializers
    if (
      (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) &&
      node.body
    ) {
      const pos = node.getStart(sf, false);
      const id = idByDeclPos.get(pos);
      const nextOwner = id ?? ownerId;
      walkParameterValues(node.parameters, nextOwner);

      // ArrowFunction body can be an expression or a block
      if (ts.isBlock(node.body)) {
        walk(node.body, nextOwner);
      } else {
        walk(node.body, nextOwner);
      }
      return;
    }

    // edges
    if (ts.isCallExpression(node)) {
      const r = resolveCallTarget(node);
      if (r) {
        // Q2: `super(...)` runs the base class's declared constructor when it is a node
        const isSuper = node.expression.kind === ts.SyntaxKind.SuperKeyword;
        const callTarget = isSuper ? (ctorNodeIdOf(r.sigDecl) ?? r.tgtId) : r.tgtId;
        const superRef = isSuper ? ctorRefOf(r.sigDecl) : undefined;
        markCtorTarget(addEdge(r.edgeKind ?? "calls", ownerId, callTarget, r.label, undefined, calleeNode(node.expression)), superRef);
        if ((r.edgeKind ?? "calls") === "calls") {
          addDataflowEdgesFromSignature(
            ownerId,
            callTarget,
            r.sigDecl,
            r.args ?? node.arguments,
            r.startParam ?? 0,
            superRef,
          );
          if (r.tupleArg && r.sigDecl) {addApplyTupleDataflow(ownerId, r.tgtId, r.sigDecl, r.tupleArg);}
        }
      }
    }

    if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
      const r = resolveJsxTarget(node);
      if (r) {
        // One calls edge per (owner, component); each use site keeps its own props (JP-0 stage 1).
        const edge = addEdge("calls", ownerId, r.tgtId, "jsx");
        try {
          (edge.jsx ??= { sites: [] }).sites.push(buildJsxSite(node));
        } catch {
          // props metadata is optional; the relation stays
        }
      }
    }

    if (ts.isNewExpression(node)) {
      const r = resolveNewTarget(node);
      if (r) {
        addEdge("constructs", ownerId, r.tgtId, undefined, undefined, calleeNode(node.expression));
        // Q2: the arguments go to the constructor that declares the parameters (the class itself when it declares none)
        addDataflowEdgesFromSignature(
          ownerId,
          ctorNodeIdOf(r.sigDecl) ?? r.tgtId,
          r.sigDecl,
          node.arguments,
          0,
          ctorRefOf(r.sigDecl),
        );
      }
    }

    if (
      ts.isBinaryExpression(node) &&
      isAssignmentOperator(node.operatorToken.kind)
    ) {
      const hookSourceId = resolveHookSourceIdForExpression(node.left);
      if (hookSourceId) {
        addEdge(
          "updates",
          ownerId,
          hookSourceId,
          buildUpdateLabel(
            node.left,
            ` ${ts.tokenToString(node.operatorToken.kind) ?? "="}`,
          ),
        );
      }
    }

    if (
      ts.isPrefixUnaryExpression(node) &&
      (node.operator === ts.SyntaxKind.PlusPlusToken ||
        node.operator === ts.SyntaxKind.MinusMinusToken)
    ) {
      const hookSourceId = resolveHookSourceIdForExpression(node.operand);
      if (hookSourceId) {
        addEdge(
          "updates",
          ownerId,
          hookSourceId,
          buildUpdateLabel(node.operand, ts.tokenToString(node.operator) ?? "++"),
        );
      }
    }

    if (
      ts.isPostfixUnaryExpression(node) &&
      (node.operator === ts.SyntaxKind.PlusPlusToken ||
        node.operator === ts.SyntaxKind.MinusMinusToken)
    ) {
      const hookSourceId = resolveHookSourceIdForExpression(node.operand);
      if (hookSourceId) {
        addEdge(
          "updates",
          ownerId,
          hookSourceId,
          buildUpdateLabel(node.operand, ts.tokenToString(node.operator) ?? "++"),
        );
      }
    }

    ts.forEachChild(node, (c) => walk(c, ownerId));
  };

  walk(sf, fileNodeId);

  // References to nodes declared in other files. Resolved after calls/constructs so that an external
  // node already created by a call keeps its name; otherwise it is named after its declaration.
  for (const { ownerId, decl, target, context } of pendingExternalReferences) {
    try {
      const declName = ts.getNameOfDeclaration(decl)?.getText() ?? "(anonymous)";
      const owner = ts.isMethodDeclaration(decl) && ts.isClassLike(decl.parent) && decl.parent.name
        ? `${decl.parent.name.text}.`
        : "";
      let signature: string | undefined;
      if (ts.isFunctionLike(target)) {
        const sig = checker.getSignatureFromDeclaration(target as ts.SignatureDeclaration);
        signature = sig ? checker.signatureToString(sig) : undefined;
      }
      const targetId = ensureExternalNode(`${owner}${declName}`, declLocation(target), signature);
      if (targetId !== ownerId) {addReference(ownerId, targetId, context);}
    } catch {
      // ignore lookup failures
    }
  }

  finalizeSites();
  return { graph: { nodes, edges, ...(fileValueUses.size ? { fileValueUses: [...fileValueUses.values()] } : {}) }, trace };
}

/** calls: normalize + resolve declaration location (cross-file enabled by Program) */
function extractCallsResolved(
  sf: ts.SourceFile,
  checker: ts.TypeChecker,
  resolveModuleLocation?: (moduleText: string, containingFile: string) => FileTargetLocation | null,
): Array<AnalysisCallV2> {
  type Key = string;
  const map = new Map<Key, AnalysisCallV2 & { _declPos: number | null }>();

  const bump = (item: AnalysisCallV2 & { declPos: number | null }) => {
    const key = `${item.calleeName}@@${item.declFile ?? "null"}@@${item.declPos ?? "null"}`;
    const prev = map.get(key);
    if (prev) {
      prev.count += 1;
      return;
    }
    map.set(key, {
      calleeName: item.calleeName,
      count: 1,
      declFile: item.declFile,
      declRange: item.declRange,
      isExternal: item.isExternal,
      _declPos: item.declPos,
    });
  };

  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      const resolved = resolveCallToDeclaration(
        node,
        sf,
        checker,
        resolveModuleLocation,
      );
      if (resolved) {bump(resolved);}
    } else if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
      const resolved = resolveJsxTagToDeclaration(node.tagName, sf, checker);
      if (resolved) {bump(resolved);}
    } else if (ts.isNewExpression(node)) {
      const resolved = resolveNewToDeclaration(node, sf, checker);
      if (resolved) {bump(resolved);}
    }
    ts.forEachChild(node, visit);
  };

  visit(sf);

  return [...map.values()]
    .map(({ _declPos, ...rest }) => rest)
    .sort((a, b) => b.count - a.count)
    .slice(0, 60);
}

function resolveCallToDeclaration(
  call: ts.CallExpression,
  sf: ts.SourceFile,
  checker: ts.TypeChecker,
  resolveModuleLocation?: (moduleText: string, containingFile: string) => FileTargetLocation | null,
): (AnalysisCallV2 & { declPos: number | null }) | null {
  if (call.expression.kind === ts.SyntaxKind.ImportKeyword) {
    const firstArg = call.arguments[0];
    const moduleText =
      firstArg && ts.isStringLiteralLike(firstArg) ? firstArg.text : null;
    const moduleLocation =
      moduleText && resolveModuleLocation
        ? resolveModuleLocation(moduleText, sf.fileName)
        : null;

    return {
      calleeName: moduleText ? `import("${moduleText}")` : "import",
      count: 1,
      declFile: moduleLocation?.fileName ?? null,
      declRange: moduleLocation?.range ?? null,
      isExternal: moduleLocation ? isExternalFile(moduleLocation.fileName) : false,
      declPos: moduleLocation?.pos ?? null,
    };
  }

  const calleeName = normalizeCalleeName(call.expression, sf, checker);

  const sig = checker.getResolvedSignature(call);
  const declFromSig = sig?.getDeclaration();

  const sym = checker.getSymbolAtLocation(call.expression);
  const declFromSym = sym ? pickBestDeclaration(sym, checker) : undefined;

  const decl = declFromSig ?? declFromSym ?? null;
  const loc = decl ? declLocation(decl) : null;
  if (loc && isTypeScriptLibFile(loc.fileName)) {return null;}

  const isExternal = loc ? isExternalFile(loc.fileName) : false;

  return {
    calleeName,
    count: 1,
    declFile: loc ? loc.fileName : null,
    declRange: loc ? loc.range : null,
    isExternal,
    declPos: loc ? loc.pos : null,
  };
}

function resolveNewToDeclaration(
  node: ts.NewExpression,
  sf: ts.SourceFile,
  checker: ts.TypeChecker,
): (AnalysisCallV2 & { declPos: number | null }) | null {
  const ctorExpr = node.expression;
  const calleeName = `new ${normalizeCtorName(ctorExpr, sf, checker)}`;

  const t = checker.getTypeAtLocation(ctorExpr);
  const constructSigs = t.getConstructSignatures();
  const declFromSig = constructSigs[0]?.getDeclaration();

  const sym = checker.getSymbolAtLocation(ctorExpr);
  const declFromSym = sym ? pickBestDeclaration(sym, checker) : undefined;

  const decl = declFromSig ?? declFromSym ?? null;
  const loc = decl ? declLocation(decl) : null;
  if (loc && isTypeScriptLibFile(loc.fileName)) {return null;}

  const isExternal = loc ? isExternalFile(loc.fileName) : false;

  return {
    calleeName,
    count: 1,
    declFile: loc ? loc.fileName : null,
    declRange: loc ? loc.range : null,
    isExternal,
    declPos: loc ? loc.pos : null,
  };
}

function isIntrinsicJsxTagName(tagName: ts.JsxTagNameExpression): boolean {
  return ts.isIdentifier(tagName) && /^[a-z]/.test(tagName.text);
}

function normalizeJsxTagName(
  tagName: ts.JsxTagNameExpression,
  sf: ts.SourceFile,
  checker: ts.TypeChecker,
): string {
  if (ts.isIdentifier(tagName)) {
    return tagName.text;
  }
  if (ts.isPropertyAccessExpression(tagName)) {
    return normalizeCalleeName(tagName, sf, checker);
  }
  return tagName.getText(sf);
}

function resolveJsxTagToDeclaration(
  tagName: ts.JsxTagNameExpression,
  sf: ts.SourceFile,
  checker: ts.TypeChecker,
): (AnalysisCallV2 & { declPos: number | null }) | null {
  if (isIntrinsicJsxTagName(tagName)) {
    return null;
  }

  const calleeName = normalizeJsxTagName(tagName, sf, checker);
  const sym = checker.getSymbolAtLocation(tagName);
  const decl = sym ? pickBestDeclaration(sym, checker) : undefined;
  if (!decl) {
    return null;
  }

  const loc = declLocation(decl);
  if (isTypeScriptLibFile(loc.fileName)) {
    return null;
  }

  return {
    calleeName,
    count: 1,
    declFile: loc.fileName,
    declRange: loc.range,
    isExternal: isExternalFile(loc.fileName),
    declPos: loc.pos,
  };
}

function normalizeCalleeName(
  expr: ts.Expression,
  sf: ts.SourceFile,
  checker: ts.TypeChecker,
): string {
  if (ts.isIdentifier(expr)) {return expr.text;}

  if (ts.isPropertyAccessExpression(expr)) {
    const method = expr.name.text;
    const recv = expr.expression;

    const t = checker.getTypeAtLocation(recv);
    const recvTypeName = friendlyTypeName(t, checker);

    return recvTypeName
      ? `${recvTypeName}.${method}`
      : `${recv.getText(sf)}.${method}`;
  }

  if (ts.isElementAccessExpression(expr)) {
    return `${expr.expression.getText(sf)}[...]`;
  }

  if (ts.isParenthesizedExpression(expr)) {
    return normalizeCalleeName(expr.expression, sf, checker);
  }

  return expr.getText(sf);
}

function normalizeCtorName(
  expr: ts.Expression,
  sf: ts.SourceFile,
  checker: ts.TypeChecker,
): string {
  if (ts.isIdentifier(expr)) {return expr.text;}
  if (ts.isPropertyAccessExpression(expr)) {
    const t = checker.getTypeAtLocation(expr);
    const name = friendlyTypeName(t, checker);
    return name || expr.getText(sf);
  }
  return expr.getText(sf);
}

function friendlyTypeName(type: ts.Type, checker: ts.TypeChecker): string {
  const normalizeModuleName = (raw: string) => {
    const importTypeMatch = raw.match(/^typeof import\("(.+)"\)$/);
    if (importTypeMatch?.[1]) {
      return path.basename(importTypeMatch[1]).replace(/\.[^.]+$/, "");
    }
    const quotedPathMatch = raw.match(/^"(.+)"$/);
    if (quotedPathMatch?.[1]) {
      return path.basename(quotedPathMatch[1]).replace(/\.[^.]+$/, "");
    }
    return raw;
  };

  const sym = type.getSymbol();
  if (sym) {
    const aliased =
      sym.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(sym) : sym;
    const name = aliased.getName();
    if (name && name !== "__type") {return normalizeModuleName(name);}
  }
  return normalizeModuleName(checker.typeToString(type));
}

function pickBestDeclaration(
  sym: ts.Symbol,
  checker: ts.TypeChecker,
): ts.Declaration | undefined {
  const s =
    sym.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(sym) : sym;
  const decls = s.getDeclarations();
  if (!decls || decls.length === 0) {return undefined;}

  // implementation preferred
  const impl = decls.find(
    (d) =>
      ts.isMethodDeclaration(d) ||
      ts.isFunctionDeclaration(d) ||
      ts.isFunctionExpression(d) ||
      ts.isArrowFunction(d) ||
      ts.isClassDeclaration(d) ||
      (ts.isVariableDeclaration(d) &&
        Boolean(
          d.initializer &&
            (ts.isArrowFunction(d.initializer) ||
              ts.isFunctionExpression(d.initializer)),
        )) ||
      (ts.isPropertyDeclaration(d) &&
        Boolean(
          d.initializer &&
            (ts.isArrowFunction(d.initializer) ||
              ts.isFunctionExpression(d.initializer)),
        )) ||
      (ts.isPropertyAssignment(d) &&
        (ts.isArrowFunction(d.initializer) ||
          ts.isFunctionExpression(d.initializer))) ||
      ts.isInterfaceDeclaration(d),
  );

  return impl ?? decls[0];
}

function declLocation(decl: ts.Declaration): {
  fileName: string;
  pos: number;
  range: {
    start: { line: number; character: number };
    end: { line: number; character: number };
  };
} {
  const sf = decl.getSourceFile();
  const start = decl.getStart(sf, false);
  const end = decl.getEnd();

  const s = sf.getLineAndCharacterOfPosition(start);
  const e = sf.getLineAndCharacterOfPosition(end);

  return {
    fileName: sf.fileName,
    pos: start,
    range: {
      start: { line: s.line, character: s.character },
      end: { line: e.line, character: e.character },
    },
  };
}

function isExternalFile(fileName: string): boolean {
  const norm = fileName.replace(/\\/g, "/");
  return norm.includes("/node_modules/") || norm.includes("/typescript/lib/");
}

function isTypeScriptLibFile(fileName: string): boolean {
  const norm = fileName.replace(/\\/g, "/");
  return norm.includes("/typescript/lib/");
}
export function analyzeWorkspaceWithTypes(args: {
  code: string; // active editor text
  fileName: string; // active file absolute path
  languageId: string;
  workspaceRoot: string; // vscode.workspace.workspaceFolders[0].uri.fsPath
  tsconfigPath?: string; // workspaceRoot/tsconfig.json (있으면)
}) {
  // 1) tsconfig가 있으면 읽어서 rootNames + options 생성
  // 2) CompilerHost는 기본 host 사용 + active file만 in-memory로 override
  // 3) createProgram(rootNames, options, host)
  // 4) checker로 calls/graph 생성 (지금 로직 재사용)
}
