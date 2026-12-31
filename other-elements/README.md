# Other Elements

*Periodic tables of universes that aren't ours.*

Pick the number of dimensions, the number of spin states an electron has, how the electric force falls with distance, and
how strongly electrons repel. Every atom is then solved from quantum mechanics, one at a time, and that universe's periodic
table assembles itself. Nothing in the code knows what the real table looks like. With our laws, the real one comes out.

**Run it:** open `index.html` in a browser. It has no build step, no dependencies and no network calls.
If your browser blocks local files, run `python3 -m http.server` in this folder and go to <http://localhost:8000>.

## What's in it

- **The table.** Ten ready-made universes, plus any other you set with the controls (solved live, a few seconds for 60 elements).
  Colour it by the glow of a discharge tube, chemical character, grip on electrons, size, or the shell being filled.
- **Every element.** A picture of the atom and of each orbital (sliced, in four or five dimensions), its emission spectrum,
  the cost of taking an electron, simple compounds, and an invented name.
- **What follows.** The local octet rule, what a flask of hydrogen contains, table salt, water, and which element might stand in for carbon.
- **Fieldwork.** A puzzle: an unlabelled universe with one sample missing. Fold the elements into rows, deduce the laws from
  the row lengths and hydrogen's levels, then predict the missing element.

Some things to look for: with no spin, hydrogen is a noble gas. With three spin states, it forms H₃. With electrons that ignore
each other, the rows run 2, 8, 18, 32 with no repeats, so our doubled rows are the work of repulsion.

## How it works

- `js/engine.js` solves the radial Schrödinger equation in *D* dimensions on a logarithmic grid (Numerov, node counting, Cooley
  correction) inside a self-consistent, spin-polarised, exchange-only density functional calculation with Anderson mixing.
  The shell-to-shell repulsion is the force law averaged over angles in *D* dimensions. The exchange constant is derived for each
  dimension, force law and spin count.
- Each element starts from the one before, tries the plausible shells for the new electron, then lets one or two electrons
  move while that lowers the energy.
- `js/table.js` starts a new row whenever an electron opens a new shell number, orders the blocks by who fills first, and
  does the chemistry by counting electrons.
- `js/presets.js` holds the stored universes, written by `node tools/build-presets.js` (under a minute).

`node tools/check.js` compares the solver with exact hydrogen levels in 2 to 5 dimensions, the shell theorem, and published
total energies of He, Be, Ne and Ar. It then solves five tables afresh and checks their rows.

## Limits

- No relativity and no correlation beyond exchange. Ionisation energies at home are 0.95 eV from the measured values on average
  (Z = 1 to 86), and some transition and lanthanide elements put an electron in the wrong one of two nearly equal shells.
- Colours come from one electron jumping while the rest stay put. Good for sodium (595 nm against 589), rough for most others.
- Compounds are textbook electron counting. No molecule is solved.
- Nuclei are assumed to be stable everywhere.
