export default async ({ f }) => f.evaluate(() => {
  const D = window.__cogicWebglDebug; const cr = document.querySelector("canvas").getBoundingClientRect();
  return D.geometry().nodes.filter((n) => n.kind === "code").slice(0, 6).map((n) => { const r = n.drawn ?? n.rect; const x = r.x + r.w / 2, y = r.y + 12; const el = document.elementFromPoint(x, y); return { id: n.id.slice(-30), x: Math.round(x), y: Math.round(y), inView: x > cr.left && y > cr.top && x < cr.right && y < cr.bottom, rectOk: n.rect.x > cr.left && n.rect.y > cr.top && n.rect.x + n.rect.w < cr.right && n.rect.y + n.rect.h < cr.bottom, hit: D.hitAt(x, y).type, el: el ? el.tagName + "." + el.className.toString().slice(0, 60) : null }; });
});
