// Headless checks: node tools/check.js [count] [difficulty]
// Generates many cases and verifies: the murderer is always consistent with the truth, the case has exactly one
// answer, the true evening satisfies every innocent statement, and generation is deterministic.
const fs = require('fs'), path = require('path'), vm = require('vm');
for (const f of ['core.js', 'manor.js', 'cast.js', 'sim.js', 'solver.js', 'testimony.js', 'casegen.js', 'explain.js'])
  if (fs.existsSync(path.join(__dirname, '../js', f))) vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../js', f), 'utf8'), { filename: f });
const AL = globalThis.AL;
const COUNT = +(process.argv[2] || 40);
const diffs = process.argv[3] ? [process.argv[3]] : ['easy', 'normal', 'hard'];
let fail = 0;
const ok = (c, msg) => { if (!c) { fail++; console.log('  FAIL', msg); } };

for (const d of diffs) {
  const t0 = Date.now();
  const stats = { clashes: 0, core: 0, cores: 0, attempts: 0, contra: 0, minQ: 0, budget: 0, secret: 0, kinds: {}, fails: {} };
  for (let s = 1; s <= COUNT; s++) {
    const c = AL.generateCase(s * 31 + 7, d);
    stats.attempts += c.attempts; stats.clashes += c.clashes; for (const k in c.cores) { stats.core += c.cores[k].length; stats.cores++; } stats.contra += c.contraCount; stats.minQ += c.minQuestions; stats.budget += c.budget;
    if (c.secret.who >= 0) stats.secret++;
    for (const [k, v] of Object.entries(c.fails)) stats.fails[k] = (stats.fails[k] || 0) + v;
    const T = c.sim.tDisc;
    // Every non-lie statement agrees with the true evening.
    for (const st of c.statements) {
      if (st.lie || st.kind === 'refuse') continue;
      if (st.kind === 'at') {
        ok(c.sim.track[st.sp][st.t] === st.room, `${d}/${s}: statement ${st.id} wrong room`);
        for (const q of st.with) ok(c.sim.track[q][st.t] === st.room, `${d}/${s}: statement ${st.id} wrong company`);
        ok(st.sp !== c.murderer || st.t < c.lie.a || st.t > c.lie.b, `${d}/${s}: unmarked lie`);
      }
      if (st.kind === 'weapon') ok((st.t < c.sim.tPickup) === st.present, `${d}/${s}: weapon statement wrong`);
    }
    // Movement is legal.
    for (const tr of c.sim.track) for (let t = 1; t <= T; t++) ok(c.manor.nbMask[tr[t - 1]] & (1 << tr[t]), `${d}/${s}: illegal move`);
    // The lie is a legal walk joined to the truth.
    const m = c.murderer, lw = c.lie.walk;
    const full = c.sim.track[m].slice(0, T + 1).map((r, t) => t >= c.lie.a && t <= c.lie.b ? lw[t - c.lie.a] : r);
    for (let t = 1; t <= T; t++) ok(c.manor.nbMask[full[t - 1]] & (1 << full[t]), `${d}/${s}: illegal lie walk`);
    // Unique answer.
    const ids = c.people.map(p => p.id).filter(i => i !== c.victim);
    const sus = c.solver.suspects(c.statements, ids);
    ok(sus.length === 1 && sus[0] === c.murderer, `${d}/${s}: suspects ${sus}`);
    for (const h of ids) if (h !== m) stats.kinds[c.analysis[h].coreKind] = (stats.kinds[c.analysis[h].coreKind] || 0) + 1;
    // Playing the shortest line of questions through the real question interface solves the case, within budget.
    {
      const all = c.people.map(p => p.id).filter(i => i !== c.victim && i !== m);
      const core = [...new Set(all.flatMap(h => c.cores[h]))].map(id => c.statements[id]);
      const qs = AL.questionCover(c, core);
      let rev = [];
      for (const q of qs) rev = rev.concat(q.type === 'account' ? AL.Testimony.Q.account(c, q.p, q.s).reveal : AL.Testimony.Q.weapon(c, q.p).reveal);
      const left = c.solver.suspects(rev, ids);
      ok(left.length === 1 && left[0] === m, `${d}/${s}: the cover questions leave ${left}`);
      ok(qs.length <= c.budget, `${d}/${s}: over budget`);
    }
    // Determinism.
    if (s <= 3) { const c2 = AL.generateCase(s * 31 + 7, d); ok(JSON.stringify(c2.statements) === JSON.stringify(c.statements), `${d}/${s}: not deterministic`); }
    // With no questions asked, nobody is ruled out except by the physical facts.
    const none = c.solver.suspects([], ids);
    ok(none.includes(c.murderer), `${d}/${s}: murderer excluded with no testimony`);
    if (AL.explain) { for (const h of ids) if (h !== m) { const e = AL.explain(c, h); ok(e && e.text, `${d}/${s}: no explanation for ${h}`); } }
  }
  const n = COUNT;
  console.log(`${d}: ${n} cases in ${Date.now() - t0} ms, ${(stats.attempts / n).toFixed(1)} attempts each, ` +
    `cleared by: ${JSON.stringify(stats.kinds)}, contradiction-cleared ${(stats.contra / n).toFixed(2)}/case, ` +
    `clashes ${(stats.clashes / n).toFixed(2)}, core size ${(stats.core / stats.cores).toFixed(1)}, min questions ${(stats.minQ / n).toFixed(1)}, budget ${(stats.budget / n).toFixed(1)}, secrets ${stats.secret}`);
  console.log('   rejections:', JSON.stringify(stats.fails));
}
console.log(fail ? `${fail} FAILURES` : 'all checks passed');
process.exit(fail ? 1 : 0);
