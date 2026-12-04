// Mother Tongue: the map. Terrain in the style of an old atlas, territories tinted by language, borders inked.
'use strict';
(function (G) {
  const MT = G.MT, UI = MT.UI, app = UI.app;
  const BIOME_COL = ['#c6d3cf', '#e9dfc2', '#d6d4b0', '#dccdab', '#c9b692', '#eee0ba', '#e5e4dc'];
  let cv, ctx, terrain = null, geom = null, hoverCell = -1;

  function buildTerrain(w) {
    const k = 8; // terrain texture pixels per cell
    const c = document.createElement('canvas');
    c.width = w.W * k; c.height = w.H * k;
    const g = c.getContext('2d');
    const rng = new MT.RNG(w.seed ^ 0x5eed);
    const noise = MT.makeNoise(w.seed ^ 0xabc);
    // distance to coast, for shading the sea
    const dist = new Float32Array(w.W * w.H).fill(99);
    const q = [];
    for (let i = 0; i < w.W * w.H; i++) if (w.biome[i] !== 0) { dist[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) { const i = q[h]; for (const n of w.nb4(i)) if (dist[n] > dist[i] + 1) { dist[n] = dist[i] + 1; q.push(n); } }
    for (let y = 0; y < w.H; y++) for (let x = 0; x < w.W; x++) {
      const i = y * w.W + x, b = w.biome[i];
      let col = BIOME_COL[b];
      g.fillStyle = col;
      g.fillRect(x * k, y * k, k, k);
      if (b === 0) {
        const d = dist[i];
        g.fillStyle = `rgba(70,100,105,${Math.min(0.16, d * 0.018)})`;
        g.fillRect(x * k, y * k, k, k);
        if (d === 1 || d === 2) { g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x * k, y * k, k, k); }
      } else {
        const v = noise(x / 9, y / 9, 3) - 0.5;
        g.fillStyle = v > 0 ? `rgba(255,250,235,${v * 0.5})` : `rgba(90,70,40,${-v * 0.18})`;
        g.fillRect(x * k, y * k, k, k);
      }
    }
    // coastlines
    g.strokeStyle = 'rgba(80,60,40,0.75)'; g.lineWidth = 1.4;
    g.beginPath();
    for (let y = 0; y < w.H; y++) for (let x = 0; x < w.W; x++) {
      const i = y * w.W + x;
      if (w.biome[i] === 0) continue;
      if (x + 1 < w.W && w.biome[i + 1] === 0) { g.moveTo((x + 1) * k, y * k); g.lineTo((x + 1) * k, (y + 1) * k); }
      if (x > 0 && w.biome[i - 1] === 0) { g.moveTo(x * k, y * k); g.lineTo(x * k, (y + 1) * k); }
      if (y + 1 < w.H && w.biome[i + w.W] === 0) { g.moveTo(x * k, (y + 1) * k); g.lineTo((x + 1) * k, (y + 1) * k); }
      if (y > 0 && w.biome[i - w.W] === 0) { g.moveTo(x * k, y * k); g.lineTo((x + 1) * k, y * k); }
    }
    g.stroke();
    // little glyphs: mountains, hills, trees, dunes
    for (let y = 0; y < w.H; y++) for (let x = 0; x < w.W; x++) {
      const i = y * w.W + x, b = w.biome[i];
      const cx = x * k + k / 2 + rng.range(-1.5, 1.5), cy = y * k + k / 2 + rng.range(-1.5, 1.5);
      if (b === 4 && rng.chance(0.75)) {
        g.strokeStyle = 'rgba(80,60,40,0.8)'; g.lineWidth = 1.1;
        g.beginPath(); g.moveTo(cx - 4, cy + 3); g.lineTo(cx, cy - 4); g.lineTo(cx + 4, cy + 3); g.stroke();
        g.fillStyle = 'rgba(80,60,40,0.25)'; g.beginPath(); g.moveTo(cx, cy - 4); g.lineTo(cx + 4, cy + 3); g.lineTo(cx + 1, cy + 3); g.fill();
      } else if (b === 3 && rng.chance(0.35)) {
        g.strokeStyle = 'rgba(80,60,40,0.5)'; g.lineWidth = 1;
        g.beginPath(); g.arc(cx, cy + 2, 3, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
      } else if (b === 2 && rng.chance(0.45)) {
        g.fillStyle = 'rgba(70,90,50,0.45)';
        g.beginPath(); g.arc(cx, cy, 1.8, 0, Math.PI * 2); g.fill();
        g.fillRect(cx - 0.4, cy + 1.5, 0.8, 2);
      } else if (b === 5 && rng.chance(0.25)) {
        g.strokeStyle = 'rgba(140,110,60,0.45)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(cx - 3, cy); g.quadraticCurveTo(cx, cy - 2, cx + 3, cy); g.stroke();
      } else if (b === 6 && rng.chance(0.2)) {
        g.strokeStyle = 'rgba(110,120,130,0.4)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(cx - 2, cy); g.lineTo(cx + 2, cy); g.stroke();
      }
    }
    return { canvas: c, k };
  }

  function draw() {
    const w = app.world;
    if (!w || !cv.offsetParent) return;
    const { w: cw, h: ch, dpr } = UI.fitCanvas(cv);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = BIOME_COL[0];
    ctx.fillRect(0, 0, cw, ch);
    const s = Math.min(cw / w.W, ch / w.H);
    const ox = (cw - s * w.W) / 2, oy = (ch - s * w.H) / 2;
    geom = { s, ox, oy };
    if (!terrain) terrain = buildTerrain(w);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(terrain.canvas, ox, oy, s * w.W, s * w.H);
    const own = w.ownerAt(app.t);
    const sel = app.sel;
    // the selected language, its ancestors and its descendants are drawn stronger
    const focus = new Set(w.lineage(w.langs[sel]).map(L => L.id));
    for (const L of w.langs) if (isDesc(w, L.id, sel)) focus.add(L.id);
    // territories
    for (let y = 0; y < w.H; y++) for (let x = 0; x < w.W; x++) {
      const o = own[y * w.W + x];
      if (o < 0) continue;
      const L = w.langs[o];
      ctx.fillStyle = UI.fill(L, focus.has(o) ? 0.8 : 0.48);
      ctx.fillRect(ox + x * s, oy + y * s, s + 0.5, s + 0.5);
    }
    // borders
    ctx.lineCap = 'round';
    for (const pass of [0, 1]) {
      ctx.beginPath();
      for (let y = 0; y < w.H; y++) for (let x = 0; x < w.W; x++) {
        const i = y * w.W + x, a = own[i];
        const right = x + 1 < w.W ? own[i + 1] : -2, down = y + 1 < w.H ? own[i + w.W] : -2;
        const isSel = v => v === sel;
        if (right !== -2 && a !== right && (a >= 0 || right >= 0) && w.biome[i] && w.biome[i + 1]) {
          if ((pass === 1) === (isSel(a) || isSel(right))) { ctx.moveTo(ox + (x + 1) * s, oy + y * s); ctx.lineTo(ox + (x + 1) * s, oy + (y + 1) * s); }
        }
        if (down !== -2 && a !== down && (a >= 0 || down >= 0) && w.biome[i] && w.biome[i + w.W]) {
          if ((pass === 1) === (isSel(a) || isSel(down))) { ctx.moveTo(ox + x * s, oy + (y + 1) * s); ctx.lineTo(ox + (x + 1) * s, oy + (y + 1) * s); }
        }
      }
      ctx.strokeStyle = pass ? 'rgba(47,37,25,0.95)' : 'rgba(60,45,30,0.55)';
      ctx.lineWidth = pass ? 2.2 : 1;
      ctx.stroke();
    }
    // homeland
    const hx = ox + (w.home % w.W + 0.5) * s, hy = oy + (Math.floor(w.home / w.W) + 0.5) * s;
    star(hx, hy, Math.max(5, s * 0.9));
    // labels
    const groups = new Map();
    for (let i = 0; i < own.length; i++) { const o = own[i]; if (o < 0) continue; let g = groups.get(o); if (!g) groups.set(o, g = { n: 0, x: 0, y: 0, cells: [] }); g.n++; g.x += i % w.W; g.y += (i / w.W) | 0; g.cells.push(i); }
    const placed = [];
    const entries = [...groups].sort((a, b) => b[1].n - a[1].n);
    for (const [id, g] of entries) {
      const L = w.langs[id];
      let cx = g.x / g.n, cy = g.y / g.n;
      // snap to the nearest owned cell so labels sit on their land
      let best = g.cells[0], bd = Infinity;
      for (const c of g.cells) { const d = (c % w.W - cx) ** 2 + (((c / w.W) | 0) - cy) ** 2; if (d < bd) { bd = d; best = c; } }
      cx = ox + (best % w.W + 0.5) * s; cy = oy + (((best / w.W) | 0) + 0.5) * s;
      const fs = MT.clamp(9 + Math.sqrt(g.n) * 0.9, 10, 22) * Math.min(1.2, s / 8);
      ctx.font = `${id === sel ? 'bold ' : ''}italic ${fs.toFixed(1)}px ${getComputedStyle(document.body).getPropertyValue('--serif')}`;
      const label = UI.name(L);
      const tw = ctx.measureText(label).width;
      const box = [cx - tw / 2 - 3, cy - fs / 2 - 2, tw + 6, fs + 4];
      if (id !== sel && placed.some(b => b[0] < box[0] + box[2] && box[0] < b[0] + b[2] && b[1] < box[1] + box[3] && box[1] < b[1] + b[3])) continue;
      placed.push(box);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(251,247,238,0.85)';
      ctx.strokeText(label, cx, cy);
      ctx.fillStyle = UI.ink(L);
      ctx.fillText(label, cx, cy);
    }
    legend(groups);
  }
  function isDesc(w, id, anc) {
    let L = w.langs[id];
    while (L) { if (L.id === anc) return true; L = L.parent >= 0 ? w.langs[L.parent] : null; }
    return false;
  }
  function star(x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = '#a2452f'; ctx.fill();
    ctx.strokeStyle = 'rgba(251,247,238,0.9)'; ctx.lineWidth = 1.2; ctx.stroke();
  }

  let lastLegendKey = '';
  function legend(groups) {
    const w = app.world;
    const order = UI.treeLayout(w).ys;
    const ids = [...groups.keys()].sort((a, b) => order.get(a) - order.get(b));
    const key = ids.map(id => id + ':' + groups.get(id).n).join(',') + '|' + app.sel;
    if (key === lastLegendKey) return;
    lastLegendKey = key;
    const el = UI.$('#map-legend');
    el.innerHTML = `<div class="head">Spoken in year ${MT.yearOf(app.t)}</div>` + ids.map(id => {
      const L = w.langs[id];
      return `<div class="row${id === app.sel ? ' sel' : ''}" data-lang="${id}"><span class="sw" style="background:${UI.fill(L)}"></span>${UI.esc(UI.name(L))}<span class="n">${groups.get(id).n}</span></div>`;
    }).join('');
  }

  function cellAt(e) {
    if (!geom) return -1;
    const r = cv.getBoundingClientRect();
    const x = Math.floor((e.clientX - r.left - geom.ox) / geom.s), y = Math.floor((e.clientY - r.top - geom.oy) / geom.s);
    const w = app.world;
    if (x < 0 || y < 0 || x >= w.W || y >= w.H) return -1;
    return y * w.W + x;
  }

  MT.MapView = {
    init() {
      cv = UI.$('#map'); ctx = cv.getContext('2d');
      cv.addEventListener('mousemove', e => {
        const c = cellAt(e);
        if (c < 0) { UI.hideTip(); return; }
        const w = app.world, o = w.ownerAt(app.t)[c];
        const b = MT.World.BIOME_NAME[w.biome[c]];
        hoverCell = c;
        if (o >= 0) {
          const L = w.langs[o];
          const pm = w.meaningIndex('person'), wm = w.meaningIndex('water');
          UI.showTip(`<b>${UI.esc(UI.name(L))}</b><br>${b}${c === w.home ? ' · the homeland' : ''}<br><span class="ipa">${UI.esc(MT.P.str(formAt(L, pm)))}</span> ‘person’, <span class="ipa">${UI.esc(MT.P.str(formAt(L, wm)))}</span> ‘water’`, e.clientX, e.clientY);
        } else UI.showTip(b === 'sea' ? 'sea' : b + ', unsettled', e.clientX, e.clientY);
      });
      cv.addEventListener('mouseleave', UI.hideTip);
      cv.addEventListener('click', e => {
        const c = cellAt(e);
        if (c < 0) return;
        const o = app.world.ownerAt(app.t)[c];
        if (o >= 0) { UI.select(o); UI.showSide('lang'); }
      });
      UI.on('world', () => { terrain = null; lastLegendKey = ''; draw(); });
      UI.on('time', draw);
      UI.on('select', draw);
      UI.on('view', v => { if (v === 'map') requestAnimationFrame(draw); });
      addEventListener('resize', draw);
    },
    draw,
  };

  // The word a language used at time t: replay its history (for living languages, the present form)
  function formAt(L, mi) {
    const t = app.t;
    const w = L.lex[mi];
    if (!L.alive && L.died <= t) return w.form;
    let h = w.hist;
    while (h && h.t > t && h.prev) h = h.prev;
    return h ? h.form : w.form;
  }
  UI.formAt = formAt;
})(globalThis);
