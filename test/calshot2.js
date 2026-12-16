const { chromium } = require('playwright');
const DIR = '/tmp/claude-0/s/858906244522/scratchpad/shots/v6_';
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=/tmp/claude-0/s/858906244522/scratchpad/sim/noisy.mjpeg'] });
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, permissions: ['camera'] });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.click('#startBtn'); await p.waitForTimeout(250);
  await p.click('#calBtn'); await p.waitForTimeout(300);
  await p.screenshot({ path: DIR + 'cal_search.png' });
  const t0 = Date.now(); let closed = false;
  while (Date.now() - t0 < 6000) { await p.waitForTimeout(150); if (await p.evaluate(() => document.querySelector('#calib').hidden)) { closed = true; break; } if (Date.now() - t0 > 700 && Date.now() - t0 < 900) await p.screenshot({ path: DIR + 'cal_found.png' }); }
  console.log('calibration screen closed by itself:', closed, 'after', Date.now() - t0, 'ms; status:', await p.evaluate(() => DP.status));
  await p.click('#calBtn'); await p.waitForTimeout(500); await p.click('#calEdit'); await p.waitForTimeout(300);
  await p.screenshot({ path: DIR + 'cal_edit.png' });
  console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
