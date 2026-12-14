// PIT-02C: the blank-canvas race, made deterministic. Real React Flow and the product hook in a headless Chromium.
// After each measurement, and before React renders, the harness pushes the last rendered `nodes` prop again (as a
// product re-render computed from older state does). Every node update in the product goes through that prop.
// Usage: PLAYWRIGHT_CORE=<dir> BROWSER_EXE=<chrome or msedge> node --test e2e/pit-02c/measured-nodes.test.mjs
import assert from "node:assert/strict";
import path from "node:path";
import test, { after, before } from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const webview = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "webview-ui");
const esbuild = require(path.join(webview, "node_modules", "esbuild"));
const { chromium } = require(process.env.PLAYWRIGHT_CORE);

const harness = `
import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import ReactFlow, { ReactFlowProvider, useStoreApi } from "reactflow";
import "reactflow/dist/style.css";
import { useMeasuredNodes } from "./lib/useMeasuredNodes";

const api = (window.harness = { race: false, raced: 0 });
function Flow({ fixed }) {
  const [spec, setSpec] = useState([{ id: "a", w: 100 }, { id: "b", w: 100 }]);
  const nodes = useMemo(() => spec.map(({ id, w }, i) => ({ id, position: { x: i * 250, y: 20 }, data: { label: id }, style: { width: w, height: 40 } })), [spec]);
  const hook = useMeasuredNodes(nodes, fixed);
  const store = useStoreApi();
  api.set = setSpec;
  api.sizes = () => Object.fromEntries([...hook.sizes].map(([id, s]) => [id, s.width]));
  const passed = fixed ? hook.nodes : nodes;
  const onNodesChange = (changes) => {
    if (fixed) hook.onNodesChange(changes);
    if (api.race && changes.some((c) => c.type === "dimensions")) { api.raced++; store.getState().setNodes(passed.map((n) => ({ ...n }))); }
  };
  return <ReactFlow nodes={passed} edges={[]} onNodesChange={onNodesChange} onlyRenderVisibleElements />;
}
api.mount = (fixed) => {
  api.root?.unmount();
  api.root = createRoot(document.getElementById("root"));
  api.root.render(<ReactFlowProvider><Flow fixed={fixed} /></ReactFlowProvider>);
};
`;

let browser, page;
const errors = [];
before(async () => {
  const out = esbuild.buildSync({ stdin: { contents: harness, resolveDir: path.join(webview, "src"), loader: "jsx" }, bundle: true, format: "iife", write: false, outdir: "out", jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' }, logLevel: "silent" }).outputFiles;
  browser = await chromium.launch({ executablePath: process.env.BROWSER_EXE, headless: true });
  page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setContent('<div id="root" style="width:800px;height:400px"></div>');
  await page.addStyleTag({ content: out.find((f) => f.path.endsWith(".css")).text });
  await page.addScriptTag({ content: out.find((f) => f.path.endsWith(".js")).text });
});
after(() => browser?.close());

const settle = () => page.waitForTimeout(300);
const state = () => page.evaluate(() => ({
  shown: Object.fromEntries([...document.querySelectorAll(".react-flow__node")].map((n) => [n.dataset.id, getComputedStyle(n).visibility])),
  sizes: window.harness.sizes(), raced: window.harness.raced,
}));
const mount = async (fixed, race) => {
  await page.evaluate(([f, r]) => { window.harness.race = r; window.harness.raced = 0; window.harness.mount(f); }, [fixed, race]);
  await settle();
};
const set = async (spec) => { await page.evaluate((s) => window.harness.set(s), spec); await settle(); };

test("negative control: without the sizes the race leaves every node hidden", async () => {
  await mount(false, true);
  const s = await state();
  assert.ok(s.raced > 0);
  assert.deepEqual(s.shown, { a: "hidden", b: "hidden" });
  assert.deepEqual(errors, []);
});
test("preserve: the same race leaves the nodes visible", async () => {
  await mount(true, true);
  const s = await state();
  assert.ok(s.raced > 0);
  assert.deepEqual(s.shown, { a: "visible", b: "visible" });
  assert.deepEqual(s.sizes, { a: 100, b: 100 });
});
test("update: a new size for the same id replaces the stored one", async () => {
  await mount(true, false);
  await set([{ id: "a", w: 180 }, { id: "b", w: 100 }]);
  assert.deepEqual((await state()).sizes, { a: 180, b: 100 });
});
test("remove: a removed node's size is dropped and measured afresh when it returns", async () => {
  await mount(true, false);
  await set([{ id: "a", w: 100 }]);
  assert.deepEqual((await state()).sizes, { a: 100 });
  await set([{ id: "a", w: 100 }, { id: "b", w: 140 }]);
  assert.deepEqual((await state()).sizes, { a: 100, b: 140 });
});
test("root switch: only the new graph's sizes remain, and it is visible under the race", async () => {
  await mount(true, true);
  await set([{ id: "c", w: 120 }, { id: "d", w: 90 }]);
  const s = await state();
  assert.deepEqual(s.shown, { c: "visible", d: "visible" });
  assert.deepEqual(s.sizes, { c: 120, d: 90 });
  assert.deepEqual(errors, []);
});
