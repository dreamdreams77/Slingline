import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { TUNE } from '../core/tune';
import type { ColliderMesh } from '../world/types';

let ready: Promise<void> | null = null;
export const initPhysics = () => (ready ??= RAPIER.init());

const IDENT = { x: 0, y: 0, z: 0, w: 1 };
const SOLID = 0x0001, POST = 0x0002;
const group = (member: number, filter: number) => ((member << 16) | filter) >>> 0;

export interface Hit { t: number; normal: Vector3; wall: boolean }

/**
 * Rapier owns the course geometry and answers every collision question.
 * The athlete is swept through it as a capsule (collide-and-slide) rather than simulated as a
 * dynamic body: the solver's friction and restitution would eat exactly the momentum the
 * game is about.
 */
export class PhysicsWorld {
  private world: RAPIER.World;
  private capsule = new RAPIER.Capsule(TUNE.body.half, TUNE.body.radius);
  private ball = new RAPIER.Ball(0.35);
  private ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 });
  private d = new Vector3();
  private walls = new Set<number>();

  constructor(meshes: ColliderMesh[]) {
    this.world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    for (const m of meshes) {
      const desc = RAPIER.ColliderDesc.trimesh(m.vertices, m.indices);
      desc.setCollisionGroups(group(m.post ? POST : SOLID, 0xffff));
      const c = this.world.createCollider(desc); if (m.wall) this.walls.add(c.handle);
    }
    this.world.step(); // builds the query BVH
  }

  /** Sweep the body capsule along `delta`; returns the first contact as a fraction of delta. */
  sweep(pos: Vector3, delta: Vector3): Hit | null {
    return this.cast(this.capsule, pos, delta);
  }

  sweepBall(pos: Vector3, delta: Vector3): Hit | null {
    return this.cast(this.ball, pos, delta);
  }

  private cast(shape: RAPIER.Shape, pos: Vector3, delta: Vector3): Hit | null {
    const h = this.world.castShape(pos, IDENT, delta, shape, 0, 1, false);
    if (!h) return null;
    // All course colliders are baked in world space, so either normal is usable once oriented.
    const n = new Vector3(h.normal1.x, h.normal1.y, h.normal1.z);
    if (n.dot(delta) > 0) n.negate();
    if (n.lengthSq() < 0.5) n.copy(delta).normalize().negate();
    return { t: h.time_of_impact, normal: n, wall: this.walls.has(h.collider.handle) };
  }

  /** Ray from a to b. Posts are skipped unless asked for: the tether handles those itself. */
  segment(a: Vector3, b: Vector3, includePosts = false): { t: number; point: Vector3; normal: Vector3 } | null {
    const d = this.d.subVectors(b, a);
    this.ray.origin = a; this.ray.dir = d;
    const h = this.world.castRayAndGetNormal(this.ray, 1, true, undefined, group(0xffff, includePosts ? SOLID | POST : SOLID));
    if (!h) return null;
    const normal = new Vector3(h.normal.x, h.normal.y, h.normal.z);
    if (normal.dot(d) > 0) normal.negate();
    return { t: h.timeOfImpact, point: a.clone().addScaledVector(d, h.timeOfImpact), normal };
  }

  /** Push the capsule out of any surface it is touching deeper than `skin`. */
  depenetrate(pos: Vector3, skin: number) {
    const probe = new Vector3();
    for (const oy of [-TUNE.body.half, 0, TUNE.body.half]) {
      probe.copy(pos); probe.y += oy;
      const p = this.world.projectPoint(probe, false);
      if (!p) continue;
      const out = probe.sub(p.point as Vector3);
      const dist = out.length(), want = TUNE.body.radius + skin;
      if (dist > 1e-5 && dist < want) pos.addScaledVector(out, (want - dist) / dist);
    }
  }

  free() { this.world.free(); }
}
