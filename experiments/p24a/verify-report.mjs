// P24-B verification (harness, not product): opens generated Analysis Reports in a real Chromium and checks CSP, script
// injection, interaction and network silence. Usage: node verify-report.mjs <outDir>
// Needs: the compiled extension (npm run compile), PLAYWRIGHT_CORE and CHROME_EXE env vars.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(process.argv[2] ?? path.join(HERE, "out-verify")); fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT_CORE);
const { buildExportSnapshot } = require(path.join(HERE, "..", "..", "out", "shared", "exportSnapshot.js"));
const { buildReportHtml } = require(path.join(HERE, "..", "..", "out", "shared", "exportReport.js"));

const ROOT = "C:\dev\My Proj", A = "C:/dev/My Proj/src/a.ts", B = "C:/dev/My Proj/src/b.ts";
const HOSTILE = '</script><img src=x onerror="window.__pwned=1"><svg onload="window.__pwned=2">';
const range = (a, b) => ({ start: { line: a, character: 0 }, end: { line: b, character: 0 } });
const graph = { nodes: [
  { id: `file:${A}`, kind: "file", name: "a.ts", file: A, range: range(0, 20) },
  { id: `${A}#f`, kind: "function", name: HOSTILE, file: A, parentId: `file:${A}`, range: range(1, 3), signature: "(x: string) => void" },
  { id: `${B}#g`, kind: "function", name: "g", file: B, range: range(2, 4) } ],
  edges: [{ id: `calls:f-g`, kind: "calls", source: `${A}#f`, target: `${B}#g` }] };
const snapshot = buildExportSnapshot({ cogicVersion: "0.1.0", exportedAt: "2026-01-01T00:00:00Z", renderer: "webgl", roots: [ROOT], graph,
  identity: { graphRevision: "r", graphDepth: 2, analysisAt: 1 }, view: { mode: "explorer", semanticLevel: "symbol", semanticSetting: "auto", filter: "all", searchQuery: "", rootTarget: null, focusedIds: [], theme: "dark", collapsedFiles: [], collapsedFolders: [] },
  display: null, provenance: null, options: { includeProvenance: true }, title: "Verification report (SAMPLE DATA)" });
const idF = snapshot.graph.nodes.find((n) => n.kind === "function" && n.name !== "g").id, idG = snapshot.graph.nodes.find((n) => n.name === "g").id;
// A stand-in picture with the same structure the scene exporter writes (data-node-id / data-edge-id / data-kind).
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200" width="400" height="200"><rect width="400" height="200" fill="#111"/><g id="nodes">
<g data-node-id="${idF.replace(/"/g, "&quot;")}" data-kind="code"><rect x="20" y="40" width="120" height="50" fill="#333"/></g>
<g data-node-id="${idG}" data-kind="code"><rect x="240" y="40" width="120" height="50" fill="#333"/></g></g>
<g id="edges"><g data-edge-id="e1" data-source="${idF.replace(/"/g, "&quot;")}" data-target="${idG}" data-kind="calls"><path d="M140 65L240 65" stroke="#888" fill="none"/></g></g></svg>`;
const { html } = await buildReportHtml(snapshot, { svg });
const file = path.join(OUT, "report-hostile.html"); fs.writeFileSync(file, html);

const browser = await chromium.launch({ executablePath: process.env.CHROME_EXE, headless: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
const results = []; const rec = (name, ok, detail) => { results.push({ name, ok, detail }); console.log(ok ? "PASS" : "FAIL", name, detail ?? ""); };
const consoleMsgs = [], pageErrors = [], requests = [];
page.on("console", (m) => consoleMsgs.push(`${m.type()}: ${m.text()}`));
page.on("pageerror", (e) => pageErrors.push(String(e)));
page.on("request", (r) => { if (!r.url().startsWith("file:") && !r.url().startsWith("data:")) requests.push(r.url()); });
await page.goto(pathToFileURL(file).href); await page.waitForTimeout(300);
rec("no script errors / CSP violations", pageErrors.length === 0 && !consoleMsgs.some((m) => /Content Security Policy|Refused/.test(m)), JSON.stringify({ pageErrors, consoleMsgs }).slice(0, 300));
rec("no injected globals", (await page.evaluate(() => window.__pwned)) === undefined);
rec("no injected elements", (await page.evaluate(() => document.querySelectorAll("img[src='x'], svg[onload]").length)) === 0);
rec("no network requests", requests.length === 0, requests.join(","));
await page.locator(`[data-node-id="${idF.replace(/"/g, '\\"')}"]`).click({ force: true });
const detail = await page.locator("#detail").innerText();
rec("selecting a node shows its text verbatim as text", detail.includes(HOSTILE) && (await page.evaluate(() => document.querySelectorAll("#detail img, #detail svg").length)) === 0, detail.slice(0, 80));
rec("selected edge highlighted", (await page.evaluate(() => document.querySelectorAll("[data-edge-id].hot").length)) === 1);
await page.locator('#filters input[data-kind="calls"]').uncheck();
rec("relation filter hides edges", (await page.evaluate(() => getComputedStyle(document.querySelector("[data-edge-id]")).display)) === "none");
const vb0 = await page.evaluate(() => document.querySelector("#graphwrap svg").getAttribute("viewBox"));
await page.click("#zin"); const vb1 = await page.evaluate(() => document.querySelector("#graphwrap svg").getAttribute("viewBox"));
rec("zoom changes the view", vb0 !== vb1, `${vb0} -> ${vb1}`);
await page.click("#fit"); rec("fit restores the view", (await page.evaluate(() => document.querySelector("#graphwrap svg").getAttribute("viewBox"))) === vb0);
await page.keyboard.press("Tab");
const hasLink = await page.evaluate(() => document.querySelectorAll("a[href^='https://']").length);
rec("no source link when provenance is unavailable", hasLink === 0);
await page.emulateMedia({ media: "print" });
rec("print layout hides the side panel", (await page.evaluate(() => getComputedStyle(document.getElementById("side")).display)) === "none");
await page.screenshot({ path: path.join(OUT, "report-hostile.png") });
await browser.close();
fs.writeFileSync(path.join(OUT, "verify-result.json"), JSON.stringify(results, null, 2));
process.exit(results.every((r) => r.ok) ? 0 : 1);
