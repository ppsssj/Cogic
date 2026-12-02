// Closes every editor group in the attached window (verified palette row), so a run starts with one editor group.
import { attach, command, sleep, done } from "./cap.mjs";
const ctx = await attach(Number(process.env.CDP_PORT ?? 9339));
await command(ctx, "View: Close All Editor Groups");
await sleep(1500);
console.log(JSON.stringify(await ctx.page.evaluate(() => [...document.querySelectorAll(".tab")].map((t) => t.textContent.trim()))));
done();
