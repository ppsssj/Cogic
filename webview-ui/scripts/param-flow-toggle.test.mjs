import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { buildSync } = require("esbuild");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const workspace = fileURLToPath(new URL("..", import.meta.url));
const { outputFiles } = buildSync({
  absWorkingDir: workspace,
  entryPoints: ["src/components/Inspector.tsx"],
  bundle: true,
  format: "cjs",
  jsx: "automatic",
  loader: { ".css": "empty" },
  platform: "node",
  packages: "external",
  write: false,
});
const compiled = { exports: {} };
new Function("require", "module", "exports", outputFiles[0].text)(require, compiled, compiled.exports);
const { Inspector } = compiled.exports;

const nodes = ["caller", "callee"].map(id => ({ id, name: id, kind: "function", file: `/demo/${id}.ts` }));
const edges = [
  { id: "flow-a", kind: "dataflow", source: "caller", target: "callee", label: "total <- subtotal" },
  { id: "flow-b", kind: "dataflow", source: "caller", target: "callee", label: "currency <- code" },
];
const flowSection = markup => markup.split('class="panel panel--flow')[1] ?? "";
const headerButton = markup => markup.match(/<button\b[^>]*title="PARAM FLOW"[^>]*>(.*?)<\/button>/)?.[0];

function render(props = {}, savedState) {
  if (savedState) globalThis.localStorage = {
    getItem: key => key === "cg.inspector.sections" ? JSON.stringify(savedState) : null,
  };
  try {
    return renderToStaticMarkup(createElement(Inspector, {
      graph: { nodes, edges },
      selectedNode: null, selectedNodeIds: [], hostMode: "panel", effectivePlacement: "right",
      ...props,
    }));
  } finally {
    if (savedState) delete globalThis.localStorage;
  }
}

test("T1/T2 default is collapsed and the saved expanded state restores one named toggle", () => {
  const collapsed = flowSection(render());
  assert.match(headerButton(collapsed), /aria-expanded="false" aria-label="Expand PARAM FLOW"/);
  assert.doesNotMatch(collapsed, /class="panelBody"/);
  const expanded = flowSection(render({}, { flow: true }));
  assert.match(headerButton(expanded), /aria-expanded="true" aria-label="Collapse PARAM FLOW"/);
  assert.match(headerButton(expanded), /<svg\b.*?<span[^>]*>PARAM FLOW<\/span>/);
  assert.equal(expanded.match(/class="panelToggleBtn\b/g)?.length, 1);
  assert.match(expanded, /class="panelBody"/);
});

test("T9/T10 horizontal collapse restores Flow and the full accessibility name", () => {
  const markup = flowSection(render({ effectivePlacement: "bottom" }, { flow: false }));
  assert.match(headerButton(markup), /aria-label="Expand PARAM FLOW".*>Flow<\/span>/);
  assert.doesNotMatch(markup, /class="panelBody"/);
});

test("T11 selected section keeps its chevron-only button and hiding Inspector hides flow", () => {
  assert.match(render(), /title="SELECTED NODE"[^>]*><svg.*?<\/button><span[^>]*>SELECTED NODE<\/span>/);
  assert.equal(flowSection(render({ collapsed: true }, { flow: true })), "");
});

test("T12 mapping rows are preserved and the active preview still opens a saved closed section", () => {
  const activeFlowPreview = { edgeId: "flow-a", sourceId: "caller", targetId: "callee", origin: "manual" };
  const markup = flowSection(render({ activeFlowPreview }, { flow: false }));
  assert.match(headerButton(markup), /aria-expanded="true"/);
  assert.match(markup, /Focused Parameter Flow/);
  assert.match(markup, /subtotal → total/);
  assert.match(markup, /code → currency/);
  assert.equal(markup.match(/class="multiFlowMapping"/g)?.length, edges.length);
  assert.match(markup, /1 caller/);
});
