/* A site, made the way real ones are: centuries of digging holes, dumping soil, building and burning, one event at a time.
 * Every square of ground is a column of layers. Later: what an excavator can prove from what is left. */
(function (root) {
  'use strict';
  const W = 64, H = 44, CELL = 0.25;                          // 16 m by 11 m
  const START = 850, END = 1750;

  function rng(seed) {
    let a = seed >>> 0;
    const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    f.int = (lo, hi) => lo + Math.floor(f() * (hi - lo + 1)); f.range = (lo, hi) => lo + f() * (hi - lo);
    f.pick = arr => arr[Math.floor(f() * arr.length)]; f.chance = p => f() < p;
    f.shuffle = arr => { arr = arr.slice(); for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
    return f;
  }
  function noise2(seed) {                                     // smooth value noise in [-1, 1]
    const h = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1; };
    return (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v); return (h(i, j) * (1 - s) + h(i + 1, j) * s) * (1 - t) + (h(i, j + 1) * (1 - s) + h(i + 1, j + 1) * s) * t; };
  }

  // Soil: colour, texture (0 plain, 1 stony, 2 flecked, 3 laminated, 4 masonry, 5 mortar, 6 bone), words
  const SOIL = {
    natural: [[201, 178, 128], 1, 'yellow sandy gravel, undisturbed'], oldsoil: [[134, 112, 84], 0, 'grey-brown sandy loam, an old ground surface'],
    silt: [[124, 122, 108], 3, 'grey laminated silt, washed in'], ditchfill: [[110, 90, 66], 2, 'dark brown loam with charcoal flecks'], pitfill: [[92, 78, 60], 2, 'dark greasy loam with charcoal and bone'],
    pitupper: [[122, 98, 70], 1, 'mid brown loam with stones'], posts: [[104, 82, 62], 1, 'brown loam with packing stones, in a row of round holes'], clayfloor: [[186, 142, 92], 5, 'compact yellow-brown clay, trodden flat'],
    hearth: [[168, 78, 50], 2, 'clay scorched red, with ash'], ash: [[70, 64, 60], 2, 'black charcoal and burnt daub'], flood: [[158, 152, 134], 3, 'pale grey-brown silt in fine bands, clean'],
    wall: [[166, 162, 152], 4, 'limestone blocks bonded with lime mortar'], mortar: [[208, 196, 172], 5, 'hard cream mortar, laid flat'], occupation: [[112, 98, 80], 2, 'thin grey-brown trample'],
    rubble: [[176, 160, 132], 1, 'loose rubble, mortar and broken roof tile'], robber: [[148, 126, 98], 1, 'mixed loam and mortar crumbs in a straight-sided trench'], garden: [[98, 82, 62], 0, 'dark, well-mixed loam'],
    grave: [[142, 116, 82], 6, 'mixed gravelly loam over a skeleton'], kiln: [[184, 98, 64], 2, 'burnt clay and wasters'], wellpack: [[152, 144, 130], 4, 'dry-stone lining and packing'], wellfill: [[76, 72, 62], 3, 'wet dark organic silt']
  };

  // ---------- the wider world: rulers, wares, chronicle ----------
  function world(R) {
    const first = ['Aldric', 'Berengar', 'Cuthmar', 'Drogo', 'Edwy', 'Folkmar', 'Gisela', 'Hartmut', 'Isolde', 'Jocelin', 'Konrad', 'Lothar', 'Maude', 'Nivard', 'Oswin', 'Petronel', 'Rainald', 'Sigrid', 'Theobald', 'Ulrica', 'Wulfstan', 'Yolande'];
    const pool = R.shuffle(first).slice(0, 13), count = {}, rulers = []; let y = 925, prev = '';
    while (y < END - 20) { let n = R.pick(pool); while (n === prev) n = R.pick(pool); prev = n; count[n] = (count[n] || 0) + 1; const len = R.int(9, 38); rulers.push({ name: n, no: count[n], from: y, to: y + len }); y += len; }
    for (const r of rulers) r.label = r.name + (count[r.name] > 1 ? ' ' + ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][r.no] : '');
    const places = R.shuffle(['Harrow', 'Stanmere', 'Pell', 'Coldwater', 'Ambry', 'Quarley', 'Thorne', 'Lackford', 'Wend', 'Marl', 'Osney', 'Brack']), kinds = [['shelly ware', [150, 104, 78]], ['grey ware', [128, 128, 126]], ['red slipware', [178, 84, 58]], ['green-glazed ware', [104, 128, 72]], ['buff ware', [206, 178, 134]], ['black burnished ware', [66, 62, 62]], ['white ware', [222, 214, 196]], ['stoneware', [146, 124, 104]], ['tin-glazed ware', [214, 222, 226]], ['brown-glazed ware', [116, 76, 48]]];
    const wares = []; y = 840;
    kinds.forEach(([k, col], i) => { const from = Math.round(y), len = R.int(130, 260); wares.push({ name: places[i] + ' ' + k, col, from, to: from + len, form: { belly: R.range(0.5, 1), neck: R.range(0.3, 0.75), rim: R.range(0.35, 0.95), foot: R.range(0.3, 0.6), tall: R.range(0.55, 1.05), handle: R.chance(0.4), band: R.int(0, 3) } }); y += R.range(62, 98); });
    return { rulers, wares, chronicle: [] };
  }

  // ---------- making the site ----------
  function generate(seed) {
    const R = rng(seed), nz = noise2(seed & 0xffff), N = W * H;
    const cols = Array.from({ length: N }, () => []), ctx = [], log = [], features = [], structures = [], snaps = [];
    const Wd = world(R);
    const top = i => { const c = cols[i]; return c.length ? c[c.length - 1].t : 0; };
    const cells = fn => { const o = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = fn(x + 0.5, y + 0.5, y * W + x); if (v) o.push([y * W + x, v === true ? 1 : v]); } return o; };
    let year = R.int(890, 930);

    function add(soil, o) { const c = { id: ctx.length, soil, year: Math.round(year), rel: new Set(), finds: [], grain: false, ...o }; ctx.push(c); return c; }
    function lay(c, list, thick) { for (const [i, k] of list) { const d = typeof thick === 'function' ? thick(i, k) : thick * k; if (d <= 0.004) continue; const col = cols[i], b = top(i); if (col.length) c.rel.add(col[col.length - 1].c); col.push({ c: c.id, b, t: b + d }); } }
    /** Dig a hole. depth(k) from the surface. Returns what a later fill needs to know. */
    function cut(list, depth) {
      const hit = new Set(), old = new Map();
      for (const [i, k] of list) {
        const s = top(i), z = s - depth * k, col = cols[i]; old.set(i, [s, z]);
        while (col.length && col[col.length - 1].t > z) { const e = col[col.length - 1]; hit.add(e.c); if (e.b >= z - 1e-9 && col.length > 1) col.pop(); else { e.t = z; break; } }
      }
      return { list, hit, old };
    }
    function fill(c, hole, frac) { for (const h of hole.hit) c.rel.add(h); lay(c, hole.list, i => { const [s, z] = hole.old.get(i); return z + (s - z) * frac - top(i); }); c.cut = true; }
    const snap = (text, extra) => { snaps.push({ year: Math.round(year), text, tops: Float32Array.from(cols, (c, i) => top(i)), skin: Uint8Array.from(cols, c => c[c.length - 1].c), up: structures.filter(s => !s.gone).map(s => s.id), ...extra }); log.push([Math.round(year), text]); };

    // shapes
    const blob = (cx, cy, rx, ry, wob, k) => cells((x, y) => { const a = Math.atan2((y - cy) / ry, (x - cx) / rx), d = Math.hypot((x - cx) / rx, (y - cy) / ry) + wob * nz(cx + 2 * Math.cos(a) + k, cy + 2 * Math.sin(a)); return d < 1 ? Math.min(1, (1 - d) * 2.6 + 0.25) : 0; });
    const taken = [];                                         // keep features from landing exactly on each other too often
    function spot(rx, ry, avoid) { let best = null, bs = -1e9; for (let k = 0; k < 24; k++) { const x = R.range(rx + 1, W - rx - 1), y = R.range(ry + 1, H - ry - 1); let s = R() * 5; for (const t of taken) s -= Math.max(0, (rx + ry) / 2 + t[2] - Math.hypot(x - t[0], y - t[1])) * t[3]; if (avoid && avoid(x, y)) s -= 60; if (s > bs) { bs = s; best = [x, y]; } } taken.push([...best, (rx + ry) / 2, 1]); return best; }
    const pass = (a, b) => { year += R.range(a, b); };

    // finds: nothing in a layer can be younger than the layer; plenty is older
    function strew(c, n, clean) {
      for (let k = 0; k < n; k++) {
        const t = c.year - (R.chance(clean ? 0.1 : 0.28) ? R.range(60, 260) : -Math.log(1 - R() * 0.98) * 14);
        if (R.chance(0.24)) { const m = Wd.rulers.find(r => r.from <= t && t < r.to); if (m) { c.finds.push({ kind: 'coin', ruler: Wd.rulers.indexOf(m), from: m.from }); continue; } }
        const w = Wd.wares.map((q, i) => [i, t < q.from || t > q.to ? 0 : 0.15 + Math.sin(Math.PI * (t - q.from) / (q.to - q.from))]).filter(q => q[1] > 0); if (!w.length) continue;
        let s = R() * w.reduce((a, b) => a + b[1], 0), pick = w[0][0]; for (const [i, p] of w) { s -= p; if (s <= 0) { pick = i; break; } }
        c.finds.push({ kind: 'sherd', ware: pick, from: Wd.wares[pick].from, seed: R.int(0, 9999) });
      }
    }
    const feature = (name, c, asked) => { features.push({ name, ctx: c.id, year: c.year, asked }); c.feature = name; };

    // ----- the first ground -----
    const nat = add('natural', { year: 0 });
    lay(nat, cells(() => true), i => 2.2 + 0.1 * nz((i % W) / 17, Math.floor(i / W) / 17));
    const old = add('oldsoil', {}); lay(old, cells(() => true), i => 0.12 + 0.03 * nz((i % W) / 9 + 40, Math.floor(i / W) / 9)); strew(old, 1);
    snap('Open pasture above a river.');

    let ang = R.range(-0.3, 0.3), house = null, hall = null;
    const rot = (x, y, o) => { const dx = x - o.cx, dy = y - o.cy; return [dx * Math.cos(o.a) + dy * Math.sin(o.a), -dx * Math.sin(o.a) + dy * Math.cos(o.a)]; };
    const names = { pit: 0, burial: 0, ditch: 0 };
    const label = (k, base) => { names[k]++; return names[k] === 1 ? base : base.replace('the ', `the ${['', '', 'second', 'third', 'fourth'][names[k]]} `); };

    const EV = {
      ditch() {
        const horiz = R.chance(0.5), at = R.range(0.22, 0.78) * (horiz ? H : W), sl = R.range(-0.25, 0.25), w = R.range(2.6, 3.8), k = R() * 90;
        const hole = cut(cells((x, y) => { const u = horiz ? x : y, v = horiz ? y : x, d = Math.abs(v - at - sl * (u - (horiz ? W : H) / 2) - 1.4 * nz(u / 9 + k, 3)); return d < w ? 1 - Math.pow(d / w, 1.6) * 0.85 : 0; }), R.range(0.8, 1.1));
        const nm = label('ditch', 'the ditch'); snap('A boundary ditch is dug.'); pass(3, 12);
        const a = add('silt', { grain: R.chance(0.4) }); fill(a, hole, 0.28); strew(a, R.int(0, 2), true); snap('Rain washes silt into the ditch.');
        pass(12, 50); const b = add('ditchfill', { grain: R.chance(0.4) }); fill(b, hole, 0.95); strew(b, R.int(4, 6)); feature(nm + ' was filled in', b, true); snap('The ditch is filled in with rubbish and soil.');
      },
      hall() {
        const o = { cx: R.range(20, W - 20), cy: R.range(14, H - 14), a: ang }, L = R.range(12, 15), B = R.range(6.5, 8); taken.push([o.cx, o.cy, 9, 0.4]);
        const posts = []; for (let k = -2; k <= 2; k++) for (const s of [-1, 1]) posts.push([k * L / 2.2, s * B]);
        const hole = cut(cells((x, y) => { const [u, v] = rot(x, y, o); return posts.some(p => Math.hypot(u - p[0], v - p[1]) < 1.35); }), 0.45);
        const p = add('posts', { grain: R.chance(0.6) }); fill(p, hole, 1); strew(p, R.int(0, 2), true); feature('the timber hall was raised', p, true);
        const inside = cells((x, y) => { const [u, v] = rot(x, y, o); return Math.abs(u) < L * 0.92 && Math.abs(v) < B - 1.3; });
        const f = add('clayfloor', {}); lay(f, inside, 0.06); f.rel.add(p.id);
        hall = { id: structures.length, kind: 'hall', posts: posts.map(q => [o.cx + q[0] * Math.cos(o.a) - q[1] * Math.sin(o.a), o.cy + q[0] * Math.sin(o.a) + q[1] * Math.cos(o.a)]) }; structures.push(hall);
        snap('A timber hall goes up, with a beaten clay floor.');
        pass(4, 20); const h = add('hearth', { grain: true }); lay(h, blob(o.cx, o.cy, 2.8, 2.2, 0.2, 5), 0.07); snap('Fires burn on the hall floor.');
        if (R.chance(0.6)) { pass(8, 25); const q = add('occupation', { grain: R.chance(0.5) }); lay(q, inside.filter(([i]) => nz((i % W) / 6, Math.floor(i / W) / 6 + 9) > -0.35), 0.05); strew(q, R.int(1, 3)); snap('Years of trampling leave dirt on the floor.'); }
        pass(5, 25); hall.gone = true; snap('The hall is abandoned and its posts rot.');
      },
      pit() {
        const r = R.range(3.2, 5), [x, y] = spot(r, r); const hole = cut(blob(x, y, r, r * R.range(0.8, 1.1), 0.18, R() * 50), R.range(0.6, 1));
        const nm = label('pit', 'the rubbish pit'); const a = add('pitfill', { grain: R.chance(0.85) }); fill(a, hole, 0.55); strew(a, R.int(4, 7)); feature(nm + ' was in use', a, true); snap('A rubbish pit is dug and begins to fill.');
        pass(2, 25); const b = add('pitupper', {}); fill(b, hole, 0.97); strew(b, R.int(1, 3)); snap('The pit is closed.');
      },
      burial() {
        const o = { cx: 0, cy: 0, a: R.range(-0.25, 0.25) }; [o.cx, o.cy] = spot(5, 3);
        const hole = cut(cells((x, y) => { const [u, v] = rot(x, y, o); return Math.abs(u) < 4.2 && Math.abs(v) < 1.7; }), R.range(0.55, 0.8));
        const g = add('grave', { grain: true }); fill(g, hole, 1); strew(g, R.int(0, 2)); feature(label('burial', 'the burial') + ' was made', g, true); snap('Someone is buried here.');
      },
      kiln() {
        const [x, y] = spot(4, 3.4), hole = cut(blob(x, y, 4, 3.2, 0.12, 7), 0.45);
        const k = add('kiln', { grain: true }); fill(k, hole, 0.6); strew(k, R.int(1, 3), true); feature('the kiln was fired', k, true); snap('A kiln is built and fired.');
        pass(2, 20); const b = add('pitupper', {}); fill(b, hole, 1); strew(b, R.int(1, 2)); snap('The kiln is backfilled.');
      },
      well() {
        const [x, y] = spot(4, 4, (a, b) => house && Math.hypot(a - house.o.cx, b - house.o.cy) < 13); const all = cells((a, b) => Math.hypot(a - x, b - y) < 3.9), hole = cut(all, 1.7);
        const p = add('wellpack', {}); fill(p, { ...hole, list: all.filter(([i]) => Math.hypot(i % W + 0.5 - x, Math.floor(i / W) + 0.5 - y) >= 2) }, 1); strew(p, R.int(1, 2), true); feature('the well was dug', p, true);
        const s = { id: structures.length, kind: 'well', x, y }; structures.push(s); snap('A stone-lined well is sunk.');
        pass(40, 110); const f = add('wellfill', { grain: R.chance(0.7) }); fill(f, { ...hole, list: all.filter(([i]) => Math.hypot(i % W + 0.5 - x, Math.floor(i / W) + 0.5 - y) < 2) }, 0.96); f.rel.add(p.id); strew(f, R.int(3, 5)); s.gone = true; feature('the well was blocked up', f, false); snap('The well goes foul and is blocked up.');
      },
      fire() { horizon('fire', 'ash', 'Fire sweeps the settlement.', () => cells((x, y) => nz(x / 11 + 70, y / 11) > -0.45), i => 0.045 + 0.02 * nz((i % W) / 4, Math.floor(i / W) / 4)); },
      flood() { horizon('flood', 'flood', 'The river bursts its banks.', () => cells(() => true), i => Math.max(0.03, 0.1 - (top(i) - 2.3) * 0.12)); },
      garden() { const g = add('garden', {}); lay(g, blob(R.range(18, W - 18), R.range(14, H - 14), R.range(17, 24), R.range(12, 16), 0.3, 3), 0.11); strew(g, R.int(3, 5)); snap('The ground is dug over as a garden.'); },
      house() {
        const o = { cx: R.range(22, W - 22), cy: R.range(16, H - 16), a: ang }, L = R.range(13, 16), B = R.range(8.5, 10.5), T = 2.3; taken.push([o.cx, o.cy, 11, 1.2]);
        const ring = cells((x, y) => { const [u, v] = rot(x, y, o); return Math.abs(u) < L && Math.abs(v) < B && (Math.abs(u) > L - T || Math.abs(v) > B - T); }), inside = cells((x, y) => { const [u, v] = rot(x, y, o); return Math.abs(u) <= L - T && Math.abs(v) <= B - T; });
        const w = add('wall', {}); fill(w, cut(ring, 0.35), 1); for (const [i] of ring) { const e = cols[i][cols[i].length - 1]; e.t += 0.32; } strew(w, R.int(0, 2), true); feature('the stone house was built', w, true);
        const f = add('mortar', {}); lay(f, inside, 0.06); f.rel.add(w.id);
        house = { id: structures.length, kind: 'house', o, ring, L, B, T, wall: w.id }; structures.push(house); snap('A stone house is built.');
        pass(5, 25); const h = add('hearth', { grain: true }); lay(h, blob(o.cx - L * 0.35, o.cy, 2.6, 2.2, 0.15, 1), 0.07); snap('A hearth is laid indoors.');
        pass(8, 30); const q = add('occupation', { grain: R.chance(0.5) }); lay(q, inside, 0.045); q.rel.add(w.id); strew(q, R.int(3, 5)); snap('Dirt gathers on the floor.');
        if (R.chance(0.6)) { pass(8, 40); const r = add('mortar', {}); lay(r, inside, 0.06); r.rel.add(w.id); strew(r, R.int(0, 1), true); feature('the house was given a new floor', r, false); snap('The house gets a new floor.'); }
      },
      demolish() {
        house.gone = true; const { o, L, B, T, wall } = house;
        const r = add('rubble', { grain: R.chance(0.4) }); lay(r, cells((x, y) => { const [u, v] = rot(x, y, o), d = Math.max(Math.abs(u) / (L + 3), Math.abs(v) / (B + 3)) + 0.12 * nz(x / 4, y / 4 + 20); return d < 1; }), i => (cols[i][cols[i].length - 1].c === wall ? 0.04 : 0.17)); strew(r, R.int(3, 6)); feature('the stone house was pulled down', r, true); snap('The house is pulled down.');
        if (R.chance(0.7)) {
          pass(4, 35); const side = R.chance(0.5) ? 1 : -1;
          const t = add('robber', {}); fill(t, cut(cells((x, y) => { const [u, v] = rot(x, y, o); return Math.abs(u) < L + 0.3 && v * side < B + 0.3 && v * side > B - T - 0.3; }), 0.75), 0.95); strew(t, R.int(1, 3)); feature('the wall was robbed for stone', t, false); snap('Neighbours dig out one wall for its stone.');
        }
      }
    };
    function horizon(kind, soil, text, where, thick) { const c = add(soil, { horizon: kind }); lay(c, where(), thick); Wd.chronicle.push({ year: c.year, kind, here: true }); if (kind === 'fire') for (const s of structures) if (s.kind === 'hall') s.gone = true; feature('the ' + kind, c, false); snap(text, { flash: kind }); }

    // ----- the running order -----
    const early = R.shuffle(['ditch', 'hall', 'pit', 'burial', 'kiln']).slice(0, 3); if (!early.includes('hall') && R.chance(0.4)) early[2] = 'hall';
    const k1 = R.pick(['fire', 'flood']), mid = R.shuffle(['pit', 'well', 'burial', 'kiln']).slice(0, 3).filter(e => !early.includes(e) || e === 'pit');
    const late = R.shuffle(['pit', 'garden', 'ditch', 'burial'].filter(e => e !== 'burial' || (!early.includes(e) && !mid.includes(e)))).slice(0, 3);
    const plan = [...early, k1, ...(R.chance(0.35) ? ['garden'] : []), 'house', ...mid, ...(R.chance(0.7) ? [k1 === 'fire' ? 'flood' : 'fire'] : []), 'demolish', ...late];
    for (const e of plan) { pass(7, 34); EV[e](); }
    // Things the chronicle records that left nothing here: another disaster of a kind that did, to make you think.
    for (const k of ['fire', 'flood']) { const real = Wd.chronicle.filter(c => c.kind === k && c.here); for (let g = 0, n = real.length ? R.int(1, 2) : 1; n > 0 && g < 60; g++) { const y = R.int(960, Math.min(END - 60, Math.round(year) + 60)); if (Wd.chronicle.every(c => Math.abs(c.year - y) > 45)) { Wd.chronicle.push({ year: y, kind: k, here: false }); n--; } } }
    Wd.chronicle.sort((a, b) => a.year - b.year);
    pass(30, 60); snaps.push({ year: Math.round(year), text: 'Turf grows over everything.', tops: Float32Array.from(cols, (c, i) => top(i) + 0.15), skin: new Uint8Array(N).fill(255), up: [] }); log.push([Math.round(year), 'Turf grows over everything.']);

    // Drop contexts that later digging removed completely, then number the rest from the top as they might be met.
    const seen = new Set(); let volume = new Float64Array(ctx.length);
    for (const c of cols) for (const e of c) { seen.add(e.c); volume[e.c] += (e.t - e.b) * CELL * CELL; }
    for (const c of ctx) c.alive = seen.has(c.id) && volume[c.id] > 0.004;
    // Slivers too small to recognise are taken for the layer beneath.
    for (const c of cols) for (let k = c.length - 1; k > 0; k--) if (!ctx[c[k].c].alive) { c[k - 1].t = c[k].t; c.splice(k, 1); }
    // A vanished context still passes on order: whatever was later than it is later than what it was later than.
    for (const c of ctx) { const out = new Set(), go = r => { for (const d of r) if (ctx[d].alive) out.add(d); else go(ctx[d].rel); }; go(c.rel); out.delete(c.id); c.rel = out; }
    ctx.filter(c => c.alive).forEach(c => { c.volume = volume[c.id]; c.cost = Math.max(0.25, Math.round((0.2 + c.volume * (c.soil === 'wall' ? 0.45 : 0.13)) * 4) / 4); });
    const live = ctx.filter(c => c.alive && c.id !== nat.id), nums = R.shuffle(live.map((c, i) => 101 + i)); live.forEach((c, i) => { c.num = nums[i]; }); nat.num = 100; nat.cost = Infinity;
    // Which questions? Prefer spread out over time.
    const asked = R.shuffle(features.filter(f => f.asked && ctx[f.ctx].alive)).slice(0, 4).sort(() => R() - 0.5);
    const total = live.reduce((s, c) => s + c.cost, 0), need = closure(ctx, asked.map(f => f.ctx)).reduce((s, id) => s + (ctx[id].cost < 99 ? ctx[id].cost : 0), 0);
    const days = Math.ceil(Math.max(need * 0.9, total * 0.72) + 1);
    return { seed, W, H, CELL, cols, ctx, world: Wd, features, asked, structures, snaps, log, end: Math.round(year), days, total, need };
  }

  /** Everything that must come up before these contexts are free, and the contexts themselves. */
  function closure(ctx, ids) {
    const later = ctx.map(() => []); for (const c of ctx) for (const d of c.rel) later[d].push(c.id);
    const out = new Set(), go = id => { if (out.has(id) || !ctx[id].alive) return; out.add(id); later[id].forEach(go); }; ids.forEach(go); return [...out];
  }

  /** A radiocarbon range. It always holds the true year, somewhere, and gives the same answer if asked twice. */
  function lab(site, id) { const y = site.ctx[id].year, r = rng(site.seed * 31 + id), w = r.int(28, 42), off = r.int(-w + 6, w - 6); return [y + off - w, y + off + w]; }

  // ---------- the excavation ----------
  function Dig(site) {
    const cols = site.cols.map(c => c.map(e => ({ ...e }))), ctx = site.ctx;
    const D = { cols, dug: new Map(), order: [], edges: new Map(), finds: new Map(), carbon: new Map(), days: site.days, carbonLeft: 3, spent: 0, mixed: new Set() };
    const topOf = i => cols[i].length ? cols[i][cols[i].length - 1] : null;
    D.top = topOf;
    D.link = (a, b) => { if (!D.edges.has(a)) D.edges.set(a, new Set()); D.edges.get(a).add(b); };
    D.visible = () => { const m = new Map(); for (let i = 0; i < cols.length; i++) { const e = topOf(i); if (e) m.set(e.c, (m.get(e.c) || 0) + 1); } return m; };
    D.covers = id => { const s = new Set(); for (const c of cols) { const k = c.findIndex(e => e.c === id); if (k >= 0) for (let j = k + 1; j < c.length; j++) s.add(c[j].c); } return s; };
    D.neighbours = id => { const s = new Map(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const e = topOf(y * W + x); if (!e || e.c !== id) continue; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const f = topOf(Y * W + X); if (f && f.c !== id) s.set(f.c, (s.get(f.c) || 0) + 1); } } return s; };
    /** Which of two contexts is later? 1 if a is, -1 if b is, 0 if they have no order that can be seen here. */
    D.relation = (a, b) => { const up = (x, y, seen) => { if (x === y) return true; if (seen.has(x)) return false; seen.add(x); for (const d of ctx[x].rel) if (up(d, y, seen)) return true; return false; }; return up(a, b, new Set()) ? 1 : up(b, a, new Set()) ? -1 : 0; };
    D.spend = d => { D.days = Math.round((D.days - d) * 100) / 100; };
    D.edge = (a, b) => { D.spend(0.25); const r = D.relation(a, b); if (r > 0) D.link(a, b); if (r < 0) D.link(b, a); return r; };
    D.dig = id => {
      const c = ctx[id], over = D.covers(id); D.spend(c.cost);
      const finds = c.finds.map(f => ({ ...f }));
      // Dug too soon: part of what lay on top came up with it, and so did something from it.
      for (const o of over) { const f = ctx[o].finds.slice().sort((a, b) => b.from - a.from)[0]; if (f) finds.push({ ...f, intruder: o }); D.mixed.add(id); }
      for (const col of cols) { const k = col.findIndex(e => e.c === id); if (k >= 0) col.length = k; }
      for (const d of c.rel) if (!D.dug.has(d)) D.link(id, d);
      D.finds.set(id, finds); D.dug.set(id, D.order.length); D.order.push(id);
      return { finds, over: [...over] };
    };
    D.date = id => { D.carbonLeft--; const v = lab(site, id); D.carbon.set(id, v); return v; };
    return D;
  }

  // ---------- what the record proves ----------
  /** Bounds on the date of every context from order, finds, radiocarbon and the chronicle, with the reason for each bound. */
  function prove(site, rec) {
    const { ctx, world: w } = site, n = ctx.length, lo = Array(n).fill(START), hi = Array(n).fill(site.end), wl = Array(n).fill(null), wh = Array(n).fill(null);
    const edges = []; for (const [a, s] of rec.edges) for (const b of s) if (b !== 0) edges.push([a, b]);
    const L = (i, v, why) => { if (v > lo[i]) { lo[i] = v; wl[i] = why; return true; } return false; }, U = (i, v, why) => { if (v < hi[i]) { hi[i] = v; wh[i] = why; return true; } return false; };
    for (const [id, fs] of rec.finds) for (const f of fs) L(id, f.from, { find: f, at: id });
    for (const [id, [a, b]] of rec.carbon) { L(id, a, { carbon: true, at: id }); U(id, b, { carbon: true, at: id }); }
    const hz = ctx.filter(c => c.horizon && (rec.dug.has(c.id) || [...rec.edges].some(([a, s]) => a === c.id || s.has(c.id))));
    let go = true, guard = 0;
    while (go && guard++ < 200) {
      go = false;
      for (const [a, b] of edges) { if (L(a, lo[b], { via: b })) go = true; if (U(b, hi[a], { via: a })) go = true; }
      for (const c of hz) { const y = w.chronicle.filter(e => e.kind === c.horizon && e.year >= lo[c.id] && e.year <= hi[c.id]).map(e => e.year); if (!y.length) continue; if (L(c.id, y[0], { chron: y[0], at: c.id, only: y.length === 1 })) go = true; if (U(c.id, y[y.length - 1], { chron: y[y.length - 1], at: c.id, only: y.length === 1 })) go = true; }
    }
    const chase = (why, id) => { const path = [id]; let w2 = why[id]; while (w2 && w2.via !== undefined && path.length < 60) { path.push(w2.via); w2 = why[w2.via]; } return { path, end: w2 }; };
    return { lo, hi, lower: id => chase(wl, id), upper: id => chase(wh, id), clash: ctx.some((c, i) => lo[i] > hi[i]) };
  }
  /** The record of an ideal excavation: everything dug in order, and every radiocarbon sample that helps. */
  function perfect(site) {
    const rec = { edges: new Map(), finds: new Map(), carbon: new Map(), dug: new Map() };
    for (const c of site.ctx) if (c.alive && c.id) { rec.edges.set(c.id, new Set(c.rel)); rec.finds.set(c.id, c.finds); rec.dug.set(c.id, 1); }
    const wide = () => { const p = prove(site, rec); return site.asked.reduce((t, f) => t + Math.log(p.hi[f.ctx] - p.lo[f.ctx] + 20), 0); };
    for (let k = 0; k < 3; k++) {                            // spend each sample where it narrows the answers most
      let best = null, w0 = wide() - 0.05;
      for (const c of site.ctx) if (c.alive && c.grain && !rec.carbon.has(c.id)) { rec.carbon.set(c.id, lab(site, c.id)); const v = wide(); rec.carbon.delete(c.id); if (v < w0) { w0 = v; best = c.id; } }
      if (best === null) break; rec.carbon.set(best, lab(site, best));
    }
    return rec;
  }
  function score(site, answers) {
    const best = prove(site, perfect(site));
    return site.asked.map((f, i) => { const [a, b] = answers[i], w = b - a, ideal = best.hi[f.ctx] - best.lo[f.ctx], hit = f.year >= a && f.year <= b; return { hit, year: f.year, ideal: [best.lo[f.ctx], best.hi[f.ctx]], points: hit ? Math.round(25 * Math.min(1, (ideal + 20) / (w + 20))) : 0 }; });
  }

  const api = { W, H, CELL, START, END, SOIL, rng, noise2, generate, Dig, prove, perfect, score, closure };
  if (typeof module !== 'undefined') module.exports = api; else root.TR = api;
})(this);
