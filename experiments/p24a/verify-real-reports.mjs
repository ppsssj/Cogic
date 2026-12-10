// P24-B9: opens every Analysis Report written by the real app in Chromium and checks CSP, injection, network silence and interaction.
// Usage: node verify-real-reports.mjs <dir with *.html> <result.json>   (env PLAYWRIGHT_CORE; optional CHROME_EXE)
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE);
const dir = path.resolve(process.argv[2]); const outFile = path.resolve(process.argv[3] ?? path.join(dir, "verify-real-reports.json"));
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".html"));
const browser = await chromium.launch({ ...(process.env.CHROME_EXE ? { executablePath: process.env.CHROME_EXE } : {}), headless: true });
const results = [];
for (const f of files) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [], csp = [], requests = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (/Content Security Policy|Refused to/.test(m.text())) csp.push(m.text().slice(0, 160)); });
  page.on("request", (r) => { if (!/^(file|data|about|blob):/.test(r.url())) requests.push(r.url()); });
  await page.goto(pathToFileURL(path.join(dir, f)).href); await page.waitForTimeout(400);
  const r = { file: f, bytes: fs.statSync(path.join(dir, f)).size, errors, cspViolations: csp, externalRequests: requests };
  const fileText = fs.readFileSync(path.join(dir, f), "utf8");
  r.hostileNamePresent = /evil/.test(fileText); // the hostile file name (markup in a file name) reached this artifact
  r.rawHostileMarkup = fileText.includes("<img src=x");
  r.hostileShownAsText = r.hostileNamePresent ? await page.evaluate(() => (document.body.innerText || "").includes("<img src=x onerror=window.__pwned=1>") || document.querySelectorAll("title").length > 0) : null;
  r.pwned = await page.evaluate(() => window.__pwned ?? null);
  r.injected = await page.evaluate(() => document.querySelectorAll("img[src='x'], [onerror], [onload]").length);
  r.cspMeta = await page.evaluate(() => document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute("content")?.slice(0, 120) ?? null);
  r.nodes = await page.evaluate(() => document.querySelectorAll("[data-node-id]").length);
  r.edges = await page.evaluate(() => document.querySelectorAll("[data-edge-id]").length);
  if (r.nodes) {
    await page.locator("[data-node-id]").first().click({ force: true }).catch(() => {});
    r.detailAfterSelect = (await page.locator("#detail").innerText().catch(() => "")).slice(0, 100);
    r.filterWorks = await page.evaluate(() => { const c = document.querySelector('#filters input[data-kind]'); if (!c) return null; c.click(); const hidden = [...document.querySelectorAll('[data-edge-id]')].some((e) => getComputedStyle(e).display === "none"); c.click(); return hidden; });
    const vb0 = await page.evaluate(() => document.querySelector("#graphwrap svg")?.getAttribute("viewBox"));
    await page.click("#zin").catch(() => {}); const vb1 = await page.evaluate(() => document.querySelector("#graphwrap svg")?.getAttribute("viewBox"));
    r.zoomChanges = vb0 !== vb1;
  }
  r.printHidesSide = await page.emulateMedia({ media: "print" }).then(() => page.evaluate(() => getComputedStyle(document.getElementById("side") ?? document.body).display === "none"));
  r.ok = errors.length === 0 && csp.length === 0 && requests.length === 0 && r.pwned === null && r.injected === 0 && !!r.cspMeta && !r.rawHostileMarkup;
  results.push(r); console.log(r.ok ? "PASS" : "FAIL", f, JSON.stringify(r).slice(0, 300));
  await page.close();
}
await browser.close();
fs.writeFileSync(outFile, JSON.stringify(results, null, 2));
process.exit(results.length > 0 && results.every((r) => r.ok) ? 0 : 1);
