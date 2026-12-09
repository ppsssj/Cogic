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
  baseName: string;
  /** current graph revision, to detect a regeneration while the export is running */
  currentRevision: () => string;
  exporter: SnapshotExporter | null;
};
export type ExportHost = {
  requestProvenance: (files: string[], analysisAt: number) => Promise<ProvenanceFacts | null>;
  saveText: (fileName: string, text: string, mime: string, title: string, label: string, filters: Record<string, string[]>) => void;
  saveDataUrl: (fileName: string, dataUrl: string, title: string, label: string, filters: Record<string, string[]>) => void;
  progress: (phase: ExportPhase, message: string) => void;
};

export class ExportAborted extends Error {}
const dataUrlToText = (u: string) => decodeURIComponent(u.split(",", 2)[1] ?? "");
const textToDataUrl = (text: string) => `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(text)))}`;

function gate(label: string, text: string) {
  const hits = findLocalPaths(text, 3);
  if (hits.length) throw new Error(`Export blocked: ${label} still contains an absolute local path (${hits.length}+ match). Nothing was saved.`);
}

export async function runExport(ctx: ExportContext, req: ExportRequest, host: ExportHost, isCancelled: () => boolean): Promise<void> {
  const rev = ctx.identity.graphRevision;
  const stamp = new Date().toISOString();
  const fileStamp = stamp.replace(/[:.]/g, "-");
  const stale = () => { if (ctx.currentRevision() !== rev) throw new ExportAborted("The graph was regenerated while exporting; nothing was saved. Try again."); };
  const cancelled = () => { if (isCancelled()) throw new ExportAborted("Export cancelled."); };

  let provenance: ProvenanceFacts | null = null;
  const wantsProvenance = req.includeProvenance && req.format !== "jpg";
  if (wantsProvenance) {
    host.progress("provenance", "Reading Git state (local only)…");
    const files = [...new Set(ctx.graph.nodes.filter((n) => n.file && n.kind !== "external").map((n) => n.file))];
    provenance = await host.requestProvenance(files, ctx.identity.analysisAt);
    cancelled(); stale();
  }
  const roots = [...new Set([...ctx.roots, ...(provenance?.workspaceRoots ?? [])])];
  const ids = new PortableIds(roots.map((path) => ({ path })));
  ids.assign([...ctx.graph.nodes.map((n) => n.id), ...ctx.graph.edges.map((e) => e.id)]);
  const input = (display: SnapshotResult["display"], title: string): ExportInput => ({ ...ctx, roots, exportedAt: stamp, provenance, display, ids, title, options: { includeProvenance: wantsProvenance } });
  const title = `Cogic ${req.output === "report" ? "analysis report" : "graph"} — ${ctx.baseName}`;
  const exporter = ctx.exporter;

  if (req.output === "data") {
    host.progress("building", "Building Graph Data…");
    await new Promise((r) => setTimeout(r, 0));
    const text = graphDataJson(buildExportSnapshot(input(null, title)));
    gate("Graph Data", text); stale();
    host.progress("saving", "Waiting for the save dialog…");
    host.saveText(`${ctx.baseName}.graph.${fileStamp}.json`, text, "application/json;charset=utf-8", "Save Cogic Graph Data", "Save Graph Data", { "JSON Files": ["json"] });
    return;
  }
  if (!exporter) throw new Error("Graph canvas is not ready");

  if (req.output === "snapshot" && req.format === "jpg") {
    host.progress("picture", "Rendering the graph…");
    const out = await exporter({ format: "jpg" });
    stale(); cancelled();
    host.progress("saving", "Waiting for the save dialog…");
    host.saveDataUrl(`${ctx.baseName}.snapshot.${fileStamp}.jpg`, out.data, "Save Cogic Graph Snapshot", "Save JPG", { "JPEG Images": ["jpg", "jpeg"] });
    return;
  }

  host.progress("picture", "Drawing the graph…");
  const pic = await exporter({ format: "svg", idOf: (id) => ids.id(id), title });
  stale(); cancelled();
  host.progress("building", "Preparing the file…");
  await new Promise((r) => setTimeout(r, 0));
  const vector = pic.engine === "webgl-vector";
  // A DOM-rendered SVG carries raw ids and class data: map every absolute path in it with the same mapping, then check.
  const svgText = vector ? pic.data : ids.text(dataUrlToText(pic.data));
  const notes = [...pic.notes, ...(vector ? [] : ["This picture was produced by the DOM exporter (React Flow renderer or fallback): node selection inside the picture is not available."])];
  if (req.output === "snapshot") {
    gate("the SVG", svgText); stale();
    host.progress("saving", "Waiting for the save dialog…");
    host.saveText(`${ctx.baseName}.snapshot.${fileStamp}.svg`, svgText, "image/svg+xml;charset=utf-8", "Save Cogic Graph Snapshot", "Save SVG", { "SVG Images": ["svg"] });
    return;
  }
  const snapshot = buildExportSnapshot(input(pic.display, title));
  const report = await buildReportHtml(snapshot, vector ? { svg: svgText, note: notes[0] } : { imageDataUri: textToDataUrl(svgText), note: notes.join(" ") });
  gate("the report", report.html); stale();
  host.progress("saving", "Waiting for the save dialog…");
  host.saveText(`${ctx.baseName}.report.${fileStamp}.html`, report.html, "text/html;charset=utf-8", "Save Cogic Analysis Report", "Save Report", { "HTML Files": ["html"] });
}
