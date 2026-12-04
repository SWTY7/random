// Mother Tongue: one meaning across the whole family. The etymology tree shows the word at every node,
// coloured by where it comes from; the table below traces every living form back step by step.
'use strict';
(function (G) {
  const MT = G.MT, UI = MT.UI, app = UI.app, P = MT.P;
  const ETY_COL = ['#a2452f', '#3c6a68', '#7a5a9a', '#b2742f', '#4f7a3a', '#2f5a8a', '#8a3a6a', '#6a6a2a', '#5a4632', '#2a7a7a', '#9a4a1a', '#4a4a9a'];

  // The sound-change steps between an ancestor's word and a descendant's word
  UI.stepsBetween = (anc, w) => {
    const out = [];
    for (let h = w.hist; h; h = h.prev) {
      if (h === anc.hist) return { steps: out.reverse(), inherited: true };
      out.push(h);
    }
    // replaced: keep only what happened from the replacement on
    out.reverse();
    let k = out.length - 1;
    while (k > 0 && out[k].what === 'sound') k--;
    return { steps: out.slice(k), inherited: false };
  };

  function draw() {
    const w = app.world;
    if (!w || app.view !== 'words') return;
    const mi = app.mi;
    const sel = UI.$('#meaning');
    if (+sel.value !== mi) sel.value = mi;
    const svg = UI.$('#ety');
    svg.innerHTML = '';
    // colours by etymon, most widespread first
    const count = new Map();
    for (const L of w.langs) { const e = L.lex[mi].ety; count.set(e, (count.get(e) || 0) + (L.alive ? 3 : 1)); }
    const etys = [...count.keys()].sort((a, b) => count.get(b) - count.get(a));
    const col = e => ETY_COL[etys.indexOf(e) % ETY_COL.length];
    const { ys, rows } = UI.treeLayout(w);
    const maxDepth = Math.max(...w.langs.map(L => L.depth));
    const rowH = 40, colW = 136, top = 18, left = 8;
    const width = left + (maxDepth + 1) * colW + 60, height = top + rows * rowH + 10;
    svg.setAttribute('width', width); svg.setAttribute('height', height);
    const X = L => left + L.depth * colW, Y = L => top + ys.get(L.id) * rowH + rowH / 2;
    // edges first
    for (const L of w.langs) {
      if (L.parent < 0) continue;
      const Pp = w.langs[L.parent];
      const a = Pp.lex[mi], b = L.lex[mi];
      const { steps, inherited } = UI.stepsBetween(a, b);
      const x1 = X(Pp) + 108, y1 = Y(Pp), x2 = X(L) - 2, y2 = Y(L);
      const path = `M${x1},${y1} C${x1 + 14},${y1} ${x2 - 18},${y2} ${x2},${y2}`;
      const replaced = !inherited;
      UI.svg('path', { d: path, fill: 'none', stroke: replaced ? col(b.ety) : 'var(--line2)', 'stroke-width': replaced ? 2.2 : 1.6, 'stroke-dasharray': replaced ? '5 3' : '' }, svg);
      const nSound = steps.filter(s => s.what === 'sound').length;
      const special = steps.find(s => s.what !== 'sound');
      if (nSound || special) {
        const tipParts = steps.map(s => s.what === 'sound' ? `${UI.esc(s.rule)} <span class=ipa>→ ${UI.esc(P.str(s.form))}</span>` : s.what === 'loan' ? `borrowed from ${UI.esc(UI.name(w.langs[s.src]))}` : s.what === 'coined' ? `replaced by a new word <span class=ipa>${UI.esc(P.str(s.form))}</span>` : s.what === 'shift' ? `the word for ‘${UI.esc(w.meanings[s.from].gloss)}’ takes over` : '');
        const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        const lbl = special ? (special.what === 'loan' ? '⇐' : special.what === 'coined' ? '✦' : '↷') : nSound;
        const c = UI.svg('g', { 'data-tip': `<b>${UI.esc(UI.name(Pp))} → ${UI.esc(UI.name(L))}</b><br>` + (tipParts.join('<br>') || 'no change') }, svg);
        UI.svg('circle', { cx: mx, cy: my, r: 8, fill: 'var(--card)', stroke: special ? col(b.ety) : 'var(--line2)' }, c);
        const t = UI.svg('text', { x: mx, y: my + 3.5, 'text-anchor': 'middle', 'font-size': 10, fill: 'var(--muted)', style: 'cursor:help' }, c);
        t.textContent = lbl;
      }
    }
    // nodes
    for (const L of w.langs) {
      const wd = L.lex[mi];
      const g = UI.svg('g', { 'data-form': P.str(wd.form), 'data-voice': L.id, style: 'cursor:pointer' }, svg);
      const x = X(L), y = Y(L);
      UI.svg('rect', { x, y: y - 11, width: 106, height: 22, rx: 6, fill: L.alive ? 'var(--card)' : 'var(--paper)', stroke: col(wd.ety), 'stroke-width': L.id === app.sel ? 2.5 : 1.3 }, g);
      const t = UI.svg('text', { x: x + 6, y: y + 5, 'font-size': 14, fill: col(wd.ety), style: 'font-family:var(--ipa)' }, g);
      t.textContent = (L.alive ? '' : '*') + P.str(wd.form);
      const n = UI.svg('text', { x: x + 6, y: y - 14, 'font-size': 10, fill: L.alive ? UI.ink(L) : 'var(--dim)', style: 'font-style:italic' }, g);
      n.textContent = UI.name(L);
      UI.svg('title', {}, g).textContent = 'Listen';
    }
    // table of living reflexes
    const leaves = w.leaves.slice().sort((a, b) => ys.get(a.id) - ys.get(b.id));
    const sets = new Set(leaves.map(L => L.lex[mi].ety));
    const proto = w.etyma[w.root.lex[mi].ety];
    UI.$('#words-sum').textContent = `${sets.size} different word${sets.size > 1 ? 's' : ''} among ${leaves.length} living languages`;
    let html = `<table class="reflex-table"><thead><tr><th>Language</th><th>Word</th><th>Origin</th><th>History</th></tr></thead><tbody>`;
    for (const L of leaves) {
      const wd = L.lex[mi];
      html += `<tr><td>${UI.langLink(L)}</td><td style="white-space:nowrap"><span class="ipa" style="color:${col(wd.ety)};font-size:17px">${UI.esc(P.str(wd.form))}</span> ${UI.say(wd.form, L)}<div class="dim" style="font-size:11.5px">${UI.esc(P.romanize(wd.form))}</div></td><td>${UI.origin(wd, L)}</td><td>${UI.trace(wd)}</td></tr>`;
    }
    html += '</tbody></table>';
    html += `<p class="note">The first word for ‘${UI.esc(w.meanings[mi].gloss)}’ was *<span class="ipa">${UI.esc(P.str(proto.form))}</span> ${UI.say(proto.form, w.root)} in ${UI.esc(UI.name(w.root))}. Colours group words that descend from the same source, which linguists call cognates. A dashed branch means the word was replaced there: ⇐ borrowed, ✦ newly made, ↷ taken over from a related meaning. Numbers on branches count the sound changes the word went through. Click any box to hear it.</p>`;
    UI.$('#reflexes').innerHTML = html;
  }

  MT.WordsView = {
    init() {
      const sel = UI.$('#meaning');
      UI.on('world', () => {
        const w = app.world;
        sel.innerHTML = w.meanings.map((m, i) => `<option value="${i}">${UI.esc(m.gloss)}</option>`).join('');
        draw();
      });
      sel.addEventListener('change', () => UI.setMeaning(+sel.value));
      UI.$('#btn-mprev').addEventListener('click', () => UI.setMeaning((app.mi + app.world.meanings.length - 1) % app.world.meanings.length));
      UI.$('#btn-mnext').addEventListener('click', () => UI.setMeaning((app.mi + 1) % app.world.meanings.length));
      UI.$('#btn-chorus').addEventListener('click', () => {
        const w = app.world;
        const { ys } = UI.treeLayout(w);
        const leaves = w.leaves.slice().sort((a, b) => ys.get(a.id) - ys.get(b.id));
        MT.Synth.sequence(leaves.map(L => ({ form: L.lex[app.mi].form, opts: UI.voice(L) })), { gap: 0.18 });
      });
      UI.on('meaning', draw);
      UI.on('select', draw);
      UI.on('view', v => { if (v === 'words') draw(); });
    },
  };
})(globalThis);
