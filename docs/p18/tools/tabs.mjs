import { attach, done } from "./cap.mjs";
const ctx = await attach(Number(process.env.CDP_PORT ?? 9340));
console.log(JSON.stringify(await ctx.page.evaluate(() => [...document.querySelectorAll(".tab")].map((t) => `${t.textContent.trim()}${t.classList.contains("active") ? "*" : ""}`))));
console.log(ctx.page.frames().map((f) => f.url().slice(0, 70)).join("\n"));
await ctx.page.screenshot({ path: process.env.SHOT ?? "tabs.png" });
done();
