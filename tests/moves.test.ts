import { BoxGeometry, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { DT } from '../src/core/tune';
import { decodeRun, encodeRun } from '../src/save/share';
import { GhostPlayer, GhostRecorder } from '../src/save/ghost';
import { initPhysics } from '../src/sim/physics';
import { gustAt, type StepInput } from '../src/sim/player';
import { Session } from '../src/sim/session';
import type { Anchor, LevelSim } from '../src/world/types';

beforeAll(initPhysics);

const quad = (v: number[]) => ({ vertices: new Float32Array(v), indices: new Uint32Array([0, 2, 1, 0, 3, 2, 0, 1, 2, 0, 2, 3]), post: false });
const floor = (s = 300, y = 0) => quad([-s, y, -s, s, y, -s, s, y, s, -s, y, s]);
const level = (over: Partial<LevelSim> = {}): LevelSim => ({
  id: 't', name: 't', colliders: [floor()], anchors: [], posts: [], gates: [], winds: [], finish: false, lessons: [],
  checkpoints: [{ name: 's', pos: new Vector3(), dir: new Vector3(0, 0, -1), radius: 1, spawn: new Vector3(0, 0.95, 0), yaw: 0, killY: -50 }], ...over,
});
const input = (o: Partial<StepInput> = {}): StepInput => ({ mx: 0, my: 0, yaw: 0, aimOrigin: new Vector3(), aimDir: new Vector3(0, 0, -1), jump: false, tether: false, tuck: 0, open: 0, assist: 1, ...o });
const point = (id: string, a: Vector3, o: Partial<Anchor> = {}): Anchor => ({ id, kind: 'point', a, ...o } as Anchor);
/** Hold the line at whatever is nearest the way to `at`. */
const reach = (s: Session, at: Vector3, o: Partial<StepInput> = {}) => { const h = s.player.hand; s.step(input({ tether: true, aimOrigin: h, aimDir: at.clone().sub(h).normalize(), ...o })); };
const seen = (s: Session) => new Set(s.events.map((e) => e.type));

describe('slingshot', () => {
  const up = new Vector3(0, 9, -14);
  it('holds you still, draws as you back away, and throws you at the socket', () => {
    const s = new Session(level({ anchors: [point('a', up)] })), p = s.player;
    for (let i = 0; i < 60; i++) s.step(input());
    for (let i = 0; i < 90; i++) reach(s, up);
    expect(p.planted).toBe(true); expect(p.pos.length()).toBeLessThan(1.5);
    for (let i = 0; i < 150; i++) reach(s, up, { my: -1 });
    expect(p.tether.charge).toBeGreaterThan(0.9); expect(p.pos.z).toBeGreaterThan(2);
    s.step(input()); expect(seen(s)).toContain('sling'); expect(p.speed).toBeGreaterThan(35); expect(p.vel.y).toBeGreaterThan(8); expect(p.vel.z).toBeLessThan(-20);
  });
  it('never backs you off a ledge', () => {
    const s = new Session(level({ colliders: [floor(3)], anchors: [point('a', up)] })), p = s.player;
    for (let i = 0; i < 60; i++) s.step(input());
    for (let i = 0; i < 400; i++) reach(s, up, { my: -1 });
    expect(p.grounded).toBe(true); expect(p.tether.charge).toBeGreaterThan(0.9);
  });
});

it('line jump turns the pull into height', () => {
  const run = (jump: boolean) => {
    const a = new Vector3(0, 40, 0), s = new Session(level({ anchors: [point('a', a)] })), p = s.player; p.reset(new Vector3(0, 24, 12)); s.step(input()); p.vel.set(0, -4, -22);
    for (let i = 0; i < 70; i++) reach(s, a);
    expect(p.tether.active).toBe(true); expect(p.tether.charge).toBeGreaterThan(0.15);
    s.events.length = 0; reach(s, a, { jump }); return { vy: p.vel.y, seen: seen(s), on: p.tether.active };
  };
  const a = run(true), b = run(false); expect(a.seen).toContain('linejump'); expect(a.on).toBe(false); expect(a.vy - b.vy).toBeGreaterThan(4);
});

it('wall run carries you along a runnable wall and kicks you off it; a plain wall does not', () => {
  const go = (wall: boolean) => {
    const m = new BoxGeometry(2, 40, 60).translate(5, 25, -20), w = { vertices: new Float32Array(m.attributes.position.array), indices: new Uint32Array(m.index!.array), post: false, wall }, s = new Session(level({ colliders: [floor(300, -40), w] })), p = s.player;
    p.reset(new Vector3(1.5, 25, 0)); p.vel.set(9, 0, -16);
    for (let i = 0; i < 100; i++) s.step(input({ my: 1, mx: 0.3 }));
    const drop = 25 - p.pos.y, on = !!p.wall; s.step(input({ my: 1, jump: true })); return { drop, on, vx: p.vel.x, seen: seen(s) };
  };
  const a = go(true), b = go(false);
  expect(a.on).toBe(true); expect(a.seen).toContain('wallrun'); expect(a.seen).toContain('walljump'); expect(a.vx).toBeLessThan(-6); expect(a.drop).toBeLessThan(3);
  expect(b.on).toBe(false); expect(b.drop).toBeGreaterThan(6);
});

describe('sockets', () => {
  it('slide along their rail while you hang on, and go home when you let go', () => {
    const home = new Vector3(0, 30, -4), s = new Session(level({ anchors: [point('a', home, { slide: { to: new Vector3(30, 30, -4), speed: 10 } })] })), p = s.player, a = p.sockets.list[0];
    p.reset(new Vector3(0, 16, 0)); s.step(input()); for (let i = 0; i < 120 * 5; i++) reach(s, a.a.clone());
    expect(p.tether.active).toBe(true); expect(a.a.x).toBeCloseTo(30, 1); expect(p.pos.x).toBeGreaterThan(15);
    for (let i = 0; i < 120 * 5; i++) s.step(input()); expect(a.a.distanceTo(home)).toBeLessThan(0.01);
  });
  it('brittle ones let go after their hold, then grow back', () => {
    const at = new Vector3(0, 30, -4), s = new Session(level({ anchors: [point('a', at, { brittle: 1.2 })] })), p = s.player; p.reset(new Vector3(0, 16, 0)); s.step(input()); let t = 0;
    while (!seen(s).has('snap') && t < 5) { reach(s, at); t += DT; }
    expect(t).toBeGreaterThan(1.1); expect(t).toBeLessThan(2); expect(p.tether.active).toBe(false); expect(p.sockets.list[0].gone).toBeGreaterThan(0);
    for (let i = 0; i < 120 * 8; i++) s.step(input()); expect(p.sockets.list[0].gone).toBeLessThanOrEqual(0);
  });
});

it('gusts come and go on a fixed beat', () => {
  const g = { period: 4, phase: 0 }, v = Array.from({ length: 80 }, (_, i) => gustAt(g, i / 10));
  expect(Math.max(...v)).toBeGreaterThan(0.98); expect(v.filter((x) => x === 0).length).toBeGreaterThan(30); expect(gustAt(g, 1.3)).toBeCloseTo(gustAt(g, 5.3), 6);
});

it('a lift under a ceiling never pins you there', () => {
  const s = new Session(level({ colliders: [floor(300, -30), floor(12, 14)], winds: [{ a: new Vector3(0, -30, 0), b: new Vector3(0, 13, 0), radius: 5, accel: 60, max: 24 } as unknown as LevelSim['winds'][number]] })), p = s.player; let up = 0;
  for (let i = 0; i < 120 * 6; i++) { s.step(input()); if (p.pos.y > 12 && p.speed < 0.5) up++; }
  expect(up).toBeLessThan(120);
});

describe('shared runs', () => {
  const run = () => { const r = new GhostRecorder(); for (let i = 0; i < 600; i++) r.push(new Vector3(Math.sin(i / 40) * 20, 30 + Math.cos(i / 25) * 9, -i * 0.8), i % 50 < 20 ? 9 : 1, i % 50 < 20 ? new Vector3(0, 60, -i * 0.8) : null); return { level: 'daily-2027-01-05', time: 20.123, ghost: r.encode() }; };
  it('survive the trip as a code and as a link', async () => {
    const r = run(), code = await encodeRun(r); expect(code).toMatch(/^[\w-]+$/); expect(code.length).toBeLessThan(2000);
    for (const text of [code, `https://example.com/play/#g=${code}`, `  ${code}\n`]) {
      const back = await decodeRun(text); expect(back).toMatchObject({ level: r.level, time: r.time });
      const [a, b] = [new GhostPlayer(r.ghost), new GhostPlayer(back!.ghost)]; for (let t = 0; t < 18; t += 0.37) expect(a.at(t)!.pos.distanceTo(b.at(t)!.pos)).toBeLessThan(0.5);
    }
  });
  it('anything else is refused quietly', async () => {
    const code = await encodeRun(run());
    for (const bad of ['', 'hello', '#g=', code.slice(0, 200), code.slice(40), 'A'.repeat(70000), '<script>', `x${code}`]) expect(await decodeRun(bad), bad.slice(0, 20)).toBeNull();
  });
});
