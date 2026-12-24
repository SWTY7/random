/* Clockwork Hand: drawing the machine, and drawing its parts for the workshop. */
(function () {
  'use strict';
  const CH = window.CH, K = CH.kin, G = K.G, TAU = Math.PI * 2;
  const fit = c => { const d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); return { g, w, h }; };
  const LIFT = [15, 18.5];
  /** Outline of a cam in its own frame, thinned to points a cutter would like. */
  function outline(r, step) { const p = [], n = r.length; for (let j = 0; j < n; j += step) { const b = j / n * TAU; p.push([r[j] * Math.cos(b), r[j] * Math.sin(b)]); } return p; }
  function liftOutline(M) { const p = [], n = M.NU, at = -Math.PI / 2; for (let i = 0; i < n; i += 6) { const b = at - i / n * TAU, r = LIFT[0] + (LIFT[1] - LIFT[0]) * M.lift[i]; p.push([r * Math.cos(b), r * Math.sin(b)]); } return p; }
  function prepare(M) {
    const path = pts => { const q = new Path2D(); pts.forEach((p, i) => i ? q.lineTo(p[0], p[1]) : q.moveTo(p[0], p[1])); q.closePath(); return q; };
    M.paths = M.cams.map(c => path(outline(c.r, 4))); M.liftPath = path(liftOutline(M)); M.rMax = Math.max(...M.cams.map(c => c.r.reduce((a, b) => Math.max(a, b), 0)));
    // Stretches of rim where the lever would bind.
    M.steepPaths = M.cams.map(c => { const q = new Path2D(); let on = false; for (let i = 0; i < M.NU; i += 3) { const s = c.pressure[i] > 50, b = c.beta[i], j = ((Math.round(b * K.NB / TAU) % K.NB) + K.NB) % K.NB, x = c.r[j] * Math.cos(b), y = c.r[j] * Math.sin(b); if (s) { on ? q.lineTo(x, y) : q.moveTo(x, y); } on = s; } return q; });
    return M;
  }
  /** opts: hide (arms and paper hidden), ghost (requested path), trail (turns of ink to show). */
  function draw(canvas, M, u, o) {
    const { g, w, h } = fit(canvas); if (w < 30 || !M) return; o = o || {};
    const top = o.hide ? 12 : G.paper[1] + G.H / 2 + 8, bottom = M.C[1] - M.rMax - 6, half = Math.max(G.W / 2 + 12, M.rMax + 6, 68), pad = 48;
    const s = Math.min(w / (2 * half), (h - pad) / (top - bottom)), ox = w / 2, oy = (h - pad - (top - bottom) * s) / 2 + top * s;
    draw.view = { s, ox, oy, C: M.C };
    g.setTransform(g.getTransform().a * s, 0, 0, -g.getTransform().d * s, g.getTransform().a * ox, g.getTransform().d * oy);
    const i = ((Math.floor(u * M.NU) % M.NU) + M.NU) % M.NU, al = i / M.NU * TAU, C = M.C;
    const shadow = on => { g.shadowColor = on ? 'rgba(0,0,0,.45)' : 'transparent'; g.shadowBlur = on ? 7 : 0; g.shadowOffsetX = on ? 3 : 0; g.shadowOffsetY = on ? 5 : 0; };
    if (!o.hide) {
      shadow(true); g.fillStyle = '#f7f4ea'; g.fillRect(-G.W / 2, G.paper[1] - G.H / 2, G.W, G.H); shadow(false); g.lineJoin = g.lineCap = 'round';
      if (o.ghost) { g.strokeStyle = 'rgba(200,80,50,.35)'; g.lineWidth = 1.5; for (const q of M.sc.strokes) { g.beginPath(); q.forEach(p => g.lineTo(p[0], p[1])); g.stroke(); } }
      const n = Math.min(M.NU, Math.floor(o.ink === undefined ? M.NU : o.ink * M.NU)); g.strokeStyle = '#1b2440'; g.lineWidth = 0.75; g.beginPath(); let on = false;
      for (let k = n; k >= 0; k -= 1) { const j = ((i - k) % M.NU + M.NU) % M.NU; if (M.down[j]) { on ? g.lineTo(M.x[j], M.y[j]) : g.moveTo(M.x[j], M.y[j]); on = true; } else on = false; } g.stroke();
    }
    // Cams: the left arm's below, the right arm's above.
    const metal = (a, b, c) => { const q = g.createRadialGradient(-20, 25, 5, 0, 0, M.rMax); q.addColorStop(0, a); q.addColorStop(0.6, b); q.addColorStop(1, c); return q; };
    [0, 1].forEach(k => {
      g.save(); g.translate(C[0], C[1]); shadow(true); const f = k ? metal('#dcebf7', '#8fb2cf', '#587c9a') : metal('#ffe9b0', '#d9a441', '#93661c'); g.rotate(al); g.globalAlpha = k ? 0.86 : 1; g.fillStyle = f; g.fill(M.paths[k]); shadow(false); g.globalAlpha = 1; g.strokeStyle = k ? '#20394e' : '#4a3208'; g.lineWidth = 0.5; g.stroke(M.paths[k]);
      if (!o.hide) { g.strokeStyle = '#e2432b'; g.lineWidth = 1.7; g.stroke(M.steepPaths[k]); }
      if (k) { g.strokeStyle = 'rgba(20,45,66,.35)'; g.lineWidth = 0.4; for (let q = 0; q < 6; q++) { g.beginPath(); g.moveTo(20 * Math.cos(q * TAU / 6), 20 * Math.sin(q * TAU / 6)); g.lineTo(M.opt.R0 * 0.62 * Math.cos(q * TAU / 6), M.opt.R0 * 0.62 * Math.sin(q * TAU / 6)); g.stroke(); } g.fillStyle = '#3c3a35'; g.fill(M.liftPath); g.strokeStyle = '#c9c4b6'; g.lineWidth = 0.3; g.stroke(M.liftPath); }
      g.restore();
    });
    g.fillStyle = '#e8dcc0'; g.beginPath(); g.arc(C[0], C[1], 4, 0, TAU); g.fill(); g.fillStyle = '#222'; g.fillRect(C[0] - 0.8 + 0, C[1] - 3, 1.6, 6);
    // Lift follower
    const lr = LIFT[0] + (LIFT[1] - LIFT[0]) * M.lift[i]; g.fillStyle = '#c9c4b6'; g.beginPath(); g.arc(C[0], C[1] - lr - 2, 2, 0, TAU); g.fill();
    // Levers and arms
    const bar = (x0, y0, x1, y1, wd, col, edge) => { const a = Math.atan2(y1 - y0, x1 - x0), l = Math.hypot(x1 - x0, y1 - y0); g.save(); g.translate(x0, y0); g.rotate(a); shadow(true); g.fillStyle = col; g.beginPath(); g.roundRect(-wd, -wd, l + 2 * wd, 2 * wd, wd); g.fill(); shadow(false); g.strokeStyle = edge; g.lineWidth = 0.4; g.stroke(); g.restore(); };
    const screw = (x, y, r) => { g.fillStyle = '#efe6cf'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.strokeStyle = '#55452a'; g.lineWidth = 0.4; g.stroke(); g.beginPath(); g.moveTo(x - r * 0.7, y - r * 0.3); g.lineTo(x + r * 0.7, y + r * 0.3); g.stroke(); };
    const A = K.forward(M.th[0][i], M.th[1][i]), col = [['#c08a2e', '#4a3208'], ['#7fa3c1', '#20394e']];
    for (const k of [0, 1]) {
      const sx = k ? G.sx : -G.sx, p = K.roller(M.th[k][i] + M.cams[k].off, k);
      bar(sx, 0, p[0], p[1], 2.4, ...col[k]); g.fillStyle = '#efe6cf'; g.beginPath(); g.arc(p[0], p[1], M.opt.q, 0, TAU); g.fill(); g.strokeStyle = '#33291a'; g.lineWidth = 0.5; g.stroke(); g.beginPath(); g.arc(p[0], p[1], 0.7, 0, TAU); g.stroke();
      if (!o.hide) { const e = k ? A.e2 : A.e1; bar(sx, 0, e[0], e[1], 2.4, ...col[k]); bar(e[0], e[1], A.x, A.y, 1.6, ...col[k]); screw(e[0], e[1], 1.9); }
      screw(sx, 0, 2.6);
    }
    if (!o.hide) { const up = M.lift[i]; g.fillStyle = up > 0.5 ? '#f7f4ea' : '#1b2440'; g.strokeStyle = '#1b2440'; g.lineWidth = 0.6; g.beginPath(); g.arc(A.x, A.y, 1.6 + up, 0, TAU); g.fill(); g.stroke(); }
  }
  /** Full-size SVG: every part laid out on one sheet, in millimetres. */
  function svg(M) {
    const R = M.rMax + 6, W = Math.max(4 * R + 10, 4 * 100), n = v => v.toFixed(3), poly = (pts, x, y) => 'M' + pts.map(p => n(p[0] + x) + ' ' + n(y - p[1])).join('L') + 'Z', out = [], hole = (x, y, r) => `<circle cx="${n(x)}" cy="${n(y)}" r="${r}"/>`, say = (x, y, t) => `<text x="${n(x)}" y="${n(y)}" font-size="4" font-family="sans-serif" fill="#06c" stroke="none" text-anchor="middle">${t}</text>`;
    const key = (x, y) => hole(x, y, 3) + hole(x + 10, y, 1.5);          // shaft, and a pin to hold the stack in step
    M.cams.forEach((c, k) => { const x = R + k * 2 * R; out.push(`<path d="${poly(outline(c.r, 3), x, R)}"/>` + key(x, R) + say(x, R + 10, k ? 'right cam' : 'left cam')); });
    let y = 2 * R + 24, x = 24; out.push(`<path d="${poly(liftOutline(M), x, y)}"/>` + key(x, y) + say(x, y + 9, 'pen lift')); x += 32;
    for (let k = 0; k < 2; k++) { out.push(hole(x, y, n(M.opt.q)) + hole(x, y, 0.75)); x += 2 * M.opt.q + 6; } out.push(say(x + 6, y, 'rollers'));
    y += 30; const slot = (x0, y0, l, w) => `<rect x="${n(x0 - w)}" y="${n(y0 - w)}" width="${n(l + 2 * w)}" height="${2 * w}" rx="${w}"/>`;
    // Arm and lever are cut apart and glued; the blue line on each arm shows where the lever lies.
    M.cams.forEach((c, k) => {
      const bx = 14, by = y + k * 34, a = ((c.off * 180 / Math.PI) % 360 + 360) % 360, ex = bx + 9 * Math.cos(c.off), ey = by - 9 * Math.sin(c.off);
      out.push(slot(bx, by, G.a, 5) + hole(bx, by, 1.5) + hole(bx + G.a, by, 1.5) + slot(bx + G.a + 24, by, G.L, 5) + hole(bx + G.a + 24, by, 1.5) + hole(bx + G.a + 24 + G.L, by, 1.5));
      out.push(`<path d="M${n(bx)} ${n(by)}L${n(ex)} ${n(ey)}" stroke="#06c"/>` + say(bx + G.a / 2 + 4, by + 1.5, k ? 'right arm' : 'left arm') + say(bx + G.a + 24 + G.L / 2, by + 1.5, (k ? 'right' : 'left') + ' lever') + say(bx + 85, by + 13, 'glue the lever over the left-hand hole, ' + a.toFixed(1) + '° counter-clockwise from the arm'));
    });
    y += 76; for (let k = 0; k < 2; k++) out.push(slot(12, y + k * 16, G.b, 4) + hole(12, y + k * 16, 1.5) + hole(12 + G.b, y + k * 16, 2.5) + say(12 + G.b / 2, y + k * 16 + 1.5, 'forearm'));
    const px = 190, py = y + 8, H = [[-G.sx, 0, 1.5], [G.sx, 0, 1.5], [0, M.C[1], 3]]; out.push(H.map(h => hole(px + h[0], py - h[1], h[2])).join('') + say(px, py - 8, 'drill the base: shoulders and camshaft') + say(px, py - 14, `centre the paper ${G.paper[1]} mm beyond the shoulders`));
    const HH = Math.max(y + 40, py - M.C[1] + 20); return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(W)}mm" height="${n(HH)}mm" viewBox="0 0 ${n(W)} ${n(HH)}" fill="none" stroke="#d00" stroke-width="0.1">\n${out.join('\n')}\n</svg>\n`;
  }
  CH.machine = { fit, prepare, draw, svg };
})();
