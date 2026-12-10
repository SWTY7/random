// Alibi: turning the solver's verdicts into reasons a person can follow.
'use strict';
(function (G) {
  const AL = G.AL;

  const roomsOf = (c, mask) => AL.bits(mask).map(r => c.manor.rooms[r].name);

  // Why is `h` not the murderer? (Or, for the murderer, why does everything fit?)
  AL.explain = (c, h, stmts) => {
    const solver = c.solver;
    const all = stmts || c.statements;
    const P = q => c.people[q].name;
    const V = c.people[c.victim];
    const X = c.manor.rooms[c.bodyRoom].name, W = c.manor.rooms[c.weaponRoom].name;
    const r = solver.hypothesis(all, h, { keep: true });
    if (r.ok) {
      return {
        ok: true, kind: 'fits', ids: [],
        text: `Suppose ${P(h)} did it. Then nothing anybody else said rules it out: ${P(h)} could have taken ${c.weapon.name} from the ${W} at ${AL.clock(r.tp)} unseen, and been alone with ${V.name} in the ${X} at ${AL.clock(r.td)}.`,
      };
    }
    const byId = new Map(all.map(s => [s.id, s]));
    const coreIds = stmts ? solver.core(all, h).map(s => s.id) : c.cores[h] || solver.core(all, h).map(s => s.id);
    const core = coreIds.map(id => byId.get(id)).filter(Boolean);
    core.sort((a, b) => a.t - b.t || a.sp - b.sp);
    const lines = core.map(s => AL.Testimony.describe(c, s));
    const speakers = [...new Set(core.map(s => s.sp))];
    // Classify by the reason this small set rules h out, which may be simpler than the full picture.
    const kind = solver.hypothesis(core, h).kind || r.kind;
    let text, why = '';
    if (kind === 'contradiction') {
      const d = solver.diagnose(core, h);
      if (d && d.type === 'clash') {
        const at = core.filter(s => s.t === d.t);
        const places = new Map();
        for (const s of at) {
          if (s.kind === 'at' && (s.sp === d.p || s.with.includes(d.p))) places.set(s.room, s);
          if (s.kind === 'saw' && (s.sp === d.p || s.q === d.p)) places.set(s.room, s);
        }
        const blocker = at.find(s => s.kind === 'at' && !s.open && s.sp !== d.p && !s.with.includes(d.p) && places.has(s.room));
        if (places.size >= 2) why = `${P(d.p)} would have to be in the ${AL.listJoin([...places.keys()].map(x => c.manor.rooms[x].name))} at once, at ${AL.clock(d.t)}.`;
        else if (blocker) why = `${P(d.p)} would have been in the ${c.manor.rooms[blocker.room].name} at ${AL.clock(d.t)}, but ${P(blocker.sp)} was there and saw no sign of ${c.people[d.p].obj}.`;
        else why = `there is nowhere ${P(d.p)} could have been at ${AL.clock(d.t)}.`;
      }
      else if (d && d.type === 'journey') {
        const a = roomsOf(c, d.r0), b = roomsOf(c, d.r1);
        const dist = Math.min(...AL.bits(d.r0).flatMap(x => AL.bits(d.r1).map(y => c.manor.dist[x][y])));
        why = `${P(d.p)} would have to get from the ${AL.listJoin(a, 'or')} at ${AL.clock(d.t0)} to the ${AL.listJoin(b, 'or')} at ${AL.clock(d.t1)}: ${dist} doorway${dist === 1 ? '' : 's'} in ${(d.t1 - d.t0) * AL.TICK_MIN} minutes${dist <= d.t1 - d.t0 ? ', without being seen anywhere they were not' : ''}.`;
      } else why = 'Taken together, they leave no way the evening could have gone.';
      text = `Suppose ${P(h)} did it. Then everyone else told the truth, including these. But they cannot all be true: ${why} So the liar, and the murderer, is ${speakers.length === 1 ? P(speakers[0]) : 'one of ' + AL.listJoin(speakers.map(P), 'or')}, not ${P(h)}.`;
    }
    // Where the core pins h, and how far those rooms are from the body and the weapon.
    const pinned = [...new Set(core.filter(s => (s.kind === 'at' && (s.sp === h || s.with.includes(h))) || (s.kind === 'saw' && (s.sp === h || s.q === h))).map(s => s.room))];
    const far = target => pinned.filter(r => r !== target).map(r => {
      const d = c.manor.dist[r][target];
      return `the ${c.manor.rooms[r].name} is ${d} doorway${d === 1 ? '' : 's'} from the ${c.manor.rooms[target].name}`;
    });
    if (kind === 'contradiction') {
      // text already set
    } else if (kind === 'alibi') {
      text = `Suppose ${P(h)} did it. Then ${c.people[h].pr} must have been alone with ${V.name} in the ${X} at some moment between ${AL.clock(c.deathWindow[0])} and ${AL.clock(c.deathWindow[1])}. These rule out every such moment${far(c.bodyRoom).length ? ' (' + AL.listJoin(far(c.bodyRoom)) + ', and nobody covers more than one doorway in ten minutes)' : ''}, so ${P(h)} has an alibi.`;
    } else {
      text = `${P(h)} could have reached ${V.name} in time, but not with the weapon. ${AL.cap(c.weapon.name)} had to be taken from the ${W}, by someone alone there, before the killing. These leave ${P(h)} no such chance${far(c.weaponRoom).length ? ' (' + AL.listJoin(far(c.weaponRoom)) + ')' : ''}.`;
    }
    return { ok: false, kind, ids: coreIds, lines, text, speakers };
  };

  // The murderer's invented stretch next to the truth.
  AL.lieTable = c => {
    const rows = [];
    for (let t = c.lie.a; t <= c.lie.b; t++) {
      const said = c.lie.walk[t - c.lie.a], was = c.sim.track[c.murderer][t];
      rows.push({ t, said: c.manor.rooms[said].name, was: c.manor.rooms[was].name, same: said === was });
    }
    return rows;
  };
})(typeof window !== 'undefined' ? window : globalThis);
