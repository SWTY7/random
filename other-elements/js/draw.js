/* Pictures: the atom, its orbitals, its spectrum, and the ionisation chart. */
(function (root) {
  'use strict';
  const LC = { s: [244, 193, 93], p: [79, 195, 181], d: [169, 139, 240], f: [240, 113, 143], g: [106, 169, 247], h: [181, 214, 107] };
  const css = c => `rgb(${c.join(',')})`;

  /** Shape of the symmetric orbital with angular momentum l, sliced through its axis, in D dimensions. */
  function zonal(D, l) {
    if (D === 2) return c => Math.cos(l * Math.acos(Math.max(-1, Math.min(1, c))));
    const a = (D - 2) / 2, raw = x => { let p = 1, q = 2 * a * x; if (!l) return 1; for (let n = 2; n <= l; n++) [p, q] = [q, (2 * x * (n + a - 1) * q - (n + 2 * a - 2) * p) / n]; return q; }, top = raw(1);
    return x => raw(x) / top;
  }
  const sample = (P, arr, r) => { const q = (Math.log(r) - P.x0) / P.h; if (q < 0) return arr[0]; const i = Math.floor(q); return i >= P.N - 1 ? 0 : arr[i] + (arr[i + 1] - arr[i]) * (q - i); };
  function reach(P, arr, cut) { const m = arr.reduce((a, b) => Math.max(a, Math.abs(b)), 0); let i = P.N - 1; while (i > 0 && Math.abs(arr[i]) < m * cut) i--; return Math.exp(P.x0 + i * P.h); }

  function atom(cv, P, D, pick) {
    const ctx = cv.getContext('2d'), n = cv.width / 2, img = ctx.createImageData(n, n), R = OE.rng(7);
    let rmax;
    if (pick) {
      const sh = P.shells.find(s => s.k === pick), w = zonal(D, sh.l);
      rmax = reach(P, sh.rho, 0.004);
      const lo = rmax * 1e-3, N = [];
      let top = 0;
      // Weight by r^((D-1)/2): what is drawn is where the electron would be found, not the spike at the centre.
      for (let k = 0; k <= 400; k++) { const r = Math.max(lo, rmax * k / 400); N.push(sample(P, sh.R, r) * Math.pow(r, (D - 1) / 2)); top = Math.max(top, Math.abs(N[k])); }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = (i + 0.5) / n * 2 - 1, y = 1 - (j + 0.5) / n * 2, d = Math.hypot(x, y), o = 4 * (j * n + i); let v = 0;
        if (d < 1) v = N[Math.min(400, Math.round(d * 400))] / top * w(y / Math.max(d, 1e-6));
        const c = v > 0 ? [255, 186, 92] : [96, 168, 255], a = Math.pow(Math.abs(v), 0.8) * (0.82 + 0.3 * R());
        img.data[o] = 8 + c[0] * a; img.data[o + 1] = 7 + c[1] * a; img.data[o + 2] = 11 + c[2] * a; img.data[o + 3] = 255;
      }
    } else {
      rmax = Math.max(...P.shells.map(s => reach(P, s.rho, 0.02)));
      const tops = P.shells.map(s => Math.max(...s.rho)), K = 500, prof = [];
      for (let k = 0; k <= K; k++) { const r = rmax * Math.pow(Math.max(0.5, k) / K, 3), c = [0, 0, 0]; P.shells.forEach((s, m) => { const v = Math.pow(sample(P, s.rho, r) / tops[m], 1.6) * (0.35 + 0.65 * Math.min(1, s.q / 6)), col = LC[s.k.slice(-1)]; for (let q = 0; q < 3; q++) c[q] += v * col[q]; }); prof.push(c); }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const d = Math.hypot((i + 0.5) / n * 2 - 1, (j + 0.5) / n * 2 - 1), o = 4 * (j * n + i), g = 0.55 + 0.6 * R(), c = d < 1 ? prof[Math.round(d * K)] : [0, 0, 0];
        for (let q = 0; q < 3; q++) img.data[o + q] = [8, 7, 11][q] + c[q] * 0.75 * g;
        img.data[o + 3] = 255;
      }
    }
    const t = document.createElement('canvas'); t.width = t.height = n; t.getContext('2d').putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.drawImage(t, 0, 0, cv.width, cv.height);
    if (!pick) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(n, n, 3, 0, 7); ctx.fill(); }
    return rmax;
  }

  function spectrum(e, scale) {
    const W = 560, X = nm => (nm - 380) / 370 * W; let s = `<svg class="spec" viewBox="0 0 ${W} 78" role="img" aria-label="Emission spectrum"><defs><filter id="bl" x="-200%" width="500%"><feGaussianBlur stdDeviation="2.5 0"/></filter></defs><rect width="${W}" height="54" rx="5" fill="#08070b"/>`;
    const L = e.lines.map(q => [q[0] * scale, ...q]).filter(q => q[0] > 380 && q[0] < 750 && OE.glow(e, scale)), top = Math.max(...L.map(q => q[2]), 1e-9);
    for (const [nm, , w, up, low] of L) {
      const c = css(OE.lineRGB(nm)), a = Math.max(0.12, Math.pow(w / top, 0.4));
      s += `<g opacity="${a.toFixed(2)}"><rect x="${X(nm) - 3}" width="6" height="54" fill="${c}" filter="url(#bl)"/><rect x="${X(nm) - 1}" width="2" height="54" fill="${c}"/><title>${(nm / scale).toFixed(0)} nm, ${up} to ${low}</title></g>`;
    }
    if (!L.length) s += `<text x="${W / 2}" y="32" text-anchor="middle" font-size="14">nothing ${scale === 1 ? 'our eyes' : 'local eyes'} can see</text>`;
    for (let nm = 400; nm <= 700; nm += 100) s += `<text x="${X(nm)}" y="72" font-size="12" text-anchor="middle">${Math.round(nm / scale)} nm</text>`;
    return s + '</svg>';
  }

  /** Ionisation chart. opts: rows, colour(e), name(e), measured, sel, hide, breaks, width */
  function chart(els, o) {
    const W = o.width || 1180, H = 230, L = 46, B = 26, T = 14, n = Math.max(els.length, o.min || 1);
    const val = e => e.I * OE.EV, max = Math.max(...els.map(val), ...(o.measured || [])), min = Math.min(...els.map(val));
    const log = max / min > 14, lo = Math.log(min * 0.85), hi = Math.log(max * 1.08);
    const X = z => L + (z - 0.5) / n * (W - L - 8), Y = v => log ? T + (hi - Math.log(v)) / (hi - lo) * (H - T - B) : T + (1 - v / (max * 1.06)) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" data-n="${n}" data-l="${L}" data-w="${W}">`;
    const ticks = log ? [0.1, 0.3, 1, 3, 10, 30, 100, 300, 1000, 3000].filter(v => v > min * 0.85 && v < max * 1.08) : (() => { const st = [1, 2, 5, 10, 20].find(q => max / q < 6) || 50, a = []; for (let v = 0; v < max * 1.05; v += st) a.push(v); return a; })();
    for (const v of ticks) s += `<line x1="${L}" x2="${W - 8}" y1="${Y(v)}" y2="${Y(v)}" stroke="#2c2637"/><text x="${L - 7}" y="${Y(v) + 4}" font-size="12" text-anchor="end">${v}</text>`;
    s += `<text x="${L}" y="${T - 2}" font-size="12">eV</text>`;
    for (const z of o.breaks || []) s += `<line x1="${X(z + 0.5)}" x2="${X(z + 0.5)}" y1="${T}" y2="${H - B}" stroke="${o.breakColour || '#4b4160'}" stroke-dasharray="${o.breakDash || '3 4'}" stroke-width="${o.breakDash ? 2 : 1}"/>`;
    const path = (arr) => arr.map((v, i) => v === null ? '' : `${i && arr[i - 1] !== null ? 'L' : 'M'}${X(i + 1).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
    if (o.measured) s += `<path d="${path(o.measured.slice(0, els.length))}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-dasharray="4 3"/>`;
    s += `<path d="${path(els.map(e => o.hide === e.Z ? null : val(e)))}" fill="none" stroke="#7b7090" stroke-width="1.5"/>`;
    for (const e of els) {
      if (o.hide === e.Z) { s += `<rect x="${X(e.Z) - 9}" width="18" y="${T}" height="${H - T - B}" fill="#f2b04a" opacity=".14"/>`; if (o.guess) s += `<line x1="${X(e.Z) - 11}" x2="${X(e.Z) + 11}" y1="${Y(o.guess)}" y2="${Y(o.guess)}" stroke="#f2b04a" stroke-width="3"/>`; continue; }
      s += `<circle data-z="${e.Z}" cx="${X(e.Z)}" cy="${Y(val(e))}" r="${o.sel === e.Z ? 6.5 : Math.min(4.6, 260 / n)}" fill="${o.colour(e)}" ${o.sel === e.Z ? 'stroke="#fff" stroke-width="2"' : ''} style="cursor:pointer"><title>${o.name(e)}: ${val(e).toFixed(1)} eV</title></circle>`;
    }
    const step = n > 70 ? 10 : n > 24 ? 5 : 1;
    for (let z = step === 1 ? 1 : step; z <= n; z += step) s += `<text x="${X(z)}" y="${H - 7}" font-size="12" text-anchor="middle">${z}</text>`;
    return s + '</svg>';
  }
  root.Draw = { atom, spectrum, chart, LC, css };
})(this);
