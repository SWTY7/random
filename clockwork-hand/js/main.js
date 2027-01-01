/* Clockwork Hand: the workbench and the reading game. */
(function () {
  'use strict';
  const CH = window.CH, K = CH.kin, G = K.G, A = CH.art, P = CH.machine, $ = id => document.getElementById(id), FONT = px => px + 'px "Hoefler Text", Baskerville, Garamond, "Times New Roman", serif';
  const store = { get(k, d) { try { const v = localStorage.getItem('clockwork-hand:' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('clockwork-hand:' + k, JSON.stringify(v)); } catch (e) { /* full or private */ } } };
  const COL = ['#c98f2b', '#5b9be0'];
  let S = store.get('state', null) || { strokes: A.ART.Cat, opt: { R0: 78, q: 3, size: 1, care: 1 }, art: 'Cat', word: '' }, M = null, u = 0, playing = true, live = null, dirty = true, job = 0, tab = 'bench', ink = 0, tt;
  if (!Array.isArray(S.strokes) || !S.opt) S = { strokes: A.ART.Cat, opt: { R0: 78, q: 3, size: 1, care: 1 }, art: 'Cat', word: '' };
  const toast = t => { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => { $('toast').hidden = true; }, 3200); };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches; if (still) playing = false;

  // ---- Paper
  const toPad = (p, w) => [w / 2 + p[0] * w / G.W, w * G.H / G.W / 2 - p[1] * w / G.W];
  function paint(c, strokes, wd) { const { g, w } = P.fit(c); g.strokeStyle = '#1b2440'; g.lineWidth = wd || 2; g.lineJoin = g.lineCap = 'round'; for (const s of strokes) { g.beginPath(); for (const p of s) g.lineTo(...toPad(p, w)); g.stroke(); } return { g, w }; }
  function pad() { const { g, w } = paint($('pad'), live ? S.strokes.concat([live]) : S.strokes); if (!S.strokes.length && !live) { g.fillStyle = '#7d786a'; g.font = FONT(19); g.textAlign = 'center'; g.fillText('Draw here', w / 2, w * G.H / G.W / 2); } }
  function changed() { dirty = true; ink = 0; pad(); store.set('state', S); $('undo').disabled = $('clear').disabled = !S.strokes.length; }
  function rebuild() {
    dirty = false; const ok = S.strokes.filter(s => s.length > 1); $('svg').disabled = $('fit').disabled = !ok.length;
    M = ok.length ? P.prepare(K.build(ok, S.opt)) : null; verdict(); charts();
  }
  function verdict() {
    if (!M) { $('verdict').innerHTML = '<b>No drawing yet</b><p>Draw on the paper, pick a picture or write a word.</p>'; $('advice').textContent = ''; return; }
    const bad = M.worst > 0.5, jam = M.steep > 50, n = M.sc.strokes.length;
    $('verdict').innerHTML = `<b class="${bad || jam ? 'bad' : ''}">${jam ? 'It would jam' : bad ? 'It loses the detail' : 'It draws true'}</b><p>Worst miss ${M.worst < 0.05 ? 'under 0.05' : M.worst.toFixed(2)} mm. Steepest push ${M.steep.toFixed(0)}°.<br>${n} stroke${n > 1 ? 's' : ''}, cams ${(2 * M.rMax / 10).toFixed(1)} cm across.</p>`;
    $('advice').textContent = jam ? 'Red stretches of rim push the roller more sideways than outward. Use larger cams, a smaller drawing or fewer strokes.' : bad ? 'The rollers are too big to follow the hollows in the cams. Use smaller rollers or larger cams.' : S.opt.R0 > 70 && M.steep < 38 ? 'There is room to spare. Smaller cams would still work.' : 'Below 50° a lever slides freely.';
  }

  // ---- Charts
  let hover = null;
  function chart(id, series, o) {
    const { g, w, h } = P.fit($(id)), L = 34, R = w - 6, T = 16, B = h - 16; if (w < 60) return; const Y = v => B - (v - o.lo) / (o.hi - o.lo) * (B - T), X = i => L + i / K.NU * (R - L);
    g.font = FONT(13); g.fillStyle = '#a9bfb4'; g.strokeStyle = '#2f5246'; g.lineWidth = 1; g.textAlign = 'right'; for (const v of o.ticks) { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(R, Y(v)); g.stroke(); g.fillText(v + '°', L - 5, Y(v) + 4); }
    g.textAlign = 'left'; g.fillText('start', L, h - 2); g.textAlign = 'right'; g.fillText('one turn', R, h - 2);
    g.textAlign = 'left'; ['left', 'right'].forEach((t, k) => { g.fillStyle = COL[k]; g.fillRect(L + k * 62, 3, 12, 4); g.fillStyle = '#f1efe4'; g.fillText(t, L + 16 + k * 62, 10); });
    if (o.limit) { g.strokeStyle = '#ff9d8a'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(L, Y(o.limit)); g.lineTo(R, Y(o.limit)); g.stroke(); g.setLineDash([]); g.fillStyle = '#f1efe4'; g.textAlign = 'right'; g.fillText('jams above', R, 10); }
    series.forEach((s, k) => { g.beginPath(); for (let i = 0; i < K.NU; i += 6) g.lineTo(X(i), Y(Math.max(o.lo, Math.min(o.hi, s[i])))); g.strokeStyle = COL[k]; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke(); });
    const x = X((((u % 1) + 1) % 1) * K.NU); g.strokeStyle = '#f1efe4'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, T); g.lineTo(x, B); g.stroke();
    if (hover && hover.id === id) { const i = Math.max(0, Math.min(K.NU - 1, Math.round((hover.x - L) / (R - L) * K.NU))), tip = $(id).parentElement.querySelector('.tip'); tip.textContent = `left ${series[0][i].toFixed(0)}°, right ${series[1][i].toFixed(0)}°`; tip.style.left = Math.max(0, Math.min(w - tip.offsetWidth, X(i) - tip.offsetWidth / 2)) + 'px'; g.globalAlpha = 0.5; g.beginPath(); g.moveTo(X(i), T); g.lineTo(X(i), B); g.stroke(); g.globalAlpha = 1; }
  }
  function charts() {
    if (!M) { P.fit($('g1')); P.fit($('g2')); return; } const D = 180 / Math.PI;
    if (!M.deg) { M.deg = M.th.map(t => t.map(v => v * D)); let lo = 1e9, hi = -1e9; for (const d of M.deg) for (const v of d) { lo = Math.min(lo, v); hi = Math.max(hi, v); } M.lo = Math.floor(lo / 30) * 30; M.hi = Math.ceil(hi / 30) * 30; }
    const t = []; for (let v = M.lo; v <= M.hi; v += M.hi - M.lo > 130 ? 60 : 30) t.push(v); chart('g1', M.deg, { lo: M.lo, hi: M.hi, ticks: t }); chart('g2', M.cams.map(c => c.pressure), { lo: 0, hi: 90, ticks: [0, 30, 60, 90], limit: 50 });
  }

  // ---- Sizing
  function* sizes() { for (const q of [3, 2, 1.5]) for (let R0 = 36; R0 <= 180; R0 += R0 < 90 ? 6 : 10) yield { R0, q }; }
  function autofit() {
    const it = sizes(), ok = S.strokes.filter(s => s.length > 1), me = ++job; $('fit').disabled = true; let best = null;
    const done = r => { S.opt.R0 = r.R0; S.opt.q = r.q; sliders(); changed(); $('fit').disabled = false; toast(r.score <= 1 ? `Cams of ${r.R0} mm mean radius with ${r.q} mm rollers.` : 'Nothing drew this cleanly. This is the closest; a smaller or simpler drawing would help.'); };
    const step = () => { if (me !== job) { $('fit').disabled = false; return; } const n = it.next(); if (n.done) { done(best); return; } const o = n.value, m = K.build(ok, Object.assign({}, S.opt, o)), score = Math.max(m.steep / 48, m.worst / 0.35); $('fit').textContent = `Trying ${o.R0} mm`; if (!best || score < best.score) best = Object.assign({ score }, o); if (score <= 1) { done(best); return; } setTimeout(step, 0); };
    const label = $('fit').textContent, w = setInterval(() => { if (!$('fit').disabled) { $('fit').textContent = label; clearInterval(w); } }, 60); step();
  }
  const UNIT = { R0: v => v + ' mm', q: v => v + ' mm', size: v => Math.round(v * 100) + '%', care: v => v < 0.8 ? 'hasty' : v < 2 ? 'steady' : v < 4 ? 'careful' : 'fussy' };
  function sliders() { for (const k in UNIT) { $(k).value = S.opt[k]; $(k).parentElement.querySelector('output').textContent = UNIT[k](S.opt[k]); } $('art').value = S.art || ''; $('word').value = S.word || ''; }

  // ---- Turning the shaft by hand
  function crank(c, get, set) {
    let last = null; const ang = e => { const r = c.getBoundingClientRect(), v = P.draw.view; return Math.atan2(-(e.clientY - r.top - v.oy + v.C[1] * v.s), e.clientX - r.left - v.ox); };
    c.addEventListener('pointerdown', e => { last = ang(e); c.setPointerCapture(e.pointerId); }); c.addEventListener('pointermove', e => { if (last === null) return; const a = ang(e); let d = a - last; d -= Math.PI * 2 * Math.round(d / Math.PI / 2); last = a; set(get() + d / Math.PI / 2, d / Math.PI / 2); });
    const up = () => { last = null; }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); return () => last !== null;
  }

  // ---- Reading game
  let R = null, ru = 0, rplaying = !still, score = store.get('score', { right: 0, all: 0, streak: 0, best: 0 });
  const flip = (s, x, y) => s.map(p => p.map(q => [q[0] * x, q[1] * y])), pick = a => a.splice(Math.floor(Math.random() * a.length), 1)[0];
  function round() {
    const names = Object.keys(A.ART), n = pick(names), hard = Math.min(3, Math.floor(score.streak / 2)), answer = Math.random() < 0.5 ? A.ART[n] : flip(A.ART[n], -1, 1), opts = [answer];
    // Later rounds hide the answer among its own reflections.
    const own = [flip(answer, -1, 1), flip(answer, 1, -1), flip(answer, -1, -1)]; for (let k = 0; k < hard && own.length;) { const f = pick(own); if (!opts.some(o => A.same(o, f))) { opts.push(f); k++; } }
    while (opts.length < 4) opts.push(A.ART[pick(names)]); const order = []; while (opts.length) order.push(pick(opts));
    R = { M: P.prepare(K.build(answer, { R0: 84, q: 2, size: 1, care: 1 })), order, answer, name: n, done: false, ink: 0 }; ru = 0;
    $('choices').innerHTML = order.map((_, i) => `<button aria-label="Drawing ${i + 1}"><canvas></canvas></button>`).join(''); $('rmsg').textContent = 'Turn the shaft and watch the levers. The small dark cam lifts the pen.'; $('rnext').hidden = true; tally(); cards();
  }
  function cards() { if (R) [...$('choices').children].forEach((b, i) => paint(b.firstChild, R.order[i], 2)); }
  function tally() { $('rscore').textContent = score.all ? `${score.right} right out of ${score.all}. Current run ${score.streak}, best ${score.best}.` : 'After a couple of right answers the reflections start to appear.'; }
  function answer(i) {
    if (!R || R.done) return; R.done = true; R.ink = 0; const good = R.order[i] === R.answer; score.all++; if (good) { score.right++; score.streak++; score.best = Math.max(score.best, score.streak); } else score.streak = 0; store.set('score', score);
    [...$('choices').children].forEach((b, k) => { b.disabled = true; if (R.order[k] === R.answer) b.classList.add('right'); else if (k === i) b.classList.add('wrong'); }); const n = R.answer.length;
    $('rmsg').textContent = (good ? 'Right. ' : 'Not this time. ') + (n === 1 ? 'One stroke, so the pen only lifts to get back to the start, if at all.' : `The lift cam has ${n} raised stretches, one after each of the ${n} strokes.`); $('rnext').hidden = false; $('rnext').focus(); tally();
  }

  // ---- Wiring
  function show(t) { tab = t; for (const k of ['bench', 'read', 'notes']) $(k).classList.toggle('on', k === t); for (const b of $('tabs').children) { b.classList.toggle('on', b.dataset.t === t); if (b.dataset.t === t) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); } if (t === 'read') { if (!R) round(); cards(); } if (t === 'bench') { pad(); charts(); } }
  $('tabs').onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.t); };
  $('art').innerHTML = '<option value="">Your own</option>' + Object.keys(A.ART).map(k => `<option>${k}</option>`).join('');
  $('art').onchange = e => { if (!e.target.value) return; S.strokes = A.ART[e.target.value]; S.art = e.target.value; S.word = ''; sliders(); changed(); };
  $('word').oninput = e => { S.word = e.target.value; S.art = ''; S.strokes = A.text(S.word); $('art').value = ''; changed(); };
  $('undo').onclick = () => { S.strokes = S.strokes.slice(0, -1); S.art = S.word = ''; sliders(); changed(); }; $('clear').onclick = () => { S.strokes = []; S.art = S.word = ''; sliders(); changed(); };
  for (const k in UNIT) $(k).oninput = e => { job++; S.opt[k] = +e.target.value; sliders(); changed(); };
  const pd = $('pad'), at = e => { const r = pd.getBoundingClientRect(), k = G.W / r.width, x = (e.clientX - r.left - r.width / 2) * k, y = -(e.clientY - r.top - r.height / 2) * k, c = (v, m) => Math.max(-m, Math.min(m, v)); return [c(x, G.W / 2 - 3), c(y, G.H / 2 - 3)]; };
  pd.addEventListener('pointerdown', e => { if (S.art || S.word) { S.strokes = []; S.art = S.word = ''; sliders(); } live = [at(e)]; pd.setPointerCapture(e.pointerId); pad(); });
  pd.addEventListener('pointermove', e => { if (!live) return; const p = at(e), q = live[live.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.35) { live.push(p); pad(); } });
  const lift = () => { if (!live) return; if (live.length > 2) { if (S.strokes.length >= 40) toast('Forty strokes is as many as one turn can hold.'); else S.strokes = S.strokes.concat([A.smooth(live)]); } live = null; changed(); }; pd.addEventListener('pointerup', lift); pd.addEventListener('pointercancel', lift);
  $('fit').onclick = autofit; $('play').onclick = () => { playing = !playing; $('play').textContent = playing ? 'Stop' : 'Run'; }; $('play').textContent = playing ? 'Stop' : 'Run'; $('rplay').textContent = rplaying ? 'Stop' : 'Run';
  $('rplay').onclick = () => { rplaying = !rplaying; $('rplay').textContent = rplaying ? 'Stop' : 'Run'; }; $('rnext').onclick = round; $('choices').onclick = e => { const b = e.target.closest('button'); if (b) answer([...$('choices').children].indexOf(b)); };
  $('svg').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([P.svg(M)], { type: 'image/svg+xml' })); a.download = 'clockwork-hand-parts.svg'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  for (const id of ['g1', 'g2']) { const c = $(id), tip = c.parentElement.querySelector('.tip'); c.addEventListener('pointermove', e => { if (!M) return; hover = { id, x: e.clientX - c.getBoundingClientRect().left }; tip.hidden = false; charts(); }); c.addEventListener('pointerleave', () => { hover = null; tip.hidden = true; charts(); }); }
  const held = crank($('m'), () => u, (v, d) => { u = v; ink = Math.min(1, ink + Math.max(0, d)); }), rheld = crank($('rm'), () => ru, (v, d) => { ru = v; if (R.done) R.ink = Math.min(1, R.ink + Math.max(0, d)); });
  addEventListener('resize', () => show(tab)); sliders(); changed();
  let was = 0, due = 0; const loop = t => {
    const dt = Math.min(0.1, (t - was) / 1000); was = t;
    if (tab === 'bench') { if (dirty && t > due) { rebuild(); due = t + 90; } if (playing && !held()) { const d = dt * $('speed').value; u += d; ink = Math.min(1, ink + d); } P.draw($('m'), M, u, { ghost: $('ghost').checked, ink: still && !held() ? 1 : ink }); if (!M) P.fit($('m')); charts(); }
    if (tab === 'read' && R) { if (rplaying && !rheld()) { const d = dt * 0.09; ru += d; if (R.done) R.ink = Math.min(1, R.ink + d * 1); } P.draw($('rm'), R.M, ru, { hide: !R.done, ink: R.ink }); const i = Math.floor((((ru % 1) + 1) % 1) * K.NU); const s = R.M.lift[i] > 0.5 ? 'pen up' : 'pen down'; if ($('rcue').textContent !== s) $('rcue').textContent = s; }
    requestAnimationFrame(loop);
  }; requestAnimationFrame(loop);
  CH.app = { get M() { return M; }, get S() { return S; }, get R() { return R; }, answer };
})();
