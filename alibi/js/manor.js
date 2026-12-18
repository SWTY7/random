// Alibi: the house. A floor plan made by recursive subdivision, doors chosen so the house has loops but no
// shortcuts everywhere, and a garden outside reached through a couple of glass doors.
'use strict';
(function (G) {
  const AL = G.AL;

  // Room catalogue: name, a short description for the notebook, and the objects that could be picked up there.
  const CATALOGUE = {
    'Great Hall': { d: 'stone floor, a long fire and the foot of the stairs', w: [['a fire iron', 'blunt', 'from its stand by the hearth']] },
    'Dining Room': { d: 'the long table, still laid for dinner', w: [['a carving fork', 'blade', 'from the sideboard']] },
    'Kitchen': { d: 'copper pans and a range that is never quite cold', w: [['a meat cleaver', 'blade', 'from the block by the range'], ['a rolling pin', 'blunt', 'from the pastry board']] },
    'Library': { d: 'shelves to the ceiling and a ladder on rails', w: [['a bronze bookend', 'blunt', 'from the reading table']] },
    'Map Room': { d: 'charts in wide drawers and a globe the size of an armchair', w: [['a brass sextant', 'blunt', 'from its case on the chart table']] },
    'Chapel': { d: 'six pews and a smell of cold wax', w: [['an iron censer', 'blunt', 'from its hook by the altar']] },
    'Music Room': { d: 'a grand piano and a harp nobody plays', w: [['a coil of piano wire', 'ligature', 'from the tuner\'s box']] },
    'Smoking Room': { d: 'leather chairs and a cloud that never quite clears', w: [['a cut-glass decanter', 'blunt', 'from the drinks tray']] },
    'Morning Room': { d: 'yellow wallpaper and the best light in the house', w: [['a marble paperweight', 'blunt', 'from the writing desk']] },
    'Gun Room': { d: 'locked cabinets and a rack of walking sticks', w: [['a weighted walking stick', 'blunt', 'from the rack by the door']] },
    'Observatory': { d: 'a domed roof and a telescope on a brass mount', w: [['a telescope counterweight', 'blunt', 'from the mount']] },
    'Trophy Room': { d: 'antlers, a stuffed pike and a cabinet of cups', w: [['a silver trophy cup', 'blunt', 'from the cabinet']] },
    'Card Room': { d: 'green baize tables and a scoreboard in chalk', w: [['a marble ashtray', 'blunt', 'from the mantelpiece']] },
    'Estate Office': { d: 'ledgers, a safe and the steward\'s desk', w: [['a letter opener', 'blade', 'from the blotter']] },
    'Boot Room': { d: 'oilskins, boots and croquet things', w: [['a croquet mallet', 'blunt', 'from the umbrella stand']] },
    'Gallery': { d: 'portraits of every ancestor who sat still long enough', w: [['a bronze bust', 'blunt', 'from its plinth']] },
    'Armoury': { d: 'a suit of armour and crossed blades over the fireplace', w: [['a ceremonial sabre', 'blade', 'from over the fireplace']] },
    'Orangery': { d: 'glass, lemon trees and hot pipes', w: [['a pair of pruning shears', 'blade', 'from the potting bench']] },
    'Garden': { d: 'lawns, a yew walk and very little light', w: [['a garden spade', 'blunt', 'from beside the shed']] },
    'Still Room': { d: 'jars, a copper still and a locked poison cupboard', w: [['a stoppered bottle of laudanum', 'poison', 'from the cupboard']] },
    'Billiard Saloon': { d: 'a table under a green lamp', w: [['a billiard cue', 'blunt', 'from the rack']] },
  };
  AL.ROOM_CATALOGUE = CATALOGUE;
  const SPARE = ['Library', 'Map Room', 'Chapel', 'Music Room', 'Smoking Room', 'Morning Room', 'Gun Room', 'Observatory',
    'Trophy Room', 'Card Room', 'Estate Office', 'Gallery', 'Armoury', 'Still Room', 'Billiard Saloon'];

  const HOUSE_NAMES = ['Ravensmere', 'Coldharbour', 'Ashdown', 'Wrexley', 'Halloway', 'Thornbury', 'Mardale', 'Fenwick', 'Saltings',
    'Grimsdyke', 'Underhill', 'Westerleigh', 'Blackmoor', 'Dunstable', 'Larkspur', 'Quarry', 'Hollins', 'Pendle', 'Wychwood', 'Stoneacre'];
  const HOUSE_KIND = ['House', 'Hall', 'Court', 'Grange', 'Park', 'Manor', 'Abbey'];

  // Split a rectangle into rooms. Units are wall-grid cells; a room is at least 4x4.
  function subdivide(rng, rect, target) {
    const rooms = [rect];
    let guard = 0;
    while (rooms.length < target && guard++ < 500) {
      // Split the largest room that can be split, with a little randomness.
      rooms.sort((a, b) => b.w * b.h - a.w * a.h);
      const i = Math.min(rooms.length - 1, rng.int(Math.min(3, rooms.length)));
      const r = rooms[i];
      const canV = r.w >= 8, canH = r.h >= 8;
      if (!canV && !canH) { if (rooms.every(q => q.w < 8 && q.h < 8)) break; continue; }
      const vert = canV && (!canH || (r.w / r.h > 1.2 ? true : r.h / r.w > 1.2 ? false : rng.chance(0.5)));
      if (vert) {
        const cut = rng.range(4, r.w - 4);
        rooms.splice(i, 1, { x: r.x, y: r.y, w: cut, h: r.h }, { x: r.x + cut, y: r.y, w: r.w - cut, h: r.h });
      } else {
        const cut = rng.range(4, r.h - 4);
        rooms.splice(i, 1, { x: r.x, y: r.y, w: r.w, h: cut }, { x: r.x, y: r.y + cut, w: r.w, h: r.h - cut });
      }
    }
    return rooms;
  }

  // The shared wall between two rectangles, or null. Returns the segment and its length.
  function sharedWall(a, b) {
    if (a.x + a.w === b.x || b.x + b.w === a.x) {
      const x = a.x + a.w === b.x ? b.x : a.x;
      const y0 = Math.max(a.y, b.y), y1 = Math.min(a.y + a.h, b.y + b.h);
      if (y1 - y0 >= 2) return { x0: x, y0, x1: x, y1, len: y1 - y0, vertical: true };
    }
    if (a.y + a.h === b.y || b.y + b.h === a.y) {
      const y = a.y + a.h === b.y ? b.y : a.y;
      const x0 = Math.max(a.x, b.x), x1 = Math.min(a.x + a.w, b.x + b.w);
      if (x1 - x0 >= 2) return { x0, y0: y, x1, y1: y, len: x1 - x0, vertical: false };
    }
    return null;
  }

  function generateManor(rng, opts = {}) {
    const nRooms = opts.rooms || 12;            // interior rooms
    const W = 30, H = 20;
    let rects;
    for (let tries = 0; tries < 50; tries++) {
      rects = subdivide(rng, { x: 0, y: 0, w: W, h: H }, nRooms);
      if (rects.length === nRooms && rects.every(r => r.w >= 4 && r.h >= 4)) break;
    }
    const rooms = rects.map((r, i) => ({ id: i, ...r, name: null, kind: 'room' }));
    // Garden: a strip along the south side, drawn as an L of lawn, but logically one room.
    const garden = { id: rooms.length, x: -3, y: H, w: W + 6, h: 5, name: 'Garden', kind: 'garden' };

    // Candidate walls.
    const walls = [];
    for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) {
      const s = sharedWall(rooms[i], rooms[j]);
      if (s) walls.push({ a: i, b: j, seg: s });
    }
    // Random spanning tree (Kruskal on shuffled walls, preferring long walls), then a few extra doors for loops.
    const parent = rooms.map((_, i) => i);
    const find = x => parent[x] === x ? x : (parent[x] = find(parent[x]));
    rng.shuffle(walls);
    walls.sort((p, q) => (q.seg.len >= 4) - (p.seg.len >= 4));
    const doors = [];
    const rest = [];
    for (const w of walls) {
      const ra = find(w.a), rb = find(w.b);
      if (ra !== rb) { parent[ra] = rb; doors.push(w); } else rest.push(w);
    }
    const extra = Math.max(2, Math.round(rooms.length * (opts.loopiness || 0.28)));
    rng.shuffle(rest);
    for (let k = 0; k < Math.min(extra, rest.length); k++) doors.push(rest[k]);

    // Garden doors: rooms along the south wall; pick two far apart.
    const south = rooms.filter(r => r.y + r.h === H).sort((a, b) => a.x - b.x);
    const gd = south.length >= 2 ? [south[0], south[south.length - 1]] : south;
    if (south.length >= 4 && rng.chance(0.5)) gd.push(south[1 + rng.int(south.length - 2)]);
    for (const r of gd) {
      const x0 = r.x, x1 = r.x + r.w;
      doors.push({ a: r.id, b: garden.id, seg: { x0, y0: H, x1, y1: H, len: x1 - x0, vertical: false } });
    }
    const all = rooms.concat([garden]);
    // Door position: middle of shared wall, jittered.
    for (const d of doors) {
      const s = d.seg;
      const t = 0.5 + (rng.next() - 0.5) * Math.max(0, (s.len - 2) / s.len) * 0.8;
      d.x = s.vertical ? s.x0 : s.x0 + (s.x1 - s.x0) * t;
      d.y = s.vertical ? s.y0 + (s.y1 - s.y0) * t : s.y0;
      d.vertical = s.vertical;
    }

    const adj = all.map(() => []);
    for (const d of doors) { adj[d.a].push(d.b); adj[d.b].push(d.a); }

    // Names. The hub becomes the Great Hall; a large neighbour of it the Dining Room; the kitchen off the dining room.
    const byDeg = rooms.slice().sort((a, b) => adj[b.id].length - adj[a.id].length || (b.w * b.h - a.w * a.h));
    const hall = byDeg[0];
    hall.name = 'Great Hall';
    const dn = adj[hall.id].filter(i => i < rooms.length).map(i => rooms[i]).sort((a, b) => b.w * b.h - a.w * a.h);
    const dining = dn[0] || byDeg[1];
    dining.name = 'Dining Room';
    const kn = adj[dining.id].filter(i => i < rooms.length && !rooms[i].name).map(i => rooms[i]);
    const kitchen = kn.length ? rng.pick(kn) : rooms.find(r => !r.name);
    kitchen.name = 'Kitchen';
    // A garden-door room that is still free becomes the Orangery or the Boot Room.
    const gfree = gd.filter(r => !r.name);
    if (gfree.length) gfree[0].name = 'Orangery';
    if (gfree.length > 1) gfree[1].name = 'Boot Room';
    const spare = rng.shuffle(SPARE.slice());
    for (const r of rooms) if (!r.name) r.name = spare.pop();
    for (const r of all) {
      r.abbr = r.name.split(' ').map(w => w[0]).join('');
      r.desc = CATALOGUE[r.name].d;
    }
    // Make abbreviations unique.
    const seen = {};
    for (const r of all) {
      let a = r.abbr.length === 1 ? r.name.slice(0, 2) : r.abbr;
      while (seen[a]) a = r.name.slice(0, a.length + 1);
      seen[a] = 1; r.abbr = a;
    }

    // All-pairs shortest path in steps.
    const n = all.length;
    const dist = all.map(() => new Array(n).fill(Infinity));
    for (let s = 0; s < n; s++) {
      dist[s][s] = 0;
      const q = [s];
      while (q.length) { const u = q.shift(); for (const v of adj[u]) if (dist[s][v] === Infinity) { dist[s][v] = dist[s][u] + 1; q.push(v); } }
    }
    // Neighbourhood masks (self included) for the solver.
    const nbMask = all.map((r, i) => adj[i].reduce((m, j) => m | (1 << j), 1 << i));

    const name = `${rng.pick(HOUSE_NAMES)} ${rng.pick(HOUSE_KIND)}`;
    return { name, W, H, rooms: all, doors, adj, dist, nbMask, hall: hall.id, dining: dining.id, kitchen: kitchen.id, garden: garden.id };
  }

  // Next step from a toward b along a shortest path (random among ties).
  AL.stepToward = (manor, rng, a, b) => {
    if (a === b) return a;
    const opts = manor.adj[a].filter(v => manor.dist[v][b] === manor.dist[a][b] - 1);
    return opts.length ? rng.pick(opts) : a;
  };

  AL.generateManor = generateManor;
})(typeof window !== 'undefined' ? window : globalThis);
