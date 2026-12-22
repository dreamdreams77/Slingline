# QA notes

## Checked

- **Automated tests (61):** tether physics; each new move and socket; every course from start to finish without a fall; every checkpoint and tutorial room finishable from a standstill; all 12 medal ghosts valid on today's courses; 24 daily lines across a year; section practice; shared runs and damaged codes; 45-second control mashing on every level (no broken physics, no embedding in walls, no stranding).
- **Daily Line sweep:** the scripted player finished 364 of 364 days, 347 without a fall.
- **Real browser play:** `tools/playtest.mjs` plays in Chromium using only real key, mouse and multi-touch events. A script chooses the intentions; the game sees ordinary input. Latest run of each:

| Course | Keyboard and mouse | Falls | Touch | Falls |
|---|---|---|---|---|
| First Line (nine rooms) | 38.42 | 0 | 43.50 | 1 |
| Coral Meridian | 35.97 | 0 | 41.41 | 1 |
| Sunspire | 32.32 | 0 | 30.57 | 0 |
| Meridian Reversed | 37.97 | 1 | 45.22 | 1 |
| Stormreach | 28.66 | 0 | 37.07 | 1 |
| Daily Line (22 December 2026) | 23.97 | 0 | 22.90 | 0 |

- **App flow, on the single-file build:** pause, recover, restart, settings and best times after a reload, damaged ghost data, switching between touch and mouse, sound output, section practice repeating, sharing and opening a link, pasting a code, beating a rival, yesterday's daily best being dropped, which ghost is chosen, no errors, no outside requests.
- **Hosted build:** the browser reports it as installable, and it opens and plays with the connection off.

## Found by playing, and fixed

- **Ghosts were invisible.** Their shader never compiled, and earlier checks only looked at the ghost's data. They are now confirmed by screenshot, and the app-flow check fails on shader errors.
- Diving low out of the sixth tutorial room could leave you on a ledge under the deck.
- Holding a line on a deck plucked you off it before you could back away. Standing still now braces you.
- The camera sat inside the wall during wall runs. It now swings out over open air.
- Lifts under a deck could pin you to its underside for good. A lift that presses you against something now lets go.
- Leaving Courses after a run left the game believing it was still on the results screen.
- Pressing Enter on a pasted code skipped the challenge screen.
- First version: late catches, aim assist overhead, thumbs just short of full tilt, Shift+R, and mouse capture after Esc.

## Not verified

- **Frame rate on real phones or graphics cards.** The test machine draws in software. Resolution drops automatically if frames run long.
- **Safari and Firefox.** Only Chromium was available. Sharing needs a browser with built-in compression streams.
- **Captured mouse look.** Capture engages, but automated Chrome reports false movement while captured, so scripted play used the uncaptured path.
- **Installing on a real phone.** Checked in desktop Chromium only. iPhones show a written hint instead of a button.
- **People.** Medal times come from scripted play. Expect to adjust them after a few real runs, especially on the new courses.
- **By ear.** Sound levels were measured, not listened to.
