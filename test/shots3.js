const { chromium } = require('playwright');
const DIR = '/tmp/claude-0/s/858906244522/scratchpad/shots/v3_';
const H = +(process.argv[2] || 844), tag = process.argv[3] || 'tall';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: H }, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.fill('#pList input[data-i="0"]', 'Anna'); await p.fill('#pList input[data-i="1"]', 'Bence');
  await p.click('#pAdd'); await p.fill('#pList input[data-i="2"]', 'Csilla');
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: DIR + tag + '_setup.png' });
  await p.click('#startBtn'); await p.waitForTimeout(900);
  await p.screenshot({ path: DIR + tag + '_manual0.png' });
  const k = async (m, s) => { await p.click(`#mult [data-m="${m}"]`); await p.click(`#keys [data-s="${s}"]`); await p.waitForTimeout(150); };
  // Anna 180, Bence 60, Csilla 45
  await k(3,20); await k(3,20); await k(3,20); await p.waitForTimeout(500);
  await p.screenshot({ path: DIR + tag + '_180.png' });
  await p.click('#keys [data-a="next"]'); await p.waitForTimeout(250);
  await p.screenshot({ path: DIR + tag + '_wipe.png' }); await p.waitForTimeout(500);
  await k(1,20); await k(1,20); await k(1,20); await p.click('#keys [data-a="next"]');
  await k(1,15); await k(1,15); await k(1,15); await p.click('#keys [data-a="next"]'); await p.waitForTimeout(700);
  // Anna on 321: T20 T20 then the route updates
  const co = () => p.evaluate(() => document.querySelector('#co').textContent);
  console.log('co at 321:', await co());
  await k(3,20); await p.waitForTimeout(600); console.log('after T20 ->', await co());
  await k(3,19); await p.waitForTimeout(600); console.log('after T19 ->', await co());
  await p.screenshot({ path: DIR + tag + '_co.png' });
  await k(3,20); await p.waitForTimeout(500);
  await p.screenshot({ path: DIR + tag + '_bust.png' });
  console.log('state', await p.evaluate(() => JSON.stringify({ rem: DP.state.remaining, bust: DP.state.bust })));
  console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
