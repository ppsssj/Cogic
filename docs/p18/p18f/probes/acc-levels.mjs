// one window per graph: for each level, accuracy at the fit view and after 4 wheel steps in; then (H4=1) the swap /
// toggle checks in the File view.
import accuracy from "./edge-accuracy.mjs";
import h4 from "./edge-accuracy-h4.mjs";

export default async (tools) => {
  const { f, page, ctx, frameOffset, sleep } = tools;
  const out = { flags: process.env.FLAGS ?? null };
  if (process.env.FLAGS) await f.evaluate((fl) => { window.__cogicPerf = fl; }, JSON.parse(process.env.FLAGS));
  for (const view of ["symbol", "file", "folder"]) {
    await f.locator(`.viewOption[data-view="${view}"]`).click(); await sleep(1800);
    await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1800);
    const fit = await accuracy(tools);
    const c = await f.evaluate(() => { const r = document.querySelector("canvas").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const o = await frameOffset(ctx);
    await page.mouse.move(c.x + o.dx, c.y + o.dy);
    for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, -240); await sleep(150); }
    await sleep(1500);
    const zoomed = await accuracy(tools);
    out[view] = { fit, zoomed };
    console.log(view, "fit H1", fit.H1, "H3", fit.H3, "zoomed H1", zoomed.H1, "H3", zoomed.H3);
  }
  if (process.env.H4) {
    await f.locator('.viewOption[data-view="file"]').click(); await sleep(1800);
    await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1800);
    out.h4 = await h4(tools);
  }
  return out;
};
