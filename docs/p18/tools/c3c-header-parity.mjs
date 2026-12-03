// P18-C3C: drawn group header extent (right edge from the group's left edge, layout px) in the current renderer.
// WebGL: vnode header geometry; React Flow: DOM header vs group element. Run once per renderer and compare.
import fs from "node:fs";
import { attach, cogicFrame } from "./cap.mjs";
const ctx = await attach(Number(process.env.CDP_PORT ?? 9353));
for (const p of ctx.browser.contexts().flatMap((c) => c.pages())) if ((await p.title().catch(() => "")).includes(process.env.WS_TITLE ?? "")) ctx.page = p;
const f = await cogicFrame(ctx);
const out = await f.evaluate(() => {
  const res = {};
  if (window.__cogicWebglDebug) {
    const geo = window.__cogicWebglDebug.geometry(); const z = geo.viewport.zoom;
    for (const n of geo.nodes) if (n.kind !== "code" && n.header) res[n.id] = { left: (n.header.x - n.rect.x) / z, right: (n.header.x + n.header.w - n.rect.x) / z, top: (n.header.y - n.rect.y) / z, h: n.header.h / z };
    return { renderer: "webgl", headers: res };
  }
  for (const el of document.querySelectorAll(".react-flow__node")) {
    const h = el.querySelector(".cgGroupHeader, .cgFolderHeader"); if (!h) continue;
    const g = el.firstElementChild; const z = g.getBoundingClientRect().width / g.offsetWidth;
    const gr = el.getBoundingClientRect(), hr = h.getBoundingClientRect();
    res[el.getAttribute("data-id")] = { left: (hr.left - gr.left) / z, right: (hr.right - gr.left) / z, top: (hr.top - gr.top) / z, h: hr.height / z };
  }
  return { renderer: "reactflow", headers: res };
});
fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
console.log(out.renderer, Object.keys(out.headers).length, "headers");
process.exit(0);
