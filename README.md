# SLINGLINE

A momentum sport above the clouds. Run, catch a socket with an elastic line, load the swing, let go at the right moment.

![Swinging through the Cradle](docs/screens/desktop-swing.jpg)

```
npm install
npm run dev            # play at the printed address
npm run build          # static site in dist/
npm run build:pages    # refresh play/, the copy GitHub Pages serves; run before pushing main
node tools/ghosts.mjs   # re-record the medal ghosts after changing a course, a medal or the feel
npm run build:single   # one self-contained HTML file in dist-single/
npm test               # physics, every course, a year's sample of daily lines, control mashing
```

**First Line** teaches every move in nine short rooms. **The Yard** is untimed practice with every kind of socket.

**Courses**, each with medals, your best run as a ghost, and sections you can practise on their own:

| | | Gold / silver / bronze |
|---|---|---|
| Coral Meridian | Arches, spindles and one enormous catch, with several lines through it | 38 / 52 / 78 s |
| Sunspire | Up and around one tower: slingshots, a lift, wall runs | 36 / 52 / 85 s |
| Meridian Reversed | The first course flown home, with its own checkpoints | 35 / 49 / 78 s |
| Stormreach | Crosswinds, turning wheels, sockets that will not hold | 36 / 52 / 85 s |

**Daily Line** is a short course built from the date (UTC), so everyone gets the same one.

**Medal ghosts.** The next medal you have not won flies ahead of you in its own colour. Once you have gold, you race your best run. Settings can fix it on one medal, your best, or nobody.

**Race a friend.** *Share this run* on the results screen copies a link that contains the whole run. Opening it puts your ghost in their sky. There are no accounts and no server.

**Install.** The hosted game can be added to a home screen and then opens without a connection.

![Racing the gold ghost](docs/screens/gold-ghost.jpg)
![Stormreach](docs/screens/stormreach.jpg)
![Running a wall on Sunspire](docs/screens/sunspire-wall-run.jpg)

| | Keyboard and mouse | Touch (landscape is best) |
|---|---|---|
| Run, lean, steer | WASD | Left thumb |
| Look | Mouse | Drag open sky, or slide sideways on Line |
| Catch and swing, launch | Hold left mouse, release | Hold Line, release |
| Reel in / dive in the air | Shift | Slide up on Line / Dive |
| Pay out / air-brake | Right mouse or Q | Slide down on Line / Brake |
| Jump | Space | Jump |
| Slingshot, standing on a deck | Hold left mouse, back away with S, release | Hold Line, stick back, release |
| Line jump, on a loaded swing | Space | Jump |
| Wall run, on walls with glowing lines | Jump at the wall and keep moving; Space kicks off | The same, with Jump |
| Back to checkpoint | R | Reset |
| Restart, pause | T, Esc | Pause menu |

Pay-out is on the right mouse button because Ctrl+W closes the browser tab. Left Ctrl also works.

Settings cover sensitivity, camera assist, camera shake, speed lens, separate sound levels, graphics and the ghost.

More: [how it is built and why](docs/PLAN.md), [what was tested](docs/QA.md).
