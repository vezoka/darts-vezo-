const { chromium } = require('playwright');
const [name = 'noisy', secs = '16'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=/tmp/claude-0/s/858906244522/scratchpad/sim/${name}.mjpeg`] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera'] });
  const p = await ctx.newPage();
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.click('#startBtn');
  const t0 = Date.now();
  while (Date.now() - t0 < +secs * 1000) {
    await p.waitForTimeout(1000);
    const s = await p.evaluate(() => { const d = DP.det; return { st: DP.status, mode: d && d.mode, cal: DP.calib.state, reason: DP.calib.reason, motion: d && +d.motion.toFixed(4), noise: d && +d.noise.toFixed(1), quiet: d && d.quiet, dirty: d && d.dirty, person: d && d.person, big: d && d.bigFrames, dmed: d && d.dmed, area: d && d.debug.lastArea, minA: d && Math.round(d.minA) }; });
    console.log(Math.round((Date.now() - t0) / 1000), JSON.stringify(s));
  }
  console.log(JSON.stringify(await p.evaluate(() => DP.log.slice(-25))));
  await b.close();
})();
