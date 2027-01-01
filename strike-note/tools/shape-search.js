// Finds the stock profiles in js/presets.js: Gauss-Newton over the outline and wall,
// staying close to a hand-drawn starting shape. Each shape runs in its own process.
// Usage: node tools/shape-search.js   (rewrites js/presets.js, about 15 s)
'use strict';
require('../js/fem.js'); require('../js/bell.js');
const B = SN.bell;
const church = [[.5,0,.024],[.492,.03,.058],[.468,.07,.073],[.428,.13,.056],[.38,.22,.040],[.342,.34,.031],[.315,.47,.027],[.298,.6,.026],[.285,.70,.028],[.255,.757,.031],[.19,.785,.034],[.11,.795,.036],[.03,.796,.036]];
const minor = { hum: .5, prime: 1, tierce: 1.2, quint: 1.5, nominal: 2, superquint: 2.98, octave: 4.12 };
const jobs = {
  church: { pts: church, t: minor },
  // A major third needs a heavy, bulging waist: free the wall and let the upper partials go.
  major: { pts: church.map(([r, z, t], i) => [r, z, i > 3 && i < 8 ? t * 1.6 : t]), t: Object.assign({}, minor, { tierce: 1.25 }), wt: { superquint: .02, octave: .01 }, loose: 2 },
  old: { pts: church.map(([r, z, t]) => [r, z * 1.06, t]), t: Object.assign({}, minor, { hum: .53, prime: .94 }) },
};
function search(job) {
  const n = job.pts.length, p0 = job.pts.map(p => p.slice()); let p = p0.map(q => q.slice());
  // free: r of points 1..n-3, t of all, overall height
  const vars = [];
  for (let i = 2; i < n - 2; i++) vars.push([i, 0, 0.012 * (job.loose || 1)]);
  for (let i = 0; i < n - 1; i++) vars.push([i, 2, 0.007 * (job.loose || 1)]);
  vars.push([-1, 1, 0.03]);
  const ids = Object.keys(job.t).filter(i => i !== 'nominal');
  const wt = job.wt || { superquint: .15, octave: .1 };
  const build = x => { const q = p0.map(a => a.slice()); vars.forEach(([i, c, s], k) => { if (i < 0) q.forEach(a => a[1] *= 1 + x[k] * s); else q[i][c] += x[k] * s; }); return q; };
  const err = q => { const s = B.solve(q, null, { only: [2, 3, 4, 5, 6], tol: 1e-10 }); if (!s) return null; const ref = s.by.nominal.f / 2; return ids.map(i => B.cents(s.by[i].f, ref * job.t[i]) * (wt[i] || 1)); };
  const norm = v => Math.hypot(...v);
  let x = new Array(vars.length).fill(0), e = err(build(x));
  for (let it = 0; it < 16; it++) {
    const lam = it < 7 ? 120 : it < 11 ? 8 : 0.3;   // pull toward the drawn shape, relaxed at the end
    const J = vars.map((_, k) => { const y = x.slice(); y[k] += .02; const f = err(build(y)); return f ? f.map((v, i) => (v - e[i]) / .02) : e.map(() => 0); });
    const N = vars.length;
    const A = vars.map((_, a) => vars.map((_, b) => J[a].reduce((s, v, i) => s + v * J[b][i], 0) + (a === b ? lam : 0)));
    // neighbouring thickness and radius offsets stay similar
    for (let k = 1; k < N - 1; k++) if (vars[k][1] === vars[k - 1][1]) { A[k][k] += lam * 3; A[k - 1][k - 1] += lam * 3; A[k][k - 1] -= lam * 3; A[k - 1][k] -= lam * 3; }
    // solve for the new x directly: minimise |e + J(x'-x)|^2 + reg(x')
    const rhs = vars.map((_, a) => -J[a].reduce((s, v, i) => s + v * (e[i] - J.reduce((q, jr, b) => q + jr[i] * x[b], 0)), 0));
    const nx = B.solveSPD(A, rhs);
    let st = 1, ne, ok = false; for (; st > .02 && !ok; st /= 2) { const y = x.map((v, k) => v + st * (nx[k] - v)); ne = err(build(y)); if (ne && (norm(ne) < norm(e) * 1.05 || st < .05)) { x = y; e = ne; ok = true; } }
    if (!ok) break;
  }
  p = build(x).map(a => a.map(v => +v.toFixed(5)));
  return { p, e: err(p), ids };
}
if (process.argv[2]) {
  const r = search(jobs[process.argv[2]]);
  process.stdout.write(JSON.stringify(r));
} else {
  const { execFile } = require('child_process'), path = require('path'), fs = require('fs');
  const run = k => new Promise((ok, no) => execFile(process.execPath, [__filename, k], (e, out) => e ? no(e) : ok([k, JSON.parse(out)])));
  Promise.all(Object.keys(jobs).map(run)).then(all => {
    let js = '/* Written by tools/shape-search.js: outlines whose partials the solver has brought to target. */\n(function (root) {\n  const P = root.SN.bell.PRESETS;\n';
    for (const [k, r] of all) {
      console.log(k, r.ids.map((i, q) => i + ' ' + r.e[q].toFixed(2)).join(', '));
      js += '  P.' + k + ' = ' + JSON.stringify(r.p) + ';\n';
    }
    // Shapes that were never tuned, for comparison.
    js += `  P.beehive = [[.5,0,.03],[.494,.04,.062],[.474,.1,.07],[.45,.18,.05],[.432,.28,.042],[.415,.4,.038],[.4,.52,.036],[.38,.64,.036],[.35,.75,.036],[.3,.84,.036],[.22,.9,.038],[.12,.93,.04],[.03,.935,.04]];
  P.hand = [[.5,0,.016],[.494,.03,.022],[.482,.08,.018],[.462,.15,.013],[.436,.25,.012],[.412,.37,.012],[.39,.49,.012],[.37,.6,.012],[.342,.69,.013],[.29,.755,.014],[.21,.79,.016],[.12,.802,.02],[.03,.804,.022]];
  P.bowl = [[.5,0,.02],[.499,.04,.022],[.495,.09,.02],[.488,.15,.018],[.476,.21,.018],[.458,.27,.018],[.43,.33,.018],[.392,.38,.018],[.34,.42,.018],[.27,.45,.018],[.19,.468,.018],[.11,.476,.018],[.03,.478,.018]];
`;
    js += '})(typeof globalThis !== \'undefined\' ? globalThis : this);\n';
    fs.writeFileSync(path.join(__dirname, '../js/presets.js'), js);
  });
}
