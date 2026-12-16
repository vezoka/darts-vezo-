// Visual debug of the tip finder: crops of the change map around detected vs true tip.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [name = 'noshadow', which = '0'] = process.argv.slice(2);
const DIR = '/tmp/claude-0/s/858906244522/scratchpad/sim/';
const meta = JSON.parse(fs.readFileSync(DIR + name + '.json'));
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${DIR}${name}.mjpeg`] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera'] });
  const p = await ctx.newPage();
  await p.goto('http://localhost:8765/');
  await p.evaluate(() => { localStorage.clear(); window.DP_DEBUG = 1; });
  await p.addScriptTag({ path: path.join(__dirname, 'render.js') });
  await p.click('#startBtn');
  const want = +which + 1;
  for (let i = 0; i < 40; i++) {
    await p.waitForTimeout(1000);
    const n = await p.evaluate(() => DP.log.filter(l => l[1] === 'det' && l[2] === 'dart').length);
    if (n >= want) break;
  }
  const d = meta.DARTS[+which];
  const out = await p.evaluate(({ meta, d }) => {
    window.DP_DEBUG = 0;
    const det = DP.det, dm = det.debug.dump, cal = det.cal;
    const S = makeScene({ W: +meta.W, H: +meta.H, az: +meta.az, el: +meta.el, dist: +meta.dist, target: [10, -15, 0] });
    const gv = S.proj([d.p[0], d.p[1], 0]);
    const gt = [(gv[0] - cal.roi.x) * cal.sxh, (gv[1] - cal.roi.y) * cal.syh];
    const Hv = cal.H, hv = Vision.H3.apply(Hv, d.p[0], d.p[1]);
    const R = 30, Z = 8, cx = Math.round(dm.tip[0]), cy = Math.round(dm.tip[1]);
    const c = document.createElement('canvas'); c.width = c.height = (2 * R + 1) * Z; const x = c.getContext('2d');
    const inP = new Set(dm.P);
    for (let yy = -R; yy <= R; yy++) for (let xx = -R; xx <= R; xx++) {
      const X = cx + xx, Y = cy + yy; if (X < 0 || Y < 0 || X >= dm.w || Y >= dm.h) continue;
      const i = Y * dm.w + X, v = Math.min(255, dm.D[i]);
      x.fillStyle = inP.has(i) ? `rgb(${v},${Math.min(255, v + 60)},${v})` : `rgb(${v},${v},${v})`;
      x.fillRect((xx + R) * Z, (yy + R) * Z, Z, Z);
    }
    const dot = (px, py, col) => { x.strokeStyle = col; x.lineWidth = 2; x.beginPath(); x.arc((px - cx + R) * Z, (py - cy + R) * Z, 6, 0, 7); x.stroke(); };
    dot(dm.tip[0], dm.tip[1], '#f00');
    dot(gt[0], gt[1], '#0af');
    x.strokeStyle = '#ff0'; x.beginPath(); x.moveTo((dm.tip[0] - cx + R) * Z, (dm.tip[1] - cy + R) * Z); x.lineTo((dm.tip[0] + dm.dir[0] * 20 - cx + R) * Z, (dm.tip[1] + dm.dir[1] * 20 - cy + R) * Z); x.stroke();
    return { png: c.toDataURL("image/png"), tip: dm.tip, gt, last: det.debug.last, prof: det.debug.prof.join(" "), ridge: det.debug.ridge };
  }, { meta, d });
  fs.writeFileSync(DIR + `tip_${name}_${which}.png`, Buffer.from(out.png.split(',')[1], 'base64'));
  delete out.png; console.log(JSON.stringify(out));
  await b.close();
})();
