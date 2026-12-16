// Run the app against a synthetic camera feed.  node run.js name [seconds]
const { chromium } = require('playwright');
const fs = require('fs');
const [name = 'side', secs = '40', cfg = '{}'] = process.argv.slice(2);
const DIR = '/tmp/claude-0/s/858906244522/scratchpad/sim/';
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${DIR}${name}.mjpeg`] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, permissions: ['camera'] });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push('pageerror ' + e.message));
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ' ' + m.text()); });
  await p.goto('http://localhost:8765/');
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.evaluate(c => { window.DP_CFG = Object.assign(JSON.parse(c), window.__tr ? { trace: true } : {}); }, cfg);
  if (process.env.TR) await p.evaluate(t => { window.__tr = 1; window.DP_CFG = t === '2' ? {} : { trace: true }; }, process.env.TR);
  await p.click('#startBtn');
  const t0 = Date.now();
  const shots = { 6: 'cal', 15: 'turn1', 27: 'turn2' };
  let lastLog = 0;
  while ((Date.now() - t0) / 1000 < +secs) {
    await p.waitForTimeout(1000);
    const s = Math.round((Date.now() - t0) / 1000);
    const info = await p.evaluate(n => ({ log: DP.log.slice(n), n: DP.log.length, status: DP.status }), lastLog);
    lastLog = info.n;
    for (const l of info.log) if (l[1] === "det") console.log(String(s).padStart(3), JSON.stringify(l));
    if (shots[s]) await p.screenshot({ path: DIR + name + '_' + shots[s] + '.png' });
  }
  const st = await p.evaluate(() => ({ legs: DP.match.legs.map(L => L.turns.map(t => ({ p: t.p, done: !!t.done, darts: t.darts.map(d => (d.seg === 25 ? (d.mult === 2 ? 'Bull' : '25') : (d.mult === 3 ? 'T' : d.mult === 2 ? 'D' : '') + d.seg) + (d.pos ? `@${d.pos[0].toFixed(1)},${d.pos[1].toFixed(1)}` : '')) }))), rem: DP.state.remaining, calib: DP.calib.q && DP.calib.q.checks.map(c => c.label + ':' + c.value) }));
  if (process.env.TR) { const t = await p.evaluate(() => ({ tr: (DP.det.trace || []).slice(-400), ev: DP.det.debug.ev, busy: DP.det.busy, again: DP.det.again, nb: DP.det.needBase, mode: DP.det.mode, lost: DP.det.workerLost })); console.log('TRACE', JSON.stringify(t)); }
  console.log(JSON.stringify(st, null, 1));
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
