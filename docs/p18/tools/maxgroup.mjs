import { attach, cogicFrame, sleep, done } from "./cap.mjs";
const ctx = await attach(Number(process.env.CDP_PORT ?? 9338));
await ctx.page.locator(".tab", { hasText: "Cogic" }).first().click(); await sleep(400);
await ctx.page.keyboard.press("Control+K"); await ctx.page.keyboard.press("Control+M"); await sleep(1500);
const f = await cogicFrame(ctx);
console.log(JSON.stringify(await f.locator(".canvasFlow").boundingBox()));
done();
