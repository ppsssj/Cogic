// Rapidly retarget levels while index/refinement work is pending; a clean index must never contain stale entries.
export default async ({ f, sleep }) => {
  await f.evaluate(() => { window.__cogicPerf = { A1: true, E1: true, C1: true, C2: true, C3: true }; });
  const result = await f.evaluate(async () => {
    const samples = [];
    const record = () => samples.push(window.__cogicWebglDebug.routeModes());
    for (let i = 0; i < 30; i++) {
      document.querySelector(`.viewOption[data-view="${i % 2 ? 'symbol' : 'file'}"]`).click();
      await new Promise((resolve) => setTimeout(resolve, 60));
      record();
    }
    for (let i = 0; i < 100; i++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      record();
      const m = samples[samples.length - 1];
      if (!m.transition && !m.hitDirty && !m.motion) break;
    }
    return { samples, invalidClean: samples.filter((s) => !s.hitDirty && s.hitStale > 0).length };
  });
  await sleep(1000);
  result.after = await f.evaluate(() => window.__cogicWebglDebug.routeModes());
  await f.evaluate(() => { window.__cogicPerf = undefined; });
  return result;
};
