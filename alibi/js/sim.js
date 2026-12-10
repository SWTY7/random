// Alibi: the evening itself. Everybody dines together, then drifts round the house in ten-minute steps,
// one room per step. The murderer fetches a weapon when nobody is watching, keeps an appointment the
// victim was tricked into, and walks away. The first innocent person to open that door ends the evening.
'use strict';
(function (G) {
  const AL = G.AL;

  function chooseGoal(st, rng, i, t, forbid) {
    const { manor, cast, pos } = st;
    const p = cast.people[i];
    const n = manor.rooms.length;
    const lateness = t / AL.TICKS;
    const w = new Array(n).fill(0);
    for (let r = 0; r < n; r++) {
      if (forbid && forbid.has(r)) continue;
      const room = manor.rooms[r];
      let x = 0.25 * p.temper.wander;
      if (p.favs.includes(r)) x += 2.2;
      if (room.kind === 'garden') x *= 0.35 * (1 - lateness);
      if (r === manor.dining) x *= 0.3;
      if (r === manor.kitchen) x *= 0.4;
      if (r === manor.hall) x += 0.4 * p.temper.social;
      // Company: rooms with people one likes are attractive, rooms with people one dislikes less so.
      for (let j = 0; j < pos.length; j++) if (j !== i && st.alive[j] && pos[j] === r) x += 0.6 * p.temper.social * cast.aff[i][j];
      const d = manor.dist[pos[i]][r];
      x *= Math.pow(0.72, d / p.temper.roam);
      w[r] = Math.max(0, x);
    }
    const rooms = AL.range(0, n - 1).filter(r => w[r] > 0);
    return rooms.length ? rng.weighted(rooms, r => w[r]) : pos[i];
  }

  // plan: { victim, murderer, meetRoom, meetTime, weaponRoom }
  function simulate(manor, cast, plan, seed) {
    const rng = new AL.RNG(seed);
    const N = cast.people.length, T = AL.TICKS;
    const { victim: V, murderer: M, meetRoom: X, meetTime: TM, weaponRoom: W } = plan;
    const st = { manor, cast, pos: new Array(N).fill(manor.dining), alive: new Array(N).fill(true) };
    const goal = new Array(N).fill(manor.dining), linger = new Array(N).fill(0);
    const track = cast.people.map(() => []);
    const ev = { tPickup: -1, tDeath: -1, tDisc: -1, discoverer: -1, abort: null, secretKeeper: -1, secret: null, log: [] };
    let mPhase = 'dine';        // dine -> fetch -> wait -> kill -> leave -> mingle
    let mCool = 0;
    const noReturn = new Set([X]);
    let searcher = -1;

    for (let t = 0; t < T; t++) {
      if (t < AL.DINNER_END) {
        for (let i = 0; i < N; i++) st.pos[i] = manor.dining;
      } else {
        const prev = st.pos.slice();
        for (let i = 0; i < N; i++) {
          if (!st.alive[i]) continue;
          if (i === M) {
            if (mPhase === 'dine') mPhase = 'fetch';
            if (mPhase === 'fetch') {
              // Go for the weapon. If someone is in the room, back off for a while and try again.
              if (mCool > 0) { mCool--; st.pos[i] = prev[i]; continue; }
              if (prev[i] === W) { st.pos[i] = rng.pick(manor.adj[W]); mCool = rng.range(1, 2); continue; }
              st.pos[i] = AL.stepToward(manor, rng, prev[i], W);
              continue;
            }
            if (mPhase === 'wait') {
              // Weapon in hand: get out of its room, loiter somewhere quiet near the meeting room, then go there on time.
              const d = manor.dist[prev[i]][X];
              if (prev[i] === X) { st.pos[i] = X; continue; }
              if (t + d >= TM || t + d >= TM - 1 && rng.chance(0.5)) { st.pos[i] = AL.stepToward(manor, rng, prev[i], X); continue; }
              const near = AL.range(0, manor.rooms.length - 1).filter(r => r !== X && r !== W && manor.dist[r][X] <= 2 && manor.nbMask[prev[i]] & (1 << r));
              const crowd = r => prev.filter((q, j) => j !== i && st.alive[j] && q === r).length;
              st.pos[i] = near.length ? rng.weighted(near, r => (r === prev[i] ? 2 : 1) * Math.pow(0.15, crowd(r))) : AL.stepToward(manor, rng, prev[i], X);
              continue;
            }
            if (mPhase === 'leave') {
              const out = manor.adj[X].filter(r => r !== X);
              // Leave by the door with nobody on the other side, if there is one.
              const empty = out.filter(r => !prev.some((q, j) => j !== i && st.alive[j] && q === r));
              st.pos[i] = rng.pick(empty.length ? empty : out);
              mPhase = 'mingle'; goal[i] = st.pos[i]; linger[i] = rng.range(1, 3);
              continue;
            }
          }
          if (i === V && t <= TM + 4) {
            // The victim keeps the appointment: drifts as usual until it is time to walk there.
            const d = manor.dist[prev[i]][X];
            if (t + d >= TM || prev[i] === X && t >= TM - 1) { st.pos[i] = AL.stepToward(manor, rng, prev[i], X); continue; }
          }
          if (i === searcher) { st.pos[i] = AL.stepToward(manor, rng, prev[i], X); continue; }
          // Ordinary drifting.
          if (prev[i] === goal[i]) {
            if (linger[i] > 0) { linger[i]--; st.pos[i] = prev[i]; continue; }
            const forbid = i === M ? noReturn : (i === V ? null : null);
            goal[i] = chooseGoal(st, rng, i, t, forbid);
            linger[i] = rng.range(...cast.people[i].temper.linger);
          }
          st.pos[i] = AL.stepToward(manor, rng, prev[i], goal[i]);
          if (i === M && st.pos[i] === X) st.pos[i] = prev[i];
        }
        if (ev.tDeath >= 0) st.pos[V] = X;
      }
      // Events at this tick, after everybody has moved.
      const here = r => AL.range(0, N - 1).filter(j => st.alive[j] && st.pos[j] === r || (j === V && !st.alive[j] && r === X));
      if (mPhase === 'fetch' && st.pos[M] === W) {
        if (here(W).length === 1) { ev.tPickup = t; mPhase = 'wait'; ev.log.push([t, 'pickup']); }
        else if (t > TM) { ev.abort = 'never alone with the weapon'; }
      }
      if (mPhase === 'wait' && st.pos[M] === X && st.pos[V] === X && st.alive[V]) {
        const h = here(X);
        if (h.length === 2) { ev.tDeath = t; st.alive[V] = false; mPhase = 'leave'; ev.log.push([t, 'death']); }
      }
      if (mPhase === 'wait' && t > TM + 4) ev.abort = 'the victim never came, or never came alone';
      if (ev.tDeath >= 0 && t > ev.tDeath) {
        const finders = AL.range(0, N - 1).filter(j => j !== V && j !== M && st.pos[j] === X);
        if (finders.length) { ev.tDisc = t; ev.discoverer = finders[0]; ev.finders = finders; }
        if (st.pos[M] === X) ev.abort = 'murderer returned';
        if (t === ev.tDeath + 5 && ev.tDisc < 0) {
          // Somebody goes looking for the victim.
          const cands = AL.range(0, N - 1).filter(j => j !== V && j !== M).sort((a, b) => manor.dist[st.pos[a]][X] - manor.dist[st.pos[b]][X]);
          searcher = cands[rng.int(Math.min(3, cands.length))];
        }
      }
      for (let i = 0; i < N; i++) track[i][t] = st.pos[i];
      if (ev.abort || ev.tDisc >= 0) break;
    }
    if (!ev.abort && ev.tDeath < 0) ev.abort = 'nothing happened';
    if (!ev.abort && ev.tDisc < 0) ev.abort = 'the body was never found';
    ev.searcher = searcher;
    return { track, ...ev, end: ev.tDisc };
  }

  AL.simulate = simulate;
})(typeof window !== 'undefined' ? window : globalThis);
