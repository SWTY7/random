/* Strike Note: the drawing-office view. Left half in elevation, right half cut through. */
(function () {
  'use strict';
  function frame(w, h, zMax) {
    const s = Math.min((w - 36) / 1.08, (h - 34) / (zMax + 0.05));
    return { s, x: r => w / 2 + r * s, y: z => h - 20 - z * s, r: x => (x - w / 2) / s, z: y => (h - 20 - y) / s };
  }
  function draw(ctx, w, h, g, o) {
    o = o || {}; const F = frame(w, h, Math.max(...g.oZ)), n = g.oR.length, { x, y } = F;
    const wall = (sg, iR, iZ) => {
      ctx.beginPath();
      for (let i = 0; i < n; i++) ctx.lineTo(x(sg * g.oR[i]), y(g.oZ[i]));
      for (let i = n - 1; i >= 0; i--) ctx.lineTo(x(sg * iR[i]), y(iZ[i]));
      ctx.closePath();
    };
    // axis
    ctx.strokeStyle = '#a9b6b1'; ctx.lineWidth = 1; ctx.setLineDash([10, 4, 2, 4]); ctx.beginPath(); ctx.moveTo(x(0), 6); ctx.lineTo(x(0), h - 6); ctx.stroke(); ctx.setLineDash([]);
    // elevation
    ctx.beginPath(); for (let i = 0; i < n; i++) ctx.lineTo(x(-g.oR[i]), y(g.oZ[i])); ctx.lineTo(x(0), y(g.oZ[n - 1])); ctx.lineTo(x(0), y(0)); ctx.closePath();
    const gr = ctx.createLinearGradient(x(-0.5), 0, x(0), 0); gr.addColorStop(0, '#b98f52'); gr.addColorStop(0.45, '#e9d3a4'); gr.addColorStop(1, '#cfae75'); ctx.fillStyle = gr; ctx.fill();
    ctx.strokeStyle = '#5a4522'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.strokeStyle = 'rgba(90,69,34,.55)'; ctx.lineWidth = 1;
    for (const at of [0.16, 0.19, 0.68, 0.71, 0.735]) { let i = 0; while (i < n - 1 && g.s[i] < at) i++; ctx.beginPath(); ctx.moveTo(x(-g.oR[i]), y(g.oZ[i])); ctx.lineTo(x(0), y(g.oZ[i])); ctx.stroke(); }
    // hidden cavity
    ctx.strokeStyle = 'rgba(90,69,34,.35)'; ctx.setLineDash([4, 4]); ctx.beginPath(); for (let i = 0; i < n; i++) ctx.lineTo(x(-g.iR[i]), y(g.iZ[i])); ctx.stroke(); ctx.setLineDash([]);
    // section
    if (o.ghost) { wall(1, o.ghost.iR, o.ghost.iZ); ctx.fillStyle = 'rgba(179,38,46,.13)'; ctx.fill(); }
    wall(1, g.iR, g.iZ); ctx.fillStyle = '#d9b26a'; ctx.fill();
    ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(80,55,15,.5)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let q = -h; q < w; q += 6) { ctx.moveTo(q, h); ctx.lineTo(q + h, 0); } ctx.stroke(); ctx.restore();
    wall(1, g.iR, g.iZ); ctx.strokeStyle = '#3c2d10'; ctx.lineWidth = 1.5; ctx.stroke();
    return F;
  }
  /** Nearest station to a pointer, judged on the cut (right-hand) side. */
  function nearest(F, g, px, py) {
    let b = 0, bd = 1e9;
    for (let i = 0; i < g.iR.length; i++) { const mx = F.x((g.iR[i] + g.oR[i]) / 2), my = F.y((g.iZ[i] + g.oZ[i]) / 2), d = Math.hypot(px - mx, py - my); if (d < bd) { bd = d; b = i; } }
    return { i: b, d: bd };
  }
  SN.section = { draw, nearest, frame };
})();
