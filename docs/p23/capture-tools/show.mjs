// P17-DOCS-R2 showcase input: human-like, deadline-paced pointer motion (eased, slightly arced), clicks, double-clicks,
// drags that stay inside the canvas (a release outside the webview would leave the drag latched), smooth wheel gestures.
// Every pointer position and click is recorded in ctx.track / ctx.clicks for the cursor overlay.
import { sleep } from "./cap.mjs";

const now = () => Date.now();
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const mark = (ctx, x, y, extra = {}) => { ctx.cursor.x = x; ctx.cursor.y = y; if (ctx.track) ctx.track.push({ t: now() - ctx.t0, x, y, ...extra }); };

/** Pointer glide to (x, y) over `ms`, on a gentle arc, paced against the clock (16 ms steps). */
export async function glide(ctx, x, y, ms = 700, { arc = 0.12 } = {}) {
  // Time-based: each step places the pointer where it should be at that moment, so the glide ends on time however
  // long a single input round trip takes.
  const x0 = ctx.cursor.x, y0 = ctx.cursor.y;
  const dx = x - x0, dy = y - y0, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const bow = Math.min(60, len * arc);
  const t0 = now();
  for (;;) {
    const t = Math.min(1, (now() - t0) / ms), e = ease(t), b = Math.sin(Math.PI * t) * bow;
    const px = x0 + dx * e + nx * b, py = y0 + dy * e + ny * b;
    mark(ctx, px, py);
    await ctx.page.mouse.move(px, py);
    if (t >= 1) break;
    await sleep(8);
  }
}

export async function press(ctx, { modifiers = [] } = {}) {
  for (const m of modifiers) await ctx.page.keyboard.down(m);
  if (ctx.clicks) ctx.clicks.push(now() - ctx.t0);
  await ctx.page.mouse.down(); await sleep(80); await ctx.page.mouse.up();
  for (const m of modifiers) await ctx.page.keyboard.up(m);
}

export async function clickAt(ctx, x, y, ms = 700, opts = {}) { await glide(ctx, x, y, ms); await sleep(120); await press(ctx, opts); }

export async function dblclickAt(ctx, x, y, ms = 700) {
  await glide(ctx, x, y, ms); await sleep(140);
  if (ctx.clicks) { ctx.clicks.push(now() - ctx.t0); ctx.clicks.push(now() - ctx.t0 + 120); }
  await ctx.page.mouse.dblclick(x, y, { delay: 60 });
}

/** Drag from the current pointer position by (dx, dy) over `ms`; the whole path must stay inside `box`. */
export async function drag(ctx, dx, dy, ms, box) {
  const x0 = ctx.cursor.x, y0 = ctx.cursor.y, x1 = x0 + dx, y1 = y0 + dy;
  const inside = (x, y) => x > box.x + 6 && x < box.x + box.width - 6 && y > box.y + 6 && y < box.y + box.height - 6;
  if (!inside(x0, y0) || !inside(x1, y1)) throw new Error(`drag would leave the canvas: ${Math.round(x0)},${Math.round(y0)} -> ${Math.round(x1)},${Math.round(y1)}`);
  await ctx.page.mouse.down(); await sleep(60);
  const t0 = now();
  for (;;) {
    const t = Math.min(1, (now() - t0) / ms), e = ease(t);
    const px = x0 + dx * e, py = y0 + dy * e;
    mark(ctx, px, py, { down: true });
    await ctx.page.mouse.move(px, py);
    if (t >= 1) break;
    await sleep(8);
  }
  await sleep(40); await ctx.page.mouse.up();
}

/** Smooth wheel gesture: total delta spread over `ms` in small, evenly paced steps (like a trackpad / smooth wheel). */
export async function zoomGesture(ctx, total, ms, { stepDelta = 20, until = null } = {}) {
  // Time-based: the cumulative delta follows the clock; each loop sends what is due (in stepDelta-sized wheel events).
  const sign = Math.sign(total), abs = Math.abs(total);
  const t0 = now();
  let sent = 0;
  while (sent < abs) {
    const due = Math.min(abs, abs * Math.min(1, (now() - t0) / ms));
    while (sent + stepDelta <= due + 1e-9 && sent < abs) { await ctx.page.mouse.wheel(0, sign * stepDelta); sent += stepDelta; }
    if (until && (await until())) return sent;
    if (now() - t0 > ms && sent < abs) { await ctx.page.mouse.wheel(0, sign * stepDelta); sent += stepDelta; }
    await sleep(12);
  }
  return sent;
}

/** A short, slightly irregular reading pause. */
export const linger = (ms) => sleep(ms + Math.round((Math.random() - 0.5) * ms * 0.15));
