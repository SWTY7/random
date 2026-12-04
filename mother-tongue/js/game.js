// Mother Tongue: be the linguist. Four kinds of puzzle, all generated from the current world, each with
// an answer the simulation knows for certain.
'use strict';
(function (G) {
  const MT = G.MT, UI = MT.UI, app = UI.app, P = MT.P, I = MT.I, R = MT.R;
  const MODES = [
    { key: 'recon', name: 'Reconstruct', desc: 'Here are a word’s descendants. What did the ancestor say?' },
    { key: 'law', name: 'Find the condition', desc: 'A sound changed in some words but not others. Where exactly?' },
    { key: 'loan', name: 'Loanword detective', desc: 'One of these words was borrowed. Which one?' },
    { key: 'odd', name: 'Odd one out', desc: 'Three of these languages form a branch. Which one does not belong?' },
  ];
  let mode = 'recon', puzzle = null, rng = new MT.RNG(Date.now() >>> 0);
  const scores = () => UI.store.get('scores', {});
  function addScore(key, pts) {
    const s = scores();
    const e = s[key] || { n: 0, pts: 0 };
    e.n++; e.pts += pts;
    s[key] = e;
    UI.store.set('scores', s);
  }

  // ---------------------------------------------------------------- puzzle makers
  function inheritedFrom(anc, L, mi) { return UI.stepsBetween(anc.lex[mi], L.lex[mi]).inherited; }

  function makeRecon() {
    const w = app.world;
    const cands = [];
    for (const X of w.langs) {
      if (X.alive) continue;
      const desc = w.descendantsAlive(X);
      if (desc.length < 3) continue;
      for (let mi = 0; mi < w.meanings.length; mi++) {
        const kids = desc.filter(L => inheritedFrom(X, L, mi));
        if (kids.length < 3) continue;
        // it should have changed somewhere, or the answer is just "copy the word"
        const changed = kids.some(L => P.str(L.lex[mi].form) !== P.str(X.lex[mi].form));
        if (!changed) continue;
        cands.push({ X, mi, kids });
      }
    }
    if (!cands.length) return null;
    const c = rng.pick(cands);
    return { type: 'recon', X: c.X, mi: c.mi, kids: c.kids.slice(0, 7), hints: 0, done: false };
  }

  function makeLaw() {
    const w = app.world;
    const cands = [];
    for (const L of w.langs) for (const r of L.rules) {
      if (!r.map || r.map.length > 6 || r.changed.length < 3 || r.kept.length < 2) continue;
      cands.push({ L, r });
    }
    if (!cands.length) return null;
    for (let tries = 0; tries < 30; tries++) {
      const { L, r } = rng.pick(cands);
      const changed = rng.shuffle(r.changed.slice()).slice(0, 5);
      const kept = rng.shuffle(r.kept.slice()).slice(0, 3);
      const data = changed.map(([mi, a, b]) => ({ mi, a, b })).concat(kept.map(([mi, a]) => ({ mi, a, b: a })));
      rng.shuffle(data);
      // decoys: the same change in other environments that would not produce exactly this data
      const decoys = [];
      for (const k of rng.shuffle(Object.keys(R.ENV).filter(k => k !== r.envKey))) {
        const rule = R.mapRuleFrom(r.map, k);
        const fits = data.every(d => P.str(R.apply(d.a, rule, 'initial')) === P.str(d.b));
        if (!fits) decoys.push(rule.note);
        if (decoys.length === 3) break;
      }
      if (decoys.length < 3) continue;
      const right = R.mapRuleFrom(r.map, r.envKey).note;
      const options = rng.shuffle([right, ...decoys]);
      return { type: 'law', L, r, data, options, right, done: false };
    }
    return null;
  }

  function closestSisters(L) {
    const w = app.world;
    const others = w.leaves.filter(O => O !== L);
    others.sort((a, b) => w.mrca(L, b).depth - w.mrca(L, a).depth || a.id - b.id);
    return others.slice(0, 2);
  }
  function makeLoan() {
    const w = app.world;
    const cands = [];
    for (const L of w.leaves) {
      const sis = closestSisters(L);
      if (sis.length < 2) continue;
      const anc = w.mrca(L, sis[0]);
      const loans = [], native = [];
      for (let mi = 0; mi < w.meanings.length; mi++) {
        const wd = L.lex[mi];
        if (wd.origin === 'loan' && wd.t > anc.died && !sis.some(S => S.lex[mi].ety === wd.ety)) {
          // borrowed from outside the close family, and the sisters kept their own word
          const src = w.langs[wd.src];
          if (w.mrca(src, L).depth < anc.depth) loans.push(mi);
        }
        if (wd.origin === 'proto' && sis.every(S => S.lex[mi].ety === wd.ety)) native.push(mi);
      }
      if (loans.length && native.length >= 5) cands.push({ L, sis, loans, native });
    }
    if (!cands.length) return null;
    const c = rng.pick(cands);
    const loan = rng.pick(c.loans);
    const rows = rng.shuffle([loan, ...rng.shuffle(c.native.slice()).slice(0, 5)]);
    return { type: 'loan', L: c.L, sis: c.sis, rows, loan, done: false };
  }

  function makeOdd() {
    const w = app.world;
    const cands = [];
    for (const X of w.langs) {
      if (X.alive || X === w.root) continue;
      const inside = w.descendantsAlive(X);
      if (inside.length < 3) continue;
      // the outsider comes from the nearest branch outside X
      const parent = w.langs[X.parent];
      const outside = w.descendantsAlive(parent).filter(L => !inside.includes(L));
      if (!outside.length) continue;
      cands.push({ X, inside, outside });
    }
    if (!cands.length) return null;
    const c = rng.pick(cands);
    const three = rng.shuffle(c.inside.slice()).slice(0, 3);
    const odd = rng.pick(c.outside);
    const langs = rng.shuffle([...three, odd]);
    // meanings where the four don't all share one word, so there is something to see
    const ms = [];
    for (let mi = 0; mi < w.meanings.length; mi++) if (new Set(langs.map(L => P.str(L.lex[mi].form))).size >= 3) ms.push(mi);
    const rows = rng.shuffle(ms).slice(0, 10).sort((a, b) => a - b);
    return { type: 'odd', X: c.X, langs, odd, rows, done: false };
  }

  const MAKERS = { recon: makeRecon, law: makeLaw, loan: makeLoan, odd: makeOdd };

  // ---------------------------------------------------------------- rendering
  function header() {
    const s = scores();
    return `<h2>Be the linguist</h2><p class="note">Puzzles from this world, each with an answer the simulation knows for certain. Click words to hear them. Your scores are kept in this browser.</p><div class="modes">` +
      MODES.map(m => {
        const e = s[m.key];
        return `<button class="card mode${m.key === mode ? ' on' : ''}" data-mode="${m.key}"><b>${m.name}</b><span>${m.desc}</span>${e ? `<span class="best">${e.n} solved · average ${Math.round(e.pts / e.n)}</span>` : ''}</button>`;
      }).join('') + '</div>';
  }

  function render() {
    const w = app.world;
    if (!w || app.view !== 'game') return;
    const body = UI.$('#game-body');
    if (!puzzle) puzzle = MAKERS[mode]();
    let h = header();
    if (!puzzle) {
      h += `<div class="card puzzle"><p class="note">This world has no puzzle of this kind. Try another kind, or grow a new world.</p></div>`;
      body.innerHTML = h;
      return;
    }
    h += '<div class="card puzzle">' + ({ recon: renderRecon, law: renderLaw, loan: renderLoan, odd: renderOdd })[puzzle.type]() + '</div>';
    body.innerHTML = h;
    wire();
  }

  function wordCell(form, L) { return `<td class="f"><span data-form="${UI.esc(P.str(form))}" data-voice="${L.id}" style="cursor:pointer">${UI.esc(P.str(form))}</span></td>`; }

  function renderRecon() {
    const w = app.world, pz = puzzle, X = pz.X, mi = pz.mi;
    const yearsAgo = MT.yearOf(w.t - X.died);
    let h = `<h3>What was the word for ‘${UI.esc(w.meanings[mi].gloss)}’ in ${UI.esc(UI.name(X))}?</h3>
      <p class="note">${UI.esc(UI.name(X))} broke up ${yearsAgo} years ago. These descendants kept its word for ‘${UI.esc(w.meanings[mi].gloss)}’, each changed by its own sound laws. Work out the form they all come from. Majority vote helps, but so does knowing that sounds tend to weaken and disappear rather than appear.</p>
      <table class="ptable"><tr><th>Language</th><th>Word</th><th></th></tr>`;
    for (const L of pz.kids) h += `<tr><td>${UI.esc(L.name)}</td>${wordCell(L.lex[mi].form, L)}<td>${UI.say(L.lex[mi].form, L)}</td></tr>`;
    h += '</table>';
    if (pz.hints) {
      const laws = [];
      for (const L of pz.kids) for (const r of w.rulesBetween(X, L)) { const hit = r.changed && r.changed.find(c => c[0] === mi); if (hit && !laws.some(l => l.r === r)) laws.push({ L, r, hit }); }
      h += '<div class="verdict"><b>Hints.</b> Sound laws that touched this word:<ul class="rules">' + laws.slice(0, pz.hints * 2).map(({ L, r, hit }) => `<li>on the way to ${UI.esc(L.name)}: <span class="rn">${UI.esc(r.name)}</span> <span class="nt">${UI.esc(r.note)}</span></li>`).join('') + '</ul></div>';
    }
    if (!pz.done) {
      const syms = new Set();
      for (const L of pz.kids) for (const s of L.lex[mi].form) syms.add(s);
      for (const s of ['a', 'e', 'i', 'o', 'u', 'p', 't', 'k', 'b', 'd', 'g', 's', 'm', 'n', 'l', 'r']) syms.add(s);
      const keys = [...syms].sort((a, b) => (P.isV(a) - P.isV(b)) || a.localeCompare(b));
      h += `<div class="answer"><span class="ipa" style="font-size:20px">*</span><input id="guess" autocomplete="off" spellcheck="false" placeholder="type or tap sounds"><button class="primary" id="btn-submit">Check</button><button id="btn-hint" title="Costs 10 points">Hint</button><button id="btn-skip">Skip</button></div>
        <div class="ipakb">${keys.map(k => `<button data-key="${UI.esc(k)}">${UI.esc(k)}</button>`).join('')}<button data-key="ː" title="long">ː</button><button data-key="⌫" title="delete">⌫</button></div><div id="err" class="note bad"></div>`;
    } else {
      const truth = X.lex[mi].form;
      const forms = new Map(pz.kids.map(L => [L.id, L.lex[mi].form]));
      const machine = I.reconstruct(forms, I.trueTree(w, w.leaves));
      const pts = Math.max(0, pz.score - pz.hints * 10);
      h += `<div class="verdict ${pz.score >= 80 ? 'ok' : 'no'}">You said <span class="ipa">*${UI.esc(P.str(pz.guess))}</span>. The truth is <span class="ipa" style="font-size:18px">*${UI.esc(P.str(truth))}</span> ${UI.say(truth, X)}. Closeness <b>${pz.score}</b>${pz.hints ? `, minus ${pz.hints * 10} for hints` : ''}: <b>${pts} points</b>.<br>The machine linguist guessed <span class="ipa">*${UI.esc(P.str(machine.form))}</span> (${I.score(machine.form, truth)}).</div>`;
      h += '<p class="note">How each descendant got there:</p><table class="ptable">';
      for (const L of pz.kids) {
        const { steps } = UI.stepsBetween(X.lex[mi], L.lex[mi]);
        h += `<tr><td>${UI.langLink(L)}</td><td><div class="trace"><span class="step">*${UI.ipa(truth)}</span> ${steps.map(s => `<span class="arrow">→</span><span class="step">${UI.ipa(s.form)} <span class="rl">${UI.esc((s.rule || s.what).toLowerCase())}</span></span>`).join(' ') || '<span class="rl">unchanged</span>'}</div></td></tr>`;
      }
      h += `</table><button class="primary" id="btn-next">Next puzzle</button>`;
    }
    return h;
  }

  function renderLaw() {
    const w = app.world, pz = puzzle;
    const sounds = pz.r.map.map(p => p[0]).join(' ');
    let h = `<h3>Where did ${UI.esc(sounds)} change?</h3>
      <p class="note">Around year ${MT.yearOf(pz.r.t)}, ${UI.esc(UI.name(pz.L))} went through a sound change affecting ${UI.esc(sounds)}. Some words changed and some did not. Which rule explains all of them? (V vowel, C consonant, # edge of the word, ∅ nothing.)</p>
      <table class="ptable"><tr><th>Meaning</th><th>Before</th><th>After</th></tr>`;
    for (const d of pz.data) h += `<tr><td>‘${UI.esc(w.meanings[d.mi].gloss)}’</td>${wordCell(d.a, pz.L)}${wordCell(d.b, pz.L)}</tr>`;
    h += '</table><div class="choices">';
    for (const o of pz.options) {
      const cls = pz.done ? (o === pz.right ? 'right' : o === pz.pick ? 'wrong' : '') : '';
      h += `<button class="${cls} ipa" data-opt="${UI.esc(o)}" ${pz.done ? 'disabled' : ''}>${UI.esc(o)}</button>`;
    }
    h += '</div>';
    if (pz.done) {
      const ok = pz.pick === pz.right;
      h += `<div class="verdict ${ok ? 'ok' : 'no'}">${ok ? 'Right.' : 'Not quite.'} This was <b>${UI.esc(pz.r.name.toLowerCase())}</b> in ${UI.langLink(pz.L)}. It changed ${pz.r.changed.length} words in all. ${ok ? '<b>100 points</b>.' : 'Look for the words that kept their sound: they show where the rule could not apply.'}</div><button class="primary" id="btn-next">Next puzzle</button>`;
    }
    return h;
  }

  function renderLoan() {
    const w = app.world, pz = puzzle;
    let h = `<h3>Which ${UI.esc(pz.L.name)} word is a loan?</h3>
      <p class="note">${UI.esc(pz.L.name)} is shown with its two closest relatives. Five of its words were inherited and match theirs through regular sound correspondences. One was borrowed from a more distant language. Click the ${UI.esc(pz.L.name)} word you suspect.</p>
      <table class="ptable"><tr><th>Meaning</th><th>${UI.esc(pz.L.name)}</th>${pz.sis.map(S => `<th>${UI.esc(S.name)}</th>`).join('')}</tr>`;
    for (const mi of pz.rows) {
      const wd = pz.L.lex[mi];
      const cls = pz.done ? (mi === pz.loan ? ' style="background:#e3ecd9"' : mi === pz.pick ? ' style="background:#f3dcd3"' : '') : '';
      h += `<tr${cls}><td>‘${UI.esc(w.meanings[mi].gloss)}’</td><td><button class="word ipa" data-pickmi="${mi}" ${pz.done ? 'disabled' : ''} style="font-size:17px">${UI.esc(P.str(wd.form))}</button></td>${pz.sis.map(S => wordCell(S.lex[mi].form, S)).join('')}</tr>`;
    }
    h += '</table>';
    if (pz.done) {
      const wd = pz.L.lex[pz.loan], src = w.langs[wd.src];
      const ok = pz.pick === pz.loan;
      h += `<div class="verdict ${ok ? 'ok' : 'no'}">${ok ? 'Caught it. <b>100 points</b>.' : 'That one is inherited.'} ‘${UI.esc(w.meanings[pz.loan].gloss)}’ <span class="ipa">${UI.esc(P.str(wd.form))}</span> was borrowed from ${UI.langLink(src)} <span class="ipa">${UI.esc(P.str(wd.srcForm || wd.form))}</span> in year ${MT.yearOf(wd.t)}${wd.why === 'substrate' ? ', when speakers of that language switched over' : ''}. The relatives still have their own words.</div><button class="primary" id="btn-next">Next puzzle</button>`;
    }
    return h;
  }

  function renderOdd() {
    const w = app.world, pz = puzzle;
    let h = `<h3>Which language is not part of the branch?</h3>
      <p class="note">Three of these four languages descend from one ancestor that the fourth does not. Compare the words, and look for shared sound changes rather than shared words, since words can be borrowed.</p>
      <table class="ptable"><tr><th>Meaning</th>${pz.langs.map(L => `<th>${UI.esc(L.name)}</th>`).join('')}</tr>`;
    for (const mi of pz.rows) h += `<tr><td>‘${UI.esc(w.meanings[mi].gloss)}’</td>${pz.langs.map(L => wordCell(L.lex[mi].form, L)).join('')}</tr>`;
    h += '</table><div class="pick">';
    for (const L of pz.langs) {
      const cls = pz.done ? (L === pz.odd ? 'right' : L === pz.pick ? 'wrong' : '') : '';
      h += `<button class="${cls}" data-pickl="${L.id}" ${pz.done ? 'disabled' : ''} style="${pz.done && L === pz.odd ? 'border-color:var(--good);background:#e3ecd9' : pz.done && L === pz.pick ? 'border-color:var(--bad);background:#f3dcd3' : ''}">${UI.esc(L.name)}</button>`;
    }
    h += '</div>';
    if (pz.done) {
      const ok = pz.pick === pz.odd;
      const shared = pz.X.rules.filter(r => r.kind !== 'stress').slice(0, 4);
      h += `<div class="verdict ${ok ? 'ok' : 'no'}">${ok ? 'Right. <b>100 points</b>.' : 'No.'} ${pz.langs.filter(L => L !== pz.odd).map(L => UI.langLink(L)).join(', ')} all descend from ${UI.langLink(pz.X)}; ${UI.langLink(pz.odd)} split off earlier.${shared.length ? ` Sound laws shared by the branch: ${shared.map(r => `<span class="rn">${UI.esc(r.name.toLowerCase())}</span> <span class="ipa">${UI.esc(r.note)}</span>`).join('; ')}.` : ''}</div><button class="primary" id="btn-next">Next puzzle</button>`;
    }
    return h;
  }

  function wire() {
    const pz = puzzle;
    const next = UI.$('#btn-next');
    if (next) next.addEventListener('click', () => { puzzle = null; render(); });
    if (pz.type === 'recon' && !pz.done) {
      const inp = UI.$('#guess');
      UI.$$('.ipakb button').forEach(b => b.addEventListener('click', () => {
        const k = b.dataset.key;
        if (k === '⌫') { const p = P.parse(inp.value); if (p && p.length) { p.pop(); inp.value = p.join(''); } else inp.value = inp.value.slice(0, -1); }
        else inp.value += k;
        inp.focus();
      }));
      const submit = () => {
        const g = P.parse(inp.value.trim());
        if (!g || !g.length) { UI.$('#err').textContent = inp.value.trim() ? 'Some of those symbols are not sounds this world knows. Use the buttons.' : 'Type a word first.'; return; }
        pz.guess = g; pz.score = I.score(g, pz.X.lex[pz.mi].form); pz.done = true;
        addScore('recon', Math.max(0, pz.score - pz.hints * 10));
        render();
      };
      UI.$('#btn-submit').addEventListener('click', submit);
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
      UI.$('#btn-hint').addEventListener('click', () => { pz.hints++; const v = inp.value; render(); UI.$('#guess').value = v; });
      UI.$('#btn-skip').addEventListener('click', () => { puzzle = null; render(); });
      inp.focus();
    }
    UI.$$('[data-opt]').forEach(b => b.addEventListener('click', () => {
      pz.pick = b.dataset.opt; pz.done = true; addScore('law', pz.pick === pz.right ? 100 : 0); render();
    }));
    UI.$$('[data-pickmi]').forEach(b => b.addEventListener('click', () => {
      pz.pick = +b.dataset.pickmi; pz.done = true; addScore('loan', pz.pick === pz.loan ? 100 : 0); render();
    }));
    UI.$$('[data-pickl]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      pz.pick = app.world.langs[+b.dataset.pickl]; pz.done = true; addScore('odd', pz.pick === pz.odd ? 100 : 0); render();
    }));
    UI.$$('[data-mode]').forEach(b => b.addEventListener('click', () => { mode = b.dataset.mode; puzzle = null; render(); }));
  }

  MT.Game = {
    init() {
      UI.on('world', () => { puzzle = null; render(); });
      UI.on('view', v => { if (v === 'game') render(); });
    },
    makers: MAKERS,
    setRng(r) { rng = r; },
  };
})(globalThis);
