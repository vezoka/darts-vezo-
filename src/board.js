/* Board geometry, scoring, checkout suggestions, vector board drawing */
(function (g) {
  'use strict';
  const SEG = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  // Standard steel-tip board radii in mm
  const R = { bull: 6.35, obull: 15.9, tIn: 99, tOut: 107, dIn: 162, dOut: 170, edge: 226 };
  const RAD = Math.PI / 180;

  // board coords: mm, origin = bull, x right, y up
  function angleOf(x, y) { return ((Math.atan2(x, y) / RAD) + 369) % 360; } // 0 = boundary 5|20
  function hit(x, y) {
    const r = Math.hypot(x, y);
    if (r <= R.bull) return { seg: 25, mult: 2 };
    if (r <= R.obull) return { seg: 25, mult: 1 };
    if (r > R.dOut) return { seg: 0, mult: 0 };
    const seg = SEG[Math.floor(angleOf(x, y) / 18) % 20];
    const mult = r >= R.tIn && r <= R.tOut ? 3 : r >= R.dIn ? 2 : 1;
    return { seg, mult };
  }
  // distance in mm to the closest scoring boundary (for confidence)
  function margin(x, y) {
    const r = Math.hypot(x, y);
    let m = Infinity;
    for (const b of [R.bull, R.obull, R.tIn, R.tOut, R.dIn, R.dOut]) m = Math.min(m, Math.abs(r - b));
    if (r > R.obull && r < R.dOut + 2) {
      const a = angleOf(x, y) % 18;
      m = Math.min(m, r * Math.sin(Math.min(a, 18 - a) * RAD));
    }
    return m;
  }
  const val = d => (d ? d.seg * d.mult : 0);
  function label(d) {
    if (!d) return '';
    if (d.seg === 0) return '0';
    if (d.seg === 25) return d.mult === 2 ? 'Bull' : '25';
    return (d.mult === 3 ? 'T' : d.mult === 2 ? 'D' : '') + d.seg;
  }
  // centre of a segment area in board coords (to draw manual darts on the board)
  function centerOf(d) {
    if (!d || d.seg === 0) return null;
    if (d.seg === 25) return d.mult === 2 ? [0, 0] : [0, 11];
    const i = SEG.indexOf(d.seg);
    const r = d.mult === 3 ? 103 : d.mult === 2 ? 166 : (i % 2 ? 135 : 60);
    const a = i * 18 * RAD;
    return [r * Math.sin(a), r * Math.cos(a)];
  }

  // ---------- checkout suggestions ----------
  const ALL = [];
  for (let s = 1; s <= 20; s++) for (let m = 1; m <= 3; m++) ALL.push({ seg: s, mult: m });
  ALL.push({ seg: 25, mult: 1 }, { seg: 25, mult: 2 });
  const DPREF = [20, 16, 8, 18, 12, 10, 4, 25, 6, 14, 2, 9, 19, 17, 15, 13, 11, 7, 5, 3, 1];
  function finishOK(d, out) { return out === 'single' ? d.seg > 0 : out === 'master' ? d.mult >= 2 : d.mult === 2; }
  function setupCost(d) {
    if (d.mult === 3) return d.seg === 20 ? 0 : d.seg === 19 ? 0.6 : d.seg === 18 ? 1.6 : d.seg === 17 ? 2 : 2.5 + (20 - d.seg) * 0.15;
    if (d.mult === 1) return d.seg === 25 ? 3.5 : 1.2 + (20 - d.seg) * 0.02;
    return d.seg === 25 ? 4.5 : 5.5;
  }
  function finishCost(d) {
    const i = DPREF.indexOf(d.seg);
    return (d.mult === 2 ? 0 : d.mult === 3 ? 3 : 1.5) + i * 0.35;
  }
  const memo = new Map();
  function checkout(rem, darts, out) {
    if (rem < 1 || rem > 180 || darts < 1) return null;
    const key = rem + '|' + darts + '|' + out;
    if (memo.has(key)) return memo.get(key);
    const fin = ALL.filter(d => finishOK(d, out));
    let best = null, bc = Infinity;
    for (const f of fin) if (val(f) === rem) { const c = finishCost(f); if (c < bc) { bc = c; best = [f]; } }
    if (!best && darts >= 2) {
      for (const a of ALL) { const r1 = rem - val(a); if (r1 < 1) continue;
        for (const f of fin) if (val(f) === r1) { const c = setupCost(a) + finishCost(f); if (c < bc) { bc = c; best = [a, f]; } } }
    }
    if (!best && darts >= 3) {
      for (const a of ALL) { const r1 = rem - val(a); if (r1 < 2) continue;
        for (const b of ALL) { const r2 = r1 - val(b); if (r2 < 1) continue;
          for (const f of fin) if (val(f) === r2) { const c = setupCost(a) + setupCost(b) * 1.1 + finishCost(f); if (c < bc) { bc = c; best = [a, b, f]; } } } }
    }
    memo.set(key, best);
    return best;
  }

  // ---------- vector board (SVG) ----------
  const COL = { black: '#1d1d1f', cream: '#e6dcc0', red: '#d9443f', green: '#2f9e63', wire: 'rgba(210,210,215,.45)' };
  function arc(r1, r2, a1, a2) {
    const p = (r, a) => [(r * Math.sin(a * RAD)).toFixed(2), (-r * Math.cos(a * RAD)).toFixed(2)];
    const [x1, y1] = p(r2, a1), [x2, y2] = p(r2, a2), [x3, y3] = p(r1, a2), [x4, y4] = p(r1, a1);
    return `M${x1} ${y1}A${r2} ${r2} 0 0 1 ${x2} ${y2}L${x3} ${y3}A${r1} ${r1} 0 0 0 ${x4} ${y4}Z`;
  }
  function svg(opts = {}) {
    const numbers = opts.numbers !== false;
    let s = `<svg viewBox="-240 -240 480 480" xmlns="http://www.w3.org/2000/svg" class="${opts.cls || ''}" aria-hidden="true">`;
    s += `<circle r="236" fill="#111"/><circle r="${R.dOut}" fill="${COL.black}"/>`;
    SEG.forEach((n, i) => {
      const a1 = i * 18 - 9, a2 = i * 18 + 9, dark = i % 2 === 0;
      const ring = dark ? COL.red : COL.green, single = dark ? COL.black : COL.cream;
      s += `<path d="${arc(R.obull, R.tIn, a1, a2)}" fill="${single}"/>`;
      s += `<path d="${arc(R.tIn, R.tOut, a1, a2)}" fill="${ring}"/>`;
      s += `<path d="${arc(R.tOut, R.dIn, a1, a2)}" fill="${single}"/>`;
      s += `<path d="${arc(R.dIn, R.dOut, a1, a2)}" fill="${ring}"/>`;
      if (numbers) {
        const a = i * 18 * RAD, r = 200;
        s += `<text x="${(r * Math.sin(a)).toFixed(1)}" y="${(-r * Math.cos(a)).toFixed(1)}" fill="#ededed" font-size="30" font-weight="600" text-anchor="middle" dominant-baseline="central" font-family="Nunito,ui-rounded,system-ui,sans-serif">${n}</text>`;
      }
    });
    s += `<circle r="${R.obull}" fill="${COL.green}"/><circle r="${R.bull}" fill="${COL.red}"/>`;
    s += `<g stroke="${COL.wire}" stroke-width="1.2" fill="none">`;
    for (const r of [R.obull, R.tIn, R.tOut, R.dIn, R.dOut]) s += `<circle r="${r}"/>`;
    s += `</g><g class="marks"></g></svg>`;
    return s;
  }

  g.Board = { SEG, R, RAD, hit, margin, val, label, centerOf, checkout, finishOK, svg, angleOf };
})(window);
