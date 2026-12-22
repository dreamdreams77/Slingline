# QA notes

## Checked

- **Automated tests (19):** tether physics, five routes through the course, the tutorial start to finish, determinism, better lines being faster, and 45-second control mashing on every level (no broken physics, no embedding in walls, no stranding).
- **Real browser play:** `tools/playtest.mjs` plays in Chromium using only real key, mouse and multi-touch events. A script chooses the intentions; the game sees ordinary input.

| Input | Route | Time | Falls |
|---|---|---|---|
| Keyboard and mouse | Main | 35.58 | 0 |
| Keyboard and mouse | High rail | 31.76 | 1 |
| Keyboard and mouse | Low road | 58.85 | 2 |
| Touch | Main | 36.02 (41.41 on another run) | 0 (1) |
| Touch | Needle | 30.03 | 0 |
| Touch | Low road | 53.15 | 1 |
| Both | First Line | about 26.5 | 0 |

- **App flow, on the single-file build:** pause freezes the clock, recover, restart, resume, settings and best time after a reload, damaged ghost data, switching between touch and mouse, sound output, no errors, no outside requests.

## Found by playing, and fixed

- A held line gave up after half a second, so catching late meant falling with the button down. It now reaches until it catches.
- Sockets overhead were outside the aim assist when looking where you were going. Aiming low is now forgiven more than aiming wide.
- A thumb just short of full tilt was braked to jogging pace on steep slopes.
- Shift+R restarted the whole run, although Shift is also dive.
- Resuming quickly after Esc disabled mouse capture for good. One touch on a hybrid laptop disabled the mouse for good.
- Tutorial landings after the wrap and before the dive punished ordinary attempts.

## Not verified

- **Frame rate on real phones or graphics cards.** The test machine draws in software. The course drew about 85 calls and 270,000 triangles where measured in the low setting, simulation takes under 1 ms a frame, and resolution drops automatically if frames run long.
- **Safari and Firefox.** Only Chromium was available.
- **Captured mouse look.** Capture engages, but automated Chrome reports false movement while captured, so scripted play used the uncaptured path.
- **People.** Medal times come from scripted play. Expect to adjust them after a few real runs.
- **By ear.** Sound levels were measured, not listened to.
