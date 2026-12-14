import assert from "node:assert/strict";

const sort = values => [...values].sort();

export function assertBadgeEvidence(evidence, expected) {
  const { renderer, displayed, reached, before, after, input, inspectorMembers, inspectorCount } = evidence;
  assert.equal(renderer, expected.renderer, "renderer evidence belongs to a different renderer");
  assert.equal(displayed, true, "badge was not visible at the probe point");
  assert.equal(reached, true, "probe point did not reach the badge");
  assert.equal(input, "native-pointer", "missing native pointer evidence");
  assert.notEqual(before?.id, expected.id, "starting selection was already the expected badge");
  assert.equal(after?.id, expected.id, "wrong relation selected");
  assert.equal(after.kind, expected.kind);
  assert.deepEqual(sort(after.members), sort(expected.members));
  assert.deepEqual(sort(inspectorMembers), sort(expected.members));
  assert.equal(inspectorCount, expected.members.length);
}

/** Geometry probe only. Coordinates returned below are browser page coordinates, even inside an iframe. */
export async function probeBadge(frame, expected) {
  if (expected.renderer === "webgl") {
    const canvas = frame.locator('.cgWebgl[data-renderer="webgl"] canvas');
    assert.equal(await canvas.count(), 1, "WebGL canvas selector or renderer is unavailable");
    const bounds = await canvas.boundingBox();
    assert.ok(bounds, "WebGL canvas is outside the layout");
    const probe = await canvas.evaluate((element, id) => {
      const debug = window.__cogicWebglDebug;
      if (!debug?.geometry || !debug.hitAt) return null;
      const badge = debug.geometry().badges.find(item => item.id === id);
      if (!badge) return { displayed: false, reached: false, point: null };
      const { x, y, w, h } = badge.rect;
      const center = { x: x + w / 2, y: y + h / 2 };
      const view = element.getBoundingClientRect();
      const inside = center.x >= view.left && center.x < view.right && center.y >= view.top && center.y < view.bottom;
      const hit = inside ? debug.hitAt(center.x, center.y) : null;
      return {
        displayed: !badge.covered && inside,
        reached: document.elementFromPoint(center.x, center.y) === element && hit?.type === "badge" && hit.id === id,
        hit: hit ? { type: hit.type, id: hit.id } : null,
        point: { x: center.x - view.left, y: center.y - view.top },
      };
    }, expected.id);
    assert.ok(probe, "WebGL read-only geometry/hit probe is unavailable");
    return {
      ...probe, coordinateSource: "WebGL debug geometry + native client rectangle",
      point: probe.point ? { x: bounds.x + probe.point.x, y: bounds.y + probe.point.y } : null,
    };
  }
  assert.equal(expected.renderer, "reactflow");
  assert.equal(await frame.locator(".react-flow.cgCompat").count(), 1, "React Flow compatibility renderer unavailable");
  assert.ok(expected.accessibleName, "fixture must supply the exact badge accessible name");
  const badge = frame.getByRole("button", { name: expected.accessibleName, exact: true });
  assert.equal(await badge.count(), 1, "React Flow badge lookup is absent or ambiguous");
  const bounds = await badge.boundingBox();
  if (!bounds) return { displayed: false, reached: false, point: null, coordinateSource: "React Flow DOM" };
  const probe = await badge.evaluate(element => {
    const r = element.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    const style = getComputedStyle(element);
    const pane = element.closest(".react-flow")?.getBoundingClientRect();
    const overlapsViewport = r.right > Math.max(0, pane?.left ?? 0) &&
      r.bottom > Math.max(0, pane?.top ?? 0) &&
      r.left < Math.min(innerWidth, pane?.right ?? innerWidth) &&
      r.top < Math.min(innerHeight, pane?.bottom ?? innerHeight);
    return {
      displayed: overlapsViewport && r.width > 0 && r.height > 0 &&
        style.visibility === "visible" && Number(style.opacity) > 0,
      reached: !!hit && element.contains(hit) && style.pointerEvents !== "none",
      covered: element.hasAttribute("data-covered"),
    };
  });
  return { ...probe, point: { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }, coordinateSource: "React Flow DOM" };
}

/** Use after the driver has reached a stable, unselected fixture view. Nothing is selected through a debug hook. */
export async function clickVisibleBadge(frame, page, expected) {
  const initial = await frame.evaluate(() => {
    const snapshot = window.__CODEGRAPH_WEBVIEW_DEBUG__?.canvasSnapshot?.();
    return snapshot ? { renderer: snapshot.renderer, selected: snapshot.selectedRelation } : null;
  });
  assert.equal(initial?.renderer, expected.renderer, "read-only canvas snapshot missing or wrong renderer");
  const before = initial.selected;
  const probe = await probeBadge(frame, expected);
  assert.ok(probe.displayed && probe.reached && probe.point, "badge visible-pointer precondition failed");
  assert.notEqual(before?.id, expected.id, "clear selection through the product UI before this case");
  await page.mouse.click(probe.point.x, probe.point.y);
  await frame.waitForFunction(id => window.__CODEGRAPH_WEBVIEW_DEBUG__?.canvasSnapshot?.()?.selectedRelation?.id === id, expected.id);
  const observed = await frame.evaluate(() => {
    const panel = document.querySelector(".panel--aggregate");
    const snapshot = window.__CODEGRAPH_WEBVIEW_DEBUG__?.canvasSnapshot?.();
    return {
      renderer: snapshot?.renderer,
      after: snapshot?.selectedRelation ?? null,
      inspectorCount: Number(panel?.getAttribute("data-relation-count")),
      inspectorMembers: [...(panel?.querySelectorAll("[data-edge-id]") ?? [])].map(el => el.getAttribute("data-edge-id")),
    };
  });
  const evidence = { ...probe, ...observed, before, input: "native-pointer" };
  assertBadgeEvidence(evidence, expected);
  return evidence;
}
