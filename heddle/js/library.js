// Heddle: the pattern library. Every design is a small "recipe" (a family of weave and its parameters, plus a
// colour plan), which builds a Draft. Recipes are what the gallery breeds and what the puzzles are made from.
'use strict';
(function (G) {
  const H = G.HD;
  const { Draft } = H;

  // ---------- sequences of shafts ----------
  // Runs: walk up r1 shafts, then down r2, then up r3... wrapping round n shafts. Equal pairs return to the start,
  // which keeps the repeat seamless.
  H.seqRuns = function (n, runs, start = 0) {
    const out = [];
    let x = start, dir = 1;
    out.push(H.mod(x, n));
    runs.forEach((r, i) => {
      for (let k = 0; k < r; k++) { x += dir; out.push(H.mod(x, n)); }
      dir = -dir;
    });
    out.pop(); // the last end equals the first of the next repeat when the runs balance
    return out;
  };
  H.SEQ = {
    straight: n => H.range(n),
    point: n => H.seqRuns(n, [n - 1, n - 1]),
    broken: n => { const h = Math.floor(n / 2); return H.range(h).concat(H.range(n - h).map(i => n - 1 - i)); },
    rosepath: n => n === 4 ? [0, 1, 2, 3, 0, 3, 2, 1] : H.seqRuns(n, [n - 1, 1, 1, n - 1]).concat([]),
    herringbone: (n, p) => H.seqRuns(n, [p.L, p.L]),
    undulating: (n, p) => H.seqRuns(n, p.runs),
    advancing: (n, p) => { const o = []; for (let k = 0; k < n; k++) for (let i = 0; i < p.g; i++) o.push(H.mod(k * p.step + i, n)); return o; },
  };
  const balanced = runs => { let s = 0; runs.forEach((r, i) => s += i % 2 ? -r : r); return s; };

  // ---------- builders by family ----------
  const B = {};
  B.plain = (p) => new Draft({ shafts: 2, treadles: 2, threading: [0, 1], tieup: [1, 2], treadling: [1, 2] });
  B.basket = (p) => { const k = p.k || 2; const th = [], tr = []; for (let i = 0; i < k; i++) th.push(0); for (let i = 0; i < k; i++) th.push(1); return new Draft({ shafts: 2, treadles: 2, threading: th, tieup: [1, 2], treadling: th.map(s => 1 << s) }); };
  B.twill = (p) => {
    const n = p.n, tie = p.tie; // tie: up/down run lengths, sum n
    const pat = []; tie.forEach((r, i) => { for (let k = 0; k < r; k++) pat.push(i % 2 === 0 ? 1 : 0); });
    const tieup = H.range(n).map(t => { let m = 0; for (let s = 0; s < n; s++) if (pat[H.mod(s - t, n)]) m |= 1 << s; return m; });
    const seq = (style, params) => (H.SEQ[style] || H.SEQ.straight)(n, params || {});
    const threading = seq(p.thread, p.threadP);
    const tseq = p.tread === 'drawn' ? threading.slice() : seq(p.tread, p.treadP);
    const treadling = (p.treadRev ? tseq.slice().reverse() : tseq).map(t => 1 << t);
    return new Draft({ shafts: n, treadles: n, threading, tieup, treadling });
  };
  B.satin = (p) => {
    const n = p.n, c = p.counter;
    const tieup = H.range(n).map(t => { const s = H.mod(t * c, n); return p.warpFaced ? ((1 << n) - 1) & ~(1 << s) : 1 << s; });
    return new Draft({ shafts: n, treadles: n, threading: H.range(n), tieup, treadling: H.range(n).map(t => 1 << t) });
  };
  // Overshot on four shafts. Blocks A..D sit on shaft pairs 12, 23, 34, 41. Ends alternate odd and even shafts so a
  // plain-weave "tabby" pick can go between every pattern pick. Treadled as drawn in.
  const OS_BLOCK = [[0, 1], [1, 2], [2, 3], [3, 0]];
  B.overshot = (p) => {
    const seq = p.path.concat(p.path.slice(1, -1).reverse()); // palindrome of {b, len}
    const threading = [], blockOfEnd = [];
    let parity = 0;
    seq.forEach((blk, bi) => {
      const [a, b] = OS_BLOCK[blk.b];
      for (let k = 0; k < blk.len; k++) { const s = (a % 2 === parity) ? a : b; threading.push(s); blockOfEnd.push(bi); parity ^= 1; }
    });
    if (threading.length % 2) { const last = seq[seq.length - 1]; const [a, b] = OS_BLOCK[last.b]; threading.push(a % 2 === parity ? a : b); }
    // tie-up: treadles 0-3 lift the shafts NOT in the block (the pattern weft floats over the block), 4 and 5 are tabby
    const tieup = OS_BLOCK.map(([a, b]) => 15 & ~(1 << a) & ~(1 << b)).concat([5, 10]);
    const treadling = [], weftColors = [], weftScale = [];
    let tab = 0;
    for (const blk of seq) {
      const n = Math.max(1, Math.round(blk.len * (p.square || 0.6)));
      for (let k = 0; k < n; k++) {
        treadling.push(1 << blk.b); weftColors.push(2); weftScale.push(1.6);
        treadling.push(1 << (4 + tab)); weftColors.push(1); weftScale.push(0.55); tab ^= 1;
      }
    }
    if (tab) { treadling.push(1 << 5); weftColors.push(1); weftScale.push(0.55); }
    return new Draft({ shafts: 4, treadles: 6, threading, tieup, treadling, warpColors: threading.map(() => 0), weftColors, weftScale });
  };
  // A profile: block threading order, block treadling order, and which blocks show pattern in each row.
  function profileRows(p) {
    const cols = [], rows = [];
    for (const c of p.colSeq) cols.push(c);
    for (const r of p.rowSeq) rows.push(r);
    return { cols, rows };
  }
  // Summer and winter: two tie-down shafts (0,1) and one pattern shaft per block. Unit: tie-down 1, X, tie-down 2, X.
  B.summerwinter = (p) => {
    const nb = p.blocks, S = 2 + nb;
    const { cols, rows } = profileRows(p);
    const threading = [];
    cols.forEach(c => { for (let u = 0; u < p.width; u++) threading.push(0, 2 + c.b, 1, 2 + c.b); });
    const treadling = [], weftColors = [], weftScale = [];
    const allX = ((1 << S) - 1) & ~3;
    rows.forEach(r => {
      for (let u = 0; u < p.height; u++) for (const td of [0, 1]) {
        // pattern pick: tie-down + the pattern shafts of the background blocks
        let L = 1 << td;
        for (let b = 0; b < nb; b++) if (!p.tie[r.b][b]) L |= 1 << (2 + b);
        treadling.push(L); weftColors.push(2); weftScale.push(1.5);
        treadling.push(td === 0 ? 3 : allX); weftColors.push(1); weftScale.push(0.55);
      }
    });
    return new Draft({ shafts: S, treadles: S, threading, tieup: H.range(S).map(i => 1 << i), treadling, warpColors: threading.map(() => 0), weftColors, weftScale });
  };
  // Twill blocks: each block has four shafts of its own and weaves either 3/1 (warp shows) or 1/3 (weft shows).
  B.twillblocks = (p) => {
    const nb = p.blocks, S = 4 * nb;
    const { cols, rows } = profileRows(p);
    const threading = [];
    cols.forEach(c => { for (let u = 0; u < p.width; u++) for (let k = 0; k < 4; k++) threading.push(4 * c.b + k); });
    const treadling = [];
    rows.forEach(r => {
      for (let u = 0; u < p.height; u++) for (let k = 0; k < 4; k++) {
        let L = 0;
        for (let b = 0; b < nb; b++) {
          if (p.tie[r.b][b]) { for (let i = 0; i < 3; i++) L |= 1 << (4 * b + H.mod(k + i, 4)); }
          else L |= 1 << (4 * b + k);
        }
        treadling.push(L);
      }
    });
    return new Draft({ shafts: S, treadles: S, threading, tieup: H.range(S).map(i => 1 << i), treadling });
  };
  H.BUILDERS = B;

  // ---------- colour plans ----------
  H.colorSeq = function (scheme, len, rng, ncol) {
    const out = [];
    switch (scheme.kind) {
      case 'solid': for (let i = 0; i < len; i++) out.push(scheme.a); break;
      case 'alt': for (let i = 0; i < len; i++) out.push(Math.floor(i / scheme.k) % 2 ? scheme.b : scheme.a); break;
      case 'logcabin': for (let i = 0; i < len; i++) { const blk = Math.floor(i / scheme.block) % 2; out.push((i % 2) ^ blk ? scheme.b : scheme.a); } break;
      case 'stripes': { let i = 0; while (out.length < len) { const s = scheme.stripes[i++ % scheme.stripes.length]; for (let k = 0; k < s.w && out.length < len; k++) out.push(s.c); } break; }
      default: for (let i = 0; i < len; i++) out.push(0);
    }
    return out;
  };

  // ---------- palettes ----------
  const PALETTES = [
    { name: 'Indigo and undyed', make: r => [[238, 230, 212], [38, 58, 104], [93, 122, 170], [22, 30, 52]] },
    { name: 'Madder', make: r => [[240, 228, 205], [158, 44, 38], [72, 38, 30], [214, 150, 92]] },
    { name: 'Weld and woad', make: r => [[236, 222, 160], [52, 92, 120], [104, 142, 80], [250, 246, 230]] },
    { name: 'Heather', make: r => { const h = r.range(250, 330); return [H.hsl(h, 0.12, 0.88), H.hsl(h, 0.28, 0.45), H.hsl(h + 40, 0.22, 0.32), H.hsl(h - 60, 0.2, 0.62)]; } },
    { name: 'Moorland', make: r => [[214, 200, 170], [110, 92, 64], [62, 76, 52], [160, 64, 50]] },
    { name: 'Lichen', make: r => [[226, 230, 214], [140, 158, 112], [70, 82, 64], [196, 170, 92]] },
    { name: 'Harbour', make: r => [[232, 236, 236], [24, 44, 66], [196, 66, 52], [92, 140, 160]] },
    { name: 'Walnut', make: r => [[226, 208, 178], [88, 58, 36], [150, 104, 64], [40, 28, 22]] },
    { name: 'Complement', make: r => { const h = r.int(360); return [H.hsl(h, 0.25, 0.9), H.hsl(h, 0.55, 0.38), H.hsl(h + 180, 0.5, 0.45), H.hsl(h + 20, 0.4, 0.2)]; } },
    { name: 'Triad', make: r => { const h = r.int(360); return [H.hsl(h + 60, 0.2, 0.92), H.hsl(h, 0.6, 0.42), H.hsl(h + 120, 0.45, 0.4), H.hsl(h + 240, 0.5, 0.35)]; } },
    { name: 'Ramp', make: r => { const h = r.int(360), s = 0.25 + r.next() * 0.35; return [H.hsl(h, s * 0.4, 0.9), H.hsl(h, s, 0.66), H.hsl(h, s, 0.42), H.hsl(h, s, 0.22)]; } },
    { name: 'Charcoal and gold', make: r => [[44, 42, 44], [214, 168, 70], [236, 230, 214], [120, 40, 46]] },
  ];
  H.PALETTES = PALETTES;

  // ---------- names ----------
  const ADJ = ['Lantern', 'Orchard', 'Miller\'s', 'Winter', 'Harrow', 'Chapel', 'Tinker\'s', 'Midsummer', 'Ferry', 'Bramble', 'Weaver\'s', 'Lark', 'Saltmarsh', 'Quarry', 'Barley', 'Rook', 'Candle', 'Hedgerow', 'Shepherd\'s', 'Lighthouse', 'Copper', 'Thistle', 'Kiln', 'Plough', 'Wren\'s'];
  const NOUN = { twill: ['Twill', 'Path', 'Ladder', 'Lane', 'Ridge', 'Furrow', 'Steps'], point: ['Diamond', 'Eye', 'Lozenge', 'Window', 'Crossing'], satin: ['Satin', 'Sheen', 'Gloss'], overshot: ['Rose', 'Star', 'Wheel', 'Chariot', 'Snowball', 'Lattice', 'Table', 'Compass'], blocks: ['Checkers', 'Tiles', 'Courtyard', 'Quilt', 'Pavement', 'Window', 'Garden'], plain: ['Tabby', 'Cloth', 'Linen'], waffle: ['Waffle', 'Honeycomb', 'Cells'] };
  H.makeName = (rng, kind) => rng.pick(ADJ) + ' ' + rng.pick(NOUN[kind] || NOUN.twill);

  // ---------- random recipes ----------
  function randomTie(rng, n) {
    for (;;) {
      const runs = []; let left = n;
      while (left > 0) { const r = Math.min(left, rng.range(1, Math.max(1, Math.min(3, Math.floor(n / 2))))); runs.push(r); left -= r; }
      if (runs.length % 2) { if (runs.length > 1) { runs[runs.length - 2] += runs.pop(); } else continue; }
      if (runs.length >= 2) return runs;
    }
  }
  function randomRuns(rng, n) {
    const k = rng.range(1, 3), runs = [];
    for (let i = 0; i < k; i++) { const r = rng.range(2, n + 2); runs.push(r, r); }
    return runs;
  }
  function randomProfile(rng, nb, sparse = 0.4) {
    // symmetric block order, e.g. 0 1 2 1 0 ... and a symmetric block "tie-up"
    const half = []; let b = 0;
    const L = rng.range(nb, nb + 2);
    for (let i = 0; i < L; i++) { half.push(b); b = H.mod(b + (rng.chance(0.75) ? 1 : -1), nb); }
    const colSeq = half.concat(half.slice(1, -1).reverse()).map(x => ({ b: x }));
    const rowSeq = rng.chance(0.6) ? colSeq.slice() : (() => { const h2 = rng.shuffle(half.slice()); return h2.concat(h2.slice(1, -1).reverse()).map(x => ({ b: x })); })();
    const tie = H.range(nb).map(() => H.range(nb).map(() => 0));
    for (let i = 0; i < nb; i++) for (let j = i; j < nb; j++) { const v = i === j ? (rng.chance(0.75) ? 1 : 0) : rng.chance(sparse) ? 1 : 0; tie[i][j] = v; tie[j][i] = v; }
    // every row needs at least one pattern block, every block needs a background somewhere
    for (let i = 0; i < nb; i++) if (!tie[i].some(Boolean)) tie[i][i] = 1;
    for (let i = 0; i < nb; i++) if (tie[i].every(Boolean)) tie[i][H.mod(i + 1, nb)] = 0;
    return { colSeq, rowSeq, tie };
  }
  H.randomProfile = randomProfile;

  function rawRecipe(rng, family) {
    const fams = ['twill', 'twill', 'point', 'point', 'point', 'overshot', 'overshot', 'overshot', 'summerwinter', 'summerwinter', 'twillblocks', 'twillblocks', 'satin'];
    const f = family || rng.pick(fams);
    const R = { family: f, seed: rng.int(1e9) };
    if (f === 'plain' || f === 'basket') { R.family = rng.chance(0.5) ? 'plain' : 'basket'; R.p = { k: rng.range(2, 3) }; }
    else if (f === 'twill' || f === 'point') {
      R.family = 'twill';
      const n = rng.pick([3, 4, 4, 4, 5, 6, 8]);
      const thread = f === 'point' ? rng.pick(['point', 'herringbone', 'undulating', 'rosepath', 'broken']) : rng.pick(['straight', 'straight', 'advancing', 'broken', 'herringbone']);
      const th = thread === 'rosepath' && n !== 4 ? 'point' : thread;
      R.p = { n, tie: randomTie(rng, n), thread: th, threadP: { L: rng.range(n, 2 * n), runs: randomRuns(rng, n), g: rng.range(2, n), step: rng.pick([1, 2]) } };
      R.p.tread = rng.chance(0.55) ? 'drawn' : rng.pick(['straight', 'point', 'herringbone', 'undulating']);
      R.p.treadP = { L: rng.range(n, 2 * n), runs: randomRuns(rng, n) };
      R.p.treadRev = rng.chance(0.2);
    } else if (f === 'satin') {
      const n = rng.pick([5, 7, 8]); const cs = H.range(n).filter(c => c > 1 && c < n - 1 && H.gcd(c, n) === 1);
      R.p = { n, counter: rng.pick(cs), warpFaced: rng.chance(0.5) };
    } else if (f === 'overshot') {
      const half = []; let b = rng.int(4);
      const L = rng.range(5, 9);
      for (let i = 0; i < L; i++) { half.push({ b, len: rng.pick([2, 2, 3, 4, 4, 5, 6, 6, 8]) }); b = H.mod(b + (rng.chance(0.8) ? 1 : -1), 4); }
      R.p = { path: half, square: 0.4 + rng.next() * 0.2 };
    } else if (f === 'summerwinter' || f === 'twillblocks') {
      const nb = f === 'summerwinter' ? rng.range(2, 5) : rng.range(2, 4);
      R.p = Object.assign({ blocks: nb, width: rng.range(2, 4), height: rng.range(2, 4) }, randomProfile(rng, nb, f === 'summerwinter' ? 0.2 : 0.4));
      if (f === 'twillblocks') { R.p.width = rng.range(1, 2); R.p.height = R.p.width; }
    }
    R.palette = rng.int(PALETTES.length);
    R.colors = randomColors(rng, R);
    R.name = H.makeName(rng, f === 'point' ? 'point' : f === 'summerwinter' || f === 'twillblocks' ? 'blocks' : f === 'basket' ? 'plain' : f);
    return R;
  }
  // A design is usable if every thread interlaces and no float is too long to wear well.
  H.FLOAT_LIMIT = { overshot: 9, satin: 7, default: 7 };
  H.recipeOK = function (R) {
    try {
      const d = H.buildRecipe(R), A = H.analyse(d);
      return A.loose.length === 0 && A.maxFloat <= (H.FLOAT_LIMIT[R.family] || H.FLOAT_LIMIT.default) && d.ends <= 160 && d.picks <= 200;
    } catch (e) { return false; }
  };
  H.randomRecipe = function (rng, family) {
    for (let i = 0; i < 60; i++) { const R = rawRecipe(rng, family); if (H.recipeOK(R)) return R; }
    return rawRecipe(rng, 'plain');
  };

  function randomColors(rng, R) {
    if (R.family === 'overshot' || R.family === 'summerwinter') return { warp: { kind: 'solid', a: 0 }, weft: { kind: 'fixed' } };
    const kinds = ['solid', 'solid', 'alt', 'stripes', 'logcabin'];
    const k = rng.pick(kinds);
    const ncol = 4;
    const mk = kind => {
      switch (kind) {
        case 'solid': return { kind, a: rng.int(ncol) };
        case 'alt': { const a = rng.int(ncol); let b = rng.int(ncol); if (b === a) b = (a + 1) % ncol; return { kind, a, b, k: rng.pick([1, 2, 2, 4]) }; }
        case 'logcabin': { const a = rng.int(ncol); let b = rng.int(ncol); if (b === a) b = (a + 1) % ncol; return { kind, a, b, block: rng.pick([4, 6, 8]) }; }
        case 'stripes': { const ns = rng.range(2, 4), half = []; for (let i = 0; i < ns; i++) half.push({ c: rng.int(ncol), w: rng.range(1, 6) }); return { kind, stripes: half.concat(half.slice(0, -1).reverse()) }; }
      }
    };
    const warp = mk(k);
    let weft;
    if (k === 'solid') { weft = { kind: 'solid', a: rng.int(ncol) }; if (weft.a === warp.a) weft.a = (warp.a + 1) % ncol; }
    else weft = rng.chance(0.6) ? JSON.parse(JSON.stringify(warp)) : mk(rng.pick(kinds));
    return { warp, weft };
  }
  H.randomColors = randomColors;

  // Length of the colour plan's own repeat
  function schemePeriod(s) {
    if (!s) return 1;
    if (s.kind === 'alt') return 2 * s.k;
    if (s.kind === 'logcabin') return 2 * s.block;
    if (s.kind === 'stripes') return s.stripes.reduce((a, x) => a + x.w, 0);
    return 1;
  }
  const lcm = (a, b) => a / H.gcd(a, b) * b;

  H.buildRecipe = function (R) {
    const d = B[R.family](R.p || {});
    const rng = new H.RNG(R.seed || 1);
    d.palette = PALETTES[R.palette % PALETTES.length].make(rng);
    if (R.colors.weft.kind !== 'fixed') {
      // stretch the draft so that structure and colours repeat together (within reason)
      const E = d.ends, P = d.picks;
      let e2 = lcm(E, schemePeriod(R.colors.warp)), p2 = lcm(P, schemePeriod(R.colors.weft));
      if (e2 > 96) e2 = E * Math.max(1, Math.floor(96 / E));
      if (p2 > 96) p2 = P * Math.max(1, Math.floor(96 / P));
      d.setEnds(e2); d.setPicks(p2);
      d.warpColors = H.colorSeq(R.colors.warp, d.ends, rng);
      d.weftColors = H.colorSeq(R.colors.weft, d.picks, rng);
      d.weftScale = d.treadling.map(() => 1);
    } else {
      // overshot and summer & winter: ground, tabby and pattern colours
      // the pattern weft is the colour that stands out most against the ground
      const g = d.palette[0], rest = d.palette.slice(1);
      const contrast = c => Math.abs(H.lum(c) - H.lum(g)) + 0.15 * (Math.max(...c) - Math.min(...c)) / 255;
      const pat = rest.slice().sort((a, b) => contrast(b) - contrast(a))[0];
      d.palette = [g, g, pat].concat(rest.filter(c => c !== pat));
    }
    d.name = R.name; d.family = R.family;
    return d;
  };

  // ---------- breeding ----------
  function rawMutate(R, rng, strength) {
    const M = JSON.parse(JSON.stringify(R));
    M.seed = rng.int(1e9);
    const r = rng.next();
    if (r < 0.25 * strength) { M.palette = rng.int(PALETTES.length); }
    else if (r < 0.45) { M.colors = randomColors(rng, M); }
    else {
      const p = M.p || {};
      switch (M.family) {
        case 'twill': {
          const which = rng.int(4);
          if (which === 0) p.tie = randomTie(rng, p.n);
          else if (which === 1) { p.thread = rng.pick(['straight', 'point', 'herringbone', 'undulating', 'advancing', 'broken']); p.threadP.runs = randomRuns(rng, p.n); }
          else if (which === 2) { p.tread = rng.pick(['drawn', 'straight', 'point', 'herringbone', 'undulating']); p.treadP.runs = randomRuns(rng, p.n); }
          else { p.threadP.L = rng.range(p.n, 2 * p.n); p.treadP.L = rng.range(p.n, 2 * p.n); p.threadP.g = rng.range(2, p.n); }
          break;
        }
        case 'overshot': {
          const i = rng.int(p.path.length);
          if (rng.chance(0.5)) p.path[i].len = rng.pick([2, 3, 4, 4, 5, 6, 8]);
          else { // re-route the tail of the path
            let b = p.path[i].b;
            for (let k = i + 1; k < p.path.length; k++) { b = H.mod(b + (rng.chance(0.75) ? 1 : -1), 4); p.path[k].b = b; }
          }
          break;
        }
        case 'summerwinter': case 'twillblocks': {
          const nb = p.blocks;
          if (rng.chance(0.6)) { const i = rng.int(nb), j = rng.int(nb); p.tie[i][j] = p.tie[j][i] = 1 - p.tie[i][j]; for (let a = 0; a < nb; a++) if (!p.tie[a].some(Boolean)) p.tie[a][a] = 1; }
          else Object.assign(p, randomProfile(rng, nb), { tie: p.tie });
          break;
        }
        case 'satin': p.warpFaced = !p.warpFaced; break;
        default: M.colors = randomColors(rng, M);
      }
    }
    return M;
  }
  H.mutateRecipe = function (R, rng, strength = 1) {
    for (let i = 0; i < 30; i++) { const M = rawMutate(R, rng, strength); if (H.recipeOK(M)) return M; }
    const M = JSON.parse(JSON.stringify(R)); M.palette = rng.int(PALETTES.length); M.seed = rng.int(1e9); return M;
  };
  function rawCross(A, Bx, rng) {
    if (A.family === Bx.family && rng.chance(0.6)) {
      const C = JSON.parse(JSON.stringify(A));
      for (const k of Object.keys(C.p || {})) if (rng.chance(0.5) && Bx.p && k in Bx.p) C.p[k] = JSON.parse(JSON.stringify(Bx.p[k]));
      if (C.family === 'twill' && C.p.tie.reduce((a, b) => a + b, 0) !== C.p.n) C.p.tie = A.p.tie;
      if (C.family === 'summerwinter' || C.family === 'twillblocks') {
        const nb = C.p.blocks;
        if (C.p.tie.length !== nb || C.p.colSeq.some(c => c.b >= nb) || C.p.rowSeq.some(c => c.b >= nb)) C.p = JSON.parse(JSON.stringify(A.p));
      }
      C.palette = rng.chance(0.5) ? A.palette : Bx.palette;
      C.seed = rng.int(1e9);
      return C;
    }
    // different families: structure of one, colours of the other where they fit
    const C = JSON.parse(JSON.stringify(A));
    C.palette = Bx.palette;
    if (Bx.colors.weft.kind !== 'fixed' && C.colors.weft.kind !== 'fixed') C.colors = JSON.parse(JSON.stringify(Bx.colors));
    C.seed = rng.int(1e9);
    return C;
  }
  H.crossRecipes = function (A, Bx, rng) {
    for (let i = 0; i < 10; i++) { const C = rawCross(A, Bx, rng); if (H.recipeOK(C)) return C; }
    return H.mutateRecipe(A, rng);
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
