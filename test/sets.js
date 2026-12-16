global.window = global; require('../src/board.js'); require('../src/game.js');
const { Game: G } = window;
const m = G.newMatch({ players: [{ name: 'A' }, { name: 'B' }], start: 101, out: 'single', in: 'straight', legs: 2, sets: 2 });
const winLeg = w => { // player w checks out 101 with T20 T19 S2 (60+57=117>101) -> use T20 S20 S20? 60+20+20=100 no. use T20 T13 S2 = 60+39+2=101
  let s = G.state(m);
  while (s.player !== w) { G.confirm(m); s = G.state(m); }
  G.addDart(m, { seg: 20, mult: 3 }); G.addDart(m, { seg: 13, mult: 3 }); G.addDart(m, { seg: 2, mult: 1 });
  s = G.state(m); const r = s.result; G.nextLeg(m); return r && `${r.kind} set${r.setNo} leg${r.legInSet} -> ${'AB'[r.winner]}`;
};
for (const w of [0, 0, 1, 1, 0, 1, 1]) { const r = winLeg(w); console.log(r, '| over:', !!m.over); if (m.over) break; }
