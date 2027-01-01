/* Strike Note: finite elements for bodies of revolution.
 *
 * A bell is round, so every vibration splits into circumferential harmonics:
 *   radial   u = U(r,z) cos(m a)
 *   axial    w = W(r,z) cos(m a)
 *   hoop     v = V(r,z) sin(m a)
 * That turns a 3D elasticity problem into a small 2D one for each m. The cross
 * section is meshed with one layer of 8-node quadrilaterals. K x = w^2 M x is
 * banded (half bandwidth 23), so a full spectrum takes a few milliseconds.
 */
(function (root) {
  'use strict';
  const SN = root.SN = root.SN || {};

  const HB = 23;              // half bandwidth: 8 nodes of 3 unknowns, less the diagonal
  const W = HB + 1;

  // Bell bronze (about 78% copper, 22% tin).
  const BRONZE = { E: 1.0e11, nu: 0.34, rho: 8650 };

  // ---- Shape functions of the 8-node element, tabulated at the Gauss points.
  // Local nodes: along the profile xi = -1,0,1; through the wall eta = -1 (inside), 0, 1 (outside).
  // Order: (-1,-1) (-1,0) (-1,1) (0,-1) (0,1) (1,-1) (1,0) (1,1)
  const XI = [-1, -1, -1, 0, 0, 1, 1, 1], ET = [-1, 0, 1, -1, 1, -1, 0, 1];
  function shape(x, e) {
    const N = new Float64Array(8), Nx = new Float64Array(8), Ne = new Float64Array(8);
    for (let a = 0; a < 8; a++) {
      const xa = XI[a], ea = ET[a];
      if (xa !== 0 && ea !== 0) {
        N[a] = 0.25 * (1 + x * xa) * (1 + e * ea) * (x * xa + e * ea - 1);
        Nx[a] = 0.25 * xa * (1 + e * ea) * (2 * x * xa + e * ea);
        Ne[a] = 0.25 * ea * (1 + x * xa) * (x * xa + 2 * e * ea);
      } else if (xa === 0) {
        N[a] = 0.5 * (1 - x * x) * (1 + e * ea);
        Nx[a] = -x * (1 + e * ea);
        Ne[a] = 0.5 * (1 - x * x) * ea;
      } else {
        N[a] = 0.5 * (1 + x * xa) * (1 - e * e);
        Nx[a] = 0.5 * xa * (1 - e * e);
        Ne[a] = -e * (1 + x * xa);
      }
    }
    return { N, Nx, Ne };
  }
  const g2 = 1 / Math.sqrt(3), g3 = Math.sqrt(0.6);
  const GK = [], GM = [];
  for (const x of [-g2, g2]) for (const e of [-g2, g2]) GK.push({ w: 1, ...shape(x, e) });
  for (const [x, wx] of [[-g3, 5 / 9], [0, 8 / 9], [g3, 5 / 9]])
    for (const [e, we] of [[-g3, 5 / 9], [0, 8 / 9], [g3, 5 / 9]]) GM.push({ w: wx * we, ...shape(x, e) });

  const Nr = new Float64Array(8), Nz = new Float64Array(8);
  /** Position, Jacobian and spatial derivatives at a Gauss point. */
  function geom(g, r, z) {
    let R = 0, rx = 0, re = 0, zx = 0, ze = 0;
    for (let a = 0; a < 8; a++) {
      R += g.N[a] * r[a];
      rx += g.Nx[a] * r[a]; re += g.Ne[a] * r[a];
      zx += g.Nx[a] * z[a]; ze += g.Ne[a] * z[a];
    }
    const J = rx * ze - re * zx;
    for (let a = 0; a < 8; a++) {
      Nr[a] = (ze * g.Nx[a] - zx * g.Ne[a]) / J;
      Nz[a] = (-re * g.Nx[a] + rx * g.Ne[a]) / J;
    }
    geom.R = R; geom.J = Math.abs(J); geom.signed = J;
  }

  function lame(mat) {
    const mu = mat.E / (2 * (1 + mat.nu));
    return { mu, la: mat.E * mat.nu / ((1 + mat.nu) * (1 - 2 * mat.nu)) };
  }

  /** Element stiffness and mass (24x24, row-major) for harmonic m. */
  function element(r, z, m, mat, Ke, Me) {
    Ke.fill(0); Me.fill(0);
    const { mu, la } = lame(mat), c = la + 2 * mu;
    for (const g of GK) {
      geom(g, r, z);
      const R = geom.R, wt = g.w * geom.J * R;
      for (let a = 0; a < 8; a++) {
        const ar = Nr[a], az = Nz[a], an = g.N[a] / R;
        const aVr = ar - an;                           // d/dr - 1/r acting on V
        for (let b = 0; b < 8; b++) {
          const br = Nr[b], bz = Nz[b], bn = g.N[b] / R, bVr = br - bn;
          const i = a * 3, j = b * 3;
          // unknown order per node: U, W, V
          Ke[i * 24 + j] += wt * (c * (ar * br + an * bn) + la * (ar * bn + an * br) + mu * (az * bz + m * m * an * bn));
          Ke[i * 24 + j + 1] += wt * (la * (ar + an) * bz + mu * az * br);
          Ke[i * 24 + j + 2] += wt * m * (c * an * bn + la * ar * bn - mu * an * bVr);
          Ke[(i + 1) * 24 + j] += wt * (la * az * (br + bn) + mu * ar * bz);
          Ke[(i + 1) * 24 + j + 1] += wt * (c * az * bz + mu * (ar * br + m * m * an * bn));
          Ke[(i + 1) * 24 + j + 2] += wt * m * (la * az * bn - mu * an * bz);
          Ke[(i + 2) * 24 + j] += wt * m * (c * an * bn + la * an * br - mu * aVr * bn);
          Ke[(i + 2) * 24 + j + 1] += wt * m * (la * an * bz - mu * az * bn);
          Ke[(i + 2) * 24 + j + 2] += wt * (c * m * m * an * bn + mu * (aVr * bVr + az * bz));
        }
      }
    }
    for (const g of GM) {
      geom(g, r, z);
      const wt = g.w * geom.J * geom.R * mat.rho;
      for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) {
        const v = wt * g.N[a] * g.N[b];
        for (let d = 0; d < 3; d++) Me[(a * 3 + d) * 24 + b * 3 + d] += v;
      }
    }
  }

  /** x'Kx and x'Mx of one element without forming matrices. Used for sensitivities. */
  function energy(r, z, m, mat, x) {
    const { mu, la } = lame(mat);
    let k = 0, ms = 0;
    for (const g of GK) {
      geom(g, r, z);
      const R = geom.R;
      let ur = 0, uz = 0, u = 0, wr = 0, wz = 0, w = 0, vr = 0, vz = 0, v = 0;
      for (let a = 0; a < 8; a++) {
        const U = x[a * 3], Wq = x[a * 3 + 1], V = x[a * 3 + 2], n = g.N[a];
        ur += Nr[a] * U; uz += Nz[a] * U; u += n * U;
        wr += Nr[a] * Wq; wz += Nz[a] * Wq; w += n * Wq;
        vr += Nr[a] * V; vz += Nz[a] * V; v += n * V;
      }
      const et = (u + m * v) / R, tr = ur + wz + et;
      const s1 = uz + wr, s2 = -m * u / R + vr - v / R, s3 = vz - m * w / R;
      k += g.w * geom.J * R * (la * tr * tr + 2 * mu * (ur * ur + wz * wz + et * et) + mu * (s1 * s1 + s2 * s2 + s3 * s3));
    }
    for (const g of GM) {
      geom(g, r, z);
      let u = 0, w = 0, v = 0;
      for (let a = 0; a < 8; a++) { u += g.N[a] * x[a * 3]; w += g.N[a] * x[a * 3 + 1]; v += g.N[a] * x[a * 3 + 2]; }
      ms += g.w * geom.J * geom.R * mat.rho * (u * u + w * w + v * v);
    }
    return [k, ms];
  }

  /**
   * Mesh from stations. Station s (0..2ne) has an inside and an outside point;
   * even stations also carry a mid-wall node.
   */
  function mesh(inR, inZ, outR, outZ) {
    const ns = inR.length, ne = (ns - 1) / 2;
    const nn = ne * 5 + 3;
    const R = new Float64Array(nn), Z = new Float64Array(nn);
    const nodeOf = [];                              // [inside, mid|-1, outside] per station
    let k = 0;
    for (let s = 0; s < ns; s++) {
      if (s % 2 === 0) {
        nodeOf.push([k, k + 1, k + 2]);
        R[k] = inR[s]; Z[k] = inZ[s];
        R[k + 1] = (inR[s] + outR[s]) / 2; Z[k + 1] = (inZ[s] + outZ[s]) / 2;
        R[k + 2] = outR[s]; Z[k + 2] = outZ[s]; k += 3;
      } else {
        nodeOf.push([k, -1, k + 1]);
        R[k] = inR[s]; Z[k] = inZ[s]; R[k + 1] = outR[s]; Z[k + 1] = outZ[s]; k += 2;
      }
    }
    return { R, Z, ne, nn, ns, nodeOf };
  }

  const er = new Float64Array(8), ez = new Float64Array(8);
  function elemCoords(M, e) { for (let a = 0; a < 8; a++) { er[a] = M.R[e * 5 + a]; ez[a] = M.Z[e * 5 + a]; } }

  /** True when no element is folded over. */
  function valid(M) {
    let sign = 0;
    for (let e = 0; e < M.ne; e++) {
      elemCoords(M, e);
      for (const g of GM) {
        geom(g, er, ez);
        if (!(geom.R > 0)) return false;
        const s = Math.sign(geom.signed);
        if (!s || (sign && s !== sign)) return false;
        sign = s;
      }
    }
    return true;
  }

  const Ke = new Float64Array(576), Me = new Float64Array(576);

  /**
   * Lowest nq modes for harmonic m, by subspace iteration on banded matrices.
   * The last station can be clamped (crown bolted to the headstock).
   */
  function modes(M, m, nq, opt) {
    opt = opt || {};
    const mat = opt.mat || BRONZE, n = M.nn * 3;
    const K = new Float64Array(n * W), Mb = new Float64Array(n * W);   // lower band, row i: columns i-HB..i
    for (let e = 0; e < M.ne; e++) {
      elemCoords(M, e);
      element(er, ez, m, mat, Ke, Me);
      const o = e * 15;
      for (let i = 0; i < 24; i++) for (let j = 0; j <= i; j++) {
        const at = (o + i) * W + HB + j - i;
        K[at] += Ke[i * 24 + j]; Mb[at] += Me[i * 24 + j];
      }
    }
    if (opt.clamp) {
      for (const nd of M.nodeOf[M.ns - 1]) for (let d = 0; d < 3; d++) {
        const i = nd * 3 + d;
        for (let j = 0; j < W; j++) { K[i * W + j] = 0; Mb[i * W + j] = 0; }
        for (let r = i + 1; r < Math.min(n, i + W); r++) { K[r * W + HB + i - r] = 0; Mb[r * W + HB + i - r] = 0; }
        K[i * W + HB] = 1; Mb[i * W + HB] = 1e-30;
      }
    }
    // A little diagonal shift keeps free bodies (rigid motion at m = 0, 1) factorable.
    const L = K.slice();
    if (opt.shift) for (let i = 0; i < n * W; i++) L[i] += opt.shift * Mb[i];
    // Banded Cholesky, in place.
    for (let i = 0; i < n; i++) {
      const lo = Math.max(0, i - HB);
      for (let j = lo; j <= i; j++) {
        let s = L[i * W + HB + j - i];
        const from = Math.max(lo, j - HB);
        const ri = i * W + HB - i, rj = j * W + HB - j;
        for (let k = from; k < j; k++) s -= L[ri + k] * L[rj + k];
        if (i === j) { if (!(s > 0)) return null; L[ri + i] = Math.sqrt(s); }
        else L[ri + j] = s / L[rj + j];
      }
    }
    const q = Math.max(nq + 3, 5);
    let X = [];
    const warm = opt.start && opt.start.length === q && opt.start[0].length === n ? opt.start : null;
    let seed = 12345;
    for (let c = 0; c < q; c++) {
      if (warm) { X.push(warm[c].slice()); continue; }
      const v = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        const t = i / n;
        v[i] = Math.cos((c + 0.5) * Math.PI * t + (i % 3)) + 0.05 * (seed / 0x7fffffff - 0.5);
      }
      X.push(v);
    }
    const mul = (B, x, y) => {
      y.fill(0);
      for (let i = 0; i < n; i++) {
        const lo = Math.max(0, i - HB), ri = i * W + HB - i;
        let s = B[ri + i] * x[i];
        const xi = x[i];
        for (let j = lo; j < i; j++) { const b = B[ri + j]; s += b * x[j]; y[j] += b * xi; }
        y[i] += s;
      }
    };
    let lam = new Float64Array(q).fill(0), iters = 0;
    const MX = X.map(() => new Float64Array(n));
    for (let it = 0; it < 60; it++) {
      iters++;
      // Y = K^-1 M X; reduced matrices A = Y'KY = Y'MX and B = Y'MY.
      const Y = [];
      for (let c = 0; c < q; c++) {
        mul(Mb, X[c], MX[c]);
        const y = MX[c].slice();
        for (let i = 0; i < n; i++) {
          const ri = i * W + HB - i; let s = y[i];
          for (let k = Math.max(0, i - HB); k < i; k++) s -= L[ri + k] * y[k];
          y[i] = s / L[ri + i];
        }
        for (let i = n - 1; i >= 0; i--) {
          const ri = i * W + HB - i, v = y[i] / L[ri + i]; y[i] = v;
          for (let k = Math.max(0, i - HB); k < i; k++) y[k] -= L[ri + k] * v;
        }
        Y.push(y);
      }
      const A = [], B = [], t = new Float64Array(n);
      for (let i = 0; i < q; i++) { A.push(new Float64Array(q)); B.push(new Float64Array(q)); }
      for (let c = 0; c < q; c++) {
        mul(Mb, Y[c], t);
        for (let d = 0; d < q; d++) {
          let a = 0, b = 0; const yd = Y[d], mx = MX[c];
          for (let i = 0; i < n; i++) { a += yd[i] * mx[i]; b += yd[i] * t[i]; }
          A[d][c] = a; B[d][c] = b;
        }
      }
      const { vals, vecs } = smallEig(A, B, q);
      const Xn = [];
      for (let c = 0; c < q; c++) {
        const v = new Float64Array(n);
        for (let d = 0; d < q; d++) { const f = vecs[d][c], y = Y[d]; for (let i = 0; i < n; i++) v[i] += f * y[i]; }
        Xn.push(v);
      }
      X = Xn;
      let worst = 0;
      for (let c = 0; c < nq; c++) worst = Math.max(worst, Math.abs(vals[c] - lam[c]) / Math.abs(vals[c]));
      lam = vals;
      if (worst < (opt.tol || 1e-9)) break;
    }
    const out = [];
    for (let c = 0; c < nq; c++) {
      const l = lam[c] - (opt.shift || 0);
      out.push({ m, k: c, lambda: l, f: Math.sqrt(Math.max(l, 0)) / (2 * Math.PI), x: X[c] });   // x'Mx = 1
    }
    out.basis = X; out.iters = iters;
    return out;
  }

  /** Small dense generalised symmetric eigenproblem, by Cholesky and Jacobi. */
  function smallEig(A, B, q) {
    const L = [];
    for (let i = 0; i < q; i++) {
      L.push(new Float64Array(q));
      for (let j = 0; j <= i; j++) {
        let s = (B[i][j] + B[j][i]) / 2;
        for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
        L[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-300)) : s / L[j][j];
      }
    }
    const C = [];
    for (let i = 0; i < q; i++) { C.push(new Float64Array(q)); for (let j = 0; j < q; j++) C[i][j] = (A[i][j] + A[j][i]) / 2; }
    for (let c = 0; c < q; c++) for (let i = 0; i < q; i++) { let s = C[i][c]; for (let k = 0; k < i; k++) s -= L[i][k] * C[k][c]; C[i][c] = s / L[i][i]; }
    for (let r = 0; r < q; r++) for (let i = 0; i < q; i++) { let s = C[r][i]; for (let k = 0; k < i; k++) s -= L[i][k] * C[r][k]; C[r][i] = s / L[i][i]; }
    const V = []; for (let i = 0; i < q; i++) { V.push(new Float64Array(q)); V[i][i] = 1; }
    for (let sweep = 0; sweep < 40; sweep++) {
      let off = 0, dg = 0;
      for (let i = 0; i < q; i++) { dg += C[i][i] * C[i][i]; for (let j = 0; j < i; j++) off += C[i][j] * C[i][j]; }
      if (off < 1e-26 * dg) break;
      for (let p = 0; p < q; p++) for (let r = p + 1; r < q; r++) {
        if (Math.abs(C[p][r]) < 1e-300) continue;
        const th = (C[r][r] - C[p][p]) / (2 * C[p][r]);
        const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < q; k++) { const a = C[k][p], b = C[k][r]; C[k][p] = c * a - s * b; C[k][r] = s * a + c * b; }
        for (let k = 0; k < q; k++) { const a = C[p][k], b = C[r][k]; C[p][k] = c * a - s * b; C[r][k] = s * a + c * b; }
        for (let k = 0; k < q; k++) { const a = V[k][p], b = V[k][r]; V[k][p] = c * a - s * b; V[k][r] = s * a + c * b; }
      }
    }
    for (let c = 0; c < q; c++) for (let i = q - 1; i >= 0; i--) { let s = V[i][c]; for (let k = i + 1; k < q; k++) s -= L[k][i] * V[k][c]; V[i][c] = s / L[i][i]; }
    const order = Array.from({ length: q }, (_, i) => i).sort((a, b) => C[a][a] - C[b][b]);
    return { vals: Float64Array.from(order, i => C[i][i]), vecs: V.map(row => Float64Array.from(order, i => row[i])) };
  }

  /** Relative frequency change of a mode when element e takes new coordinates: (dK - lambda dM) / 2 lambda. */
  function elementTerm(M, e, mode, mat) {
    elemCoords(M, e);
    const x = mode.x.subarray(e * 15, e * 15 + 24);
    const [k, ms] = energy(er, ez, mode.m, mat || BRONZE, x);
    return k - mode.lambda * ms;
  }

  /** Mass of the solid (kg). */
  function mass(M, mat) {
    let s = 0;
    for (let e = 0; e < M.ne; e++) { elemCoords(M, e); for (const g of GM) { geom(g, er, ez); s += g.w * geom.J * geom.R; } }
    return s * 2 * Math.PI * (mat || BRONZE).rho;
  }

  SN.fem = { BRONZE, mesh, modes, valid, mass, elementTerm };
})(typeof globalThis !== 'undefined' ? globalThis : this);
