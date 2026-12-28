# Strafzettel

A 3D browser game for learning German road rules. Learn mode opens a booklet with all 78 signs and rules, then five drives let you practise every one of them. Each drive ends with a report: what you got right, every rule you broke, the fine, the points and any driving ban.

## The drives

1. **Errands in Neustadt**: limits without a number, a coffee stop, dropping off a friend
2. **Who has priority?**: priority signs, a roundabout, broken lights, a police officer, narrow roads
3. **The sat-nav is wrong**: no entry, one-way streets, bus lane, bicycle street, green arrows
4. **Autobahn in the rain**: no limit, a traffic jam, roadworks, fog
5. **Finding a parking spot**: nine stops with nine sets of signs

## Run it

Open `index.html` in a browser. There is no build step and nothing to install.

Keys: arrows to drive, Q and E to indicate, Enter to park, C for the view, P to pause. In Learn mode the game stops at every new sign; Space, Enter or Esc closes the sign card.

## Files

| File | What it does |
| --- | --- |
| `index.html` | Page, dashboard and styles |
| `signs.js` | Road signs as SVG, with their names and explanations |
| `levels.js` | The five drives: route, signs, limits, situations, fines, and the order of the booklet |
| `world.js` | Builds the road, the town, and the cars and people |
| `stats.js` | Usage stats with Umami, only on the live site; players can turn them off under Privacy |
| `game.js` | Driving, rules, booklet, menu and report |
| `three.min.js` | Three.js 0.160.0 (MIT licence) |
| [`SOURCES.md`](SOURCES.md) | Official sources for the rules and fines |
| `fonts/` | Barlow Semi Condensed and Familjen Grotesk (SIL Open Font License) |

To add a sign, draw it in `signs.js` and place it in a drive in `levels.js`. Speeding fines are at the top of `game.js`.

The fines were looked up in December 2026. The game is for practice and does not replace legal advice.

The code is under the [MIT licence](LICENSE).
