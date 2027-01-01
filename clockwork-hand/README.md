# Clockwork Hand

*Draw something. Get the machine that draws it.*

A drawing automaton, designed for you as you sketch. Two brass-and-steel cams on one shaft push two levers, the levers
swing two jointed arms, and the arms carry a pen. The program works backwards from your drawing to the shape of the cams,
then runs the machine forwards to see what those cams really draw.

**Run it:** open `index.html` in a browser. It has no build step, no dependencies and no network calls.
If your browser blocks local files, run `python3 -m http.server` in this folder and go to <http://localhost:8000>.

## What's in it

| | |
|---|---|
| **Workbench** | Draw freehand, pick one of 14 pictures or write a word. Change cam size, roller size, drawing size and how careful the hand is. Drag the cams to turn the shaft yourself. Red rim means the lever would jam there. "Find the smallest cams that work" does the sizing. |
| **Read the cams** | Two cams, two levers, no pen. Which of four drawings is it? After a few right answers the choices are reflections of each other. |
| **Laser cutting** | Saves every part as a full-size SVG in millimetres: cams, pen lift, rollers, arms, levers and the drilling plan for the base. The linkage from the lift cam to the pen is left to the maker. |

## How it works

- **Timing** (`js/kin.js`): speed is capped on bends and near stroke ends, then joined under an acceleration limit, so
  corners get more of the turn. Moves between strokes glide.
- **Cutting**: inverse kinematics of the five-bar linkage gives each arm's angle, hence where its roller must be. A cutter
  the size of the roller follows that path in the cam's own frame. If the path is too tight, the cutter removes metal the
  roller needed, as a real one would.
- **Running**: the drawing is set aside. For each of 2,880 shaft positions the roller is lowered onto the cut profile until it
  touches, and the pen position follows from the lever angles. The ink, the error and the pressure angle all come from this.
- **Not simulated**: friction, play, the return spring and the weight of the pen. Nobody has built one from the file yet.

`node tools/check.js` checks the linkage, the cutting and every picture and letter.
