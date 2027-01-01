/* Strike Note: change ringing.
 *
 * A row is an ordering of n bells; row[p] is the bell in place p. A change
 * swaps neighbouring pairs and leaves some places alone ("14" = places 1 and 4
 * stay). A method is a list of changes, called a lead, repeated until the bells
 * come home. A touch is true when no row ever repeats.
 */
(function (root) {
  'use strict';
  const SN = root.SN = root.SN || {};
  const SYM = '1234567890ET';
  const STAGES = { 4: 'Minimus', 5: 'Doubles', 6: 'Minor', 7: 'Triples', 8: 'Major', 9: 'Caters', 10: 'Royal', 11: 'Cinques', 12: 'Maximus' };

  const rounds = n => Array.from({ length: n }, (_, i) => i);
  const show = r => r.map(b => SYM[b]).join('');
  const isRounds = r => r.every((b, i) => b === i);
  const key = r => { let k = 0; for (let i = 0; i < r.length; i++) k = k * 12 + r[i]; return k; };
  const compose = (p, r) => r.map(b => p[b]);      // relabel the bells of r by p
  /** Continue from row `h` through the pattern `r` found from rounds. */
  const order = p => { let q = p, k = 1; while (!isRounds(q)) { q = compose(p, q); k++; } return k; };

  /** One change as a sorted list of places made (0-based), with leading and lying places filled in. */
  function parseChange(txt, n) {
    if (txt === 'x') { if (n % 2) throw new Error('“x” swaps every pair, so it needs an even number of bells'); return []; }
    const pl = [];
    for (const ch of txt.toUpperCase()) {
      const p = SYM.indexOf(ch);
      if (p < 0) throw new Error('“' + ch + '” is not a place');
      if (p >= n) throw new Error('place ' + ch + ' is beyond ' + n + ' bells');
      if (!pl.includes(p)) pl.push(p);
    }
    pl.sort((a, b) => a - b);
    if (pl.length && pl[0] % 2) pl.unshift(0);
    if ((n - 1 - pl[pl.length - 1]) % 2) pl.push(n - 1);
    for (let i = 1; i < pl.length; i++) if ((pl[i] - pl[i - 1] - 1) % 2) throw new Error('“' + txt + '” leaves an odd bell out between places ' + SYM[pl[i - 1]] + ' and ' + SYM[pl[i]]);
    return pl;
  }
  function swapOf(pl, n) {
    const s = rounds(n);
    for (let i = 0; i < n;) { if (pl.includes(i)) { i++; continue; } s[i] = i + 1; s[i + 1] = i; i += 2; }
    return s;
  }
  const apply = (row, sw) => sw.map(i => row[i]);

  /** "x14x14,12": commas join blocks that each run forward then back. A leading + means as written. */
  function parse(txt, n) {
    const blocks = txt.replace(/\s+/g, '').replace(/[-X×]/g, 'x').split(',').filter(Boolean);
    if (!blocks.length) throw new Error('Write some place notation, for example x14x14,12');
    const out = [];
    for (let b of blocks) {
      let sym = blocks.length > 1;
      if (b[0] === '&') { sym = true; b = b.slice(1); } else if (b[0] === '+') { sym = false; b = b.slice(1); }
      const t = b.match(/x|[0-9ETet]+/g) || [];
      if (t.join('') !== b.replace(/\./g, '')) throw new Error('Only x, places 1 to T, full stops and commas belong here');
      const ch = t.map(c => parseChange(c, n));
      out.push(...ch); if (sym) out.push(...ch.slice(0, -1).reverse());
    }
    return out;
  }
  const chTxt = pl => pl.length ? pl.map(p => SYM[p]).join('') : 'x';
  function write(chs) {
    let s = ''; chs.forEach((c, i) => { const t = chTxt(c); s += (i && t !== 'x' && s[s.length - 1] !== 'x' ? '.' : '') + t; }); return s;
  }
  /** Shortest notation: palindrome plus lead end when the lead allows it. */
  function writeShort(chs) {
    const a = chs.slice(0, -1), T = a.map(chTxt);
    if (a.length > 1 && T.every((t, i) => t === T[T.length - 1 - i])) return write(a.slice(0, (a.length + 1) / 2)) + ',' + chTxt(chs[chs.length - 1]);
    const f = chs.slice(1), U = f.map(chTxt);
    if (f.length > 1 && f.length % 2 && U.every((t, i) => t === U[U.length - 1 - i])) return chTxt(chs[0]) + ',' + write(f.slice(0, (f.length + 1) / 2));
    return write(chs);
  }

  /** Build a method: changes, calls and derived facts. */
  function method(name, n, pn, calls) {
    const ch = parse(pn, n), sw = ch.map(c => swapOf(c, n));
    const M = { name, n, pn, ch, sw, len: ch.length, calls: { p: { tag: '', sw } } };
    const le = chTxt(ch[ch.length - 1]);
    if (calls === undefined) {
      // Usual calls. Even bells: 14 and 1234. Odd bells: the same with the last place made.
      const last = n % 2 ? SYM[n - 1] : '';
      calls = n >= 5 && (le === '12' + last || le === chTxt(n % 2 ? [0] : [0, n - 1])) ? { b: '14' + last, s: '123' + (n % 2 ? (n === 5 ? '' : '4' + last) : '4') } : {};
      if (n === 4) calls = { b: '14', s: '1234' };
      if (chTxt(ch[ch.length - 1]) === calls.b) delete calls.b;
    }
    for (const k of ['b', 's']) if (calls && calls[k]) {
      const c = parse('+' + calls[k], n);
      M.calls[k] = { tag: k, sw: sw.slice(0, sw.length - c.length).concat(c.map(q => swapOf(q, n))), txt: calls[k] };
    }
    for (const k in M.calls) {                      // rows after each change, starting from rounds
      let r = rounds(n); const rows = [];
      for (const s of M.calls[k].sw) { r = apply(r, s); rows.push(r); }
      M.calls[k].rows = rows; M.calls[k].end = r;
    }
    return M;
  }

  /** Every row of a touch given as a string of calls, one letter per lead ("p", "b", "s"). */
  function ring(M, calls) {
    let h = rounds(M.n); const out = [h], leads = [];
    for (const c of calls) {
      const C = M.calls[c] || M.calls.p, at = h; leads.push(out.length - 1);
      for (const r of C.rows) out.push(r.map(i => at[i]));
      h = out[out.length - 1];
    }
    return { rows: out, leads };
  }
  function plainCourse(M) {
    let h = M.calls.p.end, k = 1; const lim = 400;
    while (!isRounds(h) && k < lim) { h = M.calls.p.end.map(i => h[i]); k++; }
    return 'p'.repeat(k);
  }

  /** Truth: the first repeated row, if any. The closing return to rounds does not count. */
  function prove(rows) {
    const seen = new Map(), end = rows.length - 1;
    const closed = end > 0 && isRounds(rows[end]);
    for (let i = 0; i < rows.length; i++) {
      if (i === end && closed) break;
      const k = key(rows[i]);
      if (seen.has(k)) return { ok: false, closed, a: seen.get(k), b: i };
      seen.set(k, i);
    }
    return { ok: true, closed, changes: end };
  }

  /** Musical rows: runs of four or more neighbours at the front or back, and the named rows. */
  function music(rows, n) {
    let runs = 0; const named = [], q = show([...rounds(n).filter(i => i % 2 === 0), ...rounds(n).filter(i => i % 2)]);
    const half = Math.ceil(n / 2), tit = []; for (let i = 0; i < half; i++) { tit.push(i); if (i + half < n) tit.push(i + half); }
    const back = show(rounds(n).reverse()), tt = show(tit), L = Math.min(4, n - 1);
    rows.forEach((r, i) => {
      if (!i) return;
      for (const at of [0, n - L]) {
        let up = true, dn = true;
        for (let j = 1; j < L; j++) { if (r[at + j] !== r[at + j - 1] + 1) up = false; if (r[at + j] !== r[at + j - 1] - 1) dn = false; }
        if (up || dn) runs++;
      }
      const s = show(r);
      if (s === q) named.push([i, 'Queens']); else if (s === tt && n > 5) named.push([i, 'Tittums']); else if (s === back) named.push([i, 'Back rounds']);
    });
    return { runs, named };
  }

  /**
   * Search for a true touch of `leads` leads made of `parts` equal parts. One
   * part is searched; its images under the part end p fill the rest, so truth
   * is checked for the whole touch while only a fraction is explored.
   */
  function* search(M, leads, parts, opt) {
    opt = opt || {};
    const n = M.n, rnd = opt.rnd || Math.random, each = leads / parts;
    if (each !== Math.floor(each) || each < 1) return null;
    const kinds = Object.keys(M.calls).filter(k => !opt.kinds || opt.kinds.includes(k));
    // On eight or more bells keep the big bells in their plain course order, as composers
    // do: it sounds better and leaves few enough course ends that the touch can come home.
    // On eight, every other attempt drops the rule, since some lengths need the freedom.
    let keep = n >= 8 ? 6 : n; const plainEnd = M.calls.p.end;
    const free = (h, k) => k === 'p' || M.calls[k].end.every((j, i) => h[j] < keep || j === plainEnd[i]);
    // Distance (in leads) from every lead head back to a goal, for the last few leads.
    const inv = {}; for (const k of kinds) { const e = M.calls[k].end, v = []; e.forEach((b, i) => { v[b] = i; }); inv[k] = v; }
    const target = p => {
      const dist = new Map([[key(p), 0]]); let fr = [p]; const cap = Math.min(each, keep < n ? 14 : 7);
      for (let d = 1; d <= cap && dist.size < 30000; d++) {
        const nx = [];
        for (const r of fr) for (const k of kinds) { const q = inv[k].map(i => r[i]); if (!free(q, k)) continue; const kk = key(q); if (!dist.has(kk)) { dist.set(kk, d); nx.push(q); } }
        fr = nx; dist.depth = d;
      }
      return dist;
    };
    let work = 0;
    for (let tryNo = 0; tryNo < (opt.tries || 400); tryNo++) {
      if (n === 8) keep = tryNo % 2 ? 8 : 6;
      // Part end: a random permutation of order `parts` reachable by leads, fixing the treble's path.
      let p = rounds(n);
      if (parts > 1) {
        let found = false;
        for (let t = 0; t < 4000 && !found; t++) {
          let q = rounds(n); const steps = 1 + Math.floor(rnd() * Math.min(each * 2, 5 * n));
          for (let s = 0; s < steps; s++) { const k = kinds[Math.floor(rnd() * kinds.length)]; q = M.calls[free(q, k) ? k : 'p'].end.map(i => q[i]); }
          if (!isRounds(q) && order(q) === parts) { p = q; found = true; }
        }
        if (!found) return null;
      }
      const pw = [rounds(n)]; while (pw.length < parts) pw.push(compose(p, pw[pw.length - 1]));
      const goal = target(p), used = new Set(), path = [], stack = [];
      const rowsOf = (h, k) => {
        const ks = [key(h)], R = M.calls[k].rows;
        for (let i = 0; i < R.length - 1; i++) ks.push(key(R[i].map(j => h[j])));
        return ks;
      };
      const place = (h, k) => {                    // add a lead and its images; undo if false
        const R = M.calls[k].rows, added = [];
        for (const g of pw) {
          let r = compose(g, h);
          for (let i = 0; i < R.length; i++) {
            const kk = key(r);
            if (used.has(kk)) { for (const a of added) used.delete(a); return null; }
            used.add(kk); added.push(kk); r = R[i].map(j => g[h[j]]);
          }
        }
        return added;
      };
      const kids = (h, depth) => {
        const left = each - depth - 1, c = [];
        for (const k of kinds) {
          if (!free(h, k)) continue;
          const q = M.calls[k].end.map(i => h[i]), d = goal.get(key(q));
          if (left <= goal.depth ? d === undefined || d > left : false) continue;
          // Prefer tight corners: rows whose onward leads are already mostly used (Warnsdorff).
          let open = 0; for (const j of kinds) if (!used.has(key(M.calls[j].rows[0].map(i => q[i])))) open++;
          c.push({ k, q, w: (opt.tight ? open * 2 : 0) + rnd() * 1.5 + (k === 'p' ? 0 : k === 'b' ? (opt.callCost || 0.4) : (opt.callCost || 0.4) * 2) });
        }
        return c.sort((a, b) => b.w - a.w);         // popped from the end
      };
      stack.push({ h: rounds(n), kids: kids(rounds(n), 0), added: null });
      let budget = opt.budget || 6000;
      while (stack.length && budget > 0) {
        const top = stack[stack.length - 1], c = top.kids.pop();
        if (!c) { stack.pop(); const last = path.pop(); if (last) for (const a of last.added) used.delete(a); continue; }
        budget--; if (++work % 400 === 0) yield { work, tryNo, depth: path.length };
        const added = place(top.h, c.k);
        if (!added) continue;
        path.push({ k: c.k, added });
        if (path.length === each) {
          if (key(c.q) === key(p)) {
            const calls = path.map(x => x.k).join('').repeat(parts);
            return { calls, part: path.map(x => x.k).join(''), parts, partEnd: p, work };
          }
          const last = path.pop(); for (const a of last.added) used.delete(a); continue;
        }
        const ks = kids(c.q, path.length);
        if (used.has(key(c.q)) || !ks.length) { const last = path.pop(); for (const a of last.added) used.delete(a); continue; }
        stack.push({ h: c.q, kids: ks });
      }
    }
    return null;
  }

  // ---- Classification
  function treblePath(M) { return [0, ...M.calls.p.rows.map(r => r.indexOf(0))]; }
  function classify(M) {
    const n = M.n, t = treblePath(M), plain = [], td = [];
    for (let i = 0; i < n; i++) plain.push(i); for (let i = n - 1; i >= 0; i--) plain.push(i);
    for (let i = 0; i < n; i += 2) td.push(i, i + 1, i, i + 1); for (let i = n - 2; i >= 0; i -= 2) td.push(i + 1, i, i + 1, i);
    const same = p => p.length === M.len && p.every((v, i) => t[i] === v);
    if (same(plain)) {
      // Dodging anywhere in the plain course makes it a Bob method, otherwise a Place method.
      const R = ring(M, plainCourse(M)).rows;
      for (let b = 1; b < n; b++) for (let i = 0; i + 2 < R.length; i++) { const a = R[i].indexOf(b), c = R[i + 1].indexOf(b), d = R[i + 2].indexOf(b); if (a === d && a !== c) return 'Bob'; }
      return 'Place';
    }
    if (n % 2 === 0 && same(td)) {
      // Internal places made as the treble crosses from one dodging pair to the next.
      let cross = 0, made = 0;
      for (let i = 3; i < 2 * n - 1; i += 4) { cross++; if (M.ch[i].some(p => p > 0 && p < n - 1)) made++; }
      return made === cross ? 'Surprise' : made ? 'Delight' : 'Treble Bob';
    }
    return '';
  }
  function facts(M) {
    const pc = plainCourse(M), T = ring(M, pc), pr = prove(T.rows);
    let blows = 1;
    for (let b = 0; b < M.n; b++) { let run = 1; for (let i = 1; i < T.rows.length; i++) { run = T.rows[i][b] === T.rows[i - 1][b] ? run + 1 : 1; blows = Math.max(blows, run); } }
    return { course: pc, changes: T.rows.length - 1, truth: pr, blows, leadHead: M.calls.p.end, cls: classify(M), music: music(T.rows, M.n) };
  }

  /**
   * Invent a method: choose changes one by one, always consistent with the
   * treble's path, mirror them, then test the plain course.
   */
  function* invent(n, style, opt) {
    opt = opt || {}; const rnd = opt.rnd || Math.random, td = style === 'treble' && n % 2 === 0;
    const half = td ? 2 * n : n, path = [0];
    if (td) for (let i = 0; i < n; i += 2) path.push(...(i ? [i] : []), i + 1, i, i + 1); else for (let i = 1; i < n; i++) path.push(i);
    path.push(n - 1);
    // All changes with at most two inside places, grouped by what they do to the treble.
    const all = []; (function rec(i, pl) { if (i === n) { if (pl.filter(p => p > 0 && p < n - 1).length <= 2) all.push(pl); return; } if (i < n - 1) rec(i + 2, pl); rec(i + 1, pl.concat(i)); })(0, []);
    const opts = []; for (let i = 0; i < half; i++) opts.push(all.filter(c => swapOf(c, n)[path[i + 1]] === path[i]));
    const pbh = new Set(); { const pb = method('', n, plainBob(n)).calls.p.end; let q = pb; for (let i = 1; i < n - 1; i++) { pbh.add(show(q)); q = pb.map(j => q[j]); } }
    const best = [], seen = new Set(); let tries = 0;
    const les = n % 2 ? [[0], [0, 1, n - 1]] : [[0, 1], [0, n - 1]];
    while (tries < (opt.tries || 60000)) {
      if (++tries % 300 === 0) yield { tries, found: best.length, best };
      const ch = []; let ok = true, prev = null;
      let row = rounds(n); const still = new Int8Array(n);
      for (let i = 0; i < half && ok; i++) {
        let c = opts[i].filter(q => !(prev && q.some(p => prev.includes(p)) && rnd() < 0.9));
        const x = c.find(q => q.length === 0);
        if (x && (i % 2 === 0 ? rnd() < 0.92 : rnd() < 0.05)) c = [x];
        else c = c.filter(q => q.filter(p => p > 0 && p < n - 1).length <= (rnd() < 0.25 ? 2 : 1));
        if (!c.length) { ok = false; break; }
        const pick = c[Math.floor(rnd() * c.length)]; ch.push(pick); prev = pick;
        const nx = apply(row, swapOf(pick, n));
        for (let p = 0; p < n; p++) { still[nx[p]] = nx[p] === row[p] ? still[nx[p]] + 1 : 0; if (still[nx[p]] > 1) ok = false; }
        row = nx;
      }
      if (!ok) continue;
      const le = les[Math.floor(rnd() * les.length)];
      const full = ch.concat(ch.slice(0, -1).reverse(), [le]);
      // Quick lead-head test before any heavy work.
      let r = rounds(n); for (const c of full) r = apply(r, swapOf(c, n));
      if (!pbh.has(show(r))) continue;
      const pn = write(full); if (seen.has(pn)) continue; seen.add(pn);
      const M = method('', n, '+' + pn), F = facts(M);
      if (!F.truth.ok || !F.truth.closed || F.blows > 3 || F.course.length !== (order(r))) continue;
      const variety = new Set(ch.map(chTxt)).size;
      const score = F.music.runs * 1.5 / F.changes * 100 + F.music.named.length * 3 + variety - (F.blows > 2 ? 3 : 0) + rnd() * 5;
      // Two methods differing only at the lead end look alike: keep the better one.
      const body = write(ch), twin = best.findIndex(b => b.body === body || b.M.ch.filter((c, i) => chTxt(c) !== chTxt(full[i])).length <= 2);
      if (twin >= 0) { if (best[twin].score >= score) continue; best.splice(twin, 1); }
      best.push({ M, F, score, body, pn: writeShort(full) }); best.sort((a, b) => b.score - a.score); if (best.length > (opt.keep || 6)) best.length = opt.keep || 6;
    }
    return best;
  }
  function plainBob(n) {
    const a = []; for (let i = 0; i < n; i++) a.push(i % 2 === (n % 2 ? 1 : 0) ? (n % 2 ? '1' : 'x') : (n % 2 ? SYM[n - 1] : '1' + SYM[n - 1]));
    return a.join('.').replace(/\.?x\.?/g, 'x') + ',12' + (n % 2 ? SYM[n - 1] : '');
  }

  // Village names for new methods.
  const NA = ['Wex', 'Thorn', 'Ash', 'Mar', 'Little ', 'Combe ', 'Upper ', 'Stoke ', 'Nether ', 'Whit', 'Lang', 'Harp', 'Bram', 'Kings', 'Ottery ', 'Long '];
  const NB = ['bury', 'combe', 'ley', 'wick', 'stead', 'hampton', 'mere', 'worth', 'ington', 'ford', 'don', 'thorpe'];
  const NC = ['Marlow', 'Hinton', 'Aston', 'Barrow', 'Compton', 'Wenlow', 'Sutton', 'Eaves', 'Orrin', 'Tilbrook'];
  function inventName(rnd) { const a = NA[Math.floor(rnd() * NA.length)]; return a.endsWith(' ') ? a + NC[Math.floor(rnd() * NC.length)] : a + NB[Math.floor(rnd() * NB.length)]; }

  // ---- Library. Notation in the usual short form; every entry is proved in tools/check.js.
  const LIB = [
    ['Plain Hunt', 4, 'x14'], ['Plain Bob', 4, 'x14x14,12'], ['Reverse Bob', 4, 'x14x34,14'], ['Double Bob', 4, 'x14x34,12'],
    ['Plain Hunt', 5, '5.1'], ['Plain Bob', 5, '5.1.5.1.5,125'], ['Grandsire', 5, '3,1.5.1.5.1', { b: '3.1', s: '3.123' }], ['Stedman', 5, '+3.1.5.3.1.3.1.3.5.1.3.1', {}],
    ['Plain Hunt', 6, 'x16'], ['Plain Bob', 6, 'x16x16x16,12'], ['Little Bob', 6, 'x16x14,12'], ['St Clement’s College Bob', 6, 'x16x36x36,12'], ['Kent Treble Bob', 6, '34x34.16x12x16x12x16,16'], ['Cambridge Surprise', 6, 'x36x14x12x36x14x56,12'],
    ['Plain Hunt', 7, '7.1'], ['Plain Bob', 7, '7.1.7.1.7.1.7,127'], ['Grandsire', 7, '3,1.7.1.7.1.7.1', { b: '3.1', s: '3.123' }], ['Stedman', 7, '+3.1.7.3.1.3.1.3.7.1.3.1', {}],
    ['Plain Hunt', 8, 'x18'], ['Plain Bob', 8, 'x18x18x18x18,12'], ['Little Bob', 8, 'x18x14,12'], ['Double Norwich Court Bob', 8, 'x14x36x58x18,18'], ['Kent Treble Bob', 8, '34x34.18x12x18x12x18x12x18,18'],
    ['Cambridge Surprise', 8, 'x38x14x1258x36x14x58x16x78,12'], ['Yorkshire Surprise', 8, 'x38x14x58x16x12x38x14x78,12'], ['Superlative Surprise', 8, 'x36x14x58x36x14x58x36x78,12'], ['Bristol Surprise', 8, 'x58x14.58x58.36.14x14.58x14x18,18'],
    ['Plain Hunt', 10, 'x10'], ['Plain Bob', 10, 'x10x10x10x10x10,12'], ['Cambridge Surprise', 10, 'x30x14x1250x36x1470x58x16x70x18x90,12'],
    ['Plain Hunt', 12, 'x1T'], ['Plain Bob', 12, 'x1Tx1Tx1Tx1Tx1Tx1T,12'], ['Cambridge Surprise', 12, 'x3Tx14x125Tx36x147Tx58x169Tx70x18x9Tx10xET,12'],
  ];
  function library(n) { return LIB.filter(l => l[1] === n).map(l => method(l[0], l[1], l[2], l[3])); }

  SN.methods = { SYM, STAGES, LIB, rounds, show, isRounds, key, compose, order, apply, parse, parseChange, swapOf, write, writeShort, chTxt, method, ring, plainCourse, prove, music, search, classify, facts, invent, inventName, library, plainBob };
})(typeof globalThis !== 'undefined' ? globalThis : this);
