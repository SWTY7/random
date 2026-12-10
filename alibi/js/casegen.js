// Alibi: making a case. Build a house and a guest list, run the evening, let the murderer invent a story, and
// keep the result only if the testimony, read honestly, points to exactly one person. Then measure how hard it
// is: how many guests are cleared by plain alibis, how many only by catching the murderer's lie, and how many
// questions the shortest line of reasoning needs.
'use strict';
(function (G) {
  const AL = G.AL;

  AL.DIFFICULTY = {
    easy: { label: 'Straightforward', suspects: 5, rooms: 10, secret: 0, slack: 14, clashes: [2, 9], care: 0.1, deathSpread: 1 },
    normal: { label: 'Puzzling', suspects: 6, rooms: 12, secret: 0.5, slack: 9, clashes: [1, 2], care: 0.6, deathSpread: 2 },
    hard: { label: 'Devilish', suspects: 7, rooms: 13, secret: 1, slack: 6, clashes: [0, 1], care: 0.9, deathSpread: 3 },
  };

  function solverWorld(c) {
    return {
      manor: c.manor, N: c.people.length, victim: c.victim, tEnd: c.sim.tDisc, deathWindow: c.deathWindow,
      weaponRoom: c.weaponRoom, bodyRoom: c.bodyRoom, discoverer: c.sim.discoverer, finders: c.sim.finders,
    };
  }
  AL.solverWorld = solverWorld;

  // Which questions would reveal a set of statements: greedy cover with account questions (three ticks each).
  function questionCover(c, stmts) {
    const need = new Map();   // sp -> Set(ticks)
    const weapon = new Set();
    for (const s of stmts) {
      if (s.kind === 'weapon') { weapon.add(s.sp); continue; }
      if (!need.has(s.sp)) need.set(s.sp, new Set());
      need.get(s.sp).add(s.t);
    }
    const qs = [];
    for (const [sp, ticks] of need) {
      const ts = [...ticks].sort((a, b) => a - b);
      let i = 0;
      while (i < ts.length) { const s = ts[i]; qs.push({ type: 'account', p: sp, s }); while (i < ts.length && ts[i] <= s + 2) i++; }
    }
    for (const sp of weapon) qs.push({ type: 'weapon', p: sp });
    return qs;
  }

  // How many of the murderer's invented moments are flatly contradicted by somebody else's true account at the
  // same moment (somebody was in that room and did not see them, or the claimed companion was elsewhere).
  function directClashes(c) {
    const lies = c.statements.filter(s => s.lie);
    let n = 0;
    for (const l of lies) {
      const bad = c.statements.some(s => s.kind === 'at' && !s.lie && s.t === l.t && (
        (s.room === l.room && !s.open && !s.with.includes(l.sp)) ||
        (s.room !== l.room && (s.with.includes(l.sp) || s.sp === l.with[0] || l.with.some(q => s.with.includes(q))))));
      if (bad) n++;
    }
    return n;
  }

  function analyse(c, solver) {
    const ids = c.people.map(p => p.id).filter(i => i !== c.victim);
    const out = {};
    for (const h of ids) {
      const r = solver.hypothesis(c.statements, h, { keep: true });
      out[h] = { ok: r.ok, kind: r.kind, td: r.td, tp: r.tp };
    }
    return out;
  }

  function attempt(seed, diffKey, attemptNo) {
    const diff = AL.DIFFICULTY[diffKey];
    const rng = new AL.RNG((seed * 7919 + attemptNo * 104729) >>> 0);
    const manor = AL.generateManor(rng.fork('manor'), { rooms: diff.rooms });
    const castInfo = AL.generateCast(rng.fork('cast'), manor, diff.suspects + 1);
    const people = castInfo.people;
    const victim = rng.int(people.length);
    let murderer = rng.int(people.length - 1); if (murderer >= victim) murderer++;
    const interior = manor.rooms.filter(r => r.kind === 'room' && r.id !== manor.dining && r.id !== manor.hall && r.id !== manor.kitchen);
    const bodyRoom = rng.weighted(interior, r => 1 / manor.adj[r.id].length).id;
    const wc = manor.rooms.filter(r => r.id !== bodyRoom && r.id !== manor.dining && manor.dist[r.id][bodyRoom] >= 1 && manor.dist[r.id][bodyRoom] <= 3);
    if (!wc.length) return { fail: 'no weapon room' };
    const weaponRoom = rng.pick(wc).id;
    const wdef = rng.pick(AL.ROOM_CATALOGUE[manor.rooms[weaponRoom].name].w);
    const weapon = { name: wdef[0], kind: wdef[1], where: wdef[2] };
    const meetTime = rng.range(9, 17);
    const c = { seed, diffKey, diff, attemptNo, manor, people, aff: castInfo.aff, castInfo, victim, murderer, bodyRoom, weaponRoom, weapon, meetTime };
    c.sim = AL.simulate(manor, castInfo, { victim, murderer, meetRoom: bodyRoom, meetTime, weaponRoom }, rng.u32());
    if (c.sim.abort) return { fail: c.sim.abort };
    const { tDeath, tDisc } = c.sim;
    if (tDisc - tDeath < 2) return { fail: 'found too soon' };
    // The doctor's estimate: a window around the true time.
    const sp = diff.deathSpread;
    c.deathWindow = [Math.max(AL.DINNER_END, tDeath - rng.range(0, sp)), Math.min(tDisc - 1, tDeath + rng.range(Math.min(1, sp), sp))];
    // An innocent with something to hide.
    c.secret = { who: -1, a: -1, b: -1, what: null };
    if (rng.chance(diff.secret)) {
      const innocents = people.map(p => p.id).filter(i => i !== victim && i !== murderer);
      const who = rng.pick(innocents);
      const len = rng.range(2, 3);
      const centre = rng.chance(0.6) ? tDeath : rng.range(AL.DINNER_END + 1, tDisc - 1);
      const a = AL.clamp(centre - rng.int(len), AL.DINNER_END, tDisc - len);
      c.secret = { who, a, b: Math.min(tDisc - 1, a + len - 1), what: castInfo.secrets[0], room: c.sim.track[who][a] };
    }
    const world = solverWorld(c);
    const solver = new AL.Solver(world);
    const ids = people.map(p => p.id).filter(i => i !== victim);

    // Try several inventions; keep the best one that leaves a unique answer.
    let best = null;
    const lrng = rng.fork('lies');
    for (let k = 0; k < 30; k++) {
      const lie = AL.Testimony.makeLie(c, lrng, { care: diff.care * (0.5 + lrng.next()) });
      if (!lie) continue;
      c.statements = AL.Testimony.buildStatements(c, lrng.fork('st' + k), lie);
      const clashes = directClashes(c);
      const [cl, ch] = diff.clashes;
      const off = clashes < cl ? cl - clashes : clashes > ch ? clashes - ch : 0;
      if (best && off > best.off) continue;
      const sus = solver.suspects(c.statements, ids);
      if (sus.length !== 1 || sus[0] !== murderer) continue;
      const an = analyse(c, solver);
      const contra = ids.filter(h => !an[h].ok && an[h].kind === 'contradiction').length;
      const score = -off * 3 + (contra > 0 ? 1 : 0) + lrng.next() * 0.5;
      if (!best || score > best.score) best = { score, off, lie, statements: c.statements, an, contra, clashes };
      if (off === 0 && k >= 8) break;
    }
    if (!best) return { fail: 'never unique' };
    c.clashes = best.clashes; c.lie = best.lie; c.statements = best.statements; c.analysis = best.an; c.contraCount = best.contra;
    // Cores: the reason each innocent is cleared.
    c.cores = {};
    let allCore = [];
    for (const h of ids) {
      if (h === murderer) continue;
      const core = solver.core(c.statements, h);
      c.cores[h] = core.map(s => s.id);
      c.analysis[h].coreKind = solver.hypothesis(core, h).kind;
      allCore = allCore.concat(core);
    }
    const uniq = [...new Map(allCore.map(s => [s.id, s])).values()];
    c.minQuestions = questionCover(c, uniq).length;
    c.budget = c.minQuestions + diff.slack;
    c.solver = solver;
    return { case: c };
  }

  // Generate a case from a seed. Deterministic: the same seed and difficulty always give the same case.
  AL.generateCase = (seed, diffKey = 'normal') => {
    const fails = {};
    for (let a = 0; a < 400; a++) {
      const r = attempt(seed >>> 0, diffKey, a);
      if (r.case) { r.case.attempts = a + 1; r.case.fails = fails; finishStory(r.case); return r.case; }
      fails[r.fail] = (fails[r.fail] || 0) + 1;
    }
    throw new Error('no case could be made from this seed: ' + JSON.stringify(fails));
  };

  // ---- The written case file --------------------------------------------------------------------------------
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function finishStory(c) {
    const rng = new AL.RNG((c.seed ^ 0x5bd1e995) >>> 0);
    const v = c.people[c.victim];
    c.date = `${rng.range(1, 28)} ${rng.pick(MONTHS)} 19${rng.range(22, 38)}`;
    const ci = c.castInfo;
    // Relations and motives for each suspect.
    let k = 0;
    for (const p of c.people) {
      if (p.id === c.victim) continue;
      p.relation = ci.relations[k % ci.relations.length];
      p.motive = ci.motives[k % ci.motives.length](v.first);
      k++;
    }
    v.relation = 'host';
    const kindText = { blunt: 'a blow to the head', blade: 'a single wound', ligature: 'strangulation', poison: 'a dose that would have stopped a horse' }[c.weapon.kind];
    const disc = c.people[c.sim.discoverer];
    c.story = {
      title: `Death at ${c.manor.name}`,
      lede: `${c.date}. ${v.full} had asked ${c.people.length - 1} guests to dine at ${c.manor.name}. Dinner was served at seven and everyone sat down together until twenty to eight. At ${AL.spokenTime(c.sim.tDisc)}, ${disc.name} opened the door of the ${c.manor.rooms[c.bodyRoom].name} and found ${v.first} ${v.sur} dead on the floor.`,
      cause: `Death by ${kindText}. ${AL.cap(c.weapon.name)}, which belongs in the ${c.manor.rooms[c.weaponRoom].name}, lay beside the body.`,
      doctor: `The doctor puts the time of death between ${AL.clock(c.deathWindow[0])} and ${AL.clock(c.deathWindow[1])}${c.deathWindow[0] === c.deathWindow[1] ? '' : ', and will not be drawn closer'}.`,
      note: `In ${v.first}'s waistcoat pocket: a note in block capitals. "THE ${c.manor.rooms[c.bodyRoom].name.toUpperCase()}, AFTER DINNER. COME ALONE."`,
    };
    c.rules = [
      'Innocent guests tell the truth, though one may refuse to say where they were for part of the evening.',
      'The murderer lies, but only about the stretch of the evening around the crime. Everything else they say is true.',
      'In a room, you see everyone else in it. In the garden, at night, you may not.',
      'Nobody can pass through more than one doorway in ten minutes.',
      'Nobody saw the weapon taken and nobody saw the killing: the murderer was alone with each.',
      `Nobody entered the ${c.manor.rooms[c.bodyRoom].name} after the killing until the body was found.`,
    ];
  }

  AL.questionCover = questionCover;
})(typeof window !== 'undefined' ? window : globalThis);
