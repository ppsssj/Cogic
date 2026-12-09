import type { DisplayInfo } from "../../../src/shared/exportSnapshot";

/** "presentation" reads the displayed model without drawing anything (Graph Data). */
export type SnapshotFormat = "jpg" | "svg" | "presentation";
export type SnapshotRequest = {
  format: SnapshotFormat;
  /** maps scene ids to portable ids for data attributes in vector output */
  idOf?: (id: string) => string;
  title?: string;
};
export type SnapshotResult = {
  data: string;
  engine: "webgl-jpg" | "webgl-vector" | "dom-svg" | "dom-jpg";
  /** what the exporter actually drew (raw ids); null when the engine cannot report it */
  display: DisplayInfo | null;
  notes: string[];
  /** canvas-owned view state at the moment of reading; `key` changes whenever any of it (or the displayed model) changes */
  view: { collapsedFiles: string[]; collapsedFolders: string[]; semanticLevel: string | null; key: string };
};
export type SnapshotExporter = (request: SnapshotRequest) => Promise<SnapshotResult>;
