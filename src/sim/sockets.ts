import { Vector3 } from 'three';
import type { Anchor } from '../world/types';

export interface LiveAnchor extends Anchor { home: Vector3; vel: Vector3; /** Seconds of hold left (brittle). */ fuse: number; /** Seconds until a broken socket is back. */ gone: number }

/**
 * Every socket as it is right now. Levels stay immutable and shareable; anything that slides,
 * turns or snaps lives here, one copy per attempt, and is a pure function of the steps taken.
 */
export class Sockets {
  time = 0;
  list: LiveAnchor[];
  constructor(anchors: Anchor[]) {
    this.list = anchors.map((a) => ({ ...a, a: a.a.clone(), home: a.a.clone(), vel: new Vector3(), fuse: a.brittle ?? 0, gone: 0 }));
    this.reset();
  }
  reset() { this.time = 0; for (const s of this.list) { s.a.copy(s.home); s.vel.set(0, 0, 0); s.fuse = s.brittle ?? 0; s.gone = 0; if (s.orbit) this.turn(s); } }

  private turn(s: LiveAnchor) {
    const o = s.orbit!, a = o.phase + o.w * this.time;
    s.a.set(o.c.x + Math.cos(a) * o.r, o.c.y, o.c.z + Math.sin(a) * o.r); s.vel.set(-Math.sin(a) * o.r * o.w, 0, Math.cos(a) * o.r * o.w);
  }

  /** Returns true when the held socket has just given way. */
  step(dt: number, held: Anchor | null): boolean {
    this.time += dt; let snapped = false;
    for (const s of this.list) {
      const mine = s === held;
      if (s.orbit) this.turn(s);
      if (s.slide) {
        const to = mine ? s.slide.to : s.home, d = to.clone().sub(s.a), l = d.length(), top = mine ? s.slide.speed : 12;
        const v = Math.min(s.vel.length() + (mine ? s.slide.speed * 1.6 : 20) * dt, top);
        if (l <= v * dt || l < 1e-4) { s.a.copy(to); s.vel.set(0, 0, 0); } else { s.vel.copy(d).multiplyScalar(v / l); s.a.addScaledVector(s.vel, dt); }
      }
      if (s.brittle) {
        if (s.gone > 0) { if ((s.gone -= dt) <= 0) { s.gone = 0; s.fuse = s.brittle; } }
        else if (mine) { if ((s.fuse -= dt) <= 0) { s.gone = 3.5; snapped = true; } }
        else s.fuse = Math.min(s.brittle, s.fuse + dt * 0.5);
      }
    }
    return snapped;
  }
}
