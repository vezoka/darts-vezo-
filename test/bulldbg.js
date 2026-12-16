const { chromium } = require('playwright');
const [name = 'hd', secs = '24'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=/tmp/claude-0/s/858906244522/scratchpad/sim/${name}.mjpeg`] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera'] });
  const p = await ctx.newPage();
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.evaluate(() => { window.DP_CFG = { noWorker: true }; });
  await p.click('#startBtn');
  // record every analyzer result with its ridge info
  await p.evaluate(() => { const iv = setInterval(() => { const d = DP.det; if (!d) return; if (!d._w) { d._w = 1; const ol = d.locate.bind(d); window.LOC = []; d.locate = (s, D) => { const r = ol(s, D); window.LOC.push({ t: Math.round(performance.now()), b: r && r.board.map(v => +v.toFixed(1)), sure: r && r.sure, last: JSON.stringify(d.debug.last.r), prof: d.debug.last.prof }); return r; }; clearInterval(iv); } }, 50); });
  await p.waitForTimeout(+secs * 1000);
  const r = await p.evaluate(() => ({ loc: window.LOC, ev: DP.det.debug.ev }));
  r.loc.forEach(l => console.log(JSON.stringify(l)));
  r.ev.slice(-10).forEach(e => console.log('EV', JSON.stringify(e)));
  await b.close();
})();
