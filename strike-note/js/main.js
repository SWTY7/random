/* Strike Note: tabs and the frame loop. */
(function () {
  'use strict';
  const $ = SN.$, rooms = { foundry: SN.foundry, shop: SN.shop, methods: SN.methodsUI, tower: SN.tower, notes: SN.notes };
  SN.tab = 'foundry';
  SN.go = t => {
    if (SN.tab === 'tower' && t !== 'tower') SN.tower.leave();
    SN.tab = t; for (const k in rooms) $(k).classList.toggle('on', k === t);
    for (const b of $('tabs').children) { b.classList.toggle('on', b.dataset.tab === t); if (b.dataset.tab === t) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
    if (rooms[t].show) rooms[t].show(); if (location.hash.slice(1) !== t) history.replaceState(null, '', '#' + t);
  };
  for (const k in rooms) rooms[k].init();
  $('tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) SN.go(b.dataset.tab); });
  $('volume').value = SN.store.get('volume', 0.7); SN.audio.setVolume(+$('volume').value);
  $('volume').addEventListener('input', e => { SN.audio.setVolume(+e.target.value); SN.store.set('volume', +e.target.value); });
  addEventListener('resize', () => { const r = rooms[SN.tab]; if (r.resize) r.resize(); });
  addEventListener('hashchange', () => { const t = location.hash.slice(1); if (rooms[t] && t !== SN.tab) SN.go(t); });
  SN.go(rooms[location.hash.slice(1)] ? location.hash.slice(1) : 'foundry');
  const loop = ms => { const r = rooms[SN.tab]; if (r.frame) r.frame(ms / 1000); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
})();
