// Alibi: little oval portraits, drawn from a handful of numbers.
'use strict';
(function (G) {
  const AL = G.AL;
  const SKIN = ['#f3d6c1', '#e8bf9f', '#d5a27c', '#b77f58', '#8d5a3b', '#62402b'];
  const HAIR = ['#2b2018', '#5a3a22', '#8b5a2b', '#c49a5a', '#9a9a9a', '#e8e2d6'];

  AL.portrait = (p, size = 64, opts = {}) => {
    const f = p.face, sk = SKIN[f.skin], hr = f.age === 2 ? HAIR[4 + (f.hairTone % 2)] : HAIR[f.hairTone];
    const bg = `hsl(${p.hue} 32% ${opts.dim ? 70 : 82}%)`, coat = `hsl(${p.hue} 30% 30%)`;
    const id = `pc${p.id}_${Math.random().toString(36).slice(2, 7)}`;
    const faceW = [17, 19, 16, 18][f.shape], faceH = [22, 21, 23, 20][f.shape];
    const cx = 50, cy = 46;
    let s = `<svg viewBox="0 0 100 110" width="${size}" height="${size * 1.1}" class="portrait" aria-hidden="true">`;
    s += `<defs><clipPath id="${id}"><ellipse cx="50" cy="55" rx="46" ry="52"/></clipPath></defs>`;
    s += `<ellipse cx="50" cy="55" rx="48" ry="54" fill="#b8955a"/><ellipse cx="50" cy="55" rx="46" ry="52" fill="${bg}"/>`;
    s += `<g clip-path="url(#${id})">`;
    // Shoulders and collar.
    s += `<path d="M8 112 Q12 80 50 76 Q88 80 92 112 Z" fill="${coat}"/>`;
    if (f.collar === 0) s += `<path d="M40 78 L50 92 L60 78 Z" fill="#f4efe4"/><path d="M47 84 L50 96 L53 84 Z" fill="hsl(${(p.hue + 180) % 360} 45% 38%)"/>`;
    else if (f.collar === 1) s += `<path d="M38 77 Q50 90 62 77 L60 74 Q50 82 40 74 Z" fill="#f4efe4"/>`;
    else if (f.collar === 2) s += `<path d="M40 78 L50 92 L60 78 Z" fill="#f4efe4"/><path d="M44 80 L50 84 L56 80 L56 86 L50 84 L44 86 Z" fill="#222"/>`;
    else s += `<circle cx="50" cy="86" r="2.5" fill="#e8d9a8"/><circle cx="44" cy="83" r="2" fill="#e8d9a8"/><circle cx="56" cy="83" r="2" fill="#e8d9a8"/>`;
    s += `<rect x="44" y="62" width="12" height="16" fill="${sk}"/>`;
    // Hair behind.
    if (p.female && f.hair % 3 !== 0) s += `<ellipse cx="${cx}" cy="${cy + 6}" rx="${faceW + 7}" ry="${faceH + 8}" fill="${hr}"/>`;
    // Face.
    s += `<ellipse cx="${cx}" cy="${cy}" rx="${faceW}" ry="${faceH}" fill="${sk}"/>`;
    s += `<ellipse cx="${cx - faceW}" cy="${cy + 2}" rx="3" ry="5" fill="${sk}"/><ellipse cx="${cx + faceW}" cy="${cy + 2}" rx="3" ry="5" fill="${sk}"/>`;
    // Hair on top.
    const top = cy - faceH;
    const hs = f.hair;
    if (f.age === 2 && !p.female && hs % 2) s += `<path d="M${cx - faceW} ${cy - 4} Q${cx - faceW} ${top + 6} ${cx - faceW + 6} ${top + 8} L${cx - faceW + 4} ${cy} Z M${cx + faceW} ${cy - 4} Q${cx + faceW} ${top + 6} ${cx + faceW - 6} ${top + 8} L${cx + faceW - 4} ${cy} Z" fill="${hr}"/>`;
    else if (p.female) {
      if (hs % 3 === 0) s += `<path d="M${cx - faceW - 2} ${cy} Q${cx - faceW - 4} ${top - 4} ${cx} ${top - 3} Q${cx + faceW + 4} ${top - 4} ${cx + faceW + 2} ${cy} Q${cx + 8} ${top + 6} ${cx - faceW - 2} ${cy} Z" fill="${hr}"/><circle cx="${cx}" cy="${top - 6}" r="7" fill="${hr}"/>`;
      else s += `<path d="M${cx - faceW - 3} ${cy + 4} Q${cx - faceW - 4} ${top - 5} ${cx} ${top - 4} Q${cx + faceW + 4} ${top - 5} ${cx + faceW + 3} ${cy + 4} Q${cx + faceW - 2} ${top + 4} ${cx + (hs % 2 ? 4 : -4)} ${top + 7} Q${cx - faceW + 2} ${top + 4} ${cx - faceW - 3} ${cy + 4} Z" fill="${hr}"/>`;
    } else {
      const part = hs % 2 ? 6 : -6;
      if (hs === 6) s += `<path d="M${cx - faceW} ${cy - 2} Q${cx - faceW} ${top - 2} ${cx} ${top - 1} Q${cx + faceW} ${top - 2} ${cx + faceW} ${cy - 2} Q${cx + faceW - 2} ${top + 6} ${cx} ${top + 5} Q${cx - faceW + 2} ${top + 6} ${cx - faceW} ${cy - 2} Z" fill="${hr}"/>`;
      else s += `<path d="M${cx - faceW - 1} ${cy - 1} Q${cx - faceW - 2} ${top - 4} ${cx + part} ${top - 3} Q${cx + faceW + 2} ${top - 3} ${cx + faceW + 1} ${cy - 1} Q${cx + faceW - 3} ${top + 4} ${cx + part} ${top + 5} Q${cx - faceW + 3} ${top + 4} ${cx - faceW - 1} ${cy - 1} Z" fill="${hr}"/>`;
    }
    // Eyes and brows.
    const ey = cy - 2, ex = 7;
    const browY = ey - [6, 7, 5][f.brow], tilt = [0, 2, -2][f.brow];
    s += `<path d="M${cx - ex - 4} ${browY + tilt} L${cx - ex + 4} ${browY - tilt}" stroke="${hr}" stroke-width="2" stroke-linecap="round"/>`;
    s += `<path d="M${cx + ex - 4} ${browY - tilt} L${cx + ex + 4} ${browY + tilt}" stroke="${hr}" stroke-width="2" stroke-linecap="round"/>`;
    if (f.eye === 0) s += `<circle cx="${cx - ex}" cy="${ey}" r="1.9" fill="#222"/><circle cx="${cx + ex}" cy="${ey}" r="1.9" fill="#222"/>`;
    else if (f.eye === 1) s += `<path d="M${cx - ex - 3} ${ey} Q${cx - ex} ${ey - 2.5} ${cx - ex + 3} ${ey}" stroke="#222" stroke-width="1.6" fill="none"/><path d="M${cx + ex - 3} ${ey} Q${cx + ex} ${ey - 2.5} ${cx + ex + 3} ${ey}" stroke="#222" stroke-width="1.6" fill="none"/>`;
    else s += `<ellipse cx="${cx - ex}" cy="${ey}" rx="2.6" ry="1.6" fill="#222"/><ellipse cx="${cx + ex}" cy="${ey}" rx="2.6" ry="1.6" fill="#222"/>`;
    if (f.glasses) s += `<g stroke="#5a4a2a" stroke-width="1.3" fill="none"><circle cx="${cx - ex}" cy="${ey}" r="4.6"/><circle cx="${cx + ex}" cy="${ey}" r="4.6"/><path d="M${cx - ex + 4.6} ${ey} L${cx + ex - 4.6} ${ey}"/></g>`;
    // Nose.
    const ny = cy + 6;
    s += [`<path d="M${cx} ${ey + 2} L${cx - 2} ${ny} L${cx + 1} ${ny}" stroke="#00000040" stroke-width="1.4" fill="none"/>`,
      `<path d="M${cx - 1} ${ey + 3} Q${cx - 4} ${ny} ${cx} ${ny + 1}" stroke="#00000040" stroke-width="1.4" fill="none"/>`,
      `<ellipse cx="${cx}" cy="${ny}" rx="2.4" ry="1.6" fill="#00000022"/>`,
      `<path d="M${cx + 1} ${ey + 2} L${cx + 3} ${ny} L${cx - 1} ${ny + 1}" stroke="#00000040" stroke-width="1.4" fill="none"/>`][f.nose];
    // Mouth.
    const my = cy + 12;
    s += [`<path d="M${cx - 5} ${my} Q${cx} ${my + 3} ${cx + 5} ${my}" stroke="#7a3b2e" stroke-width="1.6" fill="none"/>`,
      `<path d="M${cx - 4} ${my + 1} L${cx + 4} ${my + 1}" stroke="#7a3b2e" stroke-width="1.6"/>`,
      `<path d="M${cx - 5} ${my + 1} Q${cx} ${my - 2} ${cx + 5} ${my + 1}" stroke="#7a3b2e" stroke-width="1.6" fill="none"/>`,
      `<path d="M${cx - 4} ${my} Q${cx + 1} ${my + 2} ${cx + 5} ${my - 1}" stroke="#7a3b2e" stroke-width="1.6" fill="none"/>`][f.mouth];
    if (p.female) s += `<ellipse cx="${cx}" cy="${my + 0.5}" rx="3.2" ry="1.2" fill="#a4483a" opacity=".55"/>`;
    // Beards and moustaches.
    if (f.beard === 1) s += `<path d="M${cx - 7} ${my - 2} Q${cx} ${my - 6} ${cx + 7} ${my - 2} Q${cx} ${my - 3} ${cx - 7} ${my - 2} Z" fill="${hr}"/>`;
    if (f.beard === 2) s += `<path d="M${cx - faceW + 1} ${cy + 2} Q${cx - faceW + 2} ${cy + faceH + 6} ${cx} ${cy + faceH + 7} Q${cx + faceW - 2} ${cy + faceH + 6} ${cx + faceW - 1} ${cy + 2} Q${cx + 8} ${my + 6} ${cx} ${my + 5} Q${cx - 8} ${my + 6} ${cx - faceW + 1} ${cy + 2} Z" fill="${hr}"/><path d="M${cx - 7} ${my - 2} Q${cx} ${my - 5} ${cx + 7} ${my - 2} Q${cx} ${my - 2} ${cx - 7} ${my - 2} Z" fill="${hr}"/>`;
    if (f.beard === 3) s += `<path d="M${cx - 9} ${my - 1} Q${cx - 4} ${my - 6} ${cx} ${my - 3} Q${cx + 4} ${my - 6} ${cx + 9} ${my - 1} Q${cx + 4} ${my - 3} ${cx} ${my - 2} Q${cx - 4} ${my - 3} ${cx - 9} ${my - 1} Z" fill="${hr}"/>`;
    // Lines of age.
    if (f.age >= 1) s += `<path d="M${cx - 9} ${my - 3} Q${cx - 8} ${my} ${cx - 7} ${my + 2} M${cx + 9} ${my - 3} Q${cx + 8} ${my} ${cx + 7} ${my + 2}" stroke="#00000022" stroke-width="1" fill="none"/>`;
    // Hats.
    if (f.hat === 1 && !p.female) s += `<rect x="${cx - 13}" y="${top - 18}" width="26" height="17" rx="2" fill="#1d1a17"/><rect x="${cx - 20}" y="${top - 3}" width="40" height="4" rx="2" fill="#1d1a17"/><rect x="${cx - 13}" y="${top - 6}" width="26" height="3" fill="hsl(${p.hue} 40% 35%)"/>`;
    else if (f.hat) s += `<ellipse cx="${cx}" cy="${top}" rx="${faceW + 12}" ry="5" fill="hsl(${p.hue} 35% 40%)"/><ellipse cx="${cx}" cy="${top - 4}" rx="${faceW - 2}" ry="8" fill="hsl(${p.hue} 35% 40%)"/><path d="M${cx + 6} ${top - 10} Q${cx + 18} ${top - 24} ${cx + 22} ${top - 8}" stroke="#f0e6cf" stroke-width="2.5" fill="none"/>`;
    s += '</g>';
    if (opts.cross) s += `<path d="M20 20 L80 90 M80 20 L20 90" stroke="#8b1e1e" stroke-width="5" stroke-linecap="round" opacity=".75"/>`;
    s += `<ellipse cx="50" cy="55" rx="46" ry="52" fill="none" stroke="#6d5328" stroke-width="2"/></svg>`;
    return s;
  };
})(typeof window !== 'undefined' ? window : globalThis);
