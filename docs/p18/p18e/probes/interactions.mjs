// P18-E F1 / F2 / P5 and hover: scripted checks in the live webview (EDGE-INTERACTION-DESIGN.md §4). Each check is
// pass / fail with its evidence. Screenshots go to SHOTDIR (optional).
import fs from "node:fs";
export default async ({ page, f, ctx, frameOffset, sleep }) => {
  const checks = [];
  const check = (name, pass, detail) => { checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? "ok  " : "FAIL"} ${name}`); };
  const o = await frameOffset(ctx);
  const SH = process.env.SHOTDIR;
  const shot = async (name) => { if (!SH) return; await page.screenshot({ path: `${SH}/${name}.png` }); };
  const snap = () => f.evaluate(() => { const s = window.__CODEGRAPH_WEBVIEW_DEBUG__?.canvasSnapshot?.(); return s ? { sel: s.selectedRelation ?? null, nodes: s.selectedNodeIds ?? s.selection?.selectedNodeIds ?? null, focus: s.edgeFocus?.focus ?? null } : null; });
  const panel = () => f.evaluate(() => { const p = document.querySelector(".panel--aggregate"); if (!p) return null; return { title: p.querySelector(".panelHeaderTitleText")?.textContent, count: Number(p.getAttribute("data-relation-count")), relation: [...p.querySelectorAll(".kvRow")].map((r) => r.textContent).join(" | "), items: [...p.querySelectorAll(".aggregateItem")].map((li) => li.getAttribute("data-edge-id")), siblings: [...p.querySelectorAll("[data-siblings] [data-relation-id]")].map((b) => b.getAttribute("data-relation-id")), overlapping: [...p.querySelectorAll("[data-overlapping] [data-relation-id]")].map((b) => b.getAttribute("data-relation-id")), note: p.querySelector("[data-site-note]")?.textContent ?? null, sites: p.querySelectorAll("[data-site]").length }; });
  // a screen point on an edge, away from nodes / headers / badges, using the accuracy oracle's sampling (pick an edge)
  const pickPoint = (want) => f.evaluate((want) => {
    const D = window.__cogicWebglDebug; const geo = D.geometry(); const vp = geo.viewport; const cr = document.querySelector("canvas").getBoundingClientRect();
    const labels = D.labels(); const counts = new Map(labels.filter((l) => l.badge).map((l) => [l.edgeId, l.count]));
    const routes = D.routes().filter((r) => r.cmds?.length);
    const cand = routes.filter((r) => want === "aggregate" ? r.id.startsWith("aggregate:") : want === "single" ? !r.id.startsWith("aggregate:") : true);
    for (const r of cand) {
      for (let k = 1; k < 40; k++) {
        // sample along the commands' end points and midpoints
        const pts = []; let cur = null; for (const c of r.cmds) { const p = c.p; const e = c.c === "M" || c.c === "L" ? [p[0], p[1]] : c.c === "Q" ? [p[2], p[3]] : [p[4], p[5]]; if (cur && (c.c === "L")) for (let t = 0.1; t < 1; t += 0.1) pts.push([cur[0] + (e[0] - cur[0]) * t, cur[1] + (e[1] - cur[1]) * t]); cur = e; }
        for (const [wx, wy] of pts) {
          const x = wx * vp.zoom + vp.x + cr.left, y = wy * vp.zoom + vp.y + cr.top;
          if (x < cr.left + 20 || y < cr.top + 20 || x > cr.right - 20 || y > cr.bottom - 20) continue;
          const h = D.hitAt(x, y);
          if (document.elementFromPoint(x, y) !== document.querySelector("canvas")) continue;
          if (h.type === "edge" && h.id === r.id && !(h.others?.length)) return { x, y, id: r.id, badge: counts.get(r.id) ?? null };
        }
        break;
      }
    }
    return null;
  }, want);
  const clickAt = async (p) => { if (!p) throw new Error("no point"); await page.mouse.click(p.x + o.dx, p.y + o.dy); };
  const reset = async () => { await page.keyboard.press("Escape"); await sleep(300); await page.keyboard.press("Escape"); await sleep(1200); await f.locator('.canvasControls button[title="Fit Graph"]').first().click().catch(() => {}); await sleep(1500); };
  const notRun = (name) => checks.push({ name, pass: null, detail: "not run: no clean point" });
  const emptyPoint = () => f.evaluate(() => { const cr = document.querySelector("canvas").getBoundingClientRect(); const D = window.__cogicWebglDebug; for (let y = cr.top + 30; y < cr.bottom - 30; y += 23) for (let x = cr.left + 30; x < cr.right - 60; x += 29) { if (document.elementFromPoint(x, y) !== document.querySelector("canvas")) continue; const h = D.hitAt(x, y); if (h.type === "pane") return { x, y, kind: "pane" }; } const geo = D.geometry(); const open = new Set(geo.nodes.filter((n) => n.kind !== "code" && !n.collapsed).map((n) => n.id)); for (let y = cr.top + 30; y < cr.bottom - 30; y += 23) for (let x = cr.left + 30; x < cr.right - 60; x += 29) { if (document.elementFromPoint(x, y) !== document.querySelector("canvas")) continue; const h = D.hitAt(x, y); if (h.type === "node" && open.has(h.id)) return { x, y, kind: "expanded group body" }; } return null; });
  const cardPoint = () => f.evaluate(() => { const cr = document.querySelector("canvas").getBoundingClientRect(); const D = window.__cogicWebglDebug; for (const n of D.geometry().nodes.filter((n) => n.kind === "code")) { const r = n.drawn ?? n.rect; const x = r.x + r.w / 2, y = r.y + 12; if (x < cr.left + 20 || y < cr.top + 70 || x > cr.right - 80 || y > cr.bottom - 20) continue; const el = document.elementFromPoint(x, y), cv = document.querySelector("canvas"); if (D.hitAt(x, y).type === "node" && el && (el === cv || cv.parentElement.contains(el))) return { x, y, id: n.id }; } return null; });

  // ---- hover
  const agg = await pickPoint("aggregate") ?? await pickPoint("any");
  if (!agg) return { checks, error: "no edge point" };
  await page.mouse.move(agg.x + o.dx, agg.y + o.dy); await sleep(400);
  const tip = await f.evaluate(() => { const t = document.querySelector(".cgEdgeTip"); return t && !t.hidden ? t.textContent : null; });
  check("hover: tooltip with kind and ends", tip && / → /.test(tip), { tip });
  const selBeforeHover = await snap();
  check("hover changes no selection", selBeforeHover?.sel === null, selBeforeHover);
  await shot("hover");
  await page.mouse.move(agg.x + o.dx + 200, agg.y + o.dy + 160); await sleep(300);
  const tipGone = await f.evaluate(() => { const t = document.querySelector(".cgEdgeTip"); return !t || t.hidden || !document.querySelector(".cgEdgeTip:not([hidden])"); });
  // (the pointer may land on another edge; the check is that the tip text is not the same edge's)

  // ---- click (P5) and F2
  const t0 = Date.now();
  await f.evaluate(() => { window.__p18eClickT = performance.now(); new MutationObserver((m, ob) => { if (document.querySelector(".panel--aggregate")) { window.__p18ePanelT = performance.now(); ob.disconnect(); } }).observe(document.body, { childList: true, subtree: true }); });
  await clickAt(agg); await sleep(900);
  const clickMs = await f.evaluate(() => window.__p18ePanelT && window.__p18eClickT ? window.__p18ePanelT - window.__p18eClickT : null);
  let p = await panel(); let s = await snap();
  check("click: relation detail opens", p && s?.sel?.id === agg.id, { panel: p?.title, sel: s?.sel?.id, expected: agg.id });
  if (agg.badge) check("F2: Inspector count = badge count = members", p && p.count === agg.badge && s.sel.members.length === agg.badge, { panel: p?.count, badge: agg.badge, members: s?.sel?.members.length });
  check("F2: Inspector lists the same members as the selection (first page)", p && p.items.every((id) => s.sel.members.includes(id)), { items: p?.items.length });
  check("where-it-happens note shown", p && p.note && p.note.length > 10, { note: p?.note });
  await shot("click-detail");
  const clickTimes = [clickMs];
  // ---- edge -> empty canvas
  const empty = await emptyPoint();
  if (empty) { await clickAt(empty); await sleep(700); s = await snap(); p = await panel(); check(`edge selected -> click on ${empty.kind} clears it`, !s.sel && !p, { sel: s.sel?.id ?? null }); await reset(); }
  // ---- node -> edge -> node
  const card = await cardPoint();
  if (!card) notRun("node <-> edge transitions");
  if (card) {
    await clickAt(card); await sleep(800);
    await f.evaluate(() => { window.__p18eClickT = performance.now(); window.__p18ePanelT = 0; new MutationObserver((m, ob) => { if (document.querySelector(".panel--aggregate")) { window.__p18ePanelT = performance.now(); ob.disconnect(); } }).observe(document.body, { childList: true, subtree: true }); });
    const agg2 = await pickPoint("any");
    if (agg2) { await clickAt(agg2); await sleep(900); }
    clickTimes.push(await f.evaluate(() => window.__p18ePanelT ? window.__p18ePanelT - window.__p18eClickT : null));
    s = await snap();
    check("node selected -> edge click: edge selected, node selection cleared", s.sel?.id === agg2?.id && (!s.nodes || s.nodes.length === 0), { sel: s.sel?.id, nodes: s.nodes });
    await clickAt(card); await sleep(800); s = await snap(); p = await panel();
    check("edge selected -> node click: node selected, edge selection cleared", !s.sel && !p, { sel: s.sel?.id ?? null, nodes: s.nodes });
  }
  // ---- Escape: selection first, then focus
  await reset();
  const agg3 = await pickPoint("any");
  if (agg3) { await clickAt(agg3); await sleep(800); } else notRun("Esc order");
  const focusBefore = (await snap()).focus;
  await page.keyboard.press("Escape"); await sleep(500); s = await snap();
  check("Esc clears the edge selection first", !s.sel, { sel: s.sel?.id ?? null });
  check("Esc did not clear the Focus at the same time", JSON.stringify(s.focus) === JSON.stringify(focusBefore), { before: focusBefore, after: s.focus });
  // ---- Focus + edge click: Focus unchanged
  const grp = await f.evaluate(() => { const cr = document.querySelector("canvas").getBoundingClientRect(); const g = window.__cogicWebglDebug.geometry().nodes.find((n) => n.kind !== "code" && n.collapsed && n.rect.x > cr.left && n.rect.y > cr.top && n.rect.x + n.rect.w < cr.right && n.rect.y + n.rect.h < cr.bottom); return g ? { x: g.rect.x + g.rect.w / 2, y: g.rect.y + g.rect.h * 0.7, id: g.id } : null; });
  if (grp) {
    await clickAt(grp); await sleep(2200);
    const fb = (await snap()).focus;
    const pt = await pickPoint("any");
    if (pt) {
      await clickAt(pt); await sleep(900); s = await snap();
      check("Focus active -> edge click: relation selected, Focus unchanged", s.sel?.id === pt.id && JSON.stringify(s.focus) === JSON.stringify(fb), { sel: s.sel?.id, focusBefore: fb, focusAfter: s.focus });
      await shot("focus-edge-detail");
      // member Focus toggle from the detail adds a relation to the focus
      const btn = f.locator(".panel--aggregate [data-focus-edge]").first();
      if (await btn.count()) { const id = await btn.getAttribute("data-focus-edge"); await btn.click(); await sleep(1500); s = await snap(); check("detail Focus toggle adds the relation to the Edge Focus", s.focus?.edges?.includes(id), { id, edges: s.focus?.edges }); await shot("focus-toggle"); }
      await page.keyboard.press("Escape"); await sleep(400); await page.keyboard.press("Escape"); await sleep(1500);
    }
  }
  // ---- level change: the selection moves to the same relation set or is cleared (never stale)
  if (process.env.LEVELS) {
    const pt = await pickPoint("aggregate") ?? await pickPoint("any");
    if (pt) {
      await clickAt(pt); await sleep(900);
      const before = (await snap()).sel;
      for (const view of process.env.LEVELS.split(",")) {
        await f.locator(`.viewOption[data-view="${view}"]`).click(); await sleep(2500);
        s = await snap(); p = await panel();
        const drawn = await f.evaluate(() => window.__cogicWebglDebug.routes().map((r) => r.id));
        const consistent = s.sel ? drawn.includes(s.sel.id) && p && p.count === s.sel.members.length && JSON.stringify(s.sel.members) === JSON.stringify(before.members) : !p;
        check(`level -> ${view}: selection kept on the same relations or cleared (${s.sel ? "kept" : "cleared"})`, consistent, { before: before?.id, after: s.sel?.id ?? null, panel: p?.count ?? null });
      }
    }
  }
  await reset();
  // ---- regeneration: the same relations stay selected
  if (process.env.REGEN) {
    const pt = await pickPoint("any");
    if (pt) {
      await clickAt(pt); await sleep(900);
      const before = (await snap()).sel;
      await f.getByRole("button", { name: "Generate", exact: true }).click();
      await sleep(6000);
      s = await snap(); p = await panel();
      check("Generate (a new analysis): relation selection cleared like the node selection (existing contract), no stale panel", !s.sel && !p && (!s.nodes || s.nodes.length === 0), { before: before?.id, after: s.sel?.id ?? null, nodes: s.nodes });
      await page.keyboard.press("Escape"); await sleep(500);
    }
  }
  // ---- filter change clears
  if (process.env.FILTER) {
    const pt = await pickPoint("any");
    if (pt) {
      await clickAt(pt); await sleep(900);
      const chip = f.locator(".filtersBar button, .chip", { hasText: "Functions" }).first();
      if (await chip.count()) { await chip.click(); await sleep(2000); s = await snap(); check("filter change clears the relation selection", !s.sel && !(await panel()), { sel: s.sel?.id ?? null }); const all = f.locator(".filtersBar button, .chip", { hasText: "All" }).first(); if (await all.count()) { await all.click(); await sleep(2000); } }
    }
  }
  return { checks, clickMs: clickTimes, tip };
};
