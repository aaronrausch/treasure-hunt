# Treasure Hunt

A coordinate grid treasure hunt for the whole class. Teams take turns calling out an ordered pair, dig, and use the clue to find the hidden treasure.

**Play:** https://aaronrausch.github.io/treasure-hunt/

## Set up

| Choice | Options |
| --- | --- |
| Map | Windmill Hills, Palm Island, Harbor Coast |
| Grid | 0 to 10, 0 to 20, halves (0 to 5 by ½) |
| Clues | Arrows, hot / cold, steps away |
| Chests | 1, 2 or 3 per round |
| Teams | 2 to 6 (type over a name to rename it) |

## Play

1. A team says a point, like (3, 7).
2. Tap x, then y on the number pad (or tap the spot on the map), then **Dig**.
3. The path walks across x, then up y. A miss leaves a clue on the map.

**Flipped!** If a team digs (7, 3) and the treasure is at (3, 7), they get one more dig to switch x and y.

## Keyboard

| Keys | Does |
| --- | --- |
| `3` `7` `Enter` | Dig at (3, 7) |
| `1` `,` `0` `Enter` | Dig at (1, 0) — use `,` when the next number could join the first |
| `3` `.` | 3½ (halves grid) |
| `Backspace` / `Esc` | Fix a number / clear both |
| `Ctrl` + `Z` | Undo the last dig |

## Files

Plain HTML, CSS and JavaScript with no build step. Settings and the current game are saved in the browser. The Lexend font is included under the SIL Open Font License (`fonts/OFL.txt`).
