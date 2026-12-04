// Mother Tongue: the machine linguist. It sees only today's word lists and has to work the history out:
// cognates, sound correspondences, the family tree and the proto-language. Then it is graded on the truth.
'use strict';
(function (G) {
  const MT = G.MT, UI = MT.UI, app = UI.app, P = MT.P, I = MT.I;
  const CLS_COL = ['#f1d3c6', '#cfe0dc', '#ddd2ea', '#f0dcbc', '#d6e3c8', '#cbd8ea', '#ead0de', '#e2e0bf', '#d9cfc2', '#c7e3e3', '#efd6c0', '#d4d4ee', '#e8e8e8'];
  let state = { tree: 'cog', mat: 'machine', a: -1, b: -1 };

  function analyse() {
    const w = app.world;
    if (app.analysis) return app.analysis;
    const an = I.analyse(w);
    // label the machine trees' leaves with language ids
    const tag = t => { if (t.leaf >= 0) t.lang = an.leaves[t.leaf].id; t.kids.forEach(tag); };
    tag(an.treeCog); tag(an.treePhon);
    // reconstruct the proto-language from the machine's own cognate sets and tree
    an.recon = [];
    for (let mi = 0; mi < w.meanings.length; mi++) {
      const cls = an.cog.classes[mi];
      const sizes = new Map();
      cls.forEach(c => sizes.set(c, (sizes.get(c) || 0) + 1));
      let big = -1, bn = 0;
      for (const [c, n] of sizes) if (n > bn) { bn = n; big = c; }
      if (bn < 3) continue;
      const forms = new Map();
      an.leaves.forEach((L, i) => { if (cls[i] === big) forms.set(L.id, L.lex[mi].form); });
      const r = I.reconstruct(forms, an.treeCog);
      if (!r) continue;
      const truth = w.root.lex[mi].form;
      an.recon.push({ mi, form: r.form, truth, score: I.score(r.form, truth), n: bn });
    }
    an.reconAvg = an.recon.length ? an.recon.reduce((s, r) => s + r.score, 0) / an.recon.length : 0;
    app.analysis = an;
    return an;
  }

  // A cladogram as SVG. good: Set of split strings that are correct (others drawn red)
  function clado(tree, an, good, title) {
    const leaves = [];
    const layout = (t, d) => {
      t.d = d;
      if (!t.kids.length) { t.y = leaves.length; leaves.push(t); return; }
      t.kids.forEach(k => layout(k, d + 1));
      t.y = t.kids.reduce((s, k) => s + k.y, 0) / t.kids.length;
    };
    layout(tree, 0);
    let maxD = 0;
    const md = t => { maxD = Math.max(maxD, t.d); t.kids.forEach(md); };
    md(tree);
    const rowH = 22, W = 420, labelW = 130, top = 24;
    const H = top + leaves.length * rowH + 6;
    const step = (W - labelW - 20) / Math.max(1, maxD);
    const X = t => 10 + (t.kids.length ? t.d * step : maxD * step), Y = t => top + t.y * rowH + rowH / 2;
    const n = an.n;
    const leafSet = t => { const s = []; const f = x => { if (!x.kids.length) s.push(x.leaf); else x.kids.forEach(f); }; f(t); return s; };
    const key = t => { const s = leafSet(t); const set = new Set(s); const side = set.has(0) ? [...Array(n).keys()].filter(i => !set.has(i)) : s; return side.sort((a, b) => a - b).join(','); };
    let s = `<svg viewBox="0 0 ${W} ${H}" style="max-width:${W}px"><text x="10" y="14" font-size="13" font-weight="600" fill="var(--ink)" style="font-family:var(--serif)">${UI.esc(title)}</text>`;
    const edges = t => {
      for (const k of t.kids) {
        let ok = true;
        if (good && k.kids.length) { const sz = leafSet(k).length; if (sz >= 2 && sz <= n - 2) ok = good.has(key(k)); }
        const col = ok ? 'var(--ink)' : 'var(--accent)';
        s += `<path d="M${X(t)},${Y(t)} V${Y(k)} H${X(k)}" fill="none" stroke="${col}" stroke-width="${ok ? 1.4 : 2}" ${ok ? '' : 'stroke-dasharray="4 2"'}/>`;
        edges(k);
      }
    };
    edges(tree);
    for (const t of leaves) {
      const L = app.world.langs[t.lang];
      s += `<circle cx="${X(t)}" cy="${Y(t)}" r="3.5" fill="${UI.mid(L)}"/><text x="${X(t) + 7}" y="${Y(t) + 4}" font-size="12.5" fill="${UI.ink(L)}" style="font-family:var(--serif);cursor:pointer" data-lang="${L.id}">${UI.esc(L.name)}</text>`;
    }
    return s + '</svg>';
  }

  function matrix(an) {
    const w = app.world;
    const order = an.leaves.map((L, i) => i);
    const { ys } = UI.treeLayout(w);
    order.sort((a, b) => ys.get(an.leaves[a].id) - ys.get(an.leaves[b].id));
    let h = `<div class="matwrap"><table class="cogmat"><thead><tr><th class="m"></th>${order.map(i => `<th style="color:${UI.ink(an.leaves[i])}">${UI.esc(an.leaves[i].name)}</th>`).join('')}</tr></thead><tbody>`;
    let wrong = 0;
    for (let mi = 0; mi < w.meanings.length; mi++) {
      const pred = an.cog.classes[mi], tru = an.truth[mi];
      const cls = state.mat === 'machine' ? pred : tru;
      const seen = [];
      for (const i of order) if (!seen.includes(cls[i])) seen.push(cls[i]);
      // singletons stay uncoloured
      const cnt = new Map(); cls.forEach(c => cnt.set(c, (cnt.get(c) || 0) + 1));
      h += `<tr><td class="m"><a class="lk" data-meaning="${mi}">${UI.esc(w.meanings[mi].gloss)}</a></td>`;
      for (const i of order) {
        // a cell is wrong if the machine's set for it overlaps poorly with its true set (per-word B-cubed F)
        let same = 0, np = 0, nt = 0;
        for (let j = 0; j < an.n; j++) {
          const a = pred[i] === pred[j], b = tru[i] === tru[j];
          if (a) np++; if (b) nt++; if (a && b) same++;
        }
        const f1 = 2 * (same / np) * (same / nt) / Math.max(1e-9, same / np + same / nt);
        const bad = f1 < 0.67;
        if (bad) wrong++;
        const c = cnt.get(cls[i]) > 1 ? CLS_COL[seen.indexOf(cls[i]) % CLS_COL.length] : 'transparent';
        h += `<td style="background:${c}" class="${bad ? 'wrong' : ''}" data-form="${UI.esc(P.str(an.leaves[i].lex[mi].form))}" data-voice="${an.leaves[i].id}">${UI.esc(P.str(an.leaves[i].lex[mi].form))}</td>`;
      }
      h += '</tr>';
    }
    h += '</tbody></table></div>';
    return { html: h, wrong };
  }

  function pairSection(an) {
    const w = app.world;
    const leaves = an.leaves;
    if (state.a < 0 || !leaves[state.a]) {
      // default: the closest pair
      let best = Infinity;
      for (let a = 0; a < an.n; a++) for (let b = a + 1; b < an.n; b++) if (an.dTrue[a * an.n + b] < best) { best = an.dTrue[a * an.n + b]; state.a = a; state.b = b; }
    }
    const A = leaves[state.a], B = leaves[state.b];
    const opt = sel => leaves.map((L, i) => `<option value="${i}"${i === sel ? ' selected' : ''}>${UI.esc(L.name)}</option>`).join('');
    const model = I.pairModel(A.lex.map(x => x.form), B.lex.map(x => x.form));
    const corr = I.correspondences(model, A, B, 2).filter(c => !c.same).slice(0, 16);
    const M = w.meanings.length;
    let tShared = 0, mShared = 0;
    for (let mi = 0; mi < M; mi++) {
      if (A.lex[mi].ety === B.lex[mi].ety) tShared++;
      if (an.cog.classes[mi][state.a] === an.cog.classes[mi][state.b]) mShared++;
    }
    const anc = w.mrca(A, B);
    const trueYears = MT.yearOf(w.t - anc.died);
    const r = I.retentionPerMillennium(w);
    const est = I.glottoYears(mShared / M, r);
    const maxN = Math.max(1, ...corr.map(c => c.n));
    let h = `<div class="pairpick"><select id="pa">${opt(state.a)}</select> and <select id="pb">${opt(state.b)}</select></div>`;
    h += `<p class="note">They share <b>${Math.round(100 * tShared / M)}%</b> of their basic words as true cognates; the machine thinks <b>${Math.round(100 * mShared / M)}%</b>. Glottochronology, which assumes words are replaced at a steady rate (here about ${Math.round(100 * (1 - r))}% per thousand years), turns that into a split <b>${isFinite(est) ? '≈ ' + (Math.round(est / 50) * 50) + ' years ago' : 'too long ago to tell'}</b>. In fact their last common ancestor, ${UI.langLink(anc)}, broke up <b>${trueYears} years ago</b>. Loans between neighbours make languages look closer than they are, and rates vary from word to word and language to language.</p>`;
    h += `<table class="corr"><thead><tr><th>${UI.esc(A.name)}</th><th>${UI.esc(B.name)}</th><th>words</th><th>examples</th></tr></thead><tbody>`;
    for (const c of corr) {
      const ex = c.mis.slice(0, 3).map(mi => `<span class="ipa">${UI.esc(P.str(A.lex[mi].form))} : ${UI.esc(P.str(B.lex[mi].form))}</span> <span class="dim">‘${UI.esc(w.meanings[mi].gloss)}’</span>`).join(', ');
      h += `<tr><td class="ipa" style="font-size:17px">${UI.esc(c.a === '-' ? '∅' : c.a)}</td><td class="ipa" style="font-size:17px">${UI.esc(c.b === '-' ? '∅' : c.b)}</td><td><span class="bar" style="width:${Math.round(60 * c.n / maxN)}px"></span> ${c.n}</td><td>${ex}</td></tr>`;
    }
    h += '</tbody></table>';
    const lawsA = w.rulesBetween(anc, A), lawsB = w.rulesBetween(anc, B);
    const law = r => `<li><span class="when">${MT.yearOf(r.t)}</span> ${UI.esc(r.name)} <span class="nt">${UI.esc(r.note)}</span></li>`;
    h += `<p class="note">Regular correspondences are the footprints of sound laws. Here are the laws that actually happened after ${UI.esc(UI.name(anc))} split, so you can check which footprint belongs to which law.</p>`;
    h += `<div class="twotrees"><div><b>${UI.esc(A.name)}</b><ul class="rules">${lawsA.map(law).join('') || '<li class=dim>none</li>'}</ul></div><div><b>${UI.esc(B.name)}</b><ul class="rules">${lawsB.map(law).join('') || '<li class=dim>none</li>'}</ul></div></div>`;
    return h;
  }

  function draw() {
    const w = app.world;
    if (!w || app.view !== 'comp') return;
    const body = UI.$('#comp-body');
    if (w.leaves.length < 4) {
      body.innerHTML = `<p class="note">Only ${w.leaves.length} languages survived in this world, too few for the machine to build a tree. Try another seed.</p>`;
      return;
    }
    if (!app.analysis) {
      body.innerHTML = '<p class="note">The machine linguist is comparing every pair of languages, word by word…</p>';
      setTimeout(() => { analyse(); draw(); }, 30);
      return;
    }
    const an = app.analysis;
    const rf = state.tree === 'cog' ? an.rfCog : an.rfPhon;
    const mtree = state.tree === 'cog' ? an.treeCog : an.treePhon;
    const mat = matrix(an);
    let h = `<h2>The machine linguist</h2><p class="note">A program gets only today's ${an.n} word lists, with no history, no dates and no tree. It aligns every pair of words sound by sound, learns which sounds regularly correspond between each pair of languages (against a background of chance pairings from unrelated words), sorts the words into cognate sets, builds a family tree from the share of cognates (neighbour joining), and reconstructs the proto-language by working backwards along that tree, assuming that losing and weakening sounds is easier than gaining them. This is the comparative method, mechanised. Here is how it does against the truth.</p>`;
    h += `<div class="cards">
      <div class="card kpi" data-tip="B-cubed F-score of the machine's cognate sets against the true ones, averaged over all meanings"><b>${Math.round(an.cognateF * 100)}%</b><span>cognate sets right</span><div class="vs">${Math.round(an.cognateFSimple * 100)}% judging by sound similarity alone. Most changes here are small steps, so the learned correspondences matter most between distant relatives.</div></div>
      <div class="card kpi" data-tip="Groupings (clades) of the true tree that the machine's tree also contains"><b>${an.rfCog.shared} / ${an.rfCog.a}</b><span>branches of the family tree found</span><div class="vs">${an.rfCog.b - an.rfCog.shared} of the machine's ${an.rfCog.b} groupings are not real (often where the truth is a three-way split). From raw sound distances instead: ${an.rfPhon.shared} / ${an.rfPhon.a}.</div></div>
      <div class="card kpi" data-tip="How close each machine reconstruction is to the true ancestral word, by phonetic alignment"><b>${Math.round(an.reconAvg)}%</b><span>accuracy of reconstructed proto-words</span><div class="vs">over ${an.recon.length} words with at least three cognates</div></div>
    </div>`;
    h += `<h2>Family tree</h2><div class="pairpick"><span class="note">Machine tree from</span><select id="treesrc"><option value="cog"${state.tree === 'cog' ? ' selected' : ''}>shared cognates</option><option value="phon"${state.tree === 'phon' ? ' selected' : ''}>sound distances</option></select><span class="note">Red dashed branches group languages that are not a real branch.</span></div>`;
    h += `<div class="twotrees"><div class="card" style="padding:8px">${clado(an.trueTree, an, null, 'The truth')}</div><div class="card" style="padding:8px">${clado(mtree, an, rf.sa && I.splits(an.trueTree, an.n), 'The machine’s guess')}</div></div>`;
    h += `<h2>Comparing two languages</h2>${pairSection(an)}`;
    h += `<h2>Cognate sets</h2><div class="pairpick"><span class="note">Colour by</span><select id="matsrc"><option value="machine"${state.mat === 'machine' ? ' selected' : ''}>the machine's judgement</option><option value="truth"${state.mat === 'truth' ? ' selected' : ''}>the truth</option></select><span class="note">Same colour in a row means cognate. Outlined cells (${mat.wrong} of ${w.meanings.length * an.n}) are words the machine put in a clearly wrong set. Click any word to hear it.</span></div>${mat.html}`;
    h += `<h2>Reconstructing ${UI.esc(UI.name(w.root))}</h2><p class="note">For each meaning, the machine takes its biggest cognate set and works out the most economical ancestor. Machine guess, then the truth.</p><div class="recon">`;
    for (const r of an.recon) {
      h += `<div><span class="g">${UI.esc(w.meanings[r.mi].gloss)}</span><span class="ipa">*${UI.esc(P.str(r.form))}</span><span class="ipa dim">*${UI.esc(P.str(r.truth))}</span><span class="sc ${r.score >= 90 ? 'good' : r.score < 60 ? 'bad' : ''}">${r.score}</span></div>`;
    }
    h += '</div>';
    body.innerHTML = h;
    UI.$('#treesrc').addEventListener('change', e => { state.tree = e.target.value; draw(); });
    UI.$('#matsrc').addEventListener('change', e => { state.mat = e.target.value; draw(); });
    UI.$('#pa').addEventListener('change', e => { state.a = +e.target.value; draw(); });
    UI.$('#pb').addEventListener('change', e => { state.b = +e.target.value; draw(); });
  }

  MT.CompView = {
    init() {
      UI.on('world', () => { app.analysis = null; state.a = -1; state.b = -1; if (app.view === 'comp') draw(); });
      UI.on('view', v => { if (v === 'comp') draw(); });
    },
    analyse,
  };
})(globalThis);
