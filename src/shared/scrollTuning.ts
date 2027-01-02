/**
 * Scroll-linked Semantic Zoom, experiment parameters (development only): every number that decides where the File -> Symbol picture starts and ends, how fast the cards grow and when
 * a name appears. They are held in one small store so that the development panel changes them live (no rebuild, no reopened window); the scene and the band read them on every frame.
 * Pure and renderer-free; persistence (localStorage) is a detail of the store, guarded for hosts without it.
 */
export type BandMode =
  /** start = the zoom the policy leaves Symbol at; the band is `ratio` wide. */
  | "policy"
  /** start / end = the zoom at which a typical card is `startPx` / `endPx` high on screen (the real layout's card size). */
  | "cardpx"
  /** start / end = the zoom at which one layout cell of Symbol has `startArea` / `endArea` times the policy's minimum cell area on screen (the policy's own crowding measure). */
  | "density";

export type ScrollTuning = {
  mode: BandMode;
  /** policy: width of the band (end / start); 1.5, 2, 3 or 4 in the panel. */
  ratio: number;
  /** Move the start / the end of the band on its own (multipliers of the zoom, 0.5 to 2). */
  startMul: number;
  endMul: number;
  /** cardpx: on-screen card height (px) at 0 % and at 100 %. */
  startPx: number;
  endPx: number;
  /** density: multiples of the policy's minimum Symbol cell area at 0 % and 100 %. */
  startArea: number;
  endArea: number;
  /** The share of the progress over which the cards grow and appear (the rest of the band only changes the looks and the relations). */
  growFrom: number;
  growTo: number;
  /** The name appears by the card's size on screen: from `nameMinPx` high, over `nameFadePx` more px. `nameGradual`: it fades in (a second layer) instead of switching. */
  nameMinPx: number;
  nameFadePx: number;
  nameGradual: boolean;
  /** Regional reveal (regionalZoom.ts): each file starts its own part of the band by the interest on it and its footprint; off = every file by the global band. */
  regional: boolean;
  /** Structure of a big file by its own size on screen (fileStructure.ts): on, the cap of the structure progress, the share of the pane it starts / is full at, the smallest card outline height (px). */
  structOn: boolean;
  structMax: number;
  structS0: number;
  structS1: number;
  structMark: number;
  /** Screen-space names of File / Folder groups when their own label is too small (groupName.ts), and the wanted size (px) of a folder's and a file's. */
  namesOn: boolean;
  folderPx: number;
  filePx: number;
  /** Folder -> File: the folders that fill the pane, or are the subject, show their files before the global Folder layer ends (folderReveal.ts). */
  folderOn: boolean;
  interestOn: boolean;
  occupancyOn: boolean;
  /** How much earlier a file of full interest starts, how much later one of none, the interest radius in file pitches, the readable card height in px. */
  earlier: number;
  later: number;
  sigma: number;
  readPx: number;
};

export const DEFAULT_TUNING: ScrollTuning = {
  mode: "policy", ratio: 2, startMul: 1, endMul: 1, startPx: 12, endPx: 40, startArea: 1, endArea: 4,
  growFrom: 0, growTo: 1, nameMinPx: 12, nameFadePx: 8, nameGradual: true,
  regional: true, structOn: true, structMax: 0.4, structS0: 0.1, structS1: 0.3, structMark: 4, namesOn: true, folderPx: 13, filePx: 12, folderOn: true, interestOn: true, occupancyOn: true, earlier: 0.35, later: 0.15, sigma: 1.2, readPx: 22,
};

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

