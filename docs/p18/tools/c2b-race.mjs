// P18-C2B live: request race. Two Re-layouts back to back (each a new profile revision → a new key while the first
// job may still run): the first request must be cancelled or its reply dropped as stale; only the last key is applied.
import { attach, cogicFrame, sleep } from "./cap.mjs";
const ctx = await attach(Number(process.env.CDP_PORT ?? 9352));
if (process.env.WS_TITLE) for (const p of ctx.browser.contexts().flatMap((c) => c.pages())) if ((await p.title().catch(() => "")).includes(process.env.WS_TITLE)) ctx.page = p;
const f = await cogicFrame(ctx);
const st = () => f.evaluate(() => { const s = window.__CODEGRAPH_WEBVIEW_DEBUG__.canvasSnapshot(); return { lo: s.layoutOrders, profile: s.layoutProfile }; });
const before = await st();
const btn = f.locator('button[aria-label="Re-layout for this canvas shape"]').first();
await btn.click(); await sleep(Number(process.env.GAP ?? 40)); await btn.click();
let after = null;
for (let i = 0; i < 240; i++) { await sleep(250); after = await st(); if (after.lo.state !== "pending") break; }
await sleep(1500);
after = await st();
console.log(JSON.stringify({ before: { req: before.lo.requests, cancels: before.lo.cancels, stale: before.lo.staleReplies, rev: before.profile.revision }, after: { req: after.lo.requests, cancels: after.lo.cancels, stale: after.lo.staleReplies, rev: after.profile.revision, state: after.lo.state, decision: after.lo.decision, keyRevision: after.lo.key.split("|")[1] } }));
process.exit(0);
