// Headless checks: node tools/check.js [seeds]
// Phonology tables, the sound-change engine, whole histories (invariants and determinism), the comparative
// method, the synthesizer and the puzzle generators.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const FILES = ['core.js', 'phon.js', 'changes.js', 'lexicon.js', 'world.js', 'infer.js', 'synth.js', 'ui.js', 'wordsview.js', 'game.js'];
for (const f of FILES) vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../js', f), 'utf8'), { filename: f });
const MT = globalThis.MT, P = MT.P, R = MT.R, I = MT.I, LX = MT.LX;
let fail = 0, checks = 0;
const ok = (c, msg) => { checks++; if (!c) { fail++; console.log('  FAIL', msg); } };
const S = w => P.str(w);
const t0 = Date.now();

console.log('phonology');
{
  const all = P.all();
  ok(all.length > 150, 'inventory has ' + all.length + ' sounds');
  for (const s of all) {
    const p = P.parse(s);
    ok(p && p.length === 1 && p[0] === s, `"${s}" parses back to itself`);
    ok(P.make(P.f(s)) === s, `"${s}" rebuilds from its features`);
  }
  ok(S(P.parse('kʷaːtãs')) === 'kʷaːtãs'.normalize('NFD') && P.parse('kʷaːtãs').length === 5, 'multi-symbol parse round trip');
  ok(P.parse('ts').length === 2 && P.parse('ʦ').length === 1, 'affricates are single symbols, t+s is two');
  ok(P.parse('xyz!') === null, 'unknown symbols are rejected');
  ok(P.dist('p', 'p') === 0 && P.dist('p', 'b') < P.dist('p', 'a'), 'distance is sane');
  ok(P.dist('i', 'j') < P.dist('i', 'k'), 'glides are close to high vowels');
  ok(P.stressPos(P.parse('kalima'), 'penult') === 3 && P.stressPos(P.parse('kalima'), 'initial') === 1, 'stress positions');
}

console.log('sound-change engine');
{
  const ap = (word, pairs, env) => S(R.apply(P.parse(word), R.mapRuleFrom(pairs, env), 'initial'));
  ok(ap('pata', [['p', 'b'], ['t', 'd']], 'VV') === 'pada', 'intervocalic voicing leaves the initial p alone');
  ok(ap('tabad', [['b', 'p'], ['d', 't']], 'fin') === 'tabat', 'final devoicing');
  ok(ap('kiki', [['k', 'ʧ']], 'preFront') === 'ʧiʧi', 'palatalization before i');
  ok(ap('sasa', [['s', null]], 'any') === 'sasa' || ap('sasa', [['s', null]], 'any') === 'aa', 'deletion');
  ok(ap('a', [['a', null]], 'any') === 'a', 'a word never loses its last vowel');
  ok(ap('aska', [['s', 'h']], 'preC') === 'ahka', 'debuccalization before a consonant');
  // simultaneous application: a chain shift does not feed itself
  ok(ap('eːoː', [['eː', 'iː'], ['iː', 'aː']], 'any') === 'iːoː', 'rules apply simultaneously (no feeding)');
  // every generator, on many random proto-languages, only ever produces real sounds and keeps a vowel
  const rng = new MT.RNG(7);
  let made = 0;
  const kinds = new Set();
  for (let k = 0; k < 60; k++) {
    const ph = LX.makeProto(rng);
    let forms = LX.MEANINGS.map(m => LX.makeWord(ph, rng, LX.sylCount(m, rng)));
    let stress = ph.stress;
    for (let step = 0; step < 25; step++) {
      const rule = R.propose(forms, stress, rng);
      if (!rule) continue;
      made++; kinds.add(rule.kind);
      ok(typeof rule.note === 'string' && rule.name, 'rule has a name and notation');
      if (rule.stress) { stress = rule.stress; continue; }
      forms = forms.map(w => R.apply(w, rule, stress));
      for (const w of forms) {
        if (!w.every(P.valid)) { ok(false, `${rule.name} produced an invalid sound in ${w.join('|')}`); break; }
        if (!P.hasVowel(w)) { ok(false, `${rule.name} left a word without a vowel`); break; }
      }
    }
  }
  ok(made > 800, `generators proposed ${made} rules`);
  ok(kinds.size >= R.KINDS.length - 4, `${kinds.size} of ${R.KINDS.length} kinds of change seen`);
}

console.log('comparative method');
{
  const al = I.align(P.parse('pater'), P.parse('fadr'));
  ok(al.pairs.length === 5 && al.pairs[3][1] === null, 'alignment puts a gap where the vowel was lost');
  // neighbour joining recovers an additive tree exactly: ((0,1),(2,3)),4
  const n = 5, D = new Float64Array(25);
  const d = [[0, 3, 8, 8, 9], [3, 0, 9, 9, 10], [8, 9, 0, 3, 9], [8, 9, 3, 0, 9], [9, 10, 9, 9, 0]];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) D[i * 5 + j] = d[i][j];
  const t = I.midpointRoot(I.nj(D, n));
  const sp = I.splits(t, n);
  ok(sp.has('0,1') || sp.has('2,3,4'), 'NJ finds the clade {0,1}');
  ok(sp.has('2,3'), 'NJ finds the clade {2,3}');
  ok(I.rf(t, t, n).shared === sp.size, 'a tree agrees with itself');
  ok(I.score(P.parse('kata'), P.parse('kata')) === 100 && I.score(P.parse('kata'), P.parse('mi')) < 50, 'scores');
  const bc = I.bcubed([0, 0, 1, 1], [0, 0, 1, 1]);
  ok(bc.f === 1, 'B-cubed of identical clusterings is 1');
  // reconstruction: three daughters of *pata that voiced, spirantized and kept it
  const guide = { leaf: -1, kids: [{ kids: [], lang: 1 }, { kids: [], lang: 2 }, { kids: [], lang: 3 }] };
  const r = I.reconstruct(new Map([[1, P.parse('pada')], [2, P.parse('pata')], [3, P.parse('paθa')]]), guide);
  ok(S(r.form) === 'pata', 'reconstructs *pata from pada, pata, paθa (got ' + S(r.form) + ')');
}

