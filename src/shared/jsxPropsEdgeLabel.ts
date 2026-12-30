import type { JsxSite } from "./protocol";
import { projectJsxProps } from "./jsxPropsProjection";
import { propsLabelFrom } from "./jsxPropsLabel";

/**
 * The props label drawn on a JSX relation edge (WebGL, Symbol layer, zoomed in). Pure: the scene decides when it is
 * visible (propsLabelVisible) and draws the lines.
 */
export type PropsEdgeLabelLineKind = "sites" | "prop" | "more" | "spread";

export interface PropsEdgeLabelLine {
  kind: PropsEdgeLabelLineKind;
  text: string;
}

export interface PropsEdgeLabel {
  lines: PropsEdgeLabelLine[];
  /** Use sites of the component. */
  siteCount: number;
  /** Props that exist but are not drawn. */
  hiddenProps: number;
  /** Other distinct values of the drawn props. */
  otherValues: number;
}

export function propsEdgeLabelFrom(sites: readonly JsxSite[] | null | undefined, limit?: number): PropsEdgeLabel | null {
  if (!sites || sites.length === 0) {return null;}
  const label = propsLabelFrom(projectJsxProps(sites), limit);
  if (label.rows.length === 0 && label.moreCount === 0 && !label.unknownSpread) {return null;}

  const lines: PropsEdgeLabelLine[] = [];
  lines.push({ kind: "sites", text: label.siteCount === 1 ? "1 site" : `${label.siteCount} sites` });
  let otherValues = 0;
  for (const row of label.rows) {
    const marker = row.variants > 0 ? ` (+${row.variants} ${row.variants === 1 ? "value" : "values"})` : "";
    lines.push({ kind: "prop", text: `${row.text}${marker}` });
    otherValues += row.variants;
  }
  if (label.moreCount > 0) {
    lines.push({ kind: "more", text: `+${label.moreCount} more ${label.moreCount === 1 ? "prop" : "props"}` });
  }
  if (label.unknownSpread) {
    lines.push({ kind: "spread", text: "+ spread (unknown props)" });
  }
  return { lines, siteCount: label.siteCount, hiddenProps: label.moreCount, otherValues };
}

export function propsLabelVisible(input: {
  layer: string | null;
  policyOn: boolean;
  exporting: boolean;
  zoom: number;
  nominalPx: number;
  targetPx: number;
}): boolean {
  const { layer, policyOn, exporting, zoom, nominalPx, targetPx } = input;
  if (!policyOn || exporting || layer !== "symbol") {return false;}
  for (const n of [zoom, nominalPx, targetPx]) {
    if (typeof n !== "number" || !Number.isFinite(n) || n <= 0) {return false;}
  }
  return nominalPx * zoom >= targetPx;
}

export function nominalFontPx(font: string, fallback = 10): number {
  const match = /(?:^|\s)(\d+(?:\.\d+)?|\.\d+)px(?=$|[\s/])/.exec(font);
  if (!match) {return fallback;}
  const px = Number(match[1]);
  return Number.isFinite(px) && px > 0 ? px : fallback;
}