/** A valid tuning from anything (stored values, a partial patch): out-of-range numbers are clamped, unknown modes and missing keys take the defaults. */
export function clampTuning(raw: Partial<ScrollTuning> | null | undefined, base: ScrollTuning = DEFAULT_TUNING): ScrollTuning {
  const r = raw ?? {};
  const mode: BandMode = r.mode === "cardpx" || r.mode === "density" || r.mode === "policy" ? r.mode : base.mode;
  const growFrom = num(r.growFrom, 0, 0.95, base.growFrom);
  const growTo = Math.max(growFrom + 0.05, num(r.growTo, 0.05, 1, base.growTo));
  const startPx = num(r.startPx, 4, 200, base.startPx);
  const startArea = num(r.startArea, 0.1, 50, base.startArea);
  return {
    mode,
    ratio: num(r.ratio, 1.1, 8, base.ratio),
    startMul: num(r.startMul, 0.5, 2, base.startMul),
    endMul: num(r.endMul, 0.5, 2, base.endMul),
    startPx,
    endPx: Math.max(startPx * 1.05, num(r.endPx, 5, 400, base.endPx)),
    startArea,
    endArea: Math.max(startArea * 1.05, num(r.endArea, 0.1, 200, base.endArea)),
    growFrom,
    growTo,
    nameMinPx: num(r.nameMinPx, 4, 120, base.nameMinPx),
    nameFadePx: num(r.nameFadePx, 0, 120, base.nameFadePx),
    nameGradual: typeof r.nameGradual === "boolean" ? r.nameGradual : base.nameGradual,
    regional: typeof r.regional === "boolean" ? r.regional : base.regional,
    structOn: typeof r.structOn === "boolean" ? r.structOn : base.structOn,
    structMax: num(r.structMax, 0.1, 0.7, base.structMax),
    structS0: num(r.structS0, 0.03, 0.4, base.structS0),
    structS1: num(r.structS1, 0.1, 0.8, base.structS1),
    structMark: num(r.structMark, 2, 10, base.structMark),
    namesOn: typeof r.namesOn === "boolean" ? r.namesOn : base.namesOn,
    folderPx: num(r.folderPx, 8, 24, base.folderPx),
    filePx: num(r.filePx, 8, 24, base.filePx),
    folderOn: typeof r.folderOn === "boolean" ? r.folderOn : base.folderOn,
    interestOn: typeof r.interestOn === "boolean" ? r.interestOn : base.interestOn,
    occupancyOn: typeof r.occupancyOn === "boolean" ? r.occupancyOn : base.occupancyOn,
    earlier: num(r.earlier, 0, 0.5, base.earlier),
    later: num(r.later, 0, 0.8, base.later),
    sigma: num(r.sigma, 0.4, 3, base.sigma),
    readPx: num(r.readPx, 10, 60, base.readPx),
  };
}

/** How many ordinary wheel notches (deltaY 100, a zoom of 2 ^ 0.2 = about 1.149 each; see scene onWheel) a band of ratio `end / start` takes to cross. */
export const WHEEL_NOTCH_FACTOR = 2 ** 0.2;
export function wheelNotches(ratio: number): number {
  return Number.isFinite(ratio) && ratio > 1 ? Math.log(ratio) / Math.log(WHEEL_NOTCH_FACTOR) : 0;
}

// ---------- the store ----------
const KEY = "cogic.scrollTuning.v1";
let current: ScrollTuning = DEFAULT_TUNING;
let version = 0;
const listeners = new Set<() => void>();
let loaded = false;

function load() {
  if (loaded) {return;}
  loaded = true;
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    if (raw) {current = clampTuning(JSON.parse(raw) as Partial<ScrollTuning>);}
  } catch {
    // no storage or a broken value: the defaults stand
  }
}

export function getScrollTuning(): ScrollTuning {
  load();
  return current;
}
export const scrollTuningVersion = () => version;

export function setScrollTuning(patch: Partial<ScrollTuning>) {
  load();
  current = clampTuning(patch, current);
  version++;
  try {
    if (typeof localStorage !== "undefined") {localStorage.setItem(KEY, JSON.stringify(current));}
  } catch {
    // not persisted
  }
  for (const l of [...listeners]) {l();}
}
export function resetScrollTuning() {
  setScrollTuning({ ...DEFAULT_TUNING });
}
export function subscribeScrollTuning(l: () => void): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}
