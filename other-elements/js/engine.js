/* Atoms from scratch, in universes with other laws.
 *
 * Every electron feels  V(r) = -Z f(r) + repulsion of the others + exchange,   f(r) = exp(-r/range) / r^p
 * in D space dimensions, with g spin states and repulsion scaled by kappa. Units: hbar = m = e = 1 (Hartree, bohr).
 *
 * On a logarithmic grid x = ln r, writing u(r) = r^((D-1)/2) R(r) = r^(1/2) y(x), the radial equation in any dimension is
 *     y'' = [ nu^2 + 2 r^2 (V - E) ] y,      nu = l + (D-2)/2
 *
 * The whole file is one function with no outside references, so it can be posted to a worker as text (which also works
 * from file://) or required from node.
 */
function OtherElementsEngine() {
  'use strict';

  // ---------- special functions ----------
  const LG = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  function gamma(z) {
    if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
    z -= 1;
    let x = 0.99999999999980993;
    for (let i = 0; i < 8; i++) x += LG[i] / (z + i + 1);
    const t = z + 7.5;
    return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x;
  }
  function gaussLegendre(n) {
    const x = [], w = [];
    for (let i = 0; i < n; i++) {
      let z = Math.cos(Math.PI * (i + 0.75) / (n + 0.5)), dp = 1;
      for (let it = 0; it < 50; it++) {
        let p0 = 1, p1 = 0;
        for (let j = 0; j < n; j++) { const p2 = p1; p1 = p0; p0 = ((2 * j + 1) * z * p1 - j * p2) / (j + 1); }
        dp = n * (z * p0 - p1) / (z * z - 1);
        const dz = p0 / dp;
        z -= dz;
        if (Math.abs(dz) < 1e-15) break;
      }
      x.push(z); w.push(2 / ((1 - z * z) * dp * dp));
    }
    return [x, w];
  }
  const [GX, GW] = gaussLegendre(12);
  /** Integral over [a,b] in panels that double in width away from a, for integrands that misbehave near a. */
  function graded(fn, a, b, first) {
    let s = 0, lo = a, w = first;
    while (lo < b) {
      const hi = Math.min(b, lo + w), c = (hi + lo) / 2, d = (hi - lo) / 2;
      for (let k = 0; k < 12; k++) s += GW[k] * d * fn(c + d * GX[k]);
      lo = hi; w *= 2;
    }
    return s;
  }
  function solveLinear(A, b) {
    const n = b.length;
    A = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]];
      if (Math.abs(A[c][c]) < 1e-300) return null;
      for (let r = 0; r < n; r++) if (r !== c) {
        const f = A[r][c] / A[c][c];
        for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k];
      }
    }
    return A.map((r, i) => r[n] / r[i]);
  }

  /** How many independent angular shapes an orbital with angular momentum l has in D dimensions. */
  function degeneracy(D, l) {
    if (l === 0) return 1;
    if (D === 2) return 2;
    return Math.round((2 * l + D - 2) * gamma(l + D - 2) / (gamma(l + 1) * gamma(D - 1)));
  }

  const LMAX = 5;

  // ---------- a universe ----------
  function Universe(laws) {
    const D = laws.D, g = laws.g, p = laws.p, kappa = laws.kappa, range = laws.range || Infinity;
    const screened = isFinite(range);
    const X0 = p > 1.05 ? -15 : -12.5, X1 = 6.2, h = 0.032, N = Math.round((X1 - X0) / h) + 1;
    const r = new Float64Array(N), r2 = new Float64Array(N), f = new Float64Array(N);
    for (let i = 0; i < N; i++) { r[i] = Math.exp(X0 + i * h); r2[i] = r[i] * r[i]; f[i] = Math.pow(r[i], -p) * (screened ? Math.exp(-r[i] / range) : 1); }
    const SD = 2 * Math.pow(Math.PI, D / 2) / gamma(D / 2);
    const degs = []; for (let l = 0; l <= LMAX + 1; l++) degs.push(degeneracy(D, l));

    // ---- repulsion between two spherical shells: the force law averaged over the angle between them ----
    const angNorm = Math.sqrt(Math.PI) * gamma((D - 1) / 2) / gamma(D / 2);
    function shellAverage(q, big, scale) {           // radii big and big*q (q <= 1), returns average of 1/s^p (times screening)
      const d2 = (1 - q) * (1 - q), eps = Math.max(1 - q, 1e-12);
      return graded(th => {
        const sn = Math.sin(th / 2), s = Math.sqrt(d2 + 4 * q * sn * sn);
        return Math.pow(s, -p) * (scale ? Math.exp(-s * big / scale) : 1) * (D === 2 ? 1 : Math.pow(Math.sin(th), D - 2));
      }, 0, Math.PI, Math.min(1, eps)) / angNorm;
    }
    // Power laws are scale-free, so on a log grid the kernel is r_i^-p G(x_j - x_i): one row serves the whole matrix.
    const G = u => u <= 0 ? shellAverage(Math.exp(u), 1, 0) : Math.exp(-p * u) * shellAverage(Math.exp(-u), 1, 0);
    const row = new Float64Array(2 * N - 1);
    for (let k = -(N - 1); k <= N - 1; k++) row[k + N - 1] = k === 0 ? 0 : h * G(k * h);
    // The kernel has a kink (or a singularity) where the shells coincide. Correct the five nearest weights so that the sum
    // is exact there for smooth densities up to fourth order.
    const corr = (() => {
      const win = u => Math.exp(-Math.pow(u / (9 * h), 4)), U = 27 * h, M = [], A = [];
      for (let k = 0; k <= 4; k++) {
        const fn = u => G(u) * Math.pow(u, k) * win(u), bk = u => G(-u) * Math.pow(-u, k) * win(u);
        let m = graded(fn, 0, U, 1e-9) + graded(bk, 0, U, 1e-9);
        for (let j = -27; j <= 27; j++) if (j) m -= h * G(j * h) * Math.pow(j * h, k) * win(j * h);
        M.push(m / Math.pow(h, k));
        A.push([-2, -1, 0, 1, 2].map(j => (k === 0 ? 1 : Math.pow(j, k)) * win(j * h)));
      }
      return solveLinear(A, M);
    })();
    let matrix = null;
    if (screened && kappa > 0) {
      matrix = [];
      for (let i = 0; i < N; i++) matrix.push(new Float64Array(N));
      for (let i = 0; i < N; i++) for (let j = 0; j <= i; j++) {
        const pre = Math.pow(r[i], -p);
        let v;
        if ((r[i] - r[j]) / range > 40) v = 0;
        else if (i === j) v = 0;
        else if (r[i] / range < 1e-4) v = pre * row[j - i + N - 1];
        else v = h * pre * shellAverage(r[j] / r[i], r[i], range);
        matrix[i][j] = matrix[j][i] = v;
      }
    }
    const rmp = new Float64Array(N); for (let i = 0; i < N; i++) rmp[i] = Math.pow(r[i], -p);
    function hartree(rho, out) {
      let lo = 0, hi = N - 1;
      while (lo < hi && rho[lo] < 1e-18) lo++;
      while (hi > lo && rho[hi] < 1e-18) hi--;
      for (let i = 0; i < N; i++) {
        let s = 0;
        if (matrix) { const m = matrix[i]; for (let j = lo; j <= hi; j++) s += m[j] * rho[j]; }
        else { const o = N - 1 - i; for (let j = lo; j <= hi; j++) s += row[j + o] * rho[j]; s *= rmp[i]; }
        let c = 0;
        for (let m = -2; m <= 2; m++) { const j = i + m; if (j >= 0 && j < N) c += corr[m + 2] * rho[j]; }
        out[i] = kappa * (s + c * rmp[i]);
      }
    }

    // ---- exchange of a uniform gas of one spin state, for this force law in this many dimensions ----
    const omegaD = Math.pow(Math.PI, D / 2) / gamma(D / 2 + 1);
    const kFermi = n => 2 * Math.PI * Math.pow(n / omegaD, 1 / D);
    const lam = 1 + p, nuB = D / 2;
    const weber = gamma(lam) * gamma(nuB + (1 - lam) / 2) / (Math.pow(2, lam) * Math.pow(gamma((1 + lam) / 2), 2) * gamma(nuB + (1 + lam) / 2));
    const holeI = Math.pow(gamma(D / 2 + 1), 2) * Math.pow(2, D) * weber;
    const cx = 0.5 * SD * holeI * Math.pow(2 * Math.PI * Math.pow(omegaD, -1 / D), p - D);     // e_x per electron = -cx n^(p/D)
    let screenTab = null;
    if (screened) {
      // ratio of the screened to the bare exchange as a function of ln(kF * range)
      const hole = [], dx = 0.05, nx = 1600;
      const [tx, tw] = gaussLegendre(64);
      let norm = 0; for (let k = 0; k < 64; k++) norm += tw[k] * Math.pow(1 - tx[k] * tx[k], (D - 1) / 2);
      for (let i = 0; i <= nx; i++) { let s = 0; for (let k = 0; k < 64; k++) s += tw[k] * Math.pow(1 - tx[k] * tx[k], (D - 1) / 2) * Math.cos(i * dx * tx[k]); hole.push(s / norm); }
      const at = x => { const q = Math.min(nx - 1, x / dx), i = Math.floor(q); return hole[i] + (hole[i + 1] - hole[i]) * (q - i); };
      screenTab = [];
      for (let k = 0; k <= 160; k++) {
        const kl = Math.exp(-6 + k * 0.1);
        screenTab.push(graded(x => { const a = at(x); return a * a * Math.pow(x, D - 1 - p) * Math.exp(-x / kl); }, 0, 45, 0.01) / holeI);
      }
    }
    function screenRatio(n) {           // [ratio, d ratio / d ln n]
      const q = (Math.log(kFermi(n) * range) + 6) / 0.1;
      if (q <= 0) { const a = screenTab[0] * Math.exp((D - p) * q * 0.1); return [a, a * (D - p) / D]; }
      if (q >= 159) return [screenTab[160], 0];
      const i = Math.floor(q), t = q - i;
      return [screenTab[i] * (1 - t) + screenTab[i + 1] * t, (screenTab[i + 1] - screenTab[i]) / 0.1 / D];
    }
    /** Fill v with the exchange potential of one spin state's density; returns its exchange energy. */
    function exchange(rho, v) {
      let e = 0;
      for (let i = 0; i < N; i++) {
        const n = rho[i] / (SD * Math.pow(r[i], D));
        if (n < 1e-30) { v[i] = 0; continue; }
        const e0 = -kappa * cx * Math.pow(n, p / D);
        if (screenTab) { const [s, ds] = screenRatio(n); v[i] = e0 * ((1 + p / D) * s + ds); e += e0 * s * rho[i]; }
        else { v[i] = e0 * (1 + p / D); e += e0 * rho[i]; }
      }
      return e * h;
    }

    // ---- one bound state: Numerov from both ends, node counting, then Cooley's energy correction ----
    const Q = new Float64Array(N), F = new Float64Array(N);
    const h12 = h * h / 12;
    function boundState(V, l, nr, guess, y, Z) {
      const nu = l + (D - 2) / 2;
      let vmin = 0;
      for (let i = 0; i < N; i++) { const t = V[i] + (nu * nu) / (2 * r2[i]); if (t < vmin) vmin = t; }
      if (vmin >= 0) return null;
      let lo = nu === 0 ? Math.max(vmin, -40 * Math.pow(Math.max(1, Z), 2 / (2 - p))) : vmin, hi = -1e-7;
      let E = guess && guess < hi && guess > lo ? guess : Math.max(lo * 0.5, -0.5 * Math.pow(Z, 2) / Math.pow(nr + l + 1, 2));
      if (!(E > lo && E < hi)) E = (lo + hi) / 2;
      const seen = { lo: false, hi: false };
      for (let it = 0; it < 90; it++) {
        let turn = -1;
        for (let i = N - 1; i >= 0; i--) { Q[i] = nu * nu + 2 * r2[i] * (V[i] - E); if (turn < 0 && Q[i] < 0) turn = i; }
        if (turn < 8) { lo = E; E = (lo + hi) / 2; if (hi - lo < 1e-10) return null; continue; }
        const m = Math.min(turn, N - 6);
        // outward
        const start = i => { const c = 2 * Z * Math.pow(r[i], 2 - p) / ((2 - p) * (2 * nu + 2 - p)); return Math.exp(nu * i * h) * (1 - c); };
        y[0] = start(0) * 1e-20; y[1] = start(1) * 1e-20;
        let F0 = y[0] * (1 - h12 * Q[0]), F1 = y[1] * (1 - h12 * Q[1]), nodes = 0;
        for (let i = 1; i < m; i++) {
          const F2 = 2 * F1 - F0 + 12 * h12 * Q[i] * y[i];
          F0 = F1; F1 = F2;
          y[i + 1] = F2 / (1 - h12 * Q[i + 1]);
          if (y[i + 1] * y[i] < 0) nodes++;
          if (Math.abs(y[i + 1]) > 1e150) { for (let k = 0; k <= i + 1; k++) y[k] *= 1e-150; F0 *= 1e-150; F1 *= 1e-150; }
        }
        if (nodes !== nr) {
          if (nodes > nr) { hi = E; seen.hi = true; } else { lo = E; seen.lo = true; }
          if (hi - lo < 1e-9 * Math.max(1, Math.abs(E))) return null;
          E = seen.lo && seen.hi || lo > -1e-3 ? (lo + hi) / 2 : nodes > nr ? Math.max((lo + hi) / 2, E * 1.6) : Math.max(E * 0.62, lo + (hi - lo) * 0.02);
          if (!(E > lo && E < hi)) E = (lo + hi) / 2;
          continue;
        }
        const ym = y[m], Fl = (1 - h12 * Q[m - 1]) * y[m - 1];
        // inward
        let end = N - 1, act = 0;
        for (let i = m; i < N - 1; i++) { act += Math.sqrt(Math.max(0, Q[i])) * h; if (act > 42) { end = i; break; } }
        for (let i = end + 1; i < N; i++) y[i] = 0;
        y[end] = 1e-30; y[end - 1] = end === N - 1 && act < 42 ? 1e-30 * Math.exp(Math.sqrt(Math.max(0, Q[end])) * h) : y[end] * Math.exp(Math.sqrt(Math.max(0, Q[end])) * h);
        F0 = y[end] * (1 - h12 * Q[end]); F1 = y[end - 1] * (1 - h12 * Q[end - 1]);
        for (let i = end - 1; i > m; i--) {
          const F2 = 2 * F1 - F0 + 12 * h12 * Q[i] * y[i];
          F0 = F1; F1 = F2;
          y[i - 1] = F2 / (1 - h12 * Q[i - 1]);
        }
        const s = ym / y[m];
        for (let i = m; i <= end; i++) y[i] *= s;
        const Fr = (1 - h12 * Q[m + 1]) * y[m + 1];
        let norm = 0;
        for (let i = 0; i <= end; i++) norm += r2[i] * y[i] * y[i];
        const defect = Fr + Fl - 2 * (1 - h12 * Q[m]) * ym - 12 * h12 * Q[m] * ym;
        const dE = -ym * defect / (2 * h * h * norm);
        if (dE > 0) { lo = E; seen.lo = true; } else { hi = E; seen.hi = true; }
        if (Math.abs(dE) < 1e-10 * Math.max(1, Math.abs(E)) + 1e-11 || hi - lo < 1e-13 * Math.abs(E)) {
          if (E + dE >= 0 || Math.abs(dE) > 1e-6 * Math.max(1, Math.abs(E))) return null;      // squeezed against zero: not bound
          const k = 1 / Math.sqrt(norm * h);
          for (let i = 0; i < N; i++) y[i] *= k;
          return E + dE;
        }
        E += dE;
        if (!(E > lo && E < hi)) E = (lo + hi) / 2;
      }
      return null;
    }

    // ---- occupations. A configuration maps "nr,l" to a number of electrons. Spin state 0 fills first (Hund). ----
    function channels(cfg) {
      const ch = [];
      for (let s = 0; s < g; s++) {
        const occ = [];
        for (const key in cfg) {
          const [nr, l] = key.split(',').map(Number), d = degs[l];
          const q = Math.max(0, Math.min(d, cfg[key] - s * d));
          if (q > 0) occ.push({ nr, l, q });
        }
        const sig = occ.map(o => o.nr + ',' + o.l + ':' + o.q).join(' ');
        const same = ch.find(c => c.sig === sig);
        if (same) same.mult++; else ch.push({ sig, occ, mult: 1, spin: s });
      }
      return ch;
    }

    /** Self-consistent field for nuclear charge Z and a configuration. */
    function scf(Z, cfg, seed, tight) {
      const chs = channels(cfg);
      let Ntot = 0; for (const k in cfg) Ntot += cfg[k];
      const nc = chs.length, V = [], rho = [], vx = [], out = [];
      for (let c = 0; c < nc; c++) { V.push(new Float64Array(N)); rho.push(new Float64Array(N)); vx.push(new Float64Array(N)); out.push(new Float64Array(N)); }
      const vh = new Float64Array(N), tot = new Float64Array(N);
      for (let c = 0; c < nc; c++) {
        const s = seed && (seed.chs.find(k => k.spin === chs[c].spin) || seed.chs[seed.chs.length - 1]);
        if (s && s.V) {
          for (let i = 0; i < N; i++) V[c][i] = s.V[i] - (Z - seed.Z) * f[i];
          // keep the right charge far away
        } else {
          const b = Math.pow(Z, 1 / 3);
          for (let i = 0; i < N; i++) { const t = 1 / Math.pow(1 + 0.6 * b * Math.min(r[i], 1e6), 2); V[c][i] = -f[i] * (Z - kappa * Math.max(0, Ntot - 1) * (1 - t)); }
        }
        for (const o of chs[c].occ) { const e = s && s.occ && s.occ.find(k => k.nr === o.nr && k.l === o.l); o.E = e ? e.E : 0; o.y = new Float64Array(N); }
      }
      const histV = [], histR = [];
      let energy = NaN, err = 1, it, last = 0;
      const alone = kappa === 0 || (Ntot <= 1 && Z === 1);     // hydrogen is solved exactly
      for (it = 0; it < 120; it++) {
        tot.fill(0);
        let band = 0, bound = true;
        for (let c = 0; c < nc; c++) {
          const ch = chs[c], q = rho[c]; q.fill(0);
          for (const o of ch.occ) {
            const E = boundState(V[c], o.l, o.nr, o.E, o.y, Z);
            if (E === null) { bound = false; o.E = 0; continue; }
            o.E = E; band += ch.mult * o.q * E;
            const y = o.y, w = o.q;
            for (let i = 0; i < N; i++) q[i] += w * r2[i] * y[i] * y[i];
          }
          for (let i = 0; i < N; i++) tot[i] += ch.mult * q[i];
        }
        if (!bound) { if (it > 25) return null; }
        if (alone) {
          vh.fill(0);
          for (let c = 0; c < nc; c++) for (let i = 0; i < N; i++) out[c][i] = -Z * f[i];
          energy = band;
        } else {
          hartree(tot, vh);
          let ex = 0, dot = 0;
          for (let c = 0; c < nc; c++) {
            ex += chs[c].mult * exchange(rho[c], vx[c]);
            for (let i = 0; i < N; i++) out[c][i] = -Z * f[i] + vh[i] + vx[c][i];
            // band energy uses the input potential, so undo exactly that
            for (let i = 0; i < N; i++) dot += chs[c].mult * rho[c][i] * (V[c][i] + Z * f[i]);
          }
          let eh = 0; for (let i = 0; i < N; i++) eh += tot[i] * vh[i];
          energy = band - dot * h + 0.5 * eh * h + ex;
        }
        // residual, weighted by the density
        err = 0;
        for (let c = 0; c < nc; c++) for (let i = 0; i < N; i++) err = Math.max(err, Math.abs(out[c][i] - V[c][i]) * Math.min(1, tot[i] + 1e-7) / (1 + Math.abs(V[c][i]) * 0.02));
        const dE = Math.abs(energy - last); last = energy;
        if (bound && (alone ? it > 0 : err < (tight ? 1e-6 : 3e-5) && dE < (tight ? 1e-9 : 1e-7) * Math.abs(energy))) break;
        if (alone) { for (let c = 0; c < nc; c++) V[c].set(out[c]); continue; }
        // Anderson mixing on r^p V, which is of order Z everywhere
        const flatV = new Float64Array(nc * N), flatR = new Float64Array(nc * N);
        for (let c = 0; c < nc; c++) for (let i = 0; i < N; i++) { flatV[c * N + i] = V[c][i]; flatR[c * N + i] = out[c][i] - V[c][i]; }
        histV.push(flatV); histR.push(flatR);
        if (histV.length > 6) { histV.shift(); histR.shift(); }
        const m = histV.length - 1;
        let co = null;
        if (m > 0 && it > 1) {
          const cur = histR[m], A = [], b = [];
          const wgt = i => { const k = i % N; return r2[k] < 1e4 ? r2[k] : 0; };
          for (let a = 0; a < m; a++) { A.push(new Array(m).fill(0)); b.push(0); }
          for (let i = 0; i < nc * N; i++) {
            const w = wgt(i); if (!w) continue;
            for (let a = 0; a < m; a++) {
              const da = cur[i] - histR[a][i]; b[a] += w * da * cur[i];
              for (let c = a; c < m; c++) A[a][c] += w * da * (cur[i] - histR[c][i]);
            }
          }
          for (let a = 0; a < m; a++) { for (let c = 0; c < a; c++) A[a][c] = A[c][a]; A[a][a] *= 1 + 1e-9; }
          co = solveLinear(A, b);
          if (co && co.some(t => !isFinite(t) || Math.abs(t) > 30)) co = null;
          if (!co) { histV.splice(0, m); histR.splice(0, m); }
        }
        const beta = 0.45, top = histV.length - 1;
        for (let c = 0; c < nc; c++) for (let i = 0; i < N; i++) {
          const k = c * N + i;
          let v = flatV[k], q = flatR[k];
          if (co) for (let a = 0; a < top; a++) { v -= co[a] * (flatV[k] - histV[a][k]); q -= co[a] * (flatR[k] - histR[a][k]); }
          V[c][i] = v + beta * q;
        }
      }
      for (let c = 0; c < nc; c++) chs[c].V = V[c];
      return { Z, N: Ntot, cfg, chs, energy, its: it, err, ok: it < 120, tot };
    }

    const label = key => { const [nr, l] = key.split(',').map(Number); return (nr + l + 1) + 'spdfgh'[l]; };
    const level = (st, key) => {                    // highest occupied energy of a subshell
      const [nr, l] = key.split(',').map(Number); let e = -Infinity;
      for (const c of st.chs) for (const o of c.occ) if (o.nr === nr && o.l === l) e = Math.max(e, o.E);
      return e;
    };
    const cap = key => g * degs[+key.split(',')[1]];
    const bump = (cfg, key, d) => { const c = { ...cfg }; c[key] = (c[key] || 0) + d; if (c[key] < 1e-9) delete c[key]; return c; };
    const cfgId = cfg => Object.keys(cfg).sort().map(k => k + ':' + cfg[k]).join(' ');
    const scratch = new Float64Array(N);

    /** Where could one more electron go? Lowest empty place for each l, ordered by its energy in this ion. */
    function openings(st, Z) {
      const res = [];
      for (let l = 0; l <= LMAX; l++) {
        let nr = 0; while ((st.cfg[nr + ',' + l] || 0) >= cap(nr + ',' + l)) nr++;
        const key = nr + ',' + l, q = st.cfg[key] || 0, spin = Math.floor(q / degs[l] + 1e-9);
        const ch = st.chs.reduce((a, c) => c.spin <= spin ? c : a, st.chs[0]);
        const E = boundState(ch.V, l, nr, 0, scratch, Z);
        if (E !== null) res.push({ key, E });
      }
      return res.sort((a, b) => a.E - b.E);
    }

    /** Ground state of element Z, growing it from the element before. */
    function ground(Z, prev) {
      if (!prev) return scf(Z, { '0,0': 1 }, null);
      const tried = new Map();
      const run = (cfg, seed) => {
        const id = cfgId(cfg);
        if (!tried.has(id)) tried.set(id, scf(Z, cfg, seed));
        return tried.get(id);
      };
      const ion = scf(Z, prev.cfg, prev);
      if (!ion) return null;
      const op = openings(ion, Z);
      if (!op.length) return null;
      let best = null;
      if (kappa === 0) {
        // no repulsion: levels are exact and may be degenerate; take the lowest, and among equals the smallest l
        const e0 = op[0].E, pick = op.filter(o => o.E < e0 + 1e-6 * Math.abs(e0)).sort((a, b) => a.key.split(',')[1] - b.key.split(',')[1])[0];
        return run(bump(prev.cfg, pick.key, 1), ion);
      }
      for (const o of op.filter((o, i) => i < 5 && o.E < op[0].E * 0.35)) {
        const st = run(bump(prev.cfg, o.key, 1), ion);
        if (st && (!best || st.energy < best.energy - 1e-7)) best = st;
      }
      if (!best) return null;
      // let one electron change shells while that lowers the energy (this is how chromium and copper happen)
      for (let round = 0; round < 3; round++) {
        const occ = Object.keys(best.cfg).map(k => [k, level(best, k)]).sort((a, b) => b[1] - a[1]);
        const top = occ[0][1], movable = occ.filter(o => o[1] > top - Math.abs(top) - 0.05).slice(0, 3);
        let better = null;
        const dest = openings(best, Z).filter(o => o.E < top + 0.65 * Math.abs(top) + 0.01).slice(0, 3).map(o => o.key);
        for (const m of movable) for (const key of [...new Set([...dest, ...movable.map(k => k[0])])]) {
          if (key === m[0] || (best.cfg[key] || 0) >= cap(key)) continue;
          for (const many of [1, 2]) {                 // a pair may gain where a single electron would not
            if (best.cfg[m[0]] < many || (best.cfg[key] || 0) + many > cap(key)) continue;
            const st = run(bump(bump(best.cfg, m[0], -many), key, many), best);
            if (st && st.energy < (better || best).energy - 1e-6) better = st;
          }
        }
        if (!better) break;
        best = better;
      }
      return best;
    }

    /** Take away the loosest electron: energy cost, where it came from, and the ion left behind. */
    function ionise(st) {
      if (st.N <= 1 && st.Z === 1) return { I: -st.energy, from: '0,0', ion: null };
      const occ = Object.keys(st.cfg).map(k => [k, level(st, k)]).sort((a, b) => b[1] - a[1]);
      let best = null;
      for (const [key, e] of occ.filter(o => o[1] > occ[0][1] * 2 - 0.05).slice(0, 3)) {
        const ion = scf(st.Z, bump(st.cfg, key, -1), st);
        if (ion && (!best || ion.energy < best.ion.energy)) best = { ion, from: key };
      }
      return best && { I: best.ion.energy - st.energy, from: best.from, ion: best.ion };
    }

    /** Excited levels of one electron outside the ion, and the light it gives out falling between them. */
    function spectrum(st, iz) {
      const Z = st.Z, bare = !iz.ion, [nr0, l0] = iz.from.split(',').map(Number);
      const V = new Float64Array(N);
      if (bare) for (let i = 0; i < N; i++) V[i] = -Z * f[i];
      else {
        const q = iz.ion.cfg[iz.from] || 0, spin = Math.floor(q / degs[l0] + 1e-9);
        const ch = iz.ion.chs.reduce((a, c) => c.spin <= spin ? c : a, iz.ion.chs[0]);
        V.set(ch.V);
        // The ion's exchange alone would bind the outer electron too tightly, because exchange is not additive. Use what
        // the core adds on top of the outer electron's own density: v[core + outer] - v[outer].
        if (kappa > 0) {
          const core = new Float64Array(N), outer = new Float64Array(N), a = new Float64Array(N), b = new Float64Array(N), c = new Float64Array(N);
          for (const o of ch.occ) for (let i = 0; i < N; i++) core[i] += o.q * r2[i] * o.y[i] * o.y[i];
          for (const k of st.chs) for (const o of k.occ) if (o.nr === nr0 && o.l === l0) for (let i = 0; i < N; i++) outer[i] = r2[i] * o.y[i] * o.y[i];
          exchange(core, a); exchange(outer, b);
          for (let i = 0; i < N; i++) core[i] += outer[i];
          exchange(core, c);
          for (let i = 0; i < N; i++) V[i] += c[i] - b[i] - a[i];
        }
      }
      const lev = [];
      for (let l = 0; l <= 3; l++) {
        let nr = 0; if (!bare) while ((iz.ion.cfg[nr + ',' + l] || 0) >= cap(nr + ',' + l)) nr++;
        for (let k = 0; k < 6; k++, nr++) {
          const y = new Float64Array(N), E = boundState(V, l, nr, 0, y, Z);
          if (E === null || E > -0.004) break;
          lev.push({ l, nr, E, y });
        }
      }
      if (!lev.length) return { levels: [], lines: [] };
      const E0 = Math.min(...lev.map(o => o.E)), heat = 0.03 * localEyes(), lines = [];   // a hot tube, on this universe's energy scale
      for (const a of lev) for (const b of lev) {
        if (a.E <= b.E + 1e-6 || Math.abs(a.l - b.l) !== 1) continue;
        let m = 0; for (let i = 0; i < N; i++) m += a.y[i] * b.y[i] * r2[i] * r[i];
        m *= h;
        const w = a.E - b.E, ang = a.l === 0 ? 1 : (b.l < a.l ? a.l : a.l + D - 2) / (2 * a.l + D - 2);
        const s = degs[a.l] * Math.pow(w, 4) * m * m * ang * Math.exp(-(a.E - E0) / heat);
        lines.push({ nm: 45.5633526 / w, s, up: label(a.nr + ',' + a.l), low: label(b.nr + ',' + b.l) });
      }
      lines.sort((a, b) => b.s - a.s);
      return { levels: lev.map(o => ({ n: label(o.nr + ',' + o.l), l: o.l, E: o.E })), lines };
    }

    let eyes = 0;
    /** The factor that would bring this universe's hydrogen 3d-2p line to the red 656 nm it has at home. */
    function localEyes() {
      if (!eyes) { const y = new Float64Array(N), V = f.map(v => -v), s = boundState(V, 0, 0, 0, y, 1), a = boundState(V, 1, 0, 0, y, 1), b = boundState(V, 2, 0, 0, y, 1);
        // No 3d level (the force has too short a reach)? Then match the ultraviolet 2p-1s line instead.
        eyes = a === null ? 1 : b !== null ? 656.11 / (45.5633526 / (b - a)) : 121.5 / (45.5633526 / (a - s)); }
      return eyes;
    }

    /** Everything the page wants to know about element Z, as plain data. */
    function element(Z, st) {
      const iz = ionise(st);
      if (!iz || iz.I < 1e-3) return null;                     // the nucleus cannot hold this electron: the table ends here
      const occ = Object.keys(st.cfg).map(k => ({ k: label(k), key: k, q: st.cfg[k], E: level(st, k) })).sort((a, b) => a.E - b.E);
      let R = 0;
      for (const c of st.chs) for (const o of c.occ) { let m = 0; for (let i = 0; i < N; i++) m += o.y[i] * o.y[i] * r2[i] * r[i]; R = Math.max(R, m * h); }
      const sp = spectrum(st, iz), top = sp.lines.length ? sp.lines[0].s : 1;
      // Keep the lines our eyes could see, those the locals could (hydrogen's red line scaled to ours), and the strongest rest.
      const k = localEyes(), keep = new Set([...sp.lines.filter(q => q.nm > 380 && q.nm < 750).slice(0, 9), ...sp.lines.filter(q => q.nm * k > 380 && q.nm * k < 750).slice(0, 9), ...sp.lines.slice(0, 4)]);
      const num = (v, d) => +v.toPrecision(d);
      return {
        Z, E: num(st.energy, 9), I: num(iz.I, 5), from: label(iz.from), chi: num(-occ[occ.length - 1].E, 4), R: num(R, 4), ok: st.ok,
        occ: occ.map(o => [o.k, o.q, num(o.E, 4)]),
        lines: sp.lines.filter(q => keep.has(q)).map(q => [num(q.nm, 4), num(q.s / top, 2), q.up, q.low]),
        levels: sp.levels.map(q => [q.n, num(q.E, 4)])
      };
    }

    /** Radial shape of each occupied subshell, for drawing. */
    function portrait(Z, occ) {
      const cfg = {}; for (const [k, q] of occ) { const l = 'spdfgh'.indexOf(k.slice(-1)); cfg[(parseInt(k, 10) - l - 1) + ',' + l] = q; }
      const st = scf(Z, cfg, null, true); if (!st) return null;
      const shells = [];
      for (const key in cfg) {
        const [nr, l] = key.split(',').map(Number), d = new Float64Array(N); let psi = null;
        for (const c of st.chs) for (const o of c.occ) if (o.nr === nr && o.l === l) {
          for (let i = 0; i < N; i++) d[i] += c.mult * o.q * r2[i] * o.y[i] * o.y[i];
          if (!psi) psi = o.y;
        }
        // rho(ln r) for the graph, and R(r) = y r^(1 - D/2) for the picture
        const R = new Float64Array(N); for (let i = 0; i < N; i++) R[i] = psi[i] * Math.pow(r[i], 1 - D / 2);
        shells.push({ k: label(key), l, q: cfg[key], rho: Array.from(d, v => +v.toPrecision(4)), R: Array.from(R, v => +v.toPrecision(4)) });
      }
      return { x0: X0, h, N, shells, energy: st.energy };
    }

    return { laws, D, localEyes, g, p, kappa, N, r, h, degs, scf, ground, ionise, spectrum, element, portrait, boundState, f, cx, label, hartree, exchange };
  }

  const api = { Universe, degeneracy, gamma, LMAX };

  // ---------- worker ----------
  if (typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && self instanceof WorkerGlobalScope) {
    let U = null, key = '', job = 0;
    const use = laws => { const k = JSON.stringify(laws); if (k !== key) { U = Universe(laws); key = k; } return U; };
    self.onmessage = e => {
      const m = e.data;
      if (m.cmd === 'portrait') { self.postMessage({ cmd: 'portrait', id: m.id, data: use(m.laws).portrait(m.Z, m.occ) }); return; }
      if (m.cmd === 'stop') { job++; return; }
      if (m.cmd === 'table') {
        const me = ++job, u = use(m.laws); let prev = null, Z = 1;
        const step = () => {
          if (me !== job) return;
          const st = u.ground(Z, prev), el = st && u.element(Z, st);
          if (!el) { self.postMessage({ cmd: 'end', id: m.id, Z: Z - 1, dead: true }); return; }
          self.postMessage({ cmd: 'element', id: m.id, el, eyes: u.localEyes() });
          prev = st; Z++;
          if (Z > m.max) { self.postMessage({ cmd: 'end', id: m.id, Z: Z - 1 }); return; }
          setTimeout(step, 0);
        };
        step();
      }
    };
  }
  return api;
}
if (typeof module !== 'undefined') module.exports = OtherElementsEngine;
