/**
 * Which semantic layer the scene DRAWS (adaptive + D2 + Auto + WebGL scroll-linked picture; pure).
 *
 * The controller decides a layer and says so at once; the nodes and relations projected for that layer reach the scene a little later (React renders, then `setData`). Drawing with the
 * new layer's rules over the old layer's data is a frame that belongs to neither (a Symbol picture of a File projection on the way in, an instant fully open Symbol on the way out).
 * So the drawn layer follows the DATA: while the picture is scroll-linked the scene adopts a layer only when data projected for it arrives, and keeps drawing the previous
 * layer (with the previous data) until then. Without the scroll-linked picture (or without level information) the layer is adopted as soon as it is decided, as before.
 */
export type Lod = "folder" | "file" | "symbol" | "detail";
export type Adoption = {
  /** What the scene draws by. */
  drawn: Lod | null;
  /** What the controller decided last. */
  wanted: Lod | null;
  /** The layer the current data was projected for (undefined: unknown). */
  dataLevel: Lod | null | undefined;
  /** Adopt only with matching data (the scroll-linked picture). */
  gated: boolean;
};

export const initialAdoption = (): Adoption => ({ drawn: null, wanted: null, dataLevel: undefined, gated: false });

const settle = (a: Adoption): Adoption => (a.gated && a.dataLevel !== undefined ? { ...a, drawn: a.dataLevel } : { ...a, drawn: a.wanted });

/** The controller decided a layer. */
export function wantLayer(a: Adoption, lod: Lod | null): Adoption {
  return settle({ ...a, wanted: lod });
}

/** Data projected for `level` arrived (undefined: the canvas gives no level). */
export function dataArrived(a: Adoption, level: Lod | null | undefined): Adoption {
  return settle({ ...a, dataLevel: level });
}

/** The scroll-linked picture turned on or off. */
export function setGated(a: Adoption, gated: boolean): Adoption {
  return settle({ ...a, gated });
}
