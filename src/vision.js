/* Computer vision: board calibration (auto + manual), camera pose, dart detection. */
(function (g) {
  'use strict';
  const B = g.Board, RAD = Math.PI / 180;

  // ---------------- small linear algebra ----------------
  function solve(A, b) {
    const n = b.length, M = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-12) return null;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = M[r][c] / M[c][c];
        if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    return M.map((r, i) => r[n] / r[i]);
  }
  const H3 = {
    mul(A, Bm) { const C = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] = A[i * 3] * Bm[j] + A[i * 3 + 1] * Bm[3 + j] + A[i * 3 + 2] * Bm[6 + j]; return C; },
    inv(A) {
      const [a, b, c, d, e, f, gg, h, i] = A;
      const co = [e * i - f * h, -(b * i - c * h), b * f - c * e, -(d * i - f * gg), a * i - c * gg, -(a * f - c * d), d * h - e * gg, -(a * h - b * gg), a * e - b * d];
      const det = a * co[0] + b * co[3] + c * co[6];
      return co.map(v => v / det);
    },
    apply(H, x, y) { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; },
    from4(src, dst) {
      const A = [], b = [];
      for (let k = 0; k < 4; k++) {
        const [x, y] = src[k], [u, v] = dst[k];
        A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
        A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
      }
      const h = solve(A, b);
      return h ? [...h, 1] : null;
    },
    S(s) { return [s, 0, 0, 0, s, 0, 0, 0, 1]; },
    T(x, y) { return [1, 0, x, 0, 1, y, 0, 0, 1]; },
    rot(deg) { const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD); return [c, -s, 0, s, c, 0, 0, 0, 1]; },
  };
  // 4 reference points on the outer double wire: top(20), right(6), bottom(3), left(11)
  const REF = [[0, 170], [170, 0], [0, -170], [-170, 0]];
  const refPts = H => REF.map(p => H3.apply(H, p[0], p[1]));

  // ---------------- conic / ellipse ----------------
  function fitConic(pts) {
    const n = pts.length; if (n < 6) return null;
    let mx = 0, my = 0; for (const p of pts) { mx += p[0]; my += p[1]; } mx /= n; my /= n;
    let s = 0; for (const p of pts) s += Math.hypot(p[0] - mx, p[1] - my); s = s / n || 1;
    const N = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]], r = [0, 0, 0, 0, 0];
    for (const p of pts) {
      const x = (p[0] - mx) / s, y = (p[1] - my) / s, row = [x * x - y * y, x * y, x, y, 1], t = -y * y;
      for (let i = 0; i < 5; i++) { r[i] += row[i] * t; for (let j = 0; j < 5; j++) N[i][j] += row[i] * row[j]; }
    }
    const q = solve(N, r); if (!q) return null;
    const a = q[0], b = q[1], c = 1 - a, d = q[2], e = q[3], f = q[4];
    return [a, b, c, -2 * a * mx - b * my + d * s, -b * mx - 2 * c * my + e * s,
      a * mx * mx + b * mx * my + c * my * my - d * s * mx - e * s * my + f * s * s];
  }
  function conicDist(C, x, y) {
    const [a, b, c, d, e, f] = C;
    const F = a * x * x + b * x * y + c * y * y + d * x + e * y + f;
    const gx = 2 * a * x + b * y + d, gy = b * x + 2 * c * y + e;
    return Math.abs(F) / (Math.hypot(gx, gy) || 1e-9);
  }
  function ellipseOf(C) {
    const [a, b, c, d, e, f] = C;
    if (b * b - 4 * a * c >= 0) return null;
    const den = 4 * a * c - b * b;
    const x0 = (b * e - 2 * c * d) / den, y0 = (b * d - 2 * a * e) / den;
    const F0 = a * x0 * x0 + b * x0 * y0 + c * y0 * y0 + d * x0 + e * y0 + f;
    const tr = a + c, dt = Math.sqrt((a - c) * (a - c) + b * b);
    const l1 = (tr + dt) / 2, l2 = (tr - dt) / 2;
    const A1 = -F0 / l1, A2 = -F0 / l2;
    if (A1 <= 0 || A2 <= 0) return null;
    const r1 = Math.sqrt(A1), r2 = Math.sqrt(A2);
    return { x: x0, y: y0, major: Math.max(r1, r2), minor: Math.min(r1, r2), F0 };
  }
  function robustEllipse(pts) {
    let cur = pts, C = null;
    for (let it = 0; it < 5; it++) {
      C = fitConic(cur); if (!C) return null;
      const res = pts.map(p => conicDist(C, p[0], p[1]));
      const srt = [...res].sort((a, b) => a - b), med = srt[srt.length >> 1];
      const thr = Math.max(1.0, med * 3);
      const nxt = pts.filter((p, i) => res[i] < thr);
      if (nxt.length === cur.length) break;
      cur = nxt;
      if (cur.length < 20) return null;
    }
    C = fitConic(cur); if (!C) return null;
    let ss = 0; for (const p of cur) ss += conicDist(C, p[0], p[1]) ** 2;
    return { C, rms: Math.sqrt(ss / cur.length), inliers: cur.length / pts.length };
  }

  // ---------------- pixel classification ----------------
  // 1 = red, 2 = green
  function classify(data, n) {
    const cls = new Uint8Array(n);
    let lum = 0;
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      const r = data[j], gg = data[j + 1], b = data[j + 2];
      lum += r + gg + b;
      const mx = r > gg ? (r > b ? r : b) : (gg > b ? gg : b), mn = r < gg ? (r < b ? r : b) : (gg < b ? gg : b);
      const dl = mx - mn;
      if (mx < 34 || dl < 20 || dl < 0.27 * mx) continue;
      let h;
      if (mx === r) h = 60 * ((gg - b) / dl); else if (mx === gg) h = 60 * ((b - r) / dl + 2); else h = 60 * ((r - gg) / dl + 4);
      if (h < 0) h += 360;
      if (((h <= 26 || h >= 328) && dl >= 0.38 * mx && mx >= 60) || (h > 26 && h <= 34 && dl >= 0.5 * mx && mx >= 120)) cls[i] = 1;
      else if (h >= 72 && h <= 178) cls[i] = 2;
    }
    return { cls, lum: lum / (3 * n) };
  }
  function dilate(m, w, h) {
    const o = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (!m[i]) continue;
      for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= h) continue; for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx >= 0 && xx < w) o[yy * w + xx] = 1; } }
    }
    return o;
  }
  function erode(m, w, h) {
    const o = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (m[i] && m[i - 1] && m[i + 1] && m[i - w] && m[i + w] && m[i - w - 1] && m[i - w + 1] && m[i + w - 1] && m[i + w + 1]) o[i] = 1;
    }
    return o;
  }
  // 8-connected labelling of a binary mask
  function labelCC(m, w, h) {
    const lab = new Int32Array(w * h), comps = [], stack = new Int32Array(w * h);
    let id = 0;
    for (let s = 0; s < w * h; s++) {
      if (!m[s] || lab[s]) continue;
      id++;
      const c = { id, n: 0, x0: w, y0: h, x1: 0, y1: 0, sx: 0, sy: 0 };
      let sp = 0; stack[sp++] = s; lab[s] = id;
      while (sp) {
        const i = stack[--sp], x = i % w, y = (i - x) / w;
        c.n++; c.sx += x; c.sy += y;
        if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
        for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= h) continue;
          for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx < 0 || xx >= w) continue; const k = yy * w + xx; if (m[k] && !lab[k]) { lab[k] = id; stack[sp++] = k; } } }
      }
      comps.push(c);
    }
    return { lab, comps };
  }
  function boxBlur(src, w, h, r) {
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h), k = 2 * r + 1;
    for (let y = 0; y < h; y++) { let acc = 0; const o = y * w;
      for (let x = -r; x <= r; x++) acc += src[o + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) { tmp[o + x] = acc / k; acc += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) { out[y * w + x] = acc / k; acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; } }
    return out;
  }
  function makeMaps(cls, w, h) {
    const red = new Float32Array(w * h), grn = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) { if (cls[i] === 1) red[i] = 1; else if (cls[i] === 2) grn[i] = 1; }
    return { red: boxBlur(red, w, h, 1), grn: boxBlur(grn, w, h, 1), w, h };
  }
  function bil(map, w, h, x, y) {
    x -= 0.5; y -= 0.5;
    const x0 = Math.floor(x), y0 = Math.floor(y);
    if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) return -1;
    const fx = x - x0, fy = y - y0, i = y0 * w + x0;
    return (map[i] * (1 - fx) + map[i + 1] * fx) * (1 - fy) + (map[i + w] * (1 - fx) + map[i + w + 1] * fx) * fy;
  }

  // ---------------- board-model sample points ----------------
  const SAMPLES = (() => {
    const s = [];
    const rings = [[3.2, 'B'], [10.5, 'O'], [13.6, 'O'], [19.5, 'N'], [94, 'N'], [101.3, 'R'], [104.7, 'R'], [112, 'N'], [157, 'N'], [164.3, 'R'], [167.7, 'R'], [175, 'N']];
    for (const [r, k] of rings) {
      if (k === 'B' || k === 'O') { for (let i = 0; i < 12; i++) { const a = i * 30 * RAD; s.push([r * Math.sin(a), r * Math.cos(a), k === 'B' ? 1 : 2, 1.2]); } continue; }
      for (let seg = 0; seg < 20; seg++) for (const off of [-5.5, -2.7, 0, 2.7, 5.5]) {
        const a = (seg * 18 + off) * RAD, col = k === 'R' ? (seg % 2 === 0 ? 1 : 2) : 0;
        s.push([r * Math.sin(a), r * Math.cos(a), col, col ? 1 : 0.5]);
      }
    }
    return s;
  })();
  const COLOR_SAMPLES = SAMPLES.filter(p => p[2] && Math.hypot(p[0], p[1]) > 90);

  function matchScore(H, maps, samples = SAMPLES) {
    const { red, grn, w, h } = maps;
    let sc = 0, tot = 0;
    for (const [X, Y, c, wt] of samples) {
      const [u, v] = H3.apply(H, X, Y);
      tot += wt;
      const pr = bil(red, w, h, u, v); if (pr < 0) continue;
      const pg = bil(grn, w, h, u, v);
      sc += wt * (c === 1 ? pr - 0.5 * pg : c === 2 ? pg - 0.5 * pr : 1 - pr - pg);
    }
    return sc / tot;
  }
  function refine(H, maps, steps = [3, 1.5, 0.75, 0.35]) {
    let pts = refPts(H), best = matchScore(H, maps), bestH = H;
    for (const st of steps) {
      for (let pass = 0; pass < 6; pass++) {
        let improved = false;
        for (let k = 0; k < 8; k++) for (const sg of [1, -1]) {
          const cand = pts.map(p => p.slice());
          cand[k >> 1][k & 1] += sg * st;
          const Hc = H3.from4(REF, cand); if (!Hc) continue;
          const sc = matchScore(Hc, maps);
          if (sc > best + 1e-6) { best = sc; bestH = Hc; pts = cand; improved = true; break; }
        }
        if (!improved) break;
      }
    }
    return { H: bestH, score: best };
  }

  // ---------------- camera pose from homography ----------------
  function pose(H, w, h) {
    const cx = w / 2, cy = h / 2;
    const Hc = H3.mul(H3.T(-cx, -cy), H);
    const h11 = Hc[0], h21 = Hc[3], h31 = Hc[6], h12 = Hc[1], h22 = Hc[4], h32 = Hc[7];
    const a1 = h11 * h12 + h21 * h22, b1 = h31 * h32, a2 = h11 * h11 + h21 * h21 - h12 * h12 - h22 * h22, b2 = h31 * h31 - h32 * h32;
    const wv = -(a1 * b1 + a2 * b2) / (a1 * a1 + a2 * a2 || 1e-12);
    const fDef = 0.8 * Math.max(w, h);
    let f = wv > 0 ? 1 / Math.sqrt(wv) : fDef;
    if (!(f > 0.55 * Math.max(w, h) && f < 1.5 * Math.max(w, h))) f = fDef;
    const col = j => [Hc[j] / f, Hc[3 + j] / f, Hc[6 + j]];
    let r1 = col(0), r2 = col(1), t = col(2);
    const lam = 2 / (Math.hypot(...r1) + Math.hypot(...r2));
    r1 = r1.map(v => v * lam); r2 = r2.map(v => v * lam); t = t.map(v => v * lam);
    if (t[2] < 0) { r1 = r1.map(v => -v); r2 = r2.map(v => -v); t = t.map(v => -v); }
    const r3 = [r1[1] * r2[2] - r1[2] * r2[1], r1[2] * r2[0] - r1[0] * r2[2], r1[0] * r2[1] - r1[1] * r2[0]];
    // camera centre in board coords: C = -R^T t
    const C = [0, 1, 2].map(i => -([r1, r2, r3][i][0] * t[0] + [r1, r2, r3][i][1] * t[1] + [r1, r2, r3][i][2] * t[2]));
    if (C[2] < 0) { /* degenerate sign; camera must be in front of the board */ C[0] = -C[0]; C[1] = -C[1]; C[2] = -C[2]; }
    const az = Math.atan2(C[0], C[2]) / RAD, el = Math.atan2(C[1], Math.hypot(C[0], C[2])) / RAD;
    const tilt = Math.acos(Math.min(1, C[2] / Math.hypot(...C))) / RAD;
    function project(X, Y, Z) {
      const x = r1[0] * X + r2[0] * Y + r3[0] * Z + t[0], y = r1[1] * X + r2[1] * Y + r3[1] * Z + t[1], z = r1[2] * X + r2[2] * Y + r3[2] * Z + t[2];
      return [f * x / z + cx, f * y / z + cy];
    }
    return { f, az, el, tilt, dist: Math.hypot(...C), project };
  }

  // ---------------- automatic board detection ----------------
  function detect(img) {
    const { data, width: w, height: h } = img;
    const n = w * h, md = Math.min(w, h);
    const { cls, lum } = classify(data, n);
    const raw = new Uint8Array(n); for (let i = 0; i < n; i++) raw[i] = cls[i] ? 1 : 0;
    const mask = dilate(erode(raw, w, h), w, h); // opening: drops 1-2 px specks (sisal fibres, dark reddish surrounds)
    const { lab, comps } = labelCC(dilate(dilate(mask, w, h), w, h), w, h);
    const ringC = comps.filter(c => {
      const bw = c.x1 - c.x0 + 1, bh = c.y1 - c.y0 + 1;
      return bw > 0.07 * md && bh > 0.07 * md && c.n / (bw * bh) < 0.5 && bw / bh < 6 && bh / bw < 6 && c.n > 120;
    }).sort((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) - (a.x1 - a.x0) * (a.y1 - a.y0));
    if (!ringC.length) return { ok: false, reason: lum < 45 ? 'dark' : 'noboard', lum };
    // prefer the biggest ring that contains a concentric inner ring (treble)
    let ring = ringC[0];
    for (const c of ringC) {
      const cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2, sz = c.x1 - c.x0;
      const inner = ringC.find(o => o !== c && Math.abs((o.x0 + o.x1) / 2 - cx) < 0.12 * sz && Math.abs((o.y0 + o.y1) / 2 - cy) < 0.12 * sz && (o.x1 - o.x0) / sz > 0.5 && (o.x1 - o.x0) / sz < 0.75);
      if (inner) { ring = c; break; }
    }
    // outer edge points by angular scan
    const cx = (ring.x0 + ring.x1 + 1) / 2, cy = (ring.y0 + ring.y1 + 1) / 2;
    const NB = 360, best = new Float64Array(NB).fill(-1), bx = new Float64Array(NB), by = new Float64Array(NB);
    for (let y = ring.y0; y <= ring.y1; y++) for (let x = ring.x0; x <= ring.x1; x++) {
      const i = y * w + x; if (lab[i] !== ring.id || !mask[i]) continue;
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d2 = dx * dx + dy * dy;
      const b = Math.floor((Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI) * NB) % NB;
      if (d2 > best[b]) { best[b] = d2; bx[b] = x + 0.5; by[b] = y + 0.5; }
    }
    const pts = [];
    for (let b = 0; b < NB; b++) if (best[b] > 0) {
      const dx = bx[b] - cx, dy = by[b] - cy, d = Math.sqrt(best[b]);
      pts.push([bx[b] + 0.5 * dx / d, by[b] + 0.5 * dy / d]);
    }
    if (pts.length < 120) return { ok: false, reason: 'partial', lum };
    const fit = robustEllipse(pts);
    if (!fit) return { ok: false, reason: 'noboard', lum };
    const E = ellipseOf(fit.C);
    if (!E || E.minor / E.major < 0.22 || fit.rms > 3) return { ok: false, reason: 'noboard', lum };

    // bull centre
    const [a, b2, c, d, e, f] = fit.C;
    const rho = (x, y) => (a * (x - E.x) ** 2 + b2 * (x - E.x) * (y - E.y) + c * (y - E.y) ** 2) / -E.F0;
    let bxs = 0, bys = 0, bn = 0;
    const rx = Math.ceil(E.major * 0.2);
    for (let y = Math.max(0, Math.floor(E.y - rx)); y < Math.min(h, E.y + rx); y++) for (let x = Math.max(0, Math.floor(E.x - rx)); x < Math.min(w, E.x + rx); x++) {
      if (!cls[y * w + x]) continue;
      if (rho(x + 0.5, y + 0.5) < 0.16 * 0.16) { bxs += x + 0.5; bys += y + 0.5; bn++; }
    }
    let bull = [E.x, E.y], blob = null;
    const expected = 0.0087 * Math.PI * E.major * E.minor;
    if (bn > 0.25 * expected) {
      bull = [bxs / bn, bys / bn];
      // second pass around the first estimate
      let sx = 0, sy = 0, sn = 0;
      for (let y = Math.max(0, Math.floor(bull[1] - rx)); y < Math.min(h, bull[1] + rx); y++) for (let x = Math.max(0, Math.floor(bull[0] - rx)); x < Math.min(w, bull[0] + rx); x++) {
        if (!cls[y * w + x]) continue;
        const px = x + 0.5 - bull[0] + E.x, py = y + 0.5 - bull[1] + E.y;
        if (rho(px, py) < 0.125 * 0.125) { sx += x + 0.5; sy += y + 0.5; sn++; }
      }
      if (sn > 0.25 * expected) bull = [sx / sn, sy / sn];
      blob = bull;
    }
    // second, independent centre: the treble ring. For concentric circles seen in perspective the
    // ellipse centres and the true centre are collinear, offset in proportion to r^2.
    {
      const NB2 = 180, bestR = new Float64Array(NB2).fill(-1), px2 = new Float64Array(NB2), py2 = new Float64Array(NB2);
      const r0 = Math.ceil(E.major * 0.8);
      for (let y = Math.max(0, Math.floor(E.y - r0)); y < Math.min(h, E.y + r0); y++) for (let x = Math.max(0, Math.floor(E.x - r0)); x < Math.min(w, E.x + r0); x++) {
        const i = y * w + x; if (!mask[i]) continue;
        const r2 = rho(x + 0.5, y + 0.5); if (r2 < 0.48 * 0.48 || r2 > 0.74 * 0.74) continue;
        const bb = Math.floor((Math.atan2(y + 0.5 - E.y, x + 0.5 - E.x) + Math.PI) / (2 * Math.PI) * NB2) % NB2;
        if (r2 > bestR[bb]) { bestR[bb] = r2; px2[bb] = x + 0.5; py2[bb] = y + 0.5; }
      }
      const tp = [];
      for (let bb = 0; bb < NB2; bb++) if (bestR[bb] > 0) { const dx = px2[bb] - E.x, dy = py2[bb] - E.y, dd = Math.hypot(dx, dy) || 1; tp.push([px2[bb] + 0.5 * dx / dd, py2[bb] + 0.5 * dy / dd]); }
      const tf = tp.length > 50 ? robustEllipse(tp) : null;
      const Ei = tf && ellipseOf(tf.C);
      if (Ei && tf.rms < 2.5 && Ei.major / E.major > 0.55 && Ei.major / E.major < 0.72 && Math.abs(Ei.minor / Ei.major - E.minor / E.major) < 0.15) {
        const k = (107 * 107) / (170 * 170 - 107 * 107);
        const geo = [Ei.x - (E.x - Ei.x) * k, Ei.y - (E.y - Ei.y) * k];
        if (!blob || Math.hypot(blob[0] - geo[0], blob[1] - geo[1]) > 0.04 * E.major) bull = geo;
      }
    }

    // projective rectification using pole/polar: vanishing line = C * bull
    const s = E.major, T = [s, 0, E.x, 0, s, E.y, 0, 0, 1];
    const Cm = [a, b2 / 2, d / 2, b2 / 2, c, e / 2, d / 2, e / 2, f];
    const Tt = [T[0], T[3], T[6], T[1], T[4], T[7], T[2], T[5], T[8]];
    const Cn = H3.mul(Tt, H3.mul(Cm, T));
    const bn2 = [(bull[0] - E.x) / s, (bull[1] - E.y) / s, 1];
    let l = [0, 1, 2].map(i => Cn[i * 3] * bn2[0] + Cn[i * 3 + 1] * bn2[1] + Cn[i * 3 + 2] * bn2[2]);
    l = l.map(v => v / l[2]);
    const Hpi = [1, 0, 0, 0, 1, 0, -l[0], -l[1], 1]; // inverse of [[1,0,0],[0,1,0],[l1,l2,1]]
    const Hpit = [Hpi[0], Hpi[3], Hpi[6], Hpi[1], Hpi[4], Hpi[7], Hpi[2], Hpi[5], Hpi[8]];
    const Ca = H3.mul(Hpit, H3.mul(Cn, Hpi)); // conic in affine-rectified frame
    const Q = [Ca[0], Ca[1], Ca[3], Ca[4]], q = [Ca[2], Ca[5]], sc0 = Ca[8];
    const dq = Q[0] * Q[3] - Q[1] * Q[2];
    const c0 = [-(Q[3] * q[0] - Q[1] * q[1]) / dq, -(-Q[2] * q[0] + Q[0] * q[1]) / dq];
    const k = Q[0] * c0[0] * c0[0] + 2 * Q[1] * c0[0] * c0[1] + Q[3] * c0[1] * c0[1] - sc0;
    const P = Q.map(v => v / k);
    // P^-1/2 via eigen decomposition (2x2 symmetric)
    const tr = P[0] + P[3], dtm = Math.sqrt((P[0] - P[3]) ** 2 + 4 * P[1] * P[1]);
    const L1 = (tr + dtm) / 2, L2 = (tr - dtm) / 2;
    if (!(L1 > 0 && L2 > 0)) return { ok: false, reason: 'noboard', lum };
    let v1 = Math.abs(P[1]) > 1e-12 ? [L1 - P[3], P[1]] : (P[0] >= P[3] ? [1, 0] : [0, 1]);
    const nv = Math.hypot(...v1); v1 = [v1[0] / nv, v1[1] / nv];
    const v2 = [-v1[1], v1[0]];
    const i1 = 1 / Math.sqrt(L1), i2 = 1 / Math.sqrt(L2);
    const Ph = [i1 * v1[0] * v1[0] + i2 * v2[0] * v2[0], i1 * v1[0] * v1[1] + i2 * v2[0] * v2[1], 0, 0];
    Ph[2] = Ph[1]; Ph[3] = i1 * v1[1] * v1[1] + i2 * v2[1] * v2[1];
    const base = H3.mul(T, Hpi);
    const Hof = th => {
      const cs = Math.cos(th * RAD), sn = Math.sin(th * RAD);
      // M = Ph * Rot(th) * diag(1,-1) / 170
      const R00 = cs, R01 = sn, R10 = sn, R11 = -cs; // Rot*F
      const M = [(Ph[0] * R00 + Ph[1] * R10) / 170, (Ph[0] * R01 + Ph[1] * R11) / 170, (Ph[2] * R00 + Ph[3] * R10) / 170, (Ph[2] * R01 + Ph[3] * R11) / 170];
      return H3.mul(base, [M[0], M[1], c0[0], M[2], M[3], c0[1], 0, 0, 1]);
    };
    // rotation: colour pattern repeats every 36 deg; choose the candidate with 20 on top
    const maps = makeMaps(cls, w, h);
    const scores = [];
    for (let th = 0; th < 36; th += 1) scores.push([th, matchScore(Hof(th), maps, COLOR_SAMPLES)]);
    scores.sort((p, q2) => q2[1] - p[1]);
    let th0 = scores[0][0];
    for (let dt = -0.8; dt <= 0.8; dt += 0.2) { const sc = matchScore(Hof(th0 + dt), maps, COLOR_SAMPLES); if (sc > scores[0][1]) { scores[0][1] = sc; th0 = th0 + dt; } }
    let bestH = null, bestUp = -Infinity;
    for (let kk = 0; kk < 10; kk++) {
      const H = Hof(th0 + kk * 36);
      const c00 = H3.apply(H, 0, 0), top = H3.apply(H, 0, 120);
      const up = -(top[1] - c00[1]) / Math.hypot(top[0] - c00[0], top[1] - c00[1]);
      if (up > bestUp) { bestUp = up; bestH = H; }
    }
    const rf = refine(bestH, maps);
    return { ok: true, H: rf.H, score: rf.score, colorScore: matchScore(rf.H, maps, COLOR_SAMPLES), ellipse: E, rms: fit.rms, lum, w, h, maps };
  }

  // quality checks for user feedback (H in frame coords of size w x h)
  function assess(H, w, h, score, lum) {
    const P = pose(H, w, h);
    const ring = [];
    for (let k = 0; k < 72; k++) { const a = k * 5 * RAD; ring.push(H3.apply(H, 175 * Math.sin(a), 175 * Math.cos(a))); }
    const inFrame = ring.every(([x, y]) => x > 1 && y > 1 && x < w - 1 && y < h - 1);
    // axis ratio of the double ring as drawn = cos(viewing angle), whatever the lens
    let mx = 0, my = 0; for (const [x, y] of ring) { mx += x; my += y; } mx /= ring.length; my /= ring.length;
    let cxx = 0, cxy = 0, cyy = 0; for (const [x, y] of ring) { cxx += (x - mx) ** 2; cxy += (x - mx) * (y - my); cyy += (y - my) ** 2; }
    cxx /= ring.length; cxy /= ring.length; cyy /= ring.length;
    const tr = cxx + cyy, dt = Math.sqrt((cxx - cyy) ** 2 + 4 * cxy * cxy), l1 = (tr + dt) / 2, l2 = Math.max(0, (tr - dt) / 2);
    const view = Math.acos(Math.min(1, Math.sqrt(l2 / l1))) / RAD;
    const size = 2 * Math.sqrt(2 * l1) / Math.min(w, h); // double ring's long diameter vs the short side of the picture
    const checks = [
      { id: 'board', ok: score > 0.42, warn: score > 0.3, label: 'Tábla', value: score > 0.42 ? 'Megvan' : 'Bizonytalan' },
      { id: 'angle', ok: view >= 22 && view <= 66, warn: view >= 12 && view <= 74, label: 'Szög', value: Math.round(view) + '°', hint: view < 12 ? 'Szemből nézi, fordítsd kicsit oldalra' : view > 74 ? 'Túl oldalról nézi, fordítsd a tábla felé' : '' },
      { id: 'size', ok: size > 0.3 && inFrame, warn: size > 0.18 && inFrame, label: 'Méret', value: !inFrame ? 'Kilóg' : Math.round(size * 100) + '%', hint: !inFrame ? 'A tábla széle kilóg, vidd hátrébb a telefont' : size <= 0.18 ? 'Túl messze van, vidd közelebb' : '' },
      { id: 'light', ok: lum > 45 && lum < 230, warn: lum > 30, label: 'Fény', value: lum < 45 ? 'Kevés' : lum > 230 ? 'Túl erős' : 'Jó', hint: lum <= 30 ? 'Kapcsolj több fényt vagy a zseblámpát' : '' },
    ];
    return { pose: P, checks, view, ok: checks.every(c => c.warn) && checks[0].ok };
  }

  // ---------------- dart detector ----------------
  // Analyzer: the heavy image work (no DOM), runs in a Web Worker when possible so the UI never stutters
  class Analyzer {
    constructor() { this.cb = () => {}; this.mode = 'off'; this.cal = null; this.debug = {}; this.darts = []; this.ref = null; this.dmed = 2; this.person = false; }
    configure(c) {
      const { H, vw, vh, roi } = c;
      this.W = c.W; this.Hh = c.Hh;
      const sxh = this.W / roi.w, syh = this.Hh / roi.h;
      const Hhi = H3.mul([sxh, 0, 0, 0, syh, 0, 0, 0, 1], H3.mul(H3.T(-roi.x, -roi.y), H));
      let area = 0; const poly = [];
      for (let k = 0; k < 72; k++) { const a = k * 5 * RAD; poly.push(H3.apply(Hhi, 170 * Math.sin(a), 170 * Math.cos(a))); }
      for (let k = 0; k < poly.length; k++) { const p = poly[k], q = poly[(k + 1) % poly.length]; area += p[0] * q[1] - q[0] * p[1]; }
      area = Math.abs(area) / 2;
      this.cal = { H, Hi: H3.inv(H), vw, vh, roi, sxh, syh, Hhi, Hhii: H3.inv(Hhi), disk: area, pose: pose(H, vw, vh) };
      this.minA = Math.max(28, 0.0022 * area); this.maxA = 0.13 * area;
      this.ref = null; this.darts = []; this.person = false; this.pending = null; this.empty = null; this.again = false;
    }
    // reusable work buffers (no per-frame garbage: keeps the phone smooth)
    buf(name, Type, n) { const k = '_' + name; if (!this[k] || this[k].length !== n) this[k] = new Type(n); return this[k]; }
    // local brightness: LED banding, exposure drift and soft light changes are low-frequency,
    // so estimate the cur/ref ratio per 32 px block (median) and interpolate it smoothly
    gainField(cur, ref) {
      const w = this.W, h = this.Hh, BS = 32, gw = Math.ceil(w / BS), gh = Math.ceil(h / BS);
      const G = new Float32Array(gw * gh), tmp = [];
      for (let by = 0; by < gh; by++) for (let bx = 0; bx < gw; bx++) {
        tmp.length = 0;
        for (let y = by * BS + 1; y < Math.min(h, by * BS + BS); y += 3) for (let x = bx * BS + 1; x < Math.min(w, bx * BS + BS); x += 3) {
          const j = (y * w + x) * 4; tmp.push((cur[j] + cur[j + 1] + cur[j + 2] + 12) / (ref[j] + ref[j + 1] + ref[j + 2] + 12));
        }
        tmp.sort((p, q) => p - q); G[by * gw + bx] = tmp.length ? tmp[tmp.length >> 1] : 1;
      }
      // a block taken over by a flight should not bend the field: 3x3 median of block gains
      const M = new Float32Array(gw * gh), nb = [];
      for (let by = 0; by < gh; by++) for (let bx = 0; bx < gw; bx++) {
        nb.length = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = by + dy, xx = bx + dx; if (yy >= 0 && yy < gh && xx >= 0 && xx < gw) nb.push(G[yy * gw + xx]); }
        nb.sort((p, q) => p - q); M[by * gw + bx] = Math.min(1.8, Math.max(0.55, nb[nb.length >> 1]));
      }
      return { M, gw, gh, BS };
    }
    // change map; pixels that only got uniformly darker (shadows) are suppressed
    diffMap(cur, ref) {
      const n = cur.length >> 2, w = this.W, h = this.Hh, D = this.buf('D', Uint16Array, n);
      const { M, gw, gh, BS } = this.gainField(cur, ref);
      for (let y = 0; y < h; y++) {
        const fy = Math.min(gh - 1, Math.max(0, (y + 0.5) / BS - 0.5)), y0 = Math.floor(fy), y1 = Math.min(gh - 1, y0 + 1), ty = fy - y0;
        for (let x = 0; x < w; x++) {
          const fx = Math.min(gw - 1, Math.max(0, (x + 0.5) / BS - 0.5)), x0 = Math.floor(fx), x1 = Math.min(gw - 1, x0 + 1), tx = fx - x0;
          const g = (M[y0 * gw + x0] * (1 - tx) + M[y0 * gw + x1] * tx) * (1 - ty) + (M[y1 * gw + x0] * (1 - tx) + M[y1 * gw + x1] * tx) * ty;
          const i = y * w + x, j = i * 4;
          const r0 = g * ref[j], g0 = g * ref[j + 1], b0 = g * ref[j + 2], r1 = cur[j], g1 = cur[j + 1], b1 = cur[j + 2];
          let d = Math.abs(r1 - r0) + Math.abs(g1 - g0) + Math.abs(b1 - b0);
          if (d > 24) {
            const rr = r0 * r0 + g0 * g0 + b0 * b0;
            if (rr > 2500) {
              const k = (r1 * r0 + g1 * g0 + b1 * b0) / rr;
              if (k > 0.25 && k < 0.97) {
                const res = Math.abs(r1 - k * r0) + Math.abs(g1 - k * g0) + Math.abs(b1 - k * b0);
                if (res < Math.max(14, 0.08 * k * (r0 + g0 + b0))) d *= 0.15;
              }
            }
          }
          D[i] = d;
        }
      }
      // sensor noise in dim rooms: judge change on a 3x3 average instead of single pixels
      let noisy = 0; for (let i = 0; i < n; i += 97) if (D[i] > 30) noisy++;
      if (noisy / (n / 97) > 0.04) {
        const t = this.buf('T', Uint16Array, n), o = this.buf('O', Uint16Array, n);
        for (let y = 0; y < h; y++) { const r = y * w; for (let x = 1; x < w - 1; x++) t[r + x] = D[r + x - 1] + D[r + x] + D[r + x + 1]; }
        for (let y = 1; y < h - 1; y++) { const r = y * w; for (let x = 0; x < w; x++) o[r + x] = (t[r + x - w] + t[r + x] + t[r + x + w]) / 9; }
        this.smoothed = true; return o;
      }
      this.smoothed = false;
      return D;
    }
    // hysteresis segmentation of the change map
    segment(D) {
      const w = this.W, h = this.Hh, n = w * h;
      // robust noise level of the change map itself (most pixels did not change)
      const hist = new Uint32Array(256);
      for (let i = 0; i < n; i += 3) hist[D[i] > 255 ? 255 : D[i]]++;
      let acc = 0, med = 0; const half = Math.ceil(n / 3) / 2;
      for (; med < 255; med++) { acc += hist[med]; if (acc >= half) break; }
      this.dmed = Math.max(2, med);
      const dh = new Uint32Array(256);
      for (let i = 0; i < n; i += 3) { const v = Math.abs((D[i] > 255 ? 255 : D[i]) - med); dh[v]++; }
      let acc2 = 0, mad = 0; for (; mad < 255; mad++) { acc2 += dh[mad]; if (acc2 >= half) break; }
      this.dmad = Math.max(1, mad);
      const th = Math.max(55, med + 9 * this.dmad, this.dmed * 6), tl = Math.max(26, med + 4.5 * this.dmad, this.dmed * 3);
      this.th = th; this.tl = tl;
      const minComp = Math.max(12, Math.round(0.2 * (this.minA || 60)));
      const lab = this.buf('lab', Int32Array, n), stack = this.buf('stack', Int32Array, n), pix = this.buf('pix', Int32Array, n);
      lab.fill(0);
      const comps = []; let id = 0, pp = 0, area = 0;
      for (let s = 0; s < n; s++) {
        if (D[s] <= th || lab[s]) continue;
        id++; const c = { id, start: pp, n: 0, x0: w, y0: h, x1: 0, y1: 0 };
        let sp = 0; stack[sp++] = s; lab[s] = id;
        while (sp) {
          const i = stack[--sp], x = i % w, y = (i - x) / w;
          pix[pp++] = i; c.n++;
          if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
          for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= h) continue;
            for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx < 0 || xx >= w) continue; const k = yy * w + xx; if (!lab[k] && D[k] > tl) { lab[k] = id; stack[sp++] = k; } } }
        }
        if (c.n >= minComp) { comps.push(c); area += c.n; }
      }
      comps.sort((a, b) => b.n - a.n);
      return { comps, pix, area, w, h };
    }
    locate(seg, D) {
      const { comps, pix, w } = seg;
      const main = comps[0]; if (!main) return null;
      const grp = [main], pad = 14;
      for (const c of comps.slice(1)) {
        if (c.n < 12) continue;
        if (c.x0 <= main.x1 + pad && c.x1 >= main.x0 - pad && c.y0 <= main.y1 + pad && c.y1 >= main.y0 - pad) grp.push(c);
      }
      const P = [];
      for (const c of grp) for (let k = c.start; k < c.start + c.n; k++) P.push(pix[k]);
      const n = P.length;
      // weighted PCA (strong changes = dart body) for the shaft axis
      let sw = 0, mx = 0, my = 0;
      for (const i of P) { const x = i % w, wt = Math.min(D[i], 300); sw += wt; mx += wt * (x + 0.5); my += wt * ((i - x) / w + 0.5); }
      mx /= sw; my /= sw;
      let cxx = 0, cxy = 0, cyy = 0;
      for (const i of P) { const x = i % w, wt = Math.min(D[i], 300), dx = x + 0.5 - mx, dy = (i - x) / w + 0.5 - my; cxx += wt * dx * dx; cxy += wt * dx * dy; cyy += wt * dy * dy; }
      cxx /= sw; cxy /= sw; cyy /= sw;
      const tr = cxx + cyy, dt = Math.sqrt((cxx - cyy) ** 2 + 4 * cxy * cxy), l1 = (tr + dt) / 2, l2 = Math.max(1e-6, (tr - dt) / 2);
      let ax = Math.abs(cxy) > 1e-9 ? [l1 - cyy, cxy] : (cxx >= cyy ? [1, 0] : [0, 1]);
      const na = Math.hypot(...ax); ax = [ax[0] / na, ax[1] / na];
      // model direction of the dart shaft (tip -> tail) from the camera pose
      const cal = this.cal;
      const vc = [cal.roi.x + mx / cal.sxh, cal.roi.y + my / cal.syh];
      const bp = H3.apply(cal.Hi, vc[0], vc[1]);
      const p0 = cal.pose.project(bp[0], bp[1], 0), p1 = cal.pose.project(bp[0], bp[1], 60);
      let md = [(p1[0] - p0[0]) * cal.sxh, (p1[1] - p0[1]) * cal.syh];
      const nm = Math.hypot(...md) || 1; md = [md[0] / nm, md[1] / nm];
      const elong = Math.sqrt(l1 / l2);
      const dir = elong > 2.2 ? (ax[0] * md[0] + ax[1] * md[1] >= 0 ? ax : [-ax[0], -ax[1]]) : md;
      // ridge tracking: start on the dart body and walk along the shaft towards the tip
      const pxmm = nm / 60, hh = this.Hh, lowT = Math.max(26, this.dmed * 4.5);
      const S = (x, y) => {
        x -= 0.5; y -= 0.5; const x0 = Math.floor(x), y0 = Math.floor(y);
        if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= hh - 1) return 0;
        const fx = x - x0, fy = y - y0, i = y0 * w + x0;
        return (D[i] * (1 - fx) + D[i + 1] * fx) * (1 - fy) + (D[i + w] * (1 - fx) + D[i + w + 1] * fx) * fy;
      };
      const th = Math.max(62, this.dmed * 7);
      // most tip-ward cluster of strong change pixels near the axis
      const half = Math.max(4, Math.min(12, 2.2 * Math.sqrt(l2)));
      const Q = [];
      for (const i of P) {
        if (D[i] <= th) continue;
        const xx = i % w, px = xx + 0.5 - mx, py = (i - xx) / w + 0.5 - my;
        const along = px * dir[0] + py * dir[1], perp = -px * dir[1] + py * dir[0];
        if (Math.abs(perp) <= half) Q.push([along, perp]);
      }
      if (Q.length < 5) return null;
      Q.sort((q1, q2) => q1[0] - q2[0]);
      let k0 = 0;
      for (let k = 0; k < Q.length; k++) { let c = 0; for (let m = k; m < Q.length && Q[m][0] < Q[k][0] + 2; m++) c++; if (c >= 3) { k0 = k; break; } }
      const d = [-dir[0], -dir[1]], nv = [-d[1], d[0]];
      // start inside the barrel and walk the ridge towards the tip
      let pa = 0, pn = 0;
      for (let k = k0; k < Q.length && Q[k][0] < Q[k0][0] + 6; k++) { pa += Q[k][1]; pn++; }
      const needle = 23 * pxmm, sa = Q[k0][0] + 6 + needle, sp = pa / pn;
      let x = mx + dir[0] * sa - dir[1] * sp, y = my + dir[1] * sa + dir[0] * sp, gap = 0, steps = 0, B = 0, last = 0;
      const prof = [], path = [], maxSteps = Math.ceil(6 + 2 * needle + 14);
      const thrOf = () => B ? Math.max(lowT * 1.6, 0.22 * B) : lowT;
      for (; steps < maxSteps; steps++) {
        x += d[0]; y += d[1];
        let bo = 0, bv = -1;
        for (let o = -1.5; o <= 1.501; o += 0.5) { const v = S(x + nv[0] * o, y + nv[1] * o) + 0.5 * (S(x + nv[0] * (o - 0.7), y + nv[1] * (o - 0.7)) + S(x + nv[0] * (o + 0.7), y + nv[1] * (o + 0.7))); if (v > bv) { bv = v; bo = o; } }
        const v = bv / 2;
        prof.push(v); path.push([x + nv[0] * bo, y + nv[1] * bo]);
        if (prof.length === 5) B = [...prof].sort((p1, p2) => p1 - p2)[2];
        if (v > thrOf()) { x += nv[0] * bo * 0.6; y += nv[1] * bo * 0.6; gap = 0; last = prof.length - 1; }
        else if (++gap > 2) break;
      }
      const thr = thrOf();
      // an isolated hit after a gap is noise, not the point
      while (last > 1 && prof[last - 1] <= thr) { last--; while (last > 0 && prof[last] <= thr) last--; }
      let [tx, ty] = path[last] || [mx, my];
      if (last + 1 < prof.length) { // sub-pixel edge
        const loc = prof.slice(Math.max(0, last - 3), last + 1).sort((p1, p2) => p1 - p2)[1] || prof[last];
        const hv = Math.max(thr, 0.5 * loc), a1 = prof[last], a2 = prof[last + 1];
        const fr = a1 > hv && a1 > a2 ? Math.min(1, (a1 - hv) / (a1 - a2)) : 0;
        tx += d[0] * fr; ty += d[1] * fr;
      }
      // is the end the barrel front (point not visible) or the steel point itself?
      const widthAt = (cx2, cy2) => {
        const vals = []; let pk = 0;
        for (let o = -6; o <= 6.001; o += 0.5) { const v = S(cx2 + nv[0] * o, cy2 + nv[1] * o); vals.push(v); if (v > pk) pk = v; }
        const lim = Math.max(thr * 0.7, 0.3 * pk); let lo = -1, hi = -1;
        vals.forEach((v, i) => { if (v > lim) { if (lo < 0) lo = i; hi = i; } });
        return lo < 0 ? 0 : (hi - lo + 1) * 0.5;
      };
      // find the barrel front (width drop) and decide how much of the steel point was seen
      const wid = path.slice(0, last + 1).map(p2 => widthAt(p2[0], p2[1]));
      const sm = wid.map((v, k) => [wid[Math.max(0, k - 1)], v, wid[Math.min(wid.length - 1, k + 1)]].sort((p1, p2) => p1 - p2)[1]);
      const wBar = [...sm.slice(0, 4)].sort((p1, p2) => p1 - p2)[Math.min(2, Math.max(0, Math.min(4, sm.length) - 1))] || 0;
      let F = last;
      for (let k = 2; k <= last; k++) if (sm[k] < 0.65 * wBar) { F = k; break; }
      // a blob after the thin point is a shadow / noise, not dart: cut it off
      let tl2 = last;
      while (tl2 > F && wid[tl2] > 1.25 * wBar) tl2--;
      if (tl2 !== last) { last = tl2; [tx, ty] = path[last]; }
      const thin = last - F;
      let extra = 0, sure = elong > 2.2;
      // the walk must reach the most tip-ward strong pixels; otherwise trust those pixels directly
      const endAlong = (tx - mx) * dir[0] + (ty - my) * dir[1];
      // (a few stray specks past the point are JPEG/noise around the bull's hard edges, not the dart)
      let beyond = 0; for (const q of Q) { if (q[0] < endAlong - 1.5) beyond++; else break; }
      if (last < 3 || (endAlong > Q[k0][0] + 4 && beyond >= 12)) {
        tx = mx + dir[0] * Q[k0][0] - dir[1] * sp; ty = my + dir[1] * Q[k0][0] + dir[0] * sp; sure = false;
        last = F = 0;
      }
      // only trust the width test when barrel and point are clearly separable at this resolution
      const latPx = cal.sxh * cal.pose.f / Math.max(300, cal.pose.dist), needlePx = 2.3 * latPx + 1.2;
      const decidable = wBar >= 1.6 * needlePx;
      if (sure && decidable && path[F] && thin < 0.6 * needle) {
        extra = needle - thin; tx = path[F][0] + d[0] * needle; ty = path[F][1] + d[1] * needle;
      }
      this.debug.ridge = { steps, last, F, thin, beyond, decidable, latPx: +latPx.toFixed(2), B: Math.round(B), thr: Math.round(thr), wBar, wid: wid.join(','), sm: sm.join(','), extra: +extra.toFixed(1) };
      this.debug.prof = prof.map(Math.round);
      const b = H3.apply(cal.Hhii, tx, ty);
      const idx = [], step = Math.max(1, Math.floor(n / 400));
      for (let q = 0; q < n; q += step) idx.push(P[q]);
      this.debug.last = { elong: +elong.toFixed(2), n, pxmm: +pxmm.toFixed(2), dmed: this.dmed, r: this.debug.ridge && { st: this.debug.ridge.steps, last: this.debug.ridge.last, by: this.debug.ridge.beyond, F: this.debug.ridge.F, B: this.debug.ridge.B, wBar: this.debug.ridge.wBar, ex: this.debug.ridge.extra, dec: this.debug.ridge.decidable }, prof: (this.debug.prof || []).join(" ") };
      if (g.DP_DEBUG) this.debug.dump = { D, w, h: hh, P, tip: [tx, ty], dir, mx, my };
      return { board: b, tipHi: [tx, ty], tipVideo: [cal.roi.x + tx / cal.sxh, cal.roi.y + ty / cal.syh], area: n, elong, idx, sure, walk: steps };
    }
    note(o) { (this.debug.ev = this.debug.ev || []).push({ t: Math.round(performance.now()), ...o }); if (this.debug.ev.length > 30) this.debug.ev.shift(); }
    evaluate(cur) {
      const t0 = performance.now();
      try { this.evaluate1(cur); } finally { this.debug.evalMs = Math.round(performance.now() - t0); }
    }
    evaluate1(cur) {
      if (!this.ref) { this.ref = cur; return; }
      this.again = false;
      // darts pulled: works with or without the person flag (a quick pull may never look "big")
      if (this.darts.length) {
        if (this.removed(cur)) { this.ref = cur; this.empty = null; this.darts = []; this.person = false; this.bigFrames = 0; this.pending = null; this.cb({ type: 'takeout' }); return; }
      }
      if (this.person) {
        const D0 = this.diffMap(cur, this.ref), seg = this.segment(D0);
        if (this.mode === 'throw' && this.darts.length < 3 && seg.comps.length && seg.comps[0].n >= 0.5 * this.minA && seg.area <= this.maxA * 0.6) {
          const dt = this.locate(seg, D0);
          if (dt && dt.elong > 2.4) { if (this.confirm(dt, cur, { r: 'dart(p)', area: seg.area })) { this.person = false; this.bigFrames = 0; this.commit(dt, cur); } return; }
        }
        this.pending = null;
        if (seg.area < this.maxA) { this.ref = cur; this.person = false; this.bigFrames = 0; this.cb({ type: 'rebase' }); }
        return;
      }
      this.bigFrames = 0;
      if (this.mode !== 'throw') return;
      const D = this.diffMap(cur, this.ref);
      const seg = this.segment(D);
      this.debug.lastArea = seg.area;
      const n0 = seg.comps.length ? seg.comps[0].n : 0;
      if (seg.area < this.minA) { this.keep(); this.note({ r: 'small', area: seg.area, n0 }); return; }
      if (seg.area > this.maxA) {
        const dt0 = n0 >= 0.5 * this.minA && n0 <= this.maxA * 0.5 ? this.locate(seg, D) : null;
        if (dt0 && dt0.elong > 2.4) { if (this.confirm(dt0, cur, { r: 'dart+big', area: seg.area, n0, el: +dt0.elong.toFixed(2) })) this.commit(dt0, cur); return; }
        // a bright flash between two looks at a candidate: do not absorb the dart into the reference, look again
        if (this.pending && this.pending.tries < 8) { this.pending.tries++; this.again = true; this.note({ r: 'big-wait', area: seg.area }); return; }
        this.pending = null; this.note({ r: 'big', area: seg.area, n0 }); this.ref = cur; this.cb({ type: 'rebase', reason: 'light' }); return;
      }
      if (!seg.comps.length || n0 < 0.5 * this.minA) { this.keep(); this.note({ r: 'frag', area: seg.area, n0 }); return; }
      const dt = this.locate(seg, D);
      if (!dt || !(dt.elong >= 1.45 || (n0 >= 4 * this.minA && dt.elong >= 1.3))) { this.keep(); this.note({ r: 'shape', area: seg.area, n0, el: dt && +dt.elong.toFixed(2) }); return; }
      // no shaft to follow at all and only mildly elongated: a blob (noise, reflection), not a dart
      if (dt.walk < 5 && dt.elong < 2.6) { this.keep(); this.note({ r: 'blob', area: seg.area, n0, el: +dt.elong.toFixed(2) }); return; }
      if (this.confirm(dt, cur, { r: 'dart', area: seg.area, n0, el: +dt.elong.toFixed(2) })) this.commit(dt, cur);
    }
    // a dart stays put: accept a candidate only when the next look finds it in the same place.
    // Flicker, rolling LED bands and sensor noise move around between frames, so they never confirm.
    // a failed second look (flicker, noise) does not cancel a candidate; it gets a few more tries
    keep() { if (this.pending && this.pending.tries < 8 && performance.now() - this.pending.born < 3000) { this.pending.tries++; this.again = true; } else this.pending = null; }
    confirm(dt, cur, info) {
      // nothing sticks beyond the board's edge: whatever changed out there is an arm, a shadow or a bounce-out
      // (a missed dart needs no detection anyway: the turn fills up with misses when the darts are pulled)
      if (Math.hypot(dt.board[0], dt.board[1]) > 235) { this.pending = null; this.note({ ...info, r: 'outside' }); return false; }
      const p = this.pending;
      if (p && Math.hypot(dt.board[0] - p.board[0], dt.board[1] - p.board[1]) < 15) {
        // and it must have stopped moving: a dart still wobbling would leave a ghost of itself in the reference
        let mv = 0, ct = 0;
        for (const i of dt.idx) { const j = i * 4; for (let c = 0; c < 3; c++) { mv += Math.abs(cur[j + c] - p.cur[j + c]); ct += Math.abs(cur[j + c] - this.ref[j + c]); } }
        const still = mv < 0.3 * ct;
        if (still) {
          // two looks at the same dart: keep the cleaner tip estimate (a full ridge walk beats a fallback), or average two good ones
          const a = p.dt;
          if (a.sure && !dt.sure) { dt.board = a.board; dt.tipVideo = a.tipVideo; dt.sure = true; }
          else if (a.sure === dt.sure) { dt.board = [(a.board[0] + dt.board[0]) / 2, (a.board[1] + dt.board[1]) / 2]; dt.tipVideo = [(a.tipVideo[0] + dt.tipVideo[0]) / 2, (a.tipVideo[1] + dt.tipVideo[1]) / 2]; }
          this.pending = null; this.note({ ...info, ok: p.tries, s: [a.sure ? 1 : 0, dt.sure ? 1 : 0] }); return true;
        }
        info = { ...info, mv: +(mv / Math.max(1, ct)).toFixed(2) };
      }
      const tries = (p ? p.tries : 0) + 1;
      // a worse-looking candidate elsewhere (flicker phase) must not push out a good one
      if (p && p.elong >= dt.elong + 0.4 && tries <= 8 && performance.now() - p.born < 3000) { p.tries = tries; this.again = true; this.note({ ...info, r: 'keep-wait' }); return false; }
      if (tries > 8) { this.pending = null; this.note({ ...info, r: 'unsure' }); return false; }
      this.pending = { board: dt.board, elong: dt.elong, tries, born: p && p.born || performance.now(), cur, dt: { board: dt.board, tipVideo: dt.tipVideo, sure: dt.sure && this.debug.ridge && this.debug.ridge.last > 0 } }; this.again = true;
      this.note({ ...info, r: 'wait', at: dt.board.map(v => Math.round(v)).join(',') });
      return false;
    }
    commit(dt, cur) {
      const before = new Uint8Array(dt.idx.length * 3), after = new Uint8Array(dt.idx.length * 3);
      dt.idx.forEach((i, k) => { for (let c = 0; c < 3; c++) { before[k * 3 + c] = this.ref[i * 4 + c]; after[k * 3 + c] = cur[i * 4 + c]; } });
      if (!this.darts.length) this.empty = this.ref; // the board as it was before this turn
      this.darts.push({ idx: dt.idx, before, after });
      this.ref = cur; this.pending = null;
      const hit = B.hit(dt.board[0], dt.board[1]);
      const r = Math.hypot(dt.board[0], dt.board[1]);
      const conf = r > 260 || !dt.sure ? 0.2 : Math.min(1, B.margin(dt.board[0], dt.board[1]) / 3);
      this.cb({ type: 'dart', hit, pos: dt.board, video: dt.tipVideo, area: dt.area, conf });
    }
    removed(cur) {
      let all = true;
      for (const d of this.darts) {
        let dB = 0, dA = 0;
        for (let k = 0; k < d.idx.length; k++) {
          const j = d.idx[k] * 4;
          for (let c = 0; c < 3; c++) { dB += Math.abs(cur[j + c] - d.before[k * 3 + c]); dA += Math.abs(cur[j + c] - d.after[k * 3 + c]); }
        }
        if (!(dB < dA * 0.75)) { all = false; break; }
      }
      if (all || !this.empty) return all;
      // light may have changed since the darts went in: compare with the empty board, brightness-corrected
      const D = this.diffMap(cur, this.empty); this.segment(D);
      for (const d of this.darts) {
        let c = 0; for (const i of d.idx) if (D[i] > this.tl) c++;
        if (c > 0.3 * d.idx.length) return false;
      }
      return true;
    }
    // slow lighting drift: absorb tiny changes into the reference
    drift(cur) {
      if (!this.ref) { this.ref = cur; return; }
      const seg = this.segment(this.diffMap(cur, this.ref));
      if (seg.area < this.minA * 0.5) this.ref = cur;
    }
  }

  // Detector: camera grabbing and the cheap motion state machine on the main thread
  class Detector extends Analyzer {
    constructor(video, onEvent) {
      super();
      this.v = video;
      // after the darts come out the thrower is often still in view: start the next turn from a calm frame
      this.cb = ev => { if (ev.type === 'takeout') { this.needBase = true; this.baseAsked = 0; } if (onEvent) onEvent(ev); };
      this.lo = document.createElement('canvas'); this.loX = this.lo.getContext('2d', { willReadFrequently: true });
      this.hi = document.createElement('canvas'); this.hiX = this.hi.getContext('2d', { willReadFrequently: true });
      this.noise = 12; this.motion = 0; this.floor = 0.001; this.busy = false; this.seq = 0; this.timeouts = 0;
      this.worker = g.DP_CFG && g.DP_CFG.noWorker ? null : makeWorker();
      if (this.worker) {
        this.worker.onmessage = e => this.reply(e.data);
        // a phone that cannot run the worker must still score: fall back to doing the work here
        this.worker.onerror = e => { if (e && e.preventDefault) e.preventDefault(); this.dropWorker('error'); };
      }
      this.reset();
    }
    reset() { this.prev = null; this.ref = null; this.hasRef = false; this.quiet = 0; this.dirty = false; this.bigFrames = 0; this.calm = 0; this.person = false; this.darts = []; this.needBase = true; this.busy = false; this.again = false; this.pending = null; this.empty = null; }
    dropWorker(why) {
      if (!this.worker) return;
      try { this.worker.terminate(); } catch (e) { /* gone already */ }
      this.worker = null; this.workerLost = why; this.busy = false; this.needBase = true;
    }
    send(cmd, extra, transfer) { this.busy = true; this.sentAt = performance.now(); this.bigAtSend = this.bigFrames; this.worker.postMessage({ cmd, id: ++this.seq, mode: this.mode, person: this.person, ...extra }, transfer || []); }
    reply(m) {
      if (m.id !== this.seq) return; // answer to a superseded calibration
      this.busy = false;
      // big motion seen while the worker was busy still counts: only clear what the worker has judged
      if (m.person) this.person = true;
      else { this.bigFrames = Math.max(0, this.bigFrames - (this.bigAtSend || 0)); this.person = this.bigFrames >= 5; }
      this.debug = m.debug || this.debug; this.dmed = m.dmed; this.nDarts = m.nDarts; this.again = !!m.again; this.lastRun = performance.now();
      for (const ev of m.events) this.cb(ev);
    }
    setCalib(H, vw, vh) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (let k = 0; k < 72; k++) { const a = k * 5 * RAD; const [u, v] = H3.apply(H, 228 * Math.sin(a), 228 * Math.cos(a)); x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
      const bw = x1 - x0, bh = y1 - y0, m = 0.24;
      const rx = Math.max(0, Math.floor(x0 - m * bw)), ry = Math.max(0, Math.floor(y0 - m * bh));
      const rx1 = Math.min(vw, Math.ceil(x1 + m * bw)), ry1 = Math.min(vh, Math.ceil(y1 + m * bh));
      const roi = { x: rx, y: ry, w: rx1 - rx, h: ry1 - ry };
      const sLo = Math.min(1, 260 / Math.max(roi.w, roi.h)), sHi = Math.min(1, 820 / Math.max(roi.w, roi.h));
      this.lo.width = Math.max(8, Math.round(roi.w * sLo)); this.lo.height = Math.max(8, Math.round(roi.h * sLo));
      this.hi.width = Math.max(8, Math.round(roi.w * sHi)); this.hi.height = Math.max(8, Math.round(roi.h * sHi));
      const c = { H, vw, vh, roi, W: this.hi.width, Hh: this.hi.height };
      this.configure(c);
      this.reset();
      if (this.worker) { this.seq++; this.worker.postMessage({ cmd: 'cfg', id: this.seq, c }); }
    }
    clearCalib() { this.cal = null; this.reset(); }
    setMode(m) { if (m !== this.mode) { this.mode = m; this.quiet = 0; } }
    newTurn() { this.darts = []; this.person = false; this.bigFrames = 0; this.pending = null; this.empty = null; this.again = false; if (this.worker) this.worker.postMessage({ cmd: 'turn', id: 0 }); }
    popDart() { this.darts.pop(); this.pending = null; if (!this.darts.length) this.empty = null; if (this.worker) this.worker.postMessage({ cmd: 'pop', id: 0 }); }
    grab(cv, cx) { const r = this.cal.roi; cx.drawImage(this.v, r.x, r.y, r.w, r.h, 0, 0, cv.width, cv.height); return cx.getImageData(0, 0, cv.width, cv.height).data; }
    // hand a full-resolution frame to the analyzer (worker if available, inline otherwise)
    run(cmd) {
      const cur = this.grab(this.hi, this.hiX);
      if (cmd === 'base') this.hasRef = true;
      if (this.worker) { this.send(cmd, { cur: cur.buffer }, [cur.buffer]); return; }
      if (cmd === 'base') { this.ref = cur; this.person = false; this.pending = null; this.again = false; } else if (cmd === 'drift') this.drift(cur); else this.evaluate(cur);
      this.lastRun = performance.now();
    }
    tick() {
      if (!this.cal || this.mode === 'off' || this.v.readyState < 2) return;
      const d = this.grab(this.lo, this.loX), n = this.lo.width * this.lo.height;
      let frac = 0;
      if (this.prev) {
        const thr = Math.max(30, this.noise * 4);
        let ch = 0; const hist = new Uint32Array(64);
        // light flicker / auto-exposure pulses brighten whole bands at once: compare after matching the local brightness
        const lw = this.lo.width, lh = this.lo.height, BS = 12, gw = Math.ceil(lw / BS), gh = Math.ceil(lh / BS);
        const sp = new Float32Array(gw * gh), sc = new Float32Array(gw * gh);
        for (let y = 0; y < lh; y++) { const by = ((y / BS) | 0) * gw; for (let x = 0; x < lw; x++) { const j = (y * lw + x) * 4, k = by + ((x / BS) | 0); sp[k] += this.prev[j] + this.prev[j + 1] + this.prev[j + 2]; sc[k] += d[j] + d[j + 1] + d[j + 2]; } }
        for (let k = 0; k < sp.length; k++) sp[k] = Math.min(1.6, Math.max(0.6, (sc[k] + 30) / (sp[k] + 30)));
        for (let y = 0; y < lh; y++) { const by = ((y / BS) | 0) * gw; for (let x = 0; x < lw; x++) {
          const j = (y * lw + x) * 4, gk = sp[by + ((x / BS) | 0)];
          const v = Math.abs(d[j] - this.prev[j] * gk) + Math.abs(d[j + 1] - this.prev[j + 1] * gk) + Math.abs(d[j + 2] - this.prev[j + 2] * gk);
          if (v > thr) ch++;
          hist[v > 63 ? 63 : v | 0]++;
        } }
        let acc = 0, med = 0; for (; med < 64; med++) { acc += hist[med]; if (acc >= n / 2) break; }
        frac = ch / n;
        if (frac < 0.25) this.noise = this.noise * 0.9 + Math.max(3, med * 1.3) * 0.1;
        if (frac < 0.02) this.floor = this.floor * 0.95 + frac * 0.05; // what "nothing happens" looks like here
      }
      this.prev = d; this.motion = frac;
      if (g.DP_CFG && g.DP_CFG.trace) (this.trace = this.trace || []).push([Math.round(performance.now()), +frac.toFixed(4), this.quiet, this.bigFrames, this.person ? 1 : 0, this.busy ? 1 : 0, +this.floor.toFixed(4)]);
      const now = performance.now(), still = Math.max(0.003, this.floor * 3);
      // a person in front of the board means many big changes in a row; light pulses are isolated spikes
      const big = frac > Math.max(0.04, this.floor * 12);
      if (frac > still) { if (!this.dirty) this.dirtySince = now; this.quiet = 0; this.dirty = true; }
      else this.quiet++;
      if (big) { this.bigFrames++; this.calm = 0; } else if (++this.calm >= 3) this.bigFrames = 0;
      if (this.bigFrames >= 5) this.person = true;
      else if (this.person && this.calm >= 10) this.person = false; // whatever it was, it has gone quiet (pulses, not a person)
      if (this.busy) {
        // a reply that never comes must not stall scoring forever
        if (this.worker && now - this.sentAt > 3000) { this.busy = false; if (++this.timeouts >= 3) this.dropWorker('timeout'); }
        return;
      }
      if (this.needBase) {
        // the empty board: wait for a calm moment, or take what we have after a while
        if (this.quiet >= 3 || (now - (this.baseAsked || (this.baseAsked = now))) > 1500) { this.needBase = false; this.baseAsked = 0; this.dirty = false; this.bigFrames = 0; this.person = false; this.run('base'); }
        return;
      }
      // a candidate dart waits for a second look a few frames later
      if (this.again) { if (frac < 0.02 && now - (this.lastRun || 0) > 150) { this.again = false; this.run('eval'); } return; }
      if (this.quiet >= 3 && this.dirty) { this.dirty = false; this.run('eval'); }
      else if (this.dirty && frac < 0.02 && now - this.dirtySince > 1500) { this.dirty = false; this.run('eval'); } // never fully settles (noise, flicker): look anyway
      // a dart that lands softly (far side, noisy picture) can hide under the motion threshold:
      // take a look anyway every so often. The second-look rule keeps this from inventing darts.
      else if ((this.mode === 'throw' || this.mode === 'takeout') && (this.quiet >= 2 || this.calm >= 3) && now - (this.lastRun || 0) > 800) this.run('eval');
      else if (this.quiet > 0 && this.quiet % 90 === 0) this.run('drift');
    }
  }
  // build the worker from the page's own script text (single-file app, no extra files needed)
  function makeWorker() {
    try {
      const a = document.getElementById('src-board'), b = document.getElementById('src-vision');
      if (!a || !b || !g.Worker || !g.Blob || !g.URL) return null;
      const code = 'self.window=self;\n' + a.textContent + '\n' + b.textContent + '\n;(' + workerMain.toString() + ')();';
      return new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    } catch (e) { return null; }
  }
  function workerMain() {
    const A = new self.Vision.Analyzer(); let out = [];
    A.cb = ev => out.push(ev);
    self.onmessage = e => {
      const m = e.data; out = [];
      try {
        if (m.cmd === 'cfg') A.configure(m.c);
        else if (m.cmd === 'turn') { A.darts = []; A.person = false; A.pending = null; A.empty = null; return; }
        else if (m.cmd === 'pop') { A.darts.pop(); A.pending = null; if (!A.darts.length) A.empty = null; return; }
        else {
          const cur = new Uint8ClampedArray(m.cur); A.mode = m.mode; A.person = m.person;
          if (m.cmd === 'base') { A.ref = cur; A.person = false; A.pending = null; A.again = false; } else if (m.cmd === 'drift') A.drift(cur); else A.evaluate(cur);
        }
      } catch (err) { A.debug.err = String(err); }
      self.postMessage({ id: m.id, events: out, person: A.person, again: !!A.again, debug: { last: A.debug.last, ev: A.debug.ev, evalMs: A.debug.evalMs, ridge: A.debug.ridge, err: A.debug.err }, dmed: A.dmed, nDarts: A.darts.length });
    };
  }

  // light check that the board is still where it was: classify only the sample points (no full-frame maps)
  function quickScore(H, img) {
    const { data, width: w, height: h } = img;
    let sc = 0, tot = 0;
    for (const [X, Y, c, wt] of SAMPLES) {
      const [u, v] = H3.apply(H, X, Y); tot += wt;
      const x = Math.round(u - 0.5), y = Math.round(v - 0.5); if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const j = (y * w + x) * 4, k = classify(data.subarray(j, j + 4), 1).cls[0];
      sc += wt * (c ? (k === c ? 1 : k ? -0.5 : 0) : (k ? 0 : 1));
    }
    return sc / tot;
  }

  g.Vision = { H3, REF, refPts, detect, assess, pose, refine, matchScore, quickScore, makeMaps, classify, Analyzer, Detector, SAMPLES };
})(window);
