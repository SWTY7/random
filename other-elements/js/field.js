/* Fieldwork: an unlabelled universe. Fold its elements into rows, work out its laws, then predict a missing element. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), T = OE;
  // Universes whose rows can be read off the chart. [D, g, p, elements collected]
  const WORLDS = [[3, 2, 1, 32], [3, 3, 1, 34], [3, 4, 1, 42], [4, 2, 1, 27], [4, 3, 1, 38], [4, 4, 1, 47], [5, 2, 1, 31], [5, 3, 1, 44], [2, 2, 1, 19], [5, 1, 1, 17], [4, 1, 1, 15],
    [3, 2, 0.8, 27], [3, 4, 0.8, 40], [2, 3, 0.8, 25], [2, 4, 0.8, 34], [4, 2, 0.8, 20], [2, 1, 1.2, 16], [3, 1, 1.2, 17]];
  let G = null, total = 0, played = 0, order = [], cancel = null, opened = false;
  const TILE = i => `hsl(${(i * 47) % 360} 32% 34%)`;

  function open() { if (!opened) { opened = true; next(); } }
  function next(force) {
    if (cancel) cancel();
    if (!order.length) order = WORLDS.map((w, i) => [Math.random(), i]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
    const w = WORLDS[force === undefined ? order.pop() : force], laws = { D: w[0], g: w[1], p: w[2], kappa: 1 };
    G = { laws, n: w[3], els: [], step: 0, breaks: [], tries: 0, hints: 0, ans: { D: 0, g: 0, p: 0 }, pts: [0, 0, 0], guess: 0, msg: ['', '', ''] };
    const mine = G;
    cancel = OEApp.solve(laws, w[3] + 1, el => { if (G !== mine) return; G.els.push(el); render(); }, () => { cancel = null; if (G !== mine) return; prepare(); render(); });
    render();
  }
  function prepare() {
    G.beyond = G.els.length > G.n ? G.els[G.n] : null;        // one more was solved so that the final row is judged fairly
    const d = OEApp.derive(G.els, G.laws, 1); G.d = d;
    G.ends = []; let z = 0; for (const r of d.lay.rows) { z += r.els.length; if (z < G.n) G.ends.push(z); }
    G.els = G.els.slice(0, G.n);
    // The sample that was dropped: not at a cliff, with neighbours on both sides and a relative above it.
    const ok = G.els.filter(e => { const p = d.lay.place.get(e.Z), row = d.lay.rows[p.row]; return p.row >= 1 && p.k > 0 && p.k < row.els.length - 1 && e.Z < G.n && d.chem.get(e.Z).kind !== 'inert'; });
    G.hide = ok[Math.floor(Math.random() * ok.length)].Z; G.step = 1;
    G.guess = (G.els[G.hide - 2].I + G.els[G.hide].I) / 2 * T.EV;
  }
  const lab = Z => 'X' + Z;

  function render() {
    const root = $('field'); if (!G) return;
    const ready = G.step > 0, done = G.step > 3, n = G.els.length;
    const w = Math.max(360, Math.min(1180, root.clientWidth - 90 || 1100));
    const chart = n ? Draw.chart(G.els, { min: G.n, colour: e => G.step > 1 ? famColour(e.Z) : '#d8cfe2', name: e => lab(e.Z), breaks: G.breaks, breakColour: '#f2b04a', breakDash: '6 4', hide: ready && !done ? G.hide : 0, guess: G.step === 3 ? G.guess : 0, width: w }) : '';
    root.innerHTML = `<div class="fieldtop"><div><h2>An unlabelled universe</h2><p>${ready ? `Your probe brought back ${G.n} elements, numbered by the charge of the nucleus, and measured what it costs to take one electron from each. One vial broke on the way. Work out the rest.` : `Collecting samples: ${n} of ${G.n}`}</p></div><div class="score"><b>${total}</b>points from ${played} ${played === 1 ? 'universe' : 'universes'}</div></div>
    <section class="panel step"><h3>1. Fold the strip into rows</h3><p>Click the chart after an element to end a row there, and click again to undo. Elements that behave alike should end up in columns. A closed shell is a peak followed by a cliff.</p>
      <div class="fchart" id="fchart">${chart}</div><div class="scroller"><div class="fold">${foldTiles()}</div></div>
      ${G.step === 1 ? '<div class="actions"><button class="main" id="f-fold">Check the rows</button><button id="f-undo">Clear</button></div>' : ''}${say(0)}</section>
    <section class="panel step ${G.step < 2 ? 'off' : ''}"><h3>2. Name the laws</h3><p>${G.step < 2 ? 'Rows first.' : 'The first shell holds only round orbitals, and the second adds one shape for every direction in space. Then look at hydrogen’s two upper levels, below.'}</p>
      ${G.step < 2 ? '' : `<div class="quiz"><div><label>Dimensions of space</label>${seg('D', [2, 3, 4, 5])}</div><div><label>Spin states</label>${seg('g', [1, 2, 3, 4])}</div><div><label>The force fades with distance</label>${seg('p', [0.8, 1, 1.2], ['slower than 1/r²', 'as 1/r²', 'faster than 1/r²'])}</div>${hydrogen()}</div>
      ${G.step === 2 ? `<div class="actions"><button class="main" id="f-laws" ${G.ans.D && G.ans.g && G.ans.p ? '' : 'disabled'}>Commit to these laws</button></div>` : ''}`}${say(1)}</section>
    <section class="panel step ${G.step < 3 ? 'off' : ''}"><h3>3. Predict the broken vial</h3><p>${G.step < 3 ? 'Then the element nobody has seen.' : `Element ${lab(G.hide)} was lost (the shaded gap in the chart). What would it have cost to take an electron from it? Its neighbours in the row and its relative in the column above are the best guides.`}</p>
      ${G.step < 3 ? '' : `<div class="quiz"><div style="min-width:min(420px,100%)"><label>Prediction: <b id="f-val">${G.guess.toFixed(1)} eV</b></label><input type="range" id="f-guess" min="0" max="1000" value="${toSlide(G.guess)}" ${done ? 'disabled' : ''} aria-label="Predicted cost in electronvolts"></div>${done ? '' : '<button class="main" id="f-pred">Send the prediction</button>'}</div>`}${say(2)}
      ${done ? `<div class="actions"><button class="main" id="f-next">Next universe</button><button id="f-visit">See this one’s full table</button></div>` : ''}</section>`;
    wire();
  }
  const say = i => G.msg[i] ? `<p class="verdict ${G.msg[i][0]}">${G.msg[i][1]}</p>` : '';
  const seg = (k, vals, names) => `<div class="seg" data-q="${k}">${vals.map((v, i) => `<button data-v="${v}" class="${G.ans[k] === v ? 'on' : ''}" ${G.step > 2 ? 'disabled' : ''}>${names ? names[i] : v}</button>`).join('')}</div>`;
  function famColour(Z) { const p = G.d.lay.place.get(Z); return `hsl(${(p.col * 360 / G.d.lay.cols + 20) % 360} 62% 62%)`; }

  function foldTiles() {
    let row = 1, col = 0; const rows = [[]];
    for (const e of G.els) { rows[rows.length - 1].push(e.Z); if (G.breaks.includes(e.Z)) rows.push([]); }
    if (G.step > 1) return G.els.map(e => { const p = G.d.lay.place.get(e.Z); return tile(e.Z, p.row + 1, p.col + 1); }).join('');
    // While guessing, short rows open up in the middle: one tile on the left, the rest against the right edge.
    const wide = Math.max(...rows.map(r => r.length)); let s = '';
    rows.forEach((r, i) => r.forEach((z, k) => { row = i + 1; col = k === 0 || r.length === wide || (i === rows.length - 1) ? k + 1 : wide - r.length + k + 1; s += tile(z, row, col); }));
    return s;
  }
  const tile = (z, r, c) => `<span style="grid-row:${r};grid-column:${c};background:${G.step > 1 ? famColour(z).replace('62%)', '34%)') : '#2c2637'};${z === G.hide && G.step < 4 ? 'outline:2px dashed #f2b04a;outline-offset:-3px' : ''}">${z === G.hide && G.step < 4 ? '?' : z}</span>`;

  function hydrogen() {
    const L = Object.fromEntries(G.els[0].levels.map(q => [q[0], q[1]])), s = L['2s'], p = L['2p'], lo = Math.min(s, p), hi = Math.max(s, p), tie = Math.abs(s - p) < 1e-3 * Math.abs(s);
    const Y = v => tie ? 34 : 14 + (hi - v) / (hi - lo) * 44;
    return `<div><label>Hydrogen’s second shell</label><svg width="210" height="76" viewBox="0 0 210 76" role="img" aria-label="Hydrogen 2s level ${tie ? 'equal to' : s < p ? 'below' : 'above'} 2p"><line x1="30" x2="90" y1="${Y(s)}" y2="${Y(s)}" stroke="#f4c15d" stroke-width="4"/><line x1="120" x2="180" y1="${Y(p)}" y2="${Y(p)}" stroke="#4fc3b5" stroke-width="4"/><text x="60" y="74" font-size="13" text-anchor="middle">2s, near the centre</text><text x="152" y="74" font-size="13" text-anchor="middle">2p</text></svg></div>`;
  }
  const span = () => { const v = G.els.map(e => e.I * T.EV); return [Math.log(Math.min(...v) * 0.8), Math.log(Math.max(...v) * 1.1)]; };
  const toSlide = v => { const [a, b] = span(); return Math.round((Math.log(v) - a) / (b - a) * 1000); };
  const fromSlide = t => { const [a, b] = span(); return Math.exp(a + t / 1000 * (b - a)); };

  function wire() {
    const on = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
    const svg = document.querySelector('#fchart svg');
    if (svg && G.step === 1) svg.onclick = e => {
      const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * +svg.dataset.w, L = +svg.dataset.l, z = Math.floor((x - L) / (+svg.dataset.w - L - 8) * +svg.dataset.n + (e.target.dataset.z ? 0.99 : 0.5));
      const at = e.target.dataset.z ? +e.target.dataset.z : z;
      if (at < 1 || at >= G.els.length) return;
      G.breaks = G.breaks.includes(at) ? G.breaks.filter(b => b !== at) : [...G.breaks, at].sort((a, b) => a - b); G.msg[0] = ''; render();
    };
    on('f-undo', () => { G.breaks = []; G.msg[0] = ''; render(); });
    on('f-fold', checkFold); on('f-laws', checkLaws); on('f-pred', predict); on('f-next', () => next());
    on('f-visit', () => { OEApp.load(G.laws); OEApp.tab('table'); });
    for (const s of document.querySelectorAll('#field [data-q]')) s.onclick = e => { const b = e.target.closest('button'); if (b && G.step === 2) { G.ans[s.dataset.q] = +b.dataset.v; render(); } };
    const g = $('f-guess'); if (g) { g.oninput = () => { G.guess = fromSlide(+g.value); $('f-val').textContent = G.guess.toFixed(1) + ' eV'; }; g.onchange = () => { if (G.step === 3) { render(); $('f-guess').focus(); } }; }
  }
  function checkFold() {
    const miss = G.ends.filter(z => !G.breaks.includes(z)), extra = G.breaks.filter(z => !G.ends.includes(z));
    if (!miss.length && !extra.length) { G.pts[0] = Math.max(10, 40 - 10 * G.tries); G.msg[0] = ['good', `That is the table: rows end at ${G.ends.join(', ')}. ${G.pts[0]} points.`]; G.step = 2; return render(); }
    G.tries++;
    if (G.tries >= 4) { G.breaks = G.ends.slice(); G.pts[0] = 0; G.msg[0] = ['bad', `The rows end at ${G.ends.join(', ')}. No points here, but the rest is still to play for.`]; G.step = 2; return render(); }
    const right = G.breaks.length - extra.length;
    G.msg[0] = ['bad', `${right} of ${G.ends.length} row ends found${extra.length ? `, and ${extra.length} that ${extra.length === 1 ? 'is' : 'are'} not` : ''}. ${G.tries === 1 ? 'Look for the largest proportional drops: the next element costs less than half as much.' : miss.length ? `Try near element ${miss[0] + (miss[0] > 2 ? 1 : 0)}.` : 'Remove the ones without a cliff.'}`];
    render();
  }
  function checkLaws() {
    const w = G.laws, a = G.ans, hit = { D: a.D === w.D, g: a.g === w.g, p: Math.abs(a.p - w.p) < 1e-9 }, k = Object.values(hit).filter(Boolean).length;
    G.pts[1] = k * 10; const r1 = w.g, r2 = w.g * (1 + w.D), ps = w.p === 1 ? 'the two levels match exactly only for 1/r²' : w.p > 1 ? 'a steeper force favours the orbital that dives to the centre, so 2s lies lower' : 'a gentler force favours the orbital that stays out, so 2p lies lower';
    G.msg[1] = [k === 3 ? 'good' : 'bad', `${k === 3 ? 'All three.' : `${k} of 3.`} The first row has ${r1}, so there ${w.g === 1 ? 'is 1 spin state' : `are ${w.g} spin states`}. A full second shell is ${r2} = ${w.g} × (1 + ${w.D}), so space has ${w.D} dimensions. And ${ps}. ${G.pts[1]} points.`];
    a.D = w.D; a.g = w.g; a.p = w.p; G.step = 3; render();
  }
  function predict() {
    const e = G.els[G.hide - 1], v = e.I * T.EV, off = Math.abs(Math.log(G.guess / v)), pct = Math.round(Math.abs(G.guess / v - 1) * 100);
    G.pts[2] = Math.max(0, Math.round(30 * (1 - Math.max(0, off - 0.03) / 0.4)));
    const nm = G.d.names.get(e.Z), sum = G.pts.reduce((a, b) => a + b, 0); total += sum; played++;
    G.msg[2] = [G.pts[2] >= 18 ? 'good' : 'bad', `A new sample arrives: ${v.toFixed(1)} eV. You were ${pct < 1 ? 'right on it' : pct + '% off'}. ${G.pts[2]} points. They call it ${nm.name}. This universe earned you ${sum} of 100.`];
    G.step = 4; render();
  }
  window.Field = { open, next, redraw: () => { if (G) render(); }, state: () => G };
})();
