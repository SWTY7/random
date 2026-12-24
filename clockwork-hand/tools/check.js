// Usage: node tools/check.js   (about 10 s)
'use strict';
require('../js/kin.js'); require('../js/art.js');
const K = CH.kin, A = CH.art, G = K.G; let bad = 0; const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) { bad++; process.exitCode = 1; } };
let w = 0; for (let x = -36; x <= 36; x += 3) for (let y = 72; y <= 124; y += 4) { const p = K.forward(K.inverse(x, y, 0), K.inverse(x, y, 1)); w = Math.max(w, Math.hypot(p.x - x, p.y - y)); } ok(w < 1e-9, 'arms reach every point of the paper and come back to it');
// A round cam under a roller: rest height is radius plus roller, wherever it touches.
ok(Math.abs(K.rest(new Float64Array(K.NB).fill(50), 1.234, 4) - 54) < 1e-6, 'roller on a plain disc');
for (const n in A.ART) { const f = K.fit(A.ART[n], {}), M = K.build(A.ART[n], f); ok(f.ok && M.worst < 0.35 && M.steep <= 50, `${n}: ${f.R0} mm cams, worst miss ${M.worst.toFixed(3)} mm, ${M.steep.toFixed(0)}°`); }
const big = K.build(A.ART.Snowflake, { R0: 60, q: 8 }), small = K.build(A.ART.Snowflake, { R0: 60, q: 1.5 }); ok(big.worst > 1 && small.worst < 0.1, `big rollers lose detail (${big.worst.toFixed(2)} against ${small.worst.toFixed(2)} mm)`);
let last = 99; for (const R0 of [50, 80, 120]) { const s = K.build(A.ART.Cat, { R0 }).steep; ok(s < last, `cat at ${R0} mm pushes at ${s.toFixed(0)}°`); last = s; }
const H = K.build(A.ART.Heart, { R0: 70, q: 2 }); w = 0; for (let j = 0; j < K.NB; j++) w = Math.max(w, Math.abs(H.cams[0].r[j] - H.cams[1].r[((K.NB / 2 - j) % K.NB + K.NB) % K.NB])); ok(w < 0.4, `the heart's cams mirror each other (within ${w.toFixed(2)} mm)`);
for (const ch in A.FONT) { const t = A.text(ch); ok(t.length && t.every(s => s.length > 1 && s.every(p => p.every(Number.isFinite))), 'letter ' + ch); }
const flip = s => s.map(p => p.map(q => [-q[0], q[1]])); ok(A.same(flip(A.ART.Heart), A.ART.Heart) && !A.same(flip(A.ART.Bird), A.ART.Bird), 'reflections that look the same are recognised');
const names = Object.keys(A.ART); let twins = 0; names.forEach((a, i) => names.slice(i + 1).forEach(b => { if (A.same(A.ART[a], A.ART[b])) twins++; })); ok(!twins, 'every drawing is distinct');
console.log(bad ? 'FAILED' : 'All checks passed.');
