/* The page: laws, table, element card, universe summary. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), T = OE;
  const KIND = { giver: ['Gives electrons away', '#e58f5a'], inner: ['Filling an inner shell', '#8f86b8'], middle: ['Shares evenly', '#7fc48a'], taker: ['Takes electrons', '#58b4d8'], inert: ['Inert', '#d9cfe6'] };
  const RANGES = [0, 20, 12, 8, 6, 4, 3, 2];
  const U = { laws: null, els: [], eyes: 1, preset: null, ended: false, busy: false, sel: 1, colour: 'glow', local: false, measured: true, pick: null };
  window.OEState = U;

  // ---------- worker ----------
  let worker = null, jobs = new Map(), nextId = 1;
  function boot() {
    const url = URL.createObjectURL(new Blob(['(' + OtherElementsEngine + ')()'], { type: 'text/javascript' }));
    const w = new Worker(url);
    w.onmessage = e => { const j = jobs.get(e.data.id); if (j) j(e.data); };
    return w;
  }
  /** Solve a table element by element. on(el, eyes) for each; done(info) at the end. Returns a cancel function. */
  function solve(laws, max, on, done) {
    const w = boot(), id = nextId++;                         // its own worker, so cancelling is immediate
    jobs.set(id, m => { if (m.cmd === 'element') on(m.el, m.eyes); else { jobs.delete(id); w.terminate(); done(m); } });
    w.postMessage({ cmd: 'table', id, laws, max });
    return () => { jobs.delete(id); w.terminate(); };
  }
  function portrait(laws, Z, occ, cb) { worker = worker || boot(); const id = nextId++; jobs.set(id, m => { jobs.delete(id); cb(m.data); }); worker.postMessage({ cmd: 'portrait', id, laws, Z, occ }); }

  // ---------- derived data ----------
  let D = null;                                               // layout, chemistry, names
  function derive(els, laws, eyes) { const lay = T.layout(els, laws), chem = T.chemistry(els, laws, lay); return { lay, chem, names: T.names(els, laws, chem, eyes) }; }
  const same = (a, b) => a.D === b.D && a.g === b.g && Math.abs(a.p - b.p) < 1e-6 && Math.abs(a.kappa - b.kappa) < 1e-6 && (a.range || 0) === (b.range || 0);
  const nm = Z => D.names.get(Z);
  const scale = () => U.local ? U.eyes : 1;

  let cancel = null, wait = null, shownRows = '';
  function load(laws, animate) {
    if (cancel) { cancel(); cancel = null; }
    clearTimeout(wait);
    U.laws = laws; U.busy = false;
    const p = OE_PRESETS.find(q => same(q.laws, laws));
    U.preset = p || null; U.pick = null;
    if (p) { U.els = p.els; U.eyes = p.eyes; U.ended = p.ended; eyesDefault(); U.sel = Math.min(U.sel, U.els.length); refresh(); }
    else { U.els = []; U.ended = false; U.sel = 1; laywait(); wait = setTimeout(() => run(60), animate ? 350 : 0); }
    controls(); history.replaceState(null, '', '#' + code(laws));
  }
  function laywait() { $('grid').innerHTML = ''; $('progress').textContent = 'Solving hydrogen'; $('facts').innerHTML = $('rules').innerHTML = $('chart').innerHTML = $('shells').innerHTML = ''; $('more').hidden = true; }
  function eyesDefault() { const v = U.els.filter(e => T.glow(e)).length, l = U.els.filter(e => T.glow(e, U.eyes)).length; U.local = v < 0.3 * U.els.length && l > v; }
  function run(max) {
    U.busy = true; U.els = []; let last = 0;
    cancel = solve(U.laws, max, (el, eyes) => {
      U.els.push(el); U.eyes = eyes;
      const now = performance.now();
      if (U.els.length < 4 || now - last > 160) { last = now; if (U.els.length < 12) eyesDefault(); refresh(true); }
      $('progress').textContent = `Solved ${U.els.length} of ${max}`;
    }, m => {
      cancel = null; U.busy = false; U.ended = !!m.dead; eyesDefault();
      if (!U.els.length) { $('progress').textContent = 'Even hydrogen cannot hold together here.'; return; }
      refresh();
    });
  }

  // ---------- controls ----------
  function controls() {
    const w = U.laws;
    for (const [k, vals] of [['D', [2, 3, 4, 5]], ['g', [1, 2, 3, 4]]]) $('law-' + k).innerHTML = vals.map(v => `<button data-v="${v}" class="${w[k] === v ? 'on' : ''}" aria-pressed="${w[k] === v}">${v}</button>`).join('');
    $('law-p').value = w.p; $('law-kappa').value = w.kappa; $('law-range').value = Math.max(0, RANGES.indexOf(w.range || 0));
    $('out-p').innerHTML = `1/r<sup>${+(w.p + 1).toFixed(2)}</sup>`; $('out-kappa').textContent = Math.round(w.kappa * 100) + '%'; $('out-range').textContent = w.range ? w.range + ' atom-widths' : 'endless';
    $('presets').innerHTML = OE_PRESETS.map(p => `<button data-id="${p.id}" class="${U.preset === p ? 'on' : ''}">${p.name}</button>`).join('') + '<button data-id="random">Surprise me</button>';
  }
  function change(k, v) { const w = { ...U.laws, [k]: v }; if (!w.range) delete w.range; load(w, true); }
  for (const k of ['D', 'g']) $('law-' + k).onclick = e => { const b = e.target.closest('button'); if (b) change(k, +b.dataset.v); };
  $('law-p').oninput = e => change('p', +(+e.target.value).toFixed(2));
  $('law-kappa').oninput = e => change('kappa', +(+e.target.value).toFixed(1));
  $('law-range').oninput = e => change('range', RANGES[+e.target.value]);
  $('presets').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.id === 'random') {
      const r = a => a[Math.floor(Math.random() * a.length)]; let w;
      do w = { D: r([2, 3, 3, 4, 4, 5]), g: r([1, 2, 3, 4]), p: r([0.7, 0.8, 0.9, 1, 1, 1.1, 1.2]), kappa: r([1, 1, 1, 0.8, 0.6, 0.3]) }; while (OE_PRESETS.some(p => same(p.laws, w)));
      load(w);
    } else load(OE_PRESETS.find(p => p.id === b.dataset.id).laws);
  };
  const code = w => [w.D, w.g, w.p, w.kappa, w.range || 0].join('_');
  function decode(h) { const a = h.replace('#', '').split('_').map(Number); if (a.length !== 5 || a.some(v => !isFinite(v))) return null; const w = { D: a[0], g: a[1], p: a[2], kappa: a[3] }; if (a[4]) w.range = a[4]; return [2, 3, 4, 5].includes(w.D) && [1, 2, 3, 4].includes(w.g) && w.p >= 0.6 && w.p <= 1.3 && w.kappa >= 0 && w.kappa <= 1 && RANGES.includes(a[4]) ? w : null; }
  $('copy').onclick = () => { const b = $('copy'), done = t => { b.textContent = t; setTimeout(() => { b.textContent = 'Copy link'; }, 1600); }; (navigator.clipboard ? navigator.clipboard.writeText(location.href) : Promise.reject()).then(() => done('Copied'), () => done('Copy it from the address bar')); };
  $('more').onclick = () => { const n = Math.min(118, U.els.length + 30); run(n); };
  $('colour').onclick = e => { const b = e.target.closest('button'); if (!b) return; U.colour = b.dataset.c; for (const q of $('colour').children) q.classList.toggle('on', q === b); refresh(); };
  $('eyes').onclick = () => { U.local = !U.local; refresh(); };
  $('measured').onclick = () => { U.measured = !U.measured; refresh(); };

  // ---------- colours ----------
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const RAMP = [[52, 40, 92], [140, 62, 120], [226, 116, 88], [250, 214, 130]];
  const ramp = t => { const q = Math.max(0, Math.min(0.9999, t)) * 3, i = Math.floor(q); return mix(RAMP[i], RAMP[i + 1], q - i); };
  let spanI, spanR;
  function colourOf(e) {
    if (U.colour === 'glow') return T.glow(e, scale()) || [58, 52, 68];
    if (U.colour === 'kind') { const h = KIND[D.chem.get(e.Z).kind][1]; return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); }
    if (U.colour === 'block') return Draw.LC[T.LS[D.lay.place.get(e.Z).block]];
    const [v, s] = U.colour === 'ion' ? [e.I, spanI] : [e.R, spanR];
    return ramp((Math.log(v) - s[0]) / (s[1] - s[0] || 1));
  }
  function legend() {
    const sw = (c, t) => `<span><i style="background:${c}"></i>${t}</span>`;
    let h = '';
    if (U.colour === 'glow') h = sw('#3a3444', 'no visible light');
    if (U.colour === 'kind') h = Object.values(KIND).map(k => sw(k[1], k[0])).join('');
    if (U.colour === 'block') h = D.lay.blocks.map(l => sw(Draw.css(Draw.LC[T.LS[l]]), `${T.LS[l]} (holds ${U.laws.g * T.degeneracy(U.laws.D, l)})`)).join('');
    if (U.colour === 'ion' || U.colour === 'size') h = `${U.colour === 'ion' ? 'loose' : 'small'} <i class="ramp" style="margin:0 6px;background:linear-gradient(90deg,${RAMP.map(Draw.css).join(',')})"></i> ${U.colour === 'ion' ? 'tight' : 'large'}`;
    $('legend').innerHTML = h;
    $('eyes').hidden = U.colour !== 'glow' || Math.abs(U.eyes - 1) < 0.02;
    $('eyes').textContent = U.local ? 'Seen with local eyes' : 'Seen with our eyes'; $('eyes').classList.toggle('on', U.local);
  }

  // ---------- table ----------
  let had = 0;
  function refresh(partial) {
    if (!U.els.length) return;
    D = derive(U.els, U.laws, U.eyes);
    const li = U.els.map(e => Math.log(e.I)), lr = U.els.map(e => Math.log(e.R));
    spanI = [Math.min(...li), Math.max(...li)]; spanR = [Math.min(...lr), Math.max(...lr)];
    const avail = document.querySelector('.scroller').clientWidth - 6, t = Math.max(24, Math.min(58, Math.floor(avail / D.lay.cols) - 3)), g = $('grid');
    g.style.gridTemplateColumns = `repeat(${D.lay.cols}, ${t}px)`; g.style.gridAutoRows = t + 'px'; g.style.setProperty('--t', t + 'px');
    g.innerHTML = U.els.map(e => {
      const p = D.lay.place.get(e.Z), c = colourOf(e), lit = U.colour !== 'glow' || T.glow(e, scale()), n = nm(e.Z);
      const bg = U.colour === 'glow' ? (lit ? `radial-gradient(circle at 50% 105%, rgba(${c},.95), rgba(${c},.38) 55%, rgba(${c},.12))` : '#1f1b27') : `rgba(${c},.88)`;
      const dark = U.colour !== 'glow' && (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) > 118;
      return `<button class="el${t < 31 ? ' tiny' : ''}${e.Z === U.sel ? ' sel' : ''}${partial && e.Z > had ? ' new' : ''}" data-z="${e.Z}" style="grid-row:${p.row + 1};grid-column:${p.col + 1};background:${bg};color:${dark ? '#17131d' : lit ? '#fff' : '#a79db3'}" aria-label="${e.Z} ${n.name}"><small>${e.Z}</small><b>${n.sym}</b></button>`;
    }).join('');
    had = partial ? U.els.length : 0;
    legend();
    const rows = D.lay.rows.map(r => r.els.length);
    $('blurb').textContent = U.preset ? U.preset.blurb : `An uncharted universe. Its rows run ${rows.join(', ')}${U.busy ? ' so far' : ''}.`;
    if (!partial) $('progress').textContent = U.ended ? `The table ends at ${U.els.length}: element ${U.els.length + 1} cannot hold its last electron` : '';
    $('more').hidden = U.busy || U.ended || U.els.length >= 118 || !!U.preset;
    chart(); if (!partial || U.els.length < 14) card(!partial || U.els.length === 1); rules();
  }
  $('grid').onclick = e => { const b = e.target.closest('.el'); if (b) select(+b.dataset.z); };
  $('grid').onkeydown = e => {
    const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key]; if (!d) return; e.preventDefault();
    const p = D.lay.place.get(U.sel); let Z = 0;
    if (d[1]) Z = U.sel + d[1]; else for (const [z, q] of D.lay.place) if (q.col === p.col && q.row === p.row + d[0]) Z = z;
    if (Z >= 1 && Z <= U.els.length) { select(Z); document.querySelector('.el.sel').focus(); }
  };
  function select(Z) { U.sel = Z; U.pick = null; for (const b of $('grid').children) b.classList.toggle('sel', +b.dataset.z === Z); chart(); card(true); }

  // ---------- element card ----------
  const html = parts => parts.map(([e, n]) => nm(e.Z).sym + (n > 1 ? `<sub>${n}</sub>` : '')).join('');
  const role = (kind, rowMin) => U.els.find(e => { const c = D.chem.get(e.Z), p = D.lay.place.get(e.Z); return p.row >= rowMin && kind(c); });
  function card(draw) {
    const e = U.els[Math.min(U.sel, U.els.length) - 1], n = nm(e.Z), c = D.chem.get(e.Z), rgb = T.glow(e, scale()), home = T.isHome(U.laws), H = U.els[0];
    const ev = v => { v *= T.EV; return v >= 100 ? v.toFixed(0) : v.toFixed(2); };
    const list = [], giver = role(q => q.kind === 'giver' && q.v === 1, 1), taker = role(q => q.kind === 'taker' && q.h === 1, 1), two = role(q => q.kind === 'taker' && q.h === 2, 1);
    const add = (f, t) => { if (f) list.push(`<li><b>${html(f)}</b>${t}</li>`); };
    if (c.kind === 'giver' || c.kind === 'middle') { if (taker) add(T.formula(e, c, taker, D.chem.get(taker.Z)), 'with ' + nm(taker.Z).name.toLowerCase()); if (two) add(T.formula(e, c, two, D.chem.get(two.Z)), 'with ' + nm(two.Z).name.toLowerCase()); }
    if ((c.kind === 'taker' || c.kind === 'middle') && e.Z > 1 && c.h) { const hc = { v: 1, h: 1, kind: 'giver' }; if (D.chem.get(1).kind !== 'inert') add(T.formula(H, hc, e, c), 'with hydrogen'); if (giver && c.kind === 'taker') add(T.formula(giver, D.chem.get(giver.Z), e, c), 'with ' + nm(giver.Z).name.toLowerCase()); }
    const chem = c.kind === 'inert' ? 'A shell has just closed. It has nothing to give and no room to take, so it forms no ordinary compounds.' : c.kind === 'inner' ? 'It is filling a shell below its surface, so it resembles its neighbours and can give up different numbers of electrons.' : '';
    const lead = rgb ? `rgba(${rgb},.55)` : '#241f2e';
    $('facts').innerHTML = `<div class="head"><div class="big" style="background:radial-gradient(circle at 50% 110%, ${lead}, #1b1722 80%)"><small>${e.Z}</small>${n.sym}</div><div><h2>${n.name}</h2><p class="why">${n.why || KIND[c.kind][0] + '.'}</p></div></div>
      <dl><dt>Character</dt><dd>${KIND[c.kind][0]}${c.kind === 'inert' || c.kind === 'inner' ? '' : `: ${c.v} in the outer shell, room for ${c.h} more`}</dd>
      <dt>To take one electron</dt><dd>${ev(e.I)} eV${home && T.MEASURED[e.Z - 1] ? ` (measured: ${T.MEASURED[e.Z - 1].toFixed(2)})` : ''}, from the ${e.from} shell</dd>
      <dt>Size</dt><dd>${(e.R / U.els[0].R).toFixed(2)} times hydrogen (${Math.round(e.R * 52.92)} pm to the outer electron, on average)</dd></dl>
      <h3>Light it gives off${rgb ? '' : ': none we can see'}</h3>${Draw.spectrum(e, scale())}
      ${chem || list.length ? `<h3 style="margin-top:12px">Compounds</h3>` : ''}${chem ? `<p style="margin:0;color:var(--ink2)">${chem}</p>` : ''}<ul class="compounds">${list.join('')}</ul>`;
    $('shells').innerHTML = `<button data-k="" class="${U.pick ? '' : 'on'}" style="--c:#eee7da">Whole atom</button>` + e.occ.map(([k, q, E]) => `<button data-k="${k}" class="${U.pick === k ? 'on' : ''}" style="--c:${Draw.css(Draw.LC[k.slice(-1)])}" title="${ev(-E)} eV down">${k}<sup>${q}</sup></button>`).join('');
    if (draw) paint();
  }
  $('shells').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; U.pick = b.dataset.k || null; for (const q of $('shells').children) q.classList.toggle('on', q === b); paint(); };
  let pcache = { key: '' };
  function paint() {
    const e = U.els[Math.min(U.sel, U.els.length) - 1], laws = U.laws, key = code(laws) + '/' + e.Z;
    const show = () => {
      const P = pcache.P, r = Draw.atom($('atom'), P, laws.D, U.pick), pm = Math.round(r * 52.92 * 2), l = U.pick && T.LS.indexOf(U.pick.slice(-1));
      const d = U.pick && T.degeneracy(laws.D, l);
      $('atomcap').textContent = U.pick ? `One ${U.pick} orbital, ${d === 1 ? 'the only one there is' : `one of ${d}`}${laws.D > 3 ? `, sliced out of its ${laws.D} dimensions` : ''}. Gold and blue are opposite signs of the wave. ${pm} pm across.` : `Every shell at once, ${pm} pm across. The middle is magnified so the inner shells show.`;
    };
    if (pcache.key === key) return show();
    portrait(laws, e.Z, e.occ, P => { if (!P || code(U.laws) + '/' + U.sel !== key) return; pcache = { key, P }; show(); });
  }

  // ---------- what follows from the laws ----------
  function rules() {
    const w = U.laws, home = T.isHome(w), rows = D.lay.rows, link = e => `<button class="link" data-z="${e.Z}">${nm(e.Z).name}</button>`, out = [];
    out.push(['Row lengths', `<b>${rows.map((r, i) => r.els.length + (i === rows.length - 1 && !r.closed ? '…' : '')).join(', ')}</b>`]);
    const C = rows.length > 1 ? D.chem.get(rows[1].els[0].Z).C : w.g;
    if (rows.length > 1 && (rows[1].closed || rows[1].els.length > 2)) out.push([w.g === 2 && w.D === 3 && C === 8 ? 'The octet rule' : 'In place of the octet rule', `A full outer shell is <b>${C}</b> electrons.`]);
    out.push(['A flask of hydrogen', w.g === 1 ? 'Separate atoms. One electron already fills the first shell, so hydrogen is inert, and with one electron per orbital there is no sharing.' : `Molecules of <b>H<sub>${w.g}</sub></b>: a shared orbital is full with ${['', '', 'two', 'three', 'four'][w.g]} electrons, one from each atom.`]);
    const noble = U.els.filter(e => D.chem.get(e.Z).kind === 'inert');
    if (noble.length) out.push(['Inert elements', noble.slice(0, 7).map((e, i, a) => `<span class="nb">${link(e)}${i < a.length - 1 ? ',' : ''}</span>`).join(' ')]);
    const a = role(q => q.kind === 'giver' && q.v === 1, 2) || role(q => q.kind === 'giver' && q.v === 1, 1), b = role(q => q.kind === 'taker' && q.h === 1, 2) || role(q => q.kind === 'taker' && q.h === 1, 1);
    if (a && b) out.push(['Table salt', `<b>${html(T.formula(a, D.chem.get(a.Z), b, D.chem.get(b.Z)))}</b>, from ${link(a)} and ${link(b)}`]);
    const ox = role(q => q.kind === 'taker' && q.h === 2, 1);
    if (ox && w.g > 1) out.push(['Water', `<b>H<sub>2</sub>${nm(ox.Z).sym}</b>, ${home ? `from ${link(ox)}, which wants two` : `with ${link(ox)} in oxygen’s place`}`]);
    const car = role(q => q.kind === 'middle', 1);
    if (car && w.g > 1) out.push([home ? 'The backbone of life' : 'Carbon’s understudy', `${link(car)}, half full with ${D.chem.get(car.Z).v} to give and ${D.chem.get(car.Z).h} to take: the best chance for long chains, and so for anything alive`]);
    const big = U.els.reduce((x, e) => e.R > x.R ? e : x), tight = U.els.reduce((x, e) => e.I > x.I ? e : x);
    out.push(['Biggest atom, tightest grip', `${link(big)}, ${link(tight)}`]);
    $('rules').innerHTML = '<h2>What follows</h2><dl>' + out.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('') + '</dl>';
  }
  $('rules').onclick = e => { const b = e.target.closest('.link'); if (b) { select(+b.dataset.z); document.querySelector('.el.sel').scrollIntoView({ block: 'nearest', inline: 'nearest' }); } };

  function chart() {
    const home = T.isHome(U.laws), ends = []; let z = 0; for (const r of D.lay.rows.slice(0, -1)) { z += r.els.length; ends.push(z); }
    const on = home && U.measured, w = Math.max(360, Math.min(1180, $('chart').clientWidth || 1180));
    $('chart').innerHTML = Draw.chart(U.els, { colour: e => Draw.css(colourOf(e)), name: e => nm(e.Z).name, sel: U.sel, breaks: ends, measured: on ? T.MEASURED : null, width: w });
    $('measured').hidden = !home; $('measured').classList.toggle('on', U.measured);
    let note = 'Each cliff is a closed shell; each dashed line starts a new row.';
    if (on) { const m = Math.min(U.els.length, T.MEASURED.length); let s = 0; for (let i = 0; i < m; i++) s += Math.abs(U.els[i].I * T.EV - T.MEASURED[i]); note += ` White dashes: laboratory values. Average difference ${(s / m).toFixed(2)} eV.`; }
    $('chartnote').textContent = note;
  }
  $('chart').onclick = e => { const z = e.target.dataset.z; if (z) select(+z); };

  // ---------- tabs ----------
  $('tabs').onclick = e => { const b = e.target.closest('button'); if (b) tab(b.dataset.tab); };
  function tab(id) { for (const b of $('tabs').children) b.classList.toggle('on', b.dataset.tab === id); for (const m of document.querySelectorAll('.tab')) m.classList.toggle('on', m.id === id); if (id === 'field') Field.open(); if (id === 'table') refresh(U.busy); window.scrollTo(0, 0); }
  let rs; addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => { if ($('table').classList.contains('on')) refresh(U.busy); else if (window.Field) Field.redraw(); }, 150); });
  addEventListener('hashchange', () => { const w = decode(location.hash); if (w && !same(w, U.laws)) load(w); });

  window.OEApp = { solve, derive, load, tab, code };
  load(decode(location.hash) || OE_PRESETS[0].laws);
})();
