// Checks the physics against theory and proves the ringing. Usage: node tools/check.js [part]
// Parts run in parallel processes: physics, orders, ringing.
'use strict';
const parts = { physics, orders, ringing };
const near = (a, b, t) => Math.abs(a / b - 1) < t;
const pick = process.argv[2];
if (!pick) {
  const { execFile } = require('child_process'); let bad = 0, left = Object.keys(parts).length;
  for (const k in parts) execFile(process.execPath, [__filename, k], (e, out, err) => { console.log('== ' + k + '\n' + out + err); if (e) bad = 1; if (!--left) { console.log(bad ? 'FAILED' : 'All checks passed.'); process.exitCode = bad; } });
} else {
  for (const f of ['fem', 'bell', 'presets', 'acoustics', 'methods']) require('../js/' + f + '.js');
  parts[pick]();
}
function ok(c, msg) { console.log((c ? '  ok    ' : '  FAIL  ') + msg); if (!c) process.exitCode = 1; }

function physics() {
  const F = SN.fem, B = SN.bell, A = SN.acoustics, st = { E: 2.1e11, nu: 0.3, rho: 7850 }, ns = 49;
  const strip = (pt, t) => { const a = [[], [], [], []]; for (let i = 0; i < ns; i++) { const [r, z, nr, nz] = pt(i / (ns - 1)); a[0].push(r - nr * t / 2); a[1].push(z - nz * t / 2); a[2].push(r + nr * t / 2); a[3].push(z + nz * t / 2); } return F.mesh(...a); };
  const ring = strip(u => [1, 0.02 * u, 1, 0], 0.02);
  for (const m of [2, 3, 4]) { const f = F.modes(ring, m, 2, { mat: st }), th = Math.sqrt(st.E * 0.0004 / 12 / st.rho) * m * (m * m - 1) / Math.sqrt(m * m + 1) / 2 / Math.PI; ok(f.some(q => near(q.f, th, 0.003)), `thin ring, m=${m}: ${th.toFixed(2)} Hz`); }
  const h = 0.01, disc = strip(u => [0.002 + 0.998 * (1 - u), 0, 0, 1], h), Dp = st.E * h ** 3 / 12 / (1 - 0.09);
  [5.358, 12.439, 21.835].forEach((l, i) => { const f = F.modes(disc, i + 2, 1, { mat: st })[0].f * 2 * Math.PI / Math.sqrt(Dp / (st.rho * h)); ok(near(f, l, 0.004), `free disc, m=${i + 2}: ${f.toFixed(3)} against ${l}`); });
  for (const k of ['church', 'major', 'old']) { const s = B.solve(B.PRESETS[k]), t = B.TARGETS[k === 'church' ? 'minor' : k].r; ok(B.rms(B.errors(s, t)) < 1, `${k} preset within 1 cent of its targets`); }
  for (const k in B.PRESETS) ok(!!B.solve(B.PRESETS[k]), `${k} solves`);
  const s = B.solve(B.PRESETS.church), S = B.sensitivity(s, B.MAIN); let worst = 0;
  for (const at of [3, 12, 25, 40]) { const c = new Float64Array(B.NS); c[at] = 5e-4; const p = B.solve(B.PRESETS.church, c, { tol: 1e-12 }), c2 = c.map(v => -v), q = B.solve(B.PRESETS.church, c2, { tol: 1e-12 }); for (const id of B.MAIN) worst = Math.max(worst, Math.abs(B.cents(p.by[id].f, q.by[id].f) / 1e-3 - S[id][at]) * 1e-3); }
  ok(worst < 0.01, `tuning curves match finite differences (worst ${worst.toFixed(4)} cents per mm)`);
  const J = A.besselJY(3, 2.5); ok(near(J.J[1], 0.4970941, 1e-6) && near(J.Y[0], 0.4980704, 1e-6) && near(J.Y[1], 0.1459181, 1e-6), 'Bessel functions');
  const v = A.voice(s, 1), by = Object.fromEntries(v.map(p => [p.id, p])); ok(by.hum.t60 > 2 * by.tierce.t60 && by.tierce.t60 > by.nominal.t60, `hum outlasts tierce outlasts nominal (${by.hum.t60.toFixed(0)}, ${by.tierce.t60.toFixed(0)}, ${by.nominal.t60.toFixed(0)} s)`);
  for (const p of v) if (p.id === 'hum' || p.id === 'prime') p.mute = true;
  ok(Math.abs(B.cents(A.virtualPitch(v), s.by.nominal.f / 2)) < 15, 'strike note survives without hum or prime');
  const o = A.render(v, 44100, 3, {}); let mx = 0; for (const x of o) mx = Math.max(mx, Math.abs(x)); ok(mx > 0.05 && mx < 1 && o.every(Number.isFinite), `rendered peak ${mx.toFixed(2)}`);
}
function orders() {
  const B = SN.bell, base = B.PRESETS.church, nom = B.solve(base, null, { only: [4] }).by.nominal.f;
  for (let i = 0; i < 8; i++) {
    const cut = B.rough(base, 4100 + i * 77, i), e0 = B.errors(B.solve(base, cut), B.TARGETS.minor.r, nom);
    const r = B.autoTune(base, cut, B.TARGETS.minor.r, { nominal: nom, removeOnly: true, iters: 30, step: 1e3, fraction: 0.4, ridge: 3e4, stop: 0.5 });
    ok(r.rms < 3 && r.cut.every((v, j) => v >= cut[j] - 1e-12), `bell ${i + 1}: starts ${B.MAIN.map(k => e0[k].toFixed(0)).join(' ')} cents, tuned by cutting only to ${r.rms.toFixed(2)}`);
  }
}
function ringing() {
  const Q = SN.methods, run = g => { let r; do r = g.next(); while (!r.done); return r.value; };
  for (const l of Q.LIB) { const M = Q.method(...l), f = Q.facts(M), named = /(Surprise|Treble Bob|Bob)$/.exec(l[0]); ok(f.truth.ok && f.truth.closed && (!named || l[0] === 'Little Bob' || f.cls === named[1]), `${l[0]} ${Q.STAGES[l[1]]}: ${f.changes} changes, true`); ok(Q.write(Q.parse(Q.writeShort(M.ch), l[1])) === Q.write(M.ch), '  notation round trip'); }
  for (const [nm, n, leads, k] of [['Plain Bob', 5, 12, 3], ['Plain Bob', 6, 60, 3], ['Plain Bob', 6, 60, 5], ['Cambridge Surprise', 6, 30, 3], ['Kent Treble Bob', 6, 30, 3], ['Yorkshire Surprise', 8, 40, 1], ['Plain Bob', 8, 315, 5], ['Grandsire', 7, 90, 5], ['Plain Bob', 10, 63, 1], ['Plain Bob', 12, 55, 1], ['Cambridge Surprise', 12, 33, 1]]) {
    const M = Q.library(n).find(m => m.name === nm), r = run(Q.search(M, leads, k, { rnd: SN.rng(3), tight: n < 7, tries: 30 }));
    // Prove independently of the search, with plain strings.
    const rows = r && Q.ring(M, r.calls).rows.map(Q.show), end = rows && rows.pop(); ok(r && end === rows[0] && new Set(rows).size === rows.length && rows.length === leads * M.len, `composed ${leads * M.len} ${nm} ${Q.STAGES[n]} in ${k} part(s)`);
  }
  for (const [n, s] of [[6, 'treble'], [7, 'plain'], [8, 'treble']]) { const b = run(Q.invent(n, s, { rnd: SN.rng(9), tries: 25000 })); ok(b.length > 2 && b.every(x => x.F.truth.ok), `invented ${b.length} on ${n}: ${b.slice(0, 2).map(x => x.pn).join('  ')}`); }
  for (const [t, n] of [['x13', 6], ['19', 6], ['x', 5], ['', 6], ['x1z', 6]]) { let threw = false; try { Q.parse(t, n); } catch (e) { threw = true; } ok(threw, `rejects “${t}” on ${n}`); }
}
