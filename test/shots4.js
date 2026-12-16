const { chromium } = require('playwright');
const DIR = '/tmp/claude-0/s/858906244522/scratchpad/shots/v4_';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|Failed to load resource/.test(m.text()) && errs.push(m.text()));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.fill('#pList input[data-i="0"]', 'Anna'); await p.fill('#pList input[data-i="1"]', 'Bence');
  await p.click('.segc[data-k="start"] button[data-v="301"]');
  await p.click('.segc[data-k="format"] button[data-v="sets"]');
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
  await p.screenshot({ path: DIR + 'menu.png' });
  await p.evaluate(() => document.querySelector('#setup').scrollTo(0, 99999)); await p.waitForTimeout(200);
  await p.screenshot({ path: DIR + 'menu_bottom.png' });
  await p.click('#optCam');
  await p.click('#startBtn'); await p.waitForTimeout(800);
  await p.screenshot({ path: DIR + 'gameon.png' });
  await p.waitForTimeout(1400);
  const k = async (m, s) => { await p.click(`#mult [data-m="${m}"]`); await p.click(`#keys [data-s="${s}"]`); await p.waitForTimeout(120); };
  const next = async () => { await p.click('#keys [data-a="next"]'); await p.waitForTimeout(150); };
  // Anna: 180 -> 121 ; Bence 26
  await k(3,20); await k(3,20); await k(3,20); await next();
  await k(1,20); await k(1,5); await k(1,1); await next();
  await p.waitForTimeout(500);
  await p.screenshot({ path: DIR + 'game.png' });
  // Anna 121: T20 T11 D14 = 60+33+28 = 121
  await k(3,20); await k(3,11); await k(2,14); await p.waitForTimeout(1500);
  await p.screenshot({ path: DIR + 'win.png' });
  console.log('win visible:', await p.evaluate(() => !document.querySelector('#win').hidden), await p.evaluate(() => document.querySelector('.win-in').innerText.replace(/\n+/g, ' | ')));
  await p.click('#winUndo'); await p.waitForTimeout(500);
  await p.screenshot({ path: DIR + 'undo.png' });
  console.log('after undo darts:', await p.evaluate(() => JSON.stringify(DP.state.darts.map(d => d.seg * d.mult))), 'remaining', await p.evaluate(() => JSON.stringify(DP.state.remaining)));
  await k(2,14); await p.waitForTimeout(1200); await p.click('#winGo'); await p.waitForTimeout(700);
  await p.screenshot({ path: DIR + 'nextleg.png' });
  console.log('leg2 state:', await p.evaluate(() => JSON.stringify({ p: DP.state.player, set: DP.state.setNo, leg: DP.state.legInSet })));
  console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
