/* Checks the physics and the tables.  node tools/check.js */
const { fork } = require('child_process'), T = require('../js/table.js');
const E = require('../js/engine.js')();
let bad = 0; const ok = (c, t) => { if (!c) bad++; console.log((c ? 'ok    ' : 'FAIL  ') + t); };

if (process.argv[2] === 'solve') {
  const { laws, max } = JSON.parse(process.argv[3]), U = E.Universe(laws), els = []; let prev = null;
  for (let Z = 1; Z <= max; Z++) { const s = U.ground(Z, prev), e = s && U.element(Z, s); if (!e) break; els.push(e); prev = s; }
  process.send(els);
} else (async () => {
  // Hydrogen in D dimensions: E = -Z^2 / 2(n + (D-3)/2)^2
  for (const D of [2, 3, 4, 5]) {
    const U = E.Universe({ D, g: 2, p: 1, kappa: 0 }), y = new Float64Array(U.N), V = U.f.map(v => -4 * v); let worst = 0;
    for (const [nr, l] of [[0, 0], [1, 0], [3, 0], [0, 1], [2, 1], [1, 2], [0, 4]]) { const n = nr + l + (D - 1) / 2; worst = Math.max(worst, Math.abs(U.boundState(V, l, nr, 0, y, 4) / (-8 / n / n) - 1)); }
    ok(worst < 2e-6, `hydrogen-like levels in ${D} dimensions, worst relative error ${worst.toExponential(1)}`);
    let same = true; for (let l = 0; l < 6; l++) same = same && T.degeneracy(D, l) === E.degeneracy(D, l);
    ok(same, `orbital counts agree in ${D} dimensions`);
  }
  const H = E.Universe({ D: 3, g: 2, p: 1, kappa: 1 });
  ok(Math.abs(H.cx - 0.75 * Math.cbrt(6 / Math.PI)) < 1e-10, 'general exchange constant reduces to Dirac’s in three dimensions');
  // The averaged repulsion of a shell must give 1/r outside and the constant 1/R potential inside.
  const rho = new Float64Array(H.N), v = new Float64Array(H.N); let q = 0, inv = 0;
  for (let i = 0; i < H.N; i++) { rho[i] = Math.exp(-Math.pow(Math.log(H.r[i]) / 0.3, 2)); q += rho[i] * H.h; inv += rho[i] * H.h / H.r[i]; }
  H.hartree(rho, v);
  const at = r => { let k = 0; while (H.r[k] < r) k++; return k; }, a = at(20), b = at(0.01);
  ok(Math.abs(v[a] * H.r[a] / q - 1) < 1e-6 && Math.abs(v[b] / inv - 1) < 1e-6, 'Newton’s shell theorem holds for the repulsion');
  // Published exchange-only LDA total energies (Hartree)
  for (const [Z, cfg, ref] of [[2, { '0,0': 2 }, -2.7236], [4, { '0,0': 2, '1,0': 2 }, -14.2233], [10, { '0,0': 2, '1,0': 2, '0,1': 6 }, -127.4907], [18, { '0,0': 2, '1,0': 2, '0,1': 6, '2,0': 2, '1,1': 6 }, -524.5174]]) {
    const s = H.scf(Z, cfg, null, true); ok(Math.abs(s.energy - ref) < 1e-4, `${T.HOME[Z - 1][0]} total energy ${s.energy.toFixed(4)}, published ${ref}`);
  }
  // Whole tables, solved afresh side by side
  const jobs = [
    [{ D: 3, g: 2, p: 1, kappa: 1 }, 118, [2, 8, 8, 18, 18, 32, 32]], [{ D: 4, g: 2, p: 1, kappa: 1 }, 50, [2, 10, 10, 28]], [{ D: 3, g: 3, p: 1, kappa: 1 }, 54, [3, 12, 12, 27]],
    [{ D: 3, g: 2, p: 1, kappa: 0 }, 60, [2, 8, 18, 32]], [{ D: 2, g: 2, p: 1, kappa: 1 }, 24, [2, 6, 6, 10]]];
  const got = await Promise.all(jobs.map(([laws, max]) => new Promise(done => { const c = fork(__filename, ['solve', JSON.stringify({ laws, max })]); c.on('message', done); c.on('exit', k => k && done([])); })));
  jobs.forEach(([laws, , rows], i) => {
    const L = T.layout(got[i], laws), r = L.rows.map(x => x.els.length);
    ok(r.join() === rows.join(), `D=${laws.D} g=${laws.g} repulsion ${laws.kappa}: rows ${r.join(' ')}`);
    const spots = new Set([...L.place.values()].map(p => p.row + ',' + p.col)); ok(spots.size === got[i].length, '  no two elements share a place');
    ok(got[i].every(e => e.ok && e.occ.reduce((t, o) => t + o[1], 0) === e.Z && e.I > 0), '  every atom converged, neutral and bound');
    ok(got[i].every(e => e.lines.every(q => q[0] > 0 && q[1] >= 0 && q[1] <= 1)), '  every spectral line has a sound wavelength and strength');
  });
  const h = got[0], mae = T.MEASURED.reduce((s, m, i) => s + Math.abs(h[i].I * T.EV - m), 0) / 86;
  ok(mae < 1, `ionisation energies of Z = 1 to 86: ${mae.toFixed(2)} eV from the measured values on average`);
  const cfg = Z => h[Z - 1].occ.map(o => o[0] + o[1]).join(' ');
  ok(/3d5/.test(cfg(24)) && /4s1/.test(cfg(24)) && /3d10/.test(cfg(29)) && /4s1/.test(cfg(29)), 'chromium is 3d5 4s1 and copper 3d10 4s1');
  const na = h[10].lines.find(q => q[2] === '3p' && q[3] === '3s'); ok(Math.abs(na[0] - 589) < 15, `sodium line at ${na[0]} nm (real: 589)`);
  const P = require('../js/presets.js'), home = P[0].els;
  ok(home.every((e, i) => Math.abs(e.E - h[i].E) < 1e-5 * Math.abs(e.E)), 'stored home table matches a fresh solution');
  for (const w of P) { const L = T.layout(w.els, w.laws), n = T.names(w.els, w.laws, T.chemistry(w.els, w.laws, L), w.eyes); ok(new Set([...n.values()].map(x => x.name)).size === w.els.length && new Set([...n.values()].map(x => x.sym)).size === w.els.length, `${w.name}: names and symbols are unique`); }
  console.log(bad ? `\n${bad} failed` : '\nAll checks passed'); process.exit(bad ? 1 : 0);
})();
