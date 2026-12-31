/* Solves the preset universes and writes js/presets.js. One process per universe; about a minute in all.  node tools/build-presets.js */
const { fork } = require('child_process'), fs = require('fs'), path = require('path');
const LIST = [
  { id: 'home', name: 'Home', laws: { D: 3, g: 2, p: 1, kappa: 1 }, max: 118, blurb: 'Three dimensions, two spin states, a force that falls as the square of distance. The table on the classroom wall, worked out from nothing else.' },
  { id: 'flat', name: 'Flatland', laws: { D: 2, g: 2, p: 1, kappa: 1 }, max: 40, blurb: 'Atoms on a sheet. Every shape of orbital beyond the round one comes in just two orientations, so rows are short and the magic number is six.' },
  { id: 'hyper', name: 'Hyperspace', laws: { D: 4, g: 2, p: 1, kappa: 1 }, max: 78, blurb: 'One more direction to point in. The p shell holds eight, the d shell eighteen, and atoms close at 2, 12, 22 and 50.' },
  { id: 'single', name: 'No spin', laws: { D: 3, g: 1, p: 1, kappa: 1 }, max: 55, blurb: 'Electrons have no spin, so each orbital takes only one. Hydrogen is already full: it is this universe’s first noble gas, and no two atoms can share a bond.' },
  { id: 'triple', name: 'Three spins', laws: { D: 3, g: 3, p: 1, kappa: 1 }, max: 81, blurb: 'Each orbital has room for three. Hydrogen atoms join in threes, and the octet rule asks for twelve.' },
  { id: 'polite', name: 'Aloof electrons', laws: { D: 3, g: 2, p: 1, kappa: 0 }, max: 110, blurb: 'Electrons ignore each other. Rows come out as 2, 8, 18, 32 with no repeats: the doubled rows of our own table are made by electrons pushing on one another.' },
  { id: 'shy', name: 'Half repulsion', laws: { D: 3, g: 2, p: 1, kappa: 0.5 }, max: 92, blurb: 'Electrons repel at half strength. Every atom is wound tight, and the table is caught between 2, 8, 18, 32 and the one we know.' },
  { id: 'steep', name: 'Steep force', laws: { D: 3, g: 2, p: 1.3, kappa: 1 }, max: 56, blurb: 'The pull fades faster with distance. Round s orbitals plunge towards the nucleus, new shells open before old ones are full, and the first rows run 2, 2, 8, 8, 18, 18.' },
  { id: 'soft', name: 'Gentle force', laws: { D: 3, g: 2, p: 0.7, kappa: 1 }, max: 78, blurb: 'The pull reaches further. d electrons no longer wait their turn, and rows run 2, 8, 18 like a tidier version of ours.' },
  { id: 'short', name: 'Short reach', laws: { D: 3, g: 2, p: 1, kappa: 1, range: 4 }, max: 60, blurb: 'The force dies off a few atom-widths out. Big atoms cannot keep their last electron, and the table simply stops.' }
];
if (process.argv[2] === 'one') {
  const it = LIST[+process.argv[3]], U = require('../js/engine.js')().Universe(it.laws), els = [];
  let prev = null;
  for (let Z = 1; Z <= it.max; Z++) {
    const st = U.ground(Z, prev), el = st && U.element(Z, st);
    if (!el) break;
    if (!el.ok) console.log(it.id, 'not converged at', Z);
    delete el.ok; els.push(el); prev = st;
  }
  process.send({ eyes: +U.localEyes().toPrecision(5), els, ended: els.length < it.max });
} else {
  Promise.all(LIST.map((it, i) => new Promise((ok, no) => {
    const c = fork(__filename, ['one', i]); let got = null;
    c.on('message', m => { got = m; }); c.on('exit', () => got ? ok({ ...it, ...got }) : no(new Error(it.id)));
  }))).then(all => {
    fs.writeFileSync(path.join(__dirname, '../js/presets.js'), '/* Written by tools/build-presets.js. Energies in Hartree, sizes in bohr, wavelengths in nm. */\nvar OE_PRESETS = [\n' + all.map(a => JSON.stringify(a)).join(',\n') + '\n];\nif (typeof module !== \'undefined\') module.exports = OE_PRESETS;\n');
    console.log(all.map(a => a.id + ' ' + a.els.length + (a.ended ? ' (ended)' : '')).join('\n'));
  });
}
