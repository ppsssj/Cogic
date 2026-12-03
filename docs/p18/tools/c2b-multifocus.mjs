// P18-C2B live: a real two-node Multi-Focus (click, then Ctrl+click a node that is on screen after the camera moved),
// asserted from the canvas selection; the layout positions and the layout-order request count must not change.
import { attach, cogicFrame, frameOffset, sleep } from "./cap.mjs";
const ctx = await attach(Number(process.env.CDP_PORT ?? 9352));
if (process.env.WS_TITLE) for (const p of ctx.browser.contexts().flatMap((c) => c.pages())) if ((await p.title().catch(() => "")).includes(process.env.WS_TITLE)) ctx.page = p;
const page = ctx.page;
const f = await cogicFrame(ctx);
const snap = () => f.evaluate(() => { const s = window.__CODEGRAPH_WEBVIEW_DEBUG__.canvasSnapshot(); return { sel: s.selectedNodeIds, req: s.layoutOrders?.requests, key: s.layoutOrders?.key, pos: s.layout?.positions }; });
await page.keyboard.press("Escape"); await sleep(500);
await f.locator('.viewOption[data-view="symbol"]').click(); await sleep(1200);
await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1300);
const off = await frameOffset({ ...ctx, frame: f });
const canvas = await f.evaluate(() => document.querySelector(".canvasFlow").getBoundingClientRect().toJSON());
const visible = async () => (await f.evaluate(() => window.__cogicWebglDebug.geometry().nodes.filter((n) => n.kind === "code").map((n) => ({ id: n.id, r: n.rect })))).filter((n) => n.r.x > canvas.x + 10 && n.r.y > canvas.y + 10 && n.r.x + n.r.w < canvas.x + canvas.width - 10 && n.r.y + n.r.h < canvas.y + canvas.height - 10 && n.r.w > 30);
const before = await snap();
const v1 = await visible();
const a = v1[0];
await page.mouse.click(a.r.x + off.dx + a.r.w / 2, a.r.y + off.dy + Math.min(14, a.r.h / 3)); await sleep(1500);
const s1 = await snap();
// the click focuses the camera on the node; Fit moves the camera only (selection kept) so a second node is on screen
await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1300);
const v2 = (await visible()).filter((n) => n.id !== a.id);
const b = v2[0];
if (b) { await page.keyboard.down("Control"); await page.mouse.click(b.r.x + off.dx + b.r.w / 2, b.r.y + off.dy + Math.min(14, b.r.h / 3)); await page.keyboard.up("Control"); await sleep(1500); }
const s2 = await snap();
const same = JSON.stringify(before.pos) === JSON.stringify(s2.pos);
console.log(JSON.stringify({ a: a?.id, b: b?.id ?? null, visibleAfterFirst: v2.length, afterFirst: s1.sel, afterSecond: s2.sel, twoSelected: s2.sel.length === 2 && s2.sel.includes(a.id) && s2.sel.includes(b?.id), positionsUnchanged: same, requests: [before.req, s2.req], key: before.key === s2.key }));
await page.keyboard.press("Escape");
process.exit(0);
