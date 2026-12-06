{
  'use strict';
  const T = window.FxText, IM = window.FxImport;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- storage (every call may throw: private mode, quota, sandbox) ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };

  const DEF = { wpm: 350, mode: 'word', orp: true, chunk: 3, smart: true, ramp: true, rampFrom: 0.6, rampSec: 20,
    rampResume: false, ctx: true, theme: 'auto', font: 'serif', size: 60, psize: 22, guides: true, fade: true, proxy: false };
  const S = Object.assign({}, DEF, store.get('fx.settings', {}));
  const saveS = () => store.set('fx.settings', S);

  let lib = store.get('fx.docs', []);          // [{id, title, n, pos, added, opened, src}]
  const memText = new Map();                    // texts too big for localStorage live here for this tab
  const saveLib = () => store.set('fx.docs', lib);
  let stats = store.get('fx.stats', []);        // [{t, e, id, title, words, ms}]

  let doc = null;           // {id, title, words, flags, pre, n, pos}
  let playing = false, timer = 0, due = 0, unitEnd = 0, rampT0 = -Infinity, lastPause = 0, seg = null, freshDoc = true;

  // ---------- sample text ----------
  const SAMPLE_TITLE = 'Sample: How your eyes read';
  const SAMPLE = `Your eyes do not glide across a line of text. They jump. Each jump is called a saccade, and it lasts only a few hundredths of a second. Between jumps the eyes rest on a word for about a quarter of a second. These rests are called fixations, and almost everything you take in while reading arrives during them.

Only a small patch at the centre of your gaze sees sharply. That is why reading means moving the eyes again and again, and why a skilled reader still makes several fixations on every line. Now and then the eyes also jump backwards to check a word they passed. These regressions are normal; they are how you repair a misreading.

This reader takes a different route. Instead of moving your eyes to the words, it moves the words to your eyes. Each word appears at the same spot, lined up so that a slightly left-of-centre letter, shown in red, sits exactly between the two guide marks. Your eyes can stay still and simply receive.

Try it now. Press the space bar, or tap the screen, and let the words come to you. Use the arrow keys to change speed. If a word slips past, press Shift and the left arrow to go back to the start of the sentence.

A word of honesty. Studies of speed reading find a trade-off: as speed climbs far beyond your normal pace, understanding and memory tend to drop, partly because you can no longer glance back. So use speed as a dial, not a contest. Skim fast through things you only need the gist of, slow down for things you need to keep, and watch your own comprehension as you go.

The chunk mode shows a few words at a time, which many people find more natural at moderate speeds. The pacer mode keeps the whole page in view and moves a highlight through it, so you read in the ordinary way but at a steady rhythm, with the current line held at the same height on the screen.

When you are ready, open the library and paste something of your own, open a file, or fetch an article from a link.`;

  // ---------- documents ----------
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function addDoc(title, text, src) {
    text = String(text || '');
    const tok = T.tokenize(text);
    if (!tok.words.length) { toast('There is no readable text in that.'); return false; }
    const id = newId(), now = Date.now();
    const meta = { id, title: (title || '').trim().slice(0, 160) || firstWords(tok.words), n: tok.words.length, pos: 0, added: now, opened: now, src: src || '' };
    if (!store.set('fx.doc.' + id, text)) {
      memText.set(id, text);
      toast('This text is too big to keep in the browser, so it will be gone when you close the tab.');
    }
    lib.unshift(meta);
    if (!saveLib()) { /* library list itself failed; keep going in memory */ }
    openDoc(id, tok);
    return true;
  }
  const firstWords = w => w.slice(0, 6).join(' ') + (w.length > 6 ? '…' : '');

  function openDoc(id, tok) {
    const meta = lib.find(d => d.id === id);
    if (!meta) return;
    const text = memText.has(id) ? memText.get(id) : store.get('fx.doc.' + id, null);
    if (text == null) { toast('That text is no longer stored in this browser.'); lib = lib.filter(d => d.id !== id); saveLib(); renderLib(); return; }
    pause();
    tok = tok || T.tokenize(text);
    doc = { id, title: meta.title, words: tok.words, flags: tok.flags, n: tok.words.length, pos: Math.min(meta.pos || 0, Math.max(0, tok.words.length - 1)) };
    doc.pre = T.prefix(doc.words, doc.flags, S.smart);
    meta.opened = Date.now(); meta.n = doc.n;
    lib.sort((a, b) => b.opened - a.opened); saveLib();
    store.set('fx.last', id);
    freshDoc = true;
    pacerWin = null;
    $('#docTitle').textContent = doc.title; $('#docTitle').title = doc.title;
    $('#prog').max = Math.max(0, doc.n - 1);
    renderAll();
  }

  let posSaveT = 0;
  function savePos(now) {
    if (!doc) return;
    const go = () => { const m = lib.find(d => d.id === doc.id); if (m) { m.pos = doc.pos; saveLib(); } };
    clearTimeout(posSaveT);
    if (now) go(); else posSaveT = setTimeout(go, 800);
  }

  // ---------- timing ----------
  function curWpm() {
    if (!S.ramp) return S.wpm;
    const f = Math.min(1, (performance.now() - rampT0) / (S.rampSec * 1000));
    return Math.round(S.wpm * (S.rampFrom + (1 - S.rampFrom) * Math.max(0, f)));
  }
  const unitSize = () => S.mode === 'word' ? 1 : S.chunk;
  const unitAt = i => [i, T.chunkEnd(doc.words, doc.flags, i, unitSize())];

  function play() {
    if (!doc || playing) return;
    if (doc.pos >= doc.n - 1 && unitAt(doc.pos)[1] >= doc.n) doc.pos = 0;
    playing = true;
    if (S.ramp && (S.rampResume || freshDoc || Date.now() - lastPause > 30000)) rampT0 = performance.now();
    freshDoc = false;
    seg = { t: Date.now(), words: 0 };
    document.body.classList.add('playing');
    $('#bPlay').setAttribute('aria-label', 'Pause');
    due = performance.now();
    step();
  }

  function step() {
    const [a, b] = unitAt(doc.pos);
    unitEnd = b;
    renderUnit(a, b);
    const w = curWpm();
    const dur = (doc.pre[b] - doc.pre[a]) * 60000 / w;
    const now = performance.now();
    if (due < now - 250) due = now;          // we were throttled or stalled: don't race to catch up
    due += dur;
    timer = setTimeout(advance, Math.max(0, due - now));
    showRamp(w);
  }

  function advance() {
    if (!playing) return;
    seg.words += unitEnd - doc.pos;
    doc.pos = unitEnd;
    if (doc.pos >= doc.n) { doc.pos = doc.n - 1; finish(); return; }
    renderProgress();
    savePos();
    step();
  }

  function pause() {
    if (!playing) return;
    playing = false;
    clearTimeout(timer);
    lastPause = Date.now();
    logSeg();
    document.body.classList.remove('playing');
    $('#bPlay').setAttribute('aria-label', 'Play');
    $('#ramp').hidden = true;
    savePos(true);
    renderAll();
  }

  function finish() {
    const words = seg ? seg.words : 0, ms = seg ? Date.now() - seg.t : 0;
    pause();
    if (words > 20 && ms > 0) toast(`Finished. ${words.toLocaleString()} words at ${Math.round(words / (ms / 60000))} wpm.`);
    else toast('Finished.');
  }

  const toggle = () => playing ? pause() : play();

  function seek(i, keepPlaying) {
    if (!doc) return;
    i = Math.max(0, Math.min(doc.n - 1, i | 0));
    if (playing && keepPlaying) {
      clearTimeout(timer);
      doc.pos = i; due = performance.now(); renderProgress(); step();
    } else {
      pause();
      doc.pos = i; renderAll();
    }
    savePos();
  }

  function showRamp(w) {
    const el = $('#ramp');
    const ramping = S.ramp && w < S.wpm - 1;
    el.hidden = !ramping || S.mode === 'pacer';
    if (ramping) el.textContent = `Ramping up: ${w} of ${S.wpm} wpm`;
    $('#wpmOut').innerHTML = `<b>${ramping ? w : S.wpm}</b> wpm`;
  }

  // ---------- stats ----------
  function logSeg() {
    if (!seg || !doc) return;
    const now = Date.now(), ms = now - seg.t, words = seg.words;
    seg = null;
    if (words < 5 || ms < 2000) return;
    const last = stats[stats.length - 1];
    if (last && last.id === doc.id && now - ms - last.e < 120000) { last.words += words; last.ms += ms; last.e = now; }
    else stats.push({ t: now - ms, e: now, id: doc.id, title: doc.title, words, ms });
    if (stats.length > 3000) stats = stats.slice(-3000);
    store.set('fx.stats', stats);
  }

  // ---------- rendering ----------
  let measureCtx = null, readFont = '';
  function textW(s, px) {
    if (!s) return 0;
    measureCtx = measureCtx || document.createElement('canvas').getContext('2d');
    measureCtx.font = `${px}px ${readFont}`;
    return measureCtx.measureText(s).width;
  }

  function renderUnit(a, b) {
    if (S.mode === 'pacer') { pacerShow(a, b); return; }
    const el = $('#word'), [L, P, R] = el.children;
    let l = '', p, r = '';
    if (b - a === 1 && S.orp) {
      const o = T.orp(doc.words[a]);
      l = o.ch.slice(0, o.i).join(''); p = o.ch[o.i]; r = o.ch.slice(o.i + 1).join('');
      el.className = 'orp';
    } else {
      p = doc.words.slice(a, b).join(' ');
      el.className = '';
    }
    L.textContent = l; P.textContent = p; R.textContent = r;
    // shrink only words that would not fit
    const avail = $('#stage').clientWidth * 0.94 / 2, px = S.size;
    const pw = textW(p, px) / 2, need = Math.max(textW(l, px) + pw, textW(r, px) + pw);
    el.style.fontSize = need > avail ? Math.floor(px * avail / need) + 'px' : '';
  }

  function renderCtx() {
    const el = $('#ctx');
    if (!doc || playing || !S.ctx || S.mode === 'pacer') { el.hidden = true; return; }
    const [a, b] = unitAt(doc.pos);
    let s = T.sentenceStart(doc.flags, doc.pos), e = T.nextSentence(doc.flags, doc.pos);
    if (e - s > 60) { s = Math.max(s, doc.pos - 25); e = Math.min(e, doc.pos + 35); }
    let h = '';
    for (let i = s; i < e; i++) h += `<span data-i="${i}"${i >= a && i < b ? ' class="on"' : ''}>${esc(doc.words[i])}</span> `;
    el.innerHTML = h;
    el.hidden = false;
  }

  // pacer: renders a window of paragraphs around the position, moves the highlight, keeps the line at one height
  let pacerWin = null, pacerOn = [], pacerTop = -1;
  function pacerBuild(i) {
    const n = doc.n, f = doc.flags;
    let a = Math.max(0, i - 400); while (a > 0 && !(f[a] & T.PARA)) a--;
    let b = Math.min(n, i + 1200); while (b < n && !(f[b] & T.PARA)) b++;
    let h = '<p>';
    for (let k = a; k < b; k++) {
      if (k > a && (f[k] & T.PARA)) h += '</p><p>';
      h += `<span data-i="${k}">${esc(doc.words[k])}</span> `;
    }
    $('#ptext').innerHTML = h + '</p>';
    pacerWin = { a, b, spans: $$('#ptext span') };
    pacerOn = []; pacerTop = -1;
  }
  function pacerShow(a, b) {
    if (!pacerWin || a < pacerWin.a || b > pacerWin.b || (b > pacerWin.b - 60 && pacerWin.b < doc.n)) pacerBuild(a);
    const W = pacerWin;
    for (const s of pacerOn) s.classList.remove('on');
    pacerOn = [];
    for (let k = a; k < b; k++) { const s = W.spans[k - W.a]; s.classList.add('on'); pacerOn.push(s); }
    const first = pacerOn[0];
    if (!first) return;
    const top = first.offsetTop;
    if (top !== pacerTop) {
      const v = $('#vPacer');
      const smooth = pacerTop >= 0 && Math.abs(top - pacerTop) < v.clientHeight && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      v.scrollTo({ top: top - v.clientHeight * 0.38, behavior: smooth ? 'smooth' : 'auto' });
      pacerTop = top;
    }
  }

  function renderProgress() {
    if (!doc) { $('#meta').textContent = ''; return; }
    const p = $('#prog');
    p.value = doc.pos;
    const pct = doc.n > 1 ? doc.pos / (doc.n - 1) * 100 : 0;
    p.style.setProperty('--pct', pct + '%');
    const left = (doc.pre[doc.n] - doc.pre[doc.pos]) * 60000 / S.wpm;
    $('#meta').textContent = `${Math.floor(pct)}% · ${fmtDur(left)} left · ${doc.n.toLocaleString()} words`;
  }

  function fmtDur(ms) {
    const m = Math.round(ms / 60000);
    if (m < 1) return '<1 min';
    if (m < 60) return m + ' min';
    return Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') + ' min';
  }

  function renderAll() {
    const has = !!doc;
    $('#empty').hidden = has;
    $('#ctrl').style.visibility = has ? '' : 'hidden';
    $('#vFlash').hidden = !has || S.mode === 'pacer';
    $('#vPacer').hidden = !has || S.mode !== 'pacer';
    if (!has) { $('#docTitle').textContent = ''; return; }
    renderUnit(...unitAt(doc.pos));
    renderCtx();
    renderProgress();
    if (!playing) $('#wpmOut').innerHTML = `<b>${S.wpm}</b> wpm`;
  }

  // ---------- settings ----------
  function applySettings(changed) {
    const root = document.documentElement;
    if (S.theme === 'auto') { if (root.dataset.fxTheme) { delete root.dataset.theme; delete root.dataset.fxTheme; } }
    else { root.dataset.theme = S.theme; root.dataset.fxTheme = '1'; }
    root.dataset.font = S.font;
    root.classList.toggle('noguides', !S.guides);
    root.style.setProperty('--size', S.size + 'px');
    root.style.setProperty('--psize', S.psize + 'px');
    readFont = getComputedStyle($('#word')).fontFamily;
    $('#vPacer').classList.toggle('fade', S.fade);
    $('#wpm').value = S.wpm;
    $$('#mode button').forEach(b => { b.classList.toggle('on', b.dataset.mode === S.mode); b.setAttribute('aria-checked', b.dataset.mode === S.mode); });
    $('#chunkSel').value = S.chunk;
    $('#chunkSel').hidden = S.mode === 'word';
    $('#bOrp').setAttribute('aria-pressed', S.orp);
    $('#bOrp').hidden = S.mode !== 'word';
    // settings drawer controls
    $$('[data-k]').forEach(el => {
      const k = el.dataset.k, v = S[k];
      if (el.classList.contains('seg')) el.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
      else if (el.type === 'checkbox') el.checked = !!v;
      else el.value = v;
    });
    const out = { size: S.size + ' px', psize: S.psize + ' px', rampFrom: Math.round(S.rampFrom * 100) + '% of your speed', rampSec: S.rampSec + ' s' };
    $$('output[data-for]').forEach(o => { o.textContent = out[o.dataset.for]; });
    $$('#dSet .sub').forEach(el => el.classList.toggle('off', !S.ramp));
    if (doc && changed === 'smart') doc.pre = T.prefix(doc.words, doc.flags, S.smart);
    if (changed === 'psize' || changed === 'font' || changed === 'mode') pacerTop = -1;
  }

  function set(k, v) {
    S[k] = v; saveS(); applySettings(k);
    if (!doc) return;
    if (k === 'mode' && playing) { clearTimeout(timer); due = performance.now(); renderAll(); step(); return; }
    if (!playing) renderAll(); else if (k !== 'wpm') renderUnit(...unitAt(doc.pos));
    renderProgress();
  }
  const setWpm = v => set('wpm', Math.max(100, Math.min(1500, Math.round(v / 10) * 10)));

  // ---------- library ----------
  function renderLib() {
    const ul = $('#libList');
    if (!lib.length) { ul.innerHTML = '<li class="muted">No texts yet.</li>'; return; }
    ul.innerHTML = lib.map(d => {
      const pct = d.n > 1 ? Math.round(d.pos / (d.n - 1) * 100) : 0;
      return `<li data-id="${esc(d.id)}" class="${doc && doc.id === d.id ? 'cur' : ''}">
        <button class="open"><span class="t">${esc(d.title)}</span>
          <span class="m">${(d.n || 0).toLocaleString()} words · ${pct}% read${d.src ? ' · ' + esc(d.src) : ''}</span>
          <span class="bar"><i style="width:${pct}%"></i></span></button>
        <button class="del" title="Remove" aria-label="Remove ${esc(d.title)}">✕</button></li>`;
    }).join('');
  }

  function removeDoc(id) {
    lib = lib.filter(d => d.id !== id); saveLib();
    store.del('fx.doc.' + id); memText.delete(id);
    if (doc && doc.id === id) {
      pause(); doc = null;
      if (lib.length) openDoc(lib[0].id); else renderAll();
    }
    renderLib();
  }

  function busy(msg, err) {
    const el = $('#busy');
    el.hidden = !msg; el.textContent = msg || ''; el.classList.toggle('err', !!err);
  }

  async function importFile(file) {
    openDrawer('lib'); showTab('file');
    busy('Opening ' + file.name + '…');
    try {
      const r = await IM.fromFile(file, m => busy(m));
      busy('');
      if (addDoc(r.title, r.text, file.name.split('.').pop().toUpperCase())) closeDrawers();
    } catch (e) { busy(e.message || 'Could not read that file.', true); }
  }

  // ---------- stats view ----------
  const dayKey = d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  function renderStats() {
    const el = $('#statBody');
    if (!stats.length) { el.innerHTML = '<p class="muted">Nothing yet. Each stretch of reading is logged when you pause or finish.</p>'; return; }
    const byDay = new Map();
    for (const s of stats) { const k = dayKey(new Date(s.t)); const v = byDay.get(k) || { w: 0, ms: 0 }; v.w += s.words; v.ms += s.ms; byDay.set(k, v); }
    const today = new Date(); today.setHours(12, 0, 0, 0);
    const days = [];
    for (let i = 13; i >= 0; i--) { const d = new Date(today); d.setDate(d.getDate() - i); days.push({ d, v: byDay.get(dayKey(d)) || { w: 0, ms: 0 } }); }
    let streak = 0;
    for (let i = 0; ; i++) {
      const d = new Date(today); d.setDate(d.getDate() - i);
      if ((byDay.get(dayKey(d)) || {}).w) streak++; else if (i > 0) break;
    }
    const totW = stats.reduce((a, s) => a + s.words, 0), totMs = stats.reduce((a, s) => a + s.ms, 0);
    const wk = stats.filter(s => s.t > Date.now() - 7 * 864e5);
    const wkW = wk.reduce((a, s) => a + s.words, 0), wkMs = wk.reduce((a, s) => a + s.ms, 0);
    const tv = days[13].v;
    const max = Math.max(1, ...days.map(x => x.v.w));
    const fig = (b, s) => `<div class="fig"><b>${b}</b><span>${s}</span></div>`;
    const recent = stats.slice(-30);
    el.innerHTML = `
      <div class="figs">
        ${fig(tv.w.toLocaleString(), 'words today')}
        ${fig(wkMs ? Math.round(wkW / (wkMs / 60000)) : '–', 'average wpm, last 7 days')}
        ${fig(fmtDur(totMs), `reading time, ${totW.toLocaleString()} words in all`)}
        ${fig(streak, streak === 1 ? 'day in a row' : 'days in a row')}
      </div>
      <h3>Words a day, last two weeks</h3>
      <div class="days">${days.map(x => `<div title="${x.d.toLocaleDateString()}: ${x.v.w.toLocaleString()} words"><i class="${x.v.w ? '' : 'zero'}" style="height:${x.v.w ? Math.max(3, x.v.w / max * 100) : 2}%"></i></div>`).join('')}</div>
      <div class="dlab">${days.map((x, i) => `<span>${i % 2 ? '' : x.d.getDate()}</span>`).join('')}</div>
      <h3>Speed per session, last ${recent.length}</h3>
      <div class="trend"><svg id="trendSvg" role="img" aria-label="Words per minute in recent sessions"></svg></div>
      <h3>Recent sessions</h3>
      <table class="sess"><tbody>${stats.slice(-12).reverse().map(s => `<tr>
        <td class="d">${new Date(s.t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</td>
        <td class="ttl">${esc(s.title)}</td>
        <td class="n">${s.words.toLocaleString()} w</td>
        <td class="n">${Math.round(s.words / (s.ms / 60000))} wpm</td></tr>`).join('')}</tbody></table>
      <button id="resetStats" class="ghost danger">Clear stats</button>
      <span id="resetAsk" hidden> <button id="resetYes" class="ghost danger">Clear all sessions</button> <button id="resetNo" class="ghost">Keep</button></span>
      <p class="muted">Speed is measured from real time spent reading, so pauses at punctuation and the ramp-up count.</p>`;
    drawTrend(recent.map(s => s.words / (s.ms / 60000)));
  }

  function drawTrend(v) {
    const svg = $('#trendSvg');
    if (!svg) return;
    const W = svg.clientWidth || 380, H = svg.clientHeight || 130, pad = 22;
    const hi = Math.max(...v, 100), lo = Math.min(...v, hi * 0.5);
    const top = Math.ceil(hi / 100) * 100, bot = Math.floor(lo / 100) * 100;
    const x = i => v.length < 2 ? W / 2 : 4 + i * (W - 8 - 40) / (v.length - 1);
    const y = val => pad / 2 + (H - pad) * (1 - (val - bot) / Math.max(1, top - bot));
    const pts = v.map((val, i) => `${x(i).toFixed(1)},${y(val).toFixed(1)}`).join(' ');
    const ink = 'var(--acc)', line = 'var(--line)', mute = 'var(--mute)';
    const set = S.wpm >= bot && S.wpm <= top ? `<line x1="0" x2="${W - 40}" y1="${y(S.wpm)}" y2="${y(S.wpm)}" stroke="${mute}" stroke-dasharray="3 4"/><text x="${W - 36}" y="${y(S.wpm) + 4}" font-size="11" fill="${mute}">set ${S.wpm}</text>` : '';
    svg.innerHTML = `
      <line x1="0" x2="${W - 40}" y1="${y(top)}" y2="${y(top)}" stroke="${line}"/><text x="${W - 36}" y="${y(top) + 4}" font-size="11" fill="${mute}">${top}</text>
      <line x1="0" x2="${W - 40}" y1="${y(bot)}" y2="${y(bot)}" stroke="${line}"/><text x="${W - 36}" y="${y(bot) + 4}" font-size="11" fill="${mute}">${bot}</text>
      ${set}
      <polyline points="${pts}" fill="none" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
      ${v.map((val, i) => `<circle cx="${x(i)}" cy="${y(val)}" r="3" fill="${ink}"><title>${Math.round(val)} wpm</title></circle>`).join('')}`;
  }

  // ---------- drawers, toast ----------
  const drawers = { lib: '#dLib', stats: '#dStats', set: '#dSet' };
  let openName = null;
  function openDrawer(name) {
    pause();
    closeDrawers(true);
    openName = name;
    $(drawers[name]).hidden = false; $('#scrim').hidden = false;
    if (name === 'lib') renderLib();
    if (name === 'stats') renderStats();
    const f = $(drawers[name]).querySelector('.x'); if (f) f.focus({ preventScroll: true });
  }
  function closeDrawers(quiet) {
    for (const k in drawers) $(drawers[k]).hidden = true;
    $('#scrim').hidden = true; openName = null;
    if (!quiet) busy('');
  }
  function showTab(t) {
    $$('#dLib .tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    $$('#dLib .tab').forEach(el => { el.hidden = el.dataset.tab !== t; });
  }
  let toastT = 0;
  function toast(msg) {
    const el = $('#toast'); el.textContent = msg; el.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 3800);
  }

  // ---------- events ----------
  $('#bPlay').addEventListener('click', toggle);
  $('#bBack').addEventListener('click', () => doc && seek(T.prevSentence(doc.flags, doc.pos), true));
  $('#bFwd').addEventListener('click', () => doc && seek(T.nextSentence(doc.flags, doc.pos), true));
  $('#wDn').addEventListener('click', () => setWpm(S.wpm - 20));
  $('#wUp').addEventListener('click', () => setWpm(S.wpm + 20));
  $('#wpm').addEventListener('input', e => setWpm(+e.target.value));
  $('#mode').addEventListener('click', e => { const b = e.target.closest('button'); if (b) set('mode', b.dataset.mode); });
  $('#chunkSel').addEventListener('change', e => set('chunk', +e.target.value));
  $('#bOrp').addEventListener('click', () => set('orp', !S.orp));
  $('#prog').addEventListener('input', e => { if (!doc) return; pause(); doc.pos = +e.target.value; renderAll(); });
  $('#prog').addEventListener('change', e => { if (doc) seek(T.sentenceStart(doc.flags, +e.target.value)); });

  $('#stage').addEventListener('click', e => {
    const w = e.target.closest('[data-i]');
    if (w) { seek(+w.dataset.i); return; }
    if (e.target.closest('#empty')) return;
    toggle();
  });

  document.addEventListener('click', e => {
    const o = e.target.closest('[data-open]'); if (o) { openName === o.dataset.open ? closeDrawers() : openDrawer(o.dataset.open); return; }
    if (e.target.closest('[data-close]') || e.target.id === 'scrim') closeDrawers();
  });
  $('#dLib .tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) showTab(b.dataset.tab); });
  $('#pAdd').addEventListener('click', () => {
    const txt = $('#pText').value;
    if (!txt.trim()) { $('#pText').focus(); return; }
    if (addDoc($('#pTitle').value, txt, 'Pasted')) { $('#pText').value = ''; $('#pTitle').value = ''; closeDrawers(); }
  });
  $('#fIn').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f); });
  $('#uForm').addEventListener('submit', async e => {
    e.preventDefault();
    const u = $('#uIn').value.trim();
    if (!u) return;
    busy('Fetching…');
    try {
      const r = await IM.fromUrl(u, S.proxy, m => busy(m));
      let host = ''; try { host = new URL(/^https?:/i.test(u) ? u : 'https://' + u).hostname.replace(/^www\./, ''); } catch (x) { /* ignore */ }
      busy('');
      if (addDoc(r.title, r.text, host)) { $('#uIn').value = ''; closeDrawers(); }
    } catch (err) { busy(err.message || 'Could not fetch that page.', true); }
  });
  $('#libList').addEventListener('click', e => {
    const li = e.target.closest('li[data-id]'); if (!li) return;
    const id = li.dataset.id;
    if (e.target.closest('.open')) { openDoc(id); closeDrawers(); return; }
    if (e.target.closest('.del')) {
      if (li.querySelector('.confirm')) return;
      li.insertAdjacentHTML('beforeend', '<div class="confirm">Remove this text and its place? <button class="yes">Remove</button><button class="no">Keep</button></div>');
      return;
    }
    if (e.target.closest('.yes')) removeDoc(id);
    if (e.target.closest('.no')) li.querySelector('.confirm').remove();
  });
  $('#dStats').addEventListener('click', e => {
    if (e.target.id === 'resetStats') { $('#resetAsk').hidden = false; e.target.hidden = true; }
    if (e.target.id === 'resetNo') renderStats();
    if (e.target.id === 'resetYes') { stats = []; store.set('fx.stats', stats); renderStats(); }
  });

  // settings drawer
  $('#dSet').addEventListener('click', e => {
    const b = e.target.closest('.seg[data-k] button'); if (b) set(b.parentElement.dataset.k, b.dataset.v);
    if (e.target.id === 'resetSet') { const wpm = S.wpm; Object.assign(S, DEF, { wpm }); saveS(); applySettings('smart'); renderAll(); toast('Settings restored. Your speed was kept.'); }
  });
  $('#dSet').addEventListener('input', e => {
    const el = e.target; const k = el.dataset && el.dataset.k; if (!k) return;
    set(k, el.type === 'checkbox' ? el.checked : +el.value);
  });

  // drag and drop anywhere
  let dragN = 0;
  addEventListener('dragenter', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { dragN++; document.body.classList.add('dragging'); e.preventDefault(); } });
  addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; document.body.classList.remove('dragging'); } });
  addEventListener('dragover', e => e.preventDefault());
  addEventListener('drop', e => {
    e.preventDefault(); dragN = 0; document.body.classList.remove('dragging');
    const f = e.dataTransfer && e.dataTransfer.files[0];
    if (f) importFile(f);
  });

  // keyboard
  addEventListener('keydown', e => {
    const t = e.target;
    if (t.closest && t.closest('input:not([type=range]):not([type=checkbox]), textarea, select')) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (k === 'Escape') { if (openName) closeDrawers(); else pause(); return; }
    if (openName && k !== 'l' && k !== 's' && k !== ',') return;
    const prevent = () => e.preventDefault();
    switch (k) {
      case ' ': case 'k': prevent(); if (t.tagName === 'BUTTON' && k === ' ' && t.id !== 'bPlay') t.blur(); toggle(); break;
      case 'ArrowLeft': prevent(); if (doc) seek(e.shiftKey ? T.prevSentence(doc.flags, doc.pos) : doc.pos - 1, e.shiftKey); break;
      case 'ArrowRight': prevent(); if (doc) seek(e.shiftKey ? T.nextSentence(doc.flags, doc.pos) : doc.pos + 1, e.shiftKey); break;
      case 'ArrowUp': prevent(); setWpm(S.wpm + 20); break;
      case 'ArrowDown': prevent(); setWpm(S.wpm - 20); break;
      case '1': set('mode', 'word'); break;
      case '2': set('mode', 'chunk'); break;
      case '3': set('mode', 'pacer'); break;
      case '[': set('chunk', Math.max(1, S.chunk - 1)); break;
      case ']': set('chunk', Math.min(5, S.chunk + 1)); break;
      case 'o': case 'O': set('orp', !S.orp); break;
      case 'Home': prevent(); seek(0); break;
      case 'f': case 'F': {
        const d = document;
        try { if (d.fullscreenElement) d.exitFullscreen(); else d.documentElement.requestFullscreen().catch(() => toast('Full screen is not available here.')); }
        catch (x) { toast('Full screen is not available here.'); }
        break;
      }
      case 'l': case 'L': openName === 'lib' ? closeDrawers() : openDrawer('lib'); break;
      case 's': case 'S': openName === 'stats' ? closeDrawers() : openDrawer('stats'); break;
      case ',': openName === 'set' ? closeDrawers() : openDrawer('set'); break;
      default: return;
    }
  });

  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  addEventListener('pagehide', () => { pause(); savePos(true); });
  const ro = new ResizeObserver(() => { if (doc && S.mode !== 'pacer') renderUnit(...unitAt(doc.pos)); pacerTop = -1; });
  ro.observe($('#stage'));

  // ---------- start ----------
  applySettings();
  if (!lib.length && !store.get('fx.seeded', false)) {
    store.set('fx.seeded', true);
    addDoc(SAMPLE_TITLE, SAMPLE, 'Sample');
  } else {
    const last = store.get('fx.last', null);
    const pick = lib.find(d => d.id === last) || lib[0];
    if (pick) openDoc(pick.id); else renderAll();
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { applySettings(); if (doc && !playing) renderAll(); });
}