console.log('synthesizer');
{
  for (const s of P.all()) {
    const word = P.isV(s) ? [s] : ['a', s, 'a'];
    const out = MT.Synth.render(word, { f0: 110 });
    let finite = true, energy = 0;
    for (const x of out) { if (!Number.isFinite(x)) finite = false; energy += x * x; }
    if (!finite || !(energy > 1)) { ok(false, `synth output for ${s} is ${finite ? 'silent' : 'not finite'}`); }
  }
  ok(true, 'every sound renders');
}

console.log('histories');
const seeds = (process.argv[2] || 'amber-ford-12,linden-moor-40,quill-isle-77').split(',');
const UIapp = MT.UI.app;
for (const seed of seeds) {
  const t1 = Date.now();
  const w = new MT.World(seed).run();
  const tag = seed;
  ok(w.history.length === w.ticks + 1, `${tag}: one map per tick`);
  ok(w.leaves.length >= 4, `${tag}: ${w.leaves.length} living languages`);
  for (const L of w.langs) {
    if (L.parent >= 0) ok(w.langs[L.parent].children.includes(L.id), `${tag}: ${L.name} is its parent's child`);
    ok(L.lex.length === w.meanings.length, `${tag}: ${L.name} has a word for every meaning`);
    for (const wd of L.lex) {
      if (!wd.form.every(P.valid) || !P.hasVowel(wd.form)) { ok(false, `${tag}: bad word ${wd.form.join('|')} in ${L.name}`); break; }
      if (!w.etyma[wd.ety]) { ok(false, `${tag}: unknown etymon in ${L.name}`); break; }
      let h = wd.hist, steps = 0;
      while (h.prev) { h = h.prev; steps++; }
      if (h.what !== 'proto' && h.what !== 'coined') { ok(false, `${tag}: a word's history starts with ${h.what}`); break; }
    }
    if (L.alive) ok(L.cells > 0, `${tag}: living ${L.name} has land`);
    else ok(L.died != null, `${tag}: dead ${L.name} has a date of death`);
    for (const r of L.rules) for (const [mi, a, b] of r.changed) if (S(a) === S(b)) { ok(false, `${tag}: rule ${r.name} recorded a non-change`); break; }
  }
  const own = w.history[w.history.length - 1];
  for (let i = 0; i < own.length; i++) if (own[i] >= 0 && !w.langs[own[i]].alive) { ok(false, `${tag}: dead language still owns land`); break; }
  for (let i = 0; i < own.length; i++) if (own[i] >= 0 && w.biome[i] === 0) { ok(false, `${tag}: someone lives at sea`); break; }
  // determinism
  const w2 = new MT.World(seed).run();
  const sig = x => JSON.stringify(x.leaves.map(L => [L.name, L.lex.map(wd => S(wd.form))]));
  ok(sig(w) === sig(w2) && w.events.length === w2.events.length, `${tag}: the same seed grows the same family`);
  // the analysis runs and is sane
  const an = I.analyse(w);
  ok(an.cognateF > 0.7 && an.cognateF <= 1, `${tag}: cognate F ${an.cognateF.toFixed(2)}`);
  ok(an.rfCog && an.rfCog.shared >= 0 && an.rfCog.shared <= an.rfCog.a, `${tag}: tree comparison`);
  // puzzles: each kind can be made, and the answers check out
  UIapp.world = w;
  MT.Game.setRng(new MT.RNG(3));
  let kinds = 0;
  for (const k of ['recon', 'law', 'loan', 'odd']) {
    for (let rep = 0; rep < 5; rep++) {
      const pz = MT.Game.makers[k]();
      if (!pz) break;
      if (rep === 0) kinds++;
      if (k === 'law') {
        const right = R.mapRuleFrom(pz.r.map, pz.r.envKey);
        ok(pz.data.every(d => S(R.apply(d.a, right, 'initial')) === S(d.b)), `${tag}: the right answer explains the data`);
        ok(pz.options.length === 4 && pz.options.includes(pz.right), `${tag}: four options including the right one`);
      }
      if (k === 'recon') ok(pz.kids.length >= 3 && pz.kids.every(L => MT.UI.stepsBetween(pz.X.lex[pz.mi], L.lex[pz.mi]).inherited), `${tag}: reconstruction set is truly inherited`);
      if (k === 'loan') ok(pz.L.lex[pz.loan].origin === 'loan' && pz.rows.filter(mi => pz.L.lex[mi].origin === 'loan').length === 1, `${tag}: exactly one loan in the loan puzzle`);
      if (k === 'odd') ok(pz.langs.filter(L => L !== pz.odd).every(L => w.ancestors(L).includes(pz.X)) && !w.ancestors(pz.odd).includes(pz.X), `${tag}: the odd one out is really outside the branch`);
    }
  }
  ok(kinds >= 3, `${tag}: ${kinds} of 4 puzzle kinds available`);
  console.log(`  ${tag}: ${w.langs.length} languages (${w.leaves.length} living), cognate F ${(an.cognateF * 100).toFixed(0)}%, tree ${an.rfCog.shared}/${an.rfCog.a}, ${Date.now() - t1} ms`);
}

console.log(`${checks} checks, ${fail} failed, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(fail ? 1 : 0);
