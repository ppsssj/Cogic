import type { JsxSite } from "./protocol";
import { projectJsxProps } from "./jsxPropsProjection";
import { propsLabelFrom, PROPS_LABEL_ROW_CHARS } from "./jsxPropsLabel";

/**
 * The props label drawn on a JSX relation edge (WebGL, Symbol layer, zoomed in). Pure: the scene decides when it is
 * visible (propsLabelVisible) and draws the lines. Design of AH-16 (owner): at most three props; a prop that is written
 * with different values at different use sites is summarised as "name: N values" (never one of them as if it were the value);
 * the number of use sites (only when there are several) and the number of props that are not drawn share one last line,
 * "2 sites · +2 more props". Everything shown is the text as written in the source, never a runtime value.
 */
export type PropsEdgeLabelLineKind = "prop" | "footer";

export interface PropsEdgeLabelLine {
  kind: PropsEdgeLabelLineKind;
  text: string;
}

export interface PropsEdgeLabel {
  lines: PropsEdgeLabelLine[];
  /** Use sites of the component (shown only when more than one). */
  siteCount: number;
  /** Props that exist but are not drawn. */
  hiddenProps: number;
  /** Other distinct values of the drawn props, summed. */
  otherValues: number;
}

/** Plain code point cut with an ellipsis: the same rule as the row text of propsLabelFrom. */
function cutRow(text: string, max: number): string {
  const chars = Array.from(text);
  return chars.length <= max ? text : chars.slice(0, max - 1).join("") + "…";
}

export function propsEdgeLabelFrom(sites: readonly JsxSite[] | null | undefined, limit?: number): PropsEdgeLabel | null {
  if (!sites || sites.length === 0) {return null;}
  const label = propsLabelFrom(projectJsxProps(sites), limit);
  if (label.rows.length === 0 && label.moreCount === 0 && !label.unknownSpread) {return null;}

  const lines: PropsEdgeLabelLine[] = [];
  let otherValues = 0;
  for (const row of label.rows) {
    otherValues += row.variants;
    lines.push({ kind: "prop", text: row.variants > 0 ? cutRow(`${row.name}: ${row.variants + 1} values`, PROPS_LABEL_ROW_CHARS) : row.text });
  }
  const footer: string[] = [];
  if (label.siteCount > 1) {footer.push(`${label.siteCount} sites`);}
  if (label.moreCount > 0) {footer.push(`+${label.moreCount} more ${label.moreCount === 1 ? "prop" : "props"}`);}
  if (label.unknownSpread) {footer.push("+ spread");}
  if (footer.length > 0) {lines.push({ kind: "footer", text: footer.join(" · ") });}
  return { lines, siteCount: label.siteCount, hiddenProps: label.moreCount, otherValues };
}

/**
 * Which label a drawn edge carries: only a single relation that is not aggregated and not a data-flow edge. An edge that stands for
 * several relations (collapsed groups, equal labels) gets none: its sites could not be told apart.
 */
export function propsLabelForDrawnEdge(
  edge: { aggregated: boolean; isDataflow: boolean; memberIds: readonly string[] },
  labels: ReadonlyMap<string, PropsEdgeLabel> | undefined,
): PropsEdgeLabel | undefined {
  if (!labels || edge.isDataflow || edge.aggregated || edge.memberIds.length !== 1) {return undefined;}
  return labels.get(edge.memberIds[0]);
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
