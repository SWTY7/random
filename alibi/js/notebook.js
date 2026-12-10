// Alibi: what the detective knows. Keeps the statements heard so far, answers "who is said to be where", spots
// flat contradictions, and works out where a single person could have been given what has been said about them.
'use strict';
(function (G) {
  const AL = G.AL;

  const keyOf = s => s.kind === 'saw' ? `w${s.src}_${s.q}` : `s${s.id}`;

  class Knowledge {
    constructor(c) {
      this.c = c;
      this.list = [];
      this.keys = new Set();
      this.T = c.sim.tDisc + 1;
    }
    add(stmts) {
      const added = [];
      for (const s of stmts) { const k = keyOf(s); if (this.keys.has(k)) continue; this.keys.add(k); this.list.push(s); added.push(s); }
      this._cache = null;
      return added;
    }
    has(s) { return this.keys.has(keyOf(s)); }
    hasId(id) { return this.keys.has(`s${id}`) || this.list.some(s => s.src === id); }

    index() {
      if (this._cache) return this._cache;
      const N = this.c.people.length, T = this.T;
      const claims = [], excl = [], refused = [];
      for (let i = 0; i < N * T; i++) { claims.push([]); excl.push([]); refused.push(false); }
      const at = (p, t) => p * T + t;
      for (const s of this.list) {
        if (s.t >= T) continue;
        if (s.kind === 'refuse') { refused[at(s.sp, s.t)] = true; continue; }
        if (s.kind === 'at') {
          claims[at(s.sp, s.t)].push({ room: s.room, src: s.sp, kind: 'self' });
          for (const q of s.with) claims[at(q, s.t)].push({ room: s.room, src: s.sp, kind: 'seen' });
          if (!s.open) for (let q = 0; q < N; q++) if (q !== s.sp && !s.with.includes(q)) excl[at(q, s.t)].push({ room: s.room, src: s.sp });
        } else if (s.kind === 'saw') {
          claims[at(s.sp, s.t)].push({ room: s.room, src: s.sp, kind: 'self' });
          claims[at(s.q, s.t)].push({ room: s.room, src: s.sp, kind: 'seen' });
        }
      }
      this._cache = { claims, excl, refused };
      return this._cache;
    }

    cell(p, t) {
      const { claims, excl, refused } = this.index();
      const i = p * this.T + t;
      const rooms = [...new Set(claims[i].map(x => x.room))];
      let conflict = rooms.length > 1;
      const clashes = [];
      for (const e of excl[i]) if (rooms.includes(e.room)) { conflict = true; clashes.push(e); }
      return { claims: claims[i], rooms, conflict, clashes, refused: refused[i] };
    }

    // Where could person p have been at each moment, from what has been said about p alone (plus dinner and the body)?
    domain(p) {
      const c = this.c, T = this.T, solver = c.solver;
      const D = new Int32Array(T).fill(solver.full);
      for (let t = 0; t < Math.min(AL.DINNER_END, T); t++) D[t] = 1 << c.manor.dining;
      if (p === c.victim) D[T - 1] = 1 << c.bodyRoom;
      const { claims, excl } = this.index();
      for (let t = 0; t < T; t++) {
        for (const x of claims[p * T + t]) D[t] &= 1 << x.room;
        for (const x of excl[p * T + t]) D[t] &= ~(1 << x.room);
      }
      const ex = solver.expand;
      let ok = D.every(x => x);
      if (ok) {
        for (let t = 1; t < T && ok; t++) { D[t] &= ex[D[t - 1]]; if (!D[t]) ok = false; }
        for (let t = T - 2; t >= 0 && ok; t--) { D[t] &= ex[D[t + 1]]; if (!D[t]) ok = false; }
      }
      return { D, ok };
    }

    // Statements that bear on (p, t): for the cell popover.
    sources(p, t) {
      return this.list.filter(s => s.t === t && (s.sp === p || (s.kind === 'at' && (s.with.includes(p) || !s.open)) || (s.kind === 'saw' && s.q === p)));
    }
  }

  // The timeline grid. opts: { tick, selected, truth: bool }
  function renderGrid(el, c, K, opts) {
    const T = c.sim.tDisc + 1;
    const people = c.people.slice().sort((a, b) => (a.id === c.victim) - (b.id === c.victim) || a.id - b.id);
    const ab = r => c.manor.rooms[r].abbr;
    let h = '<table class="nb"><thead><tr><th style="left:0;z-index:3;position:sticky"></th>';
    for (let t = AL.DINNER_END; t < T; t++) {
      const inDW = t >= c.deathWindow[0] && t <= c.deathWindow[1];
      h += `<th data-t="${t}" class="${t === opts.tick ? 'cur' : ''} ${inDW ? 'death' : ''}" title="${AL.spokenTime(t)}${inDW ? ' (within the doctor\'s window)' : ''}">${AL.clock(t)}</th>`;
    }
    h += '</tr></thead><tbody>';
    for (const p of people) {
      const doms = opts.truth ? null : K.domain(p.id);
      h += `<tr data-p="${p.id}" class="${p.id === opts.selected ? 'sel' : ''}"><th data-p="${p.id}"><span class="chipdot" style="background:hsl(${p.hue} 45% 38%)"></span>${p.name}${p.id === c.victim ? ' ✝' : ''}</th>`;
      for (let t = AL.DINNER_END; t < T; t++) {
        let cls = t === opts.tick ? 'cur' : '', inner = '', title = '';
        if (opts.truth) {
          const r = c.sim.track[p.id][t];
          const dead = p.id === c.victim && t >= c.sim.tDeath;
          const lie = p.id === c.murderer && t >= c.lie.a && t <= c.lie.b && c.lie.walk[t - c.lie.a] !== r;
          if (dead) cls += ' dead';
          if (lie) { cls += ' lie'; title = `Claimed the ${c.manor.rooms[c.lie.walk[t - c.lie.a]].name}; was in the ${c.manor.rooms[r].name}`; }
          else cls += ' truth';
          inner = `<span class="c">${dead && t > c.sim.tDeath ? '✝' : ab(r)}</span>`;
        } else {
          const ce = K.cell(p.id, t);
          if (ce.refused) { cls += ' ref'; inner = '<span class="c">—</span>'; title = 'Refused to say'; }
          if (ce.conflict) cls += ' conf';
          if (ce.rooms.length) {
            inner += ce.rooms.map(r => {
              const self = ce.claims.some(x => x.room === r && x.kind === 'self');
              return `<span class="c ${self ? 'self' : 'seen'}">${ab(r)}</span>`;
            }).join('');
            title = ce.claims.map(x => `${c.people[x.src].name}: ${c.manor.rooms[x.room].name}`).join('\n');
            if (ce.clashes.length) title += '\n' + ce.clashes.map(x => `${c.people[x.src].name} was in the ${c.manor.rooms[x.room].name} and did not see ${p.name}`).join('\n');
          } else if (!ce.refused && doms.ok && AL.popcount(doms.D[t]) === 1) {
            inner = `<span class="c inf">${ab(AL.bits(doms.D[t])[0])}</span>`;
            title = 'Nobody said so, but nowhere else is possible';
          }
          if (!doms.ok && !ce.conflict && ce.rooms.length) title += '\n(this person\'s story does not hang together)';
        }
        h += `<td data-p="${p.id}" data-t="${t}" class="${cls}" title="${title.replace(/"/g, '&quot;')}">${inner}</td>`;
      }
      h += '</tr>';
    }
    h += '</tbody></table>';
    const leg = opts.truth
      ? '<div class="legend"><span style="--swatch:var(--conf)">the murderer\'s invention (hover for the truth)</span><span style="--swatch:#ddd2bd">dead</span></div>'
      : '<div class="legend"><span class="nobox"><b>Bold</b>: says so themselves</span><span class="nobox"><span style="color:var(--blue)">Blue</span>: seen by someone</span><span class="nobox"><i class="dim">Grey</i>: the only room left</span><span style="--swatch:var(--conf)">accounts clash</span><span style="--swatch:#e9e0cc">refused</span><span class="nobox" style="border-bottom:3px solid var(--ox)">doctor\'s window</span></div>';
    const legend = leg + `<div class="legend">${c.manor.rooms.map(r => `<span class="nobox"><b>${r.abbr}</b> ${r.name}</span>`).join('')}</div>`;
    el.innerHTML = h + legend;
  }

  AL.Knowledge = Knowledge;
  AL.renderGrid = renderGrid;
})(typeof window !== 'undefined' ? window : globalThis);
