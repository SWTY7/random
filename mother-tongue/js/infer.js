// Mother Tongue: the comparative method, done by machine. It sees only the living languages' word lists and
// tries to recover what the simulation knows: which words are cognate, which sounds correspond, what the
// family tree looks like and what the ancestor said. Then it is graded against the truth.
'use strict';
(function (G) {
  const MT = G.MT, P = MT.P;
  const I = MT.I = {};
  const GAP = 0.55;

  // ---------------------------------------------------------------- pairwise alignment
  // Needleman–Wunsch. cost(x, y) for substitutions; gaps cost GAP. Returns {cost, norm, pairs}.
  I.align = (a, b, cost = P.dist, gap = GAP) => {
    const n = a.length, m = b.length;
    const D = new Float64Array((n + 1) * (m + 1)), T = new Uint8Array((n + 1) * (m + 1));
    const ix = (i, j) => i * (m + 1) + j;
    for (let i = 1; i <= n; i++) { D[ix(i, 0)] = i * gap; T[ix(i, 0)] = 1; }
    for (let j = 1; j <= m; j++) { D[ix(0, j)] = j * gap; T[ix(0, j)] = 2; }
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
      const s = D[ix(i - 1, j - 1)] + cost(a[i - 1], b[j - 1]);
      const u = D[ix(i - 1, j)] + gap, l = D[ix(i, j - 1)] + gap;
      if (s <= u && s <= l) { D[ix(i, j)] = s; T[ix(i, j)] = 0; }
      else if (u <= l) { D[ix(i, j)] = u; T[ix(i, j)] = 1; }
      else { D[ix(i, j)] = l; T[ix(i, j)] = 2; }
    }
    const pairs = [];
    let i = n, j = m;
    while (i > 0 || j > 0) {
      const t = T[ix(i, j)];
      if (i > 0 && j > 0 && t === 0) { pairs.push([a[i - 1], b[j - 1]]); i--; j--; }
      else if (i > 0 && (j === 0 || t === 1)) { pairs.push([a[i - 1], null]); i--; }
      else { pairs.push([null, b[j - 1]]); j--; }
    }
    pairs.reverse();
    const cost_ = D[ix(n, m)];
    return { cost: cost_, norm: cost_ / Math.max(1, n, m), pairs };
  };
  I.similarity = (a, b) => 1 - Math.min(1, I.align(a, b).norm);

  // ---------------------------------------------------------------- sound correspondences between two languages
  // Pass 1 aligns by phonetic similarity. The pairs from likely cognates give pointwise mutual information for
  // each sound pairing, and pass 2 realigns with costs that reward regular correspondences, which is the heart
  // of the comparative method: f ~ p is a good match if it recurs, even though f and p sound different.
  I.pairModel = (A, B, opts = {}) => {
    const M = A.length;
    const first = [];
    for (let mi = 0; mi < M; mi++) first.push(I.align(A[mi], B[mi]));
    // background: how often two sounds line up by chance, from aligning words of different meanings
    const bg = new Map();
    let NB = 0;
    for (const k of [7, 31, 59]) for (let mi = 0; mi < M; mi++) {
      for (const [x, y] of I.align(A[mi], B[(mi + k) % M]).pairs) {
        const key = (x || '-') + '\u0001' + (y || '-');
        bg.set(key, (bg.get(key) || 0) + 1); NB++;
      }
    }
    const model = { pmi: new Map() };
    const thr = opts.thr1 ?? 0.4;
    for (let pass = 0; pass < 2; pass++) {
      const al = pass === 0 ? first : model.aligned;
      const joint = new Map();
      let N = 0;
      for (let mi = 0; mi < M; mi++) {
        if (al[mi].norm > thr) continue;
        for (const [x, y] of al[mi].pairs) {
          const k = (x || '-') + '\u0001' + (y || '-');
          joint.set(k, (joint.get(k) || 0) + 1);
          N++;
        }
      }
      // log-odds of a pairing among likely cognates against chance
      const pmi = new Map();
      const keys = new Set([...joint.keys(), ...bg.keys()]);
      for (const k of keys) {
        const a = ((joint.get(k) || 0) + 0.3) / (N + 1), b = ((bg.get(k) || 0) + 0.3) / (NB + 1);
        pmi.set(k, Math.log(a / b));
      }
      model.pmi = pmi; model.joint = joint; model.N = N;
      // regular correspondences make a pairing cheaper, chance ones dearer; identical sounds stay cheap
      const cost = (x, y) => {
        const d = P.dist(x, y);
        const p = pmi.get(x + '\u0001' + y) ?? 0;
        return Math.min(1, (d + 0.08) * (0.3 + 1.4 / (1 + Math.exp(1.2 * p))));
      };
      model.cost = cost;
      model.aligned = [];
      for (let mi = 0; mi < M; mi++) model.aligned.push(I.align(A[mi], B[mi], cost, GAP));
    }
    model.first = first;
    return model;
  };

  // The most regular correspondences, with example meanings
  I.correspondences = (model, A, B, minCount = 2) => {
    const ex = new Map();
    model.aligned.forEach((al, mi) => {
      if (al.norm > 0.5) return;
      for (const [x, y] of al.pairs) {
        const k = (x || '-') + '\u0001' + (y || '-');
        if (!ex.has(k)) ex.set(k, []);
        ex.get(k).push(mi);
      }
    });
    const out = [];
    for (const [k, mis] of ex) {
      if (mis.length < minCount) continue;
      const [x, y] = k.split('\u0001');
      if (x === '-' && y === '-') continue;
      out.push({ a: x, b: y, n: mis.length, pmi: model.pmi.get(k) || 0, mis, same: x === y });
    }
    out.sort((p, q) => (q.same ? 0 : 1) - (p.same ? 0 : 1) || q.n - p.n);
    return out;
  };

  // ---------------------------------------------------------------- cognate detection across many languages
  // lexs: array of word lists (array of forms per meaning). Returns { classes[mi][li] -> cluster id, models }.
  I.cognates = (lexs, thr = 0.31) => {
    const n = lexs.length, M = lexs[0].length;
    const D = [];   // D[mi] is an n×n matrix of learned distances
    for (let mi = 0; mi < M; mi++) D.push(new Float64Array(n * n));
    const simple = [];
    for (let mi = 0; mi < M; mi++) simple.push(new Float64Array(n * n));
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      const model = I.pairModel(lexs[a], lexs[b]);
      for (let mi = 0; mi < M; mi++) {
        // judge by both: plain sound similarity and the alignment that knows this pair's correspondences
        D[mi][a * n + b] = D[mi][b * n + a] = 0.5 * model.aligned[mi].norm + 0.5 * model.first[mi].norm;
        simple[mi][a * n + b] = simple[mi][b * n + a] = model.first[mi].norm;
      }
    }
    const classes = D.map(d => I.cluster(d, n, thr));
    const classesSimple = simple.map(d => I.cluster(d, n, 0.3));
    return { classes, classesSimple, D, simple };
  };
  // Average-linkage clustering with a cut-off
  I.cluster = (d, n, thr) => {
    let groups = [...Array(n).keys()].map(i => [i]);
    for (;;) {
      let best = Infinity, bi = -1, bj = -1;
      for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
        let s = 0;
        for (const x of groups[i]) for (const y of groups[j]) s += d[x * n + y];
        s /= groups[i].length * groups[j].length;
        if (s < best) { best = s; bi = i; bj = j; }
      }
      if (bi < 0 || best > thr) break;
      groups[bi] = groups[bi].concat(groups[bj]);
      groups.splice(bj, 1);
    }
    const cls = new Array(n);
    groups.forEach((g, k) => { for (const x of g) cls[x] = k; });
    return cls;
  };
  // B-cubed precision / recall / F between predicted and true classes
  I.bcubed = (pred, truth) => {
    let p = 0, r = 0;
    const n = pred.length;
    for (let i = 0; i < n; i++) {
      let same = 0, sp = 0, st = 0;
      for (let j = 0; j < n; j++) {
        const a = pred[i] === pred[j], b = truth[i] === truth[j];
        if (a) sp++;
        if (b) st++;
        if (a && b) same++;
      }
      p += same / sp; r += same / st;
    }
    p /= n; r /= n;
    return { p, r, f: 2 * p * r / Math.max(1e-9, p + r) };
  };

  // ---------------------------------------------------------------- trees
  // Neighbour joining. Returns an unrooted tree as an adjacency list; leaves are 0..n-1.
  I.nj = (Dm, n) => {
    const d = [];
    for (let i = 0; i < n; i++) { d.push([]); for (let j = 0; j < n; j++) d[i].push(Dm[i * n + j]); }
    let active = [...Array(n).keys()];
    const adj = new Map();
    const link = (a, b, len) => {
      len = Math.max(0, len);
      if (!adj.has(a)) adj.set(a, []);
      if (!adj.has(b)) adj.set(b, []);
      adj.get(a).push([b, len]); adj.get(b).push([a, len]);
    };
    let next = n;
    const dist = new Map();
    const key = (a, b) => a < b ? a + ',' + b : b + ',' + a;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) dist.set(key(i, j), d[i][j]);
    const D = (a, b) => a === b ? 0 : dist.get(key(a, b));
    if (n === 1) { adj.set(0, []); return { adj, n }; }
    while (active.length > 2) {
      const r = active.length;
      const sum = new Map();
      for (const a of active) { let s = 0; for (const b of active) s += D(a, b); sum.set(a, s); }
      let best = Infinity, bi = -1, bj = -1;
      for (let x = 0; x < r; x++) for (let y = x + 1; y < r; y++) {
        const a = active[x], b = active[y];
        const q = (r - 2) * D(a, b) - sum.get(a) - sum.get(b);
        if (q < best) { best = q; bi = a; bj = b; }
      }
      const u = next++;
      const la = 0.5 * D(bi, bj) + (sum.get(bi) - sum.get(bj)) / (2 * (r - 2));
      link(bi, u, la); link(bj, u, D(bi, bj) - la);
      for (const c of active) if (c !== bi && c !== bj) dist.set(key(u, c), 0.5 * (D(bi, c) + D(bj, c) - D(bi, bj)));
      active = active.filter(c => c !== bi && c !== bj);
      active.push(u);
    }
    link(active[0], active[1], D(active[0], active[1]));
    return { adj, n };
  };
  // Root an unrooted tree at the midpoint of its longest leaf-to-leaf path; return nested {leaf, kids, len}
  I.midpointRoot = tree => {
    const { adj, n } = tree;
    if (n === 1) return { leaf: 0, len: 0, kids: [] };
    const far = start => {
      const dist = new Map([[start, 0]]), prev = new Map(), st = [start];
      while (st.length) { const x = st.pop(); for (const [y, l] of adj.get(x)) if (!dist.has(y)) { dist.set(y, dist.get(x) + l); prev.set(y, x); st.push(y); } }
      let best = start;
      for (const [k, v] of dist) if (k < n && v > dist.get(best)) best = k;
      return { best, dist, prev };
    };
    const a = far(0).best, fb = far(a), b = fb.best;
    const half = fb.dist.get(b) / 2;
    // walk from b back toward a until we pass the midpoint
    let x = b;
    while (fb.prev.has(x) && fb.dist.get(fb.prev.get(x)) >= half) x = fb.prev.get(x);
    const y = fb.prev.get(x);
    if (y === undefined) return build(adj, n, x, -1, 0);
    const lx = fb.dist.get(x) - half, ly = half - fb.dist.get(y);
    return { leaf: -1, len: 0, kids: [build(adj, n, x, y, lx), build(adj, n, y, x, ly)] };
  };
  function build(adj, n, node, from, len) {
    const kids = [];
    for (const [y, l] of adj.get(node)) if (y !== from) kids.push(build(adj, n, y, node, l));
    return { leaf: node < n ? node : -1, len, kids };
  }
  // Bipartitions of a nested tree over n leaves, as sorted strings of the side without leaf 0
  I.splits = (root, n) => {
    const out = new Set();
    const walk = t => {
      if (t.leaf >= 0 && !t.kids.length) return [t.leaf];
      let s = t.leaf >= 0 ? [t.leaf] : [];
      for (const k of t.kids) s = s.concat(walk(k));
      if (s.length >= 2 && s.length <= n - 2) {
        const set = new Set(s);
        const side = set.has(0) ? [...Array(n).keys()].filter(i => !set.has(i)) : s;
        out.add(side.slice().sort((a, b) => a - b).join(','));
      }
      return s;
    };
    walk(root);
    return out;
  };
  // The true tree among the living languages, as a nested tree over leaf indices
  I.trueTree = (world, leaves) => {
    const idx = new Map(leaves.map((L, i) => [L.id, i]));
    const walk = L => {
      if (idx.has(L.id)) return { leaf: idx.get(L.id), len: 0, kids: [], lang: L.id };
      const kids = L.children.map(c => walk(world.langs[c])).filter(Boolean);
      if (!kids.length) return null;
      if (kids.length === 1) return kids[0];
      return { leaf: -1, len: 0, kids, lang: L.id };
    };
    return walk(world.root);
  };
  I.rf = (a, b, n) => {
    const sa = I.splits(a, n), sb = I.splits(b, n);
    let shared = 0;
    for (const s of sa) if (sb.has(s)) shared++;
    return { shared, a: sa.size, b: sb.size, sa, sb };
  };

  // ---------------------------------------------------------------- reconstruction
  // Progressive multiple alignment along a guide tree, then Sankoff parsimony per column with a cost that knows
  // sound change has a direction: losing a sound is easier than gaining one, and weakening is easier than
  // strengthening.
  const GAPC = '-';
  I.changeCost = (from, to) => {
    if (from === to) return 0;
    if (from === GAPC) return 1.1;     // insertion (epenthesis) is rarer
    if (to === GAPC) return 0.6;       // loss is common
    const d = P.dist(from, to);
    const ff = P.f(from), ft = P.f(to);
    let k = 1;
    if (ff.c && ft.c) {
      if (ft.son > ff.son) k = 0.75;       // lenition
      else if (ft.son < ff.son) k = 1.25;  // fortition
      if (ff.sec && !ft.sec) k *= 0.8;     // losing a secondary articulation
      if (!ff.sec && ft.sec) k *= 1.1;
    } else if (!ff.c && !ft.c) {
      if (ff.long && !ft.long) k = 0.8;
      if (!ff.nas && ft.nas) k *= 1.1;
    }
    return d * k + 0.05;
  };
  function profileAlign(A, B) {
    // A, B: arrays of columns; a column is an array of segs (or '-') for each row
    const colCost = (x, y) => {
      let s = 0, n = 0;
      for (const a of x) for (const b of y) {
        n++;
        if (a === GAPC && b === GAPC) continue;
        s += (a === GAPC || b === GAPC) ? GAP : P.dist(a, b);
      }
      return s / n;
    };
    const ra = A.length ? A[0].length : 0, rb = B.length ? B[0].length : 0;
    const gapA = Array(ra).fill(GAPC), gapB = Array(rb).fill(GAPC);
    const al = I.align(A, B, colCost, GAP);
    return al.pairs.map(([x, y]) => (x || gapA).concat(y || gapB));
  }
  // forms: Map langId -> form. guide: nested tree with .lang on leaves (from I.trueTree or similar)
  I.reconstruct = (forms, guide) => {
    const rows = [];
    const walk = t => {
      if (!t.kids.length) {
        if (!forms.has(t.lang)) return null;
        rows.push(t.lang);
        return { cols: forms.get(t.lang).map(s => [s]), order: [t.lang], node: t };
      }
      const parts = t.kids.map(walk).filter(Boolean);
      if (!parts.length) return null;
      let acc = parts[0];
      for (let k = 1; k < parts.length; k++) {
        acc = { cols: profileAlign(acc.cols, parts[k].cols), order: acc.order.concat(parts[k].order) };
      }
      acc.node = t;
      return acc;
    };
    const res = walk(guide);
    if (!res) return null;
    const order = res.order;
    // Sankoff per column on the guide tree
    const leafCol = new Map(order.map((id, i) => [id, i]));
    const out = [];
    const alignment = res.cols;
    for (const col of alignment) {
      const cands = [...new Set(col)];
      const extra = [];
      for (const s of cands) if (s !== GAPC) {
        const f = P.f(s);
        // also consider the plain or voiceless counterpart and the short vowel as ancestors
        if (f.c) { const v = P.mod(s, { voice: 0 }); if (v) extra.push(v); const pl = P.mod(s, { sec: '' }); if (pl) extra.push(pl); const st = P.mod(s, { manner: 'stop' }); if (st && f.manner === 'fric') extra.push(st); }
      }
      const states = [...new Set(cands.concat(extra))];
      const score = t => {
        if (!t.kids.length) {
          if (!leafCol.has(t.lang)) return null;
          const s = col[leafCol.get(t.lang)];
          return states.map(x => x === s ? 0 : Infinity);
        }
        const kids = t.kids.map(score).filter(Boolean);
        if (!kids.length) return null;
        return states.map(x => {
          let tot = 0;
          for (const ks of kids) {
            let best = Infinity;
            ks.forEach((v, j) => { const c = v + I.changeCost(x, states[j]); if (c < best) best = c; });
            tot += best;
          }
          return tot;
        });
      };
      const sc = score(guide);
      let bi = 0;
      sc.forEach((v, j) => { if (v < sc[bi]) bi = j; });
      out.push(states[bi]);
    }
    return { form: out.filter(s => s !== GAPC), alignment, order };
  };

  // A score in [0, 100] for how close a guess is to the truth
  I.score = (guess, truth) => {
    if (!guess || !guess.length) return 0;
    const al = I.align(guess, truth);
    return Math.round(100 * Math.max(0, 1 - al.cost / Math.max(guess.length, truth.length)));
  };

  // ---------------------------------------------------------------- the whole analysis for a world
  // Runs everything for the living languages and grades it. Heavy-ish: a few hundred ms.
  I.analyse = world => {
    const leaves = world.leaves;
    const n = leaves.length, M = world.meanings.length;
    const lexs = leaves.map(L => L.lex.map(w => w.form));
    const cog = I.cognates(lexs);
    const truth = [];
    for (let mi = 0; mi < M; mi++) truth.push(leaves.map(L => L.lex[mi].ety));
    let fL = 0, fS = 0, pL = 0, rL = 0;
    for (let mi = 0; mi < M; mi++) {
      const a = I.bcubed(cog.classes[mi], truth[mi]), b = I.bcubed(cog.classesSimple[mi], truth[mi]);
      fL += a.f; fS += b.f; pL += a.p; rL += a.r;
    }
    // distances: lexicostatistic (share of non-cognates) from inferred cognates, and from the truth
    const dCog = new Float64Array(n * n), dTrue = new Float64Array(n * n), dPhon = new Float64Array(n * n);
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      let c = 0, t = 0, ph = 0;
      for (let mi = 0; mi < M; mi++) {
        if (cog.classes[mi][a] === cog.classes[mi][b]) c++;
        if (truth[mi][a] === truth[mi][b]) t++;
        ph += cog.D[mi][a * n + b];
      }
      // the share of non-cognates (a log correction would make the distances additive, but it also
      // magnifies the noise in deep comparisons, and it recovers fewer branches here)
      dCog[a * n + b] = dCog[b * n + a] = 1 - c / M;
      dTrue[a * n + b] = dTrue[b * n + a] = 1 - t / M;
      dPhon[a * n + b] = dPhon[b * n + a] = ph / M;
    }
    const tt = I.trueTree(world, leaves);
    const treeCog = I.midpointRoot(I.nj(dCog, n));
    const treePhon = I.midpointRoot(I.nj(dPhon, n));
    return {
      leaves, n, cog, truth,
      cognateF: fL / M, cognateFSimple: fS / M, cognateP: pL / M, cognateR: rL / M,
      dCog, dTrue, dPhon, trueTree: tt, treeCog, treePhon,
      rfCog: n >= 4 ? I.rf(tt, treeCog, n) : null, rfPhon: n >= 4 ? I.rf(tt, treePhon, n) : null,
    };
  };

  // Glottochronology: years since two languages split, from the share of cognates they keep.
  I.retentionPerMillennium = world => {
    let s = 0;
    for (const m of world.meanings) s += Math.pow(1 - MT.LX.REPLACE[m.stab], 1000 / MT.YEARS_PER_TICK);
    return s / world.meanings.length;
  };
  I.glottoYears = (shared, r) => shared <= 0 ? Infinity : shared >= 1 ? 0 : 1000 * Math.log(shared) / (2 * Math.log(r));
})(globalThis);
