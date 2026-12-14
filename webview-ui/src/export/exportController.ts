// P24-B3/B8: the export workflow. Everything it needs is captured once, synchronously, at the start (one consistent view of the
// analysis and display state); the awaits that follow never read live state again except to detect that the graph changed.
import { PortableIds, findLocalPaths } from "../../../src/shared/exportPortable";
import { buildExportSnapshot, graphDataJson, type ExportInput, type ProvenanceFacts } from "../../../src/shared/exportSnapshot";
import { buildReportHtml } from "../../../src/shared/exportReport";
import type { SnapshotExporter, SnapshotResult } from "../lib/snapshotTypes";

export type ExportOutput = "snapshot" | "report" | "data";
export type ExportFormat = "svg" | "jpg" | "html" | "json";
export type ExportRequest = { output: ExportOutput; format: ExportFormat; includeProvenance: boolean };
export type ExportPhase = "idle" | "provenance" | "picture" | "building" | "saving" | "done" | "error";

/** Everything read from live state, as of the moment the export starts. */
export type ExportContext = Omit<ExportInput, "exportedAt" | "provenance" | "options" | "display" | "ids" | "title"> & {
  observationReportReason?: string;
  baseName: string;
  /** current graph revision, to detect a regeneration while the export is running */
  currentRevision: () => string;
  /** P24-B9: a key over everything the export reads from the app (mode, level setting, filter, search, selection/focus, analysis endpoints and
   *  results, runtime session/observation, architecture settings, theme). Compared at the end; a change means the picture and the
   *  analysis would come from different moments, so nothing is saved. */
  stateKey: () => string;
  exporter: SnapshotExporter | null;
};
export type ExportHost = {
  requestProvenance: (files: string[], analysisAt: number) => Promise<ProvenanceFacts | null>;
  saveText: (fileName: string, text: string, mime: string, title: string, label: string, filters: Record<string, string[]>) => void;
  saveDataUrl: (fileName: string, dataUrl: string, title: string, label: string, filters: Record<string, string[]>) => void;
  progress: (phase: ExportPhase, message: string) => void;
  /** P24-C: told when the output differs from what the user chose (silent engine fallback). */
  notice?: (text: string) => void;
};

export class ExportAborted extends Error {}
const dataUrlToText = (u: string) => decodeURIComponent(u.split(",", 2)[1] ?? "");
const textToDataUrl = (text: string) => `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(text)))}`;

function gate(label: string, text: string) {
  const hits = findLocalPaths(text, 3);
  if (hits.length) throw new Error(`Export blocked: ${label} still contains an absolute local path (${hits.length}+ match). Nothing was saved.`);
}

/** P24-C: per-phase wall-clock marks (ms since the request), published to window.__cogicExportTimings so a harness can separate engine time from dialog time. */
type Marks = { at: (phase: string) => void };
export async function runExport(ctx: ExportContext, req: ExportRequest, host: ExportHost, isCancelled: () => boolean): Promise<void> {
  const t0 = performance.now(); const phases: Record<string, number> = {};
  const m: Marks = { at: (phase) => { phases[phase] = Math.round((performance.now() - t0) * 10) / 10; } };
  let outcome = "saved";
  try { await runExportInner(ctx, req, host, isCancelled, m); } catch (e) { outcome = e instanceof ExportAborted ? "aborted" : "failed"; throw e; }
  finally {
    const w = (typeof window !== "undefined" ? window : undefined) as (Window & { __cogicExportTimings?: unknown[] }) | undefined;
    if (w) { (w.__cogicExportTimings ??= []).push({ output: req.output, format: req.format ?? null, outcome, phases, nodes: ctx.graph.nodes.length, edges: ctx.graph.edges.length }); if (w.__cogicExportTimings.length > 50) w.__cogicExportTimings.shift(); }
  }
}

