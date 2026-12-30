import type { JsxProp, JsxPropValueKind, JsxSite } from "./protocol";

/**
 * The props passed at the use sites of one JSX component relation, summarised so that the graph and the Inspector
 * show the same names and values. Values are shown as written in the source, never evaluated or resolved.
 */
export interface PropsValueSummary {
  kind: JsxPropValueKind;
  display: string;
  sites: number;
}

export interface PropsProjectionEntry {
  name: string;
  passedAtSites: number;
  delivered: JsxProp["delivered"];
  receivedAs: string | null;
  values: PropsValueSummary[];
}

export interface PropsSpreadSummary {
  expression: string;
  names: string[] | null;
  sites: number;
}

export interface PropsProjection {
  siteCount: number;
  props: PropsProjectionEntry[];
  spreads: PropsSpreadSummary[];
  childrenSites: number;
  complete: boolean;
}

const NOT_RECORDED = "(value text not recorded)";

/** Plain UTF-16 code unit order (not locale order). */
function compareUnits(a: string, b: string): number {
  if (a < b) {return -1;}
  if (a > b) {return 1;}
  return 0;
}

export function formatPropValue(kind: JsxPropValueKind, text: string | undefined): string {
  if (kind === "boolean-shorthand") {return "true";}
  if (text === undefined || text === "") {return NOT_RECORDED;}
  switch (kind) {
    case "identifier":
    case "expression":
      return `{${text}}`;
    case "jsx":
      return text.startsWith("<") ? `{${text}}` : text;
    default:
      return text;
  }
}

function compareSites(a: JsxSite, b: JsxSite): number {
  return (
    compareUnits(a.file, b.file) ||
    a.line - b.line ||
    a.column - b.column ||
    compareUnits(JSON.stringify(a), JSON.stringify(b))
  );
}

interface EntryBuilder {
  name: string;
  passedAtSites: number;
  delivered: JsxProp["delivered"];
  receivedAs: string | null;
  values: Map<string, PropsValueSummary>;
}

export function projectJsxProps(sites: readonly JsxSite[]): PropsProjection {
  const ordered = [...sites].sort(compareSites);
  const entries = new Map<string, EntryBuilder>();
  const spreads = new Map<string, PropsSpreadSummary>();
  let childrenSites = 0;
  let complete = true;

  for (const site of ordered) {
    if (site.children !== null) {childrenSites += 1;}

    const seenNames = new Set<string>();
    const seenValues = new Set<string>();
    for (const prop of site.props) {
      let entry = entries.get(prop.name);
      if (entry === undefined) {
        entry = {
          name: prop.name,
          passedAtSites: 0,
          delivered: prop.delivered,
          receivedAs: null,
          values: new Map<string, PropsValueSummary>(),
        };
        entries.set(prop.name, entry);
      }
      if (entry.receivedAs === null && prop.receivedAs !== null) {entry.receivedAs = prop.receivedAs;}
      if (!seenNames.has(prop.name)) {
        seenNames.add(prop.name);
        entry.passedAtSites += 1;
      }
      const display = formatPropValue(prop.valueKind, prop.valueText);
      const valueKey = JSON.stringify([prop.name, prop.valueKind, display]);
      if (seenValues.has(valueKey)) {continue;}
      seenValues.add(valueKey);
      const innerKey = JSON.stringify([prop.valueKind, display]);
      const value = entry.values.get(innerKey);
      if (value === undefined) {
        entry.values.set(innerKey, { kind: prop.valueKind, display, sites: 1 });
      } else {
        value.sites += 1;
      }
    }

    const seenSpreads = new Set<string>();
    for (const spread of site.spreads) {
      if (spread.names === null) {complete = false;}
      const key = JSON.stringify([spread.expression, spread.names === null ? null : [...spread.names].sort(compareUnits)]);
      if (seenSpreads.has(key)) {continue;}
      seenSpreads.add(key);
      const existing = spreads.get(key);
      if (existing === undefined) {
        spreads.set(key, {
          expression: spread.expression,
          names: spread.names === null ? null : [...spread.names],
          sites: 1,
        });
      } else {
        existing.sites += 1;
      }
    }
  }

  const props: PropsProjectionEntry[] = [...entries.values()]
    .sort((a, b) => compareUnits(a.name, b.name))
    .map((entry) => ({
      name: entry.name,
      passedAtSites: entry.passedAtSites,
      delivered: entry.delivered,
      receivedAs: entry.receivedAs,
      values: [...entry.values.values()].sort((a, b) => b.sites - a.sites || compareUnits(a.display, b.display) || compareUnits(a.kind, b.kind)),
    }));

  const spreadList = [...spreads.values()].sort((a, b) => compareUnits(a.expression, b.expression) || b.sites - a.sites);

  return { siteCount: ordered.length, props, spreads: spreadList, childrenSites, complete };
}
