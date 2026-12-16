// Calibration accuracy against ground truth projection.  node calacc.js az el dist W H [roll]
const { chromium } = require('playwright');
const path = require('path');
const [az = '45', el = '-8', dist = '1300', W = '1280', H = '720', roll = '0'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('http://localhost:8765/');
  await p.addScriptTag({ path: path.join(__dirname, 'render.js') });
  const r = await p.evaluate(o => {
    const S = makeScene(o);
    const url = S.frame({ darts: [], i: 0 });
    return new Promise(res => {
      const im = new Image();
      im.onload = () => {
        const vw = o.W, vh = o.H, s = Math.min(1, 640 / Math.max(vw, vh));
        const c = document.createElement('canvas'); c.width = Math.round(vw * s); c.height = Math.round(vh * s);
        const x = c.getContext('2d'); x.drawImage(im, 0, 0, c.width, c.height);
        const t0 = performance.now();
        const d = Vision.detect(x.getImageData(0, 0, c.width, c.height));
        const ms = performance.now() - t0;
        if (!d.ok) return res({ fail: d.reason });
        const Hv = Vision.H3.mul([vw / c.width, 0, 0, 0, vh / c.height, 0, 0, 0, 1], d.H);
        const errs = [];
        for (const [X, Y] of [[0, 0], [0, 103], [0, 166], [166, 0], [0, -166], [-166, 0], [117, 117], [-117, -117], [60, -60], [-30, 140]]) {
          const g = S.proj([X, Y, 0]), e = Vision.H3.apply(Hv, X, Y);
          // convert pixel error to mm by local scale
          const g2 = S.proj([X + 1, Y, 0]), g3 = S.proj([X, Y + 1, 0]);
          const J = [[g2[0] - g[0], g3[0] - g[0]], [g2[1] - g[1], g3[1] - g[1]]];
          const det = J[0][0] * J[1][1] - J[0][1] * J[1][0];
          const dx = e[0] - g[0], dy = e[1] - g[1];
          const mmx = (J[1][1] * dx - J[0][1] * dy) / det, mmy = (-J[1][0] * dx + J[0][0] * dy) / det;
          errs.push([X, Y, +dx.toFixed(2), +dy.toFixed(2), +mmx.toFixed(2), +mmy.toFixed(2)]);
        }
        const q = Vision.assess(Hv, vw, vh, d.score, d.lum);
        res({ score: d.score.toFixed(3), ms: Math.round(ms), pose: [q.pose.az, q.pose.el, q.pose.tilt, q.pose.f].map(v => v.toFixed(1)), errs, checks: q.checks.map(c => c.label + ':' + c.value + (c.ok ? '' : '!')) });
      };
      im.src = url;
    });
  }, { W: +W, H: +H, az: +az, el: +el, dist: +dist, shadow: false, light: true, roll: +roll, target: [10, -15, 0] });
  console.log(JSON.stringify(r, null, 0).replace(/\],\[/g, '],\n ['));
  await b.close();
})();
