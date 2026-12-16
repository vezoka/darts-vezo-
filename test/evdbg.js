const { chromium } = require('playwright');
const [name = 'led', secs = '16'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=/tmp/claude-0/s/858906244522/scratchpad/sim/${name}.mjpeg`] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera'] });
  const p = await ctx.newPage();
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.click('#startBtn');
  await p.waitForTimeout(+secs * 1000);
  const r = await p.evaluate(() => ({ ev: DP.det.debug.ev, log: DP.log.filter(l => l[1] === 'det').map(l => l.slice(0, 5)), minA: DP.det.minA, maxA: DP.det.maxA }));
  console.log('minA', Math.round(r.minA), 'maxA', Math.round(r.maxA));
  r.ev.forEach(e => console.log(JSON.stringify(e)));
  console.log(JSON.stringify(r.log));
  await b.close();
})();
