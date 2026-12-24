/* Strike Note: the foundry. Draw a bell, watch its partials move, hear it. */
(function () {
  'use strict';
  const B = SN.bell, A = SN.acoustics, $ = SN.$;
  const SIZE = { church: 1, major: 1, old: 1, beehive: 0.8, hand: 0.2, bowl: 0.18 };
  const fresh = p => ({ preset: p, pts: B.PRESETS[p].map(q => q.slice()), cut: null, D: SIZE[p], clapper: p === 'hand' || p === 'bowl' ? 2.2 : 0.8, warble: 0.35, target: p === 'major' ? 'major' : 'minor' });
  let d = SN.store.get('design', null) || fresh('church'), sol, voice = [], view, sel = 'hum', muted = {}, showAll = false, undo = [], F, handles = [], hot = null, drag = null, tipX = null, last = null, voiceTimer;
  if (!B.TARGETS[d.target] || !d.pts) d = fresh('church');

  function snap() { undo.push(JSON.stringify(d)); if (undo.length > 60) undo.shift(); $('f-undo').disabled = false; }
  function resolve(full) {
    const s = B.solve(d.pts, d.cut, { warm: sol, tol: full ? 1e-9 : 1e-6 });
    if (!s) return false;
    sol = s; revoice(); SN.store.set('design', d);
    if (view) view.set(sol, sol.by[sel] || sol.parts[0]);
    return true;
  }
  function revoice() { voice = A.voice(sol, d.D, { clapper: d.clapper }); for (const p of voice) p.mute = !!muted[p.id]; }

  // ---- Drawing office
  function drawSection() {
    const { g, w, h } = SN.fit($('f-section'));
    F = SN.section.draw(g, w, h, sol.g); handles = [];
    const G = sol.g;
    d.pts.forEach((p, i) => {
      let s = 0; for (let j = 0; j < G.oR.length; j++) if (Math.hypot(G.oR[j] - p[0], G.oZ[j] - p[1]) < Math.hypot(G.oR[s] - p[0], G.oZ[s] - p[1])) s = j;
      if (i > 0 && i < d.pts.length - 1) handles.push({ i, kind: 'out', x: F.x(p[0]), y: F.y(p[1]) });
      if (i < d.pts.length - 1) handles.push({ i, kind: 'in', s, x: F.x(G.iR[s]), y: F.y(G.iZ[s]) });
    });
    for (const q of handles) {
      const on = (hot && hot.i === q.i && hot.kind === q.kind) || (drag && drag.i === q.i && drag.kind === q.kind), r = on ? 6.5 : 4.5;
      g.beginPath(); if (q.kind === 'out') g.arc(q.x, q.y, r, 0, 7); else g.rect(q.x - r + 0.5, q.y - r + 0.5, 2 * r - 1, 2 * r - 1);
      g.fillStyle = on ? '#b3262e' : '#fff'; g.fill(); g.strokeStyle = '#1d2b2f'; g.lineWidth = 1.5; g.stroke();
    }
    g.fillStyle = '#51605f'; g.font = SN.font(13); g.textAlign = 'center'; g.fillText((d.D * 100).toFixed(0) + ' cm', F.x(0) + 26, h - 5);
  }
  const at = (e, c) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function pick(x, y) { let b = null, bd = 18; for (const q of handles) { const k = Math.hypot(q.x - x, q.y - y); if (k < bd) { bd = k; b = q; } } return b; }
  function bindSection() {
    const c = $('f-section');
    c.addEventListener('pointerdown', e => { const [x, y] = at(e, c); drag = pick(x, y); if (drag) { snap(); c.setPointerCapture(e.pointerId); } });
    c.addEventListener('pointermove', e => {
      const [x, y] = at(e, c); hot = pick(x, y); c.style.cursor = drag || hot ? 'grab' : 'default';
      if (drag) drag.to = [F.r(x), F.z(y)];
    });
    const up = () => { if (drag) { drag = null; resolve(true); refresh(); } };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  }
  function applyDrag() {
    if (!drag || !drag.to) return;
    const p = d.pts[drag.i], old = p.slice(), [r, z] = drag.to; drag.to = null;
    if (drag.kind === 'out') {
      const lo = d.pts[drag.i - 1][1], hi = d.pts[drag.i + 1][1];
      p[0] = Math.max(0.05, Math.min(0.56, r)); p[1] = Math.max(lo + 0.004, Math.min(Math.max(hi - 0.002, lo + 0.005), z));
    } else {
      const G = sol.g, s = drag.s, c = d.cut ? d.cut[s] : 0;
      p[2] = Math.max(0.009, Math.min(0.13, (r - G.oR[s]) * G.nR[s] + (z - G.oZ[s]) * G.nZ[s] + c));
    }
    if (!resolve(false)) { for (let k = 0; k < 3; k++) p[k] = old[k]; return; }
    refresh();
  }

  // ---- Numbers
  const NAMES = B.MAIN;
  function refresh() {
    const T = B.TARGETS[d.target].r, e = B.errors(sol, T), strike = A.virtualPitch(voice), nt = strike ? B.note(strike) : null, kg = sol.mass * d.D ** 3, cwt = kg / 50.802;
    $('f-facts').innerHTML = `<div><b>${nt ? nt.name + ' ' + (nt.cents ? SN.signed(nt.cents) + '¢' : '') : 'Silent'}</b>the note you hear</div><div><b>${kg < 10 ? kg.toFixed(1) : Math.round(kg).toLocaleString('en-GB')} kg</b>${cwt >= 1 ? cwt.toFixed(1) + ' cwt' : 'of bronze'}</div>`;
    const rows = [], t60 = Object.fromEntries(voice.map(p => [p.id, p]));
    const tr = (p, main) => {
      const v = t60[p.id], off = main ? (p.id === 'nominal' ? 'sets pitch' : SN.signed(e[p.id]) + '¢') : '';
      return `<tr data-id="${p.id}" class="${sel === p.id ? 'sel' : ''} ${muted[p.id] ? 'muted' : ''}"><td><span class="dot" style="background:${SN.COL[p.id] || '#8b9893'}"></span>${p.name}</td><td>${(p.f / d.D).toFixed(p.f / d.D < 100 ? 1 : 0)}</td><td>${off}</td><td>${v ? (v.t60 > 99 ? v.t60.toFixed(0) : v.t60.toFixed(1)) + ' s' : ''}</td><td><input type="checkbox" aria-label="Sound the ${p.name}" ${muted[p.id] ? '' : 'checked'}></td></tr>`;
    };
    for (const id of NAMES) rows.push(tr(sol.by[id], true));
    const rest = sol.parts.filter(p => !NAMES.includes(p.id) && t60[p.id]);
    if (showAll) for (const p of rest) rows.push(tr(p, false));
    rows.push(`<tr class="more"><td colspan="5"><button class="link" id="f-more">${showAll ? 'Hide the upper partials' : 'Show ' + rest.length + ' upper partials'}</button></td></tr>`);
    const tb = $('f-table').tBodies[0], hadFocus = document.activeElement && tb.contains(document.activeElement) ? document.activeElement.closest('tr') : null, fid = hadFocus && hadFocus.dataset.id;
    tb.innerHTML = rows.join('');
    if (fid) { const q = tb.querySelector(`tr[data-id="${fid}"] input`); if (q) q.focus(); }
    const p = sol.by[sel] || sol.parts[0];
    $('f-mode').innerHTML = `<b>${p.name}</b><span>${2 * p.m} nodal lines run up the bell${rings(p)}</span>`;
    earNote(strike); drawEar(); $('f-dv').textContent = d.D < 1 ? (d.D * 100).toFixed(0) + ' cm' : d.D.toFixed(2) + ' m';
    $('f-clapv').textContent = d.clapper < 0.6 ? 'hard' : d.clapper < 1.3 ? 'iron' : 'soft'; $('f-warblev').textContent = d.warble === 0 ? 'none' : d.warble.toFixed(2);
    $('f-d').value = d.D; $('f-clap').value = d.clapper; $('f-warble').value = d.warble; $('f-target').value = d.target; $('f-preset').value = d.preset;
  }
  function rings(p) {
    const v = A.normalShape(sol, p, false); let mx = 0, n = 0, s = 0; for (const q of v) mx = Math.max(mx, Math.abs(q));
    for (const q of v) if (Math.abs(q) > mx * 0.04) { if (s && Math.sign(q) !== s) n++; s = Math.sign(q); }
    return n ? ', ' + (n === 1 ? 'one runs' : n + ' run') + ' around it' : '';
  }
  function earNote(f) {
    const n = $('f-earnote'); if (!f) { n.textContent = 'Every partial is off.'; return; }
    const near = voice.filter(p => !p.mute && Math.abs(B.cents(p.f, f)) < 35 && p.amp > 0.02);
    n.textContent = near.length ? `The ear settles near the ${near[0].name.toLowerCase()}. Switch that partial off and strike again: the note should hardly move.`
      : 'Nothing in the bell vibrates at this pitch. The ear infers it from the partials above, which line up as its harmonics.';
  }

  // Two stacked panels with a shared frequency axis: what sounds, and what is heard.
  function drawEar() {
    const { g, w, h } = SN.fit($('f-ear')); const act = voice; if (!act.length || w < 50) return;
    const lo = act[0].f * 0.42, hi = act[act.length - 1].f * 1.12, L = 6, R = w - 6, X = f => L + Math.log(f / lo) / Math.log(hi / lo) * (R - L), mid = 78, bot = h - 20;
    drawEar.X = X; drawEar.lo = lo; drawEar.hi = hi;
    g.font = SN.font(12.5); g.fillStyle = '#51605f'; g.textAlign = 'left'; g.fillText('Pitch the ear could assign', L, 11); g.fillText('Partials sounding', L, mid + 16);
    g.strokeStyle = '#d5dcd6'; g.lineWidth = 1;
    g.textAlign = 'center';
    for (let o = 0; o < 9; o++) { const f = 32.703 * 2 ** o; if (f < lo || f > hi) continue; g.beginPath(); g.moveTo(X(f), 16); g.lineTo(X(f), bot); g.stroke(); g.fillText('C' + (o + 1), Math.max(12, Math.min(w - 12, X(f))), h - 5); }
    g.strokeStyle = '#aab6b0'; g.beginPath(); g.moveTo(L, mid); g.lineTo(R, mid); g.moveTo(L, bot); g.lineTo(R, bot); g.stroke();
    const n = Math.floor(R - L) * 2, c = A.pitchCurve(voice, lo, hi, n); let mx = 1e-9, b = 0; for (let i = 0; i < n; i++) if (c[i] > mx) { mx = c[i]; b = i; }
    g.beginPath(); g.moveTo(L, mid); for (let i = 0; i < n; i++) g.lineTo(L + i / (n - 1) * (R - L), mid - c[i] / mx * 46); g.lineTo(R, mid); g.fillStyle = 'rgba(29,43,47,.12)'; g.fill();
    g.beginPath(); for (let i = 0; i < n; i++) g.lineTo(L + i / (n - 1) * (R - L), mid - c[i] / mx * 46); g.strokeStyle = '#1d2b2f'; g.lineWidth = 2; g.stroke();
    if (mx > 1e-6) {
      const f = A.virtualPitch(voice), x = X(f); if (x > L) { g.strokeStyle = '#b3262e'; g.lineWidth = 2; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(x, 20); g.lineTo(x, bot); g.stroke(); g.setLineDash([]); g.fillStyle = '#1d2b2f'; const lab = B.note(f).name + ' heard'; g.textAlign = x > w - 80 ? 'right' : 'left'; g.fillText(lab, x + (x > w - 80 ? -6 : 6), 30); }
    }
    for (const p of voice) {
      const x = X(p.f), H = Math.pow(p.amp, 0.6) * (bot - mid - 30), col = SN.COL[p.id] || '#8b9893';
      g.globalAlpha = p.mute ? 0.25 : 1; g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.moveTo(x, bot); g.lineTo(x, bot - H); g.stroke();
      g.beginPath(); g.arc(x, bot - H, 4, 0, 7); g.fillStyle = col; g.fill(); g.strokeStyle = '#f7f8f5'; g.lineWidth = 1.5; g.stroke(); g.globalAlpha = 1;
    }
    if (tipX != null) { g.strokeStyle = '#1d2b2f'; g.lineWidth = 1; g.globalAlpha = 0.4; g.beginPath(); g.moveTo(tipX, 16); g.lineTo(tipX, bot); g.stroke(); g.globalAlpha = 1; }
  }
  function bindEar() {
    const c = $('f-ear'), tip = c.parentElement.querySelector('.tip');
    c.addEventListener('pointermove', e => {
      const [x] = at(e, c); let b = null, bd = 26; for (const p of voice) { const k = Math.abs(drawEar.X(p.f) - x); if (k < bd) { bd = k; b = p; } }
      tipX = b ? drawEar.X(b.f) : null; tip.hidden = !b;
      if (b) { const n = B.note(b.f); tip.textContent = `${b.name}: ${b.f.toFixed(0)} Hz, ${n.name} ${SN.signed(n.cents)}¢, ${Math.round(b.amp * 100)}% of the loudest`; tip.style.left = Math.max(0, Math.min(c.clientWidth - tip.offsetWidth, tipX - tip.offsetWidth / 2)) + 'px'; tip.style.top = '84px'; }
      drawEar();
    });
    c.addEventListener('pointerleave', () => { tipX = null; tip.hidden = true; drawEar(); });
    c.addEventListener('click', () => { if (tipX == null) return; const b = voice.reduce((q, p) => Math.abs(drawEar.X(p.f) - tipX) < Math.abs(drawEar.X(q.f) - tipX) ? p : q); select(b.id); });
  }
  function select(id) { sel = id; if (view) view.set(sol, sol.by[id]); refresh(); }

  function sound(v, secs) { if (!SN.audio.start()) return; if (last) last.hush(); last = SN.audio.play(SN.audio.buffer(A.render(v, SN.audio.SR, secs, { warble: d.warble }))); }
  const length = v => Math.min(14, Math.max(2.5, Math.max(...v.filter(p => !p.mute).map(p => p.t60), 1) * 0.6));
  function strike() { sound(voice, length(voice)); if (view) view.kick(); }

  function stl() {
    const g = sol.g, n = g.oR.length, N = 128, ring = []; for (let i = 0; i < n; i++) ring.push([g.oR[i], g.oZ[i]]); for (let i = n - 1; i >= 0; i--) ring.push([g.iR[i], g.iZ[i]]);
    const R = ring.length, b = new DataView(new ArrayBuffer(84 + R * N * 2 * 50)); b.setUint32(80, R * N * 2, true); let o = 84;
    const P = (r, a) => { const [q, z] = ring[r % R], t = (a % N) / N * 2 * Math.PI; return [q * Math.cos(t) * 100, q * Math.sin(t) * 100, z * 100]; };
    const tri = (p, q, r) => { const u = q.map((v, i) => v - p[i]), v = r.map((k, i) => k - p[i]), c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...c) || 1; for (const k of [c.map(k => k / l), p, q, r]) for (const e of k) { b.setFloat32(o, e, true); o += 4; } o += 2; };
    for (let r = 0; r < R; r++) for (let a = 0; a < N; a++) { const p = P(r, a), q = P(r, a + 1), s = P(r + 1, a), t = P(r + 1, a + 1); tri(p, q, s); tri(q, t, s); }
    return new Blob([b], { type: 'model/stl' });
  }

  function init() {
    $('f-target').innerHTML = Object.entries(B.TARGETS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
    if (!resolve(true)) { d = fresh('church'); resolve(true); }
    try { view = SN.view3d.create($('f-3d')); } catch (e) { view = null; }
    if (view) view.set(sol, sol.by[sel]); else $('f-3d').hidden = true;
    bindSection(); bindEar(); $('f-undo').disabled = true;
    const back = () => { if (!undo.length) return; d = JSON.parse(undo.pop()); $('f-undo').disabled = !undo.length; resolve(true); refresh(); };
    $('f-undo').onclick = back;
    addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'z' && SN.tab === 'foundry' && !/^(INPUT|SELECT)$/.test(e.target.tagName)) { e.preventDefault(); back(); } });
    $('f-preset').onchange = e => { snap(); d = fresh(e.target.value); muted = {}; resolve(true); refresh(); };
    $('f-table').addEventListener('click', e => {
      if (e.target.id === 'f-more') { showAll = !showAll; refresh(); return; }
      const tr = e.target.closest('tr[data-id]'); if (!tr) return;
      if (e.target.type === 'checkbox') { muted[tr.dataset.id] = !e.target.checked; revoice(); refresh(); } else select(tr.dataset.id);
    });
    const slide = (id, k, solve) => { $(id).addEventListener('pointerdown', snap); $(id).addEventListener('input', e => { d[k] = +e.target.value; revoice(); refresh(); SN.store.set('design', d); }); };
    slide('f-d', 'D'); slide('f-clap', 'clapper'); slide('f-warble', 'warble');
    $('f-target').onchange = e => { snap(); d.target = e.target.value; SN.store.set('design', d); refresh(); };
    $('f-tune').onclick = () => {
      const r = B.autoTune(d.pts, d.cut ? Float64Array.from(d.cut) : null, B.TARGETS[d.target].r, { iters: 24 }); const was = B.rms(B.errors(sol, B.TARGETS[d.target].r));
      if (was < 0.6) { SN.toast('Already in tune.'); return; }
      if (r.rms > was - 0.05 || r.rms > 60) { SN.toast('The wall alone cannot bring this shape to that tuning. Change the outline first.'); return; }
      snap(); d.cut = Array.from(r.cut); resolve(true); refresh();
      SN.toast(r.rms < 1 ? 'In tune. The wall was reshaped, the outside was left alone.' : `Within ${r.rms.toFixed(0)} cents on average, the best this outline allows.`);
    };
    $('f-strike').onclick = strike;
    $('f-solo').onclick = () => { const v = voice.map(p => Object.assign({}, p, { mute: p.id !== sel, amp: p.id === sel ? Math.max(p.amp, 0.4) : p.amp })); sound(v, length(v)); };
    $('f-sine').onclick = () => { const f = A.virtualPitch(voice); if (!f || !SN.audio.start()) return; if (last) last.hush(); last = SN.audio.play(SN.audio.buffer(SN.audio.tone(f, 2.5))); };
    $('f-wav').onclick = () => SN.save(SN.audio.wav(A.render(voice, SN.audio.SR, length(voice), { warble: d.warble })), 'bell.wav');
    $('f-stl').onclick = () => SN.save(stl(), 'bell.stl');
    refresh();
  }
  SN.foundry = { init, show() { refresh(); }, frame(t) { applyDrag(); drawSection(); if (view) view.draw(t); }, get design() { return d; }, get sol() { return sol; }, resize: () => drawEar(), stl, strike };
})();
