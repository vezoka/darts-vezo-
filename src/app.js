/* UI, camera, calibration and game flow */
(() => {
  'use strict';
  const { Board: B, Game: G, Vision: V } = window;
  const H3 = V.H3, RAD = Math.PI / 180;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ORANGE = '#ff6a45';
  const COLORS = Array(8).fill(ORANGE); // one app colour: every player plays on orange
  const fmt1 = v => v.toFixed(1).replace('.', ',');
  const SEMI = { pos: '#33d1a0', warn: '#ffc83d', neg: '#ff6a45', mute: 'rgba(255,241,214,.66)', ink: '#fff1d6' };
  const ONP = { pos: '#0e8a5f', warn: '#b26b00', neg: '#d2361c', mute: 'rgba(29,26,22,.45)' }; // semantic colours on paper
  const store = {
    get(k, d) { try { const v = localStorage.getItem('dartspro.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('dartspro.' + k, JSON.stringify(v, (key, val) => key[0] === '_' ? undefined : val)); } catch (e) { /* ignore */ } },
    del(k) { try { localStorage.removeItem('dartspro.' + k); } catch (e) { /* ignore */ } },
  };
  const S = Object.assign({ count: 2, names: Array.from({ length: 8 }, (_, i) => `Játékos ${i + 1}`), start: 501, out: 'double', in: 'straight', legs: 1, format: 'legs', sets: 2, setLegs: 3, starter: 0, camera: true, voice: true }, store.get('settings', {}));
  const saveSettings = () => store.set('settings', S);
  const video = $('#video');
  const log = [];
  const dbg = (...a) => { log.push([Math.round(performance.now()), ...a]); if (log.length > 300) log.shift(); };

  document.documentElement.classList.add('js');
  // =============== SETUP ===============
  const OUT_TXT = { single: 'Szimpla kiszálló', double: 'Dupla kiszálló', master: 'Mester kiszálló' };
  function formatText(c) {
    return c.sets > 0 ? `${c.sets} nyert szettig, szettenként ${c.legs} leg` : c.legs > 1 ? `${c.legs} nyert legig` : 'Egy leg';
  }
  function renderPreview() {
    const names = S.names.slice(0, S.count).map((n, i) => n.trim() || `Játékos ${i + 1}`);
    const cfg = S.format === 'sets' ? { sets: S.sets, legs: S.setLegs } : { sets: 0, legs: S.legs };
    const st = Math.min(S.starter, names.length - 1);
    const chip = (n, i) => `<span${i === st ? ' class="first"' : ''}>${esc(n)}${i === st ? '<small>kezd</small>' : ''}</span>`;
    const pl = names.length === 2 ? `${chip(names[0], 0)}<span class="vs">vs</span>${chip(names[1], 1)}` : names.map(chip).join('');
    $('#preview').innerHTML = `<div class="pv-board">${B.svg({ numbers: false })}</div><div class="pv-score">${S.start}</div>
      <div class="pv-lines"><span>${OUT_TXT[S.out]}${S.in === 'double' ? ', dupla beszálló' : ''}</span><span>${formatText(cfg)}</span></div>
      <div class="pv-players">${pl}</div>`;
  }
  function renderSetup() {
    const sets = S.format === 'sets';
    $('#setsRow').hidden = !sets;
    $('#sCount').textContent = S.sets; $('#sMinus').disabled = S.sets <= 1; $('#sPlus').disabled = S.sets >= 7;
    const lv = sets ? S.setLegs : S.legs;
    $('#legsLbl').textContent = sets ? 'Nyert leg egy szetthez' : 'Nyert leg a győzelemhez';
    $('#lCount').textContent = lv; $('#lMinus').disabled = lv <= 1; $('#lPlus').disabled = lv >= 11;
    $('#pList').innerHTML = Array.from({ length: S.count }, (_, i) =>
      `<div class="item prow"><input type="text" data-i="${i}" value="${esc(S.names[i])}" maxlength="18" enterkeyhint="done" autocomplete="off" aria-label="${i + 1}. játékos neve">${S.count > 1 ? `<button class="kz" data-start="${i}" aria-pressed="${i === Math.min(S.starter, S.count - 1)}" aria-label="${i + 1}. játékos kezd">Kezd</button>` : ''}<button class="ib" data-del="${i}" aria-label="${i + 1}. játékos törlése"${S.count <= 1 ? ' hidden' : ''}><svg class="ic" aria-hidden="true"><use href="#i-x"/></svg></button></div>`).join('');
    $('#pAdd').disabled = S.count >= 8;
    $('#pNote').textContent = S.count > 1 ? `${S.count} játékos, ebben a sorrendben dobnak. A Kezd gombbal választod ki, ki dob elsőnek` : 'Egyedül gyakorolsz';
    document.querySelectorAll('#setup .segc').forEach(sc => sc.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(String(S[sc.dataset.k]) === b.dataset.v))));
    $('#optCam').checked = S.camera; $('#optVoice').checked = S.voice;
    const saved = store.get('match', null);
    $('#resumeBtn').hidden = !(saved && !saved.over && saved.legs);
    renderPreview();
  }
  $('#pList').addEventListener('input', e => { const i = +e.target.dataset.i; if (i >= 0) { S.names[i] = e.target.value; saveSettings(); renderPreview(); } });
  $('#pList').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
  $('#pList').addEventListener('click', e => {
    const k = e.target.closest('[data-start]');
    if (k) { S.starter = +k.dataset.start; saveSettings(); renderSetup(); buzz(10); return; }
    const b = e.target.closest('[data-del]'); if (!b || S.count <= 1) return;
    const i = +b.dataset.del;
    S.names.splice(i, 1); S.names.push(`Játékos ${S.names.length + 1}`); S.count--;
    if (S.starter > i || S.starter >= S.count) S.starter = Math.max(0, S.starter - 1);
    saveSettings(); renderSetup(); buzz(10);
  });
  $('#pAdd').onclick = () => {
    if (S.count >= 8) return;
    S.count++; saveSettings(); renderSetup(); buzz(10);
    const inp = $(`#pList input[data-i="${S.count - 1}"]`); if (inp) { inp.focus(); inp.select(); }
  };
  const stepLegs = d => { if (S.format === 'sets') S.setLegs = Math.min(11, Math.max(1, S.setLegs + d)); else S.legs = Math.min(11, Math.max(1, S.legs + d)); saveSettings(); renderSetup(); };
  $('#lMinus').onclick = () => stepLegs(-1);
  $('#lPlus').onclick = () => stepLegs(1);
  $('#sMinus').onclick = () => { S.sets = Math.max(1, S.sets - 1); saveSettings(); renderSetup(); };
  $('#sPlus').onclick = () => { S.sets = Math.min(7, S.sets + 1); saveSettings(); renderSetup(); };
  document.querySelectorAll('#setup .segc').forEach(sc => sc.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const k = sc.dataset.k; S[k] = k === 'start' ? +b.dataset.v : b.dataset.v; saveSettings(); renderSetup();
  }));
  $('#optCam').onchange = e => { S.camera = e.target.checked; saveSettings(); };
  $('#optVoice').onchange = e => { S.voice = e.target.checked; saveSettings(); };
  if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
    $('#envNote').textContent = 'Itt a böngésző nem ad kamerát (HTTPS kell), a pontokat gombokkal írhatod be';
  else if (window.self !== window.top)
    $('#envNote').textContent = 'Ebben az előnézetben a kamera le van tiltva, a pontokat gombokkal írhatod be. A kamerás módhoz nyisd meg az appot a saját címén';

  let match = null;
  $('#startBtn').onclick = () => {
    unlockAudio();
    match = G.newMatch({
      players: S.names.slice(0, S.count).map((n, i) => ({ name: n.trim() || `Játékos ${i + 1}`, color: COLORS[i] })),
      start: S.start, out: S.out, in: S.in, legs: S.format === 'sets' ? S.setLegs : S.legs, sets: S.format === 'sets' ? S.sets : 0, starter: Math.min(S.starter, S.count - 1),
    });
    saveMatch(); enterGame();
  };
  $('#resumeBtn').onclick = () => { unlockAudio(); match = store.get('match', null); if (match) enterGame(); };
  const saveMatch = () => store.set('match', match);

  // =============== AUDIO / VOICE / HAPTICS ===============
  let ac = null;
  function unlockAudio() {
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) { /* no audio */ }
    try { if (window.speechSynthesis) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } } catch (e) { /* ignore */ }
  }
  function tone(freq, dur = 0.09, type = 'sine', vol = 0.18) {
    if (!ac) return;
    try {
      const o = ac.createOscillator(), gn = ac.createGain(), t = ac.currentTime;
      o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.7, t + dur);
      gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(gn).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* ignore */ }
  }
  const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* ignore */ } };
  let caller = null;
  function pickVoice() {
    try { const vs = speechSynthesis.getVoices(); caller = vs.find(v => /en-GB/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang)) || null; } catch (e) { /* ignore */ }
  }
  if (window.speechSynthesis) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  function say(t) {
    if (!S.voice || !window.speechSynthesis) return;
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'en-GB'; if (caller) u.voice = caller; u.rate = 0.98; speechSynthesis.speak(u); } catch (e) { /* ignore */ }
  }
  // the referee's words, as the PDC caller says them
  const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  function words(n) {
    if (n < 20) return ONES[n];
    if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
    return 'one hundred' + (n % 100 ? ' and ' + words(n % 100) : '');
  }
  const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth', 'twenty-first'];
  const ordinal = n => ORD[n] || n + 'th';
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  function gameShot(r) {
    if (r.kind === 'match') return ['Game shot', 'and the match'];
    if (r.kind === 'set') return ['Game shot', `and the ${ordinal(r.setNo)} set`];
    return ['Game shot', `and the ${ordinal(r.setNo && match.cfg.sets ? r.legInSet : r.legNo)} leg`];
  }

  // =============== GAME SCREEN ===============
  let selSlot = -1, mult = 1, padOpen = false, docked = false, paused = false;
  let shownRem = null, remAnim = 0, lastPlayer = -1, coPrev = null;
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const show = id => { for (const s of ['setup', 'game', 'calib']) $('#' + s).hidden = s !== id; document.documentElement.dataset.screen = id; };

  function enterGame() {
    show('game');
    selSlot = -1; mult = 1; padOpen = false; docked = !S.camera;
    shownRem = null; lastPlayer = -1; coPrev = null;
    buildKeys();
    render();
    if (S.camera) startCamera(); else manualMode('A pontokat a gombokkal írd be');
    wake();
    const st0 = G.state(match);
    if (!st0.leg.turns.length && st0.legIndex === 0) setTimeout(gameOn, 400);
  }
  function manualMode(msg) {
    $('#game').classList.add('nocam');
    $('#board2d').hidden = false; $('#board2d').innerHTML = B.svg({ numbers: true });
    setStatus(S.camera ? 'Kamera nem elérhető' : 'Kézi mód', S.camera ? SEMI.warn : SEMI.mute);
    $('#camHint').textContent = msg || ''; shownStatus.hint = msg || '';
    docked = true; padOpen = false; render();
  }

  function buildKeys() {
    let h = '';
    for (let n = 1; n <= 20; n++) h += `<button class="key" data-s="${n}">${n}</button>`;
    h += `<button class="key wide" data-s="25" id="bullKey">Bull<small>25</small></button><button class="key alt" data-s="0">Mellé</button><button class="key alt" data-a="undo" aria-label="Utolsó nyíl visszavonása"><svg class="ic" aria-hidden="true"><use href="#i-undo"/></svg></button><button class="key go" data-a="next" aria-label="Következő játékos"><svg class="ic" aria-hidden="true"><use href="#i-next"/></svg></button>`;
    $('#keys').innerHTML = h;
  }
  $('#mult').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; mult = +b.dataset.m; renderPad(G.state(match)); buzz(8); });
  $('#keys').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.a) { $(b.dataset.a === 'undo' ? '#undoBtn' : '#nextBtn').click(); return; }
    const s = +b.dataset.s;
    const d = s === 0 ? { seg: 0, mult: 0 } : s === 25 ? { seg: 25, mult: mult === 2 ? 2 : 1 } : { seg: s, mult };
    d.src = 'manual';
    buzz(10); tone(660, 0.05, 'sine', 0.08);
    enterDart(d);
  });
  function enterDart(d) {
    const st = G.state(match);
    if (selSlot >= 0 && st.turn && selSlot < st.darts.length) {
      const i = selSlot;
      G.setDart(match, i, d); selSlot = -1; mult = 1; if (!docked) padOpen = false; changed('edit', i);
    } else {
      if (st.legWinner != null || (st.turn && st.complete)) { flashRemain(); return; }
      G.addDart(match, d); mult = 1; if (!docked) padOpen = false; changed('add');
    }
  }
  // a dart tile is the correction button: tap a thrown dart to fix it, tap an empty one to type it in
  $('#darts').addEventListener('click', e => {
    const t = e.target.closest('.tile'); if (!t) return;
    const i = +t.dataset.i, st = G.state(match);
    if (i < st.darts.length) {
      if (selSlot === i && (padOpen || docked)) { selSlot = -1; padOpen = false; }
      else { selSlot = i; const dd = st.darts[i]; mult = dd.mult === 3 ? 3 : dd.mult === 2 ? 2 : 1; padOpen = true; }
    } else {
      if (st.legWinner != null || (st.turn && st.complete)) { flashRemain(); return; }
      selSlot = -1; mult = 1; padOpen = true;
    }
    buzz(8); render();
  });
  $('#padClose').onclick = () => { padOpen = false; selSlot = -1; render(); };
  $('#undoBtn').onclick = () => {
    const d = G.undo(match);
    if (!d) return;
    if (d.src === 'cam' && det) det.popDart();
    selSlot = -1; buzz(15); closeModal(); $('#win').hidden = true; changed('undo');
  };
  $('#nextBtn').onclick = () => { const st = G.state(match); if (st.legWinner != null) { legWon(); return; } nextPlayer(true); };
  $('#quitBtn').onclick = () => openModal(`<div class="mcard" role="dialog" aria-modal="true" aria-labelledby="mTitle"><h2 id="mTitle">Kilépsz a játékból?</h2><p class="lead">Az állás megmarad, később folytathatod</p><div class="mbtns"><button class="btn pri" id="mQuit">Kilépés</button><button class="btn" id="mStay">Maradok</button></div></div>`, {
    mQuit: () => { closeModal(); leaveGame(); }, mStay: closeModal,
  });
  $('#pauseBtn').onclick = () => { paused = !paused; $('#pauseBtn').innerHTML = `<svg class="ic" aria-hidden="true"><use href="#i-${paused ? 'play' : 'pause'}"/></svg>`; syncDet(); updateStatus(); };

  function leaveGame() {
    stopCamera(); stopAutoCal(); unwake(); show('setup'); renderSetup();
  }

  function changed(kind, idx) {
    saveMatch();
    const st = G.state(match);
    render(st, kind, idx);
    if ((kind === 'add' || (kind === 'edit' && st.out)) && st.turn && st.complete) {
      if (st.out) { tone(880, 0.12); setTimeout(() => tone(1320, 0.18), 120); buzz([40, 60, 120]); setTimeout(legWon, 350); }
      else if (st.bust) { tone(180, 0.35, 'sawtooth', 0.12); buzz([60, 40, 60]); say('No score'); }
      else { say(st.turnPts ? cap(words(st.turnPts)) : 'No score'); if (st.turnPts === 180) confetti(40); }
    } else if (kind === 'add') { tone(st.darts[st.darts.length - 1].seg ? 990 : 330, 0.07); buzz(20); }
    syncDet(); updateStatus();
  }

  function nextPlayer(manual) {
    const st = G.state(match);
    if (st.legWinner != null) return;
    G.confirm(match);
    if (det) det.newTurn();
    selSlot = -1; mult = 1; if (!docked) padOpen = false; saveMatch();
    const ns = G.state(match);
    render(ns, 'next');
    const p = ns.cfg.players[ns.player], rem = ns.remaining[ns.player];
    tone(520, 0.08); buzz(15);
    if (rem <= 170 && ns.opened[ns.player] && B.checkout(rem, 3, ns.cfg.out)) say(`${p.name}, you require ${words(rem)}`);
    syncDet(); updateStatus();
    if (manual) dbg('next-manual');
  }

  // checkout: the whole screen celebrates with the PDC call, and the score can still be taken back
  function legWon() {
    const st = G.state(match);
    if (st.legWinner == null || !st.result) return;
    const r = st.result, w = st.cfg.players[r.winner];
    const [c1, c2] = gameShot(r);
    const sets = st.cfg.sets > 0, P = st.cfg.players;
    const score = arr => arr.join('–');
    let sub = `${st.turnPts} pontos kiszálló`;
    if (r.kind === 'match') sub += sets ? `, ${score(st.stats.map(x => x.sets))} szettben` : `, ${score(st.stats.map(x => x.legs))} legben`;
    else if (r.kind === 'set') sub += `, a szettek állása ${score(st.stats.map(x => x.sets))}`;
    else if (sets) sub += `, ${score(st.stats.map(x => x.setLegs))} ebben a szettben`;
    else if (st.cfg.legs > 1) sub += `, ${score(st.stats.map(x => x.legs))} legben`;
    $('#winCall').textContent = c1; $('#winCall2').textContent = c2;
    $('#winName').textContent = w.name; $('#winSub').textContent = sub;
    const wv = $('#win'); wv.className = 'win ' + r.kind; wv.hidden = false;
    wv.style.animation = 'none'; void wv.offsetWidth; wv.style.animation = '';
    $('#winGo').innerHTML = `${r.kind === 'match' ? 'Eredmények' : r.kind === 'set' ? 'Következő szett' : 'Következő leg'}<svg class="ic" aria-hidden="true"><use href="#i-next"/></svg>`;
    say(`${c1}, ${c2}, ${w.name}`);
    setTimeout(() => confetti(r.kind === 'leg' ? 50 : 90), 220);
    syncDet(); updateStatus();
    void P;
  }
  $('#winUndo').onclick = () => { $('#win').hidden = true; $('#undoBtn').click(); };
  $('#winGo').onclick = () => {
    const st = G.state(match);
    $('#win').hidden = true;
    if (st.result && st.result.kind === 'match') { matchSummary(); return; }
    G.nextLeg(match); if (det) det.newTurn(); saveMatch();
    render(G.state(match), 'next'); syncDet(); updateStatus(); gameOn();
  };
  function gameOn() {
    const st = G.state(match), p = st.cfg.players[st.player];
    const t = $('#toast'); t.innerHTML = `<b>Game on</b><span>${esc(p.name)} kezd</span>`;
    t.hidden = false; t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
    clearTimeout(gameOn.t); gameOn.t = setTimeout(() => { t.hidden = true; }, 1700);
    say(`${p.name} to throw first. Game on`);
  }
  function matchSummary() {
    const st = G.state(match);
    const w = st.cfg.players[st.matchWinner], sets = st.cfg.sets > 0;
    const rows = st.cfg.players.map((p, i) => { const s2 = st.stats[i]; return `<tr><td>${esc(p.name)}</td>${sets ? `<td>${s2.sets}</td>` : ''}<td>${s2.legs}</td><td>${fmt1(s2.avg)}</td><td>${s2.hi}</td><td>${s2.c180}</td><td>${s2.bestOut || '–'}</td></tr>`; }).join('');
    openModal(`<div class="mcard" role="dialog" aria-modal="true" aria-labelledby="mTitle">
      <h2 id="mTitle"><span class="hl">${esc(w.name)}</span> nyerte a meccset</h2>
      <table class="st"><thead><tr><th>Játékos</th>${sets ? '<th>Szett</th>' : ''}<th>Leg</th><th>Átlag</th><th>Legjobb kör</th><th>180</th><th>Kiszálló</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="mbtns"><button class="btn go" id="mAgain">Visszavágó</button><button class="btn" id="mNew">Új meccs</button><button class="btn soft" id="mUndo">Utolsó nyíl visszavonása</button></div></div>`, {
      mAgain: () => { closeModal(); const cfg = match.cfg; match = G.newMatch(cfg); saveMatch(); if (det) det.newTurn(); render(G.state(match), 'next'); syncDet(); updateStatus(); gameOn(); },
      mNew: () => { closeModal(); match.over = true; saveMatch(); leaveGame(); },
      mUndo: () => { closeModal(); $('#undoBtn').click(); },
    });
  }

  let modalOpen = false;
  function openModal(html, handlers) {
    const m = $('#modal'); m.innerHTML = html; m.hidden = false; modalOpen = true;
    for (const [id, fn] of Object.entries(handlers || {})) { const b = m.querySelector('#' + id); if (b) b.onclick = fn; }
  }
  function closeModal() { $('#modal').hidden = true; $('#modal').innerHTML = ''; modalOpen = false; }

  function flashRemain() { buzz([30, 30, 30]); tone(220, 0.12, 'triangle', 0.1); shake(); }
  function shake() { const r = $('#remain'); r.classList.remove('shake'); void r.offsetWidth; r.classList.add('shake'); }

  // ---- micro motion helpers ----
  function setRem(v) { cancelAnimationFrame(remAnim); $('#remain').textContent = v; shownRem = v; }
  function tweenRem(to) {
    const from = shownRem, t0 = performance.now(), dur = 460;
    cancelAnimationFrame(remAnim); shownRem = to;
    const step = now => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      $('#remain').textContent = Math.round(from + (to - from) * e);
      if (k < 1) remAnim = requestAnimationFrame(step);
    };
    remAnim = requestAnimationFrame(step);
  }
  function confetti(n) {
    if (reduced()) return;
    const cols = COLORS.concat(['#e0453a', '#1f9d5c', '#fff1d6']);
    const r = $('#remain').getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    for (let i = 0; i < n; i++) {
      const e = document.createElement('i'); e.className = 'confetti'; e.style.background = cols[i % cols.length];
      document.body.appendChild(e);
      const a = Math.random() * Math.PI * 2, v = 90 + Math.random() * 200, dx = Math.cos(a) * v, dy = Math.sin(a) * v * 0.7 - 120, rot = (Math.random() - 0.5) * 900;
      const an = e.animate([
        { transform: `translate(${cx}px,${cy}px) rotate(0deg) scale(.6)`, opacity: 1 },
        { transform: `translate(${cx + dx}px,${cy + dy}px) rotate(${rot / 2}deg) scale(1)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${cx + dx * 1.3}px,${cy + dy + 320}px) rotate(${rot}deg) scale(1)`, opacity: 0 },
      ], { duration: 1200 + Math.random() * 600, easing: 'cubic-bezier(.2,.7,.4,1)' });
      an.onfinish = () => e.remove();
    }
  }

  // ---- checkout: always above the score, follows every dart ----
  const sameDart = (a, b) => a && b && a.seg === b.seg && a.mult === b.mult;
  const turnKey = st => st.legIndex + ':' + (st.turn ? st.leg.turns.indexOf(st.turn) : st.leg.turns.length);
  function coRoute(st, rem, key) {
    const left = 3 - st.darts.length;
    if (st.legWinner != null || (st.turn && st.complete && !st.bust)) return { text: '' };
    if (st.bust) return { text: 'Bust, ez a kör nem számít' };
    if (!st.opened[st.player]) return { text: 'Duplával kell kezdeni' };
    // thrown exactly what was suggested: keep the rest of the same route
    if (coPrev && coPrev.key === key && coPrev.n === st.darts.length - 1 && coPrev.route && coPrev.route.length > 1 && sameDart(st.darts[st.darts.length - 1], coPrev.route[0]))
      return { route: coPrev.route.slice(1), hit: true };
    const r = B.checkout(rem, left, st.cfg.out);
    if (r) return { route: r };
    if (rem > 170) return { text: `Még ${rem - 170} a kiszállóig` };
    return { text: left < 3 ? 'Ebben a körben nincs kiszálló' : 'Erről nincs kiszálló' };
  }
  function coHTML(res, anim) {
    if (!res.route) return `<span class="none${anim ? ' in' : ''}">${esc(res.text || '')}</span>`;
    return '<span class="cl">Kiszálló</span>' + res.route.map((d, i) => `<span class="chip${anim ? ' in' : ''}" style="animation-delay:${i * 60}ms">${B.label(d)}</span>`).join('');
  }
  function renderCheckout(st, rem) {
    const el = $('#co'), key = turnKey(st);
    const res = coRoute(st, rem, key);
    const sig = res.route ? res.route.map(B.label).join(' ') : '#' + (res.text || '');
    const prev = coPrev;
    coPrev = { key, n: st.darts.length, route: res.route || null, sig };
    if (prev && prev.sig === sig && el.childElementCount) return;
    if (!prev || reduced()) { el.innerHTML = coHTML(res, false); return; }
    const chips = [...el.querySelectorAll('.chip')];
    if (res.hit && chips.length === res.route.length + 1) {
      const box = el.getBoundingClientRect(), before = chips.map(c => c.getBoundingClientRect());
      const first = chips[0];
      first.style.left = before[0].left - box.left + 'px'; first.style.top = before[0].top - box.top + 'px';
      first.classList.remove('in'); first.classList.add('hit');
      first.addEventListener('animationend', () => first.remove(), { once: true });
      chips.slice(1).forEach((c, i) => { const dx = before[i + 1].left - c.getBoundingClientRect().left; if (dx) c.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.22,1,.36,1)' }); });
      return;
    }
    const old = [...el.children];
    old.forEach(c => c.classList.add('out'));
    setTimeout(() => { if (coPrev && coPrev.sig === sig) el.innerHTML = coHTML(res, true); }, old.length ? 170 : 0);
  }

  // the board ring a dart landed in, as a colour (the dart tiles' signature mark)
  function ringColor(d) {
    if (!d || d.seg === 0) return '';
    if (d.seg === 25) return d.mult === 2 ? 'var(--b-red)' : 'var(--b-green)';
    const dark = B.SEG.indexOf(d.seg) % 2 === 0;
    if (d.mult > 1) return dark ? 'var(--b-red)' : 'var(--b-green)';
    return dark ? 'var(--b-dark)' : 'var(--b-cream)';
  }
  function render(st = G.state(match), kind = '', idx = -1) {
    const P = st.cfg.players, p = P[st.player], sc = $('#score');
    if (kind === 'next' && lastPlayer !== -1 && !reduced()) { const mn = $('#main'); mn.classList.remove('swap'); void mn.offsetWidth; mn.classList.add('swap'); }
    sc.classList.toggle('bust', st.bust);
    const sets = st.cfg.sets > 0;
    const sub = i => sets ? `${st.stats[i].sets} szett, ${st.stats[i].setLegs} leg` : st.cfg.legs > 1 ? `${st.stats[i].legs} leg` : '';
    $('#players').innerHTML = P.length > 1 || sets || st.cfg.legs > 1 ? P.map((q, i) => `<div class="pchip${i === st.player ? ' on' : ''}"><span class="nm"><span>${esc(q.name)}</span>${sub(i) ? `<small>${sub(i)}</small>` : ''}</span><b>${st.remaining[i]}</b></div>`).join('') : '';
    const on = $('#players .pchip.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const rem = st.bust ? st.before : st.remaining[st.player];
    if (shownRem === null || lastPlayer !== st.player || kind === 'next' || reduced()) setRem(rem); else if (rem !== shownRem) tweenRem(rem);
    if (kind === 'add' && st.bust) shake();
    lastPlayer = st.player;
    const s = st.stats[st.player];
    $('#who').textContent = p.name;
    $('#avg').innerHTML = `<small>Átlag</small><b>${fmt1(s.avg)}</b>`;
    renderCheckout(st, rem);
    let h = '';
    for (let i = 0; i < 3; i++) {
      const d = st.darts[i];
      const pop = (kind === 'add' && i === st.darts.length - 1) || (kind === 'edit' && i === idx);
      const cls = ['tile', d ? '' : 'empty', !d && i === st.darts.length && !st.complete ? 'next' : '', selSlot === i ? 'sel' : '', pop ? 'pop' : ''].filter(Boolean).join(' ');
      const rc = ringColor(d), lb = d ? (d.seg === 0 ? 'Mellé' : B.label(d)) : '';
      h += `<button class="${cls}" data-i="${i}" aria-label="${d ? `${i + 1}. nyíl, ${lb}, koppints a javításhoz` : `${i + 1}. nyíl beírása`}">` + (d
        ? `<span class="v">${lb}</span><span class="p">${B.val(d)} pont</span>${rc ? `<span class="ring" style="--rc:${rc}"></span>` : ''}`
        : `<span class="v">${i + 1}. nyíl</span>`) + '</button>';
    }
    h += `<div class="tot"><span class="p">Kör</span><span class="v">${st.bust ? 0 : st.turnPts}</span></div>`;
    $('#darts').innerHTML = h;
    renderPad(st);
    renderBoard2d(st);
  }
  function renderPad(st) {
    $('#score').classList.toggle('docked', docked);
    $('#pad').classList.toggle('open', padOpen && !docked);
    $('#mult').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.m === mult)));
    const pre = mult === 3 ? 'T' : mult === 2 ? 'D' : '';
    document.querySelectorAll('#keys .key[data-s]').forEach(k => { const n = +k.dataset.s; if (n >= 1 && n <= 20) k.textContent = pre + n; });
    const bk = $('#bullKey');
    if (bk) { bk.disabled = mult === 3; bk.innerHTML = `Bull<small>${mult === 2 ? 50 : 25}</small>`; bk.setAttribute('aria-label', `Bull, ${mult === 2 ? 50 : 25} pont`); }
    const d = selSlot >= 0 && st.darts[selSlot];
    $('#padTitle').textContent = d ? `${selSlot + 1}. nyíl javítása, most ${d.seg === 0 ? 'Mellé' : B.label(d)}` : `${Math.min(3, st.darts.length + 1)}. nyíl beírása`;
  }
  function renderBoard2d(st) {
    const el = $('#board2d'); if (el.hidden) return;
    const g = el.querySelector('.marks'); if (!g) return;
    const c = st.cfg.players[st.player].color;
    g.innerHTML = st.darts.map(d => { const pt = d.pos || B.centerOf(d); return pt ? `<circle cx="${pt[0].toFixed(1)}" cy="${(-pt[1]).toFixed(1)}" r="11" fill="${c}" stroke="#1d1a16" stroke-width="4"/>` : ''; }).join('');
  }

  // =============== CAMERA ===============
  const cam = { stream: null, track: null, ready: false, torch: false, devices: [], devId: null };
  let det = null, procTimer = 0, statusOverride = null;
  async function startCamera(devId) {
    $('#board2d').hidden = true; $('#game').classList.remove('nocam'); docked = false;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { manualMode('A kamerához HTTPS-címen kell megnyitni az appot'); return; }
    setStatus('Kamera indítása', SEMI.mute);
    stopCamera();
    const base = { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } };
    const id = devId || store.get('camId', null);
    try {
      let st;
      try { st = await navigator.mediaDevices.getUserMedia({ audio: false, video: id ? { ...base, deviceId: { exact: id } } : { ...base, facingMode: { ideal: 'environment' } } }); }
      catch (e) { if (id && e.name !== 'NotAllowedError') st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...base, facingMode: { ideal: 'environment' } } }); else throw e; }
      cam.stream = st; cam.track = st.getVideoTracks()[0];
      cam.devId = (cam.track.getSettings && cam.track.getSettings().deviceId) || null;
      video.srcObject = st;
      try { await video.play(); } catch (e) { /* autoplay */ }
      await new Promise(r => { if (video.videoWidth) r(); else video.addEventListener('loadedmetadata', r, { once: true }); setTimeout(r, 3000); });
      if (!video.videoWidth) throw new Error('nodims');
      cam.ready = true;
      try { cam.devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); } catch (e) { cam.devices = []; }
      const caps = cam.track.getCapabilities ? cam.track.getCapabilities() : {};
      $('#torchBtn').hidden = !caps.torch;
      setupZoom(caps);
      if (!det) det = new V.Detector(video, onDet);
      clearInterval(procTimer); procTimer = setInterval(procTick, 66);
      dbg('camera', video.videoWidth, video.videoHeight);
      restoreOrAuto();
    } catch (e) {
      dbg('camera-fail', e.name, e.message);
      cam.ready = false;
      const framed = window.self !== window.top;
      manualMode(framed && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'Ebben az előnézetben a kamera le van tiltva, nyisd meg az appot a saját címén'
        : e.name === 'NotAllowedError' || e.name === 'SecurityError' ? 'Nincs engedély a kamerához, engedélyezd a böngésző beállításaiban' : 'A kamera nem indult el, írd be gombokkal');
    }
  }
  function stopCamera() {
    clearInterval(procTimer);
    if (cam.stream) cam.stream.getTracks().forEach(t => t.stop());
    cam.stream = null; cam.track = null; cam.ready = false; cam.torch = false;
    $('#torchBtn').setAttribute('aria-pressed', 'false');
  }
  function setupZoom(caps) {
    const z = caps && caps.zoom;
    $('#zoomRow').hidden = !z;
    if (!z) return;
    const inp = $('#zoom'); inp.min = z.min; inp.max = Math.min(z.max, 6); inp.step = z.step || 0.1;
    const cur = (cam.track.getSettings().zoom) || z.min; inp.value = cur; $('#zoomVal').textContent = (+cur).toFixed(1) + '×';
  }
  $('#zoom').oninput = e => {
    const v = +e.target.value; $('#zoomVal').textContent = v.toFixed(1) + '×';
    if (cam.track) cam.track.applyConstraints({ advanced: [{ zoom: v }] }).catch(() => {});
    if (calUI.open) { calUI.manual = false; calUI.H = null; }
  };
  $('#torchBtn').onclick = async () => {
    if (!cam.track) return;
    cam.torch = !cam.torch;
    try { await cam.track.applyConstraints({ advanced: [{ torch: cam.torch }] }); } catch (e) { cam.torch = false; }
    $('#torchBtn').setAttribute('aria-pressed', String(cam.torch));
  };
  $('#camSwitch').onclick = async () => {
    if (cam.devices.length < 2) { calMsg('Csak egy kamera érhető el', SEMI.warn); return; }
    const i = cam.devices.findIndex(d => d.deviceId === cam.devId);
    const nx = cam.devices[(i + 1) % cam.devices.length];
    store.set('camId', nx.deviceId);
    calUI.H = null; calUI.manual = false; calib.H = null;
    await startCamera(nx.deviceId);
    calMsg('Kamera váltva: ' + (nx.label || 'kamera ' + ((i + 1) % cam.devices.length + 1)), SEMI.ink);
  };

  // =============== CALIBRATION ===============
  const calib = { H: null, vw: 0, vh: 0, score: 0, q: null, state: 'none', reason: '', bad: 0 };
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  function grabCal(max = 640) {
    const vw = video.videoWidth, vh = video.videoHeight, s = Math.min(1, max / Math.max(vw, vh));
    cv.width = Math.round(vw * s); cv.height = Math.round(vh * s);
    cx.drawImage(video, 0, 0, cv.width, cv.height);
    return { img: cx.getImageData(0, 0, cv.width, cv.height), sx: cv.width / vw, sy: cv.height / vh };
  }
  const toVideo = (H, sx, sy) => H3.mul([1 / sx, 0, 0, 0, 1 / sy, 0, 0, 0, 1], H);
  const toFrame = (H, sx, sy) => H3.mul([sx, 0, 0, 0, sy, 0, 0, 0, 1], H);
  function scoreOn(H) {
    const { img, sx, sy } = grabCal();
    const { cls, lum } = V.classify(img.data, img.width * img.height);
    const maps = V.makeMaps(cls, img.width, img.height);
    return { score: V.matchScore(toFrame(H, sx, sy), maps), lum };
  }
  function agree(H1, H2) {
    const a = V.refPts(H1), b = V.refPts(H2);
    const size = Math.hypot(a[0][0] - a[2][0], a[0][1] - a[2][1]);
    return a.every((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]) < 0.025 * size);
  }
  function restoreOrAuto() {
    const sv = store.get('calib', null);
    setTimeout(() => {
      if (!cam.ready) return;
      if (sv && sv.vw === video.videoWidth && sv.vh === video.videoHeight && sv.dev === cam.devId) {
        const r = scoreOn(sv.H);
        dbg('restore', r.score);
        if (r.score > 0.45) { applyCalib(sv.H, r.score, true); return; }
      }
      startAutoCal();
    }, 700);
  }
  let autoT = 0, autoPrev = null;
  function stopAutoCal() { clearTimeout(autoT); autoT = 0; autoPrev = null; }
  function startAutoCal() {
    stopAutoCal();
    calib.state = 'search'; calib.reason = 'search';
    if (det) det.clearCalib();
    updateStatus();
    const run = () => {
      autoT = 0;
      if (!cam.ready) return;
      if (calUI.open) { autoT = setTimeout(run, 500); return; }
      const r = runDetect();
      if (r && r.ok && calib.reason === 'ok') {
        if (autoPrev && agree(autoPrev, r.Hv)) { applyCalib(r.Hv, r.score); return; }
        autoPrev = r.Hv;
      } else autoPrev = null;
      updateStatus();
      autoT = setTimeout(run, 300);
    };
    autoT = setTimeout(run, 50);
  }
  function runDetect() {
    const { img, sx, sy } = grabCal();
    const t0 = performance.now();
    const r = V.detect(img);
    const dt = performance.now() - t0;
    if (!r.ok) { calib.reason = r.reason; dbg('detect-fail', r.reason, Math.round(dt)); return r; }
    r.Hv = toVideo(r.H, sx, sy);
    r.q = V.assess(r.Hv, video.videoWidth, video.videoHeight, r.score, r.lum);
    calib.q = r.q;
    const sz = r.q.checks.find(c => c.id === 'size');
    calib.reason = r.score <= 0.36 ? 'weak' : !sz.warn ? 'frame' : 'ok';
    dbg('detect', r.score.toFixed(3), r.q.view.toFixed(1), Math.round(dt));
    return r;
  }
  function applyCalib(Hv, score, restored) {
    stopAutoCal();
    calib.H = Hv; calib.vw = video.videoWidth; calib.vh = video.videoHeight; calib.score = score; calib.state = 'ok'; calib.bad = 0; calib.quick = null;
    calib.q = V.assess(Hv, calib.vw, calib.vh, score, 128);
    store.set('calib', { H: Hv, vw: calib.vw, vh: calib.vh, dev: cam.devId, score });
    det.setCalib(Hv, calib.vw, calib.vh);
    lockCamera();
    dbg('calibrated', score.toFixed(3), restored ? 'restored' : 'auto');
    if (!restored) { tone(1046, 0.1); setTimeout(() => tone(1568, 0.14), 110); buzz(30); }
    syncDet(); updateStatus();
  }
  // try to keep exposure / focus steady after calibration (best effort)
  function lockCamera() {
    const t = cam.track; if (!t || !t.getCapabilities) return;
    const c = t.getCapabilities(), adv = {};
    if (c.focusMode && c.focusMode.includes('continuous')) adv.focusMode = 'continuous';
    if (Object.keys(adv).length) t.applyConstraints({ advanced: [adv] }).catch(() => {});
  }

  // periodic check that the camera did not move
  let checkT = 0;
  function procTick() {
    if (!det || !cam.ready) return;
    det.tick();
    if (diagOn && ++diagN % 4 === 0) renderDiag();
    const now = performance.now();
    if (calib.state === 'ok' && det.mode === 'throw' && det.quiet > 20 && now - checkT > 10000) {
      checkT = now;
      const { img, sx, sy } = grabCal(400);
      const r = { score: V.quickScore(toFrame(calib.H, sx, sy), img) };
      if (calib.quick == null) calib.quick = r.score; // reference level of this quick check for this board
      if (calib.quick < 0.3) { updateStatus(); return; } // too weak a signal to judge movement on
      r.score = r.score / calib.quick * calib.score;
      if (r.score < Math.max(0.2, calib.score * 0.5)) calib.bad++; else calib.bad = 0;
      dbg('check', r.score.toFixed(3), calib.bad);
      if (calib.bad >= 3) { calib.state = 'moved'; calib.H = null; tone(220, 0.3, 'triangle'); startAutoCal(); }
    }
    updateStatus();
  }

  // diagnostics: press and hold the status pill; shows what the detector sees (for a screenshot when something is off)
  let diagOn = localStorage.getItem('dp-diag') !== '0', diagN = 0, holdT = 0;
  const pill = $('#statusPill');
  pill.addEventListener('pointerdown', () => { clearTimeout(holdT); holdT = setTimeout(() => { diagOn = !diagOn; localStorage.setItem('dp-diag', diagOn ? '1' : '0'); tone(diagOn ? 880 : 440, 0.08); renderDiag(); }, 700); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => pill.addEventListener(t, () => clearTimeout(holdT)));
  function renderDiag() {
    const el = $('#diag');
    if (!diagOn || !det) { if (!el.hidden) el.hidden = true; return; }
    const ev = (det.debug && det.debug.ev) || [], last = ev[ev.length - 1] || {};
    const lastDart = log.filter(l => l[1] === 'det').slice(-1)[0];
    el.textContent = [
      `${det.worker ? 'háttérszál' : 'főszál' + (det.workerLost ? ' (' + det.workerLost + ')' : '')} · mód ${det.mode} · ${det.debug && det.debug.evalMs || 0} ms`,
      `mozgás ${(det.motion * 100).toFixed(2)}% · küszöb ${(Math.max(0.003, det.floor * 3) * 100).toFixed(2)}% · csend ${det.quiet} · ember ${det.person ? 'igen' : 'nem'}`,
      `utolsó: ${last.r || '-'}${last.area != null ? ' ' + last.area + 'px' : ''}${last.el ? ' el ' + last.el : ''} · nyíl ${det.worker ? det.nDarts || 0 : det.darts.length}`,
      lastDart ? `esemény: ${lastDart[2]} ${lastDart[3] || ''} ${lastDart[4] || ''}` : 'esemény: -',
      `kép ${video.videoWidth}x${video.videoHeight} · elemzés ${det.W}x${det.Hh} · min ${Math.round(det.minA || 0)}px · fény ${det.dmed || 0}`,
      ev.slice(-4).map(e => `${e.r} ${e.area != null ? e.area : ''}${e.n0 != null ? '/' + e.n0 : ''}${e.el ? ' el' + e.el : ''}`).join(' | ')
    ].join('\n');
    if (el.hidden) el.hidden = false;
  }

  function onDet(ev) {
    dbg('det', ev.type, ev.hit ? B.label(ev.hit) : '', ev.pos ? ev.pos.map(v => v.toFixed(1)).join(',') : '', ev.area || '', det && ev.type === 'dart' ? JSON.stringify(det.debug.last) : '');
    if (ev.type === 'dart') {
      const st = G.state(match);
      if (modalOpen || st.legWinner != null || (st.turn && st.complete)) return;
      G.addDart(match, { seg: ev.hit.seg, mult: ev.hit.mult, src: 'cam', pos: ev.pos, conf: ev.conf });
      flash = { pos: ev.pos, t: performance.now(), hit: ev.hit };
      changed('add');
    } else if (ev.type === 'takeout') {
      const st = G.state(match);
      if (st.legWinner != null || modalOpen) return;
      if (!st.turn || !st.turn.darts.length) return;
      nextPlayer(false);
    }
  }
  function syncDet() {
    if (!det || calib.state !== 'ok') return;
    const st = match && G.state(match);
    let m = 'off';
    if (st && !paused && !calUI.open && !$('#game').hidden) m = st.legWinner != null || (st.turn && st.complete) ? 'takeout' : 'throw';
    if (det.mode === 'off' && m !== 'off') det.needBase = true;
    det.setMode(m);
  }

  // status line
  const shownStatus = { t: '', c: '', hint: null };
  function setStatus(t, c) {
    if (t !== shownStatus.t) { $('#statusTxt').textContent = t; shownStatus.t = t; }
    if (c !== shownStatus.c) { $('#statusPill').style.setProperty('--st', c); shownStatus.c = c; }
  }
  const REASON = {
    search: 'Tábla keresése', ok: 'Tábla keresése', noboard: 'Nem látom a táblát', partial: 'A tábla csak részben látszik', dark: 'Kevés a fény',
    weak: 'Tábla keresése', frame: 'A tábla széle kilóg a képből',
  };
  const stable = { key: '', since: 0 };
  function updateStatus() {
    if ($('#game').hidden || !cam.ready) return;
    const ph = calib.state !== 'ok'; if ($('#pauseBtn').hidden !== ph) $('#pauseBtn').hidden = ph;
    const st = G.state(match), nextName = st.cfg.players[(st.player + 1) % st.n].name;
    let hint = '';
    if (calib.state !== 'ok') {
      // only speak up about a problem once it has lasted a while: no flickering messages
      const now = performance.now();
      if (calib.reason !== stable.key) { stable.key = calib.reason; stable.since = now; }
      const shown = now - stable.since > 2500 ? calib.reason : 'search';
      setStatus(calib.state === 'moved' ? 'A kamera elmozdult, újrakeresés' : (REASON[shown] || 'Tábla keresése'), shown === 'search' || shown === 'ok' ? SEMI.mute : SEMI.warn);
      const bad = shown === 'frame' && calib.q && calib.q.checks.find(c => !c.warn && c.hint);
      hint = bad ? bad.hint : 'Irányítsd a kamerát a táblára, kb. 45°-ból';
    } else if (paused) {
      setStatus('Szünetel, írd be gombokkal', SEMI.mute);
    } else if (modalOpen || st.legWinner != null) {
      setStatus('Leg vége', SEMI.pos);
    } else if (st.turn && st.complete) {
      setStatus('Vedd ki a nyilakat', SEMI.ink); hint = `Utána ${nextName} jön`;
    } else {
      setStatus('Dobásra kész', SEMI.pos); hint = `${st.darts.length + 1}. nyíl jön`;
    }
    if (hint !== shownStatus.hint) { $('#camHint').textContent = hint; shownStatus.hint = hint; }
  }

  // =============== DRAWING ===============
  let flash = null;
  const camCv = $('#camCv'), camX = camCv.getContext('2d');
  function fitCanvas(c) {
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    return { w, h, dpr };
  }
  function ring(H, r, n = 90) { const a = []; for (let k = 0; k <= n; k++) { const t = k / n * 2 * Math.PI; a.push(H3.apply(H, r * Math.sin(t), r * Math.cos(t))); } return a; }
  function drawWire(ctx, H, m, o = {}) {
    const T = p => [p[0] * m.k + m.ox, p[1] * m.k + m.oy];
    ctx.save(); ctx.lineWidth = o.lw || 1; ctx.strokeStyle = o.color || 'rgba(237,237,237,.45)';
    ctx.beginPath();
    for (const r of [B.R.bull, B.R.obull, B.R.tIn, B.R.tOut, B.R.dIn, B.R.dOut]) ring(H, r).forEach((p, i) => { const [x, y] = T(p); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    for (let i = 0; i < 20; i++) {
      const a = (i * 18 - 9) * RAD;
      const [x1, y1] = T(H3.apply(H, B.R.obull * Math.sin(a), B.R.obull * Math.cos(a))), [x2, y2] = T(H3.apply(H, B.R.dOut * Math.sin(a), B.R.dOut * Math.cos(a)));
      ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    }
    ctx.stroke();
    if (o.numbers) {
      ctx.font = '600 15px Nunito,system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      B.SEG.forEach((n, i) => {
        const a = i * 18 * RAD, [x, y] = T(H3.apply(H, 196 * Math.sin(a), 196 * Math.cos(a)));
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(n, x, y);
        ctx.fillStyle = i === 0 ? SEMI.warn : SEMI.ink; ctx.fillText(n, x, y);
      });
    }
    ctx.restore();
  }
  function segPoly(H, d, pos) {
    let r1, r2, a1, a2;
    if (d.seg === 25) { r1 = 0; r2 = d.mult === 2 ? B.R.bull : B.R.obull; a1 = 0; a2 = 360; }
    else {
      const i = B.SEG.indexOf(d.seg); a1 = i * 18 - 9; a2 = i * 18 + 9;
      const r = pos ? Math.hypot(pos[0], pos[1]) : 60;
      if (d.mult === 3) { r1 = B.R.tIn; r2 = B.R.tOut; } else if (d.mult === 2) { r1 = B.R.dIn; r2 = B.R.dOut; } else if (r > B.R.tOut) { r1 = B.R.tOut; r2 = B.R.dIn; } else { r1 = B.R.obull; r2 = B.R.tIn; }
    }
    const pts = [];
    for (let a = a1; a <= a2 + 1e-6; a += (a2 - a1) / 24) pts.push(H3.apply(H, r2 * Math.sin(a * RAD), r2 * Math.cos(a * RAD)));
    for (let a = a2; a >= a1 - 1e-6; a -= (a2 - a1) / 24) pts.push(H3.apply(H, r1 * Math.sin(a * RAD), r1 * Math.cos(a * RAD)));
    return pts;
  }
  function drawDarts(ctx, H, m, st) {
    const col = st.cfg.players[st.player].color;
    const T = p => [p[0] * m.k + m.ox, p[1] * m.k + m.oy];
    if (flash && performance.now() - flash.t < 1600 && flash.hit.seg) {
      const al = 1 - (performance.now() - flash.t) / 1600;
      ctx.save(); ctx.globalAlpha = 0.55 * al; ctx.fillStyle = col; ctx.beginPath();
      segPoly(H, flash.hit, flash.pos).forEach((p, i) => { const [x, y] = T(p); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.fill(); ctx.restore();
    }
    st.darts.forEach((d, i) => {
      const bp = d.pos || B.centerOf(d); if (!bp) return;
      const [x, y] = T(H3.apply(H, bp[0], bp[1]));
      ctx.save();
      ctx.beginPath(); ctx.arc(x, y, 6.5, 0, 2 * Math.PI); ctx.fillStyle = d.pos ? col : 'transparent'; ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = d.pos ? SEMI.ink : col; ctx.stroke();
      ctx.font = '600 13px Nunito,system-ui,sans-serif'; ctx.textAlign = 'center';
      const lb = B.label(d) || '0';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.strokeText(lb, x, y - 12); ctx.fillStyle = SEMI.ink; ctx.fillText(lb, x, y - 12);
      ctx.restore();
    });
  }
  function camView(w, h) {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!calib.H) { const k = Math.max(w / vw, h / vh); return { k, ox: (w - vw * k) / 2, oy: (h - vh * k) / 2 }; }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [x, y] of ring(calib.H, 215, 36)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const bw = (x1 - x0) * 1.08, bh = (y1 - y0) * 1.08;
    const k = Math.min(w / bw, h / bh);
    return { k, ox: w / 2 - (x0 + x1) / 2 * k, oy: h / 2 - (y0 + y1) / 2 * k };
  }
  function drawCam() {
    const { w, h, dpr } = fitCanvas(camCv);
    camX.setTransform(dpr, 0, 0, dpr, 0, 0);
    camX.fillStyle = '#0f0f10'; camX.fillRect(0, 0, w, h);
    if (!cam.ready || !video.videoWidth) return;
    const m = camView(w, h);
    camX.drawImage(video, m.ox, m.oy, video.videoWidth * m.k, video.videoHeight * m.k);
    if (calib.H) {
      drawWire(camX, calib.H, m, { color: 'rgba(237,237,237,.22)' });
      drawDarts(camX, calib.H, m, G.state(match));
    }
  }

  // =============== CALIBRATION SCREEN ===============
  const calUI = { open: false, H: null, manual: false, drag: -1, off: [0, 0], pts: null, last: null, timer: 0, finger: null };
  const calCv = $('#calCv'), calX = calCv.getContext('2d');
  $('#calBtn').onclick = openCal;
  $('#cam .view').addEventListener('click', openCal);
  function openCal() {
    if (!cam.ready) { if (S.camera) startCamera(); return; }
    calUI.open = true; calUI.H = calib.H ? calib.H.slice() : null; calUI.manual = !!calib.H; calUI.drag = -1; calV = null; calUI.edit = false; calUI.prev = null;
    $('#calEdit').setAttribute('aria-pressed', 'false');
    show('calib'); syncDet(); renderChecks(calib.H ? calib.q : null);
    calMsg(calib.H ? 'Kalibrálva, ellenőrizd a számokat' : 'Tábla keresése', calib.H ? SEMI.pos : SEMI.mute);
    calLoop();
  }
  function closeCal(apply) {
    calUI.open = false; clearTimeout(calUI.timer);
    if (apply && calUI.H) {
      const r = scoreOn(calUI.H);
      applyCalib(calUI.H, Math.max(r.score, 0.3));
    }
    show('game'); syncDet(); updateStatus();
    if (!calib.H && cam.ready && !autoT) startAutoCal();
  }
  $('#calCancel').onclick = () => closeCal(false);
  $('#calDone').onclick = () => closeCal(true);
  $('#calAuto').onclick = () => { calUI.manual = false; calUI.edit = false; calUI.prev = null; $('#calEdit').setAttribute('aria-pressed', 'false'); calUI.H = null; calMsg('Tábla keresése', SEMI.mute); clearTimeout(calUI.timer); calLoop(); };
  $('#calEdit').onclick = () => { calUI.edit = !calUI.edit; if (calUI.edit) calUI.manual = true; $('#calEdit').setAttribute('aria-pressed', String(calUI.edit)); };
  $('#rotR').onclick = () => { if (calUI.H) { calUI.H = H3.mul(calUI.H, H3.rot(-18)); calUI.manual = true; updateCalChecks(); } };
  function calMsg(t, c) { const m = { [SEMI.pos]: ONP.pos, [SEMI.warn]: ONP.warn, [SEMI.neg]: ONP.neg, [SEMI.mute]: ONP.mute }; $('#calMsg .mt').textContent = t; $('#calMsg').style.setProperty('--st', m[c] || c); }
  function renderChecks(q) {
    $('#calChecks').innerHTML = q ? q.checks.map(c => `<div class="chk" style="--st:${c.ok ? ONP.pos : c.warn ? ONP.warn : ONP.neg}"><small>${c.label}</small><b>${esc(c.value)}</b></div>`).join('') : '';
    const h = q && q.checks.find(c => !c.ok && c.hint);
    $('#calSub').textContent = h ? h.hint : calUI.edit ? 'Húzd a 4 pontot a dupla gyűrű külső szélére a 20, 6, 3 és 11 közepén' : 'A kamera magától igazodik a táblához. Ha a sárga 20-as nem a tábla 20-asán van, nyomd meg a Forgatás gombot';
  }
  function updateCalChecks() {
    if (!calUI.H) return;
    const r = scoreOn(calUI.H);
    const q = V.assess(calUI.H, video.videoWidth, video.videoHeight, r.score, r.lum);
    renderChecks(q);
    calMsg(q.checks[0].ok ? 'A háló illeszkedik a táblára' : 'Az illesztés pontatlan', q.checks[0].ok ? SEMI.pos : SEMI.warn);
  }
  function calLoop() {
    if (!calUI.open) return;
    if (!calUI.manual && calUI.drag < 0 && cam.ready) {
      const r = runDetect();
      if (r.ok) {
        const good = calib.reason === 'ok', again = good && calUI.prev && agree(calUI.prev, r.Hv);
        calUI.prev = good ? r.Hv : null;
        calUI.H = r.Hv; renderChecks(r.q);
        if (again) {
          calMsg('Megvan a tábla', SEMI.pos);
          $('#calSub').textContent = 'Kalibrálva, mehet a játék';
          calUI.manual = true; calUI.timer = setTimeout(() => closeCal(true), 900); return;
        }
        calMsg(good ? 'Megvan a tábla, még egy pillanat' : 'Látom a táblát, keresem a pontos helyét', good ? SEMI.pos : SEMI.mute);
      } else { calMsg(REASON[r.reason] || 'Nem látom a táblát', SEMI.warn); renderChecks(null); $('#calSub').textContent = 'Irányítsd a kamerát a táblára kb. 45°-ból oldalról, középmagasságból vagy kicsit alulról, nagyjából 1,2 méterről'; }
    }
    calUI.timer = setTimeout(calLoop, 450);
  }
  // zoom on the board once it is found; frozen while a handle is dragged; eased otherwise
  let calV = null;
  function calTarget() {
    const w = calCv.clientWidth, h = calCv.clientHeight, top = 60;
    const vw = video.videoWidth || 1, vh = video.videoHeight || 1;
    if (!calUI.H) { const k = Math.min(w / vw, (h - top) / vh); return { k, ox: (w - vw * k) / 2, oy: top + (h - top - vh * k) / 2 }; }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [x, y] of ring(calUI.H, 226, 36)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const k = Math.min(w / ((x1 - x0) * 1.3), (h - top) / ((y1 - y0) * 1.3));
    return { k, ox: w / 2 - (x0 + x1) / 2 * k, oy: top + (h - top) / 2 - (y0 + y1) / 2 * k };
  }
  function calView() {
    if (calUI.drag >= 0 && calV) return calV;
    const t = calTarget();
    if (!calV || !isFinite(calV.k)) calV = t;
    else { const a = 0.18; calV = { k: calV.k + (t.k - calV.k) * a, ox: calV.ox + (t.ox - calV.ox) * a, oy: calV.oy + (t.oy - calV.oy) * a }; }
    return calV;
  }
  function drawCal() {
    const { w, h, dpr } = fitCanvas(calCv);
    calX.setTransform(dpr, 0, 0, dpr, 0, 0);
    calX.fillStyle = '#000'; calX.fillRect(0, 0, w, h);
    if (!cam.ready) return;
    const m = calView();
    calX.drawImage(video, m.ox, m.oy, video.videoWidth * m.k, video.videoHeight * m.k);
    calX.fillStyle = 'rgba(0,0,0,.25)'; calX.fillRect(0, 0, w, 60);
    if (!calUI.H) return;
    drawWire(calX, calUI.H, m, { color: 'rgba(237,237,237,.8)', lw: 1.25, numbers: true });
    const pts = V.refPts(calUI.H);
    if (calUI.edit) pts.forEach(([x, y], i) => {
      const X = x * m.k + m.ox, Y = y * m.k + m.oy;
      calX.beginPath(); calX.arc(X, Y, i === calUI.drag ? 15 : 11, 0, 2 * Math.PI);
      calX.fillStyle = 'rgba(20,20,21,.55)'; calX.fill(); calX.lineWidth = 2.5; calX.strokeStyle = SEMI.ink; calX.stroke();
      calX.beginPath(); calX.arc(X, Y, 2.5, 0, 2 * Math.PI); calX.fillStyle = SEMI.ink; calX.fill();
    });
    if (calUI.drag >= 0) {
      const [x, y] = pts[calUI.drag], R = 64, Z = 3.2;
      const fx = calUI.finger ? calUI.finger[0] : 0;
      const LX = fx > w / 2 ? R + 14 : w - R - 14, LY = 60 + R + 14;
      calX.save(); calX.beginPath(); calX.arc(LX, LY, R, 0, 2 * Math.PI); calX.clip();
      calX.fillStyle = '#000'; calX.fillRect(LX - R, LY - R, 2 * R, 2 * R);
      const k = m.k * Z;
      calX.drawImage(video, LX - x * k, LY - y * k, video.videoWidth * k, video.videoHeight * k);
      drawWire(calX, calUI.H, { k, ox: LX - x * k, oy: LY - y * k }, { color: 'rgba(237,237,237,.8)', lw: 1.2 });
      calX.strokeStyle = SEMI.ink; calX.lineWidth = 1; calX.beginPath(); calX.moveTo(LX - 10, LY); calX.lineTo(LX + 10, LY); calX.moveTo(LX, LY - 10); calX.lineTo(LX, LY + 10); calX.stroke();
      calX.restore();
      calX.beginPath(); calX.arc(LX, LY, R, 0, 2 * Math.PI); calX.lineWidth = 3; calX.strokeStyle = SEMI.ink; calX.stroke();
    }
  }
  const stage = $('#calStage');
  stage.addEventListener('pointerdown', e => {
    if (!calUI.H || !calUI.edit || e.target.closest('button')) return;
    const r = calCv.getBoundingClientRect(), m = calV || calView(), px = e.clientX - r.left, py = e.clientY - r.top;
    const pts = V.refPts(calUI.H).map(([x, y]) => [x * m.k + m.ox, y * m.k + m.oy]);
    let bi = -1, bd = 44;
    pts.forEach((p, i) => { const d = Math.hypot(p[0] - px, p[1] - py); if (d < bd) { bd = d; bi = i; } });
    if (bi < 0) return;
    calUI.drag = bi; calUI.off = [pts[bi][0] - px, pts[bi][1] - py]; calUI.finger = [px, py]; calUI.manual = true;
    stage.setPointerCapture(e.pointerId); buzz(8);
  });
  stage.addEventListener('pointermove', e => {
    if (calUI.drag < 0) return;
    const r = calCv.getBoundingClientRect(), m = calView(), px = e.clientX - r.left, py = e.clientY - r.top;
    calUI.finger = [px, py];
    const pts = V.refPts(calUI.H);
    pts[calUI.drag] = [(px + calUI.off[0] - m.ox) / m.k, (py + calUI.off[1] - m.oy) / m.k];
    const Hn = H3.from4(V.REF, pts); if (Hn) calUI.H = Hn;
  });
  const endDrag = () => { if (calUI.drag >= 0) { calUI.drag = -1; updateCalChecks(); } };
  stage.addEventListener('pointerup', endDrag); stage.addEventListener('pointercancel', endDrag);

  // =============== LOOP / WAKE LOCK ===============
  let lastDraw = 0;
  const gameEl = $('#game');
  function loop(t) {
    requestAnimationFrame(loop);
    if (t - lastDraw < 30) return;
    lastDraw = t;
    if (!gameEl.hidden) drawCam();
    else if (calUI.open) drawCal();
  }
  requestAnimationFrame(loop);
  let wl = null;
  async function wake() { try { if (navigator.wakeLock) wl = await navigator.wakeLock.request('screen'); } catch (e) { wl = null; } }
  function unwake() { try { if (wl) wl.release(); } catch (e) { /* ignore */ } wl = null; }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !$('#game').hidden) wake(); });

  // =============== INSTALL (home screen) ===============
  let installEvt = null;
  const standalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function updateInstall() { $('#installBtn').hidden = standalone() || window.self !== window.top || !(installEvt || isIOS); }
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; updateInstall(); });
  window.addEventListener('appinstalled', () => { installEvt = null; updateInstall(); });
  $('#installBtn').onclick = async () => {
    if (installEvt) { installEvt.prompt(); try { await installEvt.userChoice; } catch (e) { /* ignore */ } installEvt = null; updateInstall(); return; }
    openModal(`<div class="mcard" role="dialog" aria-modal="true" aria-labelledby="mTitle"><h2 id="mTitle">Telepítés a főképernyőre</h2>
      <ol><li>Koppints a Safari alsó sávjában a Megosztás gombra</li><li>Görgess le, és válaszd a Főképernyőhöz adás lehetőséget</li><li>Koppints a Hozzáadás gombra, és a Darts Pro saját ikonnal, teljes képernyőn indul</li></ol>
      <div class="mbtns"><button class="btn pri" id="mOk">Rendben</button></div></div>`, { mOk: closeModal });
  };
  updateInstall();

  // =============== INIT ===============
  document.documentElement.dataset.screen = 'setup';
  renderSetup();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && !/claude|claudeusercontent/.test(location.host)) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  window.DP = {
    get match() { return match; }, get state() { return match && G.state(match); }, calib, get det() { return det; }, log,
    get status() { return $('#statusTxt').textContent; }, openCal, closeCal,
  };
})();
