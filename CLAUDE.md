# Treasure Hunt

A coordinate grid treasure hunt for a 5th grade class, played on a classroom projector and touched by students at the board. Teams call out an ordered pair, the game digs there, and a miss leaves a clue on the map.

Live at https://aaronrausch.github.io/treasure-hunt/ (GitHub Pages, deployed from `main`, repo root). A push to `main` updates the live site a minute or two later.

## Working style

Before a medium or large change, ask questions until the request is clear, then restate it in your own words before starting.

## Files

- `index.html`: markup for the setup screen (`#setup`), the play screen (`#play`) and the in-game Settings sheet (`#sheet`).
- `css/style.css`: all styles. Sizes use `vh` so the game fills a projector. Media queries compact the side panel for 16:10 and 4:3 screens.
- `js/maps.js`: map art as `window.TH_MAPS` (Windmill Hills, Palm Island, Harbor Coast). Ink line drawings built as SVG strings. `isLand(u, v)` keeps treasure off the water. Map art sits in `.map-art`, which the fade setting dims.
- `js/game.js`: state, rules, rendering, sound (Web Audio) and confetti.
- `fonts/`: Lexend (variable woff2) and its OFL license.

No build step, no dependencies, no frameworks. Keep it plain HTML, CSS and JavaScript that runs from any static host.

## Game rules as built

- Grid levels: `ten` (0 to 10), `twenty` (0 to 20), `halves` (0 to 5 by ½). Every point is stored as an index `(i, j)` from 0 to N; `fmt(i)` turns an index into its label, such as `3½`.
- Clues are deliberately vague (`settings.clue`):
  - `arrows`: one arrow toward the nearest chest, along whichever axis is farther (ties pick at random).
  - `heat`: Hot, Warm or Cold (3 levels).
  - `steps`: a 4-number range of steps (6 numbers on 0 to 20) that holds the true distance at a random spot.
- No explanation text under clues. Only each team's newest clue stays on the map; older digs shrink to plain holes, and every clue goes stale once a chest is found.
- Chests: 1 to 3 per round. Each round deals the point values (default 2, 3, 5, editable in setup) to the chests at random with no repeats, and a value shows only when the chest is dug up. Found chests are drawn in the finding team's color with their points on them. Scores count points.
- Bonuses (`settings.bonus`: off, some 20%, often 35% of plain misses, never on an extra dig): extra turn, free point, double next find (×2 badge on the score until used), and map hint (shades the quarter of the map holding the nearest chest, and that team digs again).
- Flipped: if a team digs (a, b) and a chest is at (b, a), the game says "Flipped!" and that team gets one more dig.
- Path (`prefs.path`): `off`; `show` walks across x, then up y after each dig; `draw` hides the number pad and has a student tap the x-axis, then tap up to y, drawing the triangle before they dig.
- x is always burnt orange and y is always teal, everywhere in the UI.
- Settings live in `treasureHunt.settings.v1`, device preferences (path, sound, map fade) in `treasureHunt.prefs.v1`, and the current game in `treasureHunt.game.v2`, so a reload offers "Resume game". Undo uses an in-memory history.
- Teacher controls: number pad, tapping the map, or the keyboard (`3` `7` `Enter`; `,` separates numbers; `.` adds ½; `Ctrl+Z` undoes). Reveal, Path, Sound, Map fade, Full screen and Setup live in the Settings sheet.

## Look: the teacher's Classroom design system

- Lexend everywhere, Verdana as the fallback.
- Warm paper `#F7F4EC`, navy ink `#1B2A41`, accent burnt orange `#A9480E`, highlight gold `#FFD84D`.
- Very large type that reads from the back of the room. Nothing important under about 24px at 1920×1080.
- Little text. Short lines, nothing written about the game on the game. Show, don't tell.
- Minimal design: no drop shadows, gradients, emoji or decorative icons. Map art stays simple ink line drawings. The treasure celebration (confetti and chest pop) is the one deliberate flourish.
- Controls are tinted tiles with no borders: segmented controls share one tinted track with the chosen option filled in ink. Keep every touch target at least 44px tall (number tiles are bigger).
- In the play panel, status (scores and the latest clue) sits at the top and the controls (turn, point, number pad, Dig) sit low where students can reach them. The Dig button takes the current team's color.
- Team colors are functional and color-blind friendly: Red `#D55E00`, Blue `#0072B2`, Green `#009E73`, Gold `#E69F00`, Purple `#8A5BB0`, Sky `#56B4E9`. Text on a team color is white or ink, whichever has more contrast (`textOn`).

## Testing

Serve the folder (`python3 -m http.server`) and check it in a browser at 1920×1080, 1366×768, 1280×800 and 1024×768 (older 4:3 projectors). Play through each map, grid level, clue type and path mode, including a flip, a find, each bonus, a reveal and an undo. Make sure nothing in the panel overflows and the console shows no errors.
