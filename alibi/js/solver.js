// Alibi: the reasoning engine.
//
// Every statement a person makes becomes a constraint on where people were: "I was in the Library at 21:10 with
// Mrs Pell and nobody else" pins the speaker and Mrs Pell to the Library and keeps everybody else out of it.
// Apart from these one-person, one-moment constraints, the only thing tying the evening together is that nobody
// moves more than one room per ten minutes. So each person's possible whereabouts form a chain, and a forward
// pass followed by a backward pass over each chain is exact: if no domain is empty, a consistent evening exists.
//
// To test "suppose X did it", drop X's statements, believe everyone else, add the facts of the crime (the
// killer was alone with the victim in the room where the body lay, and had been alone with the weapon in its room
// before that), and see whether any evening survives.
'use strict';
(function (G) {
  const AL = G.AL;

  class Solver {
    constructor(world) {
      // world: { manor, N, victim, tEnd, deathWindow:[a,b], weaponRoom, bodyRoom, discoverer }
      this.w = world;
      const n = world.manor.rooms.length;
      this.n = n;
      this.full = (1 << n) - 1;
      // Expansion table: rooms reachable in one step from any room of the mask.
      const nb = world.manor.nbMask;
      const tab = new Int32Array(1 << n);
      for (let m = 1; m < (1 << n); m++) { const lo = m & -m; const r = 31 - Math.clz32(lo); tab[m] = tab[m ^ lo] | nb[r]; }
      this.expand = tab;
      this.T = world.tEnd + 1;
      this.buf = new Int32Array(world.N * this.T);
    }

    // Base unary masks from statements (array). Returns Int32Array of N*T masks, or null if a mask is empty.
    unary(statements, exclude) {
      const { N } = this.w, T = this.T;
      const D = new Int32Array(N * T).fill(this.full);
      const dbit = 1 << this.w.manor.dining;
      for (let p = 0; p < N; p++) for (let t = 0; t < Math.min(AL.DINNER_END, T); t++) D[p * T + t] = dbit;
      for (const s of statements) {
        if (s.sp === exclude) continue;
        if (s.t >= T) continue;
        const b = 1 << s.room;
        if (s.kind === 'at') {
          D[s.sp * T + s.t] &= b;
          for (const q of s.with) D[q * T + s.t] &= b;
          if (!s.open) for (let q = 0; q < N; q++) if (q !== s.sp && !s.with.includes(q)) D[q * T + s.t] &= ~b;
        } else if (s.kind === 'saw') {
          D[s.sp * T + s.t] &= b;
          D[s.q * T + s.t] &= b;
        } else if (s.kind === 'notsaw') {
          // "I was in the Library and did not see Mrs Pell": a weaker form of an exact list.
          D[s.sp * T + s.t] &= b;
          D[s.q * T + s.t] &= ~b;
        }
      }
      return D;
    }

    // Arc consistency along each person's chain, in place. Returns false if something is impossible.
    propagate(D) {
      const { N } = this.w, T = this.T, ex = this.expand;
      for (let p = 0; p < N; p++) {
        const o = p * T;
        for (let t = 1; t < T; t++) { D[o + t] &= ex[D[o + t - 1]]; if (!D[o + t]) return false; }
        for (let t = T - 2; t >= 0; t--) { D[o + t] &= ex[D[o + t + 1]]; if (!D[o + t]) return false; }
        if (!D[o]) return false;
      }
      return true;
    }

    // Window in which the weapon can have been taken, given weapon sightings not made by `exclude`.
    pickupWindow(statements, exclude) {
      let lo = AL.DINNER_END, hi = this.T - 1;
      for (const s of statements) {
        if (s.kind !== 'weapon' || s.sp === exclude) continue;
        if (s.present) lo = Math.max(lo, s.t + 1); else hi = Math.min(hi, s.t);
      }
      return [lo, hi];
    }

    // Is "H did it" consistent with all statements but H's? Returns { ok, kind, td, tp, D } with an example evening.
    hypothesis(statements, H, opts = {}) {
      const w = this.w, T = this.T, N = w.N, V = w.victim, X = w.bodyRoom, Wr = w.weaponRoom;
      const base = this.unary(statements, H);
      // The facts of the crime known to everyone: the body was found in X at the end by the discoverer.
      base[V * T + (T - 1)] &= 1 << X;
      const B = base.slice();
      if (!this.propagate(B)) return { ok: false, kind: 'contradiction' };
      if (H === V) return { ok: false, kind: 'victim' };
      const [plo, phi] = this.pickupWindow(statements, H);
      const [dlo, dhi] = w.deathWindow;
      let alibiOnly = true;
      const xb = 1 << X, wb = 1 << Wr;
      const D = this.buf;
      for (let td = Math.max(dlo, AL.DINNER_END); td <= Math.min(dhi, T - 2); td++) {
        // Can H be alone with the victim in X at td, with the body undisturbed until the discovery?
        D.set(B);
        D[H * T + td] &= xb;
        for (let t = td; t < T; t++) D[V * T + t] &= xb;
        for (let q = 0; q < N; q++) if (q !== H && q !== V) for (let t = td; t < T - 1; t++) D[q * T + t] &= ~xb;
        for (let q = 0; q < N; q++) if (q !== H && q !== V && !w.finders.includes(q)) D[q * T + T - 1] &= ~xb;
        if (!this.propagate(D)) continue;
        alibiOnly = false;
        const D1 = D.slice();
        for (let tp = Math.max(plo, AL.DINNER_END); tp <= Math.min(phi, td - 1); tp++) {
          D.set(D1);
          D[H * T + tp] &= wb;
          for (let q = 0; q < N; q++) if (q !== H) D[q * T + tp] &= ~wb;
          if (this.propagate(D)) return { ok: true, td, tp, D: opts.keep ? D.slice() : null };
        }
      }
      return { ok: false, kind: alibiOnly ? 'alibi' : 'weapon' };
    }

    // Everyone who could have done it.
    suspects(statements, ids) {
      return ids.filter(h => this.hypothesis(statements, h).ok);
    }

    // A minimal set of statements that still rules H out (deletion-based). Physical facts are always kept.
    core(statements, H) {
      let cur = statements.filter(s => s.sp !== H);
      if (this.hypothesis(cur, H).ok) return null;
      // Quick shrink: try dropping halves first, then single statements.
      let chunk = Math.max(1, cur.length >> 1);
      while (chunk >= 1) {
        for (let i = 0; i < cur.length;) {
          const trial = cur.slice(0, i).concat(cur.slice(i + chunk));
          if (!this.hypothesis(trial, H).ok) cur = trial; else i += chunk;
        }
        if (chunk === 1) break;
        chunk >>= 1;
      }
      return cur;
    }

    // Where could a person have been, given statements (no hypothesis): for the notebook's "possible" shading.
    possible(statements) {
      const D = this.unary(statements, -1);
      D[this.w.victim * this.T + this.T - 1] &= 1 << this.w.bodyRoom;
      return this.propagate(D) ? D : null;
    }
  }

  // Why is this set of statements impossible on its own? Find the person and moment where it breaks.
  // Returns { p, t } for a direct clash, or { p, t0, t1, r0, r1 } for an impossible journey.
  Solver.prototype.diagnose = function (statements, exclude) {
    const T = this.T, N = this.w.N;
    const D = this.unary(statements, exclude);
    D[this.w.victim * T + T - 1] &= 1 << this.w.bodyRoom;
    for (let p = 0; p < N; p++) for (let t = 0; t < T; t++) if (!D[p * T + t]) return { type: 'clash', p, t };
    for (let p = 0; p < N; p++) {
      const o = p * T;
      // Find the earliest pair of pinned moments that cannot be joined.
      const pins = [];
      for (let t = 0; t < T; t++) if (AL.popcount(D[o + t]) >= 1 && D[o + t] !== this.full) pins.push(t);
      for (let i = 0; i < pins.length; i++) for (let j = i + 1; j < pins.length; j++) {
        const t0 = pins[i], t1 = pins[j];
        let m = D[o + t0];
        for (let t = t0 + 1; t <= t1; t++) { m = this.expand[m] & D[o + t]; if (!m) return { type: 'journey', p, t0, t1, r0: D[o + t0], r1: D[o + t1] }; }
      }
    }
    return null;
  };

  AL.Solver = Solver;
})(typeof window !== 'undefined' ? window : globalThis);
