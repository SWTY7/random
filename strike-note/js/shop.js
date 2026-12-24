/* Strike Note: the tuning shop. Eight rough castings, a lathe, and no way to put metal back. */
(function () {
  'use strict';
  const B = SN.bell, A = SN.acoustics, $ = SN.$, T = B.TARGETS.minor.r, NAMES = { hum: 'Hum', prime: 'Prime', tierce: 'Tierce', quint: 'Quint', nominal: 'Nominal' };
  const SCALE = [12, 11, 9, 7, 5, 4, 2, 0], TENOR = 311.13;      // E flat 4
  const ORDERS = [
    ['Treble', ['nominal'], 'The treble leads every row, so her nominal is all anyone will notice. Bring it to pitch and she can go up.'],
    ['Second', ['hum', 'nominal'], 'Now mind the hum too. It hangs in the tower long after the blow.'],
    ['Third', ['hum', 'tierce', 'nominal'], 'The tierce gives a bell her melancholy. Watch what the shoulder does to it.'],
    ['Fourth', ['hum', 'prime', 'nominal'], 'The prime goes its own way. Some cuts lower it hardly at all, and one or two will raise it.'],
    ['Fifth', ['hum', 'prime', 'tierce', 'nominal'], 'Four partials this time. Decide the order of your cuts before the first chip falls.'],
    ['Sixth', B.MAIN, 'All five. The founder left plenty of metal, so there is room to go wrong slowly.'],
    ['Seventh', B.MAIN, 'She came out of the pit heavy at the waist. The vicar has already paid.'],
    ['Tenor', B.MAIN, 'Everyone sets their watch by the tenor. Take your time over her.'],
  ];
  const base = B.PRESETS.church; let nom1 = null, save = SN.store.get('orders', {}), cur = 0, extra = null, job, sol, sens, hover = null, down = false, width = 0.14, feed = 0.0002, advice = null, F, last = null, dirty = true, ghost;
  const nominal1 = () => nom1 || (nom1 = B.solve(base, null, { only: [4] }).by.nominal.f);
  const hz = i => TENOR * 2 ** (SCALE[i] / 12), size = i => nominal1() / (2 * hz(i));

  const rough = (seed, level) => B.rough(base, seed, level);
  const seedOf = i => 4100 + i * 77;
  function open(i, seed) {
    cur = i; extra = seed || null; advice = null; hover = null;
    const s = !extra && save[i];
    const r = rough(extra || seedOf(i), extra ? 6 : i);
    job = { ids: extra ? B.MAIN : ORDERS[i][1], start: r, cut: s && s.cut ? Float64Array.from(s.cut) : r.slice(), helped: s ? !!s.helped : false, D: extra ? 0.6 + (extra % 60) / 100 : size(i) };
    sol = null; solve(); draw(); list();
    $('s-letter').innerHTML = extra ? `<b>A bell from the yard</b><p>No parish has claimed her. ${(job.D * 100).toFixed(0)} cm across the mouth; bring all five partials true.</p>` : `<b>${ORDERS[i][0]}, ${B.note(hz(i)).name}, ${(job.D * 100).toFixed(0)} cm across</b><p>${ORDERS[i][2]}</p>`;
    $('s-hang').hidden = !!extra;
  }
  function solve() { const s = B.solve(base, job.cut, { only: [2, 3, 4], warm: sol, tol: 1e-9 }); if (!s) return false; sol = s; sens = null; dirty = true; return true; }
  const errs = () => B.errors(sol, T, nominal1());
  function grade() { const e = errs(), v = job.ids.map(i => e[i]), r = Math.sqrt(v.reduce((s, x) => s + x * x, 0) / v.length); let st = r <= 3 ? 3 : r <= 7 ? 2 : r <= 15 ? 1 : 0; if (job.helped && st) st = Math.max(1, st - 1); return { e, r, st }; }
  const removed = () => { let m0 = 0; const g = sol.g; for (let i = 1; i < B.NS; i++) m0 += (job.cut[i] - job.start[i]) * Math.hypot(g.oR[i] - g.oR[i - 1], g.oZ[i] - g.oZ[i - 1]) * 2 * Math.PI * g.iR[i]; return m0 * SN.fem.BRONZE.rho * job.D ** 3; };

  function list() {
    $('s-orders').innerHTML = ORDERS.map((o, i) => { const s = save[i], n = s && s.hung ? s.st : 0; return `<li><button data-i="${i}" class="${!extra && cur === i ? 'on' : ''}"><span>${o[0]}, ${B.note(hz(i)).name.replace(/\d/, '')}</span><span class="stars" aria-label="${n ? n + ' stars' : 'not hung'}">${n ? '★'.repeat(n) + '☆'.repeat(3 - n) : 'rough'}</span></button></li>`; }).join('');
  }
  function dials() {
    const G = grade(), e = G.e, R = 150, W = Math.max(200, $('s-dials').clientWidth), X = c => W / 2 + Math.max(-1, Math.min(1, c / R)) * (W / 2 - 8);
    let pred = null;
    if (hover != null) { if (!sens) sens = B.sensitivity(sol, B.MAIN); const t = B.toolShape(sol.g, sol.g.s[hover], width); pred = {}; for (const id of B.MAIN) { let v = 0; for (let i = 0; i < B.NS; i++) v += sens[id][i] * t[i]; pred[id] = v * 0.0025; } }
    $('s-dials').innerHTML = B.MAIN.map(id => {
      const on = job.ids.includes(id), x = X(e[id]), p = pred ? X(e[id] + pred[id]) : null, c = SN.COL[id];
      const far = Math.abs(e[id]) > R;
      return `<div class="dial ${on ? '' : 'off'}"><div class="lab"><span><span class="dot" style="background:${c}"></span>${NAMES[id]}${on ? '' : ' (not judged)'}</span><span>${SN.signed(e[id], 1)}¢</span></div><svg viewBox="0 0 ${W} 34"><rect x="${X(-3)}" y="4" width="${X(3) - X(-3)}" height="20" fill="#1c7a4d" opacity=".28"/><line x1="8" x2="${W - 8}" y1="14" y2="14" stroke="#aab6b0"/>${[-150, -100, -50, 0, 50, 100, 150].map(v => `<line x1="${X(v)}" x2="${X(v)}" y1="9" y2="19" stroke="#8b9893"/>`).join('')}${p != null ? `<line x1="${x}" x2="${p}" y1="14" y2="14" stroke="${c}" stroke-width="3" opacity=".45"/><circle cx="${p}" cy="14" r="4" fill="#f7f8f5" stroke="${c}" stroke-width="2"/>` : ''}<circle cx="${x}" cy="14" r="6" fill="${c}"/>${far ? `<text x="${x + (e[id] > 0 ? -10 : 10)}" y="33" font-size="11" text-anchor="${e[id] > 0 ? 'end' : 'start'}" fill="#51605f">off the scale</text>` : ''}</svg></div>`;
    }).join('') + `<p class="hint">Flat on the left, sharp on the right. The hollow ring shows where a 2.5 mm cut under the cursor would take each partial on a one-metre bell.</p>`;
    const stars = '★'.repeat(G.st) + '☆'.repeat(3 - G.st);
    $('s-verdict').innerHTML = `<div><span class="stars">${stars}</span> ${G.r.toFixed(1)} cents out on average</div><div class="hint">${G.st === 3 ? 'As true as a tuner can hear.' : G.st ? 'Good enough to hang. 3 cents or less earns three stars.' : 'Within 15 cents she can be hung.'} ${Math.max(0, removed()).toFixed(1)} kg of swarf on the floor.${job.helped ? ' The old tuner helped.' : ''}</div>`;
    $('s-hang').disabled = !G.st;
    dirty = false;
  }
  function draw() {
    const { g, w, h } = SN.fit($('s-section')); if (w < 40) return;
    if (!ghost || ghost.job !== job) { ghost = B.shapeOf(base, job.start); ghost.job = job; }
    F = SN.section.draw(g, w, h, sol.g, { ghost });
    const G = sol.g;
    if (advice) {                                          // depth the old tuner would take, drawn off the wall
      let mx = 1e-9; for (const v of advice) mx = Math.max(mx, v);
      g.beginPath(); for (let i = 0; i < B.NS; i++) g.lineTo(F.x(G.iR[i]), F.y(G.iZ[i]));
      for (let i = B.NS - 1; i >= 0; i--) { const k = advice[i] / mx * 0.07; g.lineTo(F.x(G.iR[i] + G.nR[i] * k), F.y(G.iZ[i] + G.nZ[i] * k)); }
      g.closePath(); g.fillStyle = 'rgba(47,98,184,.35)'; g.fill(); g.strokeStyle = '#2f62b8'; g.lineWidth = 1.5; g.stroke();
    }
    if (hover != null) {
      const t = B.toolShape(G, G.s[hover], width); g.beginPath(); let first = true;
      for (let i = 0; i < B.NS; i++) if (t[i] > 0.02) { const X = F.x(G.iR[i]), Y = F.y(G.iZ[i]); first ? g.moveTo(X, Y) : g.lineTo(X, Y); first = false; }
      g.strokeStyle = '#b3262e'; g.lineWidth = 5; g.lineCap = 'round'; g.stroke(); g.lineCap = 'butt';
      const px = F.x(G.iR[hover]), py = F.y(G.iZ[hover]), a = Math.atan2(-G.nZ[hover], G.nR[hover]);
      g.save(); g.translate(px, py); g.rotate(a); if (down) g.translate(Math.random() * 1.5, 0); g.fillStyle = '#51605f'; g.beginPath(); g.moveTo(1, 0); g.lineTo(13, -6); g.lineTo(60, -6); g.lineTo(60, 6); g.lineTo(13, 6); g.closePath(); g.fill(); g.restore();
    }
    g.font = SN.font(13); g.fillStyle = '#51605f'; g.textAlign = 'left'; g.fillText('Hold on the inside wall to cut', 4, 14);
  }
  function hang() {
    const G = grade(); if (!G.st || extra) return; const old = save[cur];
    save[cur] = { cut: Array.from(job.cut), st: G.st, hung: true, helped: job.helped, r: G.r }; SN.store.set('orders', save); list();
    const left = ORDERS.filter((_, i) => !(save[i] && save[i].hung)).length;
    SN.toast(left ? `${ORDERS[cur][0]} hung. ${left} to go.` : 'All eight are hung. Go and ring them in the Tower.');
    if (!old || !old.hung) { const nx = ORDERS.findIndex((_, i) => !(save[i] && save[i].hung)); strike(); if (nx >= 0) setTimeout(() => { if (SN.tab === 'shop') open(nx); }, 1800); }
    if (SN.tower) SN.tower.stale();
  }
  function voiceOf(cut, D) { return A.voice(B.solve(base, cut), D); }
  function strike() { if (!SN.audio.start()) return; if (last) last.hush(); last = SN.audio.play(SN.audio.buffer(A.render(voiceOf(job.cut, job.D), SN.audio.SR, 6, {}))); }
  function init() {
    const c = $('s-section'), at = e => { const r = c.getBoundingClientRect(); return SN.section.nearest(F, sol.g, e.clientX - r.left, e.clientY - r.top); };
    const move = e => { const q = at(e), n = q.d < 70 ? q.i : null; if (n !== hover) { hover = n; dirty = true; } };
    c.addEventListener('pointerdown', e => { move(e); if (hover != null) { down = true; c.setPointerCapture(e.pointerId); } });
    c.addEventListener('pointermove', move);
    const up = () => { down = false; dirty = true; }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('pointerleave', () => { if (!down) { hover = null; dirty = true; } });
    const seg = (id, fn) => $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; for (const q of $(id).children) q.classList.toggle('on', q === b); fn(b); });
    seg('s-width', b => { width = +b.dataset.w; }); seg('s-feed', b => { feed = +b.dataset.f; });
    $('s-orders').addEventListener('click', e => { const b = e.target.closest('button'); if (b) open(+b.dataset.i); });
    $('s-extra').onclick = () => open(cur, 1 + Math.floor(Math.random() * 1e6));
    $('s-recast').onclick = () => { job.cut = job.start.slice(); job.helped = false; advice = null; sol = null; solve(); };
    $('s-strike').onclick = strike; $('s-hang').onclick = hang;
    $('s-advice').onclick = () => {
      const nx = B.tuneStep(sol, job.cut, T, { nominal: nominal1(), removeOnly: true, ids: job.ids, step: 1e3, ridge: 3e4, fraction: 0.6 }), a = nx.map((v, i) => Math.max(0, v - job.cut[i])); let mx = 0; for (const v of a) mx = Math.max(mx, v);
      if (mx < 2e-5) { SN.toast('“Nothing left to take off. Leave her be, or melt her down.”'); return; }
      job.helped = true; advice = a; dirty = true; SN.toast('“Take it off where I have chalked, deepest where it is widest.”');
    };
    open(Math.max(0, ORDERS.findIndex((_, i) => !(save[i] && save[i].hung))));
  }
  let solveTick = 0;
  function frame() {
    if (down && hover != null) {
      const t = B.toolShape(sol.g, sol.g.s[hover], width), old = job.cut.slice();
      for (let i = 0; i < B.NS; i++) job.cut[i] = Math.min(sol.g.t0[i] - 0.009, job.cut[i] + feed * t[i]);
      if (advice) advice = advice.map((v, i) => Math.max(0, v - feed * t[i]));
      if (!solve()) job.cut = old;
    }
    draw(); if (dirty) dials();
  }
  /** The ring of eight as it stands: hung bells as tuned, the rest as cast. */
  function ring() { return ORDERS.map((o, i) => ({ D: size(i), hung: !!(save[i] && save[i].hung), voice: () => voiceOf(save[i] && save[i].hung ? Float64Array.from(save[i].cut) : rough(seedOf(i), i), size(i)) })); }
  SN.shop = { init, frame, show() { dirty = true; }, ring, rough, seedOf, base, ORDERS, get job() { return job; }, get sol() { return sol; }, open };
})();
