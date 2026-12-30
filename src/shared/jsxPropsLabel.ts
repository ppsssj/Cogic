import type { PropsProjection, PropsProjectionEntry } from "./jsxPropsProjection";

export const DEFAULT_PROPS_LABEL_LIMIT = 3;
export const PROPS_LABEL_ROW_CHARS = 24;

const ELLIPSIS = "…";

export interface PropsLabelRow {
  name: string;
  text: string;
  fullText: string;
  truncated: boolean;
  variants: number;
}

export interface PropsLabel {
  siteCount: number;
  rows: PropsLabelRow[];
  moreCount: number;
  moreText: string | null;
  unknownSpread: boolean;
  hasChildren: boolean;
}

/** Plain UTF-16 code unit order (not locale order). */
function compareUnits(a: string, b: string): number {
  if (a < b) {return -1;}
  if (a > b) {return 1;}
  return 0;
}

function effectiveLimit(limit: number): number {
  return Number.isInteger(limit) && limit >= 0 ? limit : DEFAULT_PROPS_LABEL_LIMIT;
}

function rowFor(entry: PropsProjectionEntry): PropsLabelRow {
  const first = entry.values.length > 0 ? entry.values[0] : undefined;
  const fullText = `${entry.name}=${first === undefined ? "" : first.display}`;
  const chars = Array.from(fullText);
  const truncated = chars.length > PROPS_LABEL_ROW_CHARS;
  const text = truncated ? chars.slice(0, PROPS_LABEL_ROW_CHARS - 1).join("") + ELLIPSIS : fullText;
  return {
    name: entry.name,
    text,
    fullText,
    truncated,
    variants: Math.max(0, entry.values.length - 1),
  };
}

export function propsLabelFrom(
  projection: PropsProjection,
  limit: number = DEFAULT_PROPS_LABEL_LIMIT,
): PropsLabel {
  const candidates = projection.props
    .filter((entry) => entry.delivered !== "no")
    .sort((a, b) => b.passedAtSites - a.passedAtSites || compareUnits(a.name, b.name));
  const shown = candidates.slice(0, effectiveLimit(limit));
  const moreCount = candidates.length - shown.length;
  return {
    siteCount: projection.siteCount,
    rows: shown.map(rowFor),
    moreCount,
    moreText: moreCount > 0 ? `+${moreCount} more` : null,
    unknownSpread: !projection.complete,
    hasChildren: projection.childrenSites > 0,
  };
}
