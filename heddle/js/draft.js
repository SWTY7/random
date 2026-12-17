// Heddle: the draft. One repeat of a weave: threading (which shaft each warp end goes through), tie-up (which shafts
// each treadle lifts), treadling (which treadles go down for each pick), plus warp and weft colours.
// The drawdown follows from these three by a boolean product: end e is up on pick p when the shaft it is threaded
// on is lifted by one of the treadles pressed for p. Rising shed throughout: a set bit means "warp on top".
'use strict';
(function (G) {
  const H = G.HD;

  class Draft {
    constructor(o = {}) {
      this.name = o.name || 'Untitled';
      this.family = o.family || 'custom';
      this.shafts = o.shafts || 4;
      this.treadles = o.treadles || 4;
      this.threading = (o.threading || [0, 1, 2, 3]).slice();     // per end: shaft index or -1
      this.tieup = (o.tieup || [3, 6, 12, 9]).slice();             // per treadle: bitmask of shafts lifted
      this.treadling = (o.treadling || [1, 2, 4, 8]).slice();      // per pick: bitmask of treadles pressed
      this.palette = (o.palette || [[236, 228, 210], [44, 62, 92]]).map(c => c.slice());
      this.warpColors = (o.warpColors || this.threading.map(() => 0)).slice();
      this.weftColors = (o.weftColors || this.treadling.map(() => 1)).slice();
      this.weftScale = o.weftScale || this.treadling.map(() => 1); // relative thickness of each pick (overshot pattern weft is thicker)
      this.notes = o.notes || '';
    }
    get ends() { return this.threading.length; }
    get picks() { return this.treadling.length; }
    clone() { return new Draft(JSON.parse(JSON.stringify(this))); }
    lift(p) { let m = 0, t = this.treadling[p]; for (let i = 0; t; i++, t >>>= 1) if (t & 1) m |= this.tieup[i] || 0; return m; }
    up(e, p) { const s = this.threading[e]; return s >= 0 && ((this.lift(p) >>> s) & 1) === 1; }
    // Drawdown of one repeat as rows of picks: dd[p * ends + e]
    drawdown() {
      const E = this.ends, P = this.picks, dd = new Uint8Array(E * P);
      for (let p = 0; p < P; p++) { const L = this.lift(p); for (let e = 0; e < E; e++) { const s = this.threading[e]; dd[p * E + e] = s >= 0 && ((L >>> s) & 1) ? 1 : 0; } }
      return dd;
    }
    // Resize the loom, dropping anything that no longer fits.
    setShafts(n) {
      this.shafts = n;
      this.threading = this.threading.map(s => s < n ? s : -1);
      const m = (1 << n) - 1;
      this.tieup = this.tieup.map(t => t & m);
    }
    setTreadles(n) {
      while (this.tieup.length < n) this.tieup.push(0);
      this.tieup.length = n; this.treadles = n;
      const m = (1 << n) - 1;
      this.treadling = this.treadling.map(t => t & m);
    }
    setEnds(n) {
      const t = this.threading, c = this.warpColors, L = t.length;
      for (let i = L; i < n; i++) { t.push(L ? t[i % L] : 0); c.push(L ? c[i % L] : 0); }
      t.length = n; c.length = n;
    }
    setPicks(n) {
      const t = this.treadling, c = this.weftColors, w = this.weftScale, L = t.length;
      for (let i = L; i < n; i++) { t.push(L ? t[i % L] : 1); c.push(L ? c[i % L] : 1); w.push(L ? w[i % L] : 1); }
      t.length = n; c.length = n; w.length = n;
    }
    // Is this a liftplan (every treadle lifts exactly its own shaft)?
    isLiftplan() { return this.treadles === this.shafts && this.tieup.every((t, i) => t === (1 << i)); }
    toJSON() {
      const o = {};
      for (const k of ['name', 'family', 'shafts', 'treadles', 'threading', 'tieup', 'treadling', 'palette', 'warpColors', 'weftColors', 'weftScale', 'notes']) o[k] = this[k];
      return o;
    }
  }
  H.Draft = Draft;

  // ---------- analysis ----------
  // Longest float of each kind, treating the repeat as cyclic. Infinity: a thread that never interlaces.
  H.analyse = function (d) {
    const E = d.ends, P = d.picks, dd = d.drawdown();
    const run = (get, n, v) => {
      // longest cyclic run of value v; returns Infinity if all n are v
      let all = true; for (let i = 0; i < n; i++) if (get(i) !== v) { all = false; break; }
      if (all) return n ? Infinity : 0;
      let best = 0, cur = 0;
      for (let i = 0; i < 2 * n; i++) { if (get(i % n) === v) { cur++; if (cur > best) best = cur; } else cur = 0; }
      return Math.min(best, n);
    };
    const res = { warpFace: 0, weftFace: 0, warpBack: 0, weftBack: 0, where: {}, loose: [], up: 0 };
    for (let e = 0; e < E; e++) {
      const a = run(p => dd[p * E + e], P, 1), b = run(p => dd[p * E + e], P, 0);
      if (a > res.warpFace) { res.warpFace = a; res.where.warpFace = e; }
      if (b > res.warpBack) { res.warpBack = b; res.where.warpBack = e; }
      if (a === Infinity || b === Infinity) res.loose.push({ kind: 'end', i: e });
    }
    for (let p = 0; p < P; p++) {
      const a = run(e => dd[p * E + e], E, 0), b = run(e => dd[p * E + e], E, 1);
      if (a > res.weftFace) { res.weftFace = a; res.where.weftFace = p; }
      if (b > res.weftBack) { res.weftBack = b; res.where.weftBack = p; }
      if (a === Infinity || b === Infinity) res.loose.push({ kind: 'pick', i: p });
    }
    for (let i = 0; i < dd.length; i++) res.up += dd[i];
    res.warpShare = dd.length ? res.up / dd.length : 0;
    res.maxFloat = Math.max(res.warpFace, res.weftFace, res.warpBack, res.weftBack);
    const used = new Set(d.threading.filter(s => s >= 0));
    res.shaftsUsed = used.size;
    let tm = 0; for (const t of d.treadling) tm |= t;
    res.treadlesUsed = H.popcount(tm);
    res.multi = d.treadling.some(t => H.popcount(t) > 1);
    res.period = { ends: H.period(d.threading.map((s, i) => s + ':' + d.warpColors[i])), picks: H.period(d.treadling.map((t, i) => t + ':' + d.weftColors[i])) };
    // Interlacements per cm-ish: share of cells where a thread changes side (firmness)
    let changes = 0;
    for (let p = 0; p < P; p++) for (let e = 0; e < E; e++) { if (dd[p * E + e] !== dd[p * E + (e + 1) % E]) changes++; if (dd[p * E + e] !== dd[((p + 1) % P) * E + e]) changes++; }
    res.firmness = dd.length ? changes / (2 * dd.length) : 0;
    return res;
  };
  H.popcount = x => { let c = 0; while (x) { x &= x - 1; c++; } return c; };
  H.period = arr => {
    const n = arr.length;
    for (let p = 1; p <= n; p++) { if (n % p) continue; let ok = true; for (let i = p; i < n && ok; i++) if (arr[i] !== arr[i - p]) ok = false; if (ok) return p; }
    return n;
  };

  // ---------- from cloth back to a draft ----------
  // Every distinct warp column needs its own shaft (ends on one shaft always move together), and every distinct
  // row its own treadle. That makes this the smallest loom that weaves the given drawdown.
  H.fromDrawdown = function (dd, E, P, base) {
    const colKey = e => { let s = ''; for (let p = 0; p < P; p++) s += dd[p * E + e]; return s; };
    const shaftOf = new Map(), threading = [], reps = [];
    for (let e = 0; e < E; e++) {
      const k = colKey(e);
      if (!shaftOf.has(k)) { shaftOf.set(k, shaftOf.size); reps.push(e); }
      threading.push(shaftOf.get(k));
    }
    const S = shaftOf.size;
    const liftOf = p => { let m = 0; for (let s = 0; s < S; s++) if (dd[p * E + reps[s]]) m |= 1 << s; return m; };
    const treadleOf = new Map(), treadling = [], tieup = [];
    for (let p = 0; p < P; p++) {
      const L = liftOf(p);
      if (!treadleOf.has(L)) { treadleOf.set(L, treadleOf.size); tieup.push(L); }
      treadling.push(1 << treadleOf.get(L));
    }
    const d = new Draft(Object.assign(base ? base.toJSON() : {}, { shafts: Math.max(1, S), treadles: Math.max(1, tieup.length), threading, tieup, treadling }));
    if (base) { d.warpColors = base.warpColors.slice(0, E); d.weftColors = base.weftColors.slice(0, P); d.weftScale = base.weftScale.slice(0, P); }
    return d;
  };

  // Rewrite a draft so shafts are numbered in order of first use, and treadles likewise (a tidier draft).
  H.tidy = function (d) {
    const sm = new Map();
    for (const s of d.threading) if (s >= 0 && !sm.has(s)) sm.set(s, sm.size);
    for (let s = 0; s < d.shafts; s++) if (!sm.has(s)) sm.set(s, sm.size);
    const mapMask = (m, map) => { let o = 0; for (let i = 0; m; i++, m >>>= 1) if (m & 1) o |= 1 << map.get(i); return o; };
    const tm = new Map();
    for (const t of d.treadling) for (let i = 0, x = t; x; i++, x >>>= 1) if ((x & 1) && !tm.has(i)) tm.set(i, tm.size);
    for (let t = 0; t < d.treadles; t++) if (!tm.has(t)) tm.set(t, tm.size);
    const out = d.clone();
    out.threading = d.threading.map(s => s >= 0 ? sm.get(s) : -1);
    out.tieup = new Array(d.treadles).fill(0);
    d.tieup.forEach((m, t) => { out.tieup[tm.get(t)] = mapMask(m, sm); });
    out.treadling = d.treadling.map(t => mapMask(t, tm));
    return out;
  };

  // The draft for the back of the cloth: every crossing flips, and left and right swap.
  H.otherSide = function (d) {
    const out = d.clone(), fullS = (1 << d.shafts) - 1;
    out.threading = d.threading.slice().reverse(); out.warpColors = d.warpColors.slice().reverse();
    if (d.isLiftplan()) out.treadling = d.treadling.map(t => fullS & ~t);
    else if (d.treadling.every(t => H.popcount(t) <= 1) && d.threading.every(s => s >= 0)) out.tieup = d.tieup.map(m => fullS & ~m);
    else {
      const E = d.ends, P = d.picks, dd = d.drawdown(), b = new Uint8Array(E * P);
      for (let p = 0; p < P; p++) for (let e = 0; e < E; e++) b[p * E + e] = 1 - dd[p * E + (E - 1 - e)];
      const nd = H.fromDrawdown(b, E, P, out);
      nd.warpColors = out.warpColors; nd.name = out.name;
      return nd;
    }
    return out;
  };

  // Two drafts weave the same cloth (structure only)?
  H.sameCloth = function (a, b) {
    if (a.ends !== b.ends || a.picks !== b.picks) return false;
    const x = a.drawdown(), y = b.drawdown();
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
    return true;
  };

  // ---------- compact text form, for links ----------
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const enc = (n, w) => { let s = ''; for (let i = 0; i < w; i++) { s = B64[n & 63] + s; n >>>= 6; } return s; };
  const dec = s => { let n = 0; for (const c of s) n = n * 64 + B64.indexOf(c); return n; };
  H.encodeDraft = function (d) {
    const sw = Math.ceil(d.shafts / 6), tw = Math.ceil(d.treadles / 6);
    const parts = [
      '1', d.shafts, d.treadles,
      d.threading.map(s => B64[s + 1]).join(''),
      d.tieup.map(m => enc(m, sw)).join(''),
      d.treadling.map(m => enc(m, tw)).join(''),
      d.palette.map(c => H.hex(c).slice(1)).join(''),
      d.warpColors.map(c => B64[c]).join(''),
      d.weftColors.map(c => B64[c]).join(''),
      d.weftScale.map(w => B64[Math.round(w * 4)]).join(''),
      encodeURIComponent(d.name),
    ];
    return parts.join('.');
  };
  H.decodeDraft = function (str) {
    const p = str.split('.');
    if (p[0] !== '1' || p.length < 11) throw new Error('not a Heddle draft');
    const shafts = +p[1], treadles = +p[2], sw = Math.ceil(shafts / 6), tw = Math.ceil(treadles / 6);
    const chunk = (s, w) => { const o = []; for (let i = 0; i < s.length; i += w) o.push(dec(s.slice(i, i + w))); return o; };
    const pal = []; for (let i = 0; i < p[6].length; i += 6) pal.push(H.parseHex(p[6].slice(i, i + 6)));
    return new Draft({
      shafts, treadles,
      threading: [...p[3]].map(c => B64.indexOf(c) - 1),
      tieup: chunk(p[4], sw), treadling: chunk(p[5], tw), palette: pal,
      warpColors: [...p[7]].map(c => B64.indexOf(c)), weftColors: [...p[8]].map(c => B64.indexOf(c)),
      weftScale: [...p[9]].map(c => B64.indexOf(c) / 4), name: decodeURIComponent(p.slice(10).join('.')),
    });
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
