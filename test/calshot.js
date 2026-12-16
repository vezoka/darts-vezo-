const { chromium } = require('playwright');
const DIR = '/tmp/claude-0/s/858906244522/scratchpad/';
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${DIR}sim/noisy.mjpeg`] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ['camera'] });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.click('#pPlus'); await p.fill('#pList input[data-i="0"]', 'Anna'); await p.fill('#pList input[data-i="1"]', 'Bence'); await p.fill('#pList input[data-i="2"]', 'Csilla');
  await p.click('#startBtn');
  await p.waitForTimeout(3000);
  await p.click('#calBtn');
  await p.waitForTimeout(2500);
  await p.screenshot({ path: DIR + 'shots/calib.png' });
  // drag a handle a bit to show the loupe
  const h = await p.evaluate(() => { const c = document.querySelector('#calCv').getBoundingClientRect(); return [c.left, c.top]; });
  await p.click('#calDone'); await p.waitForTimeout(9000);
  await p.screenshot({ path: DIR + 'shots/game_cam_dart.png' });
  await p.click('.dslot[data-i="0"]'); await p.waitForTimeout(400);
  await p.screenshot({ path: DIR + 'shots/game_correct.png' });
  console.log(errs.join('\n') || 'no errors', await p.evaluate(() => DP.status));
  await b.close();
})();
