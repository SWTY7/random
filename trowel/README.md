# Trowel

*A dig, and the centuries that made it.*

Each site is made by simulating its history: ditches silt up, a hall is raised and rots, the river floods, a stone house is
built on top, robbed and forgotten. What remains is soil. You excavate it on a budget, work out when four things happened,
and then watch what really took place.

**Run it:** open `index.html` in a browser. It has no build step, no dependencies and no network calls.
If your browser blocks local files, run `python3 -m http.server` in this folder and go to <http://localhost:8000>.

## Playing

- **Look.** Every patch of soil is a numbered context. Click one to see what it is and what it touches.
- **Dig the latest first.** If something still lies over a context when you dig it, the finds get mixed and may give you a false date.
- **Check the order.** Clean an edge for a quarter of a day, or spend a day on a section and see the layers from the side.
- **Date things.** Coins and pottery give an earliest date for a layer and everything above it. Dated fires and floods, and three
  radiocarbon samples, can give a latest one. The chronicle also lists disasters that never touched this site.
- **Report.** Set a bracket of years for each question. It must hold the true year, and narrower scores more.

The record on the right is a Harris matrix, the diagram archaeologists use, and it draws itself as you dig.
The address holds the site's number, so a link shares the same site.

## How it works

- `js/site.js` keeps the ground as 64 × 44 columns of layers. Events cut holes, fill them, spread floors and silt, and leave
  coins and sherds from the right years, plus older ones stirred up from below. Order comes from what each layer actually
  touches or cuts.
- `prove()` in the same file is the solver. It pushes earliest and latest dates along the recorded order until nothing changes, and
  works out which fire or flood a burnt or silty layer can be. It explains your result and sets the "perfect dig" you are scored against.
- `js/draw.js` draws the trench, sections, matrix, pots, coins, and the replay.

`node tools/check.js` digs 400 random sites (a few seconds). It checks that no layer lies over a later one, no find comes from the
future, every site can be dug cleanly, and a clean record never rules out the true date.

## Limits

- Rulers, pottery and places are invented, and the soils are simplified.
- A radiocarbon range here always holds the true year. A real one is a probability, and real samples can be older than their layer.
- Digging away part of a context is not modelled, apart from the damage done by digging too soon.
