// Observational snapshots only. The stable-edge classification is not a frame-by-frame identity audit.
export default async ({f,page,sleep}) => {
  const idle=async()=>{for(let i=0;i<100;i++){if(!await f.evaluate(()=>window.__cogicWebglStats?.transitions.active))break;await sleep(100)}await sleep(1200)};
  await f.locator('.viewOption[data-view="symbol"]').click(); await idle();
  if(process.env.EXPAND_ALL==='1') {
    for(let pass=0;pass<12;pass++){
      await f.locator('.cgWebglKeyboard button').first().focus();
      const ids=await f.evaluate(()=>[...document.querySelectorAll('.cgWebglKeyboard button')].filter(b=>b.value.startsWith('group:')&&b.getAttribute('aria-expanded')==='false').map(b=>b.value));
      if(!ids.length)break;
      for(const id of ids.slice(0,40)){await f.locator(`.cgWebglKeyboard button[value=${JSON.stringify(id)}]`).focus();await page.keyboard.press('Enter');await f.evaluate(()=>document.activeElement?.blur?.())}await idle();
    }
    await page.keyboard.press('Escape');await page.keyboard.press('Escape');await idle();
  }
  await f.locator('.canvasControls button[title="Fit Graph"]').first().click();await idle();
  const snap=()=>f.evaluate(()=>({routes:window.__cogicWebglDebug.routes(),geometry:window.__cogicWebglDebug.geometry(),stats:JSON.parse(JSON.stringify(window.__cogicWebglStats.transitions))}));
  const symbol=await snap(); await f.locator('.viewOption[data-view="file"]').click();await idle();const file=await snap();
  const capabilities=await f.evaluate(()=>{const c=document.querySelector('canvas'),g=c.getContext('webgl2')||c.getContext('webgl');if(!g)return {available:false};return {available:true,version:g.getParameter(g.VERSION),vendor:g.getParameter(g.VENDOR),renderer:g.getParameter(g.RENDERER),maxAttributes:g.getParameter(g.MAX_VERTEX_ATTRIBS),timerQuery:!!(g.getExtension('EXT_disjoint_timer_query_webgl2')||g.getExtension('EXT_disjoint_timer_query')),instancing:typeof g.drawArraysInstanced==='function'||!!g.getExtension('ANGLE_instanced_arrays')};});
  return {symbol,file,capabilities};
};
