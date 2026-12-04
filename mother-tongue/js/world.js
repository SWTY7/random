// Mother Tongue: the world. A continent, one people with one language, and four thousand years.
// Speakers spread over the land; when a speech community grows too large or is cut off, it splits into
// daughter languages, each of which then drifts on its own: regular sound changes, new words, words that
// change meaning, and words borrowed from neighbours.
'use strict';
(function (G) {
  const MT = G.MT, P = MT.P, R = MT.R, LX = MT.LX;

  const W = 100, H = 64;
  const BIOME = { SEA: 0, GRASS: 1, FOREST: 2, HILLS: 3, MOUNT: 4, DESERT: 5, TUNDRA: 6 };
  const BIOME_NAME = ['sea', 'plains', 'forests', 'hills', 'mountains', 'desert', 'tundra'];
  const COST = [Infinity, 1, 1.7, 2.4, 7, 4, 4.5];
  const TICKS = 160;
  const MAX_ALIVE = 16, MAX_NODES = 64;

  class World {
    constructor(seed, opts = {}) {
      this.seedName = String(seed);
      this.seed = MT.hashSeed(seed);
      this.rng = new MT.RNG(this.seed);
      this.W = W; this.H = H;
      this.ticks = opts.ticks || TICKS;
      this.meanings = LX.MEANINGS;
      this.makeLand();
      this.langs = [];
      this.events = [];
      this.etyma = [];
      this.t = 0;
      this.owner = new Int16Array(W * H).fill(-1);
      this.history = [];
      this.names = new Set();
      this.makeProto();
      this.history.push(this.owner.slice());
    }

    // ---------------------------------------------------------------- geography
    makeLand() {
      const rng = this.rng.fork();
      const n1 = MT.makeNoise(rng.u32()), n2 = MT.makeNoise(rng.u32()), n3 = MT.makeNoise(rng.u32());
      const elev = new Float32Array(W * H), moist = new Float32Array(W * H), ridge = new Float32Array(W * H);
      const cx = rng.range(0.42, 0.58), cy = rng.range(0.42, 0.58);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const u = x / W, v = y / H;
        const dx = (u - cx) * 1.15, dy = (v - cy) * 1.35;
        const radial = 1 - Math.sqrt(dx * dx + dy * dy) * 1.9;
        const e = n1(u * 3.2, v * 3.2 * H / W * 1.4, 5) * 0.75 + radial * 0.55;
        elev[y * W + x] = e;
        ridge[y * W + x] = 1 - Math.abs(n3(u * 4.5 + 3, v * 4.5, 3) * 2 - 1);
        moist[y * W + x] = n2(u * 4, v * 4, 3);
      }
      // sea level at a land fraction of about 48%
      const sorted = Float32Array.from(elev).sort();
      const sea = sorted[Math.floor(sorted.length * 0.52)];
      const sortedR = Float32Array.from(ridge).sort();
      const ridgeT = sortedR[Math.floor(sortedR.length * 0.9)];
      this.elev = elev; this.seaLevel = sea;
      this.biome = new Uint8Array(W * H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x, e = elev[i];
        if (e < sea || x === 0 || y === 0 || x === W - 1 || y === H - 1) { this.biome[i] = BIOME.SEA; continue; }
        const lat = y / H;
        const hgt = e - sea;
        let b = BIOME.GRASS;
        if (ridge[i] > ridgeT && hgt > 0.03) b = BIOME.MOUNT;
        else if (ridge[i] > ridgeT - 0.06 && hgt > 0.02 || hgt > 0.22) b = BIOME.HILLS;
        else if (lat < 0.14 + moist[i] * 0.06) b = BIOME.TUNDRA;
        else if (lat > 0.72 && moist[i] < 0.42) b = BIOME.DESERT;
        else if (moist[i] > 0.55) b = BIOME.FOREST;
        this.biome[i] = b;
      }
      // keep only the largest landmass plus islands of a decent size; remove specks
      const comp = new Int32Array(W * H).fill(-1), sizes = [];
      for (let i = 0; i < W * H; i++) {
        if (this.biome[i] === BIOME.SEA || comp[i] >= 0) continue;
        const id = sizes.length, stack = [i];
        comp[i] = id; let n = 0;
        while (stack.length) {
          const c = stack.pop(); n++;
          for (const d of this.nb4(c)) if (this.biome[d] !== BIOME.SEA && comp[d] < 0) { comp[d] = id; stack.push(d); }
        }
        sizes.push(n);
      }
      for (let i = 0; i < W * H; i++) if (comp[i] >= 0 && sizes[comp[i]] < 6) this.biome[i] = BIOME.SEA;
      this.landCount = 0;
      for (let i = 0; i < W * H; i++) if (this.biome[i] !== BIOME.SEA) this.landCount++;
    }
    nb4(i) {
      const x = i % W, y = (i / W) | 0, out = [];
      if (x > 0) out.push(i - 1);
      if (x < W - 1) out.push(i + 1);
      if (y > 0) out.push(i - W);
      if (y < H - 1) out.push(i + W);
      return out;
    }
    region(cx, cy) {
      const ns = cy < H * 0.36 ? 'north' : cy > H * 0.64 ? 'south' : '';
      const ew = cx < W * 0.36 ? 'west' : cx > W * 0.64 ? 'east' : '';
      if (!ns && !ew) return 'the heartland';
      return 'the ' + (ns && ew ? ns + '-' + ew : ns || ew);
    }

    // ---------------------------------------------------------------- languages
    newLang(parent, lex, stress, cells, hue, hueW) {
      const L = {
        id: this.langs.length, parent: parent ? parent.id : -1, children: [], born: this.t, died: null, alive: true,
        lex, stress, rules: [], hue, hueW, depth: parent ? parent.depth + 1 : 0, cells: 0,
        rate: this.rng.range(0.65, 1.4), lexRate: this.rng.range(0.7, 1.3), pending: [], deathReason: null, absorbedBy: -1,
        loans: 0, coined: 0, shifted: 0, name: '', proto: false,
      };
      this.langs.push(L);
      if (parent) parent.children.push(L.id);
      for (const c of cells) this.owner[c] = L.id;
      L.cells = cells.length;
      L.name = this.nameFor(L);
      return L;
    }
    nameFor(L) {
      const keys = ['person', 'speak', 'tongue', 'man', 'word', 'we', 'live', 'earth', 'name', 'river', 'mountain', 'sun'];
      for (let pass = 0; pass < 3; pass++) for (let k = 0; k < keys.length; k++) {
        const mi = this.meaningIndex(keys[(k + L.id) % keys.length]);
        const name = LX.nameFrom(L.lex[mi].form, (L.id + pass * 3 + k) % 8);
        if (!this.names.has(name) && name.length >= 4) { this.names.add(name); return name; }
      }
      const name = 'Lang' + L.id;
      this.names.add(name);
      return name;
    }
    meaningIndex(key) {
      if (!this._mi) this._mi = new Map(this.meanings.map((m, i) => [m.key, i]));
      return this._mi.get(key);
    }
    displayName(L) { return L.proto ? 'Proto-' + L.name : L.name; }

    newEtymon(mi, form, origin, lang) {
      const e = { id: this.etyma.length, mi, form, origin, lang: lang ? lang.id : -1, t: this.t };
      this.etyma.push(e);
      return e.id;
    }
    makeWord(form, ety, origin, lang, extra) {
      return Object.assign({ form, ety, origin, t: this.t, lang: lang ? lang.id : -1, hist: { prev: null, t: this.t, lang: lang ? lang.id : -1, form, what: origin } }, extra || {});
    }

    makeProto() {
      const rng = this.rng;
      const ph = LX.makeProto(rng);
      this.protoPhonology = ph;
      const seen = new Set();
      const lex = [];
      for (let mi = 0; mi < this.meanings.length; mi++) {
        let form;
        for (let tries = 0; tries < 40; tries++) {
          form = LX.makeWord(ph, rng, LX.sylCount(this.meanings[mi], rng));
          if (!seen.has(P.str(form))) break;
        }
        seen.add(P.str(form));
        lex.push(this.makeWord(form, -1, 'proto', null));
      }
      // homeland: a grassland or forest cell well inland
      let home = -1, best = -1;
      for (let k = 0; k < 400; k++) {
        const i = rng.int(W * H);
        const b = this.biome[i];
        if (b !== BIOME.GRASS && b !== BIOME.FOREST) continue;
        let land = 0;
        const x = i % W, y = (i / W) | 0;
        for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < W && yy < H && this.biome[yy * W + xx] !== BIOME.SEA) land++;
        }
        const score = land + rng.next() * 8;
        if (score > best) { best = score; home = i; }
      }
      const cells = [home, ...this.nb4(home).filter(c => this.biome[c] !== BIOME.SEA)];
      const root = this.newLang(null, lex, ph.stress, cells, rng.range(0, 360), 360);
      for (const w of lex) { w.lang = root.id; w.hist.lang = root.id; }
      for (let mi = 0; mi < lex.length; mi++) lex[mi].ety = lex[mi].hist.ety = this.newEtymon(mi, lex[mi].form, 'proto', root);
      this.root = root;
      this.home = home;
      this.event('origin', [root.id], `${root.name} is spoken by a small people in ${this.region(home % W, home / W | 0)}, among the ${BIOME_NAME[this.biome[home]]}.`);
    }

    event(type, langs, text, extra) {
      this.events.push(Object.assign({ t: this.t, type, langs, text }, extra || {}));
    }

    alive() { return this.langs.filter(L => L.alive); }

    // ---------------------------------------------------------------- the main loop
    run() { while (this.t < this.ticks) this.step(); this.finish(); return this; }

    step() {
      this.t++;
      const alive = this.alive();
      this.rng.shuffle(alive);
      this.cellLists();
      this.expand(alive);
      this.cellLists();
      this.borders();
      for (const L of alive) if (L.alive) { this.soundChange(L); this.lexicalChange(L); }
      this.contact();
      this.splits();
      this.deaths();
      this.history.push(this.owner.slice());
    }

    cellLists() {
      this.cellsOf = new Map();
      for (const L of this.langs) if (L.alive) this.cellsOf.set(L.id, []);
      for (let i = 0; i < W * H; i++) { const o = this.owner[i]; if (o >= 0) this.cellsOf.get(o).push(i); }
      for (const [id, cs] of this.cellsOf) this.langs[id].cells = cs.length;
    }

    expand(alive) {
      const rng = this.rng;
      for (const L of alive) {
        const cells = this.cellsOf.get(L.id);
        if (!cells.length) continue;
        // speakers spread from the edge of their land, so effort scales with the frontier
        const frontier = cells.filter(c => this.nb4(c).some(n => this.owner[n] !== L.id && this.biome[n] !== BIOME.SEA) || (rng.chance(0.08) && this.nb4(c).some(n => this.biome[n] === BIOME.SEA)));
        if (!frontier.length) continue;
        const attempts = 2 + Math.ceil(frontier.length * 1.6);
        for (let a = 0; a < attempts; a++) {
          const c = rng.pick(frontier);
          let n = rng.pick(this.nb4(c));
          if (this.biome[n] === BIOME.SEA) {
            // occasionally a boat crosses a narrow strait
            if (!rng.chance(0.05)) continue;
            const d = n - c;
            let m = n, k = 0;
            while (k < 5 && this.biome[m] === BIOME.SEA) { const nx = m + d; if (nx < 0 || nx >= W * H || Math.abs((nx % W) - (m % W)) > 1) break; m = nx; k++; }
            if (this.biome[m] === BIOME.SEA) continue;
            n = m;
          }
          const o = this.owner[n];
          const cost = COST[this.biome[n]];
          if (o === L.id) continue;
          if (o < 0) {
            if (rng.chance(1 / cost)) { this.owner[n] = L.id; cells.push(n); }
          } else {
            const B = this.langs[o];
            const ratio = Math.sqrt(Math.max(1, cells.length) / Math.max(1, B.cells));
            if (rng.chance(0.025 * ratio / cost)) {
              this.owner[n] = L.id; cells.push(n);
              B.cells--; L.cells++;
              if (rng.chance(0.08)) this.borrow(B, L, 'substrate');
              if (B.cells <= 0) { B.absorbedBy = L.id; }
            }
          }
        }
      }
    }

    // Shared border lengths between living languages
    borders() {
      const bm = new Map();
      for (let i = 0; i < W * H; i++) {
        const a = this.owner[i];
        if (a < 0) continue;
        if ((i % W) < W - 1) { const b = this.owner[i + 1]; if (b >= 0 && b !== a) { const k = a < b ? a * 1000 + b : b * 1000 + a; bm.set(k, (bm.get(k) || 0) + 1); } }
        if (i + W < W * H) { const b = this.owner[i + W]; if (b >= 0 && b !== a) { const k = a < b ? a * 1000 + b : b * 1000 + a; bm.set(k, (bm.get(k) || 0) + 1); } }
      }
      this.borderMap = bm;
    }
    neighbours(L) {
      const out = [];
      for (const [k, n] of this.borderMap) {
        const a = Math.floor(k / 1000), b = k % 1000;
        if (a === L.id) out.push([this.langs[b], n]);
        else if (b === L.id) out.push([this.langs[a], n]);
      }
      return out;
    }

    forms(L) { return L.lex.map(w => w.form); }

    soundChange(L) {
      const rng = this.rng;
      L.pending = L.pending.filter(p => p.until >= this.t);
      let rule = null, areal = null;
      if (L.pending.length && rng.chance(0.25)) {
        const p = rng.pick(L.pending);
        rule = R.propose(this.forms(L), L.stress, rng, [p.kind]);
        if (rule) { areal = p.from; L.pending = L.pending.filter(q => q !== p); }
      }
      if (!rule && rng.chance(0.085 * L.rate)) rule = R.propose(this.forms(L), L.stress, rng);
      if (!rule) return;
      this.applyRule(L, rule, areal);
    }

    applyRule(L, rule, areal) {
      const rec = { t: this.t, kind: rule.kind, name: rule.name, note: rule.note, areal: areal == null ? -1 : areal, changed: [] };
      if (rule.map && rule.simple && rule.envKey) { rec.map = [...rule.map]; rec.envKey = rule.envKey; rec.kept = []; }
      if (rule.stress) {
        rec.from = L.stress;
        L.stress = rule.stress;
      } else {
        const lex = L.lex.slice();
        for (let mi = 0; mi < lex.length; mi++) {
          const w = lex[mi];
          const nf = R.apply(w.form, rule, L.stress);
          if (nf === w.form) {
            if (rec.kept && rec.kept.length < 8 && w.form.some(x => rule.map.has(x))) rec.kept.push([mi, w.form]);
            continue;
          }
          rec.changed.push([mi, w.form, nf]);
          lex[mi] = Object.assign({}, w, { form: nf, hist: { prev: w.hist, t: this.t, lang: L.id, form: nf, what: 'sound', rule: rule.name, note: rule.note } });
        }
        L.lex = lex;
      }
      L.rules.push(rec);
      const src = areal != null && areal >= 0 ? this.langs[areal] : null;
      this.event('sound', [L.id], `${this.displayName(L)}: ${rule.name.toLowerCase()} (${rule.note})${src ? `, spreading from ${this.displayName(src)}` : ''}.`, { rule: L.rules.length - 1 });
      // neighbours may catch the same habit
      for (const [N, n] of this.neighbours(L)) {
        if (n >= 3 && this.rng.chance(Math.min(0.45, n / 30))) N.pending.push({ kind: rule.kind, from: L.id, until: this.t + 8 });
      }
    }

    lexicalChange(L) {
      const rng = this.rng;
      const ph = () => this._ph || (this._ph = LX.phonologyOf(this.forms(L), L.stress));
      this._ph = null;
      // homophones put pressure on one of the pair
      const byForm = new Map();
      for (let mi = 0; mi < L.lex.length; mi++) {
        const k = P.str(L.lex[mi].form);
        if (!byForm.has(k)) byForm.set(k, []);
        byForm.get(k).push(mi);
      }
      let lex = null;
      for (let mi = 0; mi < L.lex.length; mi++) {
        const m = this.meanings[mi];
        let p = LX.REPLACE[m.stab] * L.lexRate;
        const same = byForm.get(P.str(L.lex[mi].form));
        if (same.length > 1 && same[0] !== mi) p += 0.03;
        if (!rng.chance(p)) continue;
        if (!lex) lex = L.lex.slice();
        const r = rng.next();
        const nbs = this.neighbours(L);
        if (r < 0.4 && m.rel.length) {
          const rk = rng.pick(m.rel), ri = this.meaningIndex(rk);
          const src = (lex[ri]);
          if (src.ety === lex[mi].ety) continue;
          lex[mi] = Object.assign({}, src, { origin: 'shift', from: ri, t: this.t, hist: { prev: src.hist, t: this.t, lang: L.id, form: src.form, what: 'shift', from: ri } });
          L.shifted++;
        } else if (r < 0.55 && nbs.length) {
          L.lex = lex; lex = null;
          const D = rng.weighted(nbs.map(([N, n]) => [N, n * Math.sqrt(N.cells + 1)]));
          this.borrow(D, L, 'contact', mi);
          lex = L.lex.slice();
        } else {
          let form;
          for (let k = 0; k < 10; k++) {
            form = LX.makeWord(ph(), rng, LX.sylCount(m, rng));
            if (!byForm.has(P.str(form))) break;
          }
          const ety = this.newEtymon(mi, form, 'coined', L);
          lex[mi] = this.makeWord(form, ety, 'coined', L);
          L.coined++;
        }
      }
      if (lex) L.lex = lex;
    }

    // Recipient takes donor's word, fitted to its own sounds
    borrow(D, L, why, mi) {
      if (!D || !L || D === L) return;
      const rng = this.rng;
      if (mi == null) mi = rng.weighted(this.meanings.map((m, i) => [i, (6 - m.stab) ** 2]));
      const dw = D.lex[mi], lw = L.lex[mi];
      if (dw.ety === lw.ety) return;
      const inv = new Set();
      for (const w of L.lex) for (const s of w.form) inv.add(s);
      const form = dw.form.map(s => {
        if (inv.has(s)) return s;
        let best = s, bd = 9;
        const cons = P.isC(s);
        for (const t of inv) { if (P.isC(t) !== cons) continue; const d = P.dist(s, t); if (d < bd) { bd = d; best = t; } }
        return best;
      });
      const lex = L.lex.slice();
      lex[mi] = Object.assign({}, dw, { form, origin: 'loan', src: D.id, srcForm: dw.form, t: this.t, why, hist: { prev: dw.hist, t: this.t, lang: L.id, form, what: 'loan', src: D.id } });
      L.lex = lex;
      L.loans++;
    }

    contact() {
      const rng = this.rng;
      for (const [k, n] of this.borderMap) {
        if (!rng.chance(Math.min(0.2, n / 110))) continue;
        const A = this.langs[Math.floor(k / 1000)], B = this.langs[k % 1000];
        if (!A.alive || !B.alive) continue;
        const pa = Math.sqrt(A.cells + 1), pb = Math.sqrt(B.cells + 1);
        if (rng.chance(pa / (pa + pb))) this.borrow(A, B, 'contact'); else this.borrow(B, A, 'contact');
      }
    }

    components(cells) {
      const set = new Set(cells), seen = new Set(), comps = [];
      for (const c of cells) {
        if (seen.has(c)) continue;
        const comp = [], stack = [c];
        seen.add(c);
        while (stack.length) {
          const x = stack.pop(); comp.push(x);
          for (const d of this.nb4(x)) if (set.has(d) && !seen.has(d)) { seen.add(d); stack.push(d); }
        }
        comps.push(comp);
      }
      return comps.sort((a, b) => b.length - a.length);
    }

    splits() {
      const rng = this.rng;
      this.cellLists();
      for (const L of this.alive()) {
        if (this.alive().length >= MAX_ALIVE || this.langs.length >= MAX_NODES - 3) return;
        if (this.t - L.born < 6) continue;
        const cells = this.cellsOf.get(L.id);
        if (!cells || cells.length < 8) continue;
        const comps = this.components(cells);
        const big = comps.filter(c => c.length >= 5);
        let groups = null, why = '';
        if (big.length >= 2 && rng.chance(0.2)) {
          groups = big.slice(0, 3);
          for (const c of comps) if (!groups.includes(c)) groups[0].push(...c);
          why = 'cut off from one another';
        } else if (cells.length >= 34 && this.t - L.born >= 8) {
          // how spread out is it?
          let sx = 0, sy = 0;
          for (const c of cells) { sx += c % W; sy += (c / W) | 0; }
          sx /= cells.length; sy /= cells.length;
          let far = 0;
          for (const c of cells) far = Math.max(far, Math.hypot(c % W - sx, ((c / W) | 0) - sy));
          if (far > 9 && rng.chance(0.05 + Math.min(0.12, (far - 9) * 0.01))) {
            groups = this.partition(cells, rng.chance(0.25) && cells.length > 90 ? 3 : 2);
            why = 'drifting apart over a wide territory';
          }
        }
        if (groups) this.split(L, groups, why);
      }
    }

    // Split a territory into k compact parts around far-apart seeds
    partition(cells, k) {
      const rng = this.rng;
      const xy = c => [c % W, (c / W) | 0];
      const dist = (a, b) => { const [ax, ay] = xy(a), [bx, by] = xy(b); return (ax - bx) ** 2 + (ay - by) ** 2; };
      const seeds = [rng.pick(cells)];
      while (seeds.length < k + 1) {
        let best = cells[0], bd = -1;
        for (const c of cells) { let d = Infinity; for (const s of seeds) d = Math.min(d, dist(c, s)); if (d > bd) { bd = d; best = c; } }
        seeds.push(best);
      }
      seeds.shift();
      const groups = seeds.map(() => []);
      for (const c of cells) {
        let bi = 0, bd = Infinity;
        seeds.forEach((s, i) => { const d = dist(c, s) * rng.range(0.8, 1.2); if (d < bd) { bd = d; bi = i; } });
        groups[bi].push(c);
      }
      return groups.filter(g => g.length);
    }

    split(L, groups, why) {
      L.alive = false; L.died = this.t; L.deathReason = 'split'; L.proto = true;
      const k = groups.length;
      const kids = [];
      for (let i = 0; i < k; i++) {
        const hue = L.hue - L.hueW / 2 + L.hueW * (i + 0.5) / k;
        const D = this.newLang(L, L.lex.slice(), L.stress, groups[i], hue, L.hueW / k * 0.9);
        D.rate = MT.clamp(L.rate * this.rng.range(0.8, 1.25), 0.5, 1.6);
        kids.push(D);
      }
      const where = kids.map(D => {
        let sx = 0, sy = 0;
        for (const c of groups[kids.indexOf(D)]) { sx += c % W; sy += (c / W) | 0; }
        const n = groups[kids.indexOf(D)].length;
        return `${D.name} in ${this.region(sx / n, sy / n)}`;
      });
      this.event('split', [L.id, ...kids.map(D => D.id)], `${this.displayName(L)} breaks up, its speakers ${why}: ${where.join(', ')}.`);
    }

    deaths() {
      for (const L of this.langs) {
        if (!L.alive) continue;
        let n = 0;
        for (let i = 0; i < W * H; i++) if (this.owner[i] === L.id) { n = 1; break; }
        if (n) continue;
        L.alive = false; L.died = this.t; L.deathReason = 'absorbed';
        const by = L.absorbedBy >= 0 ? this.langs[L.absorbedBy] : null;
        this.event('death', by ? [L.id, by.id] : [L.id], `${L.name} dies out${by ? `, its last speakers going over to ${this.displayName(by)}` : ''}.`);
      }
    }

    finish() {
      this.cellLists();
      this.borders();
      this.leaves = this.alive();
      this.event('end', this.leaves.map(L => L.id), `After ${MT.yearOf(this.t)} years, ${this.leaves.length} languages descended from ${this.displayName(this.root)} are spoken.`);
    }

    // ---------------------------------------------------------------- queries
    ancestors(L) { const out = []; let p = L; while (p.parent >= 0) { p = this.langs[p.parent]; out.push(p); } return out; }
    lineage(L) { return [L, ...this.ancestors(L)].reverse(); }
    descendantsAlive(L) {
      const out = [];
      const walk = X => { if (X.alive) out.push(X); for (const c of X.children) walk(this.langs[c]); };
      walk(L);
      return out;
    }
    mrca(A, B) {
      const a = new Set(this.lineage(A).map(L => L.id));
      for (const X of [B, ...this.ancestors(B)]) if (a.has(X.id)) return X;
      return this.root;
    }
    // All sound changes on the path from ancestor anc (exclusive) down to L, in order
    rulesBetween(anc, L) {
      const line = this.lineage(L);
      const i = line.indexOf(anc);
      const out = [];
      for (const X of line.slice(i + 1)) for (const r of X.rules) out.push(Object.assign({ lang: X.id }, r));
      return out;
    }
    // Word history as a list from oldest to newest
    wordHistory(w) {
      const out = [];
      for (let h = w.hist; h; h = h.prev) out.push(h);
      return out.reverse();
    }
    // Owner map at tick t
    ownerAt(t) { return this.history[MT.clamp(Math.round(t), 0, this.history.length - 1)]; }
  }

  World.BIOME = BIOME; World.BIOME_NAME = BIOME_NAME;
  MT.World = World;
})(globalThis);
