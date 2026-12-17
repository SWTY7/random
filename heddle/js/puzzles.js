// Heddle: puzzles. Each shows a piece of cloth and a loom of a given size; set up the loom so it weaves the same cloth.
// Some parts of the draft may be given. Only the weave structure has to match: colours are provided.
'use strict';
(function (G) {
  const H = G.HD;
  const tw = (n, tie, thread, tread, extra = {}) => H.BUILDERS.twill(Object.assign({ n, tie, thread, threadP: extra.threadP || {}, tread, treadP: extra.treadP || {} }, extra));

  function tile(d, E, P) { const x = d.clone(); x.setEnds(E); x.setPicks(P); return x; }
  function colors(d, warp, weft, pal) {
    d.palette = pal || [[236, 228, 210], [44, 62, 92], [170, 60, 48], [60, 90, 60]];
    d.warpColors = H.colorSeq(warp, d.ends); d.weftColors = H.colorSeq(weft, d.picks); d.weftScale = d.treadling.map(() => 1);
    return d;
  }

  const LIST = [
    { title: 'Over, under', shafts: 2, treadles: 2, given: ['threading', 'tieup'],
      text: 'The simplest cloth of all: every weft goes over one warp end and under the next, then the other way round on the next pick. The threading and tie-up are set. Press the treadles in the right order.',
      build: () => colors(tile(H.BUILDERS.plain({}), 8, 8), { kind: 'solid', a: 0 }, { kind: 'solid', a: 1 }) },
    { title: 'Tabby from scratch', shafts: 2, treadles: 2, given: [],
      text: 'Plain weave again, with nothing set up. Thread the ends onto the two shafts, tie each treadle to a shaft, and treadle.',
      build: () => colors(tile(H.BUILDERS.plain({}), 8, 8), { kind: 'solid', a: 0 }, { kind: 'solid', a: 2 }) },
    { title: 'Two by two', shafts: 2, treadles: 2, given: ['tieup'],
      text: 'Basket weave: pairs of ends act as one, and pairs of picks too.',
      build: () => colors(tile(H.BUILDERS.basket({ k: 2 }), 8, 8), { kind: 'solid', a: 0 }, { kind: 'solid', a: 1 }) },
    { title: 'The diagonal', shafts: 4, treadles: 4, given: ['threading', 'treadling'],
      text: 'A 2/2 twill. Each pick goes over two and under two, one step along from the pick before. That step makes the diagonal. Threading and treadling are straight; find the tie-up.',
      build: () => colors(tile(tw(4, [2, 2], 'straight', 'straight'), 12, 12), { kind: 'solid', a: 0 }, { kind: 'solid', a: 1 }) },
    { title: 'Warp side up', shafts: 4, treadles: 4, given: ['threading'],
      text: 'A 3/1 twill shows mostly warp on its face. The threading is straight.',
      build: () => colors(tile(tw(4, [3, 1], 'straight', 'straight'), 12, 12), { kind: 'solid', a: 1 }, { kind: 'solid', a: 0 }) },
    { title: 'Left hand', shafts: 4, treadles: 4, given: ['tieup', 'threading'],
      text: 'The same 2/2 twill, but the diagonal leans the other way. You only need to change the order of the treadles.',
      build: () => colors(tile(Object.assign(tw(4, [2, 2], 'straight', 'straight'), {}), 12, 12), { kind: 'solid', a: 0 }, { kind: 'solid', a: 2 }), flipTread: true },
    { title: 'Herringbone', shafts: 4, treadles: 4, given: ['tieup', 'treadling'],
      text: 'The diagonal runs one way for a while, then turns back. That is all in the threading.',
      build: () => colors(tile(tw(4, [2, 2], 'herringbone', 'straight', { threadP: { L: 5 } }), 20, 12), { kind: 'solid', a: 0 }, { kind: 'solid', a: 1 }) },
    { title: 'Diamond', shafts: 4, treadles: 4, given: ['tieup'],
      text: 'A point threading, and the treadling follows the threading ("tromp as writ"). The zigzag in both directions closes into diamonds.',
      build: () => colors(tw(4, [2, 2], 'point', 'drawn'), { kind: 'solid', a: 0 }, { kind: 'solid', a: 1 }) },
    { title: 'Houndstooth', shafts: 4, treadles: 4, given: [],
      text: 'No new structure here: a plain 2/2 twill. The jagged checks come from the colours, four dark and four light in both warp and weft. The colours are already on; weave the twill.',
      build: () => colors(tile(tw(4, [2, 2], 'straight', 'straight'), 16, 16), { kind: 'alt', a: 0, b: 1, k: 4 }, { kind: 'alt', a: 0, b: 1, k: 4 }) },
    { title: 'Broken twill', shafts: 4, treadles: 4, given: ['tieup', 'treadling'],
      text: 'A twill whose diagonal never gets going: thread 1, 2, 4, 3.',
      build: () => colors(tile(tw(4, [2, 2], 'broken', 'straight'), 12, 12), { kind: 'solid', a: 0 }, { kind: 'solid', a: 3 }) },
    { title: 'Five-end satin', shafts: 5, treadles: 5, given: ['threading', 'treadling'],
      text: 'Satin hides its binding points: each pick goes under one end and over four, and the interlacings jump two ends at a time so no diagonal shows.',
      build: () => colors(tile(H.BUILDERS.satin({ n: 5, counter: 2, warpFaced: false }), 15, 15), { kind: 'solid', a: 0 }, { kind: 'solid', a: 2 }) },
    { title: 'Rosepath', shafts: 4, treadles: 4, given: ['tieup'],
      text: 'A short point twill with a twist in the middle of its threading: 1 2 3 4 1 4 3 2. Treadle it as drawn in.',
      build: () => colors(tw(4, [2, 2], 'rosepath', 'drawn'), { kind: 'solid', a: 0 }, { kind: 'solid', a: 2 }) },
    { title: 'Log cabin', shafts: 2, treadles: 2, given: [],
      text: 'Plain weave with colours alternating dark-light, and the alternation shifting by one every few threads. Weave the plain weave; the colours do the rest.',
      build: () => colors(tile(H.BUILDERS.plain({}), 16, 16), { kind: 'logcabin', a: 0, b: 1, block: 4 }, { kind: 'logcabin', a: 0, b: 1, block: 4 }) },
    { title: 'Undulating', shafts: 6, treadles: 6, given: ['tieup'],
      text: 'A 6-shaft twill whose threading goes up and down by different amounts, treadled as drawn in. Read the threading off the cloth.',
      build: () => colors(tw(6, [3, 3], 'undulating', 'drawn', { threadP: { runs: [3, 3, 5, 5] } }), { kind: 'solid', a: 0 }, { kind: 'solid', a: 1 }) },
    { title: 'Star', shafts: 4, treadles: 6, given: ['tieup', 'treadling'],
      text: 'Overshot: a thick pattern weft floats over blocks of warp, held down by a fine plain-weave "tabby" pick between every pattern pick. Blocks sit on shafts 1-2, 2-3, 3-4 and 4-1. Thread it.',
      build: () => { const d = H.BUILDERS.overshot({ path: [{ b: 0, len: 4 }, { b: 1, len: 4 }, { b: 2, len: 2 }], square: 0.6 }); d.palette = [[238, 228, 206], [238, 228, 206], [120, 36, 48]]; return d; } },
    { title: 'Two blocks', shafts: 8, treadles: 8, given: ['tieup'],
      text: 'Twill blocks: shafts 1-4 weave one block and 5-8 the other. In each block a pick is either warp-faced (lift three) or weft-faced (lift one). This loom is a liftplan: each treadle lifts one shaft, and you may press several at once.',
      build: () => { const d = H.BUILDERS.twillblocks({ blocks: 2, width: 1, height: 1, colSeq: [{ b: 0 }, { b: 1 }], rowSeq: [{ b: 0 }, { b: 1 }], tie: [[1, 0], [0, 1]] }); return colors(d, { kind: 'solid', a: 1 }, { kind: 'solid', a: 0 }); } },
  ];

  H.makePuzzles = function () {
    return LIST.map((p, i) => Object.assign({ id: i }, p, {
      build: () => {
        const d = p.build();
        if (p.flipTread) { d.treadling = d.treadling.slice().reverse(); d.weftColors = d.weftColors.slice().reverse(); }
        d.name = p.title;
        return d;
      },
    }));
  };

  // Endless puzzles: a random twill, satin or small block weave, with one or two parts of the draft given.
  H.randomPuzzle = function (seed) {
    const rng = new H.RNG('puzzle:' + seed);
    for (let i = 0; i < 50; i++) {
      const fam = rng.pick(['twill', 'point', 'point', 'satin', 'twill']);
      const R = H.randomRecipe(rng, fam);
      const t = H.buildRecipe(R);
      if (t.shafts > 8 || t.ends > 40 || t.picks > 40) continue;
      const given = rng.pick([['tieup'], ['tieup', 'treadling'], ['threading', 'tieup'], ['threading', 'treadling'], ['tieup']]);
      return {
        id: 'r' + seed, title: R.name, shafts: t.shafts, treadles: t.treadles, given, random: true,
        text: `A cloth from the pattern garden (${R.family === 'twill' ? 'a twill' : R.family}). Work out the rest of the draft.`,
        build: () => { const d = H.buildRecipe(R); d.name = R.name; return d; },
      };
    }
    return null;
  };

  // The loom the player starts with: right size, given parts filled in, the rest empty.
  H.puzzleStart = function (p, target) {
    const d = new H.Draft({
      shafts: p.shafts, treadles: p.treadles,
      threading: new Array(target.ends).fill(-1), tieup: new Array(p.treadles).fill(0), treadling: new Array(target.picks).fill(0),
      palette: target.palette, warpColors: target.warpColors, weftColors: target.weftColors, weftScale: target.weftScale, name: p.title,
    });
    if (p.given.includes('threading')) d.threading = target.threading.slice();
    if (p.given.includes('tieup')) { d.tieup = target.tieup.slice(); while (d.tieup.length < p.treadles) d.tieup.push(0); }
    if (p.given.includes('treadling')) d.treadling = target.treadling.slice();
    return d;
  };

  H.matchScore = function (a, b) {
    const x = a.drawdown(), y = b.drawdown();
    let same = 0; for (let i = 0; i < x.length; i++) if (x[i] === y[i]) same++;
    return same / x.length;
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
