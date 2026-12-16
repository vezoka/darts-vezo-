const { chromium } = require('playwright');
const DIR = '/tmp/claude-0/s/858906244522/scratchpad/shots/v2_';
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=/tmp/claude-0/s/858906244522/scratchpad/sim/hd.mjpeg`] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ['camera'] });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.click('.segc[data-k="start"] button[data-v="301"]');
  await p.click('#startBtn'); await p.waitForTimeout(2500);
  await p.click('#calBtn'); await p.waitForTimeout(1500);
  await p.screenshot({ path: DIR + 'calib.png' });
  await p.click('#calCancel'); await p.waitForTimeout(300);
  // play a quick 301 leg by keypad
  await p.click('#kbdBtn');
  const k = async (m, s) => { await p.click(`#mult [data-m="${m}"]`); await p.click(`#keys [data-s="${s}"]`); };
  for (const t of [[[3,20],[3,20],[3,20]], [[1,5],[1,1],[1,20]], [[3,20],[3,19],[1,1]], [[1,1],[1,1],[1,1]]]) { for (const [m,s] of t) await k(m,s); await p.click('#keys [data-a="next"]'); }
  await k(1, 1); await k(2, 1); await p.waitForTimeout(1200);
  await p.screenshot({ path: DIR + 'legwin.png' });
  console.log(errs.join('\n') || 'no errors', await p.evaluate(() => JSON.stringify(DP.state.remaining)));
  await b.close();
})();
