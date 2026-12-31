/* Digs hundreds of random sites and checks that the ground, the records and the proofs agree.  node tools/check.js [sites] */
const { fork } = require('child_process'), T = require('../js/site.js');
if (process.argv[2] === 'part') {
  const from = +process.argv[3], to = +process.argv[4], err = [], st = { ctx: 0, width: 0, asked: 0, days: 0, total: 0, wide: 0, trap: 0 };
  for (let seed = from; seed < to; seed++) {
    const S = T.generate(seed), fail = m => err.push(`site ${seed}: ${m}`), live = S.ctx.filter(c => c.alive);
    for (const c of S.ctx) for (const d of c.rel) if (S.ctx[d].year > c.year) fail(`context ${c.id} (${c.year}) lies over a later one ${d} (${S.ctx[d].year})`);
    for (const c of S.ctx) for (const f of c.finds) if (f.from > c.year) fail(`find from the future in ${c.id}`);
    for (const col of S.cols) for (let k = 0; k < col.length; k++) { if (col[k].t < col[k].b - 1e-6) fail('layer of negative thickness'); if (k && Math.abs(col[k].b - col[k - 1].t) > 1e-6) fail('gap in the ground'); if (k && !S.ctx[col[k].c].rel.size) fail('layer without relations'); }
    if (new Set(live.map(c => c.num)).size !== live.length) fail('numbers repeat');
    if (S.asked.length < 4) fail('fewer than four questions');
    // Dig it all from the top down, always taking something that nothing covers.
    const D = T.Dig(S); let left = live.filter(c => c.id).map(c => c.id);
    while (left.length) { const buried = new Set(); for (const c of D.cols) for (let j = 0; j < c.length - 1; j++) buried.add(c[j].c);
      const id = left.find(i => !buried.has(i)); if (id === undefined) { fail('nothing can be dug cleanly'); break; } const r = D.dig(id); if (r.over.length) fail('clean dig counted as mixed'); left = left.filter(i => i !== id); }
    // Relations in the record must match the relations in the ground.
    const P = T.prove(S, D); if (P.clash) fail('a clean record contradicts itself');
    for (const c of live) if (c.id && !(P.lo[c.id] <= c.year && c.year <= P.hi[c.id])) fail(`proof excludes the truth for ${c.id}: ${P.lo[c.id]}-${P.hi[c.id]}, really ${c.year}`);
    const B = T.prove(S, T.perfect(S)); S.asked.forEach(f => { st.asked++; const w = B.hi[f.ctx] - B.lo[f.ctx]; st.width += w; if (w > 250) st.wide++; });
    const pts = T.score(S, S.asked.map(f => [B.lo[f.ctx], B.hi[f.ctx]])).reduce((a, b) => a + b.points, 0); if (pts !== 100) fail('a perfect report does not score 100');
    // A careless dig takes the biggest thing in sight; the record should sometimes mislead.
    const C = T.Dig(S); for (let k = 0; k < 14; k++) { const v = [...C.visible()].filter(q => q[0]).sort((a, b) => a[1] - b[1])[0]; if (!v) break; C.dig(v[0]); } const Q = T.prove(S, C); if (Q.clash || live.some(c => c.id && (c.year < Q.lo[c.id] || c.year > Q.hi[c.id]))) st.trap++;
    st.ctx += live.length; st.days += S.days; st.total += S.total;
  }
  process.send({ err, st });
} else {
  const n = +process.argv[2] || 400, k = Math.min(8, require('os').cpus().length), jobs = [];
  for (let i = 0; i < k; i++) jobs.push(new Promise((ok, no) => { const c = fork(__filename, ['part', 1 + Math.floor(i * n / k), 1 + Math.floor((i + 1) * n / k)]); let m; c.on('message', x => { m = x; }); c.on('exit', () => m ? ok(m) : no(new Error('a worker crashed'))); }));
  Promise.all(jobs).then(a => {
    const err = a.flatMap(x => x.err), s = {}; for (const x of a) for (const q in x.st) s[q] = (s[q] || 0) + x.st[q];
    console.log(`${n} sites, ${(s.ctx / n).toFixed(1)} contexts each; ${(s.days / n).toFixed(1)} days allowed against ${(s.total / n).toFixed(1)} to dig everything`);
    console.log(`best possible answers are ${(s.width / s.asked).toFixed(0)} years wide on average (${s.wide} of ${s.asked} wider than 250); careless digging misleads on ${s.trap} sites`);
    console.log(err.length ? err.slice(0, 12).join('\n') + `\n${err.length} problems` : 'All checks passed'); process.exit(err.length ? 1 : 0);
  }, e => { console.log(e.message); process.exit(1); });
}
