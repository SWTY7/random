/* Strike Note: the tower. Bells swing full circle; you can take a rope. */
(function () {
  'use strict';
  const B = SN.bell, A = SN.acoustics, Q = SN.methods, $ = SN.$;
  const MAJOR = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19];
  let n = 8, src = 'design', M = null, touch = null, you = -1, gap = 0.235, ring = null, ringKey = '', run = null, outline = null, busy = false, wantTouch = false, lastErr = null;

  // ---- One swing, from the pendulum equation: mouth up, all the way round, mouth up again.
  const SW = (() => { const a = []; let th = -3.05, v = 0.32, t = 0; const dt = 0.002; while (th < 3.05 && t < 20) { a.push(th); v += -Math.sin(th) * 9 * dt; th += v * dt; t += dt; } return a; })();
  const STRIKE = (() => { let i = 0; while (SW[i] < 1.75) i++; return i / SW.length; })();   // the clapper overtakes the bell on the rise
  const swing = x => x <= 0 ? SW[0] : x >= 1 ? SW[SW.length - 1] : SW[Math.floor(x * (SW.length - 1))];

  const covered = () => n % 2 === 1;                          // odd methods ring with a tenor behind
  const bells = () => n + (covered() ? 1 : 0);

  function want() { const k = bells(); if (src === 'eight' && k > 8) src = 'design'; return src === 'eight' ? 'eight' + k + JSON.stringify(SN.store.get('orders', {})).length : 'design' + k + $('t-tenor').value + JSON.stringify(SN.foundry.design.pts) + JSON.stringify(SN.foundry.design.cut) + SN.foundry.design.warble; }
  async function cast() {
    const key = want(); if (ring && ringKey === key) return ring; const k = bells(), out = [], ctx = SN.audio.start(); if (!ctx) throw new Error('no audio');
    const S = SN.foundry.sol, d = SN.foundry.design, T = +$('t-tenor').value, eight = src === 'eight' ? SN.shop.ring().slice(8 - k) : null;
    for (let i = 0; i < k; i++) {
      $('t-go').textContent = `Hanging bell ${i + 1} of ${k}`; await new Promise(r => setTimeout(r, 0));
      const D = eight ? eight[i].D : T / 2 ** (MAJOR[k - 1 - i] / 12), v = eight ? eight[i].voice() : A.voice(S, D, { clapper: 0.8 });
      out.push({ D, buf: SN.audio.buffer(A.render(v, SN.audio.SR, Math.min(6, 2.6 + 2.6 * D), { warble: eight ? 0.3 : d.warble, seed: 31 + i, gain: 0.42 })) });
    }
    ring = out; ringKey = key; const g = eight ? B.shapeOf(SN.shop.base, null) : S.g; outline = g; return ring;
  }

  // ---- A performance: a list of rows with a strike time for every blow.
  const LEADIN = 4;
  function plan() {
    const calls = touch && wantTouch ? touch.calls : Q.plainCourse(M), T = Q.ring(M, calls), k = bells();
    let core = T.rows; if (core.length < 60 && !(touch && wantTouch)) { const one = core.slice(1); while (core.length < 60) core = core.concat(one); }
    const rd = Q.rounds(n), rows = []; for (let i = 0; i < LEADIN; i++) rows.push(rd); rows.push(...core); if ((rows.length) % 2) rows.push(rd); rows.push(rd, rd);
    const full = covered() ? rows.map(r => r.concat(n)) : rows;
    const say = {}; say[LEADIN - 1] = M.name === 'Plain Hunt' ? 'Go, plain hunt' : 'Go, ' + M.name;
    calls.split('').forEach((c, i) => { if (c !== 'p') say[LEADIN + T.leads[i] + M.len - 2] = c === 'b' ? 'Bob!' : 'Single!'; });
    say[LEADIN + core.length - 1] = 'That’s all'; say[full.length - 1] = 'Stand';
    const at = (r, p) => (r * k + Math.floor(r / 2) + p) * gap;     // an extra gap before each handstroke
    const strikes = Q.rounds(k).map(() => []); full.forEach((r, i) => r.forEach((b, p) => strikes[b].push({ t: at(i, p), r: i, p })));
    return { rows: full, say, strikes, end: at(full.length - 1, k - 1), k };
  }
  async function go() {
    if (busy) return; if (run) { finish(true); return; }
    if (!M) return; busy = true; $('t-go').disabled = true;
    try { await cast(); } catch (e) { SN.toast('This browser will not play sound here.'); busy = false; $('t-go').disabled = false; $('t-go').textContent = 'Look to!'; return; }
    const P = plan(); run = Object.assign(P, { t0: SN.audio.now() + 1.9, next: 0, queue: [], playing: [], mine: 0, errs: [], rung: Q.rounds(P.k).map(() => []) });
    P.strikes.forEach((s, b) => { if (b !== you) for (const x of s) run.queue.push([x.t, b]); }); run.queue.sort((a, b) => a[0] - b[0]);
    busy = false; $('t-go').disabled = false; $('t-go').textContent = 'Stand'; $('t-score').innerHTML = ''; lock(true);
    if (you >= 0) SN.toast('Press the space bar, or tap the tower, each time your bell should strike.');
  }
  function sound(b, when) {
    const pan = run.k > 1 ? (b / (run.k - 1) - 0.5) * 1.1 : 0, old = run.playing[b]; if (old) old.hush(when, 0.25);
    run.playing[b] = SN.audio.play(ring[b].buf, { when, pan, gain: 0.75 });
  }
  function pull() {
    if (!run || you < 0) return; const t = SN.audio.now() - run.t0, S = run.strikes[you], i = run.mine; if (i >= S.length) return;
    const e = t - S[i].t; if (e < -Math.min(gap * 2.2, 0.55)) return;                // far too early: the bell is still up
    sound(you, 0); run.errs.push({ e, r: S[i].r }); run.rung[you].push(t); lastErr = { e, at: performance.now() }; run.mine++;
  }
  function finish(early) {
    if (!run) return; const R = run; run = null; for (const p of R.playing) if (p && early) p.hush(0, 0.4);
    $('t-go').textContent = 'Look to!'; $('t-call').textContent = ''; lock(false);
    if (you >= 0 && R.errs.length > 3) score(R);
  }
  function lock(on) { for (const id of ['t-ring', 't-n', 't-method', 't-touch', 't-you', 't-pace', 't-tenor']) $(id).disabled = on; }
  function score(R) {
    const e = R.errs.filter(x => !x.miss), miss = R.errs.length - e.length, ms = e.map(x => x.e * 1000), mean = ms.reduce((a, b) => a + b, 0) / (ms.length || 1), sd = Math.sqrt(ms.reduce((a, b) => a + (b - mean) ** 2, 0) / (ms.length || 1));
    const side = h => { const q = e.filter(x => x.r % 2 === h).map(x => x.e * 1000); return q.length ? q.reduce((a, b) => a + b, 0) / q.length : 0; }, word = v => Math.abs(v) < 8 ? 'on time' : Math.abs(v).toFixed(0) + ' ms ' + (v > 0 ? 'late' : 'early');
    const rate = !e.length ? 'No blows struck' : miss > R.errs.length * 0.15 ? 'You lost your way' : sd < 30 ? 'Superb striking' : sd < 50 ? 'Good, steady ringing' : sd < 85 ? 'A fair Sunday service touch' : 'The neighbours noticed';
    $('t-score').innerHTML = `<div class="scoregrid"><div><b>${rate}</b><div>Blows spread ${sd.toFixed(0)} ms either side of your average</div></div><div>Handstrokes ${word(side(0))}<br>Backstrokes ${word(side(1))}</div><div>${miss} missed of ${R.errs.length}</div><canvas id="t-strip" aria-label="Each blow, early above the line, late below"></canvas></div>`;
    const { g, w, h } = SN.fit($('t-strip')); g.strokeStyle = '#aab6b0'; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke(); g.fillStyle = '#51605f'; g.font = SN.font(12); g.fillText('early', 0, 11); g.fillText('late', 0, h - 3);
    R.errs.forEach((x, i) => { const X = 36 + (i + 0.5) / R.errs.length * (w - 40); g.fillStyle = x.miss ? '#c8402f' : '#2f62b8'; g.beginPath(); g.arc(X, x.miss ? h - 6 : h / 2 + Math.max(-1, Math.min(1, x.e / 0.2)) * (h / 2 - 6), 2.6, 0, 7); g.fill(); });
    const key = Q.STAGES[n] + M.name, best = SN.store.get('best', {}); if (e.length > 40 && !miss && (!best[key] || sd < best[key])) { best[key] = sd; SN.store.set('best', best); }
  }

  // ---- Drawing
  function angle(b, t) {
    // Which stroke is this bell on? Even blows swing one way, odd ones back.
    const S = run.strikes[b], dur = Math.min(1.75, gap * (run.k - 1.6)), sh = run.shift || (run.shift = []);
    let i = sh[b] || 0; while (i < S.length && t > S[i].t + dur * (1 - STRIKE)) i++; sh[b] = i;
    if (i >= S.length) return { th: (S.length % 2 ? -1 : 1) * SW[0], hand: S.length % 2 === 0, x: 0, i };
    const x = (t - (S[i].t - dur * STRIKE)) / dur, th = swing(x), hand = i % 2 === 0;
    return { th: hand ? th : -th, hand, x: Math.max(0, Math.min(1, x)), i };
  }
  function drawBell(g, cx, cy, s, th, col, G) {
    const zt = Math.max(...G.oZ), P = (r, z) => { const x = r * s, y = (zt - z) * s + s * 0.02; const c = Math.cos(th), q = Math.sin(th); return [cx + x * c - y * q, cy + x * q + y * c]; };
    // wheel
    g.strokeStyle = '#8a7a5c'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, s * 0.98, 0, 7); g.stroke(); g.lineWidth = 1.2; g.beginPath(); for (let k = 0; k < 8; k++) { const a = th + k * Math.PI / 4; g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * s * 0.98, cy + Math.sin(a) * s * 0.98); } g.stroke();
    // clapper, always a little behind or ahead of the bell
    const N = G.oR.length; g.beginPath(); for (let i = 0; i < N; i += 2) g.lineTo(...P(-G.oR[i], G.oZ[i])); for (let i = N - 1; i >= 0; i -= 2) g.lineTo(...P(G.oR[i], G.oZ[i])); g.closePath();
    const a = P(-0.5, 0), b = P(0.5, 0), gr = g.createLinearGradient(a[0], a[1], b[0], b[1]); gr.addColorStop(0, '#6f4c1c'); gr.addColorStop(0.35, '#e0b566'); gr.addColorStop(0.6, '#b98336'); gr.addColorStop(1, '#5f3f15'); g.fillStyle = gr; g.fill(); g.strokeStyle = col || '#3c2d10'; g.lineWidth = col ? 3 : 1; g.stroke();
    const c = P(0, -0.03), t = P(0, zt - 0.1); g.strokeStyle = '#2b2b2b'; g.lineWidth = Math.max(2, s * 0.05); g.beginPath(); g.moveTo(...t); g.lineTo(...c); g.stroke(); g.fillStyle = '#2b2b2b'; g.beginPath(); g.arc(c[0], c[1], s * 0.06, 0, 7); g.fill();
    // headstock
    g.save(); g.translate(cx, cy); g.rotate(th); g.fillStyle = '#5b4a33'; g.fillRect(-s * 0.3, -s * 0.13, s * 0.6, s * 0.15); g.restore();
    g.fillStyle = '#222'; g.beginPath(); g.arc(cx, cy, 3.5, 0, 7); g.fill();
  }
  function draw() {
    const { g, w, h } = SN.fit($('t-view')); if (w < 60 || !SN.foundry.sol) return; const k = run ? run.k : bells(), G = outline || SN.foundry.sol.g, t = run ? SN.audio.now() - run.t0 : 0;
    const floor = h * 0.52, cell = w / k, pad = 0;
    g.fillStyle = '#d3d9d3'; g.fillRect(0, 0, w, floor); g.fillStyle = '#f1f3ee'; g.fillRect(0, floor, w, h - floor);
    g.fillStyle = '#6b573a'; g.fillRect(0, floor - 5, w, 12);
    const bh = Math.max(...G.oZ) + 0.05, sMax = Math.min(cell * 0.47, (floor - 26) / 2 / Math.max(1, bh)), cy = floor / 2 + 2;
    g.fillStyle = '#7d6746'; g.fillRect(0, cy + 2, w, 7);
    for (let b = 0; b < k; b++) {
      const cx = cell * (b + 0.5) + pad, s = sMax * (0.62 + 0.38 * (k > 1 ? b / (k - 1) : 1)) / Math.max(1, bh * 0.98), q = run ? angle(b, t) : { th: Math.PI + 0.09 * (0), hand: true, x: 0 };
      const restTh = run ? q.th : 0, isYou = b === you;
      const th = run ? (t < -1.4 ? q.th * Math.min(1, Math.max(0, (t + 1.9) / 0.5)) : q.th) : restTh;
      drawBell(g, cx, cy, s, th, isYou ? '#2f62b8' : null, G);
      // rope: the wheel takes it up at backstroke and pays it out at handstroke
      const dip = Math.sin(Math.PI * q.x), H = h - floor, base = q.hand ? q.x : 1 - q.x, sy = floor + H * (0.36 - 0.24 * base + 0.3 * dip * (q.hand ? 1 - q.x * 0.3 : 0.6 + 0.3 * q.x)), rx = cx + s * 0.98;
      const X = Math.min(w - 10, rx * 0.35 + cx * 0.65); g.strokeStyle = '#9c8c6c'; g.lineWidth = 2; g.beginPath(); g.moveTo(rx, cy); g.lineTo(X, floor); g.lineTo(X, sy); g.stroke();
      const sl = Math.min(74, H * 0.3), sw = Math.min(11, cell * 0.17); for (let j = 0; j < 9; j++) { g.fillStyle = ['#b3262e', '#f5f3ea', '#2f62b8'][j % 3]; g.fillRect(X - sw / 2, sy + j * sl / 9, sw, sl / 9 + 0.5); } g.strokeStyle = 'rgba(29,43,47,.4)'; g.lineWidth = 1; g.strokeRect(X - sw / 2, sy, sw, sl);
      g.strokeStyle = '#9c8c6c'; g.lineWidth = 2; g.beginPath(); g.moveTo(X, sy + sl); g.quadraticCurveTo(X + 7, (sy + sl + h) / 2, X - 2, Math.min(h - 26, sy + sl + H * 0.36)); g.stroke();
      const hot = run && nowBell(t) === b; g.font = SN.font(hot || isYou ? 21 : 17); g.textAlign = 'center'; g.fillStyle = isYou ? '#2f62b8' : hot ? '#b3262e' : '#51605f'; g.fillText(Q.SYM[b], cx, h - 8);
    }
    if (you >= 0 && lastErr && performance.now() - lastErr.at < 700) { const x = cell * (you + 0.5), e = lastErr.e * 1000; g.font = SN.font(16); g.fillStyle = !lastErr.miss && Math.abs(e) < 45 ? '#1c7a4d' : '#b3262e'; g.fillText(lastErr.miss ? 'missed' : Math.abs(e) < 45 ? 'good' : e > 0 ? 'late' : 'early', x, h - 32); }
  }
  function nowBell(t) { const u = Math.floor(t / gap), k = run.k, pair = 2 * k + 1, q = ((u % pair) + pair) % pair, r = Math.floor(u / pair) * 2 + (q >= k ? 1 : 0), p = q >= k ? q - k : q; const R = run.rows[r]; return t < 0 || !R || p >= k ? -1 : R[p]; }
  function drawRows() {
    const { g, w, h } = SN.fit($('t-rows')); g.fillStyle = '#1d2b2f'; g.fillRect(0, 0, w, h);
    const P = run || (M ? preview() : null); if (!P) return; const k = P.k, t = run ? SN.audio.now() - run.t0 : 0, cw = Math.min(25, (w - 40) / k), rh = 23, ox = (w - cw * (k - 1)) / 2, now = run ? Math.max(0, t / gap / (k + 0.5)) : 0, y0 = h * 0.42;
    const lo = Math.max(0, Math.floor(now - y0 / rh - 1)), hi = Math.min(P.rows.length - 1, Math.ceil(now + (h - y0) / rh + 1)), Y = r => y0 + (r - now) * rh, follow = you >= 0 ? you : Math.min(n - 1, 1);
    g.fillStyle = 'rgba(255,255,255,.09)'; g.fillRect(0, y0 - rh / 2, w, rh);
    for (const [b, c, lw] of [[0, '#e06a58', 1.6], [follow, '#7fa8ee', 2.8]]) { g.beginPath(); for (let r = lo; r <= hi; r++) g.lineTo(ox + P.rows[r].indexOf(b) * cw, Y(r)); g.strokeStyle = c; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); }
    g.font = SN.font(17); g.textAlign = 'center'; g.textBaseline = 'middle'; const cur = run ? nowBell(t) : -1, cr = Math.floor(now + 1e-6);
    for (let r = lo; r <= hi; r++) P.rows[r].forEach((b, p) => { g.fillStyle = b === follow ? '#cfe0ff' : b === 0 ? '#ffc3b8' : b === cur && Math.abs(r - now) <= 0.55 ? '#fff' : r < now - 0.6 ? '#6f8387' : '#c3cfcc'; g.fillText(Q.SYM[b], ox + p * cw, Y(r)); });
    g.textBaseline = 'alphabetic';
    if (run) { let s = ''; const R = Math.floor(t / gap / (k + 0.5)); for (let r = Math.max(0, R - 1); r <= R; r++) if (P.say[r]) s = P.say[r]; if (t < 0) s = t < -1 ? 'Look to!' : 'Treble’s going'; if ($('t-call').textContent !== s) $('t-call').textContent = s; }
  }
  let pv = null, pvKey = ''; function preview() { const k = M.name + n + M.pn + wantTouch + gap + (touch ? touch.calls : ''); if (k !== pvKey) { pv = plan(); pvKey = k; } return pv; }

  function frame() {
    if (run) {
      const t = SN.audio.now() - run.t0;
      while (run.next < run.queue.length && run.queue[run.next][0] < t + 0.15) { const [s, b] = run.queue[run.next++]; if (s > t - 0.2) sound(b, run.t0 + s); }
      if (you >= 0) { const S = run.strikes[you]; while (run.mine < S.length && t > S[run.mine].t + Math.min(gap * 2.2, 0.55)) { run.errs.push({ miss: true, e: 0, r: S[run.mine].r }); run.mine++; lastErr = { miss: true, e: 0, at: performance.now() }; } }
      if (t > run.end + 2.2) finish(false);
    }
    draw(); drawRows();
  }

  // ---- Controls
  function fill() {
    const L = SN.methodsUI.all(n); let i = M ? L.findIndex(m => m.name === M.name && Q.write(m.ch) === Q.write(M.ch)) : -1;
    if (i < 0 && M && M.n === n) { L.push(M); i = L.length - 1; } if (i < 0) { i = Math.max(0, L.findIndex(m => m.name === 'Plain Bob')); M = L[i]; }
    $('t-method').innerHTML = L.map((m, j) => `<option value="${j}" ${i === j ? 'selected' : ''}>${m.name.replace(/</g, '&lt;')} ${Q.STAGES[n]}</option>`).join(''); fill.L = L;
    const ok = touch && touch.M.n === n && Q.write(touch.M.ch) === Q.write(M.ch); if (!ok) { touch = null; wantTouch = false; }
    $('t-touch').innerHTML = `<option value="0">Plain course</option>` + (ok ? `<option value="1" ${wantTouch ? 'selected' : ''}>${touch.len.toLocaleString('en-GB')} changes, your touch</option>` : '');
    if (you >= bells()) you = -1;
    $('t-you').innerHTML = `<option value="-1">Just listen</option>` + Q.rounds(bells()).map(b => `<option value="${b}">${b + 1}${b === 0 ? ', treble' : b === bells() - 1 ? ', tenor' : ''}</option>`).join(''); $('t-you').value = you;
    $('t-n').value = n; const opt = $('t-ring').options[1]; opt.disabled = bells() > 8; if (src === 'eight' && bells() > 8) src = 'design'; $('t-ring').value = src; $('t-tenorl').hidden = src === 'eight';
    $('t-pacev').textContent = (60 / (gap * (bells() + 0.5))).toFixed(0) + ' rows a minute'; $('t-tenorv').textContent = (+$('t-tenor').value).toFixed(2) + ' m';
  }
  function init() {
    $('t-ring').innerHTML = '<option value="design">Your foundry design</option><option value="eight">The eight you are tuning</option>';
    $('t-n').innerHTML = [4, 5, 6, 7, 8, 10, 12].map(k => `<option value="${k}">${k}${k % 2 ? ' and a tenor' : ''}</option>`).join('');
    $('t-n').onchange = e => { n = +e.target.value; M = null; fill(); }; $('t-ring').onchange = e => { src = e.target.value; fill(); };
    $('t-method').onchange = e => { M = fill.L[+e.target.value]; fill(); }; $('t-touch').onchange = e => { wantTouch = e.target.value === '1'; };
    $('t-you').onchange = e => { you = +e.target.value; lastErr = null; e.target.blur(); }; $('t-pace').oninput = e => { gap = +e.target.value / 1000; fill(); }; $('t-tenor').oninput = fill; $('t-go').onclick = e => { e.currentTarget.blur(); go(); };
    addEventListener('keydown', e => { if (SN.tab === 'tower' && run && you >= 0 && e.code === 'Space') { e.preventDefault(); if (!e.repeat) pull(); } });
    addEventListener('keyup', e => { if (SN.tab === 'tower' && run && you >= 0 && e.code === 'Space') e.preventDefault(); });
    $('t-view').addEventListener('pointerdown', pull); fill();
  }
  SN.tower = {
    init, frame, show: fill, stale() { if (!run && $('t-method').options.length) fill(); }, leave() { if (run) finish(true); }, plan,
    load(m, tch) { M = m; n = m.n; touch = tch || touch; wantTouch = !!tch; SN.go('tower'); fill(); }, get run() { return run; }, pull, get M() { return M; }, get gap() { return gap; },
  };
})();
