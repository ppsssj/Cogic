import { attach, cogicFrame, sleep } from "./cap.mjs";
const ctx = await attach(), f = await cogicFrame(ctx);
await f.locator('.inspector button[title="Back to Inspector"]').first().click(); await sleep(500);
console.log((await f.evaluate(() => document.querySelector(".inspector")?.innerText.slice(0,80))).replace(/\n/g," "));
await f.locator('button[title="Hide Inspector (I)"]').first().click(); await sleep(500); process.exit(0);
