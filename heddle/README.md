# Heddle

*A handloom on paper.*

A weaving studio in the browser. Draft a weave on a virtual floor loom, see the cloth it makes thread by thread, breed new
patterns, watch the loom weave them, and learn drafting through puzzles.

**Run it:** open `index.html` in a browser. It has no build step, no dependencies and no network calls.
If your browser blocks local files, run `python3 -m http.server` in this folder and go to <http://localhost:8000>.

## What's in it

| | |
|---|---|
| ✏️ **Studio** | A full weaving draft: threading, tie-up, treadling, drawdown, and warp and weft colours, all editable by clicking and dragging. Up to 24 shafts and 24 treadles, several treadles per pick (shift-click), or a liftplan. |
| 🧵 **Cloth** | Every crossing drawn as a thread with light, shadow, twist and the dip where a float goes under. Front and back, flat colour view, any scale. Overshot pattern wefts are drawn thicker than their tabby. |
| 🖌️ **Paint the cloth** | Click the drawdown itself to swap over and under. Heddle writes the draft for the smallest loom that weaves it. |
| 📐 **Analysis** | Longest warp and weft floats on each side (and where), warp/weft balance, firmness, shafts and treadles actually used, and a warning for any thread that never interlaces. |
| 🔁 **Transforms** | Tromp as writ, mirror the threading, turn the draft 90°, the draft for the other side, tidy the numbering, and "fewest shafts". |
| 🌱 **Pattern garden** | Twelve generated designs at a time from seven families: twills (straight, point, broken, herringbone, undulating, advancing, rosepath), satins, overshot, summer and winter, twill blocks, plain and basket. Choose favourites and breed: children cross and mutate their parents' recipes. Designs with floats too long to wear are weeded out. |
| 🪡 **The loom** | An animated floor loom: treadles go down, shafts rise, the shuttle crosses the shed, the beater packs each pick into the growing cloth. Optional sound. |
| 🧩 **Puzzles** | Sixteen graded puzzles (plain weave to two-block twill, via herringbone, houndstooth, satin, rosepath and overshot) plus endless random ones. You get a cloth and a loom; set up the draft until they match. |
| 💾 **Files** | Export and import WIF, the plain-text format shared by weaving programs. Copy a link that holds the whole draft. Keep designs in the browser. Save a picture of the cloth. |

## How it works

- **Drafts** (`js/draft.js`): threading, tie-up and treadling are stored as shaft numbers and bitmasks, so a pick's lift
  is the OR of its treadles' tie-ups and the drawdown is a boolean product. Going back from cloth to draft uses the fact
  that ends with identical columns can share a shaft and picks with identical rows a treadle, which gives the smallest loom.
- **Analysis** treats the draft as one repeat of an endless cloth, so floats that run over the repeat edge are counted.
- **Families** (`js/library.js`): each design is a recipe (family, parameters, colour plan) that builds a draft. Overshot
  threads blocks on shaft pairs 1-2, 2-3, 3-4 and 4-1 with ends alternating odd and even shafts so a tabby pick fits after
  every pattern pick. Summer and winter uses two tie-down shafts and a pattern shaft per block (units 1-X-2-X). Twill
  blocks give each block four shafts, woven 3/1 or 1/3 by a liftplan. Block designs come from a small profile draft.
- **Breeding** mutates and crosses recipes rather than raw grids, so children stay recognisable weaves, and anything
  with a loose thread or a long float is rejected and retried.
- **Cloth rendering** (`js/render.js`) shades each pixel from the thread on top at that crossing: a cylinder profile
  across the thread, a darkening where it dives under its neighbour, a little twist and per-thread colour variation.

`node tools/check.js` builds hundreds of random designs and checks that each one interlaces, keeps its floats in
bounds, and survives the link encoding, a WIF round trip, the cloth-to-draft inversion and the other-side transform.
It also checks that every puzzle can be woven on the loom it gives you.
