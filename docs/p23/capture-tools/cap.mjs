// P17-DOCS capture helpers: attach to the isolated capture window over CDP, drive it with real input, and record frames
// (screenshots + the commanded cursor position) for GIF assembly. Never closes the window.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE ?? "C:\\dev\\p13\\review-workbench\\node_modules\\playwright-core");

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const OUT = "C:/Users/SCH/AppData/Local/Temp/claude/s/386483576929/scratchpad/frames";

export async function attach(port = Number(process.env.CDP_PORT ?? 9334)) {
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes("workbench"));
  await page.locator(".monaco-workbench").waitFor({ timeout: 60000 });
  const ctx = { browser, page, cursor: { x: 800, y: 470, down: false }, frame: null };
  return ctx;
}

export async function cogicFrame(ctx, timeout = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    for (const f of ctx.page.frames()) {
      if (!f.url().startsWith("vscode-webview://")) continue;
      if (await f.locator('select[aria-label="Graph depth"]').count().catch(() => 0)) { ctx.frame = f; return f; }
    }
    await sleep(400);
  }
  throw new Error("Cogic webview not found");
}

/** Offset from the Cogic frame's client coordinates to page coordinates. */
export async function frameOffset(ctx) {
  const el = ctx.frame.locator("body");
  const box = await el.boundingBox();
  const inner = await ctx.frame.evaluate(() => document.body.getBoundingClientRect().toJSON());
  return { dx: box.x - inner.x, dy: box.y - inner.y };
}

/** Smooth, human-speed pointer move (ease in-out), tracked for the cursor overlay. */
export async function moveTo(ctx, x, y, ms = 650) {
  const { x: x0, y: y0 } = ctx.cursor;
  const steps = Math.max(8, Math.round(ms / 16));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps; const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const nx = x0 + (x - x0) * e, ny = y0 + (y - y0) * e;
    ctx.cursor.x = nx; ctx.cursor.y = ny;
    if (ctx.track) ctx.track.push({ t: Date.now() - ctx.t0, x: nx, y: ny });
    await ctx.page.mouse.move(nx, ny);
    await sleep(ms / steps);
  }
}

export async function click(ctx, x, y, { ms = 650, modifiers = [] } = {}) {
  await moveTo(ctx, x, y, ms);
  for (const m of modifiers) await ctx.page.keyboard.down(m);
  ctx.cursor.down = true; ctx.cursor.clickAt = Date.now();
  if (ctx.clicks) ctx.clicks.push(Date.now() - ctx.t0);
  await ctx.page.mouse.down(); await sleep(70); await ctx.page.mouse.up();
  ctx.cursor.down = false;
  for (const m of modifiers) await ctx.page.keyboard.up(m);
}

export async function wheel(ctx, dy, times, gap = 140) {
  for (let i = 0; i < times; i++) { await ctx.page.mouse.wheel(0, dy); await sleep(gap); }
}

