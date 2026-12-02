/**
 * P17-G.2b: which computed style properties an SVG / JPG snapshot copies onto every cloned element.
 *
 * html-to-image copies, for every element and pseudo-element, each property listed by
 * `getComputedStyle(document.documentElement)`. In a VS Code webview that list includes about a thousand
 * `--vscode-*` theme variables defined on the root, so each element carried ~56 KB of inline style, 86 % of it
 * custom properties (G.2a: a 7-node SVG was 9.9 MB).
 *
 * Computed values of standard properties are already resolved (a `var()` in a stylesheet is substituted before
 * getComputedStyle returns), so the copied standard properties do not need the variables. A custom property is still
 * kept when something the clone carries verbatim refers to it: an attribute (for example an SVG `stroke="var(--x)"`),
 * an element's own `style` attribute, or a `<style>` element inside the exported subtree. Everything else that starts
 * with `--` is left out. Standard properties are never removed.
 */
const VAR_REFERENCE = /var\(\s*(--[A-Za-z0-9_-]+)/g;

export type ExportStyleSelection = {
  properties: string[];
  standard: number;
  customKept: string[];
  customDropped: number;
};

/** The custom property names referenced through `var(--name)` in the given texts. */
export function referencedCustomProperties(texts: Iterable<string>): Set<string> {
  const out = new Set<string>();
  for (const text of texts) {
    if (!text || !text.includes("var(")) {continue;}
    for (const match of text.matchAll(VAR_REFERENCE)) {out.add(match[1]);}
  }
  return out;
}

/**
 * The property list for html-to-image's `includeStyleProperties`: every standard property in the computed style's
 * order, plus the custom properties that `verbatimTexts` (attribute values, inline style attributes, `<style>` text
 * of the exported subtree) refer to.
 */
export function selectExportStyleProperties(computedNames: Iterable<string>, verbatimTexts: Iterable<string>): ExportStyleSelection {
  const referenced = referencedCustomProperties(verbatimTexts);
  const properties: string[] = [];
  const customKept: string[] = [];
  let standard = 0;
  let customDropped = 0;
  const seen = new Set<string>();
  for (const name of computedNames) {
    if (seen.has(name)) {continue;}
    seen.add(name);
    if (!name.startsWith("--")) {
      properties.push(name);
      standard++;
    } else if (referenced.has(name)) {
      properties.push(name);
      customKept.push(name);
    } else {
      customDropped++;
    }
  }
  // A referenced variable that the root's computed style does not list (defined lower in the tree) is kept as well.
  for (const name of referenced) {
    if (!seen.has(name)) {
      properties.push(name);
      customKept.push(name);
    }
  }
  return { properties, standard, customKept, customDropped };
}
