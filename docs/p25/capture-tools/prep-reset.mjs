import { attach, cogicFrame, sleep } from "./cap.mjs";
const ctx = await attach(), f = await cogicFrame(ctx);
if (await f.locator(".exportPanel").count()) { await f.getByRole("button", { name: "Close Export", exact: true }).click(); await sleep(600); }
process.exit(0);
