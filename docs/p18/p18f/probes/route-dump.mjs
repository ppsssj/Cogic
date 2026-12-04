// dump the drawn routes (commands) of the expanded 650 state for an offline tessellation benchmark
import fs from "node:fs";
export default async ({ page, f, sleep }) => {
  const exp = (fn, a) => f.evaluate(fn, a);
  const idle = async () => { for (let i = 0; i < 80; i++) { const a = await exp(() => window.__cogicWebglStats?.transitions.active ?? null); if (!a) break; await sleep(100); } await sleep(400); };
  const controls = async () => { await f.locator(".cgWebglKeyboard button").first().focus(); await sleep(150); const c = await exp(() => [...document.querySelectorAll(".cgWebglKeyboard button")].map((b) => ({ value: b.value, expanded: b.getAttribute("aria-expanded") }))); await exp(() => document.activeElement?.blur?.()); return c; };
  const press = async (value) => { const t = f.locator(`.cgWebglKeyboard button[value=${JSON.stringify(value)}]`); await t.focus(); await page.keyboard.press("Enter"); await exp(() => document.activeElement?.blur?.()); };
  for (let pass = 0; pass < 12; pass++) { const closed = (await controls()).filter((x) => x.value.startsWith("group:") && x.expanded === "false"); if (!closed.length) break; for (const g of closed.slice(0, 40)) await press(g.value); await idle(); }
  await page.keyboard.press("Escape"); await sleep(300); await page.keyboard.press("Escape"); await idle(); await sleep(2000);
  const routes = await exp(() => window.__cogicWebglDebug.routes().map((r) => r.cmds));
  fs.writeFileSync(process.env.DUMP, JSON.stringify(routes));
  return { routes: routes.length, cmdKinds: routes.slice(0, 3) };
};