/** Center of an element (page coordinates). */
export async function center(locator) {
  const b = await locator.boundingBox();
  if (!b) throw new Error("element not visible");
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

/** A WebGL card's title point in page coordinates (from the scene's own geometry). */
export async function cardPoint(ctx, match) {
  const o = await frameOffset(ctx);
  const n = await ctx.frame.evaluate((m) => {
    const g = window.__cogicWebglDebug?.geometry?.();
    if (!g) return null;
    const re = new RegExp(m);
    const node = g.nodes.find((x) => re.test(x.title) || re.test(x.id));
    return node ? { rect: node.rect, title: node.title } : null;
  }, match);
  if (!n) throw new Error(`card ${match} not drawn`);
  return { x: n.rect.x + Math.min(n.rect.w * 0.5, 90) + o.dx, y: n.rect.y + Math.min(14, n.rect.h / 2) + o.dy, rect: n.rect, title: n.title };
}

/** Records frames until stop() is called. */
/**
 * Records with Chromium's screencast (a frame each time the compositor draws a changed screen ??every animation frame,
 * not a fixed screenshot rate) plus the pointer track (every commanded position and click). make_gif.py renders a fixed
 * frame-rate timeline from both, so the cursor moves smoothly even while the screen itself is static.
 */
export function recordCdp(ctx, name, { quality = 90 } = {}) {
  const dir = path.join(OUT, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const frames = [];
  const t0 = Date.now();
  ctx.track = [{ t: 0, x: ctx.cursor.x, y: ctx.cursor.y }];
  ctx.clicks = [];
  ctx.t0 = t0;
  let session = null, i = 0, last = null;
  const started = (async () => {
    session = await ctx.page.context().newCDPSession(ctx.page);
    const vp = await ctx.page.evaluate(() => [window.innerWidth, window.innerHeight]);
    session.on("Page.screencastFrame", async (ev) => {
      const t = Date.now() - t0;
      const file = path.join(dir, `f${String(i++).padStart(5, "0")}.jpg`);
      fs.writeFileSync(file, Buffer.from(ev.data, "base64"));
      frames.push({ file: path.basename(file), t });
      last = file;
      session.send("Page.screencastFrameAck", { sessionId: ev.sessionId }).catch(() => {});
    });
    await session.send("Page.startScreencast", { format: "jpeg", quality, maxWidth: vp[0], maxHeight: vp[1], everyNthFrame: 1 });
  })();
  return {
    t0,
    now: () => Date.now() - t0,
    async stop(hold = 0) {
      if (hold) await sleep(hold);
      await started;
      await session.send("Page.stopScreencast").catch(() => {});
      await sleep(200);
      // a final full screenshot, so the last state is exact even if the compositor sent nothing new
      const endFile = path.join(dir, `f${String(i++).padStart(5, "0")}.jpg`);
      await ctx.page.screenshot({ path: endFile, type: "jpeg", quality }).catch(() => {});
      frames.push({ file: path.basename(endFile), t: Date.now() - t0 });
      void last;
      fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify({ name, frames, track: ctx.track, clicks: ctx.clicks, viewport: await ctx.page.evaluate(() => [window.innerWidth, window.innerHeight]) }, null, 1));
      ctx.track = null; ctx.clicks = null;
      return { dir, count: frames.length, ms: Date.now() - t0 };
    },
  };
}

export async function shot(ctx, file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await ctx.page.screenshot({ path: file });
  return file;
}

/** Runs a palette command only when it is the focused row (exact label); otherwise Escape and an error. */
export async function command(ctx, label) {
  const page = ctx.page;
  await page.keyboard.press("Control+Shift+P");
  const input = page.locator(".quick-input-widget input.input");
  await input.waitFor({ state: "visible", timeout: 10000 });
  await input.fill(">" + label);
  let focused = "";
  for (let i = 0; i < 40; i++) {
    await sleep(200);
    focused = (await page.locator(".quick-input-list .monaco-list-row.focused .label-name").first().innerText().catch(() => "")).replace(/\s+/g, " ").trim();
    if (focused === label) break;
  }
  if (focused !== label) { await page.keyboard.press("Escape"); throw new Error(`palette row was ${JSON.stringify(focused)}, not ${label}`); }
  await page.keyboard.press("Enter");
}

export async function dismissPopups(ctx) {
  const page = ctx.page;
  for (let i = 0; i < 6; i++) {
    const overlay = page.locator(".onboarding-a-overlay.visible");
    if (!(await overlay.count())) break;
    await page.keyboard.press("Escape"); await sleep(500);
  }
  for (let i = 0; i < 5; i++) {
    const close = page.locator(".notification-toast .codicon-notifications-clear").first();
    if (!(await close.count())) break;
    await close.click().catch(() => {}); await sleep(300);
  }
}

export function done() { process.exit(0); }

const FFMPEG = "C:/Users/SCH/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-8.0.1-full_build/bin/ffmpeg.exe";
/** Real-time desktop capture (gdigrab) of the maximised window; the OS cursor is hidden and drawn later from the pointer track. */
export function record(ctx, name, { fps = 30, size = "1920x1032" } = {}) {
  const dir = path.join(OUT, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const t0 = Date.now();
  ctx.track = [{ t: 0, x: ctx.cursor.x, y: ctx.cursor.y }];
  ctx.clicks = [];
  ctx.t0 = t0;
  const master = path.join(dir, "master.mp4");
  const ff = spawn(FFMPEG, ["-hide_banner", "-y", "-use_wallclock_as_timestamps", "1", "-f", "gdigrab", "-framerate", String(fps), "-draw_mouse", "0", "-offset_x", "0", "-offset_y", "0", "-video_size", size, "-i", "desktop",
    "-vf", "showinfo,setpts=PTS-STARTPTS", "-r", String(fps), "-fps_mode", "cfr", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "14", "-pix_fmt", "yuv420p", master], { stdio: ["pipe", "ignore", "pipe"] });
  let firstPts = null, log = "";
  ff.stderr.on("data", (d) => { const t = d.toString(); log += t.slice(-4000); if (firstPts === null && /pts_time:/.test(t)) firstPts = Date.now(); });
  const exited = new Promise((r) => ff.on("exit", r));
  return {
    t0, now: () => Date.now() - t0,
    async stop(hold = 0) {
      if (hold) await sleep(hold);
      ff.stdin.write("q"); await exited;
      const videoStart = firstPts;
      fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify({ name, master, t0, videoStartEpoch: videoStart, offsetMs: videoStart === null ? null : videoStart - t0, track: ctx.track, clicks: ctx.clicks, fps, size, log: log.slice(-600) }, null, 1));
      ctx.track = null; ctx.clicks = null;
      return { dir, ms: Date.now() - t0, offsetMs: videoStart === null ? null : videoStart - t0 };
    },
  };
}
