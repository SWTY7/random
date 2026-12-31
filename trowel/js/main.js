/* The dig: choosing contexts, spending days, and writing the report. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), { W, H, SOIL, START, END } = TR;
  let G = null;
  window.TrowelState = () => G;
  const NAMES = ['Mill Lane', 'Priory Field', 'Tanner’s Row', 'The Old Orchard', 'Friar’s Close', 'Water End', 'Saddler’s Yard', 'Bell Meadow', 'Cold Hollow', 'St Osyth’s', 'Long Croft', 'Pound Green', 'Ferry Bank', 'The Garth', 'Smithy Corner', 'Hangman’s Piece'];
  const num = id => G.site.ctx[id].num, days = d => d === 0.25 ? '¼ day' : d === 0.5 ? '½ day' : d === 0.75 ? '¾ day' : `${String(Math.floor(d))}${{ 0: '', 0.25: '¼', 0.5: '½', 0.75: '¾' }[d % 1]} ${d === 1 ? 'day' : 'days'}`;

  function start(seed) {
    const site = TR.generate(seed);
    G = { seed, site, D: TR.Dig(site), sel: null, mode: 'look', line: null, tested: new Map(), sections: [], ans: site.asked.map(() => [START, site.end]), said: '', timer: 0 };
    history.replaceState(null, '', '#' + seed);
    $('sitename').textContent = NAMES[seed % NAMES.length] + ', trench ' + (1 + seed % 9); $('sections').innerHTML = ''; $('after').hidden = true; $('work').hidden = false;
    mode('look'); all(); window.scrollTo(0, 0);
  }
  const askedOf = id => G.site.asked.filter(f => f.ctx === id);
  function all() { paint(); card(); record(); report(); top(); }
  function top() { const d = G.D.days; $('days').textContent = days(Math.max(0, d)).replace(/ days?$/, ''); $('dayword').textContent = d <= 1 && d > 0 ? 'day left' : 'days left'; $('t-cut').disabled = d < 1; }
  function paint() { G.ids = DR.plan($('plan'), G.D, G.site, { sel: G.sel, line: G.line }); }
  function record() { $('matrix').innerHTML = DR.matrix(G.D, G.site, G.sel, new Set(G.site.asked.map(f => f.ctx))); }
  function select(id) { G.sel = id; G.said = ''; paint(); card(); record(); }

  function mode(m) { G.mode = m; $('t-look').classList.toggle('on', m === 'look'); $('t-cut').classList.toggle('on', m === 'cut'); $('plan').classList.toggle('cutting', m === 'cut'); $('hint').textContent = m === 'cut' ? 'Drag a line across the trench.' : 'Click any patch of soil.'; }
  $('t-look').onclick = () => mode('look'); $('t-cut').onclick = () => mode('cut');
  const at = e => { const r = $('plan').getBoundingClientRect(); return [Math.max(0.01, Math.min(W - 0.01, (e.clientX - r.left) / r.width * W)), Math.max(0.01, Math.min(H - 0.01, (e.clientY - r.top) / r.height * H))]; };
  let from = null;
  $('plan').onpointerdown = e => { if (G.mode === 'cut') { from = at(e); $('plan').setPointerCapture(e.pointerId); return; } const [x, y] = at(e), p = Math.min(DR.PH - 1, Math.floor(y * DR.S)) * DR.PW + Math.min(DR.PW - 1, Math.floor(x * DR.S)); select(G.ids[DR.look[p]]); };
  let last = 0;
  $('plan').onpointermove = e => { if (!from) return; const now = performance.now(); if (now - last < 60) return; last = now; G.line = [from, at(e)]; paint(); };
  $('plan').onpointerup = e => { if (!from) return; const b = at(e), a = from; from = null; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 6) { G.line = null; $('hint').textContent = 'Too short. Drag a longer line.'; paint(); return; } G.line = a[0] <= b[0] ? [a, b] : [b, a]; G.D.spend(1); cutSection(); mode('look'); paint(); top(); card(); };
  $('plan').onpointercancel = () => { from = null; G.line = null; paint(); };
  function cutSection() { const f = document.createElement('figure'), cv = document.createElement('canvas'); f.className = 'sec'; f.append(cv); const seen = DR.section(cv, G.D.cols, G.site, G.line); const c = document.createElement('figcaption'); c.textContent = `Section ${G.sections.push(1)}, from A to B as the ground stood that day. ${seen.size - 1} contexts above the natural gravel. Heights are drawn ${(128 / (900 / (Math.hypot(G.line[1][0] - G.line[0][0], G.line[1][1] - G.line[0][1]) * TR.CELL))).toFixed(1)} times too tall.`; f.append(c); $('sections').prepend(f); }

  // ---------- context card ----------
  function findRow(f) {
    const w = G.site.world, tail = f.intruder !== undefined ? ` <span class="warn">(may have come from ${num(f.intruder)})</span>` : '';
    if (f.kind === 'coin') { const r = w.rulers[f.ruler]; return `<div class="find">${DR.coin(r, 44)}<div>Coin of ${r.label}${tail}<br><small>struck ${r.from} to ${r.to}, so lost in ${r.from} or later</small></div></div>`; }
    const q = w.wares[f.ware]; return `<div class="find">${DR.pot(q, 46, f.seed)}<div>${q.name}${tail}<br><small>made from ${q.from} until ${q.to}, so thrown away in ${q.from} or later</small></div></div>`;
  }
  function card() {
    const box = $('card'), D = G.D, id = G.sel;
    if (id === null) { box.innerHTML = `<h2>${NAMES[G.seed % NAMES.length]}</h2><p>The turf is off. Click a patch of soil to see what it is and what touches it. Something here must be dug first: find what nothing else covers.</p>`; return; }
    const c = G.site.ctx[id], dug = D.dug.has(id), s = SOIL[c.soil], q = askedOf(id);
    let h = `<h2><span class="swatch" style="background:rgb(${s[0]})"></span>Context ${c.num}</h2><p>${s[2][0].toUpperCase() + s[2].slice(1)}.</p>`;
    if (id === 0) { box.innerHTML = h + '<p>Laid down by the river long before anyone came. Nothing under it to find.</p>'; return; }
    if (c.horizon) h += `<p>This is the mark of a ${c.horizon}. The chronicle lists ${G.site.world.chronicle.filter(e => e.kind === c.horizon).map(e => e.year).join(', ')}, and this is one of them.</p>`;
    for (const f of q) h += `<p class="isq">It was laid down when ${f.name}. The report needs its date.</p>`;
    if (!q.length && c.feature && !c.horizon) h += `<p>It was laid down when ${c.feature}.</p>`;
    if (G.said) h += `<p class="${G.warn ? 'warn' : ''}">${G.said}</p>`;
    if (dug) {
      const fs = D.finds.get(id); h += `<h3>Finds</h3>` + (fs.length ? `<div class="finds">${fs.map(findRow).join('')}</div>` : '<p>Nothing that can be dated.</p>');
      if (D.mixed.has(id)) h += '<p class="warn">Dug while something still lay over it. Treat its finds with suspicion.</p>';
      if (D.carbon.has(id)) h += `<p><b>Radiocarbon:</b> between ${D.carbon.get(id)[0]} and ${D.carbon.get(id)[1]}.</p>`;
      else if (c.grain) h += `<div class="acts"><button id="a-carbon" ${D.carbonLeft ? '' : 'disabled'}>Date its ${c.soil === 'grave' ? 'bones' : 'charred grain'} by radiocarbon (${D.carbonLeft} left)</button></div>`;
    } else {
      const vis = D.visible();
      if (!vis.has(id)) h += '<p>Buried. You know it from the record, but it cannot be reached yet.</p>';
      else {
        const near = [...D.neighbours(id)].filter(n => n[0] !== 0).sort((a, b) => b[1] - a[1]);
        h += `<div class="acts"><button id="a-dig" class="main" ${D.days < c.cost ? 'disabled' : ''}>Dig it (${days(c.cost)})</button></div>`;
        if (near.length) h += '<h3>What it touches</h3><ul class="edges">' + near.map(([n]) => { const k = known(id, n); return `<li><span><b>${num(n)}</b> ${SOIL[G.site.ctx[n].soil][2].split(',')[0]}</span>${k === undefined ? `<button data-edge="${n}" ${D.days < 0.25 ? 'disabled' : ''}>Clean the edge (¼)</button>` : `<b>${k > 0 ? `${c.num} is later` : k < 0 ? `${num(n)} is later` : 'no order to be seen'}</b>`}</li>`; }).join('') + '</ul>';
      }
    }
    box.innerHTML = h;
    const dig = $('a-dig'); if (dig) dig.onclick = () => { const r = D.dig(id); G.line = null; G.warn = r.over.length > 0; G.said = r.over.length ? `Part of ${r.over.map(num).join(' and ')} was still on top, and came up with it.` : 'Up it came, clean.'; const said = G.said; all(); G.said = said; };
    const cb = $('a-carbon'); if (cb) cb.onclick = () => { D.date(id); G.said = ''; all(); };
    for (const b of box.querySelectorAll('[data-edge]')) b.onclick = () => { const n = +b.dataset.edge, r = D.edge(id, n); G.tested.set(key(id, n), id < n ? r : -r); G.said = ''; all(); };
  }
  const key = (a, b) => Math.min(a, b) + '/' + Math.max(a, b);
  function known(a, b) { const t = G.tested.get(key(a, b)); if (t !== undefined) return a < b ? t : -t; const E = G.D.edges; if (E.get(a) && E.get(a).has(b)) return 1; if (E.get(b) && E.get(b).has(a)) return -1; return undefined; }
  $('matrix').onclick = e => { const g = e.target.closest('[data-c]'); if (g) { const y = $('matrix').scrollTop, x = $('matrix').scrollLeft; select(+g.dataset.c); $('matrix').scrollTop = y; $('matrix').scrollLeft = x; } };

  // ---------- report ----------
  const pct = y => (y - START) / (END - START) * 100;
  function reference() {
    const w = G.site.world, k = 1000 / (END - START), X = y => (y - START) * k; let y = 14, s = '';
    for (let c = 900; c <= END; c += 100) s += `<line x1="${X(c)}" x2="${X(c)}" y1="18" y2="REFH" stroke="#cfdbd6"/><text x="${X(c)}" y="12" font-size="13" text-anchor="middle" fill="#4a5b5a">${c}</text>`;
    y = 24; w.rulers.forEach((r, i) => { s += `<rect x="${X(r.from)}" y="${y}" width="${X(Math.min(r.to, END)) - X(r.from)}" height="15" fill="${i % 2 ? '#d9cda4' : '#c4b580'}"><title>${r.label}, ${r.from} to ${r.to}</title></rect>`; if ((r.to - r.from) * k > 7.4 * r.label.length) s += `<text x="${(X(r.from) + X(Math.min(r.to, END))) / 2}" y="${y + 11.5}" font-size="11.5" text-anchor="middle" fill="#3b341c">${r.label}</text>`; }); y += 22;
    w.wares.forEach(q => { const dark = q.col[0] + q.col[1] + q.col[2] < 380; s += `<rect x="${X(Math.max(q.from, START))}" y="${y}" width="${X(Math.min(q.to, END)) - X(Math.max(q.from, START))}" height="14" rx="2" fill="rgb(${q.col})" stroke="#0004"/><text x="${X(Math.max(q.from, START)) + 5}" y="${y + 11}" font-size="11.5" fill="${dark ? '#fff' : '#1d2a2c'}">${q.name}, ${q.from}</text>`; y += 17; });
    y += 14; w.chronicle.forEach((e, i) => { const low = i % 2 * 15; s += `<line x1="${X(e.year)}" x2="${X(e.year)}" y1="20" y2="${y - 10 + low}" stroke="${e.kind === 'fire' ? '#c2501e' : '#2f6d94'}" stroke-dasharray="4 3" stroke-width="1.6"/><text x="${X(e.year)}" y="${y + 2 + low}" font-size="12.5" font-weight="600" text-anchor="middle" fill="${e.kind === 'fire' ? '#a63f12' : '#255b7d'}">${e.kind} ${e.year}</text>`; }); y += 15;
    return `<svg class="refsvg" viewBox="0 0 1000 ${y + 8}">${s.replace(/REFH/g, y - 10)}</svg>`;
  }
  function report() {
    const vis = G.D.visible(), found = id => vis.has(id) || G.D.dug.has(id) || [...G.D.edges.values()].some(s => s.has(id));
    $('report').innerHTML = `<div class="rephead"><h2>The report: when was it?</h2><span class="small">Drag both ends of each bracket so that it holds the true year. Narrower is worth more; missing is worth nothing. The place was empty by ${G.site.end}.</span></div>
      <div class="tl">${G.site.asked.map((f, i) => `<div class="q"><b>${f.name[0].toUpperCase() + f.name.slice(1)}</b><small>${found(f.ctx) ? 'context ' + num(f.ctx) : 'not found yet'}</small></div>
      <div class="track" data-i="${i}"><div class="base"></div><div class="bar"></div><span class="lab"></span><input type="range" min="${START}" max="${END}" value="${G.ans[i][0]}" aria-label="${f.name}, earliest year"><input type="range" min="${START}" max="${END}" value="${G.ans[i][1]}" aria-label="${f.name}, latest year"></div>`).join('')}
      <div class="ref">Coins by ruler, pottery by first year made, and the chronicle’s fires and floods, on the same scale</div><div class="refwrap">${reference()}</div></div>
      <details><summary>Pottery types and rulers</summary><div class="wares">${G.site.world.wares.map(w => `<div>${DR.pot(w, 50)}<span>${w.name}<br>${w.from} to ${w.to}</span></div>`).join('')}</div><div class="wares">${G.site.world.rulers.map(r => `<div>${DR.coin(r, 34)}<span>${r.label}<br>${r.from} to ${r.to}</span></div>`).join('')}</div></details>
      <div class="acts"><button class="main" id="r-send">Send the report and see what happened</button></div>`;
    for (const t of $('report').querySelectorAll('.track')) {
      const i = +t.dataset.i, [a, b] = t.querySelectorAll('input'), show = () => { const [p, q] = G.ans[i]; t.querySelector('.bar').style.cssText = `left:${pct(p)}%;width:${pct(q) - pct(p)}%`; const l = t.querySelector('.lab'); l.textContent = `${p} to ${q}`; l.style.left = Math.max(8, Math.min(92, (pct(p) + pct(q)) / 2)) + '%'; };
      a.oninput = () => { G.ans[i][0] = Math.min(+a.value, G.ans[i][1] - 1); a.value = G.ans[i][0]; show(); }; b.oninput = () => { G.ans[i][1] = Math.max(+b.value, G.ans[i][0] + 1); b.value = G.ans[i][1]; show(); }; show();
    }
    $('r-send').onclick = finish;
  }

  // ---------- afterwards ----------
  function because(P, id, side) {
    const { path, end } = side > 0 ? P.lower(id) : P.upper(id), w = G.site.world; if (!end) return side > 0 ? 'your record sets no earliest date' : `${G.site.end} or earlier, because the place was empty by then`;
    const at = path[path.length - 1], src = end.find ? (end.find.kind === 'coin' ? `a coin of ${w.rulers[end.find.ruler].label}` : `a sherd of ${w.wares[end.find.ware].name}`) : end.carbon ? 'a radiocarbon date' : `the ${G.site.ctx[at].horizon} of ${end.chron}`;
    const y = side > 0 ? P.lo[id] : P.hi[id], rel = side > 0 ? 'under' : 'over', via = path.length > 1 ? `, which lies ${rel} it${path.length > 2 ? ` by way of ${path.slice(1, -1).reverse().map(num).join(', ')}` : ''}` : '';
    return `${y} or ${side > 0 ? 'later' : 'earlier'}, from ${src} ${end.chron ? '(context ' + num(at) + ')' : 'in ' + num(at)}${via}`;
  }
  function finish() {
    const R = TR.score(G.site, G.ans), P = TR.prove(G.site, G.D), sum = R.reduce((a, b) => a + b.points, 0), dug = G.D.order.length, tot = G.site.ctx.filter(c => c.alive && c.id).length;
    const word = sum >= 85 ? 'A report they will cite for decades.' : sum >= 60 ? 'Sound work.' : sum >= 35 ? 'Some of it will stand.' : 'The next team will have questions.';
    $('work').hidden = true; const A = $('after'); A.hidden = false; G.score = sum;
    A.innerHTML = `<h2>${sum} of 100. ${word}</h2><p>You dug ${dug} of ${tot} contexts${G.D.mixed.size ? `, ${G.D.mixed.size} of them too early` : ''}. Here is what the ground could not tell you directly: the site as it was.</p>
      <div class="two"><div><canvas id="past" aria-label="The site as it was in each year"></canvas><div class="play"><button id="p-play">Pause</button><input type="range" id="p-at" min="0" max="${G.site.snaps.length - 1}" value="0" aria-label="Moment in the site's history"></div></div>
      <div>${G.site.asked.map((f, i) => { const r = R[i], nm = f.name[0].toUpperCase() + f.name.slice(1), rec = G.D.dug.has(f.ctx) || P.lower(f.ctx).end || P.upper(f.ctx).end; const lie = f.year < P.lo[f.ctx] || f.year > P.hi[f.ctx]; return `<div class="res"><h3><span>${nm}: ${f.year}</span><span class="${r.hit ? 'good' : 'bad'}">${r.points} of 25</span></h3><p>You said ${G.ans[i][0]} to ${G.ans[i][1]}${r.hit ? '' : ', which misses it'}. A perfect dig could prove ${r.ideal[0]} to ${r.ideal[1]}.</p><p class="small">${rec ? `Your own record: ${because(P, f.ctx, 1)}; ${because(P, f.ctx, -1)}.${lie ? ' That is wrong, because mixed finds got into it.' : ''}` : 'Your record never reached it.'}</p></div>`; }).join('')}
      <div class="acts"><button class="main" id="a-next">Dig another site</button><button id="a-again">Dig this one again</button></div></div></div>`;
    window.scrollTo(0, 0); $('a-next').onclick = () => start(fresh()); $('a-again').onclick = () => start(G.seed); replay();
  }
  function replay() {
    const cv = $('past'), S = G.site, bar = $('p-at'), btn = $('p-play'), mine = G; let k = 0, tick = 0, playing = true, hold = 0; const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (calm) { playing = false; btn.textContent = 'Play'; }
    const draw = () => DR.past(cv, S, k, tick); draw();
    btn.onclick = () => { if (!playing && k === S.snaps.length - 1) k = 0; playing = !playing; hold = 0; btn.textContent = playing ? 'Pause' : 'Play'; bar.value = k; draw(); };
    bar.oninput = () => { k = +bar.value; playing = false; btn.textContent = 'Play'; draw(); };
    clearInterval(replay.t); replay.t = setInterval(() => { if (G !== mine || $('after').hidden) { clearInterval(replay.t); return; } tick++; let dirty = !!S.snaps[k].flash && !calm; if (playing && ++hold > (S.snaps[k].flash ? 26 : 15)) { hold = 0; if (k < S.snaps.length - 1) { k++; bar.value = k; } else { playing = false; btn.textContent = 'Play again'; } dirty = true; } if (dirty) draw(); }, 100);
  }

  const fresh = () => 1 + Math.floor(Math.random() * 99999);
  $('new').onclick = () => start(fresh()); $('help').onclick = () => $('guide').showModal(); $('guide-close').onclick = () => $('guide').close();
  addEventListener('hashchange', () => { const s = +location.hash.slice(1); if (s > 0 && Number.isInteger(s) && s !== G.seed) start(s); });
  const h = +location.hash.slice(1); start(Number.isInteger(h) && h > 0 ? h : fresh()); if (!h) $('guide').showModal();
})();
