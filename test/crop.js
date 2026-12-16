const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.addScriptTag({ path: path.join(__dirname, 'render.js') });
  const url = await p.evaluate(() => {
    const S = makeScene({ W: 1920, H: 1080, az: 40, el: -12, dist: 1100, shadow: true, light: true, target: [10, -15, 0] });
    S.frame({ darts: [{ x: 2, y: -2, dx: 0, dy: 0.25, flight: '#fdd835', rot: 40 }], i: 0 });
    const g = S.proj([2, -2, 0]);
    const src = document.querySelector('canvas') || null;
    // re-render into a canvas we can crop
    const c = document.createElement('canvas'); c.width = 1920; c.height = 1080;
    const im = new Image(); 
    return new Promise(res => { im.onload = () => { const o = document.createElement('canvas'); o.width = o.height = 480; const x = o.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(im, g[0] - 30, g[1] - 30, 60, 60, 0, 0, 480, 480); x.strokeStyle = '#0af'; x.lineWidth = 2; x.beginPath(); x.arc(240, 240, 8, 0, 7); x.stroke(); res(o.toDataURL()); }; im.src = S.frame({ darts: [{ x: 2, y: -2, dx: 0, dy: 0.25, flight: '#fdd835', rot: 40 }], i: 0 }); });
  });
  fs.writeFileSync('/tmp/claude-0/s/858906244522/scratchpad/sim/crop_bull.png', Buffer.from(url.split(',')[1], 'base64'));
  await b.close();
})();
