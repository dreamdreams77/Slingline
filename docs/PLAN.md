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
| `src/world` | Procedural building kit, and the three levels that use it |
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
