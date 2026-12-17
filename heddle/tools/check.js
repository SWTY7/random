// Headless checks: node tools/check.js [count]
// Builds random designs from every family and checks that they hang together, that floats stay sensible, and that
// the link encoding, WIF export/import and the cloth-to-draft inversion all round-trip.
const fs = require('fs'), path = require('path'), vm = require('vm');
for (const f of ['core.js', 'draft.js', 'library.js', 'wif.js', 'puzzles.js']) {
  const p = path.join(__dirname, '../js', f);
  if (fs.existsSync(p)) vm.runInThisContext(fs.readFileSync(p, 'utf8'), { filename: f });
}
const H = globalThis.HD;
const N = +(process.argv[2] || 300);
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; if (fail < 30) console.log('  FAIL', m); } };
const rng = new H.RNG('check');
const fams = ['plain', 'twill', 'point', 'satin', 'overshot', 'summerwinter', 'twillblocks'];
const stats = {};
for (let i = 0; i < N; i++) {
  const fam = fams[i % fams.length];
  const R = H.randomRecipe(rng, fam);
  let d;
  try { d = H.buildRecipe(R); } catch (e) { ok(false, `${fam} build threw ${e.message} ${JSON.stringify(R)}`); continue; }
  const A = H.analyse(d);
  const st = stats[R.family] || (stats[R.family] = { n: 0, float: 0, maxFloat: 0, ends: 0, picks: 0, shafts: 0 });
  st.n++; st.float += A.maxFloat; st.maxFloat = Math.max(st.maxFloat, A.maxFloat); st.ends += d.ends; st.picks += d.picks; st.shafts += d.shafts;
  ok(A.loose.length === 0, `${R.family} ${R.name}: ${A.loose.length} threads never interlace ${JSON.stringify(R.p)}`);
  ok(d.threading.every(s => s >= 0 && s < d.shafts), `${R.family}: threading out of range`);
  ok(d.warpColors.length === d.ends && d.weftColors.length === d.picks && d.weftScale.length === d.picks, `${R.family}: colour lengths`);
  ok(d.warpColors.every(c => c < d.palette.length) && d.weftColors.every(c => c < d.palette.length), `${R.family}: colour index past palette`);
  // round trips
  const e = H.decodeDraft(H.encodeDraft(d));
  ok(H.sameCloth(d, e) && e.name === d.name && JSON.stringify(e.weftColors) === JSON.stringify(d.weftColors), `${R.family}: link round trip`);
  const w = H.fromWIF(H.toWIF(d));
  ok(H.sameCloth(d, w) && JSON.stringify(w.warpColors) === JSON.stringify(d.warpColors) && JSON.stringify(w.palette) === JSON.stringify(d.palette), `${R.family}: WIF round trip`);
  const r = H.fromDrawdown(d.drawdown(), d.ends, d.picks, d);
  ok(H.sameCloth(d, r), `${R.family}: drawdown inversion`);
  ok(r.shafts <= d.shafts || d.threading.some(s => s < 0), `${R.family}: inversion used more shafts (${r.shafts} > ${d.shafts})`);
  const b = H.otherSide(d), bd = b.drawdown(), fd = d.drawdown();
  let backOK = b.ends === d.ends && b.picks === d.picks;
  for (let p = 0; p < d.picks && backOK; p++) for (let e = 0; e < d.ends; e++) if (bd[p * d.ends + e] !== 1 - fd[p * d.ends + d.ends - 1 - e]) { backOK = false; break; }
  ok(backOK, `${R.family}: other side`);
  // mutation and crossing stay buildable
  const M = H.mutateRecipe(R, rng);
  try { const dm = H.buildRecipe(M); ok(H.analyse(dm).loose.length === 0, `${M.family} mutant has loose threads`); } catch (err) { ok(false, `mutant threw ${err.message}`); }
  const R2 = H.randomRecipe(rng, fam);
  try { H.buildRecipe(H.crossRecipes(R, R2, rng)); } catch (err) { ok(false, `cross threw ${err.message}`); }
}
for (const [f, s] of Object.entries(stats)) console.log(`${f.padEnd(13)} ${String(s.n).padStart(4)} designs, mean longest float ${(s.float / s.n).toFixed(1)} (max ${s.maxFloat}), ${(s.ends / s.n).toFixed(0)}×${(s.picks / s.n).toFixed(0)} repeat, ${(s.shafts / s.n).toFixed(1)} shafts`);
// Known structures
{
  const tw = H.buildRecipe({ family: 'twill', p: { n: 4, tie: [2, 2], thread: 'straight', threadP: {}, tread: 'straight', treadP: {} }, palette: 0, colors: { warp: { kind: 'solid', a: 0 }, weft: { kind: 'solid', a: 1 } }, name: 't' });
  const A = H.analyse(tw);
  ok(A.maxFloat === 2 && A.warpShare === 0.5, '2/2 twill floats and balance');
  const pl = H.BUILDERS.plain({});
  ok(H.analyse(pl).maxFloat === 1, 'plain weave floats');
  const sat = H.BUILDERS.satin({ n: 5, counter: 2, warpFaced: false });
  ok(H.analyse(sat).weftFace === 4, '5-end satin weft float');
}
if (H.makePuzzles) {
  const P = H.makePuzzles();
  for (const p of P) {
    const t = p.build();
    ok(H.analyse(t).loose.length === 0, `puzzle ${p.title}: loose threads`);
    ok(t.shafts <= p.shafts && t.treadles <= p.treadles, `puzzle ${p.title}: target needs a bigger loom`);
    const inv = H.fromDrawdown(t.drawdown(), t.ends, t.picks);
    ok(inv.shafts <= p.shafts && inv.treadles <= p.treadles, `puzzle ${p.title}: not solvable on the given loom (${inv.shafts}/${inv.treadles})`);
  }
  for (let k = 0; k < 40; k++) {
    const p = H.randomPuzzle(k); ok(p, 'random puzzle ' + k);
    if (!p) continue;
    const t = p.build(), start = H.puzzleStart(p, t);
    ok(t.shafts <= p.shafts && t.treadles <= p.treadles && start.ends === t.ends && start.picks === t.picks, 'random puzzle loom ' + k);
  }
  console.log(`${P.length} puzzles and 40 random ones checked`);
}
console.log(fail ? `${fail} failures` : 'all good');
process.exit(fail ? 1 : 0);
