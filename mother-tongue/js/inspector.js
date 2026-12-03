// Mother Tongue: the language panel. Status, ancestry, sounds, sound laws and the word list.
'use strict';
(function (G) {
  const MT = G.MT, UI = MT.UI, app = UI.app, P = MT.P;
  const SAMPLE = ['person', 'water', 'fire', 'sun', 'mother', 'two', 'eye', 'tree'];

  function inventory(L) {
    const s = new Set();
    for (const w of L.lex) for (const x of w.form) s.add(x);
    return s;
  }
  function soundSpan(sym, cls) {
    const f = P.f(sym);
    const demo = f.c ? (f.manner === 'approx' || f.manner === 'tap' ? sym + 'a' : 'a' + sym + 'a') : sym;
    return `<span class="snd ${cls || ''}" data-form="${UI.esc(demo)}" data-voice="-1" data-tip="<span class=ipa>${UI.esc(sym)}</span> ${UI.esc(P.describe(sym))}${cls === 'new' ? '<br>new since the parent language' : cls === 'gone' ? '<br>lost since the parent language' : ''}">${UI.esc(sym)}</span>`;
  }

  function consonantChart(inv, parentInv) {
    const all = new Set([...inv].concat(parentInv ? [...parentInv] : []));
    const cons = [...all].filter(s => P.isC(s));
    const places = P.PLACES.filter(p => cons.some(s => P.f(s).place === p));
    const manners = P.MANNERS.filter(m => cons.some(s => P.f(s).manner === m));
    const short = { lab: 'lab.', ldent: 'lab-den.', dent: 'dent.', alv: 'alv.', palv: 'post-alv.', pal: 'pal.', vel: 'vel.', uvu: 'uvul.', glot: 'glot.' };
    let h = '<table class="chart"><tr><th></th>' + places.map(p => `<th title="${P.PLACE_NAME[p]}">${short[p]}</th>`).join('') + '</tr>';
    for (const m of manners) {
      h += `<tr><th>${P.MANNER_NAME[m]}</th>`;
      for (const p of places) {
        const here = cons.filter(s => P.f(s).place === p && P.f(s).manner === m)
          .sort((a, b) => P.f(a).voice - P.f(b).voice || P.f(a).sec.localeCompare(P.f(b).sec));
        h += '<td>' + here.map(s => soundSpan(s, !inv.has(s) ? 'gone' : parentInv && !parentInv.has(s) ? 'new' : '')).join(' ') + '</td>';
      }
      h += '</tr>';
    }
    return h + '</table>';
  }

  function vowelChart(inv, parentInv) {
    const all = new Set([...inv].concat(parentInv ? [...parentInv] : []));
    const vs = [...all].filter(s => P.isV(s));
    const rows = [0, 1, 2, 3].filter(h => vs.some(v => P.f(v).h === h));
    const HN = ['close', 'close-mid', 'open-mid', 'open'];
    let h = '<table class="chart"><tr><th></th><th>front</th><th>central</th><th>back</th></tr>';
    for (const hh of rows) {
      h += `<tr><th>${HN[hh]}</th>`;
      for (const b of [0, 1, 2]) {
        const here = vs.filter(v => P.f(v).h === hh && P.f(v).b === b)
          .sort((x, y) => P.f(x).r - P.f(y).r || P.f(x).nas - P.f(y).nas || P.f(x).long - P.f(y).long);
        h += '<td>' + here.map(s => soundSpan(s, !inv.has(s) ? 'gone' : parentInv && !parentInv.has(s) ? 'new' : '')).join(' ') + '</td>';
      }
      h += '</tr>';
    }
    return h + '</table>';
  }

  function ruleItem(w, r, L) {
    const ex = r.changed.slice(0, 3).map(([mi, a, b]) => `<span class="ipa">${UI.esc(P.str(a))} → ${UI.esc(P.str(b))}</span> ‘${UI.esc(w.meanings[mi].gloss)}’`).join(', ');
    return `<li class="${r.areal >= 0 ? 'areal' : ''}"><span class="when">year ${MT.yearOf(r.t)}</span> · <span class="rn">${UI.esc(r.name)}</span><br><span class="nt">${UI.esc(r.note)}</span>${r.kind === 'stress' ? '' : ` <span class="dim">(${r.changed.length} words)</span>`}${ex ? `<div class="ex">${ex}</div>` : ''}${r.areal >= 0 ? `<div class="ex">caught from ${UI.langLink(w.langs[r.areal])}</div>` : ''}</li>`;
  }

  function draw() {
    const w = app.world;
    if (!w) return;
    const L = w.langs[app.sel];
    const el = UI.$('#s-lang');
    const parent = L.parent >= 0 ? w.langs[L.parent] : null;
    const anc = w.ancestors(L).reverse();
    let status;
    if (L.alive) status = `Spoken today across ${L.cells} regions. Split from ${parent ? UI.langLink(parent) : 'nothing'} in year ${MT.yearOf(L.born)}.`;
    else if (L.deathReason === 'split') status = `Spoken from year ${MT.yearOf(L.born)} until it broke up in year ${MT.yearOf(L.died)} into ${L.children.map(c => UI.langLink(w.langs[c])).join(', ')}. No one wrote it down, so every word of it is a reconstruction (hence the *).`;
    else status = `Spoken from year ${MT.yearOf(L.born)}. Died out in year ${MT.yearOf(L.died)}${L.absorbedBy >= 0 ? ` when its last speakers went over to ${UI.langLink(w.langs[L.absorbedBy])}` : ''}.`;
    if (!parent) status = (L.alive ? '' : '') + `The ancestor of the whole family, first spoken in year 0 in ${w.region(w.home % w.W, w.home / w.W | 0)}. ` + (L.deathReason === 'split' ? `It broke up in year ${MT.yearOf(L.died)} into ${L.children.map(c => UI.langLink(w.langs[c])).join(', ')}.` : '');
    const counts = { proto: 0, loan: 0, coined: 0, shift: 0 };
    for (const wd of L.lex) counts[wd.origin] = (counts[wd.origin] || 0) + 1;
    const inv = inventory(L), pinv = parent ? inventory(parent) : null;
    const nC = [...inv].filter(s => P.isC(s)).length, nV = inv.size - nC;
    // closest living relative by shared cognates
    let closest = null, best = -1;
    if (L.alive) for (const O of w.leaves) {
      if (O === L) continue;
      let s = 0;
      for (let mi = 0; mi < w.meanings.length; mi++) if (O.lex[mi].ety === L.lex[mi].ety) s++;
      if (s > best) { best = s; closest = O; }
    }
    let h = `<div class="lhead"><span class="sw" style="background:${UI.fill(L)}"></span><h3>${UI.esc(UI.name(L))}</h3>
      <button class="small" id="btn-hear" title="Hear a few words">🔊 hear it</button></div>
      <div class="crumbs">${anc.map(a => UI.langLink(a)).join(' › ')}${anc.length ? ' › ' : ''}<b>${UI.esc(UI.name(L))}</b></div>
      <p class="note" style="color:var(--ink)">${status}</p>
      <div class="stats">
        <div class="stat" data-tip="Words that go back to the first proto-language"><b>${counts.proto}</b><span>inherited</span></div>
        <div class="stat" data-tip="Words borrowed from neighbouring languages"><b>${counts.loan}</b><span>loans</span></div>
        <div class="stat" data-tip="Words made up along the way, here or in an ancestor"><b>${counts.coined}</b><span>new</span></div>
        <div class="stat" data-tip="Words that moved over from a related meaning"><b>${counts.shift}</b><span>shifted</span></div>
      </div>`;
    if (closest) h += `<p class="note">Closest living relative: ${UI.langLink(closest)}, sharing ${Math.round(100 * best / w.meanings.length)}% of its basic words as cognates.</p>`;
    h += `<h2>Sounds</h2><p class="note">${nC} consonants and ${nV} vowels. Stress falls on ${P.STRESS_NAME[L.stress]}.${parent ? ' <span style="color:var(--accent)">Red</span>: new since ' + UI.esc(UI.name(parent)) + '; struck out: lost.' : ''} Click a sound to hear it.</p>`;
    h += consonantChart(inv, pinv) + vowelChart(inv, pinv);
    // sound laws, oldest first, grouped by the language they happened in
    h += `<h2>Sound laws</h2><p class="note">Every regular change on the way from ${UI.esc(UI.name(w.root))} to ${UI.esc(UI.name(L))}, in order. Each one applied to every word at once.</p><ul class="rules">`;
    let n = 0;
    for (const X of [...anc, L]) {
      if (!X.rules.length) continue;
      h += `<li class="grp">${X === L ? 'In ' + UI.esc(UI.name(L)) + ' itself' : 'Inherited from ' + UI.langLink(X)} <span class="dim">(years ${MT.yearOf(X.born)}–${MT.yearOf(X.died ?? w.t)})</span></li>`;
      for (const r of X.rules) { h += ruleItem(w, r, X); n++; }
    }
    if (!n) h += '<li class="dim">None yet.</li>';
    h += '</ul>';
    h += `<h2>Words</h2><p class="note">${L.alive ? '' : 'Reconstructed forms at the time it ' + (L.deathReason === 'split' ? 'broke up' : 'died out') + '. '}<sup style="color:#8a5a26">L</sup> loan, <sup style="color:#8a5a26">N</sup> new word, <sup style="color:#8a5a26">S</sup> shifted meaning. Click a word to follow it through the family.</p><div class="wordlist">`;
    for (let mi = 0; mi < w.meanings.length; mi++) {
      const wd = L.lex[mi];
      const mark = wd.origin === 'loan' ? 'L' : wd.origin === 'coined' ? 'N' : wd.origin === 'shift' ? 'S' : '';
      h += `<div data-meaning="${mi}"><span class="g">${UI.esc(w.meanings[mi].gloss)}</span><span class="ipa">${L.alive ? '' : '*'}${UI.esc(P.str(wd.form))}</span>${mark ? `<sup>${mark}</sup>` : ''}</div>`;
    }
    h += '</div>';
    el.innerHTML = h;
    UI.$('#btn-hear').addEventListener('click', () => {
      MT.Synth.sequence(SAMPLE.map(k => ({ form: L.lex[w.meaningIndex(k)].form, opts: UI.voice(L) })), { gap: 0.22 });
    });
  }

  MT.Inspector = { init() { UI.on('world', draw); UI.on('select', draw); } };
})(globalThis);
