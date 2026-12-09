import type { DisplayInfo } from "../../../src/shared/exportSnapshot";

export type SnapshotFormat = "jpg" | "svg";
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
};
export type SnapshotExporter = (request: SnapshotRequest) => Promise<SnapshotResult>;
