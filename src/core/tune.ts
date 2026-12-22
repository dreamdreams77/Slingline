/** Every feel constant lives here. Units: metres, seconds, m/s, m/s². */
export const DT = 1 / 120;

export const TUNE = {
  gravity: 22,
  body: { radius: 0.42, half: 0.48 },

  ground: { run: 11.5, accel: 62, overspeedDrag: 3.2, stop: 34, slopePull: 36, minNormalY: 0.64 },
  jump: { speed: 10.4, coyote: 0.13, buffer: 0.16, cut: 0.5 },
  air: { steer: 13, carve: 1.15, drag: 0.0034, maxSpeed: 64 },
  dive: { accel: 20, forward: 9 },
  brake: { drag: 1.7, lift: 13, fallCap: 9 },

  tether: {
    range: 60,
    min: 4.5,
    max: 60,
    /** Spring rate and damping per unit mass: the line is elastic, not a rigid rod. */
    k: 95,
    c: 8,
    /** Beyond this strain the line behaves as a hard limit. */
    maxStrain: 0.12,
    reel: 11,
    pay: 14,
    /** Slack is quietly gathered at this rate so the line stays readable. */
    slack: 9,
    /** Share of the speed lost when the line snaps taut that is redirected along the arc. */
    redirect: 0.82,
    steer: 12,
    /** Line acceleration (m/s²) that reads as full tension. */
    fullLoad: 78,
    chargeUp: 7,
    chargeDown: 0.95,
    launch: 9,
    aimBlend: 0.3,
    /** A press that finds nothing for this long sounds a miss; holding keeps reaching regardless. */
    seek: 0.5,
    assistDeg: 26,
    /** Weight of aiming below a socket, relative to aiming beside it. */
    assistUp: 0.45,
  },

  /** Feet planted, line drawn back like a catapult. */
  plant: { draw: 6, pace: 0.95, base: 10, power: 33, minRise: 0.3, aim: 0.22 },
  /** Jumping off a loaded line spends its charge on height, and some pace. */
  lineJump: { minCharge: 0.15, base: 4.5, power: 12.5, keep: 0.86 },
  wall: { minSpeed: 3.5, pace: 17, gravity: 0.2, hold: 1.25, fade: 0.9, kick: 9.5, rise: 9.5 },

  flow: { decay: 0.045, idleDecay: 0.3, idleSpeed: 9, minGap: 10 },
  gateBoost: 2.5,
} as const;
