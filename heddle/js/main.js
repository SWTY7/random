// Heddle: the app. Studio, pattern garden, loom, puzzles.
'use strict';
(function () {
  const H = window.HD;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const store = {
    get(k, d) { try { const v = localStorage.getItem('heddle:' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('heddle:' + k, JSON.stringify(v)); } catch (e) { /* full or private */ } },
  };
  const FAMILY_NAMES = { twill: 'Twill', satin: 'Satin', overshot: 'Overshot, with tabby', summerwinter: 'Summer and winter (liftplan)', twillblocks: 'Twill blocks (liftplan)', plain: 'Plain weave', basket: 'Basket weave', custom: 'Your own draft', imported: 'Opened from a WIF file' };
  const SHORT_NAMES = { twill: 'Twill', satin: 'Satin', overshot: 'Overshot', summerwinter: 'Summer & winter', twillblocks: 'Twill blocks', plain: 'Plain weave', basket: 'Basket weave' };
  let toastT = 0;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 2400); }
  const rng = new H.RNG(Date.now() >>> 0);

  // =====================================================================
  // Draft editing, shared by the Studio and the puzzles
  // =====================================================================
  function attachEditor(canvas, view, api) {
    let drag = null;
    const pos = ev => { const r = canvas.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
    canvas.addEventListener('pointerdown', ev => {
      const d = api.get(), h = view.hit(...pos(ev), d);
      if (!h) return;
      ev.preventDefault();
      const locked = api.locked ? api.locked() : [];
      api.before();
      drag = { zone: h.zone, val: null, shift: ev.shiftKey };
      apply(h, true);
    });
    window.addEventListener('pointermove', ev => {
      const d = api.get(); if (!d) return;
      if (!canvas.isConnected || canvas.offsetParent === null) return;
      const [x, y] = pos(ev), h = view.hit(x, y, d);
      const key = h ? JSON.stringify(h) : '';
      if (key !== view._hk) { view._hk = key; view.hover = h; api.hover && api.hover(h); api.redraw(false); }
      if (drag && h && h.zone === drag.zone) apply(h, false);
    });
    window.addEventListener('pointerup', () => { if (drag) { drag = null; api.after && api.after(); } });

    function apply(h, first) {
      const d = api.get(), locked = api.locked ? api.locked() : [];
      let changed = false;
      switch (h.zone) {
        case 'thread': {
          if (locked.includes('threading')) return api.refuse('The threading is given in this puzzle.');
          if (first) drag.val = d.threading[h.e] === h.s ? -1 : h.s;
          if (d.threading[h.e] !== drag.val) { d.threading[h.e] = drag.val; changed = true; }
          break;
        }
        case 'tie': {
          if (locked.includes('tieup')) return api.refuse('The tie-up is given in this puzzle.');
          const on = d.tieup[h.t] >> h.s & 1;
          if (first) drag.val = on ? 0 : 1;
          if (on !== drag.val) { d.tieup[h.t] ^= 1 << h.s; changed = true; }
          break;
        }
        case 'tread': {
          if (locked.includes('treadling')) return api.refuse('The treadling is given in this puzzle.');
          const multi = drag.shift || d.isLiftplan();
          const cur = d.treadling[h.pk];
          if (multi) {
            const on = cur >> h.t & 1;
            if (first) drag.val = on ? 0 : 1;
            if (on !== drag.val) { d.treadling[h.pk] ^= 1 << h.t; changed = true; }
          } else {
            if (first) drag.val = cur === (1 << h.t) ? 0 : 1 << h.t;
            if (cur !== drag.val) { d.treadling[h.pk] = drag.val; changed = true; }
          }
          break;
        }
        case 'warp': if (!api.color) return; if (d.warpColors[h.e] !== api.color()) { d.warpColors[h.e] = api.color(); changed = true; } break;
        case 'weft': if (!api.color) return; if (d.weftColors[h.pk] !== api.color()) { d.weftColors[h.pk] = api.color(); changed = true; } break;
        case 'dd': {
          if (!api.paintCloth || !api.paintCloth()) return;
          const dd = d.drawdown(), i = h.pk * d.ends + h.e;
          if (first) drag.val = dd[i] ? 0 : 1;
          if (dd[i] === drag.val) return;
          dd[i] = drag.val;
          const nd = H.fromDrawdown(dd, d.ends, d.picks, d);
          if (nd.shafts > 24 || nd.treadles > 24) return api.refuse('That would need more than 24 shafts or treadles.');
          nd.family = 'custom';
          api.replace(nd); changed = true;
          break;
        }
      }
      if (changed) api.changed();
    }
  }

  // =====================================================================
  // STUDIO
  // =====================================================================
  const S = { d: null, undo: [], redo: [], color: 1, edit: 'draft', ddmode: 'color', side: 'front', look: 'cloth', zoom: 9, highlight: null };
  const draftView = new H.DraftView($('#draft'));
  const studioWidth = () => Math.max(420, $('#studio .main').clientWidth - 18);

  function setDraft(d, push = true) {
    if (push && S.d) { S.undo.push(JSON.stringify(S.d)); if (S.undo.length > 80) S.undo.shift(); S.redo = []; }
    S.d = d;
    if (S.color >= d.palette.length) S.color = d.palette.length - 1;
    S.highlight = null;
    renderStudio();
  }
  function renderStudio() {
    const d = S.d;
    $('#d-name').value = d.name;
    $('#d-family').textContent = FAMILY_NAMES[d.family] || d.family;
    $('#l-shafts').value = d.shafts; $('#l-treadles').value = d.treadles; $('#l-ends').value = d.ends; $('#l-picks').value = d.picks;
    $('#l-liftplan').disabled = d.isLiftplan();
    renderPalette();
    drawDraft();
    drawCloth();
    renderAnalysis();
    store.set('current', d.toJSON());
  }
  function drawDraft() {
    draftView.mode = S.ddmode; draftView.highlight = S.highlight;
    draftView.draw(S.d, studioWidth());
  }
  function drawCloth() {
    const cv = $('#cloth'), ctx = cv.getContext('2d');
    const size = 400 * (window.devicePixelRatio > 1 ? 2 : 1);
    if (cv.width !== size) { cv.width = size; cv.height = size; }
    H.renderCloth(ctx, S.d, cv.width, cv.height, { cell: S.zoom * (size / 400), back: S.side === 'back', mode: S.look });
  }
  function renderPalette() {
    const box = $('#palette'); box.innerHTML = '';
    S.d.palette.forEach((c, i) => {
      const sw = document.createElement('div');
      sw.className = 'sw' + (i === S.color ? ' on' : '');
      sw.style.background = H.hex(c);
      sw.innerHTML = `<small>${i + 1}</small>`;
      sw.title = `Colour ${i + 1}: ${H.hex(c)}. Click to paint with it; double-click to change it.`;
      sw.onclick = () => { S.color = i; renderPalette(); };
      sw.ondblclick = () => editColor(i);
      box.appendChild(sw);
    });
    if (S.d.palette.length < 12) {
      const add = document.createElement('button'); add.className = 'add'; add.textContent = '+'; add.title = 'Add a colour';
      add.onclick = () => { const d = S.d.clone(); d.palette.push(H.hsl(rng.int(360), 0.45, 0.5)); S.color = d.palette.length - 1; setDraft(d); };
      box.appendChild(add);
    }
  }
  function editColor(i) {
    const inp = $('#colorpick');
    inp.value = H.hex(S.d.palette[i]);
    inp.oninput = () => { S.d.palette[i] = H.parseHex(inp.value); renderPalette(); drawDraft(); drawCloth(); };
    inp.onchange = () => { store.set('current', S.d.toJSON()); };
    S.undo.push(JSON.stringify(S.d));
    inp.click();
  }
  function renderAnalysis() {
    const A = H.analyse(S.d), box = $('#analysis');
    const f = x => x === Infinity ? '∞' : x;
    const lim = H.FLOAT_LIMIT[S.d.family] || H.FLOAT_LIMIT.default;
    const cls = x => x === Infinity ? 'warn' : x > lim ? 'warn' : '';
    const warp = Math.round(A.warpShare * 100);
    box.innerHTML = `<h3>Analysis</h3>
      <div style="font-size:12.5px;color:var(--ink2)">Warp ${warp}% · weft ${100 - warp}% on the face</div><div class="bar"><i style="width:${warp}%"></i></div>
      <table>
        <tr><td>Longest warp float, face / back</td><td class="${cls(Math.max(A.warpFace, A.warpBack))}">${f(A.warpFace)} / ${f(A.warpBack)}</td></tr>
        <tr><td>Longest weft float, face / back</td><td class="${cls(Math.max(A.weftFace, A.weftBack))}">${f(A.weftFace)} / ${f(A.weftBack)}</td></tr>
        <tr><td>Interlacing (firmness)</td><td>${Math.round(A.firmness * 100)}%</td></tr>
        <tr><td>Shafts used / on the loom</td><td>${A.shaftsUsed} / ${S.d.shafts}</td></tr>
        <tr><td>Treadles used / on the loom</td><td>${A.treadlesUsed} / ${S.d.treadles}${A.multi ? ' (several at once)' : ''}</td></tr>
        <tr><td>Repeat (ends × picks)</td><td>${S.d.ends} × ${S.d.picks}${A.period.ends < S.d.ends || A.period.picks < S.d.picks ? ` <span title="The draft repeats sooner than its length">(${A.period.ends} × ${A.period.picks})</span>` : ''}</td></tr>
      </table>
      ${A.loose.length ? `<div class="warn" style="margin-top:6px">${A.loose.length} thread${A.loose.length > 1 ? 's' : ''} never interlace${A.loose.length > 1 ? '' : 's'}: ${A.loose.slice(0, 3).map(l => `${l.kind} ${l.i + 1}`).join(', ')}${A.loose.length > 3 ? '…' : ''}. They would fall out of the cloth.</div>`
        : A.maxFloat > lim ? `<div class="warn" style="margin-top:6px">Floats longer than ${lim} will snag.</div>` : `<div class="okay" style="margin-top:6px">✓ Hangs together; floats are sensible.</div>`}
      <button id="a-show" class="ghost">Show the longest float</button>`;
    $('#a-show').onclick = () => {
      const kinds = [['warpFace', 'end'], ['warpBack', 'end'], ['weftFace', 'pick'], ['weftBack', 'pick']];
      const [k, kind] = kinds.sort((a, b) => A[b[0]] - A[a[0]])[0];
      S.highlight = { kind, i: A.where[k] };
      drawDraft();
      $('#draft-status').textContent = `Longest float: ${kind} ${A.where[k] + 1}, ${f(A[k])} ${kind === 'end' ? 'picks' : 'ends'} long (${k.includes('Face') ? 'face' : 'back'}).`;
    };
  }

  attachEditor($('#draft'), draftView, {
    get: () => S.d,
    before: () => { S.undo.push(JSON.stringify(S.d)); if (S.undo.length > 80) S.undo.shift(); S.redo = []; },
    changed: () => { if (S.d.family !== 'custom' && S.d.family !== 'imported') S.d.family = 'custom'; drawDraft(); drawCloth(); },
    after: () => { renderAnalysis(); store.set('current', S.d.toJSON()); $('#d-family').textContent = FAMILY_NAMES[S.d.family] || S.d.family; $('#l-shafts').value = S.d.shafts; $('#l-treadles').value = S.d.treadles; },
    replace: nd => { S.d = nd; },
    redraw: () => drawDraft(),
    color: () => S.color,
    paintCloth: () => S.edit === 'cloth',
    refuse: msg => toast(msg),
    hover: h => {
      const d = S.d, st = $('#draft-status');
      if (!h) { st.innerHTML = '&nbsp;'; return; }
      const sh = d.lift(h.pk ?? 0), lifted = []; for (let s = 0; s < d.shafts; s++) if (sh >> s & 1) lifted.push(s + 1);
      if (h.zone === 'thread') st.textContent = `End ${h.e + 1}: shaft ${d.threading[h.e] + 1 || '—'} · click to thread it on shaft ${h.s + 1}`;
      else if (h.zone === 'tie') st.textContent = `Treadle ${h.t + 1} lifts shaft${''} ${[...Array(d.shafts).keys()].filter(s => d.tieup[h.t] >> s & 1).map(s => s + 1).join(', ') || 'none'}`;
      else if (h.zone === 'tread') st.textContent = `Pick ${h.pk + 1}: lifting shafts ${lifted.join(', ') || 'none'}${d.isLiftplan() ? '' : ' · shift-click to press several treadles'}`;
      else if (h.zone === 'dd') st.textContent = `End ${h.e + 1}, pick ${h.pk + 1}: ${d.up(h.e, h.pk) ? 'warp' : 'weft'} on top${S.edit === 'cloth' ? ' · click to swap' : ''}`;
      else if (h.zone === 'warp') st.textContent = `End ${h.e + 1}: colour ${d.warpColors[h.e] + 1} · click to paint with colour ${S.color + 1}`;
      else if (h.zone === 'weft') st.textContent = `Pick ${h.pk + 1}: colour ${d.weftColors[h.pk] + 1} · click to paint with colour ${S.color + 1}`;
    },
  });

  function undo() { if (!S.undo.length) return; S.redo.push(JSON.stringify(S.d)); S.d = new H.Draft(JSON.parse(S.undo.pop())); renderStudio(); }
  function redo() { if (!S.redo.length) return; S.undo.push(JSON.stringify(S.d)); S.d = new H.Draft(JSON.parse(S.redo.pop())); renderStudio(); }
  $('#b-undo').onclick = undo; $('#b-redo').onclick = redo;

  const num = (el, lo, hi, fn) => el.addEventListener('change', () => { const v = H.clamp(Math.round(+el.value || lo), lo, hi); const d = S.d.clone(); fn(d, v); d.family = 'custom'; setDraft(d); });
  num($('#l-shafts'), 1, 24, (d, v) => d.setShafts(v));
  num($('#l-treadles'), 1, 24, (d, v) => d.setTreadles(v));
  num($('#l-ends'), 2, 200, (d, v) => d.setEnds(v));
  num($('#l-picks'), 2, 200, (d, v) => d.setPicks(v));
  $('#l-liftplan').onclick = () => {
    const d = S.d.clone();
    d.treadling = H.range(d.picks).map(p => S.d.lift(p));
    d.treadles = d.shafts; d.tieup = H.range(d.shafts).map(i => 1 << i);
    setDraft(d); toast('Each treadle now lifts one shaft. Click several in a row.');
  };
  $('#d-name').addEventListener('input', () => { S.d.name = $('#d-name').value; store.set('current', S.d.toJSON()); });
  function surprise() {
    const R = H.randomRecipe(rng, $('#d-newfam').value || undefined);
    setDraft(H.buildRecipe(R));
  }
  $('#d-surprise').onclick = surprise;
  $$('#seg-edit button').forEach(b => b.onclick = () => { S.edit = b.dataset.edit; $$('#seg-edit button').forEach(x => x.classList.toggle('on', x === b)); toast(S.edit === 'cloth' ? 'Click the drawdown to swap over and under; the draft follows.' : 'Click the threading, tie-up and treadling.'); });
  $$('#seg-ddmode button').forEach(b => b.onclick = () => { S.ddmode = b.dataset.dd; $$('#seg-ddmode button').forEach(x => x.classList.toggle('on', x === b)); drawDraft(); });
  $$('#seg-side button').forEach(b => b.onclick = () => { S.side = b.dataset.side; $$('#seg-side button').forEach(x => x.classList.toggle('on', x === b)); drawCloth(); });
  $$('#seg-look button').forEach(b => b.onclick = () => { S.look = b.dataset.look; $$('#seg-look button').forEach(x => x.classList.toggle('on', x === b)); drawCloth(); });
  $('#c-zoom').oninput = () => { S.zoom = +$('#c-zoom').value; drawCloth(); };

  // colour plans
  $$('#plans button').forEach(b => b.onclick = () => {
    const d = S.d.clone(), k = b.dataset.plan;
    const a = 0, c = Math.min(1, d.palette.length - 1), cur = S.color;
    const both = (scheme) => { d.warpColors = H.colorSeq(scheme, d.ends); d.weftColors = H.colorSeq(scheme, d.picks); };
    const fit = (period) => { if (d.ends % period) d.setEnds(Math.min(200, d.ends * period / H.gcd(d.ends, period))); if (d.picks % period) d.setPicks(Math.min(200, d.picks * period / H.gcd(d.picks, period))); };
    if (k === 'solid') { d.warpColors = d.warpColors.map(() => a); d.weftColors = d.weftColors.map(() => cur === a ? c : cur); }
    else if (k === 'alt1') { fit(2); both({ kind: 'alt', a, b: c, k: 1 }); }
    else if (k === 'alt2') { fit(4); both({ kind: 'alt', a, b: c, k: 2 }); }
    else if (k === 'alt4') { fit(8); both({ kind: 'alt', a, b: c, k: 4 }); }
    else if (k === 'logcabin') { fit(8); both({ kind: 'logcabin', a, b: c, block: 4 }); }
    else if (k === 'stripes') {
      const n = d.palette.length, half = []; for (let i = 0; i < rng.range(2, 4); i++) half.push({ c: rng.int(n), w: rng.range(1, 5) });
      const sch = { kind: 'stripes', stripes: half.concat(half.slice(0, -1).reverse()) };
      const per = sch.stripes.reduce((s, x) => s + x.w, 0); fit(per); both(sch);
    }
    else if (k === 'swap') { const w = d.warpColors.slice(), f = d.weftColors.slice(); d.warpColors = H.range(d.ends).map(i => f[i % f.length]); d.weftColors = H.range(d.picks).map(i => w[i % w.length]); }
    else if (k === 'newpal') { const PP = H.PALETTES[rng.int(H.PALETTES.length)], P = PP.make(rng); d.palette = H.range(Math.max(d.palette.length, 2)).map(i => P[i % P.length]); toast('Palette: ' + PP.name); }
    setDraft(d);
  });

  // transforms
  $('#t-tromp').onclick = () => {
    const d = S.d.clone();
    if (d.treadles < d.shafts) d.setTreadles(d.shafts);
    // treadle t = the treadle that lifts what the threading's shaft would call for: use treadle index = shaft index
    d.treadling = d.threading.map(s => s >= 0 ? 1 << Math.min(s, d.treadles - 1) : 0);
    d.weftColors = d.warpColors.slice(); d.weftScale = d.treadling.map(() => 1);
    d.family = 'custom'; setDraft(d); toast('Treadled as drawn in.');
  };
  $('#t-mirror').onclick = () => {
    const d = S.d.clone(); const t = d.threading, c = d.warpColors;
    if (t.length > 100) return toast('Too long to mirror.');
    d.threading = t.concat(t.slice(1, -1).reverse()); d.warpColors = c.concat(c.slice(1, -1).reverse());
    d.family = 'custom'; setDraft(d);
  };
  $('#t-turn').onclick = () => {
    const d = S.d, E = d.ends, P = d.picks, dd = d.drawdown(), t = new Uint8Array(E * P);
    for (let p = 0; p < P; p++) for (let e = 0; e < E; e++) t[e * P + p] = 1 - dd[p * E + e]; // warp<->weft swap also swaps faces
    const nd = H.fromDrawdown(t, P, E);
    if (nd.shafts > 24) return toast('Turned, this would need more than 24 shafts.');
    nd.palette = d.palette.map(c => c.slice()); nd.warpColors = d.weftColors.slice(); nd.weftColors = d.warpColors.slice(); nd.weftScale = nd.treadling.map(() => 1);
    nd.name = d.name + ' (turned)'; nd.family = 'custom'; setDraft(nd);
  };
  $('#t-back').onclick = () => {
    const d = H.otherSide(S.d);
    if (d.shafts > 24 || d.treadles > 24) return toast('The back would need more than 24 shafts or treadles.');
    d.name = S.d.name.endsWith(' (back)') ? S.d.name.slice(0, -7) : S.d.name + ' (back)';
    setDraft(d); toast('The draft for the back of the cloth.');
  };
  $('#t-tidy').onclick = () => setDraft(H.tidy(S.d));
  $('#t-min').onclick = () => {
    const nd = H.fromDrawdown(S.d.drawdown(), S.d.ends, S.d.picks, S.d);
    nd.family = S.d.family; nd.name = S.d.name;
    toast(`${nd.shafts} shaft${nd.shafts > 1 ? 's' : ''} and ${nd.treadles} treadle${nd.treadles > 1 ? 's' : ''} are enough.`);
    setDraft(nd);
  };

  // save, share
  function renderMine() {
    const box = $('#mine'), list = store.get('mine', []);
    box.innerHTML = list.length ? '' : '<div class="empty">Designs you keep appear here.</div>';
    list.forEach((it, i) => {
      let d; try { d = H.decodeDraft(it.code); } catch (e) { return; }
      const el = document.createElement('div'); el.className = 'it';
      const cv = H.swatch(d, 152, 112, 5); el.appendChild(cv);
      el.insertAdjacentHTML('beforeend', `<span>${H.ESC(d.name)}</span><button class="del" title="Remove">×</button>`);
      el.onclick = ev => { if (ev.target.classList.contains('del')) { list.splice(i, 1); store.set('mine', list); renderMine(); return; } showTab('studio'); setDraft(d); };
      box.appendChild(el);
    });
  }
  $('#s-save').onclick = () => { const list = store.get('mine', []); list.unshift({ code: H.encodeDraft(S.d), t: Date.now() }); store.set('mine', list.slice(0, 60)); renderMine(); toast('Kept.'); };
  $('#s-link').onclick = () => {
    const url = location.href.split('#')[0] + '#d=' + H.encodeDraft(S.d);
    history.replaceState(null, '', url);
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast('Link copied.'), () => toast('The link is in the address bar.'));
  };
  const download = (name, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); };
  const fileName = (ext) => (S.d.name || 'draft').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + ext;
  $('#s-wif').onclick = () => download(fileName('.wif'), new Blob([H.toWIF(S.d)], { type: 'text/plain' }));
  $('#s-png').onclick = () => { const cv = document.createElement('canvas'); cv.width = 1200; cv.height = 900; H.renderCloth(cv.getContext('2d'), S.d, 1200, 900, { cell: S.zoom * 1.5, back: S.side === 'back', mode: S.look }); cv.toBlob(b => download(fileName('.png'), b)); };
  $('#s-open').onchange = ev => {
    const f = ev.target.files[0]; if (!f) return;
    f.text().then(txt => { try { const d = H.fromWIF(txt); setDraft(d); toast(`Opened ${d.name}: ${d.shafts} shafts, ${d.ends} ends × ${d.picks} picks.`); } catch (e) { toast(e.message); } });
    ev.target.value = '';
  };

  // =====================================================================
  // PATTERN GARDEN
  // =====================================================================
  const Gd = { items: [], gen: 1, fav: new Set() };
  function seedGarden() { const fam = $('#g-fam').value || undefined; Gd.items = H.range(12).map(() => H.randomRecipe(rng, fam)); Gd.gen = 1; Gd.fav.clear(); renderGarden(); }
  function breed() {
    const parents = [...Gd.fav].map(i => Gd.items[i]);
    if (!parents.length) return;
    const kids = parents.map(p => p);              // parents survive
    while (kids.length < 12) {
      const a = rng.pick(parents), b = rng.pick(parents);
      let c = a === b || rng.chance(0.35) ? H.mutateRecipe(a, rng) : H.crossRecipes(a, b, rng);
      if (rng.chance(0.4)) c = H.mutateRecipe(c, rng, 0.5);
      c.name = rng.chance(0.5) ? a.name : H.makeName(rng, c.family === 'summerwinter' || c.family === 'twillblocks' ? 'blocks' : c.family);
      kids.push(c);
    }
    Gd.items = kids; Gd.gen++; Gd.fav = new Set(parents.map((_, i) => i));
    renderGarden();
  }
  function renderGarden() {
    const grid = $('#g-grid'); grid.innerHTML = '';
    Gd.items.forEach((R, i) => {
      const d = H.buildRecipe(R);
      const card = document.createElement('div'); card.className = 'gcard' + (Gd.fav.has(i) ? ' faved' : '');
      const cv = H.swatch(d, 480, 340, R.family === 'twillblocks' || R.family === 'summerwinter' ? 5 : R.family === 'overshot' ? 6 : 9);
      cv.title = 'Click to choose as a parent';
      card.appendChild(cv);
      const A = H.analyse(d);
      card.insertAdjacentHTML('beforeend', `<div class="meta"><div><b>${H.ESC(R.name)}</b><small>${H.ESC(SHORT_NAMES[R.family] || R.family)} · ${d.shafts} shafts · floats ≤ ${A.maxFloat}</small></div><button class="open" title="Open in the studio">Open</button><button class="fav" title="Choose as a parent">♥</button></div>`);
      const toggle = () => { Gd.fav.has(i) ? Gd.fav.delete(i) : Gd.fav.add(i); card.classList.toggle('faved', Gd.fav.has(i)); syncG(); };
      cv.onclick = toggle; card.querySelector('.fav').onclick = toggle;
      card.querySelector('.open').onclick = () => { showTab('studio'); setDraft(H.buildRecipe(R)); };
      grid.appendChild(card);
    });
    syncG();
  }
  function syncG() { $('#g-breed').disabled = !Gd.fav.size; $('#g-breed').textContent = Gd.fav.size ? `Breed from ${Gd.fav.size} favourite${Gd.fav.size > 1 ? 's' : ''}` : 'Pick favourites to breed'; $('#g-gen').textContent = `Generation ${Gd.gen}`; }
  $('#g-new').onclick = seedGarden;
  $('#g-fam').onchange = seedGarden;
  $('#g-breed').onclick = breed;

  // =====================================================================
  // LOOM
  // =====================================================================
  const loom = new H.Loom($('#loomcv'), txt => { $('#loom-info').textContent = txt; });
  let loomFor = null;
  function loadLoom() {
    if (loomFor !== S.d) { loom.load(S.d.clone(), Math.min(S.d.picks, 30)); loomFor = S.d; }
    $('#loom-name').textContent = `Weaving “${S.d.name}” from the studio: ${S.d.shafts} shafts, ${S.d.treadles} treadles, ${S.d.ends} ends in the repeat. Change the design in the studio and come back to weave it.`;
    loom.speed = +$('#lm-speed').value;
    loom.draw();
  }
  $('#lm-play').onclick = () => { loom.play(!loom.playing); $('#lm-play').textContent = loom.playing ? '❚❚ Pause' : '▶ Weave'; };
  $('#lm-step').onclick = () => { loom.stop(); $('#lm-play').textContent = '▶ Weave'; loom.step(); };
  $('#lm-reset').onclick = () => { loom.load(S.d.clone()); };
  $('#lm-speed').oninput = () => { loom.speed = +$('#lm-speed').value; };
  $('#lm-sound').onchange = () => { loom.sound = $('#lm-sound').checked; };

  // =====================================================================
  // PUZZLES
  // =====================================================================
  const PZ = { list: H.makePuzzles(), i: 0, target: null, d: null, done: store.get('solved', []), undo: [], seed: 1, rand: null, randomSolved: store.get('randomSolved', 0) };
  const pView = new H.DraftView($('#p-draft'), { tile: false, maxCell: 24 });
  function renderPList() {
    const box = $('#p-list'); box.innerHTML = '';
    PZ.list.forEach((p, i) => {
      const b = document.createElement('button');
      b.className = (i === PZ.i ? 'on ' : '') + (PZ.done.includes(i) ? 'done' : '');
      b.innerHTML = `<i>${PZ.done.includes(i) ? '✓' : i + 1}</i>${H.ESC(p.title)}<small>${p.shafts}s</small>`;
      b.onclick = () => openPuzzle(i);
      box.appendChild(b);
    });
    const r = document.createElement('button');
    r.className = PZ.i === -1 ? 'on' : '';
    r.innerHTML = `<i>∞</i>A random one<small>${PZ.randomSolved} solved</small>`;
    r.title = 'A new puzzle from the pattern garden';
    r.onclick = () => { PZ.seed = rng.int(1e9); openPuzzle(-1); };
    box.appendChild(r);
  }
  function cur() { return PZ.i === -1 ? PZ.rand : PZ.list[PZ.i]; }
  function openPuzzle(i) {
    PZ.i = i;
    if (i === -1) { if (!PZ.rand || PZ.rand.seed !== PZ.seed) { PZ.rand = H.randomPuzzle(PZ.seed); PZ.rand.seed = PZ.seed; } }
    const p = cur();
    PZ.target = p.build();
    const saved = i === -1 ? null : store.get('puz:' + i, null);
    PZ.d = saved ? new H.Draft(saved) : H.puzzleStart(p, PZ.target);
    if (PZ.d.ends !== PZ.target.ends || PZ.d.picks !== PZ.target.picks) PZ.d = H.puzzleStart(p, PZ.target);
    PZ.won = false;
    $('#p-title').textContent = i === -1 ? `Random: ${p.title}` : `${i + 1}. ${p.title}`;
    $('#p-text').textContent = p.text + (p.given.length ? ` Given: ${p.given.join(' and ').replace('tieup', 'tie-up')}.` : '');
    renderPList(); renderPuzzle();
    if (i >= 0) store.set('puzzle', i);
  }
  function renderPuzzle() {
    const p = cur();
    const score = H.matchScore(PZ.d, PZ.target), win = score === 1;
    $('#p-score').textContent = Math.floor(score * 100) + '%';
    $('#p-score').classList.toggle('win', win);
    const tc = $('#p-target'), yc = $('#p-yours');
    H.renderCloth(tc.getContext('2d'), PZ.target, tc.width, tc.height, { cell: 10 });
    H.renderCloth(yc.getContext('2d'), PZ.d, yc.width, yc.height, { cell: 10 });
    pView.mode = 'color';
    pView.draw(PZ.d, Math.max(420, $('#puzzles .pmain').clientWidth - 18));
    if ($('#p-diff').checked) {
      const ctx = pView.ctx, L = pView.L, a = PZ.d.drawdown(), b = PZ.target.drawdown(), E = PZ.d.ends, P = PZ.d.picks;
      ctx.strokeStyle = '#d0302a'; ctx.lineWidth = 2;
      for (let q = 0; q < L.visPicks; q++) for (let e = 0; e < L.visEnds; e++) if (a[(q % P) * E + e % E] !== b[(q % P) * E + e % E]) ctx.strokeRect(L.ox + e * L.c + 1.5, L.ddY + q * L.c + 1.5, L.c - 3, L.c - 3);
    }
    if (win && PZ.i >= 0 && !PZ.done.includes(PZ.i)) { PZ.done.push(PZ.i); store.set('solved', PZ.done); renderPList(); }
    if (win && PZ.i === -1 && !PZ.won) { PZ.won = true; PZ.randomSolved++; store.set('randomSolved', PZ.randomSolved); renderPList(); }
    $('#p-status').innerHTML = win ? `<b style="color:#3a7d44">Woven. ${PZ.i === -1 ? 'Another? →' : PZ.i + 1 < PZ.list.length ? 'On to the next one →' : 'That was the last puzzle. Try a random one →'}</b>` : `Your loom: ${p.shafts} shafts, ${p.treadles} treadles.${PZ.d.isLiftplan() ? ' Each treadle lifts one shaft; press several in one pick.' : ' Shift-click to press two treadles in one pick.'}`;
    if (PZ.i >= 0) store.set('puz:' + PZ.i, PZ.d.toJSON());
  }
  attachEditor($('#p-draft'), pView, {
    get: () => PZ.d,
    locked: () => cur().given,
    before: () => { PZ.undo.push(JSON.stringify(PZ.d)); },
    changed: () => renderPuzzle(),
    redraw: () => { pView.draw(PZ.d, Math.max(420, $('#puzzles .pmain').clientWidth - 18)); },
    refuse: msg => toast(msg),
    replace: () => {},
  });
  $('#p-status').addEventListener('click', () => {
    if (H.matchScore(PZ.d, PZ.target) !== 1) return;
    if (PZ.i === -1 || PZ.i + 1 >= PZ.list.length) { PZ.seed = rng.int(1e9); openPuzzle(-1); } else openPuzzle(PZ.i + 1);
  });
  $('#p-diff').onchange = renderPuzzle;
  $('#p-reset').onclick = () => { PZ.d = H.puzzleStart(cur(), PZ.target); renderPuzzle(); };
  $('#p-reveal').onclick = () => {
    if (!confirm('Fill in the answer?')) return;
    const p = cur(), d = H.puzzleStart(p, PZ.target);
    d.threading = PZ.target.threading.slice(); d.tieup = PZ.target.tieup.slice(); while (d.tieup.length < p.treadles) d.tieup.push(0); d.treadling = PZ.target.treadling.slice();
    PZ.d = d; renderPuzzle();
  };

  // =====================================================================
  // tabs, keys, start
  // =====================================================================
  function showTab(t) {
    $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    $$('.tab').forEach(s => s.classList.toggle('on', s.id === t));
    if (t !== 'loom') { loom.stop(); $('#lm-play').textContent = '▶ Weave'; }
    if (t === 'studio') renderStudio();
    if (t === 'gallery' && !Gd.items.length) seedGarden();
    if (t === 'loom') loadLoom();
    if (t === 'puzzles') openPuzzle(PZ.i);
    store.set('tab', t);
  }
  $$('#tabs button').forEach(b => b.onclick = () => showTab(b.dataset.tab));
  document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' && e.target.type !== 'range' && e.target.type !== 'checkbox' || e.target.tagName === 'SELECT') return;
    const tab = store.get('tab', 'studio');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (tab === 'puzzles') { if (PZ.undo.length) { PZ.d = new H.Draft(JSON.parse(PZ.undo.pop())); renderPuzzle(); } } else e.shiftKey ? redo() : undo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
    else if (e.key === 'r' && tab === 'studio' && !e.ctrlKey && !e.metaKey) surprise();
    else if (e.key === ' ' && tab === 'loom') { e.preventDefault(); $('#lm-play').click(); }
  });
  let rz = 0;
  window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { const t = store.get('tab', 'studio'); if (t === 'studio') drawDraft(); if (t === 'puzzles') renderPuzzle(); if (t === 'loom') loom.draw(); }, 120); });

  // start: a shared link, the last design, or something new
  let start = null;
  const m = /#d=(.+)$/.exec(location.hash);
  if (m) { try { start = H.decodeDraft(m[1]); } catch (e) { toast('That link does not hold a draft.'); } }
  if (!start) { const cur = store.get('current', null); if (cur) try { start = new H.Draft(cur); } catch (e) { start = null; } }
  if (!start) start = H.buildRecipe(H.randomRecipe(rng, 'overshot'));
  S.d = start;
  PZ.i = H.clamp(store.get('puzzle', 0), 0, PZ.list.length - 1);
  renderMine();
  showTab(m ? 'studio' : store.get('tab', 'studio'));
  window.HEDDLE = { S, PZ, Gd, loom, showTab, setDraft, draftView, pView };
})();
