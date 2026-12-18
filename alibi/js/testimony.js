// Alibi: what people say. Innocent guests tell the truth about where they were and whom they saw, though one of
// them may refuse to account for a stretch of the evening. The murderer tells the truth too, except for a
// stretch around the crime, which they replace with an invented walk through the house that avoids the weapon
// and the body. Whether that invention collides with somebody else's truth is what makes a case solvable.
'use strict';
(function (G) {
  const AL = G.AL;

  // The true account of one person at one tick.
  function trueAt(c, p, t, rng) {
    const { track } = c.sim;
    const room = track[p][t];
    const open = c.manor.rooms[room].kind === 'garden';
    const withs = [];
    for (let q = 0; q < track.length; q++) {
      if (q === p || track[q][t] !== room) continue;
      if (q === c.victim && t > c.sim.tDeath && t !== c.sim.tDisc) continue;
      if (open && !rng.chance(0.6)) continue;      // the garden is dark; you do not see everyone in it
      withs.push(q);
    }
    return { kind: 'at', sp: p, t, room, with: withs, open };
  }

  // Sample a walk of length (b - a + 1) that starts next to `from` (or anywhere if from < 0), ends next to `to`
  // (or anywhere if to < 0), never enters a forbidden room, and prefers to stay put.
  function sampleWalk(manor, rng, from, to, len, forbid, pen) {
    pen = pen || (() => 1);
    const n = manor.rooms.length;
    const ok = r => !forbid.has(r);
    // back[k][r] = weighted number of ways to finish from room r at step k.
    const back = [];
    for (let k = len - 1; k >= 0; k--) {
      const row = new Float64Array(n);
      for (let r = 0; r < n; r++) {
        if (!ok(r)) continue;
        if (k === len - 1) { row[r] = (to < 0 || manor.nbMask[to] & (1 << r) ? 1 : 0) * pen(k, r); continue; }
        const nx = back[0];
        let s = nx[r] * 3;
        for (const v of manor.adj[r]) s += nx[v];
        row[r] = s * pen(k, r);
      }
      back.unshift(row);
    }
    const walk = [];
    let cands = AL.range(0, n - 1).filter(r => ok(r) && (from < 0 || manor.nbMask[from] & (1 << r)));
    let prev = from;
    for (let k = 0; k < len; k++) {
      const row = back[k];
      const choices = k === 0 ? cands : [prev, ...manor.adj[prev]];
      const w = r => row[r] * (r === prev ? 3 : 1);
      if (!choices.some(r => w(r) > 0)) return null;
      const r = rng.weighted(choices, w);
      walk.push(r); prev = r;
    }
    return walk;
  }

  // Build every statement in the case. `lie` = { a, b, walk, claimFirst } describes the murderer's invention.
  function buildStatements(c, rng, lie) {
    const S = [];
    const { sim } = c;
    const N = sim.track.length;
    const tEnd = sim.tDisc;
    for (let p = 0; p < N; p++) {
      if (p === c.victim) continue;
      for (let t = AL.DINNER_END; t <= tEnd; t++) {
        if (p === c.secret.who && t >= c.secret.a && t <= c.secret.b) { S.push({ kind: 'refuse', sp: p, t }); continue; }
        if (p === c.murderer && t >= lie.a && t <= lie.b) {
          const room = lie.walk[t - lie.a];
          const withs = t === lie.a && lie.claim >= 0 ? [lie.claim] : [];
          S.push({ kind: 'at', sp: p, t, room, with: withs, open: c.manor.rooms[room].kind === 'garden', lie: true });
          continue;
        }
        S.push(trueAt(c, p, t, rng));
      }
      // Weapon sightings: you notice whether the thing is in its place most of the times you pass.
      if (p !== c.murderer) {
        for (let t = AL.DINNER_END; t <= tEnd; t++) {
          if (sim.track[p][t] !== c.weaponRoom) continue;
          if (p === c.secret.who && t >= c.secret.a && t <= c.secret.b) continue;
          if (rng.chance(0.8)) S.push({ kind: 'weapon', sp: p, t, room: c.weaponRoom, present: t < sim.tPickup });
        }
      }
    }
    S.forEach((s, i) => s.id = i);
    return S;
  }

  // Candidate lies for the murderer.
  function makeLie(c, rng, opts = {}) {
    const { sim, manor } = c;
    const M = c.murderer, tr = sim.track[M];
    const a = Math.max(AL.DINNER_END, sim.tPickup - rng.int(3));
    const b = Math.min(sim.tDisc, sim.tDeath + 1 + rng.int(2));
    const from = a - 1 >= 0 ? tr[a - 1] : -1;
    const to = b + 1 <= sim.tDisc ? tr[b + 1] : -1;
    const forbid = new Set([c.weaponRoom, c.bodyRoom]);
    // A careful liar claims rooms that were quiet at the time. How careful depends on `care` (0 reckless, 1 careful).
    const care = opts.care == null ? 0.5 : opts.care;
    // A careful liar also tells the truth about any moment when somebody else saw them.
    const seenAt = k => sim.track.some((tq, q) => q !== M && q !== c.victim && tq[a + k] === tr[a + k]);
    const keepTrue = rng.next() < care;
    const pen = (k, r) => {
      if (keepTrue && seenAt(k) && tr[a + k] !== c.weaponRoom && tr[a + k] !== c.bodyRoom) return r === tr[a + k] ? 1 : 0;
      let occ = 0;
      for (let q = 0; q < sim.track.length; q++) if (q !== M && q !== c.victim && sim.track[q][a + k] === r) occ++;
      return Math.pow(1 - 0.9 * care, occ);
    };
    const walk = sampleWalk(manor, rng, from, to, b - a + 1, forbid, pen);
    if (!walk) return null;
    // Sometimes the murderer names a companion: someone they really were with just before the lie began.
    let claim = -1;
    if (a > AL.DINNER_END && walk[0] === tr[a - 1] && rng.chance(0.45)) {
      const comp = AL.range(0, sim.track.length - 1).filter(q => q !== M && q !== c.victim && sim.track[q][a - 1] === tr[a - 1]);
      if (comp.length) claim = rng.pick(comp);
    }
    return { a, b, walk, claim };
  }

  // ---- Questions ---------------------------------------------------------------------------------------------
  // Each question reveals some statements (as constraint objects) and produces a spoken answer.
  const Q = {};

  Q.account = (c, p, s) => {
    const ticks = AL.range(s, Math.min(s + 2, c.sim.tDisc));
    const st = c.statements.filter(x => x.sp === p && ticks.includes(x.t) && (x.kind === 'at' || x.kind === 'refuse'));
    return { reveal: st, text: proseAccount(c, p, st) };
  };
  Q.seen = (c, p, q) => {
    const st = c.statements.filter(x => x.sp === p && x.kind === 'at' && x.with.includes(q))
      .map(x => ({ kind: 'saw', sp: p, t: x.t, room: x.room, q, lie: x.lie, src: x.id }));
    return { reveal: st, text: proseSeen(c, p, q, st) };
  };
  Q.weapon = (c, p) => {
    const st = c.statements.filter(x => x.sp === p && x.kind === 'weapon');
    return { reveal: st, text: proseWeapon(c, p, st) };
  };

  // ---- Prose -------------------------------------------------------------------------------------------------
  const nm = (c, q) => q === c.victim ? c.people[q].name : c.people[q].name;
  const roomName = (c, r) => `the ${c.manor.rooms[r].name}`;

  function company(c, st, p) {
    const names = st.with.map(q => q === c.victim && st.t >= c.sim.tDeath && st.t === c.sim.tDisc ? `${nm(c, q)}'s body` : nm(c, q));
    if (!names.length) return st.open ? 'I didn\'t see anyone, though it was dark' : 'I was alone';
    if (st.open) return `I saw ${AL.listJoin(names)}, though it was dark and there may have been others`;
    return `with ${AL.listJoin(names)} and nobody else`;
  }

  function proseAccount(c, p, st) {
    if (st.length && st.every(x => x.kind === 'refuse')) return 'That is my own business, Inspector, and it has nothing to do with this.';
    const out = [];
    // Group consecutive moments in the same room into one sentence, noting who came and went.
    let i = 0;
    while (i < st.length) {
      const x = st[i];
      if (x.kind === 'refuse') { out.push(`${AL.cap(AL.spokenTime(x.t))}? I would rather not say.`); i++; continue; }
      if (x.t === c.sim.tDisc && x.room === c.bodyRoom) {
        const others = x.with.filter(q => q !== c.victim).map(q => nm(c, q));
        out.push(`At ${AL.spokenTime(x.t)} I opened the door of ${roomName(c, x.room)} and found ${nm(c, c.victim)}.${others.length ? ' ' + AL.listJoin(others) + (others.length > 1 ? ' were' : ' was') + ' just behind me.' : ''}`);
        i++; continue;
      }
      let j = i;
      while (j + 1 < st.length && st[j + 1].kind === 'at' && st[j + 1].room === x.room && st[j + 1].t === st[j].t + 1 && !(st[j + 1].t === c.sim.tDisc && x.room === c.bodyRoom)) j++;
      const span = i === j ? `At ${AL.spokenTime(x.t)}` : `From ${AL.spokenTime(x.t)} to ${AL.spokenTime(st[j].t)}`;
      let sent = `${span} I was in ${roomName(c, x.room)}`;
      sent += x.with.length || x.open ? `; ${company(c, x, p).replace(/^I was alone$/, 'alone')}` : ', alone';
      // Changes of company inside the run.
      const changes = [];
      for (let k = i + 1; k <= j; k++) {
        const prev = st[k - 1].with, cur = st[k].with;
        const came = cur.filter(q => !prev.includes(q)).map(q => nm(c, q)), went = prev.filter(q => !cur.includes(q)).map(q => nm(c, q));
        if (st[k].open) continue;
        if (came.length) changes.push(`${AL.listJoin(came)} came in at ${AL.spokenTime(st[k].t)}`);
        if (went.length) changes.push(`${AL.listJoin(went)} left before ${AL.spokenTime(st[k].t)}`);
      }
      if (changes.length) sent += `. ${AL.cap(AL.listJoin(changes))}`;
      out.push(sent + '.');
      i = j + 1;
    }
    return out.join(' ');
  }

  function proseSeen(c, p, q, st) {
    const who = nm(c, q);
    if (!st.length) return q === c.victim ? `Not since dinner. I never saw ${who} again.` : `I didn't see ${who} after dinner, not that I recall.`;
    // Group runs of consecutive ticks in the same room.
    const runs = [];
    for (const x of st) {
      const r = runs[runs.length - 1];
      if (r && r.room === x.room && r.t1 === x.t - 1) r.t1 = x.t; else runs.push({ room: x.room, t0: x.t, t1: x.t });
    }
    const parts = runs.map(r => r.t0 === r.t1 ? `in ${roomName(c, r.room)} at ${AL.spokenTime(r.t0)}` : `in ${roomName(c, r.room)} from ${AL.spokenTime(r.t0)} until ${AL.spokenTime(r.t1)}`);
    const tail = q === c.victim ? ' That was the last time.' : '';
    return `I saw ${who} ${AL.listJoin(parts)}.${tail}`;
  }

  function proseWeapon(c, p, st) {
    const wn = c.weapon.name, rn = roomName(c, c.weaponRoom);
    if (!st.length) return `${AL.cap(wn)}? I couldn't tell you. I never noticed it.`;
    const parts = st.map(x => x.present ? `at ${AL.spokenTime(x.t)} it was there ${c.weapon.where}` : `at ${AL.spokenTime(x.t)} it was gone; I remember the empty place`);
    return `I was in ${rn} more than once. ${AL.cap(AL.listJoin(parts, 'and'))}.`.replace('more than once', st.length > 1 ? 'more than once' : 'that evening');
  }

  // A one-line rendering of a single statement, for the casebook and the solution.
  function describe(c, s) {
    const who = nm(c, s.sp), at = AL.clock(s.t), rn = c.manor.rooms[s.room] ? c.manor.rooms[s.room].name : '';
    if (s.kind === 'at') {
      const w = s.with.length ? `with ${AL.listJoin(s.with.map(q => nm(c, q)))}${s.open ? '' : ' and nobody else'}` : s.open ? 'and saw nobody' : 'alone';
      return `${who}: in the ${rn} at ${at}, ${w}`;
    }
    if (s.kind === 'saw') return `${who}: saw ${nm(c, s.q)} in the ${rn} at ${at}`;
    if (s.kind === 'weapon') return `${who}: ${c.weapon.name} ${s.present ? 'still in' : 'gone from'} the ${rn} at ${at}`;
    if (s.kind === 'refuse') return `${who}: refuses to say where they were at ${at}`;
    return '?';
  }

  AL.Testimony = { buildStatements, makeLie, sampleWalk, Q, describe };
})(typeof window !== 'undefined' ? window : globalThis);
