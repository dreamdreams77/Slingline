import { beforeAll, describe, expect, it } from 'vitest';
import { G, GHOST_HZ, GhostPlayer } from '../src/save/ghost';
import { MEDAL_GHOSTS } from '../src/save/medalGhosts';
import { decodeRun } from '../src/save/share';
import { initPhysics, PhysicsWorld } from '../src/sim/physics';
import { Pilot } from '../src/sim/pilot';
import { Session } from '../src/sim/session';
import { BUILD, COURSES, DAILY_SECTIONS } from '../src/world/catalog';
import { buildDaily, dailySpec } from '../src/world/levels/daily';
import * as routes from './routes';

beforeAll(initPhysics);

describe('the course list', () => {
  for (const c of COURSES) it(`describes ${c.name} as it is built`, () => {
    const sim = BUILD[c.id]().sim;
    expect(sim.name).toBe(c.name); expect(sim.medals).toEqual(c.medals); expect(sim.checkpoints.length - 1).toBe(c.sections.length); expect(sim.finish).toBe(true);
  });
});

describe('new courses', () => {
  for (const id of ['climb', 'storm', 'reverse'] as const) it(`${id} can be finished in gold time without a recovery`, () => {
    const s = new Session(BUILD[id]().sim), p = new Pilot(s, routes[id]);
    while (!p.done && s.time < 90 && s.stats.recoveries === 0) p.step();
    expect(s.finished, p.log.slice(-6).join('\n')).toBe(true);
    expect(s.time).toBeLessThan(s.level.medals!.gold); expect(s.splits.length).toBe(s.level.checkpoints.length - 1);
  });
});

describe('after a fall', () => {
  // Checkpoints put you back standing still, so every section must be finishable from there. Where each script picks up:
  const route = { course: routes.main, climb: routes.climb, storm: routes.storm, reverse: routes.reverse, tutorial: routes.tutorial };
  for (const [id, starts] of Object.entries(routes.pickUp) as [keyof typeof route, readonly number[]][]) it(`${id} can be picked up from every checkpoint`, () => {
    const sim = BUILD[id]().sim; expect(starts.length).toBe(sim.checkpoints.length - 1);
    starts.forEach((k, c) => {
      const s = new Session(sim); s.practice = c; s.restart(); const p = new Pilot(s, route[id].slice(k)); let fell = false;
      while (!p.done && !s.sectionDone && !fell && s.time < 30) { p.step(); fell = s.events.some((e) => e.type === 'recover'); s.events.length = 0; }
      expect(s.sectionDone || s.finished, `${sim.checkpoints[c].name}\n${p.log.join('\n')}`).toBe(true); s.free();
    });
  });
});

describe('medal ghosts', () => {
  for (const c of COURSES) for (const medal of ['gold', 'silver', 'bronze'] as const) it(`${c.name}, ${medal}: earns its medal on the course as it is now`, async () => {
    const run = (await decodeRun(MEDAL_GHOSTS[c.id][medal]))!, sim = BUILD[c.id]().sim, g = new GhostPlayer(run.ghost), phys = new PhysicsWorld(sim.colliders), end = sim.checkpoints.at(-1)!;
    expect(run.level).toBe(c.id); expect(run.time).toBeLessThanOrEqual(c.medals[medal]); expect(run.time).toBeGreaterThan(c.medals[medal] - 1);
    expect(g.at(0)!.pos.distanceTo(sim.checkpoints[0].spawn)).toBeLessThan(2); expect(g.at((g.frames - 2) / GHOST_HZ)!.pos.distanceTo(end.pos)).toBeLessThan(end.radius + 5);
    // If somebody moves a wall or a deck, the ghost would fly through it or stand on nothing.
    let through = 0, onAir = 0, ground = 0;
    for (let t = 0.2; t < run.time - 0.4; t += 0.1) {
      const a = g.at(t)!, b = g.at(t + 0.1)!; if (a.pos.distanceTo(b.pos) < 7 && phys.segment(a.pos, b.pos)) through++;
      if (a.flags & G.ground && b.flags & G.ground) { ground++; if (!phys.segment(a.pos, a.pos.clone().setY(a.pos.y - 2.2), true)) onAir++; }
    }
    phys.free(); expect(through).toBeLessThan(3); expect(onAir / ground).toBeLessThan(0.08);
  });
});

describe('Daily Line', () => {
  const days = Array.from({ length: 24 }, (_, i) => new Date(Date.UTC(2027, 0, 3 + i * 15)).toISOString().slice(0, 10));
  it('is the same for everyone on one day and different on the next', () => {
    expect(dailySpec(days[0])).toEqual(dailySpec(days[0])); expect(dailySpec(days[0])).not.toEqual(dailySpec(days[1]));
    const [a, b] = [buildDaily(days[0]).sim, buildDaily(days[0]).sim]; expect(a.colliders.length).toBe(b.colliders.length); expect(a.colliders.at(-1)!.vertices).toEqual(b.colliders.at(-1)!.vertices);
  });
  it('can be finished on days sampled across a year', () => {
    for (const day of days) { const sim = buildDaily(day).sim, s = new Session(sim), log = routes.flyDaily(s, dailySpec(day)); expect(s.finished, `${day}\n${log.slice(-6).join('\n')}`).toBe(true); expect(sim.checkpoints.length - 1).toBe(DAILY_SECTIONS.length); s.free(); }
  });
});

describe('section practice', () => {
  it('starts at the section, stops at the next checkpoint, and restarts there', () => {
    const s = new Session(BUILD.course().sim); s.practice = 1; s.restart();
    expect(s.player.pos.distanceTo(s.level.checkpoints[1].spawn)).toBeLessThan(1);
    const from = routes.main.findIndex((m) => m.to.z < s.level.checkpoints[1].spawn.z - 4), p = new Pilot(s, routes.main.slice(from));
    let done: { index: number; time: number } | null = null;
    while (!done && s.time < 40) { p.step(); for (const e of s.events) if (e.type === 'section') done = e; s.events.length = 0; if (p.i >= routes.main.length - from) break; }
    if (!done) { // whichever way the script goes, crossing the checkpoint is what ends it
      const c = s.level.checkpoints[2]; s.player.pos.copy(c.pos).addScaledVector(c.dir, -0.6); s.player.vel.copy(c.dir).multiplyScalar(20);
      for (let i = 0; i < 30 && !done; i++) { s.step({ ...p.input(), tether: false }); for (const e of s.events) if (e.type === 'section') done = e; }
    }
    expect(done).toMatchObject({ index: 1 }); expect(s.sectionDone).toBe(true); expect(s.finished).toBe(false);
    s.restart(); expect(s.sectionDone).toBe(false); expect(s.time).toBe(0); expect(s.checkpoint).toBe(1);
  });
});
