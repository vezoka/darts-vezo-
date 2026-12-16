const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=/tmp/claude-0/s/858906244522/scratchpad/sim/led.mjpeg'] });
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, permissions: ['camera'] });
  const p = await ctx.newPage();
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.evaluate(c => { window.DP_CFG = JSON.parse(c); }, process.argv[2] || '{}'); await p.click('#startBtn'); await p.waitForTimeout(4000);
  const r = await p.evaluate(() => new Promise(res => {
    const det = DP.det; const og = det.grab.bind(det), orun = det.run.bind(det);
    let gl = 0, gn = 0, gh = 0, hn = 0, rn = 0, rt = 0;
    det.grab = (cv, cx) => { const t0 = performance.now(); const d = og(cv, cx); const dt = performance.now() - t0; if (cv === det.lo) { gl += dt; gn++; } else { gh += dt; hn++; } return d; };
    det.run = c => { const t0 = performance.now(); orun(c); rt += performance.now() - t0; rn++; };
    setTimeout(() => res({ loGrab: +(gl / gn).toFixed(2), n: gn, hiGrab: +(gh / Math.max(1, hn)).toFixed(2), hn, runAvg: +(rt / Math.max(1, rn)).toFixed(2), lo: [det.lo.width, det.lo.height], hi: [det.hi.width, det.hi.height] }), 8000);
  }));
  console.log(JSON.stringify(r));
  await b.close();
})();
