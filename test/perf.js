const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=/tmp/claude-0/s/858906244522/scratchpad/sim/led.mjpeg'] });
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, permissions: ['camera'] });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.click('#startBtn'); await p.waitForTimeout(3000);
  // measure main-thread time spent in detector ticks and long tasks over 12 s
  const r = await p.evaluate(() => new Promise(res => {
    const det = DP.det, orig = det.tick.bind(det); let tt = 0, tn = 0, tmax = 0;
    det.tick = () => { const t0 = performance.now(); orig(); const d = performance.now() - t0; tt += d; tn++; tmax = Math.max(tmax, d); };
    const long = []; try { new PerformanceObserver(l => l.getEntries().forEach(e => long.push(Math.round(e.duration)))).observe({ type: 'longtask', buffered: false }); } catch (e) {}
    let frames = 0, worst = 0, last = performance.now(); const f = t => { frames++; worst = Math.max(worst, t - last); last = t; if (t - start < 12000) requestAnimationFrame(f); else res({ tickAvg: +(tt / tn).toFixed(2), tickMax: +tmax.toFixed(1), ticks: tn, evalMs: det.debug.evalMs, fps: +(frames / 12).toFixed(1), worstFrameMs: Math.round(worst), longTasks: long }); };
    const start = performance.now(); requestAnimationFrame(f);
  }));
  console.log(JSON.stringify(r)); console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
