import hit from './hit-bench.mjs';
// Match the T650 fully expanded state before the transition query experiment.
export default async (tools) => {
  const { f, page, sleep } = tools;
  await f.locator('.viewOption[data-view="symbol"]').click(); await sleep(1500);
  for (let pass=0;pass<12;pass++) {
    await f.locator('.cgWebglKeyboard button').first().focus();
    const closed = await f.evaluate(() => [...document.querySelectorAll('.cgWebglKeyboard button')].filter((b) => b.value.startsWith('group:') && b.getAttribute('aria-expanded') === 'false').map((b) => b.value));
    if (!closed.length) break;
    for (const value of closed.slice(0,40)) { await f.locator(`.cgWebglKeyboard button[value=${JSON.stringify(value)}]`).focus(); await page.keyboard.press('Enter'); await f.evaluate(() => document.activeElement?.blur?.()); }
    await sleep(500);
  }
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await f.locator('.canvasControls button[title="Fit Graph"]').first().click(); await sleep(1500);
  const state = await f.evaluate(() => ({ routes: window.__cogicWebglDebug.routes().length, hit: window.__cogicWebglStats.edgeHit }));
  return { state, configs: await hit(tools) };
};
