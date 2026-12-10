import { attach, cogicFrame, sleep } from "./cap.mjs";
const ctx = await attach(), page = ctx.page, f = await cogicFrame(ctx);
if (await f.locator('.inspector button[title="Settings"]').count()) { await f.locator('.inspector button[title="Settings"]').first().click(); await sleep(500); }

await f.locator(".inspectorMenuOption", { hasText: /^RightKeep inspector/ }).first().click(); await sleep(600);
console.log(await f.evaluate(() => document.querySelector(".inspector")?.className));
await f.locator('button[title="Hide Inspector (I)"]').first().click(); await sleep(500);
process.exit(0);
