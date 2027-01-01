/* Clockwork Hand: from a drawing to two cams, and from the cut cams back to a drawing.
 *
 * Millimetres throughout. Two shoulders on the plate carry upper arms; two
 * forearms meet at the pen (a five-bar linkage). Each upper arm is one piece
 * with a lever whose roller rides on its own cam. Both cams share one shaft.
 */
(function (root) {
  'use strict';
  const CH = root.CH = root.CH || {};
  const G = { sx: 25, a: 75, b: 85, L: 55, paper: [0, 98], W: 72, H: 52 };
  const NU = 2880, NB = 3600, TAU = Math.PI * 2;

  // ---- Linkage
  /** Shoulder angles that put the pen at (x, y). side 0 = left arm, 1 = right. */
  function inverse(x, y, side) {
    const dx = x - (side ? G.sx : -G.sx), d = Math.hypot(dx, y), c = (G.a * G.a + d * d - G.b * G.b) / (2 * G.a * d);
    return Math.atan2(y, dx) + (side ? -1 : 1) * Math.acos(Math.max(-1, Math.min(1, c)));
  }
  function forward(t1, t2) {
    const x1 = -G.sx + G.a * Math.cos(t1), y1 = G.a * Math.sin(t1), x2 = G.sx + G.a * Math.cos(t2), y2 = G.a * Math.sin(t2);
    const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy), h = Math.sqrt(Math.max(0, G.b * G.b - d * d / 4));
    return { x: (x1 + x2) / 2 - dy / d * h, y: (y1 + y2) / 2 + dx / d * h, e1: [x1, y1], e2: [x2, y2] };
  }
  /** Where the camshaft sits for a given mean cam radius: levers then stand square to the cam. */
  const shaft = R0 => [0, -Math.sqrt(Math.max(1, G.L * G.L + R0 * R0 - G.sx * G.sx))];
  /** Lever angle that holds the roller's centre at distance rho from the shaft. */
  function leverAt(rho, side, C) {
    const sx = side ? G.sx : -G.sx, dx = C[0] - sx, dy = C[1], D = Math.hypot(dx, dy);
    const c = (G.L * G.L + D * D - rho * rho) / (2 * G.L * D);
    return Math.atan2(dy, dx) + (side ? 1 : -1) * Math.acos(Math.max(-1, Math.min(1, c)));
  }
  const roller = (phi, side) => [(side ? G.sx : -G.sx) + G.L * Math.cos(phi), G.L * Math.sin(phi)];

  // ---- Timing: how a hand would move along the strokes
  function resample(pts, step) {
    const out = [pts[0].slice()]; let carry = 0;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], d = Math.hypot(x1 - x0, y1 - y0); if (!d) continue;
      let at = step - carry; while (at < d) { out.push([x0 + (x1 - x0) * at / d, y0 + (y1 - y0) * at / d]); at += step; } carry = d - (at - step);
    }
    const e = pts[pts.length - 1], l = out[out.length - 1]; if (Math.hypot(e[0] - l[0], e[1] - l[1]) > step * 0.3 || out.length < 2) out.push(e.slice());
    return out;
  }
  /**
   * Speed is capped on tight bends and near stroke ends, then joined up under a
   * limit on acceleration. Pen-up moves glide between strokes. Returns pen
   * positions at NU equal turns of the shaft and whether the pen is down.
   */
  function schedule(strokes, opt) {
    const V = 40, A = opt.care ? 90 / opt.care : 90, seq = [];   // more care: gentler acceleration, so corners get more of the turn
    const S = strokes.map(s => resample(s, 0.25));
    S.forEach((p, k) => {
      const n = p.length, v = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const a = p[Math.max(0, i - 2)], b = p[i], c = p[Math.min(n - 1, i + 2)];
        const u = [b[0] - a[0], b[1] - a[1]], w = [c[0] - b[0], c[1] - b[1]], turn = Math.abs(Math.atan2(u[0] * w[1] - u[1] * w[0], u[0] * w[0] + u[1] * w[1])), ds = (Math.hypot(...u) + Math.hypot(...w)) / 2 || 1e-3;
        v[i] = Math.min(V, Math.sqrt(A * ds / Math.max(turn, 1e-4)));
      }
      v[0] = v[n - 1] = 1.5;
      const D = i => Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
      for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * A * D(i)));
      for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * A * D(i + 1)));
      const t = [0]; for (let i = 1; i < n; i++) t.push(t[i - 1] + 2 * D(i) / (v[i] + v[i - 1]));
      seq.push({ down: true, p, t, T: t[n - 1] });
      const q = S[(k + 1) % S.length][0], e = p[n - 1], d = Math.hypot(q[0] - e[0], q[1] - e[1]);
      if (d > 0.4 || S.length > 1) seq.push({ down: false, a: e, b: q, T: Math.max(0.35, 2.4 * Math.sqrt(d / A)) });
    });
    const T = seq.reduce((s, q) => s + q.T, 0), X = new Float64Array(NU), Y = new Float64Array(NU), down = new Uint8Array(NU);
    let k = 0, t0 = 0, j = 0;
    for (let i = 0; i < NU; i++) {
      const t = i / NU * T; while (k < seq.length - 1 && t > t0 + seq[k].T) { t0 += seq[k].T; k++; j = 0; }
      const q = seq[k], s = t - t0;
      if (q.down) { while (j < q.t.length - 2 && q.t[j + 1] < s) j++; const f = Math.max(0, Math.min(1, (s - q.t[j]) / (q.t[j + 1] - q.t[j] || 1))), a = q.p[j], b = q.p[j + 1] || a; X[i] = a[0] + (b[0] - a[0]) * f; Y[i] = a[1] + (b[1] - a[1]) * f; down[i] = 1; }
      else { const f = Math.min(1, s / q.T), g = f * f * f * (10 - 15 * f + 6 * f * f); X[i] = q.a[0] + (q.b[0] - q.a[0]) * g; Y[i] = q.a[1] + (q.b[1] - q.a[1]) * g; }
    }
    return { X, Y, down, strokes: S, length: seq.reduce((s, q) => s + (q.down ? q.p.length * 0.25 : 0), 0) };
  }

  /**
   * Cut one cam. The roller's path in the cam's own frame is the pitch curve;
   * a cutter the size of the roller follows it, and what is left is the cam.
   * If the path bends tighter than the roller, the cutter eats into metal the
   * roller needed (undercutting), exactly as on a milling machine.
   */
  function cut(rho, beta, q) {
    const cam = new Float64Array(NB).fill(1e9), K = NB / TAU;
    const n = rho.length;
    for (let i = 0; i < n; i++) {
      // Interpolate so neighbouring cutter positions leave no ridges.
      const i2 = (i + 1) % n; let db = beta[i2] - beta[i]; db -= TAU * Math.round(db / TAU);
      const steps = Math.max(1, Math.min(12, Math.ceil(Math.hypot(rho[i2] - rho[i], db * rho[i]) / 0.15)));
      for (let s = 0; s < steps; s++) {
        const r = rho[i] + (rho[i2] - rho[i]) * s / steps, b = beta[i] + db * s / steps, half = Math.asin(Math.min(1, q / r)), c = b * K, h = half * K;
        for (let j = Math.ceil(c - h); j <= c + h; j++) {
          const d = j / K - b, sn = r * Math.sin(d), v = r * Math.cos(d) - Math.sqrt(Math.max(0, q * q - sn * sn)), m = ((j % NB) + NB) % NB;
          if (v < cam[m]) cam[m] = v;
        }
      }
    }
    // Directions no roller position covered (cannot happen for sane sizes): bridge them.
    for (let j = 0; j < NB; j++) if (cam[j] > 1e8) cam[j] = cam[(j + NB - 1) % NB] < 1e8 ? cam[(j + NB - 1) % NB] : 30;
    return cam;
  }
  /** How far out the roller sits when resting on the cam at polar angle b (cam frame). Also the contact offset. */
  function rest(cam, b, q) {
    const K = NB / TAU, c = b * K; let best = 0, at = 0; const w = Math.ceil(Math.asin(Math.min(1, q / 18)) * K);
    for (let j = Math.floor(c) - w; j <= c + w + 1; j++) {
      const m = ((j % NB) + NB) % NB, d = j / K - b, r = cam[m], sn = r * Math.sin(d); if (Math.abs(sn) >= q) continue;
      const v = r * Math.cos(d) + Math.sqrt(q * q - sn * sn); if (v > best) { best = v; at = d; }
    }
    rest.at = at; return best;
  }

  /** Everything: schedule, lever motion, two cams, then the drawing the finished machine makes. */
  function build(strokes, opt) {
    opt = Object.assign({ R0: 60, q: 3, size: 1, care: 1 }, opt);
    const sc = schedule(strokes.map(s => s.map(p => [p[0] * opt.size, p[1] * opt.size + G.paper[1]])), opt), C = shaft(opt.R0), cams = [], th = [];
    for (const side of [0, 1]) {
      const t = new Float64Array(NU); let lo = 1e9, hi = -1e9;
      for (let i = 0; i < NU; i++) { t[i] = inverse(sc.X[i], sc.Y[i], side); lo = Math.min(lo, t[i]); hi = Math.max(hi, t[i]); }
      const off = leverAt(opt.R0, side, C) - (lo + hi) / 2;                  // how the lever is set on its arm
      const rho = new Float64Array(NU), beta = new Float64Array(NU);
      for (let i = 0; i < NU; i++) { const p = roller(t[i] + off, side); rho[i] = Math.hypot(p[0] - C[0], p[1] - C[1]); beta[i] = Math.atan2(p[1] - C[1], p[0] - C[0]) - i / NU * TAU; }
      cams.push({ side, off, rho, beta, r: cut(rho, beta, opt.q), swing: hi - lo, pressure: new Float64Array(NU), rest: new Float64Array(NU) }); th.push(t);
    }
    // Now forget the drawing and turn the shaft.
    const px = new Float64Array(NU), py = new Float64Array(NU), T = [new Float64Array(NU), new Float64Array(NU)]; let worst = 0, sum = 0, cnt = 0, worstAt = 0, steep = 0;
    for (let i = 0; i < NU; i++) {
      const al = i / NU * TAU;
      for (const cam of cams) {
        const s = cam.side; let phi = th[s][i] + cam.off, p, b, r;
        for (let k = 0; k < 4; k++) { p = roller(phi, s); b = Math.atan2(p[1] - C[1], p[0] - C[0]); r = rest(cam.r, b - al, opt.q); phi = leverAt(r, s, C); }
        T[s][i] = phi - cam.off; cam.rest[i] = r;
        // Pressure angle: between the push at the contact and the way the roller can move.
        const cb = b + rest.at, m = (((Math.round((cb - al) * NB / TAU)) % NB) + NB) % NB, cx = C[0] + cam.r[m] * Math.cos(cb), cy = C[1] + cam.r[m] * Math.sin(cb);
        p = roller(phi, s); const nx = p[0] - cx, ny = p[1] - cy, l = Math.hypot(nx, ny) || 1, vx = -Math.sin(phi), vy = Math.cos(phi);
        cam.pressure[i] = Math.acos(Math.min(1, Math.abs(nx * vx + ny * vy) / l)) * 180 / Math.PI;
      }
      const f = forward(T[0][i], T[1][i]); px[i] = f.x; py[i] = f.y;
      if (sc.down[i]) { const e = Math.hypot(f.x - sc.X[i], f.y - sc.Y[i]); sum += e * e; cnt++; if (e > worst) { worst = e; worstAt = i; } }
    }
    for (const c of cams) { let m = 0; for (const v of c.pressure) if (v > m) m = v; c.maxPressure = m; steep = Math.max(steep, m); }
    // The lift cam is a plain two-level disc with eased steps.
    const lift = new Float64Array(NU), w = 14; for (let i = 0; i < NU; i++) { let s = 0; for (let k = -w; k <= w; k++) s += sc.down[(i + k + NU) % NU]; lift[i] = 1 - s / (2 * w + 1); }
    return { opt, C, sc, cams, th: T, want: th, x: px, y: py, down: sc.down, lift, worst, worstAt, rms: Math.sqrt(sum / (cnt || 1)), steep, NU };
  }
  /** Smallest cams that draw well: grow the radius until pressure and error are both acceptable. */
  function fit(strokes, opt) {
    let best = null;
    for (const q of [3, 2, 1.5]) for (let R0 = 36; R0 <= 150; R0 += R0 < 80 ? 6 : 10) {
      const M = build(strokes, Object.assign({}, opt, { R0, q })), score = Math.max(M.steep / 50, M.worst / 0.35);
      if (score <= 1) return { R0, q, ok: true };
      if (!best || score < best.score) best = { R0, q, score, ok: false };
    }
    return best;
  }
  CH.kin = { G, NU, NB, inverse, forward, shaft, leverAt, roller, resample, schedule, cut, rest, build, fit };
})(typeof globalThis !== 'undefined' ? globalThis : this);
