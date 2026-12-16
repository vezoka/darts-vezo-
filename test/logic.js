global.window = global;
require('../src/board.js'); require('../src/game.js');
const { Board: B, Game: G } = window;
const lab = a => a ? a.map(B.label).join(' ') : null;
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) { console.log('FAIL', m, a, '!=', b); process.exitCode = 1; } else console.log('ok  ', m, '=', JSON.stringify(a)); };
eq(lab(B.checkout(170, 3, 'double')), 'T20 T20 Bull', '170');
eq(lab(B.checkout(100, 3, 'double')), 'T20 D20', '100');
eq(lab(B.checkout(50, 3, 'double')), 'Bull', '50');
eq(lab(B.checkout(41, 3, 'double')), '9 D16', '41');
eq(lab(B.checkout(2, 3, 'double')), 'D1', '2');
eq(B.checkout(1, 3, 'double'), null, '1');
eq(B.checkout(169, 3, 'double'), null, '169 (no checkout)');
eq(lab(B.checkout(60, 1, 'single')), 'T20', '60 single-out 1 dart');
eq(B.checkout(100, 1, 'double'), null, '100 with one dart');
eq(B.hit(0, 103), { seg: 20, mult: 3 }, 'hit T20');
eq(B.hit(0, 0), { seg: 25, mult: 2 }, 'hit bull');
eq(B.hit(-134.3, -97.6), { seg: 16, mult: 2 }, 'hit D16');
eq(B.hit(200, 0), { seg: 0, mult: 0 }, 'hit outside');
// game flow: 301 double out
const m = G.newMatch({ players: [{ name: 'A' }, { name: 'B' }], start: 301, out: 'double', in: 'straight', legs: 1 });
const add = (s, mu) => G.addDart(m, { seg: s, mult: mu });
add(20, 3); add(20, 3); add(20, 3); // 180 -> 121
eq(G.state(m).remaining, [121, 301], 'after 180');
eq(G.state(m).complete, true, 'turn complete');
G.confirm(m); add(20, 1); G.confirm(m); // B: 20 + 2 auto misses
eq(G.state(m).remaining, [121, 281], 'B early close padded');
add(20, 3); add(20, 3); // A: 121 - 120 = 1 -> bust
eq([G.state(m).bust, G.state(m).remaining[0]], [true, 121], 'bust leaves 1');
G.confirm(m); G.confirm(m); // B misses entirely
add(20, 3); add(11, 1); add(5, 2); // 60+11+10 = 81 -> 40 left
eq(G.state(m).remaining[0], 40, 'A 81');
G.confirm(m); G.confirm(m);
add(20, 1); add(20, 1); // single out not allowed -> 0 not double -> bust
eq(G.state(m).bust, true, 'finish on single = bust');
G.undo(m); add(20, 2); // replace with D20 after 20: 40-20=20 then D20=40 > 20 -> bust? -> check
eq(G.state(m).bust, true, '20 then D20 overshoots = bust');
G.undo(m); add(10, 2); // 20 + D10 = 40 -> checkout
eq([G.state(m).out, G.state(m).legWinner], [true, 0], 'checkout D10');
eq(Math.round(G.state(m).stats[0].avg * 10) / 10, Math.round(301 / (3 + 3 + 3 + 3 + 2) * 3 * 10) / 10, 'average');
G.nextLeg(m); eq(m.over, true, 'match over (1 leg)');
// double in
const m2 = G.newMatch({ players: [{ name: 'A' }], start: 501, out: 'double', in: 'double', legs: 1 });
G.addDart(m2, { seg: 20, mult: 3 }); G.addDart(m2, { seg: 10, mult: 2 }); G.addDart(m2, { seg: 20, mult: 1 });
eq(G.state(m2).remaining, [471], 'double-in: T20 ignored, D10+20 counted');
