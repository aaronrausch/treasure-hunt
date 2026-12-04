# Treasure Hunt

A coordinate grid treasure hunt for the whole class. Teams take turns calling out an ordered pair, dig, and use the clue to find the hidden treasure.

**Play:** https://aaronrausch.github.io/treasure-hunt/

## Set up

| Choice | Options |
| --- | --- |
| Map | Windmill Hills, Palm Island, Harbor Coast, plus a fade slider for the map art |
| Grid | 0 to 10, 0 to 20, halves (0 to 5 by ½) |
| Clues | Arrows (main direction only), hot / warm / cold, steps away (as a range) |
| Chests | 1, 2 or 3 per round, worth 2, 3 and 5 points by default (editable) |
| Bonuses | Off, sometimes, often |
| Path | Off, Show (the dig walks across x, then up y), Draw (a student taps the path) |
| Teams | 2 to 6 (type over a name to rename it) |

## Play

1. A team says a point, like (3, 7).
2. Tap x, then y on the number pad (or tap the spot on the map), then **Dig**. In **Draw** mode, a student taps the x-axis at x, then taps straight up to y, and the triangle closes before they dig.
3. A miss leaves a clue. Only each team's newest clue stays on the map.

A chest's points show when it's dug up. Misses sometimes give a bonus: dig again, +1 point, next find ×2, or a map hint (the quarter of the map with the nearest chest).

**Flipped!** If a team digs (7, 3) and the treasure is at (3, 7), they get one more dig to switch x and y.

**Settings** (in the game): Path, map fade, sound, reveal treasure, full screen, and back to setup.

## Keyboard

| Keys | Does |
| --- | --- |
| `3` `7` `Enter` | Dig at (3, 7) |
| `1` `,` `0` `Enter` | Dig at (1, 0). Use `,` when the next number could join the first |
| `3` `.` | 3½ (halves grid) |
| `Backspace` / `Esc` | Fix a number / clear both |
| `Ctrl` + `Z` | Undo the last dig |

## Files

Plain HTML, CSS and JavaScript with no build step. Settings and the current game are saved in the browser. The Lexend font is included under the SIL Open Font License (`fonts/OFL.txt`).
