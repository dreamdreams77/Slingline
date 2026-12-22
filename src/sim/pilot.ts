import { Vector3 } from 'three';
import { DT } from '../core/tune';
import { anchorPoint } from './tether';
import type { Session } from './session';
import type { StepInput } from './player';

/** One instruction for the scripted athlete: steer at `to`, optionally hold the line, until done. */
export interface Move {
  to: Vector3; hold?: string; tuck?: number; open?: number; jump?: boolean; my?: number;
  /** Strafe while facing `to`; useful when orbiting a post. */
  mx?: number;
  until: (s: Session, t: number) => boolean; note?: string;
}

/**
 * Plays a level through the same StepInput a person produces. Used by tests to prove the course
 * can be completed and to calibrate medals; never by the game itself.
 */
export class Pilot {
  i = 0; t = 0; log: string[] = [];
  constructor(private s: Session, private moves: Move[]) {}
  get done() { return this.i >= this.moves.length || this.s.finished; }

  input(): StepInput {
    const m = this.moves[Math.min(this.i, this.moves.length - 1)], p = this.s.player, head = p.hand;
    const d = m.to.clone().sub(p.pos), yaw = Math.atan2(-d.x, -d.z), aim = m.to.clone().sub(head).normalize();
    if (m.hold && !p.tether.active) {
      const c = this.s.level.anchors.filter((a) => a.id === m.hold || a.id.startsWith(m.hold + '.'))
        .map((a) => anchorPoint(a, head, aim)).sort((a, b) => a.distanceTo(head) - b.distanceTo(head))[0];
      aim.copy(c).sub(head).normalize();
    }
    return { mx: m.mx ?? 0, my: m.my ?? 1, yaw, aimOrigin: head, aimDir: aim, jump: !!m.jump, tether: !!m.hold, tuck: m.tuck ?? 0, open: m.open ?? 0, assist: 1 };
  }

  step() {
    this.s.step(this.input()); this.t += DT;
    const m = this.moves[this.i];
    if (m && m.until(this.s, this.t)) {
      const p = this.s.player;
      this.log.push(`${this.s.time.toFixed(1)}s #${this.i} ${m.note ?? ''} x${p.pos.x.toFixed(0)} y${p.pos.y.toFixed(0)} f${(-p.pos.z).toFixed(0)} v${p.speed.toFixed(0)} vy${p.vel.y.toFixed(0)} ch${p.tether.charge.toFixed(2)}`);
      this.i++; this.t = 0;
    }
  }
}

export const past = (f: number) => (s: Session) => -s.player.pos.z > f;
/** Travelling upward at least this steeply (sine of pitch) and past f. */
export const rising = (sine: number, f = -1e9) => (s: Session) => -s.player.pos.z > f && s.player.vel.y > s.player.speed * sine;
export const after = (sec: number) => (_: Session, t: number) => t > sec;
export const either = (...c: Move['until'][]) => (s: Session, t: number) => c.some((x) => x(s, t));
