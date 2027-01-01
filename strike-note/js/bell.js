/* Strike Note: a bell as a shape, its partials, and how cutting metal moves them.
 *
 * A design is a list of points [radius, height, wall thickness] along the
 * outside, from lip to crown, in units of the mouth diameter. `cut` is metal
 * removed from the inside at each mesh station (same units), as on a tuning lathe.
 */
(function (root) {
  'use strict';
  const SN = root.SN = root.SN || {};
  const F = SN.fem;
  const NE = 26, NS = NE * 2 + 1;                  // elements and stations along the profile

  // Founders' names. k counts modes of the same m from the lowest up.
  const NAMED = [
    { id: 'hum', name: 'Hum', m: 2, k: 0, ratio: 0.5 },
    { id: 'prime', name: 'Prime', m: 2, k: 1, ratio: 1 },
    { id: 'tierce', name: 'Tierce', m: 3, k: 0, ratio: 1.2 },
    { id: 'quint', name: 'Quint', m: 3, k: 1, ratio: 1.5 },
    { id: 'nominal', name: 'Nominal', m: 4, k: 0, ratio: 2 },
    { id: 'deciem', name: 'Tenth', m: 4, k: 1, ratio: 2.5 },
    { id: 'superquint', name: 'Superquint', m: 5, k: 0, ratio: 3 },
    { id: 'octave', name: 'Octave nominal', m: 6, k: 0, ratio: 4 },
  ];
  const nameOf = (m, k) => NAMED.find(p => p.m === m && p.k === k);
  const MAIN = ['hum', 'prime', 'tierce', 'quint', 'nominal'];
  const TARGETS = {
    minor: { label: 'a minor third', r: { hum: 0.5, prime: 1, tierce: 1.2, quint: 1.5, nominal: 2 } },
    major: { label: 'a major third', r: { hum: 0.5, prime: 1, tierce: 1.25, quint: 1.5, nominal: 2 } },
    old: { label: 'old-style ratios', r: { hum: 0.53, prime: 0.94, tierce: 1.2, quint: 1.5, nominal: 2 } },
  };
  const cents = (a, b) => 1200 * Math.log2(a / b);

  // Catmull-Rom through [r, z, t], resampled so stations crowd together near the soundbow.
  function sample(pts) {
    const n = pts.length, dense = [], per = 14;
    const get = i => i < 0 ? pts[0].map((v, d) => 2 * v - pts[1][d]) : i >= n ? pts[n - 1].map((v, d) => 2 * v - pts[n - 2][d]) : pts[i];
    for (let i = 0; i < n - 1; i++) {
      const P = [get(i - 1), get(i), get(i + 1), get(i + 2)];
      const d = (a, b) => Math.max(1e-6, Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1])));   // centripetal
      const t0 = 0, t1 = t0 + d(P[0], P[1]), t2 = t1 + d(P[1], P[2]), t3 = t2 + d(P[2], P[3]);
      for (let s = 0; s < per + (i === n - 2 ? 1 : 0); s++) {
        const t = t1 + (t2 - t1) * s / per, q = [0, 0, 0];
        for (let c = 0; c < 3; c++) {
          const mix = (a, b, ta, tb) => (a * (tb - t) + b * (t - ta)) / (tb - ta);
          const A1 = mix(P[0][c], P[1][c], t0, t1), A2 = mix(P[1][c], P[2][c], t1, t2), A3 = mix(P[2][c], P[3][c], t2, t3);
          q[c] = mix(mix(A1, A2, t0, t2), mix(A2, A3, t1, t3), t1, t2);
        }
        dense.push(q);
      }
    }
    const S = [0];
    for (let i = 1; i < dense.length; i++) S.push(S[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
    const len = S[S.length - 1], out = [];
    let j = 0;
    for (let s = 0; s < NS; s++) {
      const x = s / (NS - 1), at = len * (0.55 * x + 0.45 * x * x * (1.6 - 0.6 * x));     // finer at the lip
      while (j < S.length - 2 && S[j + 1] < at) j++;
      const f = (at - S[j]) / (S[j + 1] - S[j]);
      const q = dense[j].map((v, c) => v + (dense[j + 1][c] - v) * f);
      q.s = at / len; out.push(q);
    }
    return out;
  }

  /** Full geometry of a design at diameter 1. */
  function shapeOf(pts, cut) {
    const st = sample(pts), oR = [], oZ = [], nR = [], nZ = [], t = [], s = [];
    for (let i = 0; i < NS; i++) {
      const a = st[Math.max(0, i - 1)], b = st[Math.min(NS - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      oR.push(st[i][0]); oZ.push(st[i][1]);
      nR.push(-dz / l); nZ.push(dx / l);            // points into the bell
      t.push(Math.max(0.006, st[i][2])); s.push(st[i].s);
    }
    const iR = [], iZ = [], tt = [];
    for (let i = 0; i < NS; i++) {
      const th = Math.max(0.006, t[i] - (cut ? cut[i] : 0));
      tt.push(th);
      iR.push(oR[i] + nR[i] * th); iZ.push(oZ[i] + nZ[i] * th);
    }
    return { oR, oZ, nR, nZ, t0: t, t: tt, iR, iZ, s };
  }

  const NQ = { 2: 3, 3: 3, 4: 3, 5: 2, 6: 2, 7: 1, 8: 1, 9: 1 };

  /**
   * Partials at diameter 1 m. Frequency goes as 1/diameter exactly, so every
   * other size is a division.
   */
  function solve(pts, cut, opt) {
    opt = opt || {};
    const g = shapeOf(pts, cut);
    const M = F.mesh(g.iR, g.iZ, g.oR, g.oZ);
    if (!F.valid(M)) return null;
    const parts = [], basis = {};
    for (const m of opt.only || [2, 3, 4, 5, 6, 7, 8, 9]) {
      const r = F.modes(M, m, NQ[m], { clamp: true, start: opt.warm && opt.warm.basis[m], tol: opt.tol || 1e-8 });
      if (!r) return null;
      basis[m] = r.basis;
      for (const q of r) {
        const nm = nameOf(m, q.k);
        q.id = nm ? nm.id : 'm' + m + 'k' + q.k;
        q.name = nm ? nm.name : 2 * m + ' lines, ' + ['lowest', '2nd', '3rd'][q.k];
        parts.push(q);
      }
    }
    parts.sort((a, b) => a.f - b.f);
    const by = {}; for (const p of parts) by[p.id] = p;
    return { g, M, parts, by, basis, mass: F.mass(M) };
  }

  /** Cents of each main partial from its target, taking the nominal (or a fixed pitch) as reference. */
  function errors(sol, target, nominalHz) {
    const ref = (nominalHz || sol.by.nominal.f) / 2, e = {};
    for (const id of MAIN) e[id] = cents(sol.by[id].f, ref * target[id]);
    return e;
  }

  /**
   * Tuning curves: cents per unit of thickness removed from the inside at each
   * station. First-order perturbation, d(lambda) = x'(dK - lambda dM)x, needs
   * only the two elements touching the station.
   */
  function sensitivity(sol, ids) {
    const { g, M } = sol, h = 2e-4, out = {};
    for (const id of ids) out[id] = new Float64Array(NS);
    const setT = (s, th) => {
      const [a, b, c] = M.nodeOf[s];
      M.R[a] = g.oR[s] + g.nR[s] * th; M.Z[a] = g.oZ[s] + g.nZ[s] * th;
      if (b >= 0) { M.R[b] = g.oR[s] + g.nR[s] * th / 2; M.Z[b] = g.oZ[s] + g.nZ[s] * th / 2; }
    };
    for (let s = 0; s < NS; s++) {
      const els = s % 2 ? [(s - 1) / 2] : [s / 2 - 1, s / 2].filter(e => e >= 0 && e < NE);
      const val = {};
      for (const sg of [1, -1]) {
        setT(s, g.t[s] - sg * h);
        for (const id of ids) { let v = 0; for (const e of els) v += F.elementTerm(M, e, sol.by[id]); val[id + sg] = v; }
      }
      setT(s, g.t[s]);
      for (const id of ids) out[id][s] = (val[id + 1] - val[id + -1]) / (2 * h) / (2 * sol.by[id].lambda) * 1200 / Math.LN2;
    }
    return out;
  }

  // Smooth bump used as the lathe tool: centred on station param s0.
  function toolShape(g, s0, width) {
    const w = new Float64Array(NS);
    for (let i = 0; i < NS; i++) { const x = (g.s[i] - s0) / width; w[i] = Math.abs(x) < 1 ? (1 + Math.cos(Math.PI * x)) / 2 : 0; }
    return w;
  }

  function solveSPD(A, b) {
    const n = b.length, L = A.map(r => r.slice()), x = b.slice();
    for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
      let s = L[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      L[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-18)) : s / L[j][j];
    }
    for (let i = 0; i < n; i++) { for (let k = 0; k < i; k++) x[i] -= L[i][k] * x[k]; x[i] /= L[i][i]; }
    for (let i = n - 1; i >= 0; i--) { for (let k = i + 1; k < n; k++) x[i] -= L[k][i] * x[k]; x[i] /= L[i][i]; }
    return x;
  }

  /**
   * One Gauss-Newton step of tuning by lathe. Finds the smallest smooth cut that
   * brings the partials to target; with `removeOnly`, metal is never put back
   * (projected iteration on bounds).
   */
  function tuneStep(sol, cut, target, opt) {
    opt = opt || {};
    const ids = opt.ids || MAIN, K = 13, bases = [];
    for (let c = 0; c < K; c++) bases.push(toolShape(sol.g, c / (K - 1) * 0.94, 0.14));
    const S = sensitivity(sol, ids), e = errors(sol, target, opt.nominal);
    const D = S.nominal;
    const rows = [], rhs = [];
    for (const id of ids) {
      // With a free pitch only the ratios to the nominal matter.
      if (id === 'nominal' && !opt.nominal) continue;
      const w = opt.nominal || !D ? S[id] : S[id].map((v, i) => v - D[i]);
      rows.push(bases.map(b => { let q = 0; for (let i = 0; i < NS; i++) q += b[i] * w[i]; return q; }));
      rhs.push(-Math.max(-(opt.step || 60), Math.min(opt.step || 60, e[id])));
    }
    const ridge = opt.ridge || 1.5e6;                 // cents^2 per (unit thickness)^2
    let active = new Array(K).fill(true), x = new Array(K).fill(0);
    for (let round = 0; round < K; round++) {
      const ix = active.map((a, i) => a ? i : -1).filter(i => i >= 0);
      if (!ix.length) break;
      const A = ix.map(i => ix.map(j => rows.reduce((s, r) => s + r[i] * r[j], 0) + (i === j ? ridge : 0)));
      const sol1 = solveSPD(A, ix.map(i => rows.reduce((s, r, q) => s + r[i] * rhs[q], 0)));
      x.fill(0); ix.forEach((i, q) => { x[i] = sol1[q]; });
      if (!opt.removeOnly) break;
      const bad = ix.filter(i => x[i] < -1e-7);
      if (!bad.length) break;
      let wi = bad[0]; for (const i of bad) if (x[i] < x[wi]) wi = i;
      active[wi] = false; x[wi] = 0;
    }
    const next = Float64Array.from(cut);
    for (let i = 0; i < NS; i++) {
      let d = 0; for (let c = 0; c < K; c++) d += x[c] * bases[c][i];
      if (opt.removeOnly) d = Math.max(0, d);
      d *= opt.fraction || 1;
      next[i] = Math.min(sol.g.t0[i] - 0.008, next[i] + d);
    }
    return next;
  }

  const rms = e => Math.sqrt(MAIN.reduce((s, id) => s + e[id] * e[id], 0) / MAIN.length);

  function autoTune(pts, cut, target, opt) {
    opt = Object.assign({ iters: 14, stop: 0.05 }, opt);
    cut = Float64Array.from(cut || new Float64Array(NS));
    let sol = solve(pts, cut, { only: [2, 3, 4] }), best = { cut, e: errors(sol, target, opt.nominal) };
    best.rms = rms(best.e);
    for (let it = 0; it < opt.iters && best.rms > opt.stop; it++) {
      const next = tuneStep(sol, cut, target, opt);
      const s2 = solve(pts, next, { only: [2, 3, 4], warm: sol });
      if (!s2) break;
      cut = next; sol = s2;
      const e = errors(sol, target, opt.nominal), r = rms(e);
      if (r < best.rms) best = { cut, e, rms: r };
    }
    return best;
  }

  /** A rough casting: a finished bell plus smooth extra metal inside, so a perfect answer always exists. */
  function rough(pts, seed, level) {
    const rnd = SN.rng(seed), g = shapeOf(pts, null), cut = new Float64Array(NS);
    for (let c = 0; c < 13; c++) {
      const h = (0.0008 + rnd() ** 2 * 0.0052) * (0.6 + level * 0.06), t = toolShape(g, c / 12 * 0.94, 0.14);
      for (let i = 0; i < NS; i++) cut[i] -= h * t[i];
    }
    return cut;
  }

  /** Small deterministic random generator (mulberry32). */
  SN.rng = function (a) {
    a >>>= 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  };

  // ---- Pitch names
  const NOTE = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  function note(f) {
    const n = 69 + 12 * Math.log2(f / 440), r = Math.round(n);
    return { name: NOTE[((r % 12) + 12) % 12] + (Math.floor(r / 12) - 1), cents: Math.round((n - r) * 100), midi: n };
  }

  // Filled in by presets.js.
  const PRESETS = {};

  SN.bell = { NS, NE, NAMED, MAIN, TARGETS, PRESETS, cents, sample, shapeOf, solve, errors, sensitivity, toolShape, tuneStep, autoTune, rough, solveSPD, rms, note, nameOf };
})(typeof globalThis !== 'undefined' ? globalThis : this);
