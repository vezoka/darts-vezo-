// In-page renderer for a synthetic camera view of a dartboard (runs in Chromium).
window.makeScene = function (opt) {
  const W = opt.W, Hh = opt.H, RAD = Math.PI / 180;
  const SEG = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  const f = opt.f || 0.78 * Math.max(W, Hh), cx = W / 2, cy = Hh / 2;
  const az = opt.az * RAD, el = opt.el * RAD, D = opt.dist;
  const C = [D * Math.sin(az) * Math.cos(el), D * Math.sin(el), D * Math.cos(az) * Math.cos(el)];
  const tgt = opt.target || [0, 0, 0];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], nrm = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const fw = nrm(sub(tgt, C));
  let right = nrm(cross(fw, [0, 1, 0])), down = cross(fw, right);
  const roll = (opt.roll || 0) * RAD;
  if (roll) { const r2 = right.map((v, i) => v * Math.cos(roll) + down[i] * Math.sin(roll)); const d2 = down.map((v, i) => v * Math.cos(roll) - right[i] * Math.sin(roll)); right = r2; down = d2; }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function proj(P) { const d = sub(P, C); const z = dot(d, fw); return [f * dot(d, right) / z + cx, f * dot(d, down) / z + cy, z]; }
  const COL = { black: [28, 28, 30], cream: [226, 212, 176], red: [196, 30, 40], green: [16, 128, 70], wire: [170, 170, 175], ring: [20, 20, 22] };
  function boardColor(X, Y) {
    const r = Math.hypot(X, Y);
    if (r > 300) return null;
    if (r > 226) return [70, 52, 38]; // cabinet wood surround
    if (r > 170) {
      // number ring with white blocks as digits
      const a = ((Math.atan2(X, Y) / RAD) + 369) % 360, k = a % 18;
      if (r > 188 && r < 208 && k > 6 && k < 12) return [235, 235, 235];
      if (Math.abs(r - 172) < 0.7) return COL.wire;
      return COL.ring;
    }
    for (const b of [6.35, 15.9, 99, 107, 162, 170]) if (Math.abs(r - b) < 0.55) return COL.wire;
    if (r <= 6.35) return COL.red;
    if (r <= 15.9) return COL.green;
    const a = ((Math.atan2(X, Y) / RAD) + 369) % 360, i = Math.floor(a / 18) % 20, off = a % 18;
    if (r * Math.sin(Math.min(off, 18 - off) * RAD) < 0.55) return COL.wire;
    const dark = i % 2 === 0;
    if ((r >= 99 && r <= 107) || r >= 162) return dark ? COL.red : COL.green;
    return dark ? COL.black : COL.cream;
  }
  const wall = (X, Y) => { const v = 196 + 10 * Math.sin(X / 140) + 6 * Math.cos(Y / 90); return [v, v - 6, v - 16]; };
  // base image
  const base = new ImageData(W, Hh), dd = base.data;
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const SS = [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]];
  for (let v = 0; v < Hh; v++) for (let u = 0; u < W; u++) {
    let r = 0, g = 0, b = 0;
    for (const [ou, ov] of SS) {
      const dc = [(u + ou - cx) / f, (v + ov - cy) / f, 1];
      const d = [right[0] * dc[0] + down[0] * dc[1] + fw[0], right[1] * dc[0] + down[1] * dc[1] + fw[1], right[2] * dc[0] + down[2] * dc[1] + fw[2]];
      const t = -C[2] / d[2];
      let col;
      if (t > 0) { const X = C[0] + t * d[0], Y = C[1] + t * d[1]; col = boardColor(X, Y) || wall(X, Y); const L = opt.light ? 0.82 + 0.25 * Math.exp(-((X + 120) ** 2 + (Y - 200) ** 2) / 300000) : 1; col = col.map(c => c * L); }
      else col = [180, 180, 175];
      r += col[0]; g += col[1]; b += col[2];
    }
    const i = (v * W + u) * 4, n = (rnd() - 0.5) * 10;
    dd[i] = r / 4 + n; dd[i + 1] = g / 4 + n; dd[i + 2] = b / 4 + n; dd[i + 3] = 255;
  }
  const cv = document.createElement('canvas'); cv.width = W; cv.height = Hh;
  const ctx = cv.getContext('2d');
  const noise = [];
  for (let k = 0; k < 6; k++) {
    const c = document.createElement('canvas'); c.width = W; c.height = Hh; const x = c.getContext('2d'); const im = x.createImageData(W, Hh);
    for (let i = 0; i < im.data.length; i += 4) { const v = rnd() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
    x.putImageData(im, 0, 0); noise.push(c);
  }
  // dart drawing
  function drawDart(d, wob, fly) {
    const P0 = [d.x, d.y, 0];
    let u = nrm([d.dx + wob, d.dy + wob * 0.6, 1]);
    let tip = P0;
    if (fly) tip = [P0[0] + u[0] * fly, P0[1] + u[1] * fly, fly * u[2]];
    const at = s => [tip[0] + u[0] * s, tip[1] + u[1] * s, tip[2] + u[2] * s];
    const parts = [];
    const cyl = (s0, s1, rad, col) => { const a = proj(at(s0)), b = proj(at(s1)); parts.push({ z: (a[2] + b[2]) / 2, draw() { ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1, 2 * rad * f / a[2]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); } }); };
    // shadow on the board (light from upper front)
    if (!fly && opt.shadow) {
      const L = nrm([0.15, -0.75, -1]);
      const tail = at(130), tS = -tail[2] / L[2];
      const sh = [tail[0] + L[0] * tS, tail[1] + L[1] * tS, 0];
      const a = proj(P0), b = proj(sh);
      ctx.save(); ctx.globalAlpha = 0.22; ctx.strokeStyle = '#000'; ctx.lineWidth = 5 * f / a[2]; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.restore();
    }
    { // steel point, tapered to a sharp tip
      const a = proj(at(0)), m = proj(at(7)), e = proj(at(24));
      parts.push({ z: (a[2] + e[2]) / 2, draw() {
        const r1 = 1.1 * f / m[2], r2 = 1.1 * f / e[2];
        const dx = e[0] - a[0], dy = e[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
        ctx.fillStyle = '#c4c6ca'; ctx.beginPath(); ctx.moveTo(a[0], a[1]);
        ctx.lineTo(m[0] + nx * r1, m[1] + ny * r1); ctx.lineTo(e[0] + nx * r2, e[1] + ny * r2);
        ctx.lineTo(e[0] - nx * r2, e[1] - ny * r2); ctx.lineTo(m[0] - nx * r1, m[1] - ny * r1); ctx.closePath(); ctx.fill(); } });
    }
    cyl(24, 72, 3.6, '#5d6168');
    cyl(30, 66, 1.4, '#9a9ea6');
    cyl(72, 108, 2.4, d.shaft || '#1c1c1e');
    // flights: 4 wings
    let perp = nrm(cross(u, [0, 1, 0])), perp2 = cross(u, perp);
    for (let k = 0; k < 4; k++) {
      const ang = (k * 90 + (d.rot || 20)) * RAD;
      const dir = perp.map((v, i) => v * Math.cos(ang) + perp2[i] * Math.sin(ang));
      const pt = (s, r) => { const p = at(s); return proj([p[0] + dir[0] * r, p[1] + dir[1] * r, p[2] + dir[2] * r]); };
      const poly = [pt(100, 2), pt(110, 17), pt(142, 17), pt(142, 2)];
      const z = poly.reduce((a, p) => a + p[2], 0) / 4;
      parts.push({ z, draw() { ctx.fillStyle = d.flight || '#1e88e5'; ctx.globalAlpha = 0.92; ctx.beginPath(); poly.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1; ctx.stroke(); } });
    }
    parts.sort((a, b) => b.z - a.z).forEach(p => p.draw());
  }
  function drawPerson(p) { // p: 0..1 coverage phase
    ctx.save();
    const x = W * (1.25 - 0.75 * p), y = Hh * 0.5;
    ctx.fillStyle = '#2b3a55'; ctx.beginPath(); ctx.ellipse(x, y + Hh * 0.2, W * 0.28, Hh * 0.75, 0.1, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = '#d9a37f'; ctx.beginPath(); ctx.ellipse(x - W * 0.25, y - Hh * 0.05, W * 0.16, Hh * 0.06, -0.3, 0, 2 * Math.PI); ctx.fill();
    ctx.restore();
  }
  return {
    frame(state) {
      ctx.putImageData(base, 0, 0);
      for (const d of state.darts) drawDart(d, d.wob || 0, d.fly || 0);
      if (state.person != null) drawPerson(state.person);
      if (state.bright) { ctx.globalAlpha = state.bright; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, Hh); ctx.globalAlpha = 1; }
      ctx.globalAlpha = opt.noise || 0.05; ctx.globalCompositeOperation = 'overlay'; ctx.drawImage(noise[state.i % noise.length], 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      if (opt.bands) { // rolling-shutter banding from LED lights: soft horizontal stripes that drift
        if (!this._band) { const c = document.createElement('canvas'); c.width = 4; c.height = Hh * 2; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, Hh * 2); for (let k = 0; k <= 16; k++) g.addColorStop(k / 16, k % 2 ? 'rgba(255,255,255,1)' : 'rgba(0,0,0,1)'); x.fillStyle = g; x.fillRect(0, 0, 4, Hh * 2); this._band = c; }
        const off = (state.i * 23) % Hh; ctx.globalAlpha = opt.bands; ctx.globalCompositeOperation = 'overlay'; ctx.drawImage(this._band, 0, -off, W, Hh * 2); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      }
      if (opt.flicker) { const f = (Math.sin(state.i * 0.7) + Math.sin(state.i * 2.3)) * opt.flicker; ctx.globalAlpha = Math.abs(f); ctx.fillStyle = f > 0 ? '#fff' : '#000'; ctx.fillRect(0, 0, W, Hh); ctx.globalAlpha = 1; }
      return cv.toDataURL('image/jpeg', opt.q || 0.8);
    },
    proj: P => proj(P),
  };
};
