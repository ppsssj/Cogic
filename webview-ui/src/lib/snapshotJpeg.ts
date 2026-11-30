import type { Options } from "html-to-image/lib/types";

/** html-to-image's canvas size limit; larger canvases are scaled down the same way the library does. */
const CANVAS_DIMENSION_LIMIT = 16384;

type Mark = (stage: string, extra?: Record<string, unknown>) => void;
type ToSvg = (node: HTMLElement, options?: Options) => Promise<string>;

export type JpegOptions = Options & {
  pixelRatio: number;
  canvasWidth: number;
  canvasHeight: number;
  quality: number;
};

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      img.decode().then(() => requestAnimationFrame(() => resolve(img)), reject);
    };
    img.onerror = reject;
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.src = url;
  });
}

/**
 * html-to-image's toJpeg (toSvg, image decode, scaled canvas draw, JPEG encode) with the same options and
 * output, done in explicit steps so each one can be traced and its buffers released as soon as it is done.
 */
export async function renderJpeg(
  toSvg: ToSvg,
  node: HTMLElement,
  options: JpegOptions,
  mark: Mark,
  contextSettings: CanvasRenderingContext2DSettings,
): Promise<string> {
  let svg: string | null = await toSvg(node, options);
  mark("svg", { length: svg.length });
  let img: HTMLImageElement | null = await loadImage(svg);
  svg = null;
  mark("image", { width: img.naturalWidth, height: img.naturalHeight });

  const canvas = document.createElement("canvas");
  canvas.width = options.canvasWidth * options.pixelRatio;
  canvas.height = options.canvasHeight * options.pixelRatio;
  if (canvas.width > CANVAS_DIMENSION_LIMIT || canvas.height > CANVAS_DIMENSION_LIMIT) {
    const scale = CANVAS_DIMENSION_LIMIT / Math.max(canvas.width, canvas.height);
    canvas.width *= scale;
    canvas.height *= scale;
  }
  const context = canvas.getContext("2d", contextSettings);
  if (!context) throw new Error("Snapshot canvas is unavailable");
  try {
    if (options.backgroundColor) {
      context.fillStyle = options.backgroundColor;
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.src = "";
    img = null;
    mark("drawn", { canvasPx: [canvas.width, canvas.height] });
    return canvas.toDataURL("image/jpeg", options.quality);
  } finally {
    // Release the backing store now rather than at the next garbage collection.
    canvas.width = 0;
    canvas.height = 0;
  }
}
