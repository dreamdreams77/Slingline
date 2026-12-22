import * as THREE from 'three';
import { clamp, damp, lerp, wrapAngle } from '../core/math';
import type { PhysicsWorld } from '../sim/physics';

const ZERO = new THREE.Vector3();

/** Third-person rig: player owns the angle, the rig owns distance, lead and lens. */
export class CameraRig {
  yaw = 0; pitch = -0.12;
  private look = new THREE.Vector3(); private dist = 7; private fov = 66; private roll = 0; private shake = 0; private clear = 1; private quiet = 9; private lead = new THREE.Vector3(); private off = new THREE.Vector3();
  constructor(public cam: THREE.PerspectiveCamera) {}

  turn(dx: number, dy: number) { this.yaw = wrapAngle(this.yaw - dx); this.pitch = clamp(this.pitch - dy, -1.25, 1.1); if (Math.abs(dx) + Math.abs(dy) > 0.002) this.quiet = 0; }
  kick(x: number) { this.shake = Math.min(1, this.shake + x); }
  snap(p: THREE.Vector3, yaw: number) { this.yaw = yaw; this.pitch = -0.12; this.look.copy(p); this.lead.set(0, 0, 0); this.off.set(0, 0, 0); this.dist = 7; this.roll = this.shake = 0; this.quiet = 9; }
  dir(out = new THREE.Vector3()) { const c = Math.cos(this.pitch); return out.set(-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c); }

  update(p: THREE.Vector3, vel: THREE.Vector3, o: { grounded: boolean; line: THREE.Vector3 | null; assist: number; motion: number; shake: number; wall?: THREE.Vector3 | null; planted?: boolean }, phys: PhysicsWorld | null, dt: number) {
    const speed = vel.length(), flat = Math.hypot(vel.x, vel.z), k = clamp((speed - 8) / 40);
    this.quiet += dt;
    // Assist eases the view toward travel once the player's own hand has been still for a moment.
    if (o.assist > 0 && !o.planted && flat > 7 && this.quiet > 0.35) {
      const want = Math.atan2(-vel.x, -vel.z), d = wrapAngle(want - this.yaw), g = o.assist * clamp((flat - 7) / 12) * clamp((this.quiet - 0.35) * 2);
      if (Math.abs(d) < 2.4) this.yaw = wrapAngle(this.yaw + d * (1 - Math.exp(-2.3 * g * dt)));
      const wp = clamp(vel.y / Math.max(speed, 1) * 0.45 - 0.08 + (o.line ? 0.1 : 0), -0.55, 0.35); this.pitch = damp(this.pitch, wp, 1.5 * g, dt);
    }
    this.look.x = damp(this.look.x, p.x, 22, dt); this.look.z = damp(this.look.z, p.z, 22, dt); this.look.y = damp(this.look.y, p.y, o.grounded ? 12 : 18, dt);
    // Exponential follow trails by v/rate; cancel it so the athlete never slides out of frame.
    const look = this.look.clone().add(new THREE.Vector3(vel.x / 22, vel.y / (o.grounded ? 12 : 18), vel.z / 22).multiplyScalar(0.8));
    this.lead.lerp(vel.clone().multiplyScalar(0.035 * o.motion), 1 - Math.exp(-3 * dt));
    look.add(this.lead); look.y += 0.95;
    this.dist = damp(this.dist, lerp(5.2, 7.8, k) + (o.line ? 0.8 : 0), 2.6, dt);
    // Along a wall the view swings out over open air, where there is something to see.
    this.off.lerp(o.wall ? new THREE.Vector3(o.wall.x, 0.25, o.wall.z).setLength(2.6) : ZERO, 1 - Math.exp(-(o.wall ? 9 : 4) * dt));
    const d = this.dir(), right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), from = look.clone().addScaledVector(right, 0.55 * (1 - this.off.length() / 2.6)).add(this.off);
    const back = d.clone().multiplyScalar(-this.dist);
    let c = 1; if (phys) { const h = phys.sweepBall(from, back); if (h) c = Math.max(0.16, h.t - 0.02); }
    this.clear = c < this.clear ? damp(this.clear, c, 28, dt) : damp(this.clear, c, 3.5, dt);
    if (c < this.clear - 0.25) this.clear = c;
    this.cam.position.copy(from).addScaledVector(back, this.clear);
    const turn = o.line && !o.grounded ? clamp(right.dot(o.line) * 0.22, -0.16, 0.16) * k : o.wall ? clamp(-right.dot(o.wall) * 0.2, -0.2, 0.2) : 0;
    this.roll = damp(this.roll, turn * o.motion, 3, dt);
    this.shake = Math.max(0, this.shake - dt * 2.8); const s = this.shake * this.shake * o.shake, t = performance.now() * 0.001;
    this.cam.rotation.set(this.pitch + Math.sin(t * 61) * 0.014 * s, this.yaw + Math.sin(t * 47 + 1) * 0.014 * s, -this.roll + Math.sin(t * 53 + 2) * 0.02 * s, 'YXZ');
    this.fov = damp(this.fov, lerp(66, 66 + 20 * o.motion, k), 3.2, dt);
    // Tall screens keep the same horizontal view.
    const a = this.cam.aspect, f = a < 1.2 ? (2 * Math.atan(Math.tan((this.fov * Math.PI) / 360) * Math.min(1.45, 1.2 / a)) * 180) / Math.PI : this.fov;
    if (Math.abs(this.cam.fov - f) > 0.01) { this.cam.fov = f; this.cam.updateProjectionMatrix(); }
    this.cam.updateMatrixWorld();
  }
}
