# Plan and decisions

## Overlap with existing repositories

The account's public, non-fork repositories were checked by file tree and README. None has a grapple, tether or swinging game. The two nearest:

| Repository | What is close | How Slingline stays apart |
|---|---|---|
| Kilnframe | A runner whose coil wraps posts; races a ghost | 3D, free movement, an elastic line with stored tension. Wrapping conserves speed and shortens the arc; it is not a pickup or a state |
| The Weather Thieves | Three.js sky islands with timed medals | One authored course raced on a line, not an island to explore. No characters, tasks or collecting |

No code, assets, names or layouts were reused. The supplied reference image was used for mood only.

## Shape of the code

| Folder | Job |
|---|---|
| `src/sim` | The game itself at a fixed 120 Hz. No rendering or DOM, so tests run the real thing |
| `src/world` | Procedural building kit, the levels that use it, and the list of courses (`catalog.ts`) |
| `src/render` | Sky, materials, athlete, line, camera, particles |
| `src/input`, `src/ui`, `src/audio`, `src/save` | One concern each |
| `src/game.ts` | Wires them together; interpolates between simulation steps |

Every feel constant is in `src/core/tune.ts`.

## The tether, and what it trades away

The line is a chain of fixed bend points plus **one live elastic segment**. The segment pulls with a spring and damper, and becomes a hard limit at 12% stretch. When it meets a post it lays bend points along the tangent; swinging back lifts them off again. The drawn line uses exactly these points, so what you see is what is pulling you.

- **Why not a rope of rigid bodies?** Those stretch, jitter and lose energy at speed, and energy is the whole game here.
- **Cost:** the line has no weight and never collides with itself. Wrapped sections are fixed to the post and do not slip. Slack is drawn as a curve and is not simulated.
- **Deliberate unreality:** when a slack line snaps taut, 82% of the speed that would be lost is turned along the arc. Realistic catches felt like hitting a wall.

The athlete is a swept capsule and not a Rapier body, because the solver's friction and bounce would eat momentum. Rapier supplies the collision world and queries.

## Release

Launch strength comes from tension stored during the swing. Exit angle scales it, and the direction bends slightly toward where you look. Letting go early or on the way down gives little; letting go loaded and rising gives the full slingshot.

## Slingshot, line jump, wall run

Each new move spends something the game already had, so there is no new meter or button.

- **Slingshot:** a line held on the ground braces you. Backing away draws it; letting go throws you at the socket. Heels dig in at an edge, so drawing never walks you off. The pull follows intent, so a wall at your back does not cheat you.
- **Line jump:** jumping on a loaded swing turns the pull into height instead of distance.
- **Wall run:** only walls marked with glowing lines. Gravity is mostly off for about a second, then returns.

## Moving sockets

Levels never change once built. Positions of sliding, turning and brittle sockets live in `Sockets`, one copy per attempt, and depend only on the steps taken. Restarts and tests are therefore exact. A line on a moving socket is solved in the socket's own frame, which is why a wheel throws you.

## Daily Line

The date seeds four pieces from seven kinds, joined by safe decks. Medals follow the pieces chosen. The scripted player flew all 364 days tried from the first date in the sweep, and the test suite repeats a sample.

## Shared runs

Position is kept 15 times a second to 1/16 m, stored as changes in speed, compressed, and placed after the `#` of the link, which browsers do not send to the host. About 1,000 characters for 30 seconds. Codes come from strangers, so sizes and ranges are checked before anything is used. A code is a claim, not proof: nothing stops somebody writing a false one.

## Medal ghosts

Each is a real run in the simulation, recorded by `tools/ghosts.mjs` and stored as an ordinary shared-run code. Slower medals are not slowed-down fast runs: the athlete rests on decks and sometimes falls and goes again from the checkpoint. That keeps the ghost's line on sockets that are really there, and gives a bronze rival you can pass. Tests check that every ghost still earns its medal and does not pass through walls or stand on air, so a changed course cannot keep a stale one.

## Hosted copy

`play/` holds a service worker that stores exactly the files of that build. The page itself is fetched from the network when there is one, so an update is never a visit late. The single-file build has none of this.
