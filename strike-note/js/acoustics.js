/* Strike Note: from vibration to sound.
 *
 * Each mode loses energy to the metal (a constant Q) and to the air. The air
 * part comes from treating the bell as a stack of ring sources on a round
 * column: a ring moving as cos(m a) at wavenumber k radiates through the
 * outgoing wave H_m, and high-m modes at low ka barely radiate at all. That is
 * why the hum outlasts everything else, without anyone telling it to.
 */
(function (root) {
  'use strict';
  const SN = root.SN = root.SN || {};
  const RHO = 1.2, C = 343, QMAT = 5200;

  // Bessel J and Y of integer order: series/asymptotics via integration-free recurrences.
  function besselJY(mmax, x) {
    // J by downward recurrence, normalised with J0 + 2(J2 + J4 + ...) = 1; Y0 from Neumann's series; Y upward.
    const top = 2 * Math.ceil((Math.max(mmax, x) + 14 + Math.sqrt(40 * Math.max(mmax, x))) / 2);
    const J = new Float64Array(top + 2); J[top] = 1e-250;
    for (let n = top; n > 0; n--) {
      J[n - 1] = 2 * n / x * J[n] - J[n + 1];
      if (Math.abs(J[n - 1]) > 1e200) for (let k = n - 1; k <= top; k++) J[k] *= 1e-200;
    }
    let s = J[0]; for (let n = 2; n <= top; n += 2) s += 2 * J[n];
    for (let n = 0; n <= top; n++) J[n] /= s;
    const g = 0.5772156649015329, L = Math.log(x / 2) + g;
    let y0 = L * J[0]; for (let k = 1; 2 * k <= top; k++) y0 -= 2 * (k % 2 ? -1 : 1) * J[2 * k] / k;
    const Y = new Float64Array(mmax + 2); Y[0] = 2 / Math.PI * y0;
    let y1 = -J[0] / x + (L - 1) * J[1];
    for (let k = 1; 2 * k + 1 <= top; k++) y1 -= (k % 2 ? -1 : 1) * (2 * k + 1) / (k * (k + 1)) * J[2 * k + 1];
    Y[1] = 2 / Math.PI * y1;
    for (let n = 1; n <= mmax; n++) Y[n + 1] = 2 * n / x * Y[n] - Y[n - 1];
    return { J, Y };
  }
  /** H_m'(x), outgoing Hankel function, as [re, im]. */
  function dHankel(m, x) {
    const { J, Y } = besselJY(m + 1, x);
    return [m / x * J[m] - J[m + 1], m / x * Y[m] - Y[m + 1]];
  }

  /** Normal displacement of a mode along the outside or inside wall. */
  function normalShape(sol, mode, inside) {
    const { g, M } = sol, v = new Float64Array(M.ns);
    for (let s = 0; s < M.ns; s++) { const n = M.nodeOf[s][inside ? 0 : 2] * 3; v[s] = -(mode.x[n] * g.nR[s] + mode.x[n + 1] * g.nZ[s]); }
    return v;
  }

  /** Radiated power for unit modal velocity, at diameter 1 m. */
  function radiatedPower(sol, mode) {
    const { g, M } = sol, v = normalShape(sol, mode), om = 2 * Math.PI * mode.f, k = om / C, NA = 8;
    let P = 0;
    for (let q = 0; q < NA; q++) {                           // kz = k sin(b), b over (-90, 90) degrees
      const b = (q + 0.5) / NA * Math.PI / 2, kr = k * Math.cos(b), kz = k * Math.sin(b);
      let re = [0, 0], im = [0, 0];
      for (let s = 1; s < M.ns; s++) {
        const a = (g.oR[s] + g.oR[s - 1]) / 2, z = (g.oZ[s] + g.oZ[s - 1]) / 2;
        const ds = Math.hypot(g.oR[s] - g.oR[s - 1], g.oZ[s] - g.oZ[s - 1]), vv = (v[s] + v[s - 1]) / 2 * ds;
        if (kr * a < 0.02) continue;
        const [hr, hi] = dHankel(mode.m, kr * a), d = hr * hr + hi * hi;
        const ar = vv * hr / d, ai = -vv * hi / d;           // vv / H'
        for (const [i, sg] of [[0, 1], [1, -1]]) {
          const c = Math.cos(kz * z), si = -sg * Math.sin(kz * z);
          re[i] += ar * c - ai * si; im[i] += ar * si + ai * c;
        }
      }
      const w = Math.PI / 2 / NA * kz_weight(k, b) / (kr * kr);
      P += w * (re[0] * re[0] + im[0] * im[0] + re[1] * re[1] + im[1] * im[1]);
    }
    return RHO * om / (2 * Math.PI) * P;
  }
  const kz_weight = (k, b) => k * Math.cos(b);               // dkz = k cos(b) db

  /** Station where the clapper meets the soundbow: the thickest place near the mouth. */
  function strikeStation(g) {
    let best = 0; for (let i = 0; i < g.s.length && g.s[i] < 0.4; i++) if (g.t[i] > g.t[best]) best = i;
    return best;
  }

  /**
   * What each partial does when struck: strength and ring time, at diameter D.
   * clapper: contact time in ms for a 1 m bell. A soft clapper cannot excite high partials.
   */
  function voice(sol, D, opt) {
    opt = Object.assign({ clapper: 0.8, q: QMAT }, opt);
    const at = opt.strike != null ? opt.strike : strikeStation(sol.g), out = [];
    for (const p of sol.parts) {
      if (p.f > 9000) continue;
      if (p.rad === undefined) p.rad = radiatedPower(sol, p);
      if (!p.inShape) p.inShape = normalShape(sol, p, true);
      const om = 2 * Math.PI * p.f;
      const x = om * opt.clapper / 1000 / Math.PI;            // half-sine force pulse
      const force = Math.abs(1 - x * x) < 1e-6 ? Math.PI / 4 : Math.cos(Math.PI * x / 2) / (1 - x * x);
      const qdot = Math.abs(force * p.inShape[at]);
      const aRad = p.rad / Math.PI, aMat = om / (2 * opt.q);  // E = (1/2) pi qdot^2
      const f = p.f / D, decay = (aRad + aMat) / D;
      out.push({ id: p.id, name: p.name, m: p.m, k: p.k, f, amp: qdot * Math.sqrt(p.rad), t60: 6.91 / decay, radShare: aRad / (aRad + aMat) });
    }
    let mx = 0; for (const p of out) mx = Math.max(mx, p.amp);
    for (const p of out) p.amp /= mx || 1;
    return out;
  }

  /**
   * Virtual pitch. The ear guesses the fundamental that best explains the
   * strong partials as harmonics (after Terhardt): each partial votes for
   * f/1, f/2 ... f/8, and votes that agree add up.
   */
  function pitchCurve(v, lo, hi, n) {
    const out = new Float64Array(n), sig = 22;
    for (const p of v) {
      if (p.mute || p.amp < 1e-3) continue;
      const dom = Math.exp(-0.5 * Math.pow(Math.log2(p.f / 1150) / 1.25, 2));     // middle register dominates
      const w = Math.pow(p.amp, 0.5) * dom;
      for (let h = 1; h <= 8; h++) {
        const c = Math.log2(p.f / h / lo) / Math.log2(hi / lo) * (n - 1), wd = sig / 1200 / Math.log2(hi / lo) * (n - 1);
        const vote = w * Math.pow(0.62, h - 1) * (h === 1 ? 0.35 : 1);
        for (let i = Math.max(0, Math.floor(c - 4 * wd)); i <= Math.min(n - 1, c + 4 * wd); i++) out[i] += vote * Math.exp(-0.5 * ((i - c) / wd) ** 2);
      }
    }
    return out;
  }
  function virtualPitch(v) {
    const act = v.filter(p => !p.mute); if (!act.length) return null;
    const lo = act[0].f / 4, hi = act[0].f * 12, n = 3000, c = pitchCurve(v, lo, hi, n);
    let b = 0; for (let i = 1; i < n; i++) if (c[i] > c[b]) b = i;
    // refine by parabola
    const y0 = c[b - 1] || 0, y1 = c[b], y2 = c[b + 1] || 0, d = (y0 - y2) / (2 * (y0 - 2 * y1 + y2) || 1);
    return lo * Math.pow(hi / lo, (b + d) / (n - 1));
  }

  /** Render one blow to mono samples. */
  function render(v, sr, secs, opt) {
    opt = Object.assign({ warble: 0.35, seed: 7, gain: 0.5, clapper: true }, opt);
    const n = Math.floor(sr * secs), out = new Float32Array(n);
    const rnd = SN.rng(opt.seed);
    let sum = 0; for (const p of v) if (!p.mute) sum += p.amp;
    // The same scale whether or not partials are muted, so toggling is honest.
    let full = 0; for (const p of v) full += p.amp;
    const g = opt.gain / Math.max(1e-6, Math.sqrt(full) * 1.35);
    for (const p of v) {
      const r1 = rnd(), r2 = rnd(), r3 = rnd();
      if (p.mute || p.f > sr * 0.45 || p.amp < 1e-4) continue;
      // No casting is perfectly round: every mode is really a pair, a hair apart, and the pair beats.
      const split = opt.warble * p.f * 0.0016 * (0.25 + r1), ang = r2 * Math.PI / 2;
      const pair = opt.warble > 0 ? [[p.f - split / 2, Math.cos(ang) ** 2], [p.f + split / 2, Math.sin(ang) ** 2]] : [[p.f, 1]];
      const dec = Math.exp(-6.91 / (p.t60 * sr)), stop = Math.min(n, Math.ceil(sr * p.t60 * 1.35));
      for (const [f, share] of pair) {
        const w = 2 * Math.PI * f / sr, c = 2 * dec * Math.cos(w), d2 = dec * dec, ph = r3 * 0.6;
        let y1 = Math.sin(ph) * p.amp * share * g, y0 = Math.sin(w + ph) * dec * p.amp * share * g;
        for (let i = 0; i < stop; i++) { out[i] += y1; const y = c * y0 - d2 * y1; y1 = y0; y0 = y; }
      }
    }
    if (opt.clapper) {                                       // the knock of iron on bronze
      let lp = 0; const len = Math.min(n, Math.floor(sr * 0.03));
      for (let i = 0; i < len; i++) { lp += 0.35 * ((rnd() * 2 - 1) - lp); out[i] += lp * 0.16 * opt.gain * Math.exp(-i / (sr * 0.005)); }
    }
    const fin = Math.min(n, Math.floor(sr * 0.0015)); for (let i = 0; i < fin; i++) out[i] *= i / fin;
    const tail = Math.min(n, Math.floor(sr * 0.25)); for (let i = 0; i < tail; i++) out[n - 1 - i] *= i / tail;
    return out;
  }

  SN.acoustics = { besselJY, dHankel, normalShape, radiatedPower, strikeStation, voice, pitchCurve, virtualPitch, render };
})(typeof globalThis !== 'undefined' ? globalThis : this);
