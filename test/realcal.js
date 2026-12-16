// Run board calibration on real photos and draw the fitted board on top.  node realcal.js [files...]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const SET = '/tmp/claude-0/s/858906244522/scratchpad/realset/', OUT = '/tmp/claude-0/s/858906244522/scratchpad/realout/';
const files = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(SET).filter(f => /\.(jpe?g|png)$/i.test(f));
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.setContent('<html><body></body></html>');
  for (const f of ['board.js', 'vision.js']) await p.addScriptTag({ content: fs.readFileSync(path.join(__dirname, '../src', f), 'utf8') });
  for (const f of files) {
    const data = 'data:image/' + (f.endsWith('png') ? 'png' : 'jpeg') + ';base64,' + fs.readFileSync(SET + f).toString('base64');
    const r = await p.evaluate(async (data) => {
      const im = new Image(); im.src = data; await im.decode();
      const vw = im.naturalWidth, vh = im.naturalHeight, s = Math.min(1, 640 / Math.max(vw, vh));
      const c = document.createElement('canvas'); c.width = Math.round(vw * s); c.height = Math.round(vh * s);
      const x = c.getContext('2d'); x.drawImage(im, 0, 0, c.width, c.height);
      const t0 = performance.now(); const d = Vision.detect(x.getImageData(0, 0, c.width, c.height)); const ms = performance.now() - t0;
      const o = document.createElement('canvas'); o.width = vw; o.height = vh; const ox = o.getContext('2d'); ox.drawImage(im, 0, 0);
      let info = { ok: d.ok, reason: d.reason, ms: Math.round(ms) };
      if (d.ok) {
        const H = Vision.H3.mul([vw / c.width, 0, 0, 0, vh / c.height, 0, 0, 0, 1], d.H);
        const q = Vision.assess(H, vw, vh, d.score, d.lum);
        info = { ...info, score: +d.score.toFixed(3), color: +d.colorScore.toFixed(3), rms: +d.rms.toFixed(2), checks: q.checks.map(c => c.label + ':' + c.value + (c.ok ? '' : c.warn ? '~' : '!')).join(' ') };
        ox.lineWidth = Math.max(2, vw / 500); ox.strokeStyle = '#00e5ff';
        const ring = r => { ox.beginPath(); for (let k = 0; k <= 90; k++) { const a = k / 90 * 2 * Math.PI, [u, v] = Vision.H3.apply(H, r * Math.sin(a), r * Math.cos(a)); k ? ox.lineTo(u, v) : ox.moveTo(u, v); } ox.stroke(); };
        [6.35, 15.9, 99, 107, 162, 170].forEach(ring);
        for (let i = 0; i < 20; i++) { const a = (i * 18 - 9) * Math.PI / 180, p1 = Vision.H3.apply(H, 15.9 * Math.sin(a), 15.9 * Math.cos(a)), p2 = Vision.H3.apply(H, 170 * Math.sin(a), 170 * Math.cos(a)); ox.beginPath(); ox.moveTo(...p1); ox.lineTo(...p2); ox.stroke(); }
        ox.fillStyle = '#ffeb3b'; ox.font = `bold ${Math.round(vw / 30)}px sans-serif`; ox.textAlign = 'center'; ox.textBaseline = 'middle';
        Board.SEG.forEach((n, i) => { const a = i * 18 * Math.PI / 180, [u, v] = Vision.H3.apply(H, 195 * Math.sin(a), 195 * Math.cos(a)); ox.fillText(n, u, v); });
      }
      // also dump the colour classification
      const cls = Vision.classify(x.getImageData(0, 0, c.width, c.height).data, c.width * c.height).cls;
      const m = document.createElement('canvas'); m.width = c.width; m.height = c.height; const mx = m.getContext('2d'); const id = mx.createImageData(c.width, c.height);
      for (let i = 0; i < cls.length; i++) { const j = i * 4; id.data[j] = cls[i] === 1 ? 255 : 0; id.data[j + 1] = cls[i] === 2 ? 255 : 0; id.data[j + 2] = 0; id.data[j + 3] = 255; }
      mx.putImageData(id, 0, 0);
      const sm = document.createElement('canvas'); sm.width = Math.round(vw * Math.min(1, 900 / vw)); sm.height = Math.round(vh * Math.min(1, 900 / vw)); sm.getContext('2d').drawImage(o, 0, 0, sm.width, sm.height);
      return { info, png: sm.toDataURL('image/jpeg', 0.8), mask: m.toDataURL('image/png') };
    }, data);
    fs.writeFileSync(OUT + f.replace(/\.\w+$/, '') + '_fit.jpg', Buffer.from(r.png.split(',')[1], 'base64'));
    fs.writeFileSync(OUT + f.replace(/\.\w+$/, '') + '_mask.png', Buffer.from(r.mask.split(',')[1], 'base64'));
    console.log(f.padEnd(18), JSON.stringify(r.info));
  }
  await b.close();
})();
