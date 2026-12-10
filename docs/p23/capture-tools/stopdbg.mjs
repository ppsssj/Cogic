import { attach, sleep } from "./cap.mjs";
const c = await attach(9334); await c.page.keyboard.press("Shift+F5"); await sleep(1500); process.exit(0);
