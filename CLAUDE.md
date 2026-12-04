# Treasure Hunt

A coordinate grid treasure hunt for a 5th grade class, played on a classroom projector. Teams call out an ordered pair, the game digs there, and a miss leaves a clue on the map.

Live at https://aaronrausch.github.io/treasure-hunt/ (GitHub Pages, deployed from `main`, repo root). A push to `main` updates the live site a minute or two later.

## Working style

Before a medium or large change, ask questions until the request is clear, then restate it in your own words before starting.

## Files

- `index.html`: markup for the two screens, setup (`#setup`) and play (`#play`).
- `css/style.css`: all styles. Sizes use `vh` so the game fills a projector. Media queries compact the side panel for 16:10 and 4:3 screens.
- `js/maps.js`: map art as `window.TH_MAPS` (Windmill Hills, Palm Island, Harbor Coast). Ink line drawings built as SVG strings. `isLand(u, v)` keeps treasure off the water.
- `js/game.js`: state, rules, rendering, sound (Web Audio) and confetti.
- `fonts/`: Lexend (variable woff2) and its OFL license.

No build step, no dependencies, no frameworks. Keep it plain HTML, CSS and JavaScript that runs from any static host.

## Game rules as built

- Grid levels: `ten` (0 to 10), `twenty` (0 to 20), `halves` (0 to 5 by ½). Every point is stored as an index `(i, j)` from 0 to N; `fmt(i)` turns an index into its label, such as `3½`.
- Clue after a miss (`settings.clue`): `arrows` (direction to the nearest chest), `heat` (hot, warm, cool, cold by distance), `steps` (grid steps across plus up or down).
- 1 to 3 chests per round, 2 to 6 teams. The turn passes after every dig.
- Flipped: if a team digs (a, b) and a chest is at (b, a), the game says "Flipped!" and that team gets one more dig.
- The path animation walks across x, then up y. x is always burnt orange and y is always teal, everywhere in the UI.
- Settings, preferences and the current game are saved in `localStorage` (`treasureHunt.*.v1`), so a reload offers "Resume game". Undo uses an in-memory history.
- Teacher controls: number pad, tapping the map, or the keyboard (`3` `7` `Enter`; `,` separates numbers; `.` adds ½; `Ctrl+Z` undoes).

## Look: the teacher's Classroom design system

- Lexend everywhere, Verdana as the fallback.
- Warm paper `#F7F4EC`, navy ink `#1B2A41`, accent burnt orange `#A9480E`, highlight gold `#FFD84D`.
- Very large type that reads from the back of the room. Nothing important under about 24px at 1920×1080.
- Little text. Short lines, nothing written about the game on the game. Show, don't tell.
- Minimal design: no drop shadows, gradients, emoji or decorative icons. Map art stays simple ink line drawings. The treasure celebration (confetti and chest pop) is the one deliberate flourish.
- Team colors are functional and color-blind friendly: Red `#D55E00`, Blue `#0072B2`, Green `#009E73`, Gold `#E69F00`, Purple `#8A5BB0`, Sky `#56B4E9`.

## Testing

Serve the folder (`python3 -m http.server`) and check it in a browser at 1920×1080, 1366×768 and 1024×768 (older 4:3 projectors). Play through each map, grid level and clue type, including a flip and a find, and make sure the console shows no errors.
