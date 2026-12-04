// Mother Tongue: start-up, the timeline, the seed, the views and the chronicle.
'use strict';
(function (G) {
  const MT = G.MT, UI = MT.UI, app = UI.app;
  let playing = false, playTimer = 0;

  function grow(seed) {
    seed = String(seed || MT.randomSeedName()).trim().slice(0, 60) || MT.randomSeedName();
    UI.$('#busy').hidden = false;
    UI.$('#seed').value = seed;
    setPlaying(false);
    setTimeout(() => {
      const w = new MT.World(seed).run();
      app.world = w;
      app.t = w.t;
      app.analysis = null;
      // start with the biggest living language selected, and a meaning that shows something interesting
      app.sel = w.leaves.slice().sort((a, b) => b.cells - a.cells)[0].id;
      app.mi = w.meaningIndex('water');
      const yr = UI.$('#year');
      yr.max = w.t; yr.value = w.t;
      timeLabel();
      UI.store.set('seed', seed);
      try { history.replaceState(null, '', '#' + encodeURIComponent(seed)); } catch (e) { /* some browsers refuse on file:// */ }
      document.title = 'Mother Tongue · ' + w.displayName(w.root);
      UI.emit('world', w);
      UI.emit('select', app.sel);
      chronicle();
      UI.$('#busy').hidden = true;
    }, 20);
  }

  function timeLabel() { UI.$('#year-label').textContent = UI.year(app.t); }

  function setPlaying(on) {
    playing = on;
    UI.$('#btn-play').textContent = on ? '❚❚' : '▶';
    clearInterval(playTimer);
    if (on) {
      if (app.t >= app.world.t) UI.setTime(0);
      if (app.view !== 'map' && app.view !== 'tree') UI.showView('map');
      playTimer = setInterval(() => {
        if (app.t >= app.world.t) { setPlaying(false); return; }
        UI.setTime(app.t + 1);
      }, 110);
    }
  }

  function linkify(text, ids) {
    const w = app.world;
    let out = UI.esc(text);
    const langs = ids.map(id => w.langs[id]);
    langs.sort((a, b) => UI.name(b).length - UI.name(a).length);
    for (const L of langs) {
      for (const nm of [UI.name(L), L.name]) {
        const re = new RegExp('(^|[^\\w>-])(' + nm.replace(/-/g, '\\-') + ')(?![\\w<-])');
        if (re.test(out)) { out = out.replace(re, `$1<a class="lk" data-lang="${L.id}" style="color:${UI.ink(L)}">$2</a>`); break; }
      }
    }
    return out;
  }

  function chronicle() {
    const w = app.world;
    const show = new Set(UI.$$('#s-chron [data-ev]').filter(c => c.checked).map(c => c.dataset.ev));
    show.add('origin'); show.add('end');
    const items = w.events.filter(e => show.has(e.type));
    UI.$('#chron').innerHTML = items.map(e => `<li class="${e.type}${e.t > app.t ? ' future' : ''}" data-t="${e.t}"><span class="when">Year ${MT.yearOf(e.t)}</span>${linkify(e.text, e.langs)}</li>`).join('');
  }
  function chronTime() {
    UI.$$('#chron li').forEach(li => li.classList.toggle('future', +li.dataset.t > app.t));
  }

  function init() {
    UI.initDelegates();
    // show the view before the views draw themselves, so they can measure their size
    UI.on('view', v => {
      UI.$$('#views button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
      UI.$$('.view').forEach(el => el.classList.toggle('on', el.id === 'v-' + v));
    });
    MT.MapView.init(); MT.TreeView.init(); MT.WordsView.init(); MT.Inspector.init(); MT.CompView.init(); MT.Game.init();
    UI.on('time', () => { UI.$('#year').value = app.t; timeLabel(); chronTime(); });
    UI.$$('#views button').forEach(b => b.addEventListener('click', () => UI.showView(b.dataset.view)));
    UI.$$('#sidetabs button').forEach(b => b.addEventListener('click', () => UI.showSide(b.dataset.side)));
    UI.$$('#s-chron [data-ev]').forEach(c => c.addEventListener('change', chronicle));
    UI.$('#year').addEventListener('input', e => { setPlaying(false); UI.setTime(+e.target.value); });
    UI.$('#btn-play').addEventListener('click', () => setPlaying(!playing));
    UI.$('#btn-go').addEventListener('click', () => grow(UI.$('#seed').value));
    UI.$('#seed').addEventListener('keydown', e => { if (e.key === 'Enter') grow(UI.$('#seed').value); });
    UI.$('#btn-new').addEventListener('click', () => grow(MT.randomSeedName()));
    UI.$('#chron').addEventListener('click', e => {
      const li = e.target.closest('li');
      if (li && !e.target.closest('[data-lang]')) { setPlaying(false); UI.setTime(+li.dataset.t); }
    });
    addEventListener('keydown', e => {
      if (e.target.closest('input, select, textarea')) return;
      if (e.key === ' ') { e.preventDefault(); setPlaying(!playing); }
      else if (e.key === 'ArrowRight') { setPlaying(false); UI.setTime(app.t + 1); }
      else if (e.key === 'ArrowLeft') { setPlaying(false); UI.setTime(app.t - 1); }
      else if (/^[1-5]$/.test(e.key)) UI.showView(['map', 'tree', 'words', 'comp', 'game'][+e.key - 1]);
    });
    let seed = '';
    try { seed = decodeURIComponent(location.hash.slice(1)); } catch (e) { seed = ''; }
    grow(seed || UI.store.get('seed', '') || MT.randomSeedName());
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(globalThis);
