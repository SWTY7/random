/* Strike Note: the methods room. Write a method, prove it, compose on it, or invent one. */
(function () {
  'use strict';
  const Q = SN.methods, $ = SN.$, STAGE = [4, 5, 6, 7, 8, 10, 12];
  let mine = SN.store.get('mine', []), n = 6, M = null, facts = null, bell = 1, touch = null, job = null, inv = null, names = {};
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const full = m => m.name + ' ' + Q.STAGES[m.n];
  function all(k) { const out = Q.library(k); for (const q of mine) if (q.n === k) { try { const m = Q.method(q.name, q.n, q.pn); m.own = true; out.push(m); } catch (e) { /* skip a damaged entry */ } } return out; }

  function fill() {
    const L = all(n), cur = M && M.name;
    $('m-pick').innerHTML = L.map((m, i) => `<option value="${i}" ${m.name === cur ? 'selected' : ''}>${esc(m.name)}${m.own ? ' (yours)' : ''}</option>`).join('') + (L.some(m => m.name === cur) ? '' : `<option selected value="-1">${esc(cur || 'Unnamed')}</option>`);
  }
  function load(m) { stop(); M = m; n = m.n; $('m-stage').value = n; $('m-pn').value = Q.LIB.find(l => l[0] === m.name && l[1] === n)?.[2] || m.pn; fill(); update(); }
  function update() {
    touch = null; facts = Q.facts(M); $('m-error').textContent = '';
    const f = facts, t = f.truth, bad = !t.closed ? 'does not come home' : t.ok ? '' : `false: row ${t.b} repeats row ${t.a}`;
    $('m-title').textContent = full(M);
    const named = [...new Set(f.music.named.map(x => x[1]))].join(', ');
    $('m-facts').innerHTML = `<dl class="kv"><dt>Lead</dt><dd>${M.len} changes${f.cls ? ', a ' + f.cls + ' method' : ''}</dd><dt>First lead end</dt><dd>${Q.show(f.leadHead)}</dd><dt>Plain course</dt><dd>${f.course.length} lead${f.course.length === 1 ? '' : 's'}, ${f.changes.toLocaleString('en-GB')} changes</dd><dt>Truth</dt><dd class="${bad ? 'false' : 'true'}">${bad ? '✗ ' + bad : '✓ true, no row comes twice'}</dd><dt>Longest rest</dt><dd>${f.blows} blow${f.blows > 1 ? 's' : ''} in one place</dd><dt>Music</dt><dd>${f.music.runs} runs of ${Math.min(4, n - 1)}${named ? ', ' + named : ''}</dd></dl>`;
    const calls = Object.keys(M.calls).length > 1 && t.closed;
    $('c-go').disabled = !calls; $('c-out').innerHTML = calls ? '' : '<p class="hint">Bobs and singles are not set up for this method, so it rings its plain course only.</p>';
    lengths(); $('m-bell').innerHTML = Q.rounds(n).slice(1).map(i => `<option value="${i}">${i + 1}</option>`).join(''); bell = Math.min(n - 1, Math.max(1, bell)); $('m-bell').value = bell;
    draw(); if (SN.tower) SN.tower.stale();
  }
  function lengths() {
    let ext = 1; for (let i = 2; i <= n; i++) ext *= i; const out = [], want = n <= 6 ? [ext / 6, ext / 4, ext / 3, ext / 2, ext * 3 / 4, ext] : [150, 250, 350, 500, 720, 1000, 1250, 1440, 1680, 2016, 2520, 3360, 5040];
    for (const w of want) { if (w > ext) continue; const L = Math.ceil(w / M.len - 1e-9) * M.len; if (L <= ext && !out.includes(L) && L >= M.len * 2) out.push(L); }
    $('c-len').innerHTML = out.map(l => `<option value="${l}">${l.toLocaleString('en-GB')}${l === ext ? ' (every row there is)' : ''}</option>`).join(''); $('c-len').value = n <= 6 ? out[out.length - 1] : out.find(l => l >= 1250) || out[out.length - 1]; parts();
  }
  function parts() { const L = +$('c-len').value / M.len, was = $('c-parts').value; $('c-parts').innerHTML = [1, 2, 3, 4, 5, 6, 7].filter(p => L % p === 0 && (p === 1 || L / p >= 2)).map(p => `<option>${p}</option>`).join(''); if ([...$('c-parts').options].some(o => o.value === was)) $('c-parts').value = was; else $('c-parts').value = [...$('c-parts').options].some(o => o.value === '3') ? '3' : '1'; }

  function draw() {
    if (!M) return; const rows = Q.ring(M, facts.course).rows.slice(0, 700), box = $('m-scroll'), w = box.clientWidth; if (w < 50) return;
    const cw = n > 8 ? 13 : 16, rh = 17, colW = n * cw + 64, cols = Math.max(1, Math.floor((w - 6) / colW)), per = M.len < 20 ? M.len * Math.max(1, Math.floor(48 / M.len)) : M.len, nc = Math.ceil((rows.length - 1) / per), bands = Math.ceil(nc / cols), bh = per * rh + 44;
    const c = $('m-line'); c.style.width = w - 4 + 'px'; c.style.height = Math.min(16000, bands * bh) + 'px'; const { g } = SN.fit(c);
    g.font = SN.font(14); g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let k = 0; k < nc; k++) {
      const ox = (k % cols) * colW + 42, oy = Math.floor(k / cols) * bh + 16, seg = rows.slice(k * per, k * per + per + 1);
      const line = (b, col, lw) => { g.beginPath(); seg.forEach((r, i) => { const x = ox + r.indexOf(b) * cw, y = oy + i * rh; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); };
      g.fillStyle = '#51605f';
      seg.forEach((r, i) => { const y = oy + i * rh; if (i % M.len === 0) { g.fillStyle = '#e1e7e2'; g.fillRect(ox - cw / 2 - 2, y - rh / 2 + 1, n * cw + 4, rh - 2); } r.forEach((b, p) => { if (b === 0 || b === bell) return; g.fillStyle = '#7d8a87'; g.fillText(Q.SYM[b], ox + p * cw, y); }); if (i < seg.length - 1 && k === 0) { g.fillStyle = '#51605f'; g.font = SN.font(11); g.textAlign = 'right'; const t = Q.chTxt(M.ch[i % M.len]); g.fillText(t === 'x' ? '×' : t, ox - cw / 2 - 5, y + rh / 2); g.font = SN.font(14); g.textAlign = 'center'; } });
      line(0, '#c8402f', 1.4); line(bell, '#2f62b8', 2.4);
      if (!facts.truth.ok) for (const q of [facts.truth.a, facts.truth.b]) if (q >= k * per && q <= k * per + per) { g.strokeStyle = '#b3262e'; g.lineWidth = 1.5; g.strokeRect(ox - cw / 2, oy + (q - k * per) * rh - rh / 2, n * cw, rh); }
    }
  }

  // ---- Composing
  function stop() { if (job) { cancelAnimationFrame(job.id); job = null; } if (inv) { cancelAnimationFrame(inv.id); inv = null; } $('c-go').textContent = 'Search'; $('i-go').textContent = 'Invent'; }
  function pump(gen, show, done) {
    const j = { id: 0 }; const step = () => { const t = performance.now(); let r; do { r = gen.next(); } while (!r.done && performance.now() - t < 14); if (r.done) done(r.value); else { show(r.value); j.id = requestAnimationFrame(step); } }; j.id = requestAnimationFrame(step); return j;
  }
  // The wanted length first, then its neighbours: many lengths do not exist for a given method.
  function* hunt(L, p, kinds) {
    const off = [0]; if (n > 6) for (let k = 1; k <= Math.max(4, n - 4); k++) off.push(k * p, -k * p);
    for (const d of off) {
      if (L + d < 2 * p) continue;
      const r = yield* Q.search(M, L + d, p, { kinds, tight: n <= 6, tries: n <= 6 ? 500 : 16 }); if (r) return r;
    }
    return null;
  }
  function compose() {
    if (job) { stop(); $('c-out').innerHTML = '<p class="hint">Stopped.</p>'; return; }
    stop(); const L = +$('c-len').value, p = +$('c-parts').value, kinds = $('c-single').checked ? ['p', 'b', 's'] : ['p', 'b']; $('c-go').textContent = 'Stop';
    const t0 = performance.now();
    job = pump(hunt(L / M.len, p, kinds), s => { if (performance.now() - t0 > 25000) { stop(); none(); return; } $('c-out').innerHTML = `<p class="hint">${s.work.toLocaleString('en-GB')} leads tried, attempt ${s.tryNo + 1}.</p>`; }, r => { job = null; $('c-go').textContent = 'Search'; r ? found(r, L) : none(); });
  }
  const none = () => { $('c-out').innerHTML = `<p class="hint">No true touch turned up. Some lengths cannot be had${$('c-single').checked ? '' : ' without singles'}; try another number of parts or a shorter length.</p>`; };
  function found(r, asked) {
    const T = Q.ring(M, r.calls), pr = Q.prove(T.rows), mu = Q.music(T.rows, n); touch = { M, calls: r.calls, len: T.rows.length - 1 };
    const hasS = /s/.test(r.part), rows = [], per = facts.course.length; let h = Q.rounds(n);
    for (let i = 0; i < r.part.length; i += per) { const c = r.part.slice(i, i + per); let e = h; for (const k of c) e = M.calls[k].end.map(j => e[j]); rows.push([c, Q.show(e)]); h = e; }
    $('c-out').innerHTML = `<div class="board"><b>${touch.len.toLocaleString('en-GB')} ${esc(full(M))}</b><div>${pr.ok && pr.closed ? 'Proved true' : 'FALSE'}, ${mu.runs} musical runs${asked !== touch.len ? `. No ${asked.toLocaleString('en-GB')} turned up; this is the nearest.` : ''}</div><table><thead><tr><th>Leads</th><th>Course ends</th></tr></thead><tbody>${rows.slice(0, 40).map(x => `<tr><td>${x[0].split('').map(c => c === 'p' ? '·' : c === 'b' ? '–' : 's').join(' ')}</td><td>${x[1]}</td></tr>`).join('')}</tbody></table><div>${r.parts > 1 ? `Ring ${r.parts} times over, each part starting from the last row of the one before. ` : ''}· plain, – bob (${M.calls.b?.txt})${hasS ? `, s single (${M.calls.s?.txt})` : ''}</div><div class="bar"><button id="c-ring">Ring this touch</button><button id="c-again">Find another</button></div></div>`;
    $('c-ring').onclick = () => SN.tower.load(M, touch); $('c-again').onclick = compose;
    if (SN.tower) SN.tower.stale();
  }

  // ---- Inventing
  function invent() {
    if (inv) { stop(); return; } stop(); $('i-go').textContent = 'Stop'; const style = n % 2 || n < 6 ? 'plain' : $('i-style').value; let lastN = -1;
    const show = (b, tries, busy) => {
      const known = pn => { for (const l of Q.LIB) if (l[1] === n) try { if (Q.write(Q.parse(l[2], n)) === pn) return l[0]; } catch (e) { /* not this one */ } return null; };
      $('i-out').innerHTML = `<p class="hint">${busy ? tries.toLocaleString('en-GB') + ' tried so far' : b.length ? 'Best of ' + tries.toLocaleString('en-GB') + '. Choose one to see its line.' : 'Nothing true came up. Try again.'}</p>` + b.map((x, i) => { const w = Q.write(x.M.ch), k = known(w); names[w] = names[w] || Q.inventName(Math.random); x.name = k || names[w] + (x.F.cls ? ' ' + x.F.cls : ''); return `<button class="inv" data-i="${i}"><b>${esc(x.name)} ${Q.STAGES[n]}</b>${k ? ' rediscovered' : ''}<span>${x.pn}</span><span>${x.F.changes} changes, ${x.F.music.runs} runs</span></button>`; }).join('');
      $('i-out').onclick = e => { const q = e.target.closest('.inv'); if (!q) return; const x = b[+q.dataset.i]; stop(); if (!Q.LIB.some(l => l[0] === x.name && l[1] === n) && !mine.some(m => m.pn === x.pn && m.n === n)) { mine.push({ name: x.name, n, pn: x.pn }); mine = mine.slice(-60); SN.store.set('mine', mine); } load(Q.method(x.name, n, x.pn)); };
    };
    const lim = n >= 10 ? 25000 : 60000;
    inv = pump(Q.invent(n, style, { tries: lim }), s => { if (s.found !== lastN) { lastN = s.found; show(s.best.slice(), s.tries, true); } else { const p = $('i-out').querySelector('p'); if (p) p.textContent = s.tries.toLocaleString('en-GB') + ' tried so far'; } }, r => { inv = null; $('i-go').textContent = 'Invent'; show(r, lim, false); });
  }
  function init() {
    $('m-stage').innerHTML = STAGE.map(s => `<option value="${s}">${s}, ${Q.STAGES[s]}</option>`).join('');
    $('m-stage').onchange = e => { n = +e.target.value; $('i-out').innerHTML = ''; const L = all(n); load(L.find(m => m.name === 'Plain Bob') || L[0]); const only = n % 2 === 1 || n < 6; $('i-style').disabled = only; if (only) $('i-style').value = 'plain'; };
    $('m-pick').onchange = e => { const m = all(n)[+e.target.value]; if (m) load(m); };
    $('m-pn').addEventListener('input', e => {
      stop(); const txt = e.target.value;
      try { const w = Q.parse(txt, n); if (!w.length) throw new Error('Write some place notation'); if (w.length > 200) throw new Error('That lead is too long'); const pn = Q.write(w), k = all(n).find(m => Q.write(m.ch) === pn); M = k || Q.method('Your method', n, txt); fill(); update(); } catch (x) { $('m-error').textContent = x.message + '.'; $('c-go').disabled = true; }
    });
    $('m-bell').onchange = e => { bell = +e.target.value; draw(); }; $('m-ring').onclick = () => SN.tower.load(M, null);
    $('c-len').onchange = parts; $('c-go').onclick = compose; $('i-go').onclick = invent;
    load(Q.library(6).find(m => m.name === 'Plain Bob'));
  }
  SN.methodsUI = { init, show: draw, resize: draw, all, full, get touch() { return touch; }, get method() { return M; } };
})();
