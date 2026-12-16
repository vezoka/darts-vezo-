const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('http://localhost:8765/');
  for (const n of [180, 192, 512]) {
    const svg = await p.evaluate(() => Board.svg({ numbers: false }));
    await p.setViewportSize({ width: n, height: n });
    await p.setContent(`<html><body style="margin:0;background:#000"><div style="width:${n}px;height:${n}px;background:#141415;display:grid;place-items:center"><div style="width:${n * 0.78}px;height:${n * 0.78}px;filter:drop-shadow(0 ${n / 40}px ${n / 20}px rgba(0,0,0,.45))">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></div></body></html>`);
    await p.screenshot({ path: `/home/user/darts-pro/dist/icons/icon-${n}.png` });
  }
  await b.close();
})();
