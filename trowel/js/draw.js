/* Drawing: the trench from above, sections, the matrix, finds, and the site as it was. */
(function (root) {
  'use strict';
  const { W, H, SOIL, CELL } = TR, S = 13, PW = W * S, PH = H * S;
  const n1 = TR.noise2(11), n2 = TR.noise2(23), n3 = TR.noise2(37);
  // Ragged edges: each pixel looks up a slightly displaced square.
  const look = new Uint16Array(PW * PH), tex = new Float32Array(PW * PH), stone = new Float32Array(PW * PH);
  for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
    const u = x / S, v = y / S, X = Math.max(0, Math.min(W - 1, Math.floor(u + 0.62 * n1(u * 1.1, v * 1.1) + 0.2 * n2(u * 4, v * 4)))), Y = Math.max(0, Math.min(H - 1, Math.floor(v + 0.62 * n1(u * 1.1 + 50, v * 1.1) + 0.2 * n2(u * 4 + 50, v * 4))));
    look[y * PW + x] = Y * W + X; tex[y * PW + x] = 0.6 * n3(u * 2.4, v * 2.4) + 0.4 * n2(u * 7, v * 7); stone[y * PW + x] = n1(u * 2.1 + 9, v * 2.1);
  }
  function soilPixel(c, x, y, t, st) {
    const [col, kind] = SOIL[c.soil]; let k = 1 + 0.08 * t + 0.035 * Math.sin(c.id * 2.4), add = 0;
    if (kind === 1 && st > 0.42) { k = 1.12 + 0.25 * (st - 0.42); add = 14; }
    if (kind === 2) { if (st > 0.55 && t > 0) k *= 0.62; else if (st < -0.6) { k *= 1.12; add = 10; } }
    if (kind === 3) k += 0.05 * Math.sin((y + 5 * t) * 0.9);
    if (kind === 4) { const row = Math.floor(y / 11), ox = (row % 2) * 9, jx = (x + ox) % 19, jy = y % 11; if (jx < 2 || jy < 2) k *= 0.72; else k *= 0.95 + 0.1 * Math.sin(row * 7 + Math.floor((x + ox) / 19) * 3); }
    if (kind === 5) k += 0.05 * st;
    if (kind === 6 && st > 0.5) { k = 1.2; add = 30; }
    return [col[0] * k + add, col[1] * k + add, col[2] * k + add];
  }

  function plan(cv, D, site, o) {
    if (cv.width !== PW) { cv.width = PW; cv.height = PH; }
    const ctx = cv.getContext('2d'), img = ctx.createImageData(PW, PH), id = new Int16Array(W * H), z = new Float32Array(W * H), d = img.data;
    for (let i = 0; i < W * H; i++) { const e = D.top(i); id[i] = e ? e.c : 0; z[i] = e ? e.t : 0; }
    for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
      const p = y * PW + x, i = look[p], c = id[i], q = p * 4;
      let [r, g, b] = soilPixel(site.ctx[c], x, y, tex[p], stone[p]);
      const gx = i % W, gy = (i / W) | 0, l = gx > 0 ? z[i - 1] : z[i], u = gy > 0 ? z[i - W] : z[i], rr = gx < W - 1 ? z[i + 1] : z[i], dn = gy < H - 1 ? z[i + W] : z[i];
      const sh = Math.max(0.42, Math.min(1.28, 1 + (z[i] * 2 - l - u) * 0.55 + (rr + dn - 2 * z[i]) * -0.12 + (z[i] - 2.33) * 0.16));
      let k = sh;
      if (x > 0 && id[look[p - 1]] !== c || y > 0 && id[look[p - PW]] !== c) k *= 0.72;
      if (o.sel === c && c) { r = r * 0.8 + 52; g = g * 0.8 + 40; if (x > 1 && id[look[p - 2]] !== c || y > 1 && id[look[p - 2 * PW]] !== c || x < PW - 2 && id[look[p + 2]] !== c || y < PH - 2 && id[look[p + 2 * PW]] !== c) { r = 255; g = 236; b = 120; k = 1; } }
      d[q] = r * k; d[q + 1] = g * k; d[q + 2] = b * k; d[q + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    // numbers, on the visible square nearest each context's middle
    const m = new Map(); for (let i = 0; i < W * H; i++) { const a = m.get(id[i]) || [0, 0, 0]; a[0] += i % W; a[1] += (i / W) | 0; a[2]++; m.set(id[i], a); }
    ctx.font = '600 15px ui-sans-serif, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const put = [], near = (x, y) => put.some(q => Math.abs(q[0] - x) < 42 && Math.abs(q[1] - y) < 23);
    for (const [c, a] of m) { if (a[2] < 5) continue; const cx = a[0] / a[2], cy = a[1] / a[2]; let best = 1e9, bi = 0; for (let i = 0; i < W * H; i++) if (id[i] === c) { const e = Math.hypot(i % W - cx, ((i / W) | 0) - cy) - (i % W > 2 && i % W < W - 3 && id[i - 1] === c && id[i + 1] === c ? 2.5 : 0) + (near((i % W + 0.5) * S, (((i / W) | 0) + 0.5) * S) ? 12 : 0); if (e < best) { best = e; bi = i; } } put.push([(bi % W + 0.5) * S, (((bi / W) | 0) + 0.5) * S]); tag(ctx, site.ctx[c].num, ...put[put.length - 1], c === o.sel); }
    if (o.line) { const [a, b] = o.line; ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(a[0] * S, a[1] * S); ctx.lineTo(b[0] * S, b[1] * S); ctx.stroke(); ctx.strokeStyle = '#a3302a'; ctx.lineWidth = 2.5; ctx.stroke(); for (const [q, t] of [[a, 'A'], [b, 'B']]) tag(ctx, t, q[0] * S, q[1] * S, true); }
    // scale bar
    ctx.fillStyle = '#fff'; ctx.fillRect(14, PH - 24, 8 * S, 9); ctx.fillStyle = '#1d2a2c'; ctx.fillRect(14, PH - 24, 4 * S, 9); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.lineWidth = 3; ctx.strokeStyle = '#1d2a2c'; ctx.strokeText('2 m', 14 + 8 * S + 6, PH - 19); ctx.fillText('2 m', 14 + 8 * S + 6, PH - 19);
    return id;
  }
  function tag(ctx, t, x, y, on) { const w = ctx.measureText(t).width + 9; ctx.fillStyle = on ? '#ffe978' : 'rgba(250,250,244,.88)'; ctx.fillRect(x - w / 2, y - 10, w, 20); ctx.fillStyle = '#1d2a2c'; ctx.fillText(t, x, y + 1); }

  /** A vertical cut from A to B, heights exaggerated. Returns the contexts in it. */
  function section(cv, cols, site, line) {
    const [a, b] = line, len = Math.hypot(b[0] - a[0], b[1] - a[1]), w = 900, zx = w / len, zs = 128, hi = 3.15, lo = 0.55, h = Math.round((hi - lo) * zs); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(w, h), seen = new Map(), own = new Int16Array(w * h).fill(-1);
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
      const jx = x + 4 * n1(x / 22, y / 14) + 2 * n2(x / 6, y / 6), jy = y + 3 * n1(x / 24 + 30, y / 16) + 1.2 * n2(x / 6 + 9, y / 6), t = Math.max(0, Math.min(0.999, jx / w)), X = Math.max(0, Math.min(W - 1, Math.floor(a[0] + (b[0] - a[0]) * t))), Y = Math.max(0, Math.min(H - 1, Math.floor(a[1] + (b[1] - a[1]) * t))), z = hi - jy / zs, col = cols[Y * W + X], q = 4 * (y * w + x);
      const e = col.find(s => z >= s.b && z < s.t); if (!e) { img.data.set([233, 239, 236, 255], q); continue; }
      own[y * w + x] = e.c; const s = seen.get(e.c) || [0, 0, 0]; s[0] += x; s[1] += y; s[2]++; seen.set(e.c, s);
      const p = soilPixel(site.ctx[e.c], x, y, n3(x / 7, y / 7), n1(x / 7 + 9, y / 7)); img.data.set([p[0], p[1], p[2], 255], q);
    }
    for (let y = 1; y < h; y++) for (let x = 1; x < w; x++) { const p = y * w + x; if (own[p] !== own[p - 1] || own[p] !== own[p - w]) img.data.set([40, 44, 40, 255], p * 4); }
    ctx.putImageData(img, 0, 0); ctx.font = '600 15px ui-sans-serif, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const put = []; for (const [c, s] of seen) { if (s[2] < 130) continue; const cx = s[0] / s[2], cy = s[1] / s[2]; let best = 1e9, bx = 0, by = 0; for (let y = 6; y < h - 6; y += 3) for (let x = 16; x < w - 16; x += 4) if (own[y * w + x] === c) { const e = Math.hypot(x - cx, (y - cy) * 2) + (put.some(q => Math.abs(q[0] - x) < 40 && Math.abs(q[1] - y) < 21) ? 260 : 0); if (e < best) { best = e; bx = x; by = y; } } if (best < 1e9) put.push([bx, by]), tag(ctx, site.ctx[c].num, bx, by, false); }
    tag(ctx, 'A', 12, 14, true); tag(ctx, 'B', w - 12, 14, true);
    return seen;
  }

  // ---------- finds ----------
  const rgb = c => `rgb(${c.map(v => Math.round(Math.max(0, Math.min(255, v)))).join(',')})`;
  function pot(w, size, sherd) {
    const f = w.form, t = 50 * f.tall, B = 22 * f.belly + 6, N = 22 * f.neck, R = 22 * f.rim, F = 20 * f.foot, y0 = 58 - t;
    const side = s => `C${32 + s * R * 0.9} ${y0 + t * 0.12},${32 + s * N} ${y0 + t * 0.1},${32 + s * N} ${y0 + t * 0.22} S${32 + s * B} ${y0 + t * 0.35},${32 + s * B} ${y0 + t * 0.55} S${32 + s * F} ${y0 + t * 0.95},${32 + s * F} 58`;
    const d = `M${32 + R} ${y0} ${side(1)} L${32 - F} 58 ` + `C${32 - F} ${y0 + t * 0.9},${32 - B} ${y0 + t * 0.78},${32 - B} ${y0 + t * 0.55} S${32 - N} ${y0 + t * 0.36},${32 - N} ${y0 + t * 0.22} S${32 - R * 0.95} ${y0 + t * 0.1},${32 - R} ${y0} Z`;
    const k = 'p' + Math.random().toString(36).slice(2, 8), dark = rgb(w.col.map(v => v * 0.62)), y = y0 + t * 0.48;
    const band = ['', `<path d="M4 ${y}H60M4 ${y + 4}H60" stroke="${dark}" stroke-width="1.6"/>`, `<path d="M4 ${y + 4}${'l4 -7 4 7'.repeat(7)}" fill="none" stroke="${dark}" stroke-width="1.6"/>`, `<path d="M4 ${y}H60" stroke="${dark}" stroke-width="6" stroke-dasharray="3 4"/>`][f.band];
    let clip = `<clipPath id="${k}"><path d="${d}"/></clipPath>`, extra = '';
    if (sherd !== undefined) { const r = TR.rng(sherd + 5), cx = 32 + r.range(-7, 7), cy = y0 + t * r.range(0.35, 0.65); let q = ''; const n = r.int(5, 7); for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r.range(-0.3, 0.3), l = r.range(9, 17); q += (i ? 'L' : 'M') + (cx + l * Math.cos(a)).toFixed(1) + ' ' + (cy + l * 0.85 * Math.sin(a)).toFixed(1); } extra = q + 'Z'; }
    const body = `<g clip-path="url(#${k})"><rect width="64" height="64" fill="${rgb(w.col)}"/><rect x="38" width="26" height="64" fill="#000" opacity=".16"/>${band}</g>`;
    const handle = f.handle ? `<path d="M${32 + N} ${y0 + t * 0.2}C${40 + B} ${y0 + t * 0.12},${38 + B} ${y0 + t * 0.6},${31 + B} ${y0 + t * 0.6}" fill="none" stroke="${dark}" stroke-width="3"/>` : '';
    if (sherd !== undefined) return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true"><defs>${clip}<clipPath id="${k}s"><path d="${extra}"/></clipPath></defs><path d="${d}" fill="none" stroke="#9aa8a6" stroke-dasharray="2 2"/><g clip-path="url(#${k}s)">${body}</g></svg>`;
    return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true"><defs>${clip}</defs>${handle}${body}<path d="${d}" fill="none" stroke="${dark}"/></svg>`;
  }
  function coin(r, size) {
    const q = TR.rng(TR.START + r.from * 7), m = q.int(3, 6), a = q() * 6; let g = '';
    const kind = q.int(0, 3); if (kind === 0) g = '<path d="M32 14V50M14 32H50" stroke="#5d5233" stroke-width="5"/>'; if (kind === 1) g = '<path d="M20 40V24l6 7 6-10 6 10 6-7V40Z" fill="#5d5233"/>'; if (kind === 2) g = Array.from({ length: m }, (_, i) => `<circle cx="${32 + 11 * Math.cos(a + i * 6.283 / m)}" cy="${32 + 11 * Math.sin(a + i * 6.283 / m)}" r="4.5" fill="#5d5233"/>`).join('') + '<circle cx="32" cy="32" r="4" fill="#5d5233"/>'; if (kind === 3) g = '<path d="M26 46C22 34 24 20 34 19c8 0 9 8 7 13l3 4-4 2c0 5-3 5-6 5v3Z" fill="#5d5233"/>';
    return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true"><path d="M32 7c15 0 25 11 25 25S45 57 31 57 7 46 8 31 18 7 32 7Z" fill="#b9a878" stroke="#5d5233" stroke-width="2"/><circle cx="32" cy="32" r="20.5" fill="none" stroke="#5d5233" stroke-dasharray="2 2.6" stroke-width="2"/>${g}</svg>`;
  }

  // ---------- matrix: latest at the top ----------
  function matrix(D, site, sel, asked) {
    const nodes = new Set(D.dug.keys()), out = new Map(); for (const [a, s] of D.edges) for (const b of s) { nodes.add(a); nodes.add(b); if (!out.has(a)) out.set(a, new Set()); out.get(a).add(b); }
    for (const c of D.visible().keys()) nodes.add(c); nodes.add(0);
    const reach = new Map(), all = a => { if (reach.has(a)) return reach.get(a); const s = new Set(); reach.set(a, s); for (const b of out.get(a) || []) { s.add(b); all(b).forEach(x => s.add(x)); } return s; }; nodes.forEach(all);
    const red = []; for (const [a, s] of out) for (const b of s) if (![...s].some(m => m !== b && reach.get(m).has(b))) red.push([a, b]);
    const depth = new Map(), up = new Map(); for (const [a, b] of red) { if (!up.has(b)) up.set(b, []); up.get(b).push(a); }
    const dep = a => { if (depth.has(a)) return depth.get(a); depth.set(a, 0); const d = Math.max(-1, ...(up.get(a) || []).map(dep)) + 1; depth.set(a, d); return d; }; nodes.forEach(dep);
    // hang nodes that only have things above them as low as they go; keep the natural ground at the bottom
    const max = Math.max(...depth.values(), 1) + (depth.get(0) === Math.max(...depth.values()) ? 0 : 1); depth.set(0, max);
    const rows = Array.from({ length: max + 1 }, () => []); [...nodes].sort((a, b) => a - b).forEach(n => rows[depth.get(n)].push(n));
    const pos = new Map(), wide = Math.max(...rows.map(r => r.length)); rows.forEach(r => r.forEach((n, i) => pos.set(n, i + (wide - r.length) / 2)));
    for (let it = 0; it < 10; it++) rows.forEach(r => { const want = r.map(n => { const q = red.filter(e => e[0] === n || e[1] === n).map(e => pos.get(e[0] === n ? e[1] : e[0])); return [q.length ? q.reduce((x, y) => x + y, 0) / q.length : pos.get(n), n]; }).sort((x, y) => x[0] - y[0]); want.forEach(([, n], i) => pos.set(n, i + (wide - r.length) / 2)); });
    const X = n => 32 + pos.get(n) * 53, Y = n => 22 + depth.get(n) * 46, w = Math.max(200, 66 + (wide - 1) * 53), h = 44 + max * 46;
    let s = `<svg viewBox="0 0 ${w} ${h}" width="${w}" style="max-width:100%;min-width:${Math.round(w * 0.72)}px;height:auto" role="img" aria-label="Harris matrix">`;
    for (const [a, b] of red) { const m = Y(b) - 21; s += `<path d="M${X(a)} ${Y(a) + 12}V${m}H${X(b)}V${Y(b) - 12}" fill="none" stroke="#50635f" stroke-width="1.4"/>`; }
    for (const n of nodes) { const c = site.ctx[n], dug = D.dug.has(n) || n === 0, col = SOIL[c.soil][0], q = asked.has(n); s += `<g data-c="${n}" style="cursor:pointer"><title>${c.num}: ${SOIL[c.soil][2]}</title><rect x="${X(n) - 23}" y="${Y(n) - 12}" width="46" height="24" rx="3" fill="${dug ? rgb(col.map(v => v * 0.45 + 140)) : '#f7faf8'}" stroke="${n === sel ? '#a3302a' : D.mixed.has(n) ? '#c06a1c' : '#50635f'}" stroke-width="${n === sel ? 3 : 1.3}" ${dug ? '' : 'stroke-dasharray="3 2"'}/>${q ? `<circle cx="${X(n) + 23}" cy="${Y(n) - 12}" r="5" fill="#a3302a"/>` : ''}<text x="${X(n)}" y="${Y(n) + 5}" text-anchor="middle" font-size="14" fill="#1d2a2c">${c.num}</text></g>`; }
    return s + '</svg>';
  }

  // ---------- the site as it was ----------
  const GRASS = [118, 142, 82];
  function past(cv, site, k, tick) {
    const w = 960, h = 560; if (cv.width !== w) { cv.width = w; cv.height = h; }
    const g = cv.getContext('2d'), sn = site.snaps[k], cw = 8.2, ch = 3.75, zs = 30, ox = w / 2 - (W - H) / 2 * cw, oy = 104;
    const sky = g.createLinearGradient(0, 0, 0, h); if (sn.flash === 'fire') { sky.addColorStop(0, '#5d3a3a'); sky.addColorStop(1, '#d99a6a'); } else if (sn.flash === 'flood') { sky.addColorStop(0, '#6f8390'); sky.addColorStop(1, '#c3cfd0'); } else { sky.addColorStop(0, '#b9cfd6'); sky.addColorStop(1, '#eef1e6'); } g.fillStyle = sky; g.fillRect(0, 0, w, h);
    const up = sn.up.map(i => site.structures[i]), extra = new Float32Array(W * H), kind = new Uint8Array(W * H);
    for (const s of up) if (s.kind === 'house') { for (const [i] of s.ring) { const x = i % W + 0.5 - s.o.cx, y = ((i / W) | 0) + 0.5 - s.o.cy, u = x * Math.cos(s.o.a) + y * Math.sin(s.o.a), v = -x * Math.sin(s.o.a) + y * Math.cos(s.o.a); if (Math.abs(u) < 2 && v > 0) continue; extra[i] = v > 0 && Math.abs(u) < s.L - s.T || u > s.L - s.T ? 0.5 : 2.1; kind[i] = 1; } } else if (s.kind === 'well') for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = Math.hypot(x + 0.5 - s.x, y + 0.5 - s.y); if (d >= 1.6 && d < 2.8) { extra[y * W + x] = 0.7; kind[y * W + x] = 1; } }
    const P = (x, y, z) => [ox + (x - y) * cw, oy + (x + y) * ch - (z - 2.3) * zs], quad = (a, b, c, d, col) => { g.fillStyle = g.strokeStyle = rgb(col); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.lineTo(...d); g.closePath(); g.fill(); g.stroke(); }; g.lineWidth = 0.6;
    const posts = []; for (const s of up) if (s.kind === 'hall') s.posts.forEach((p, i) => posts.push([p, s.posts[i + 2], s.posts[i ^ 1], s]));
    const Z = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? 0.9 : sn.tops[y * W + x] + extra[y * W + x];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, z = Z(x, y), c = sn.skin[i], so = c === 255 ? 'turf' : site.ctx[c].soil; let col = kind[i] ? [186, 180, 168] : so === 'turf' || so === 'oldsoil' ? GRASS : so === 'garden' ? [104, 100, 62] : so === 'natural' ? SOIL.natural[0] : SOIL[so][0];
      const v = 1 + 0.07 * n2(x * 0.9, y * 0.9) + (z - Z(x - 1, y)) * 0.12; if (so === 'flood' && k && site.snaps[k].flash !== 'flood') col = col.map((q, j) => q * 0.55 + GRASS[j] * 0.45);
      const A = P(x, y, z), B = P(x + 1, y, z), C = P(x + 1, y + 1, z), E = P(x, y + 1, z); quad(A, B, C, E, col.map(q => q * v));
      const zr = Z(x + 1, y), zd = Z(x, y + 1), side = kind[i] ? [168, 160, 146] : x === W - 1 || y === H - 1 ? [150, 122, 86] : [122, 98, 70];
      if (zd < z - 0.02) quad(E, C, P(x + 1, y + 1, zd), P(x, y + 1, zd), side.map(q => q * 0.86)); if (zr < z - 0.02) quad(B, C, P(x + 1, y + 1, zr), P(x + 1, y, zr), side.map(q => q * 0.66));
    }
    g.lineCap = 'round';
    for (const [p, next, pair] of posts) { const z = 2.45, a = P(p[0], p[1], z), t = P(p[0], p[1], z + 2.1); g.strokeStyle = '#5a4128'; g.lineWidth = 5; g.beginPath(); g.moveTo(...a); g.lineTo(...t); g.stroke(); g.lineWidth = 3; for (const q of [next, pair]) if (q) { g.beginPath(); g.moveTo(...t); g.lineTo(...P(q[0], q[1], z + 2.1)); g.stroke(); } }
    if (sn.flash === 'flood') { g.fillStyle = 'rgba(92,122,138,.55)'; g.beginPath(); const z = 2.62 + 0.03 * Math.sin(tick / 5); [P(0, 0, z), P(W, 0, z), P(W, H, z), P(0, H, z)].forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.fill(); g.strokeStyle = 'rgba(235,245,245,.5)'; g.lineWidth = 1.5; for (let q = 0; q < 26; q++) { const x = (q * 23.7 + tick * 0.5) % (W - 4), y = (q * 11.3) % H; g.beginPath(); g.moveTo(...P(x, y, z)); g.lineTo(...P(x + 3, y, z)); g.stroke(); } }
    if (sn.flash === 'fire') for (let q = 0; q < 90; q++) { const x = (q * 17.31) % W, y = (q * 29.77) % H, a = ((tick * 0.05 + q * 0.37) % 1), p = P(x, y, 2.4 + a * 2.4); g.fillStyle = `rgba(255,${Math.round(190 - 130 * a)},60,${(0.75 * (1 - a)).toFixed(2)})`; g.beginPath(); g.ellipse(p[0] + 4 * Math.sin(tick * 0.2 + q), p[1], 7 * (1 - a) + 1, 11 * (1 - a) + 1, 0, 0, 7); g.fill(); }
    g.fillStyle = sn.flash === 'fire' ? '#fff3e2' : '#1d2a2c'; g.font = '600 40px "Iowan Old Style", Palatino, Georgia, serif'; g.fillText(sn.year, 26, 54); g.font = '19px "Iowan Old Style", Palatino, Georgia, serif'; g.fillText(sn.text, 28, 84);
  }
  root.DR = { plan, section, pot, coin, matrix, past, S, look, PW, PH };
})(this);
