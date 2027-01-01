# Strike Note

*The note you hear in a bell is one the bell need not make.*

A bell foundry, a tuning shop and a ringing tower in the browser. Draw a bell's cross-section and a finite-element solver
finds how it vibrates while you drag. Tune rough castings on a lathe that can only take metal away. Then hang the bells
and ring changes on them, with methods you wrote, composed on, or had invented for you.

**Run it:** open `index.html` in a browser. It has no build step, no dependencies and no network calls.
If your browser blocks local files, run `python3 -m http.server` in this folder and go to <http://localhost:8000>.

## The rooms

| | |
|---|---|
| **Foundry** | Drag the outline and wall of a bell. Its partials, ring times, weight and heard pitch update as you go, and the bell bends in 3D in whichever partial you pick. Mute partials and strike again. Start from a church bell, a major-third bell, an old-style bell, a beehive bell, a thin-walled bell or a singing bowl. Save the shape as STL or the sound as WAV. |
| **Tuning shop** | Eight rough castings for a ring in E♭. Hold the tool on the inside wall to cut. The dials show where each partial is and where the next cut would send it. Bells you hang can be rung in the tower with whatever errors you left in. |
| **Methods** | Write place notation and see the line drawn and the course proved. Search for true touches, up to every one of the 720 rows on six bells. Invent new methods. |
| **Tower** | Four to twelve bells swinging full circle. Take a rope (space bar or tap) and get a report on your striking. |
| **Notes** | What is being computed, and how to start ringing. |

## How it works

- **Vibration** (`js/fem.js`): a bell is round, so its motion splits into harmonics cos(mθ), and 3D elasticity becomes one
  small 2D problem per m. The section is meshed with 26 eight-node elements; the banded eigenproblem is solved by subspace
  iteration, warm-started from the last shape, in about 16 ms for all eight harmonics. Nothing bell-specific is built in.
- **Shapes** (`js/bell.js`, `tools/shape-search.js`): the stock outlines were found by Gauss-Newton over radius and wall
  thickness. The church bell lands on hum, prime, tierce, quint and nominal at 1 : 2 : 2.4 : 3 : 4. The major-third bell
  only works with a swollen waist.
- **Tuning curves**: the effect of a cut on each partial comes from first-order perturbation, xᵀ(dK − λ dM)x, using only the
  elements beside the cut. Rough castings are a finished bell plus extra metal, so a perfect answer always exists.
- **Sound** (`js/acoustics.js`): each mode loses energy to the metal (constant Q) and to the air, computed by treating the
  bell as a stack of ring sources radiating through Hankel functions. The long hum and short nominal follow from that. The
  clapper is a half-sine pulse, and slight unevenness splits each partial into a beating pair.
- **Heard pitch**: partials vote for the fundamentals they could be harmonics of, after Terhardt. This is a simplified
  model: it finds the strike note of tuned bells reliably, and is less certain for small bells and odd shapes.
- **Ringing** (`js/methods.js`): the composer looks for one part of a multi-part touch and checks its images under the part
  end at the same time. On eight or more bells it tries to keep the big bells in plain course order. The inventor draws
  changes consistent with the treble's path, mirrors them, and keeps methods whose course is true.

## Checks

`node tools/check.js` compares the solver with thin-ring and free-disc theory, checks the tuning curves against finite
differences, shows that all eight castings can be tuned by cutting alone, and proves every library method and a set of
composed touches. It takes a few seconds. `node tools/shape-search.js` rebuilds `js/presets.js`.
