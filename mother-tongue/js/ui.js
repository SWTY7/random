// Mother Tongue: shared UI state and helpers. Views listen for 'world', 'time', 'select', 'meaning' and 'view'.
'use strict';
(function (G) {
  const MT = G.MT, P = MT.P;
  const UI = MT.UI = {};
  const app = UI.app = { world: null, t: 0, sel: 0, mi: 0, view: 'map', analysis: null };
  const handlers = {};
  UI.on = (ev, fn) => (handlers[ev] = handlers[ev] || []).push(fn);
  UI.emit = (ev, arg) => { for (const fn of handlers[ev] || []) fn(arg); };

  UI.$ = sel => document.querySelector(sel);
  UI.$$ = sel => [...document.querySelectorAll(sel)];
  UI.esc = MT.esc;

  // ---- colours: hue comes from the language's place in the tree, so relatives look alike
  UI.fill = (L, a) => MT.hsl(((L.hue % 360) + 360) % 360, 50, L.alive ? 66 : 74, a);
  UI.ink = L => MT.hsl(((L.hue % 360) + 360) % 360, 45, 32);
  UI.mid = L => MT.hsl(((L.hue % 360) + 360) % 360, 48, 50);

  UI.name = L => app.world.displayName(L);
  UI.year = t => 'Year ' + MT.yearOf(t);

  // ---- snippets
  UI.ipa = form => `<span class="ipa">${UI.esc(P.str(form))}</span>`;
  UI.say = (form, L, label) => `<button class="say" data-form="${UI.esc(P.str(form))}" data-voice="${L ? L.id : -1}" title="Listen" aria-label="Listen">${label || '🔊'}</button>`;
  UI.langLink = L => `<a class="lk" data-lang="${L.id}" style="color:${UI.ink(L)}">${UI.esc(UI.name(L))}</a>`;
  UI.meaningLink = mi => `<a class="lk" data-meaning="${mi}">‘${UI.esc(app.world.meanings[mi].gloss)}’</a>`;
  UI.voice = L => L ? MT.Synth.voiceFor(L) : { f0: 120, rate: 1 };
  UI.play = (form, L) => MT.Synth.play(typeof form === 'string' ? P.parse(form) : form, UI.voice(L));

  // ---- the selected language and time
  UI.select = id => {
    if (id == null || !app.world.langs[id]) return;
    app.sel = id;
    UI.emit('select', id);
  };
  UI.setTime = t => {
    t = MT.clamp(Math.round(t), 0, app.world.t);
    if (t === app.t) return;
    app.t = t;
    UI.emit('time', t);
  };
  UI.setMeaning = mi => { app.mi = mi; UI.emit('meaning', mi); };
  UI.showView = v => { app.view = v; UI.emit('view', v); };
  UI.showSide = s => {
    UI.$$('#sidetabs button').forEach(b => b.classList.toggle('on', b.dataset.side === s));
    UI.$$('.sidepane').forEach(p => p.classList.toggle('on', p.id === 's-' + s));
  };
  // Which language was spoken at time t by the lineage of L (L itself or an ancestor)
  UI.atTime = (L, t) => {
    const w = app.world;
    if (L.born > t) return null;
    return L;
  };

  // ---- tooltip
  const tip = () => UI.$('#tip');
  UI.showTip = (html, x, y) => {
    const el = tip();
    el.innerHTML = html;
    el.hidden = false;
    const r = el.getBoundingClientRect();
    let px = x + 14, py = y + 14;
    if (px + r.width > innerWidth - 6) px = x - r.width - 10;
    if (py + r.height > innerHeight - 6) py = y - r.height - 10;
    el.style.left = Math.max(4, px) + 'px'; el.style.top = Math.max(4, py) + 'px';
  };
  UI.hideTip = () => { tip().hidden = true; };

  // ---- delegated behaviour: listen buttons, links, tooltips
  UI.initDelegates = () => {
    document.addEventListener('click', e => {
      const say = e.target.closest('[data-form]');
      if (say) { e.stopPropagation(); const v = +say.dataset.voice; UI.play(say.dataset.form, v >= 0 ? app.world.langs[v] : null); return; }
      const ll = e.target.closest('[data-lang]');
      if (ll) { e.preventDefault(); UI.select(+ll.dataset.lang); UI.showSide('lang'); return; }
      const ml = e.target.closest('[data-meaning]');
      if (ml) { e.preventDefault(); UI.setMeaning(+ml.dataset.meaning); UI.showView('words'); return; }
    });
    document.addEventListener('mouseover', e => {
      const t = e.target.closest('[data-tip]');
      if (t) UI.showTip(t.dataset.tip, e.clientX, e.clientY);
    });
    document.addEventListener('mousemove', e => {
      const t = e.target.closest('[data-tip]');
      if (t) UI.showTip(t.dataset.tip, e.clientX, e.clientY);
    });
    document.addEventListener('mouseout', e => {
      const t = e.target.closest('[data-tip]');
      if (t && !t.contains(e.relatedTarget)) UI.hideTip();
    });
  };

  // ---- storage that never throws
  UI.store = {
    get(k, d) { try { const v = localStorage.getItem('mothertongue.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('mothertongue.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };

  // ---- canvas helper
  UI.fitCanvas = cv => {
    const dpr = Math.min(2, G.devicePixelRatio || 1);
    const r = cv.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    return { w: r.width, h: r.height, dpr };
  };

  // Lay out a family tree in time: x by year, y by leaf order. Returns {pos: Map id -> {y}, order}
  UI.treeLayout = (world, filter) => {
    const ys = new Map();
    let row = 0;
    const walk = L => {
      const kids = L.children.map(c => world.langs[c]).filter(k => !filter || filter(k));
      if (!kids.length) { ys.set(L.id, row++); return ys.get(L.id); }
      const cy = kids.map(walk);
      const y = (Math.min(...cy) + Math.max(...cy)) / 2;
      ys.set(L.id, y);
      return y;
    };
    walk(world.root);
    return { ys, rows: row };
  };

  // SVG helper
  UI.svg = (tag, attrs, parent) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  };

  // Plain-language origin of a word in a language
  UI.origin = (w, L) => {
    const W = app.world;
    if (w.origin === 'loan') return `<span class="tag loan" data-tip="Borrowed from ${UI.esc(UI.name(W.langs[w.src]))} (${UI.esc(P.str(w.srcForm || w.form))}) in year ${MT.yearOf(w.t)}${w.why === 'substrate' ? ', from speakers who switched language' : ''}">loan · ${UI.esc(W.langs[w.src].name)}</span>`;
    if (w.origin === 'coined') return `<span class="tag coined" data-tip="A new word, first used in ${UI.esc(UI.name(W.langs[w.lang]))} around year ${MT.yearOf(w.t)}">new · ${MT.yearOf(w.t)}</span>`;
    if (w.origin === 'shift') return `<span class="tag shift" data-tip="Originally the word for ‘${UI.esc(W.meanings[w.from].gloss)}’; its meaning drifted around year ${MT.yearOf(w.t)}">from ‘${UI.esc(W.meanings[w.from].gloss)}’</span>`;
    return `<span class="tag">inherited</span>`;
  };
  // The full history of a word, step by step
  UI.trace = w => {
    const W = app.world;
    const steps = W.wordHistory(w);
    const parts = [];
    for (const h of steps) {
      if (h.what === 'proto') parts.push(`<span class="step">*${UI.ipa(h.form)} <span class="rl">${UI.esc(UI.name(W.root))}</span></span>`);
      else if (h.what === 'coined') parts.push(`<span class="step">${UI.ipa(h.form)} <span class="rl">coined in ${UI.esc(UI.name(W.langs[h.lang]))}, ${MT.yearOf(h.t)}</span></span>`);
      else if (h.what === 'loan') parts.push(`<span class="arrow">⇒</span><span class="step">${UI.ipa(h.form)} <span class="rl">borrowed into ${UI.esc(UI.name(W.langs[h.lang]))}, ${MT.yearOf(h.t)}</span></span>`);
      else if (h.what === 'shift') parts.push(`<span class="arrow">⇒</span><span class="step"><span class="rl">meaning drifts from ‘${UI.esc(W.meanings[h.from].gloss)}’ in ${UI.esc(UI.name(W.langs[h.lang]))}, ${MT.yearOf(h.t)}</span></span>`);
      else parts.push(`<span class="arrow">→</span><span class="step" data-tip="${UI.esc(h.rule)}: <span class=ipa>${UI.esc(h.note)}</span><br>${UI.esc(UI.name(W.langs[h.lang]))}, year ${MT.yearOf(h.t)}">${UI.ipa(h.form)} <span class="rl">${UI.esc(h.rule.toLowerCase())}</span></span>`);
    }
    return `<div class="trace">${parts.join(' ')}</div>`;
  };
})(globalThis);
