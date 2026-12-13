// PRL-01A: run production host classes against a fake `vscode` module and a gated analyzer.
// Synthetic state transitions only: no VS Code, DAP adapter, webview or analyzer is started.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const checkout = fileURLToPath(new URL("../..", import.meta.url));

export function deferred() {
  let resolve, reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

/** Drain already-resolved continuations. Ordering is controlled by gates, never by elapsed time. */
export async function settle() {
  for (let i = 0; i < 5; i += 1) await new Promise((r) => setImmediate(r));
}

function emitter() {
  const listeners = new Set();
  const on = (listener) => { listeners.add(listener); return { dispose: () => listeners.delete(listener) }; };
  on.rejections = [];
  on.fire = (value) => {
    for (const listener of [...listeners]) listener(value)?.catch?.((error) => on.rejections.push(error));
  };
  on.size = () => listeners.size;
  return on;
}

export function fakeVscode() {
  const events = {
    startSession: emitter(), terminateSession: emitter(), activeSession: emitter(), stackItem: emitter(),
    activeEditor: emitter(), selection: emitter(), config: emitter(), textChange: emitter(), save: emitter(),
    create: emitter(), delete: emitter(), rename: emitter(), };
  const log = { posted: [], shown: [], added: [], removed: [], throwsAfterDispose: [] };
  const trackers = [];
  class Position { constructor(line, character) { this.line = line; this.character = character; } }
  class Range { constructor(start, end) { this.start = start; this.end = end; } }
  class Location { constructor(uri, at) { this.uri = uri; this.range = new Range(at, at); } }
  class SourceBreakpoint {
    constructor(location, enabled = true, condition, hitCondition, logMessage) {
      Object.assign(this, { location, enabled, condition, hitCondition, logMessage });
    }
  }
  const Uri = { file: (p) => ({ fsPath: p, toString: () => `file:${p}` }), joinPath: (_base, ...parts) => Uri.file(parts.join("/")) };
  const panels = [];
  // One object per createWebviewPanel call, so a closed panel cannot post into its successor.
  const makePanel = () => {
    const messages = emitter();
    const disposal = emitter();
    const panel = { viewColumn: 2, disposed: false, posted: [], reveal() {}, messages, onDidDispose: disposal };
    panel.webview = {
      options: {}, html: "",
      onDidReceiveMessage: (listener) => messages(listener),
      postMessage(message) {
        if (panel.disposed) {
          log.throwsAfterDispose.push(message.type);
          throw new Error("Webview is disposed");
        }
        panel.posted.push(message);
        log.posted.push(message);
        return Promise.resolve(true);
      },
    };
    panel.dispose = () => { if (!panel.disposed) { panel.disposed = true; disposal.fire(); } };
    panels.push(panel);
    return panel;
  };
  const watcher = () => ({ onDidChange: emitter(), onDidCreate: emitter(), onDidDelete: emitter(), dispose() {} });
  const sources = new Map();
  const vscode = {
    Position, Range, Location, SourceBreakpoint, Uri,
    RelativePattern: class {},
    ViewColumn: { Beside: -2 },
    Selection: class { constructor(start, end) { this.start = start; this.end = end; } },
    TextEditorRevealType: { InCenter: 2 },
    OverviewRulerLane: { Right: 4 },
    DecorationRangeBehavior: { ClosedClosed: 1 },
    window: {
      activeTextEditor: undefined, visibleTextEditors: [],
      createWebviewPanel: () => makePanel(),
      createTextEditorDecorationType: () => ({ dispose() {} }),
      onDidChangeActiveTextEditor: events.activeEditor,
      onDidChangeTextEditorSelection: events.selection,
      showTextDocument: async (document) => { log.shown.push(document.fileName); return editor(document.fileName); },
    },
    workspace: {
      workspaceFolders: [{ uri: Uri.file("/ws") }],
      textDocuments: [],
      getConfiguration: () => ({ get: (_key, fallback) => fallback, update: async () => {} }),
      onDidChangeConfiguration: events.config,
      onDidChangeTextDocument: events.textChange,
      onDidSaveTextDocument: events.save,
      onDidCreateFiles: events.create,
      onDidDeleteFiles: events.delete,
      onDidRenameFiles: events.rename,
      createFileSystemWatcher: watcher,
      findFiles: async () => [Uri.file("/ws/a.ts"), Uri.file("/ws/b.ts")],
      asRelativePath: (p) => p,
      openTextDocument: async (uri) => document(uri.fsPath),
      fs: { readFile: async (uri) => new TextEncoder().encode(sources.get(uri.fsPath) ?? "export {};") },
    },
    debug: {
      activeDebugSession: undefined, activeStackItem: undefined, breakpoints: [],
      addBreakpoints(list) { log.added.push(...list); this.breakpoints.push(...list); },
      removeBreakpoints(list) { log.removed.push(...list); this.breakpoints = this.breakpoints.filter((b) => !list.includes(b)); },
      onDidStartDebugSession: events.startSession,
      onDidTerminateDebugSession: events.terminateSession,
      onDidChangeActiveDebugSession: events.activeSession,
      onDidChangeActiveStackItem: events.stackItem,
      registerDebugAdapterTrackerFactory: (_type, factory) => { trackers.push(factory); return { dispose() {} }; },
    },
    extensions: { getExtension: () => undefined },
  };
  function document(fileName) {
    return {
      fileName, languageId: "typescript", isUntitled: false, isDirty: false,
      uri: Uri.file(fileName), getText: () => sources.get(fileName) ?? "export {};",
    };
  }
  function editor(fileName) {
    return { document: document(fileName), viewColumn: 1, selection: { start: new Position(0, 0), end: new Position(0, 0) } };
  }
  return { vscode, events, log, trackers, sources, editor, panels };
}

const analyzerStub = `
  export class AnalysisCancelledError extends Error {}
  export function throwIfAnalysisCancelled(isCancelled) { if (isCancelled?.()) throw new AnalysisCancelledError(); }
  export const analyzeWorkspaceDepth = (args) => globalThis.__prlAnalyze(args);
  export const guessLanguageId = () => "typescript";
  export const normalizeComparablePath = (p) => p.split("\\\\").join("/").toLowerCase();
  export const pruneGraphToFile = (graph) => graph;
  export const clearAnalyzerCaches = () => {};
  export const invalidateAnalyzerFileCaches = () => {};
`;

const stubs = {
  name: "prl-stubs",
  setup(build) {
    build.onResolve({ filter: /^\.\.\/analyzer$/ }, () => ({ path: "analyzer", namespace: "stub" }));
    build.onResolve({ filter: /webview\/html$/ }, () => ({ path: "html", namespace: "stub" }));
    build.onLoad({ filter: /.*/, namespace: "stub" }, (args) => ({
      contents: args.path === "html" ? "export const getWebviewHtml = () => '';" : analyzerStub,
    }));
  },
};

let compiled;
async function compile() {
  if (compiled) return compiled;
  const { build } = require("esbuild");
  const { outputFiles } = await build({
    absWorkingDir: checkout,
    stdin: {
      contents: `
        export { CodeGraphPanel } from "./src/panel/CodeGraphPanel";
        export { RuntimeDebugBridge } from "./src/panel/runtimeDebug";
        export { RuntimeObservationLifecycle } from "./src/runtime/runtimeObservationLifecycle";
      `,
      resolveDir: checkout,
    },
    bundle: true, format: "cjs", platform: "node", external: ["vscode", "typescript"], plugins: [stubs], write: false,
  });
  compiled = outputFiles[0].text;
  return compiled;
}

/** A fresh module instance (static panel registry included) bound to a fresh fake host. */
export async function load() {
  const host = fakeVscode();
  const code = await compile();
  const module = { exports: {} };
  const scoped = (id) => (id === "vscode" ? host.vscode : require(id));
  new Function("require", "module", "exports", code)(scoped, module, module.exports);
  return { ...host, ...module.exports };
}

/** Panel wired to an analyzer whose every call stays pending until the test releases it. */
export async function openPanel(host) {
  const calls = [];
  globalThis.__prlAnalyze = (args) => {
    const gate = deferred();
    calls.push({ args, gate, finish: (tag = args.fileName) => gate.resolve(analysis(tag)) });
    return gate.promise;
  };
  host.vscode.window.activeTextEditor = host.editor("/ws/a.ts");
  host.CodeGraphPanel.open({ extensionPath: "/ext", extensionUri: {}, subscriptions: [], workspaceState: { get: () => false, update: async () => {} } });
  await settle();
  const panel = host.panels.at(-1);
  const send = async (message) => {
    panel.messages.fire(message);
    await settle();
  };
  const results = () => host.log.posted.filter((m) => m.type === "analysisResult");
  const states = (requestId) => host.log.posted.filter((m) => m.type === "analysisLifecycle" && m.requestId === requestId).map((m) => m.state);
  return { calls, send, results, states, panel };
}

function analysis(tag) {
  return { imports: [], exports: [], calls: [], diagnostics: [], meta: {}, trace: [], graph: { nodes: [{ id: tag, kind: "file", name: tag, file: tag, range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } } }], edges: [] } };
}
