// Generate a synthetic MJPEG camera feed + ground truth.  node gen.js name az el dist W H [shadow]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [name = 'side', az = '45', el = '-8', dist = '1300', W = '1280', H = '720', shadow = '1', roll = '0'] = process.argv.slice(2);
const OUT = '/tmp/claude-0/s/858906244522/scratchpad/sim';
fs.mkdirSync(OUT, { recursive: true });
const FPS = 30, DUR = 34;
const pol = (r, a) => [r * Math.sin(a * Math.PI / 180), r * Math.cos(a * Math.PI / 180)];
const DARTS = [
  { t: 8.0, p: [0, 103], exp: 'T20', flight: '#1e88e5', dx: 0.05, dy: 0.22 },
  { t: 10.5, p: pol(140, -18), exp: '5', flight: '#1e88e5', dx: -0.08, dy: 0.3 },
  { t: 13.0, p: pol(166, 234), exp: 'D16', flight: '#1e88e5', dx: 0.02, dy: 0.18 },
  { t: 21.0, p: [2, -2], exp: 'Bull', flight: '#fdd835', dx: 0.0, dy: 0.25, rot: 40 },
  { t: 23.5, p: pol(60, 18), exp: '1', flight: '#fdd835', dx: 0.1, dy: 0.2, rot: 10 },
  { t: 26.0, p: pol(103, 198), exp: 'T19', flight: '#fdd835', dx: -0.04, dy: 0.28, rot: 30 },
];
const PERSON = [[15.5, 18.0, 16.7], [28.5, 31.0, 29.7]]; // start, end, darts removed at
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.addScriptTag({ path: path.join(__dirname, 'render.js') });
  await p.evaluate(o => { window.S = makeScene(o); }, { W: +W, H: +H, az: +az, el: +el, dist: +dist, shadow: shadow === '1', light: true, roll: +roll, target: [10, -15, 0], noise: +(process.env.NOISE || 0.05), flicker: +(process.env.FLICKER || 0), bands: +(process.env.BANDS || 0), q: +(process.env.Q || 0.8) });
  const fd = fs.openSync(path.join(OUT, name + '.mjpeg'), 'w');
  let bytes = 0;
  for (let i = 0; i < FPS * DUR; i++) {
    const t = i / FPS;
    const darts = [];
    let person = null, bright = 0;
    for (const [s, e] of PERSON) if (t >= s && t < e) { const ph = Math.min(1, (t - s) / 0.6, (e - t) / 0.6); person = ph + 0.05 * Math.sin(t * 9); bright = 0.04 * ph; }
    for (const d of DARTS) {
      const removed = PERSON.find(([s, e, r]) => r > d.t && t >= r);
      if (removed) continue;
      const dt = t - d.t;
      if (dt < -2 / FPS) continue;
      const o = { x: d.p[0], y: d.p[1], dx: d.dx, dy: d.dy, flight: d.flight, rot: d.rot };
      if (dt < 0) o.fly = 600 * (-dt * FPS);
      else if (dt < 0.4) o.wob = 0.06 * Math.sin(dt * 60) * Math.exp(-dt * 8);
      darts.push(o);
    }
    const url = await p.evaluate(st => S.frame(st), { darts, person, bright, i });
    const buf = Buffer.from(url.split(',')[1], 'base64');
    fs.writeSync(fd, buf); bytes += buf.length;
    if (i === Math.round(14 * FPS)) fs.writeFileSync(path.join(OUT, name + '_t14.jpg'), buf);
    if (i === Math.round(2 * FPS)) fs.writeFileSync(path.join(OUT, name + '_t2.jpg'), buf);
  }
  fs.closeSync(fd);
  fs.writeFileSync(path.join(OUT, name + '.json'), JSON.stringify({ DARTS, PERSON, az, el, dist, W, H }));
  console.log('wrote', name, (bytes / 1e6).toFixed(1), 'MB');
  await b.close();
})();
