import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { rng } from '../src/core/math';
import { initPhysics } from '../src/sim/physics';
import { Session } from '../src/sim/session';
import { buildCourse } from '../src/world/levels/course';
import { buildTutorial, buildYard } from '../src/world/levels/training';

beforeAll(initPhysics);

/** A player mashing every control for 45 seconds. Nothing may break, embed in a wall, or strand them. */
describe('mashing the controls', () => {
  for (const [name, build] of [['course', buildCourse], ['tutorial', buildTutorial], ['yard', buildYard]] as const) it(`never breaks: ${name}`, () => {
    const level = build().sim; let embedded = 0, still = 0, longestStill = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const r = rng(seed * 77), s = new Session(level), p = s.player, up = new Vector3(0, 0.3, 0); let yaw = 0, pitch = 0, c = { mx: 0, my: 1, jump: false, tether: false, tuck: 0, open: 0 };
      for (let k = 0; k < 120 * 45; k++) {
        if (k % 20 === 0) { yaw += (r() - 0.5) * 1.1; pitch = (r() - 0.3) * 1.2; c = { mx: Math.round(r() * 2 - 1), my: r() < 0.8 ? 1 : -1, jump: r() < 0.4, tether: r() < 0.6, tuck: r() < 0.3 ? 1 : 0, open: r() < 0.15 ? 1 : 0 }; }
        s.step({ ...c, yaw, aimOrigin: p.hand, aimDir: new Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)), assist: 1 }); s.events.length = 0;
        if (![...p.pos.toArray(), ...p.vel.toArray()].every(Number.isFinite) || p.speed > 90 || p.pos.y < -120) throw new Error(`seed ${seed} step ${k}: pos ${p.pos.toArray()} v ${p.speed}`);
        still = p.speed < 0.05 && !p.grounded && !p.tether.active ? still + 1 : 0; longestStill = Math.max(longestStill, still);
        if (k % 30 === 0 && s.phys.segment(p.pos.clone().add(up), p.pos.clone().sub(up))) embedded++;
      }
      s.free();
    }
    expect(embedded).toBe(0); expect(longestStill).toBeLessThan(60);
  });
});
