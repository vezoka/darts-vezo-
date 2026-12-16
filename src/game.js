/* X01 match logic. The match is an event log; everything else is derived. */
(function (g) {
  'use strict';
  const B = g.Board;

  function newMatch(cfg) {
    return { v: 1, cfg: JSON.parse(JSON.stringify(cfg)), legs: [{ starter: Math.min(cfg.players.length - 1, Math.max(0, cfg.starter | 0)), turns: [] }], over: false, created: Date.now() };
  }
  function isDouble(d) { return d.mult === 2; }

  // Evaluate one turn from a starting remaining score.
  function evalTurn(t, rem, opened, cfg) {
    let pts = 0, bust = false, out = false, used = 0, op = opened;
    for (const d of t.darts) {
      if (bust || out) break;
      used++;
      let v = B.val(d);
      if (!op) { if (cfg.in === 'double' && isDouble(d)) op = true; else if (cfg.in === 'double') v = 0; else op = true; }
      const nr = rem - pts - v;
      const needSpecial = cfg.out !== 'single';
      if (nr < 0 || (needSpecial && nr === 1) || (nr === 0 && !B.finishOK(d, cfg.out))) { bust = true; break; }
      pts += v;
      if (nr === 0) out = true;
    }
    if (bust) { pts = 0; op = opened; }
    const complete = bust || out || t.darts.length >= 3;
    return { pts, bust, out, used, complete, opened: op };
  }

  // Full derived state
  function state(m) {
    const cfg = m.cfg, n = cfg.players.length;
    const stats = cfg.players.map(() => ({ pts: 0, darts: 0, legs: 0, setLegs: 0, sets: 0, hi: 0, c180: 0, c140: 0, c100: 0, bestOut: 0 }));
    const setMode = cfg.sets > 0;
    let leg = null, rem = null, opened = null, last = null, setNo = 1, legInSet = 0, lastWin = null;
    m.legs.forEach((L, li) => {
      rem = cfg.players.map(() => cfg.start);
      opened = cfg.players.map(() => cfg.in !== 'double');
      L.winner = null;
      legInSet++;
      L.setNo = setNo; L.legInSet = legInSet; L.legNo = li + 1;
      L.turns.forEach(t => {
        const e = evalTurn(t, rem[t.p], opened[t.p], cfg);
        t._e = e; t._before = rem[t.p];
        rem[t.p] -= e.pts; opened[t.p] = e.opened;
        const st = stats[t.p];
        st.pts += e.pts; st.darts += e.out ? e.used : e.complete ? 3 : t.darts.length;
        if (e.complete) {
          st.hi = Math.max(st.hi, e.pts);
          if (e.pts === 180) st.c180++; else if (e.pts >= 140) st.c140++; else if (e.pts >= 100) st.c100++;
        }
        if (e.out) { L.winner = t.p; st.legs++; st.setLegs++; st.bestOut = Math.max(st.bestOut, e.pts); }
      });
      if (L.winner != null) {
        // what this leg decided, for the caller: leg, set or match
        const w = L.winner, ws = stats[w];
        let kind = 'leg';
        if (setMode && ws.setLegs >= cfg.legs) {
          ws.sets++; kind = 'set';
          if (ws.sets >= cfg.sets) kind = 'match';
        } else if (!setMode && ws.legs >= cfg.legs) kind = 'match';
        L.result = { kind, winner: w, setNo, legInSet, legNo: li + 1 };
        lastWin = L.result;
        if (kind === 'set' || kind === 'match') { if (li < m.legs.length - 1) { stats.forEach(x => { x.setLegs = 0; }); setNo++; legInSet = 0; } }
      }
      leg = L; last = li;
    });
    const L = leg;
    const lastTurn = L.turns[L.turns.length - 1] || null;
    let cur, player;
    if (lastTurn && !lastTurn.done) { cur = lastTurn; player = lastTurn.p; }
    else {
      cur = null;
      player = lastTurn ? (lastTurn.p + 1) % n : L.starter;
    }
    const e = cur ? cur._e : { pts: 0, bust: false, out: false, used: 0, complete: false };
    const matchWinner = L.result && L.result.kind === 'match' ? L.result.winner : -1;
    return {
      cfg, n, legIndex: last, leg: L, player, turn: cur,
      darts: cur ? cur.darts : [], turnPts: e.pts, bust: e.bust, out: e.out, complete: e.complete,
      remaining: rem, // already includes current turn points (not bust)
      before: cur ? cur._before : rem[player],
      opened,
      stats: stats.map(s => ({ ...s, avg: s.darts ? (s.pts / s.darts) * 3 : 0 })),
      legWinner: L.winner, matchWinner: matchWinner >= 0 ? matchWinner : null, result: L.result || null,
      setNo: L.setNo, legInSet: L.legInSet, setMode,
    };
  }

  function curTurn(m, create) {
    const s = state(m);
    if (s.turn) return s.turn;
    if (!create) return null;
    const t = { p: s.player, darts: [], done: false };
    s.leg.turns.push(t);
    return t;
  }

  function addDart(m, d) {
    const s = state(m);
    if (s.legWinner != null) return false;
    if (s.turn && s.complete) return false;
    const t = curTurn(m, true);
    t.darts.push(clean(d));
    return true;
  }
  function clean(d) { const o = { seg: d.seg, mult: d.mult, src: d.src || 'manual' }; if (d.pos) o.pos = d.pos; if (d.conf != null) o.conf = d.conf; return o; }

  function setDart(m, i, d) {
    const t = curTurn(m, false);
    if (!t || i >= t.darts.length) return addDart(m, d);
    t.darts[i] = clean({ ...d, pos: d.pos || t.darts[i].pos, src: 'manual' });
    // truncate darts that can no longer count
    const s = state(m);
    const e = s.turn._e;
    if ((e.bust || e.out) && t.darts.length > e.used) t.darts.length = e.used;
    return true;
  }

  // close the current turn (takeout / next button). Pads with misses.
  function confirm(m) {
    const s = state(m);
    let t = s.turn;
    if (!t) { t = curTurn(m, true); }
    const e = state(m).turn._e;
    if (!e.complete) while (t.darts.length < 3) t.darts.push({ seg: 0, mult: 0, src: 'auto' });
    t.done = true;
    return state(m);
  }

  function nextLeg(m) {
    const s = state(m);
    const t = s.turn; if (t) t.done = true;
    if (s.matchWinner != null) { m.over = true; return; }
    const prev = m.legs[m.legs.length - 1];
    m.legs.push({ starter: (prev.starter + 1) % s.n, turns: [] });
  }

  // remove the most recent dart; returns description of what was undone
  function undo(m) {
    let L = m.legs[m.legs.length - 1];
    if (!L.turns.length && m.legs.length > 1) { m.legs.pop(); L = m.legs[m.legs.length - 1]; m.over = false; }
    const t = L.turns[L.turns.length - 1];
    if (!t) return null;
    t.done = false;
    // auto-padded misses: just reopen the turn
    if (t.darts.length && t.darts[t.darts.length - 1].src === 'auto') {
      while (t.darts.length && t.darts[t.darts.length - 1].src === 'auto') t.darts.pop();
      return { reopened: true };
    }
    const d = t.darts.pop();
    if (!t.darts.length) L.turns.pop();
    return d || null;
  }

  g.Game = { newMatch, state, addDart, setDart, confirm, nextLeg, undo };
})(window);
