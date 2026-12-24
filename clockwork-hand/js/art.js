/* Clockwork Hand: things to draw. Strokes are lists of [x, y], y up, inside about 60 x 42 mm. */
(function (root) {
  'use strict';
  const CH = root.CH = root.CH || {};
  const curve = (f, a, b, n) => Array.from({ length: n + 1 }, (_, i) => f(a + (b - a) * i / n)), T = Math.PI * 2;
  /** Smooth line through a few points (Catmull-Rom). */
  function through(p, closed) {
    const n = p.length, out = [], g = i => closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))];
    for (let i = 0; i < (closed ? n : n - 1); i++) { const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; for (let k = 0; k < 10; k++) { const t = k / 10; out.push([0, 1].map(q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); } }
    out.push(closed ? p[0].slice() : p[n - 1].slice()); return out;
  }
  const circle = (x, y, r, from) => curve(t => [x + r * Math.cos(t), y + r * Math.sin(t)], from || 0, (from || 0) + T, 40);
  const ART = {
    Heart: [curve(t => [1.2 * 16 * Math.sin(t) ** 3, 1.2 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) + 2], 0, T, 90)],
    Star: [Array.from({ length: 6 }, (_, i) => [19 * Math.sin(i * 2 * T / 5), 19 * Math.cos(i * 2 * T / 5) - 1])],
    Spiral: [curve(t => [(1 + t * 1.05) * Math.cos(t), (1 + t * 1.05) * Math.sin(t)], 0, T * 2.8, 220)],
    Rose: [curve(t => [19 * Math.cos(2.5 * t) * Math.cos(t), 19 * Math.cos(2.5 * t) * Math.sin(t)], 0, T * 2, 400)],
    Knot: [curve(t => [10 * (Math.sin(t) + 1.5 * Math.sin(2 * t)) * 0.95, 8 * (Math.cos(t) - 1.4 * Math.cos(2 * t))], 0, T, 160)],
    Fish: [through([[24, 13], [13, 1], [-2, -9], [-18, -6], [-26, 1], [-18, 8], [-2, 10], [13, 0], [25, -11]]).concat([[20, 1], [24, 13]]), circle(-17, 3, 1.4), through([[-9, 6.5], [-6, 1], [-9, -4.5]])],
    Cat: [through([[-9, -18], [-13, -8], [-10, 2], [-6, 5]]).concat([[-9, 14], [-9.5, 20], [-3.5, 16]], through([[-3.5, 16], [0, 16.6], [3.5, 16]]), [[9.5, 20], [9, 14]], through([[9, 14], [6, 5], [10, -3], [12, -12], [9, -18], [-9, -18]])), through([[10, -16], [18, -17], [23, -9], [18, -2], [21, 5]]), [[-3, 11], [-3, 9.5]], [[3, 11], [3, 9.5]], [[-1, 7.6], [1, 7.6], [0, 6.6], [-1, 7.6]]],
    Boat: [[[-20, -9], [21, -9], [14, -17], [-14, -17], [-20, -9]], [[0, -9], [0, 19]], through([[0, 19], [10, 6], [15, -5]]).concat([[0, -5]]), through([[-1.5, 15], [-8, 5], [-13, -5]]).concat([[0, -5]])],
    Tree: [[[-3, -14], [-3, -19], [3, -19], [3, -14]], [[0, 18], [-8, 8], [-4, 8], [-13, -2], [-7, -2], [-17, -14], [17, -14], [7, -2], [13, -2], [4, 8], [8, 8], [0, 18]]],
    Bird: [through([[-24, 2], [-14, 6], [-5, 3], [4, 8], [11, 11], [16, 8], [15, 3], [6, -6], [-6, -7], [-14, -1], [-24, 2]]), [[16, 8], [21, 6.5], [15.8, 5]], through([[-6, 2], [2, 0], [5, -3], [-3, -4], [-10, -1]]), circle(12, 8, 0.8)],
    Clef: [through([[0, -4], [-3, -6], [-5, -2], [-1, 2], [5, 0], [5, -7], [-1, -10], [-8, -7], [-9, 0], [-3, 7], [3, 13], [2, 19], [-1, 18], [-2, 11], [2, -10], [1, -17], [-3, -18], [-5, -15]])],
    Snowflake: Array.from({ length: 3 }, (_, k) => { const a = k * Math.PI / 3 + Math.PI / 2, c = Math.cos(a), s = Math.sin(a); return [[19 * c, 19 * s], [-19 * c, -19 * s]]; }).concat(Array.from({ length: 6 }, (_, k) => { const a = k * Math.PI / 3 + Math.PI / 2, p = (r, d) => [r * Math.cos(a + d), r * Math.sin(a + d)]; return [p(16, 0.36), p(10, 0), p(16, -0.36)]; })),
    House: [[[-16, -15], [-16, 4], [-21, 2], [0, 18], [21, 2], [16, 4], [16, -15], [-16, -15]], [[-4, -15], [-4, -4], [4, -4], [4, -15]], [[8, 0], [13, 0], [13, -6], [8, -6], [8, 0]]],
    Snail: [curve(t => [4 + (1 + t * 0.62) * Math.cos(t), 2 + (1 + t * 0.62) * Math.sin(t)], 0, T * 2.75, 180).concat(through([[4, -9.7], [-8, -11], [-16, -9], [-18, 0], [-21, 5], [-24, 1], [-22, -10], [-14, -15], [8, -15], [22, -14]])), [[-20, 5], [-19, 11]], [[-22.5, 4.5], [-25, 10]]],
  };

  // A single-line alphabet on a 4 x 6 grid. "~" marks strokes drawn as curves.
  const F = {
    A: '00 26 40|13 33', B: '00 06 ~06 36 35 33 03|~03 43 42 40 00', C: '~45 36 15 03 11 30 41', D: '00 06 ~06 36 43 30 00', E: '46 06 00 40|03 33', F: '46 06 00|03 33', G: '~45 26 05 01 20 41 43|43 23',
    H: '06 00|46 40|03 43', I: '26 20', J: '~36 31 20 01', K: '06 00|46 02|13 40', L: '06 00 40', M: '00 06 23 46 40', N: '00 06 40 46', O: '~26 05 01 20 41 45 26', P: '00 06 ~06 36 45 33 03',
    Q: '~26 05 01 20 41 45 26|22 40', R: '00 06 ~06 36 45 33 03|23 40', S: '~45 26 05 14 32 41 20 01', T: '06 46|26 20', U: '~06 01 20 41 46', V: '06 20 46', W: '06 10 24 30 46', X: '06 40|46 00', Y: '06 23 46|23 20', Z: '06 46 00 40',
    0: '~26 05 01 20 41 45 26', 1: '15 26 20', 2: '~05 26 45 33 00 00|00 40', 3: '~05 26 45 23 23 42 20 01', 4: '30 36 02 42', 5: '46 06 03 ~03 34 42 20 01', 6: '~46 15 02 20 42 23 02', 7: '06 46 10', 8: '~23 05 26 45 23 01 20 41 23', 9: '~44 23 04 26 44 31 00',
    '-': '13 33', '.': '20 21', '!': '26 22|20 21', '?': '~05 26 45 23 22|20 21', "'": '26 24', '&': '40 05 ~05 26 34 02 10 32',
  };
  function text(str) {
    const s = str.toUpperCase().slice(0, 14), out = []; let x = 0;
    for (const ch of s) {
      if (!F[ch]) { if (ch === ' ') x += 3.4; continue; }
      const narrow = ch === 'I' || ch === '.' || ch === '!' || ch === "'", dx = narrow ? -2 : 0;
      for (const st of F[ch].split('|')) {
        let pts = [], run = [], cur = false; const flush = () => { if (!run.length) return; const q = cur && run.length > 2 ? through(run) : run; pts = pts.concat(pts.length ? q.slice(1) : q); run = [q[q.length - 1]]; };
        for (let k of st.split(' ')) { if (k[0] === '~') { if (run.length) { flush(); run = []; } cur = true; k = k.slice(1); } run.push([+k[0] + x + dx, +k[1]]); }
        flush(); out.push(pts);
      }
      x += narrow ? 2 : 5.6;
    }
    if (!out.length) return out; let lo = 1e9, hi = -1e9; for (const p of out) for (const q of p) { lo = Math.min(lo, q[0]); hi = Math.max(hi, q[0]); }
    const k = Math.min(60 / (hi - lo || 1), 4.2); return out.map(p => p.map(q => [(q[0] - (lo + hi) / 2) * k, (q[1] - 3) * k]));
  }
  /** Take the shake out of a pointer trail. */
  function smooth(p) { if (p.length < 5) return p; let q = p; for (let k = 0; k < 3; k++) q = q.map((v, i) => i && i < q.length - 1 ? [(q[i - 1][0] + 2 * v[0] + q[i + 1][0]) / 4, (q[i - 1][1] + 2 * v[1] + q[i + 1][1]) / 4] : v); return q; }
  /** Would two drawings look the same on paper, whatever order they are drawn in? */
  function same(a, b) {
    const dots = d => d.flatMap(s => s.slice(1).flatMap((p, i) => { const q = s[i], n = Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1])); return Array.from({ length: n + 1 }, (_, k) => [q[0] + (p[0] - q[0]) * k / (n || 1), q[1] + (p[1] - q[1]) * k / (n || 1)]); }));
    const A = dots(a), B = dots(b), near = (P, Q) => P.every(p => Q.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.6)); return near(A, B) && near(B, A);
  }
  CH.art = { ART, FONT: F, text, through, same, smooth };
})(typeof globalThis !== 'undefined' ? globalThis : this);
