const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await p.goto('http://localhost:8765/'); await p.evaluate(() => { localStorage.clear(); localStorage.setItem('dartspro.settings', JSON.stringify({ count: 2, names: ['Anna','Bence','Játékos 3','Játékos 4','Játékos 5','Játékos 6','Játékos 7','Játékos 8'], format: 'sets', sets: 3, setLegs: 3 })); }); await p.reload();
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
  await p.screenshot({ path: '/tmp/claude-0/s/858906244522/scratchpad/shots/v4_menutop.png' });
  await b.close();
})();
