import { ctxInit, record, linger, glide, clickAt, sleep } from "./dbg-common.mjs";
const { c, p, f, btn } = await ctxInit(1000, 640);
const panel = async () => (await f.locator(".architectureControls").innerText().catch(() => "")).replace(/\s+/g, " ");
const clickItem = async (re) => {
  const items = f.locator(".architectureControls button").filter({ hasText: re });
  const n = await items.count(); if (!n) throw new Error("no item " + re);
  const it = items.first(); await it.scrollIntoViewIfNeeded(); const b = await it.boundingBox(); await clickAt(c, b.x + b.width / 2, b.y + b.height / 2, 800);
};
const view = async (name) => { const l = f.locator(`.viewOption[data-view="${name}"]`); const b = await l.boundingBox(); await clickAt(c, b.x + b.width / 2, b.y + b.height / 2, 700); };
const r = record(c, "arch");
try {
  await linger(900);
  await btn("Architecture Health", 800); await linger(700); await btn("Fit Graph", 600); await linger(1600);
  console.log("OPEN", (await panel()).slice(0, 300));
  await btn("Fan-out", 700); await linger(2200);
  await clickItem(/./); await linger(1800);                                    // first (highest) entry in the list
  await view("file"); await linger(900); await btn("Fit Graph", 600); await linger(1300);
  await btn("Fan-in", 700); await linger(1800);
  const inst = f.getByRole("button", { name: /Instability/ }).first();
  if (await inst.count()) { const b = await inst.boundingBox(); await clickAt(c, b.x + b.width / 2, b.y + b.height / 2, 700); await linger(2200); }
  console.log("INSTAB", (await panel()).slice(0, 700));
  await clickItem(/checkout\.ts/); await linger(1200); await btn("Fit Graph", 600); await linger(2200);
  console.log("SELECTED", (await panel()).slice(0, 500));
  await btn("Cycles", 700); await linger(2200);
  console.log("CYCLES", (await panel()).slice(0, 400));
} finally { console.log(JSON.stringify(await r.stop(500))); }
process.exit(0);


