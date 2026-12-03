// Mother Tongue: the family tree drawn against time, with every sound change marked on its branch.
'use strict';
(function (G) {
  const MT = G.MT, UI = MT.UI, app = UI.app, P = MT.P;
  let svg, timeLine = null, geom = null;

  function draw() {
    const w = app.world;
    if (!w || app.view !== 'tree') return;
    svg = UI.$('#tree');
    const wrap = UI.$('#tree-wrap');
    const W = Math.max(560, wrap.clientWidth - 4);
    const { ys, rows } = UI.treeLayout(w);
    const rowH = 30, top = 34, left = 16, right = 168;
    const H = top + rows * rowH + 20;
    const T = w.t;
    const x = t => left + (t / T) * (W - left - right);
    const y = r => top + r * rowH + rowH / 2;
    geom = { x, top, H };
    svg.setAttribute('width', W); svg.setAttribute('height', H);
    svg.innerHTML = '';
    // axis
    const ax = UI.svg('g', { class: 'axis' }, svg);
    for (let yr = 0; yr <= MT.yearOf(T); yr += 500) {
      const t = yr / MT.YEARS_PER_TICK;
      UI.svg('line', { x1: x(t), x2: x(t), y1: top - 8, y2: H - 10 }, ax);
      const tx = UI.svg('text', { x: x(t), y: top - 14, 'text-anchor': 'middle' }, ax);
      tx.textContent = yr === 0 ? 'year 0' : yr;
    }
    const showTicks = UI.$('#opt-ticks').checked;
    const sel = app.sel;
    const lineage = new Set(w.lineage(w.langs[sel]).map(L => L.id));
    for (const L of w.langs) {
      const yy = y(ys.get(L.id));
      const end = L.died == null ? T : L.died;
      const on = lineage.has(L.id) || L.id === sel;
      const g = UI.svg('g', { class: 'branch', 'data-lang': L.id }, svg);
      // connector from the parent's split point
      if (L.parent >= 0) {
        const Pp = w.langs[L.parent];
        UI.svg('line', { x1: x(L.born), x2: x(L.born), y1: y(ys.get(Pp.id)), y2: yy, stroke: UI.mid(Pp), 'stroke-width': lineage.has(L.id) ? 2.5 : 1.5, opacity: 0.8 }, g);
      }
      UI.svg('line', { x1: x(L.born), x2: x(end), y1: yy, y2: yy, stroke: UI.mid(L), 'stroke-width': on ? 5 : L.alive ? 3.5 : 2.5, 'stroke-linecap': 'round', opacity: L.deathReason === 'absorbed' ? 0.55 : 1 }, g);
      // fat invisible hit area
      UI.svg('line', { x1: x(L.born), x2: x(end), y1: yy, y2: yy, stroke: 'transparent', 'stroke-width': 14 }, g);
      if (L.deathReason === 'absorbed') {
        const tx = UI.svg('text', { x: x(end) + 4, y: yy + 4, fill: UI.ink(L), 'font-size': 12 }, g);
        tx.textContent = '✝';
      }
      // label
      const label = UI.svg('text', { class: 'lname' + (L.proto ? ' proto' : ''), 'data-lang': L.id }, g);
      if (L.alive || L.deathReason === 'absorbed') {
        label.setAttribute('x', x(end) + (L.alive ? 8 : 18)); label.setAttribute('y', yy + 4);
      } else {
        label.setAttribute('x', x(L.born) + 4); label.setAttribute('y', yy - 9);
      }
      label.setAttribute('fill', L.proto ? 'var(--muted)' : UI.ink(L));
      if (L.id === sel) label.setAttribute('font-weight', '700');
      label.textContent = UI.name(L);
      // sound changes
      if (showTicks) for (let k = 0; k < L.rules.length; k++) {
        const r = L.rules[k];
        const tip = `<b>${UI.esc(r.name)}</b> in ${UI.esc(UI.name(L))}, year ${MT.yearOf(r.t)}<br><span class=ipa>${UI.esc(r.note)}</span><br>${r.kind === 'stress' ? 'no word changes shape yet' : r.changed.length + ' words changed' + (r.changed.length ? ', e.g. <span class=ipa>' + UI.esc(P.str(r.changed[0][1])) + ' → ' + UI.esc(P.str(r.changed[0][2])) + '</span>' : '')}${r.areal >= 0 ? '<br>caught from ' + UI.esc(UI.name(w.langs[r.areal])) : ''}`;
        UI.svg('line', { class: 'tick', x1: x(r.t), x2: x(r.t), y1: yy - 6, y2: yy + 6, stroke: r.areal >= 0 ? '#b2742f' : 'var(--ink)', 'stroke-width': 2, 'data-tip': tip }, g);
      }
    }
    timeLine = UI.svg('line', { x1: x(app.t), x2: x(app.t), y1: top - 8, y2: H - 10, stroke: 'var(--accent)', 'stroke-width': 1.5, 'stroke-dasharray': '4 3' }, svg);
  }
  function moveTime() {
    if (!timeLine || !geom) return;
    timeLine.setAttribute('x1', geom.x(app.t)); timeLine.setAttribute('x2', geom.x(app.t));
  }

  MT.TreeView = {
    init() {
      UI.on('world', draw);
      UI.on('select', draw);
      UI.on('time', moveTime);
      UI.on('view', v => { if (v === 'tree') draw(); });
      UI.$('#opt-ticks').addEventListener('change', draw);
      addEventListener('resize', () => { if (app.view === 'tree') draw(); });
    },
  };
})(globalThis);
