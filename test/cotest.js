const { chromium } = require('playwright');
const DIR = '/tmp/claude-0/s/858906244522/scratchpad/shots/v3_';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: +(process.argv[2] || 664) }, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => { localStorage.clear(); localStorage.setItem('dartspro.settings', JSON.stringify({ count: 2, camera: false, start: 301 })); }); await p.reload();
  await p.click('#startBtn'); await p.waitForTimeout(600);
  const k = async (m, s) => { await p.click(`#mult [data-m="${m}"]`); await p.click(`#keys [data-s="${s}"]`); await p.waitForTimeout(450); };
  const co = () => p.evaluate(() => [...document.querySelectorAll('#co > *')].filter(e => !e.classList.contains('hit') && !e.classList.contains('out')).map(e => e.textContent).join(' '));
  // A: 301-131 = 170 ; B: miss
  await k(3,20); await k(3,19); await k(1,14); await p.click('#keys [data-a="next"]'); await p.waitForTimeout(300);
  await k(1,1); await k(1,1); await k(1,1); await p.click('#keys [data-a="next"]'); await p.waitForTimeout(700);
  console.log('170 ->', await co());
  await k(3,20); console.log('hit T20 ->', await co());
  await p.screenshot({ path: DIR + 'co_hit.png' });
  await k(1,20); console.log('S20 instead of T20 ->', await co());
  await p.screenshot({ path: DIR + 'co_change.png' });
  await k(2,25); console.log('after bull (bust expected) ->', await co(), await p.evaluate(() => DP.state.bust));
  await p.waitForTimeout(300); await p.screenshot({ path: DIR + 'co_bust.png' });
  // tap a dart tile to correct it -> in docked mode keypad title changes
  await p.click('.tile[data-i="1"]'); await p.waitForTimeout(200);
  console.log('pad title:', await p.evaluate(() => document.querySelector('#padTitle').textContent));
  await k(3,20); console.log('after correcting dart 2 to T20 ->', await co(), JSON.stringify(await p.evaluate(() => DP.state.darts.map(d => d.seg * d.mult))));
  await p.screenshot({ path: DIR + 'co_fixed.png' });
  console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
