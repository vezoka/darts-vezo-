// dump the detector's per-tick motion trace and analyzer notes around a window of seconds
const { chromium } = require('playwright');
const [name = 'noisy', secs = '28', from = '19', to = '27'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=/tmp/claude-0/s/858906244522/scratchpad/sim/${name}.mjpeg`] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera'] });
  const p = await ctx.newPage();
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.evaluate(() => { window.DP_CFG = { trace: true }; });
  const t0 = await p.evaluate(() => performance.now());
  await p.click('#startBtn');
  await p.waitForTimeout(+secs * 1000);
  const r = await p.evaluate(() => ({ tr: DP.det.trace, ev: DP.det.debug.ev, log: DP.log.filter(l => l[1] === 'det').map(l => l.slice(0, 5)) }));
  const T = v => ((v - t0) / 1000).toFixed(2);
  for (const x of r.tr) { const t = (x[0] - t0) / 1000; if (t >= +from && t <= +to) console.log(T(x[0]), x.slice(1).join(' ')); }
  r.ev.forEach(e => console.log('EV', T(e.t), JSON.stringify(e)));
  console.log(JSON.stringify(r.log.map(l => [T(l[0]), ...l.slice(2)])));
  await b.close();
})();