async function runExportInner(ctx: ExportContext, req: ExportRequest, host: ExportHost, isCancelled: () => boolean, m: Marks): Promise<void> {
  const rev = ctx.identity.graphRevision;
  const stamp = new Date().toISOString();
  const fileStamp = stamp.replace(/[:.]/g, "-");
  const key0 = ctx.stateKey();
  const stale = () => { if (ctx.currentRevision() !== rev) throw new ExportAborted("The graph was regenerated while exporting; nothing was saved. Try again."); };
  const cancelled = () => { if (isCancelled()) throw new ExportAborted("Export cancelled."); };

  const exporter = ctx.exporter;
  // One id mapping for the picture, the report and the data. It is fixed before anything is drawn, from the roots the app knows;
  // files under any other workspace folder get the deterministic, collision-free `external/<hash>/<name>` form (never a local path).
  const roots = [...ctx.roots];
  const ids = new PortableIds(roots.map((path) => ({ path })));
  ids.assign([...ctx.graph.nodes.map((n) => n.id), ...ctx.graph.edges.map((e) => e.id)]);
  m.at("idMapping");
  const title = `Cogic ${req.output === "report" ? "analysis report" : "graph"} — ${ctx.baseName}`;
  // 1. One read-only presentation read, immediately: displayed model, geometry, group expansion, level. Everything below is checked against it.
  // A view that is still moving (a layout transition, node measurement) is not a consistent starting point: wait until two reads agree.
  let pres = exporter ? await exporter({ format: "presentation" }) : null;
  for (let i = 0; exporter && pres && i < 25; i++) {
    await new Promise((r) => setTimeout(r, 120));
    const again = await exporter({ format: "presentation" });
    const same = again.view.key === pres.view.key;
    pres = again;
    if (same) break;
    if (i === 24) throw new ExportAborted("The graph kept changing for 3 s; export was not started. Try again when it is still.");
  }
  cancelled(); stale(); m.at("presentation");
  const view = pres ? { ...ctx.view, collapsedFiles: pres.view.collapsedFiles, collapsedFolders: pres.view.collapsedFolders, semanticLevel: pres.view.semanticLevel ?? ctx.view.semanticLevel } : ctx.view;
  // 2. The picture (when one is wanted) is taken next, before any other await: it is the part most sensitive to the view moving.
  let pic: SnapshotResult | null = null;
  const picture = req.output === "report" || req.output === "snapshot";
  if (picture) {
    if (!exporter) throw new Error("Graph canvas is not ready");
    host.progress("picture", req.format === "jpg" ? "Rendering the graph…" : "Drawing the graph…");
    pic = await exporter(req.format === "jpg" ? { format: "jpg" } : { format: "svg", idOf: (id) => ids.id(id), title });
    cancelled(); stale(); m.at("picture");
  }
  // 3. Git facts afterwards (asynchronous, host side), then one consistency check against what was read in 1.
  let provenance: ProvenanceFacts | null = null;
  const wantsProvenance = req.includeProvenance && req.format !== "jpg";
  if (wantsProvenance) {
    host.progress("provenance", "Reading Git state (local only)…");
    const files = [...new Set(ctx.graph.nodes.filter((n) => n.file && n.kind !== "external").map((n) => n.file))];
    provenance = await host.requestProvenance(files, ctx.identity.analysisAt);
    cancelled(); stale(); m.at("git");
  }
  // The check names what moved, so an abort is explainable (and a spurious one is visible).
  const changed = (a: string, b: string) => { let k = 0; while (k < a.length && a[k] === b[k]) k++; return `…${a.slice(Math.max(0, k - 20), k + 30)} → ${b.slice(Math.max(0, k - 20), k + 30)}`; };
  // P24-C: everything serialised below is already fixed by value (context, id mapping, picture text, display model, provenance). A later
  // navigation or regeneration therefore cannot mix moments, so it does not cancel the export after this check.
  const keyNow = ctx.stateKey();
  if (keyNow !== key0) throw new ExportAborted(`The view changed while exporting (app state: ${changed(key0, keyNow)}); nothing was saved. Try again.`);
  if (exporter && pres) {
    const end = await exporter({ format: "presentation" });
    if (end.view.key !== pres.view.key) throw new ExportAborted(`The view changed while exporting (canvas state: ${changed(pres.view.key, end.view.key)}); nothing was saved. Try again.`);
  }
  m.at("consistencyCheck");
  const input = (display: SnapshotResult["display"], title: string): ExportInput => ({ ...ctx, view, roots, exportedAt: stamp, provenance, display, ids, title, options: { includeProvenance: wantsProvenance } });

  if (req.output === "data") {
    host.progress("building", "Building Graph Data…");
    await new Promise((r) => setTimeout(r, 0));
    const text = graphDataJson(buildExportSnapshot(input(pres?.display ?? null, title)));
    gate("Graph Data", text);
    m.at("serialisedAndGated");
    host.progress("saving", "Waiting for the save dialog…");
    host.saveText(`${ctx.baseName}.graph.${fileStamp}.json`, text, "application/json;charset=utf-8", "Save Cogic Graph Data", "Save Graph Data", { "JSON Files": ["json"] });
    return;
  }
  if (!pic) throw new Error("Graph canvas is not ready");
  if (req.output === "snapshot" && req.format === "jpg") {
    m.at("serialisedAndGated");
    host.progress("saving", "Waiting for the save dialog…");
    host.saveDataUrl(`${ctx.baseName}.snapshot.${fileStamp}.jpg`, pic.data, "Save Cogic Graph Snapshot", "Save JPG", { "JPEG Images": ["jpg", "jpeg"] });
    return;
  }
  host.progress("building", "Preparing the file…");
  await new Promise((r) => setTimeout(r, 0));
  const vector = pic.engine === "webgl-vector";
  // A DOM-rendered SVG carries raw ids and class data: map every absolute path in it with the same mapping, then check.
  const svgText = vector ? pic.data : ids.text(dataUrlToText(pic.data));
  if (!(pic.engine === "webgl-vector") && ctx.renderer === "webgl") host.notice?.(`${pic.notes.join(" ")} The picture was drawn by the DOM exporter instead of the vector exporter: it can be larger, may use embedded HTML (foreignObject) that some viewers do not render, and the report picture has no node selection.`);
  const notes = [...pic.notes, ...(vector ? [] : ["This picture was produced by the DOM exporter (React Flow renderer or fallback): node selection inside the picture is not available."])];
  if (req.output === "snapshot") {
    gate("the SVG", svgText);
    m.at("serialisedAndGated");
    host.progress("saving", "Waiting for the save dialog…");
    host.saveText(`${ctx.baseName}.snapshot.${fileStamp}.svg`, svgText, "image/svg+xml;charset=utf-8", "Save Cogic Graph Snapshot", "Save SVG", { "SVG Images": ["svg"] });
    return;
  }
  const snapshot = buildExportSnapshot(input(pic.display, title));
  const report = await buildReportHtml(snapshot, vector ? { svg: svgText, note: notes[0] } : { imageDataUri: textToDataUrl(svgText), note: notes.join(" ") }, ctx.observationReportReason);
  gate("the report", report.html); m.at("serialisedAndGated");
  host.progress("saving", "Waiting for the save dialog…");
  host.saveText(`${ctx.baseName}.report.${fileStamp}.html`, report.html, "text/html;charset=utf-8", "Save Cogic Analysis Report", "Save Report", { "HTML Files": ["html"] });
}
