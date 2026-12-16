const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=/tmp/claude-0/s/858906244522/scratchpad/sim/hd.mjpeg'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera'] });
  const p = await ctx.newPage(); const errs=[]; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.click('#startBtn'); await p.waitForTimeout(11000);
  console.log(await p.evaluate(() => { const d=document.getElementById('diag'); return d ? [d.hidden, d.textContent, getComputedStyle(d).display] : 'none'; }), errs);
  await p.screenshot({ path: '/tmp/claude-0/s/858906244522/scratchpad/diag.png' });
  await b.close();
})();
