// Texture atlas for Canvas2D-painted cards, headers, badges and labels (P16).
// Items are packed into shared pages (one GPU texture per page) so sprites batch into few draw calls.
// A page is uploaded once per frame at most, only when something was painted into it.
import { CanvasSource, Rectangle, Texture, type TextureSource } from "pixi.js";

const PAGE = 1024; // device pixels; one upload of a dirty page is 4 MiB
const GAP = 2;

type Shelf = { y: number; h: number; x: number };
type Page = {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  source: TextureSource;
  shelves: Shelf[];
  bottom: number;
  dirty: boolean;
  used: number;
};

export type AtlasEntry = { texture: Texture; page: number; area: number };

export class Atlas {
  readonly resolution: number;
  private pages: Page[] = [];
  private entries = new Map<string, AtlasEntry>();
  private liveArea = 0;
  /** Painting time of the last flush window, ms (diagnostics). */
  paintMs = 0;
  paints = 0;
  uploads = 0;

  constructor(resolution: number) {
    this.resolution = resolution;
  }

  get pageCount() {
    return this.pages.length;
  }

  get bytes() {
    return this.pages.length * PAGE * PAGE * 4;
  }

  get entryCount() {
    return this.entries.size;
  }

  /** Share of page area held by entries still in use (the rest is garbage from replaced items). */
  get occupancy() {
    const total = this.pages.reduce((s, p) => s + p.used, 0);
    return total ? this.liveArea / total : 1;
  }

  has(key: string) {
    return this.entries.has(key);
  }

  /**
   * The texture for `key`, painting it when missing. `w`,`h` are CSS px including any margin; `paint` draws in
   * CSS px with the origin at the item's top-left. Items too large for a page get their own canvas.
   */
  get(key: string, w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void): Texture {
    const hit = this.entries.get(key);
    if (hit) return hit.texture;
    const t0 = performance.now();
    const r = this.resolution;
    const pw = Math.max(1, Math.ceil(w * r));
    const ph = Math.max(1, Math.ceil(h * r));
    let entry: AtlasEntry;
    if (pw + GAP > PAGE || ph + GAP > PAGE) {
      const canvas = document.createElement("canvas");
      canvas.width = pw;
      canvas.height = ph;
      const ctx = canvas.getContext("2d")!;
      ctx.scale(r, r);
      paint(ctx);
      const source = new CanvasSource({ resource: canvas, resolution: r, alphaMode: "premultiply-alpha-on-upload" });
      entry = { texture: new Texture({ source }), page: -1, area: pw * ph };
    } else {
      const { page, index, x, y } = this.allocate(pw, ph);
      const ctx = page.ctx;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, pw, ph);
      ctx.clip();
      ctx.clearRect(x, y, pw, ph);
      ctx.translate(x, y);
      ctx.scale(r, r);
      paint(ctx);
      ctx.restore();
      page.dirty = true;
      page.used += pw * ph;
      entry = {
        texture: new Texture({ source: page.source, frame: new Rectangle(x / r, y / r, pw / r, ph / r) }),
        page: index,
        area: pw * ph,
      };
    }
    this.liveArea += entry.area;
    this.entries.set(key, entry);
    this.paintMs += performance.now() - t0;
    this.paints++;
    return entry.texture;
  }

  /** Drops entries whose key is not in `keep` (their page space becomes garbage until a rebuild). */
  retain(keep: Set<string>) {
    for (const [key, e] of this.entries) {
      if (keep.has(key)) continue;
      this.liveArea -= e.area;
      if (e.page < 0) e.texture.destroy(true);
      else e.texture.destroy(false);
      this.entries.delete(key);
    }
  }

  /** Uploads pages that changed since the last flush. */
  flush() {
    for (const p of this.pages) {
      if (!p.dirty) continue;
      p.source.update();
      p.dirty = false;
      this.uploads++;
    }
  }

  destroy() {
    for (const e of this.entries.values()) e.texture.destroy(e.page < 0);
    for (const p of this.pages) {
      p.source.destroy();
      p.canvas.width = 0;
      p.canvas.height = 0;
    }
    this.entries.clear();
    this.pages = [];
  }

  private newPage(): Page {
    const canvas = document.createElement("canvas");
    canvas.width = PAGE;
    canvas.height = PAGE;
    const ctx = canvas.getContext("2d", { willReadFrequently: false })!;
    const source = new CanvasSource({
      resource: canvas,
      resolution: this.resolution,
      alphaMode: "premultiply-alpha-on-upload",
      scaleMode: "linear",
    });
    const page: Page = { canvas, ctx, source, shelves: [], bottom: 0, dirty: true, used: 0 };
    this.pages.push(page);
    return page;
  }

  private allocate(w: number, h: number) {
    for (let index = 0; index < this.pages.length; index++) {
      const spot = this.fit(this.pages[index], w, h);
      if (spot) return { page: this.pages[index], index, ...spot };
    }
    const page = this.newPage();
    const spot = this.fit(page, w, h)!;
    return { page, index: this.pages.length - 1, ...spot };
  }

  private fit(page: Page, w: number, h: number): { x: number; y: number } | null {
    for (const s of page.shelves) {
      if (h <= s.h && s.x + w + GAP <= PAGE && h >= s.h * 0.6) {
        const spot = { x: s.x, y: s.y };
        s.x += w + GAP;
        return spot;
      }
    }
    if (page.bottom + h + GAP > PAGE) return null;
    const shelf = { y: page.bottom, h, x: w + GAP };
    page.shelves.push(shelf);
    page.bottom += h + GAP;
    return { x: 0, y: shelf.y };
  }
}

/** The atlas resolution for a zoom: power-of-two buckets so small zoom changes reuse textures. */
export function resolutionBucket(zoom: number, dpr: number) {
  const want = zoom * dpr;
  const b = 2 ** Math.ceil(Math.log2(Math.max(want, 1 / 16)));
  return Math.min(4, Math.max(0.25, b));
}
