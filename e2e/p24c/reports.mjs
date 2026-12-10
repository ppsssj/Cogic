// P24-C: opens every real HTML report in real browsers. Chromium is the supported browser; Firefox (if installed) is a smoke test only.
// Checks: no script error / CSP violation / external request / injected element; base64 images decoded and scanned; load and interaction latency; JS heap.
// Usage: node reports.mjs <exports dir> <result.json>
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const pw = require(process.env.PLAYWRIGHT_CORE ?? "playwright-core");
const dir = process.argv[2], out = process.argv[3];
const LEAK = /(?<![A-Za-z0-9])[A-Za-z]:[\/]|file:\/\/|\/home\/|\/Users\/|\/tmp\/|runner|SECRETTOKEN|someuser|[\u202A-\u202E\u2066-\u2069]|:\/\/[^/\s"']*:[^/\s"'@]*@/;
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".html")) : [];
const results = [];
for (const name of ["chromium", "firefox"]) {
  let browser; try { browser = await pw[name].launch(); } catch (e) { results.push({ browser: name, skipped: String(e).split("\n")[0].slice(0, 160) }); continue; }
  for (const f of files) {
    const full = path.join(dir, f), text = fs.readFileSync(full, "utf8"); const r = { browser: name, file: f, bytes: text.length };
    let b64 = ""; for (const m of text.matchAll(/data:[a-z/+;-]*;base64,([A-Za-z0-9+/=]{16,})/g)) b64 += "\n" + Buffer.from(m[1], "base64").toString("latin1");
    r.base64Parts = (text.match(/;base64,/g) ?? []).length; r.base64Hostile = /<script|<img[ /]|son[a-z]+s*=|javascript:|<iframe/i.test(b64); r.base64Leak = b64 ? LEAK.test(b64) : false; r.textLeak = LEAK.test(text); r.rawHostileMarkup = text.includes("<img src=x");
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, javaScriptEnabled: true }); const page = await ctx.newPage();
    const errors = [], requests = [], csp = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 160))); page.on("console", (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) csp.push(m.text().slice(0, 160)); });
    page.on("request", (q) => { if (!q.url().startsWith("file:") && !q.url().startsWith("data:") && !q.url().startsWith("about:")) requests.push(q.url()); });
    const t0 = Date.now(); await page.goto("file://" + full, { waitUntil: "load" }); r.loadMs = Date.now() - t0;
    r.metrics = await page.evaluate(() => { const n = performance.getEntriesByType("navigation")[0]; return { domContentLoadedMs: Math.round(n.domContentLoadedEventEnd), loadMs: Math.round(n.loadEventEnd), nodes: document.querySelectorAll("[data-node-id]").length, edges: document.querySelectorAll("[data-edge-id]").length, images: document.images.length, pwned: window.__pwned ?? null, injected: document.querySelectorAll("[onerror],[onload]").length, scripts: document.scripts.length }; });
    // interaction latency: select a node, toggle a relation filter, zoom
    r.interaction = await page.evaluate(async () => {
      const raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const out = {};
      const node = document.querySelector("[data-node-id]"); if (node) { const t = performance.now(); node.dispatchEvent(new MouseEvent("click", { bubbles: true })); await raf(); out.selectMs = Math.round((performance.now() - t) * 10) / 10; out.selected = document.querySelectorAll("[data-node-id].selected").length; }
      const cb = document.querySelector("#filters input"); if (cb) { const t = performance.now(); cb.click(); await raf(); out.filterMs = Math.round((performance.now() - t) * 10) / 10; }
      const zin = document.getElementById("zin"); if (zin) { const t = performance.now(); zin.click(); await raf(); out.zoomMs = Math.round((performance.now() - t) * 10) / 10; }
      return out;
    }).catch((e) => ({ error: String(e).slice(0, 120) }));
    if (name === "chromium") { const cdp = await ctx.newCDPSession(page); await cdp.send("Performance.enable"); const m = await cdp.send("Performance.getMetrics"); r.jsHeapMiB = Math.round((m.metrics.find((x) => x.name === "JSHeapUsedSize")?.value ?? 0) / 1048576 * 10) / 10; }
    await page.emulateMedia({ media: "print" }); r.print = await page.evaluate(() => { const side = document.querySelector("#side, aside"); return { sideHidden: side ? getComputedStyle(side).display === "none" : null, svgW: document.querySelector("svg")?.getBoundingClientRect().width ?? null }; }).catch(() => null);
    r.errors = errors; r.externalRequests = requests; r.cspViolations = csp;
    r.ok = !errors.length && !requests.length && !csp.length && r.metrics.pwned === null && r.metrics.injected === 0 && !r.base64Leak && !r.base64Hostile && !r.textLeak && !r.rawHostileMarkup;
    results.push(r); await ctx.close();
  }
  await browser.close();
}
fs.writeFileSync(out, JSON.stringify(results, null, 2));
for (const r of results) console.log(r.skipped ? `SKIP ${r.browser} ${r.skipped}` : `${r.ok ? "PASS" : "FAIL"} ${r.browser} ${r.file} load ${r.loadMs}ms nodes ${r.metrics?.nodes} base64 ${r.base64Parts}`);
