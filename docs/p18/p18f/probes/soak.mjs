// FINAL: 30 File/Symbol round trips; live JS heap is not GC-controlled.
export default async ({ f, page, sleep }) => {
  const flags = process.env.FLAGS ? JSON.parse(process.env.FLAGS) : { A1: true, E1: true, C1: true, C2: true, C3: true };
  await f.evaluate((value) => { window.__cogicPerf = value; }, flags);
  const sample = async (round) => f.evaluate((round) => ({
    round,
    heap: performance.memory ? { used: performance.memory.usedJSHeapSize, total: performance.memory.totalJSHeapSize } : null,
    modes: window.__cogicWebglDebug.routeModes(),
    stats: JSON.parse(JSON.stringify({ transitions: window.__cogicWebglStats.transitions, edgeHit: window.__cogicWebglStats.edgeHit })),
  }), round);
  const idle = async () => {
    for (let i = 0; i < 100; i++) {
      if (!await f.evaluate(() => window.__cogicWebglStats.transitions.active)) break;
      await sleep(100);
    }
    await sleep(600);
  };
  await f.locator('.viewOption[data-view="symbol"]').click(); await idle();
  for (let pass = 0; pass < 12; pass++) {
    await f.locator('.cgWebglKeyboard button').first().focus();
    const closed = await f.evaluate(() => [...document.querySelectorAll('.cgWebglKeyboard button')]
      .filter((b) => b.value.startsWith('group:') && b.getAttribute('aria-expanded') === 'false').map((b) => b.value));
    if (!closed.length) break;
    for (const value of closed.slice(0, 40)) {
      await f.locator(`.cgWebglKeyboard button[value=${JSON.stringify(value)}]`).focus();
      await page.keyboard.press('Enter');
      await f.evaluate(() => document.activeElement?.blur?.());
    }
    await idle();
  }
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await idle();
  await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await idle();
  const samples = [await sample(0)];
  for (let round = 1; round <= 30; round++) {
    for (const level of ["file", "symbol"]) { await f.locator(`.viewOption[data-view="${level}"]`).click(); await idle(); }
    if ([5, 10, 20, 30].includes(round)) { await sleep(1500); samples.push(await sample(round)); }
  }
  await f.evaluate(() => { window.__cogicPerf = undefined; });
  return { flags, samples, note: "Heap readings are not forced-GC measurements and do not measure GPU execution time." };
};
