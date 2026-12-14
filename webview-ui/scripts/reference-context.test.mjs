import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { buildSync } = require("esbuild");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const { outputFiles } = buildSync({
  absWorkingDir: fileURLToPath(new URL("..", import.meta.url)),
  stdin: {
    contents: `
      export { ReferenceContext } from "./src/components/ReferenceContext";
      export { AggregatePanel } from "./src/components/AggregatePanel";
      export { MultiSelectionInspector } from "./src/components/MultiSelectionInspector";
    `,
    resolveDir: fileURLToPath(new URL("..", import.meta.url)),
  },
  bundle: true,
  format: "cjs",
  jsx: "automatic",
  platform: "node",
  packages: "external",
  write: false,
});
const compiled = { exports: {} };
new Function("require", "module", "exports", outputFiles[0].text)(require, compiled, compiled.exports);
const { ReferenceContext, AggregatePanel, MultiSelectionInspector } = compiled.exports;

for (const [name, contexts, label, hasUnknown] of [
  ["T1 type", ["type"], "Type", false],
  ["T2 value", ["value"], "Value", false],
  ["T3 mixed", ["value", "type", "value"], "Type + Value", false],
  ["T4 unknown", ["unknown"], "Unknown context", false],
  ["T5 missing", undefined, "Unknown context", false],
  ["T5 empty", [], "Unknown context", false],
  ["T6 type with unknown", ["unknown", "type"], "Type", true],
  ["T6 value with unknown", ["value", "unknown"], "Value", true],
  ["T6 mixed with unknown", ["value", "unknown", "type"], "Type + Value", true],
]) {
  test(name, () => {
    const markup = renderToStaticMarkup(createElement(ReferenceContext, { contexts }));
    assert.ok(markup.includes(`>${label}</span>`), markup);
    assert.equal(markup.includes("Some reference contexts are unknown."), hasUnknown);
  });
}

const nodes = [
  { id: "a", name: "priceCart", kind: "method", file: "/fixture/checkout.ts" },
  { id: "b", name: "Cart", kind: "interface", file: "/fixture/cart.ts" },
  { id: "c", name: "Helper", kind: "function", file: "/fixture/helper.ts" },
];
const edge = { id: "a-to-b", kind: "references", source: "a", target: "b", referenceContexts: ["type", "value"] };
const noop = () => {};

test("T7/T8 multi-selection keeps the same directed relation in incoming and outgoing views", () => {
  for (const [direction, selectedIds] of [["incoming", ["b", "c"]], ["outgoing", ["a", "c"]]]) {
    const markup = renderToStaticMarkup(createElement(MultiSelectionInspector, {
      graph: { nodes, edges: [edge] },
      getInitialDirection: () => direction,
      selectedIds,
      onRemove: noop,
      onClear: noop,
      onOpenMember: noop,
      onFocus: noop,
    }));
    assert.equal(markup.match(/data-edge-id="a-to-b"/g)?.length, 1);
    assert.ok(markup.includes('title="priceCart → Cart"'));
    assert.ok(markup.includes(">Type + Value</span>"));
    assert.ok(markup.includes('value="references">references (1)</option>'));
  }
});

test("T8 aggregate counts original edges and displays each member's context", () => {
  const typed = { ...edge, id: "type-edge", referenceContexts: ["type"] };
  const valued = { ...edge, id: "value-edge", referenceContexts: ["value"] };
  const markup = renderToStaticMarkup(createElement(AggregatePanel, {
    selection: { ...edge, members: [typed, valued, edge] },
    graph: { nodes, edges: [typed, valued, edge] },
    activeEdgeId: edge.id,
    onOpenMember: noop,
    onClose: noop,
  }));
  assert.ok(markup.includes('data-relation-count="3"'));
  assert.ok(markup.includes("References ×3"));
  for (const id of [typed.id, valued.id, edge.id]) {
    assert.equal(markup.match(new RegExp(`data-edge-id="${id}"`, "g"))?.length, 1);
  }
  for (const label of ["Type", "Value", "Type + Value"]) {
    assert.equal(markup.split(`>${label}</span>`).length - 1, 1);
  }
  assert.ok(markup.includes('aria-label="Go to source priceCart"'));
  assert.ok(markup.includes('aria-label="Go to target Cart"'));
});

test("single relation reads graph context by ID and Architecture dependencies keep their wording", () => {
  const props = {
    selection: { ...edge, members: [{ id: edge.id, source: edge.source, target: edge.target }] },
    graph: { nodes, edges: [edge] },
    activeEdgeId: null,
    onOpenMember: noop,
    onClose: noop,
  };
  const single = renderToStaticMarkup(createElement(AggregatePanel, props));
  assert.equal(single.split(">Type + Value</span>").length - 1, 1);
  assert.ok(single.includes(" references "));
  const missing = renderToStaticMarkup(createElement(AggregatePanel, { ...props, graph: { nodes, edges: [] } }));
  assert.ok(missing.includes(">Unknown context</span>"));
  const architecture = renderToStaticMarkup(createElement(AggregatePanel, {
    ...props,
    selection: { ...props.selection, architecture: true },
  }));
  assert.ok(architecture.includes(" depends on "));
  assert.ok(!architecture.includes("inspectorReferenceContext"));
});
