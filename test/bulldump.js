// capture the change map of a fallback tip estimate near the bull, render a crop for inspection
const { chromium } = require('playwright');
const fs = require('fs');
const [name = 'hd', secs = '24'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=/tmp/claude-0/s/858906244522/scratchpad/sim/${name}.mjpeg`] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera'] });
  const p = await ctx.newPage();
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.evaluate(() => { window.DP_CFG = { noWorker: true }; window.DP_DEBUG = true; });
  await p.click('#startBtn');
  await p.evaluate(() => { const iv = setInterval(() => { const d = DP.det; if (!d) return; clearInterval(iv); const ol = d.locate.bind(d); window.CAP = []; d.locate = (s, D) => { const r = ol(s, D); if (r && Math.hypot(...r.board) < 20) { const u = d.debug.dump; const x0 = Math.max(0, Math.round(r.tipHi[0] - 60)), y0 = Math.max(0, Math.round(r.tipHi[1] - 60)); const crop = []; for (let y = y0; y < y0 + 120; y++) for (let x = x0; x < x0 + 120; x++) crop.push(u.D[y * u.w + x]); window.CAP.push({ sure: r.sure, board: r.board, tip: r.tipHi, x0, y0, crop, dir: u.dir, mx: u.mx, my: u.my, ridge: d.debug.ridge, prof: d.debug.prof }); } return r; }; }, 50); });
  await p.waitForTimeout(+secs * 1000);
  const caps = await p.evaluate(() => window.CAP);
  fs.writeFileSync('/tmp/claude-0/s/858906244522/scratchpad/bullcap.json', JSON.stringify(caps));
  caps.forEach(c => console.log(c.sure, c.board.map(v => v.toFixed(1)), JSON.stringify(c.ridge).slice(0, 300)));
  await b.close();
})();
