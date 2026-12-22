import { beforeAll, describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { DT } from '../src/core/tune';
import { initPhysics } from '../src/sim/physics';
import { Session } from '../src/sim/session';
import type { StepInput } from '../src/sim/player';
import type { LevelSim, Post } from '../src/world/types';

beforeAll(() => initPhysics());

const quad = (s: number, y: number) => ({
  vertices: new Float32Array([-s, y, -s, s, y, -s, s, y, s, -s, y, s]), indices: new Uint32Array([0, 2, 1, 0, 3, 2]), post: false,
});
const level = (over: Partial<LevelSim> = {}): LevelSim => ({
  id: 't', name: 't', colliders: [quad(500, 0)], anchors: [], posts: [], gates: [], winds: [], finish: false, lessons: [],
  checkpoints: [{ name: 's', pos: new Vector3(), dir: new Vector3(0, 0, -1), radius: 1, spawn: new Vector3(0, 0.95, 0), yaw: 0, killY: -50 }], ...over,
});
const input = (o: Partial<StepInput> = {}): StepInput => ({
  mx: 0, my: 0, yaw: 0, aimOrigin: new Vector3(), aimDir: new Vector3(0, 0, -1), jump: false, tether: false, tuck: 0, open: 0, assist: 1, ...o,
});
/** Puts the player on the line at `start` with velocity, bypassing aim. */
const hang = (s: Session, anchor: Vector3, start: Vector3, vel: Vector3) => {
  const p = s.player; p.reset(start); p.vel.copy(vel);
  p.step(input(), DT);
  p.tether.attach({ id: 'a', kind: 'point', a: anchor }, anchor, p.hand);
  (p as unknown as { tetherHeld: boolean }).tetherHeld = true;
};

describe('body', () => {
  it('stands, runs at a steady pace and jumps', () => {
    const s = new Session(level());
    for (let i = 0; i < 60; i++) s.step(input());
    expect(s.player.grounded).toBe(true);
    for (let i = 0; i < 120; i++) s.step(input({ my: 1 }));
    expect(s.player.speed).toBeCloseTo(11.5, 0);
    expect(s.player.pos.z).toBeLessThan(-8);
    let top = 0;
    for (let i = 0; i < 90; i++) { s.step(input({ my: 1, jump: true })); top = Math.max(top, s.player.pos.y); }
    expect(top).toBeGreaterThan(2.9);
  });
  it('never tunnels at top speed', () => {
    const s = new Session(level());
    s.player.reset(new Vector3(0, 60, 0)); s.player.vel.set(0, -64, -20);
    for (let i = 0; i < 240; i++) s.step(input());
    expect(s.player.pos.y).toBeGreaterThan(0.85);
  });
});

describe('tether', () => {
  const A = new Vector3(0, 60, 0);
  it('swings like a pendulum and keeps its energy', () => {
    const s = new Session(level());
    hang(s, A, new Vector3(0, 48, 18), new Vector3());
    const E = () => s.player.vel.lengthSq() / 2 + 22 * s.player.pos.y;
    const e0 = E(); let maxSpeed = 0, minZ = 0;
    for (let i = 0; i < 120 * 4; i++) { s.step(input({ tether: true })); maxSpeed = Math.max(maxSpeed, s.player.speed); minZ = Math.min(minZ, s.player.pos.z); }
    expect(minZ).toBeLessThan(-14);
    expect(maxSpeed).toBeGreaterThan(17);
    expect(Math.abs(E() - e0) / e0).toBeLessThan(0.12);
  });
  it('gains speed when reeled through the bottom of the arc', () => {
    const run = (tuck: number) => {
      const s = new Session(level()); let best = 0;
      hang(s, A, new Vector3(0, 48, 18), new Vector3());
      for (let i = 0; i < 260; i++) { s.step(input({ tether: true, tuck: i > 100 ? tuck : 0 })); best = Math.max(best, s.player.speed); }
      return best;
    };
    expect(run(1)).toBeGreaterThan(run(0) + 3);
  });
  it('rewards release timing: a loaded upswing flies much further than an early let-go', () => {
    const fly = (when: (s: Session) => boolean) => {
      const s = new Session(level({ colliders: [quad(500, 0)] })); let held = true;
      hang(s, A, new Vector3(0, 46, 20), new Vector3(0, 0, -6));
      for (let i = 0; i < 1500; i++) {
        if (held && when(s)) held = false;
        s.step(input({ tether: held }));
        if (!held && s.player.pos.y < 30) return -s.player.pos.z;
      }
      return -999;
    };
    const early = fly((s) => s.player.pos.z < 12);
    const timed = fly((s) => s.player.pos.z < 0 && s.player.vel.y > s.player.speed * 0.5);
    const late = fly((s) => s.player.pos.z < -2 && s.player.vel.y < 0.5);
    expect(timed).toBeGreaterThan(early + 15);
    expect(timed).toBeGreaterThan(late + 8);
  });
  it('winds round a post, shortens, and unwinds again', () => {
    const post: Post = { id: 'p', base: new Vector3(0, 0, 0), height: 100, radius: 2 };
    const s = new Session(level({ posts: [post] }));
    const t = s.player.tether, a = new Vector3(0, 50, 20);
    t.attach({ id: 'a', kind: 'point', a }, a, new Vector3(4, 50, -12));
    const orbit = (from: number, to: number) => { for (let i = 0; i <= 400; i++) { const th = from + ((to - from) * i) / 400; t.wrap(new Vector3(Math.sin(th) * 12, 50, -Math.cos(th) * 12)); } };
    orbit(0.4, -2.2);
    expect(t.nodes.length).toBeGreaterThan(8);
    for (const n of t.nodes.slice(1)) expect(Math.hypot(n.p.x, n.p.z)).toBeCloseTo(2, 3);
    const free = t.live;
    let path = 0; for (let i = 1; i < t.nodes.length; i++) path += t.nodes[i].p.distanceTo(t.nodes[i - 1].p);
    expect(free).toBeCloseTo(t.length - path, 3);
    orbit(-2.2, 0.4);
    expect(t.nodes.length).toBe(1);
  });
  it('bends around ordinary geometry instead of passing through it', () => {
    const wall = { vertices: new Float32Array([-5, 0, 0, 5, 0, 0, 5, 40, 0, -5, 40, 0]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]), post: false };
    const s = new Session(level({ colliders: [quad(500, 0), wall] }));
    const t = s.player.tether, a = new Vector3(0, 50, 10);
    t.attach({ id: 'a', kind: 'point', a }, a, new Vector3(0, 45, -10));
    for (let y = 45; y > 25; y -= 0.1) t.wrap(new Vector3(0, y, -10));
    expect(t.nodes.length).toBe(2);
    expect(Math.abs(t.nodes[1].p.y - 40)).toBeLessThan(1);
    for (let y = 25; y < 46; y += 0.1) t.wrap(new Vector3(0, y, -10));
    expect(t.nodes.length).toBe(1);
  });
});

describe('running downhill', () => {
  it('gives a thumb at 85% tilt nearly the speed of a full key press', async () => {
    const { buildCourse } = await import('../src/world/levels/course'); const { Session } = await import('../src/sim/session'); const { Vector3 } = await import('three');
    const level = buildCourse().sim;
    const roll = (my: number) => { const s = new Session(level); for (let i = 0; i < 120 * 6 && -s.player.pos.z < 50; i++) s.step({ mx: 0, my, yaw: 0, aimOrigin: s.player.hand, aimDir: new Vector3(0, 0, -1), jump: false, tether: false, tuck: 0, open: 0, assist: 1 }); return s.player.speed; };
    expect(roll(0.85)).toBeGreaterThan(roll(1) * 0.93); expect(roll(1)).toBeGreaterThan(14);
  });
});
