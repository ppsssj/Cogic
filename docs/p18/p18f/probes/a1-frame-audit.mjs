// Audit build only. Before sampling: identical Float32 arrays and exact angle/length versus a fresh P18-E tessellation;
// endpoint tolerance 0.01 world units for Float32 position rounding. This checks commands, not port derivation or pixels.
export default async ({ f, page, sleep }) => {
  await f.evaluate(() => { window.__cogicPerf={A1:true}; window.__cogicA1Audit={edges:0,mismatch:0,startError:0,endError:0}; });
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
  await f.evaluate(() => { window.__cogicA1Audit={edges:0,mismatch:0,startError:0,endError:0}; });
  for (let i=0;i<5;i++) for (const v of ['file','symbol']) {
    await f.locator(`.viewOption[data-view="${v}"]`).click();
    await sleep(150);
    for (let n=0;n<100;n++) { if (!await f.evaluate(() => window.__cogicWebglStats.transitions.active)) break; await sleep(100); }
    await sleep(300);
  }
  await sleep(1500);
  return f.evaluate(() => ({audit:window.__cogicA1Audit, rest:window.__cogicWebglDebug.routeModes()}));
};
