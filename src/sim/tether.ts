import { Vector3 } from 'three';
import { TUNE } from '../core/tune';
import { clamp, wrapAngle } from '../core/math';
import type { Anchor, Post } from '../world/types';
import type { PhysicsWorld } from './physics';

const T = TUNE.tether;
const STEP = 0.11; // radians of post covered by each wrap node
const EDGE_OFFSET = 0.1;

export interface Node { p: Vector3; post: Post | null; wind: number; angle: number }

/** Closest point on an anchor to a ray. */
export function anchorPoint(an: Anchor, origin: Vector3, dir: Vector3, out = new Vector3()): Vector3 {
  if (an.kind === 'point' || !an.b) return out.copy(an.a);
  const u = new Vector3().subVectors(an.b, an.a), w = new Vector3().subVectors(an.a, origin);
  const a = u.dot(u), b = u.dot(dir), d = u.dot(w), e = dir.dot(w), den = a - b * b;
  const s = den < 1e-6 ? 0 : clamp((b * e - d) / den);
  return out.copy(an.a).addScaledVector(u, s);
}

/**
 * Elastic tether with real wrapping.
 *
 * The line is a list of fixed nodes (anchor, then every place it bends) plus one live segment
 * from the last node to the hand. Only the live segment pulls. Posts bend the line at their true
 * tangent point; any other solid that gets in the way bends it at the contact edge. What is
 * drawn is this same node list, so picture and physics cannot disagree.
 */
export class Tether {
  active = false;
  anchor: Anchor | null = null;
  nodes: Node[] = [];
  /** Total rest length, including the wrapped part. */
  length = 0;
  /** Current line load, 0..1. */
  tension = 0;
  /** Stored elastic energy available to a launch: follows load up fast, bleeds off slowly. */
  charge = 0;
  taut = false;
  /** Signed turns wound around posts, for feedback. */
  wound = 0;
  private wrapped = 0;

  constructor(private posts: Post[], private phys: PhysicsWorld) {}

  get pivot() { return this.nodes[this.nodes.length - 1].p; }
  get live() { return Math.max(0.5, this.length - this.wrapped); }

  attach(an: Anchor, point: Vector3, hand: Vector3) {
    this.active = true;
    this.anchor = an;
    this.nodes = [{ p: point.clone(), post: null, wind: 0, angle: 0 }];
    this.length = clamp(point.distanceTo(hand), T.min, T.max);
    this.tension = this.charge = this.wrapped = this.wound = 0;
    this.taut = false;
  }

  detach() { this.active = false; this.anchor = null; this.nodes = []; this.tension = this.charge = 0; this.taut = false; }

  private push(n: Node) {
    this.wrapped += this.pivot.distanceTo(n.p);
    this.nodes.push(n);
    if (n.post) this.wound += STEP * n.wind;
  }
  private pop() {
    const n = this.nodes.pop()!;
    this.wrapped = this.nodes.length === 1 ? 0 : this.wrapped - this.pivot.distanceTo(n.p);
    if (n.post) this.wound -= STEP * n.wind;
  }

  /** The socket itself may be moving: carry the first node with it. */
  follow() {
    const n = this.nodes[0], a = this.anchor;
    if (!a || a.kind !== 'point' || n.p.distanceToSquared(a.a) < 1e-10) return;
    n.p.copy(a.a); this.wrapped = 0;
    for (let i = 1; i < this.nodes.length; i++) this.wrapped += this.nodes[i].p.distanceTo(this.nodes[i - 1].p);
  }

  /** Update bends for the hand's new position. */
  wrap(hand: Vector3) {
    for (let i = 0; i < 6; i++) if (!this.unwind(hand)) break;
    const last = this.nodes[this.nodes.length - 1];
    if (last.post) this.windOn(last, hand);
    this.catchPosts(hand);
    this.catchEdges(hand);
  }

  private tangent(post: Post, from: Vector3, side: number) {
    const dx = from.x - post.base.x, dz = from.z - post.base.z;
    const d = Math.max(Math.hypot(dx, dz), post.radius + 1e-4);
    return Math.atan2(dz, dx) + side * Math.acos(post.radius / d);
  }

  private onPost(post: Post, angle: number, y: number) {
    return new Vector3(post.base.x + Math.cos(angle) * post.radius, y, post.base.z + Math.sin(angle) * post.radius);
  }

  private unwind(hand: Vector3): boolean {
    if (this.nodes.length < 2) return false;
    const n = this.nodes[this.nodes.length - 1], prev = this.nodes[this.nodes.length - 2];
    if (n.post) {
      if (n.wind * wrapAngle(this.tangent(n.post, hand, -n.wind) - n.angle) < 0) { this.pop(); return true; }
      return false;
    }
    // Edge bend: let go once the shortcut from the previous node is clear on both sides.
    const mid = new Vector3().addVectors(n.p, hand).multiplyScalar(0.5);
    if (this.clear(prev.p, hand) && this.clear(prev.p, mid)) { this.pop(); return true; }
    return false;
  }

  private clear(a: Vector3, b: Vector3) {
    const h = this.phys.segment(b, a);
    return !h || (1 - h.t) * a.distanceTo(b) < 0.45;
  }

  private windOn(last: Node, hand: Vector3) {
    const post = last.post!;
    for (let i = 0; i < 8; i++) {
      const cur = this.nodes[this.nodes.length - 1];
      const d = cur.wind * wrapAngle(this.tangent(post, hand, -cur.wind) - cur.angle);
      if (d < STEP || this.nodes.length > 160) return;
      const angle = cur.angle + cur.wind * STEP;
      const run = post.radius * STEP;
      const y = cur.p.y + (hand.y - cur.p.y) * clamp(run / Math.max(run, cur.p.distanceTo(hand)));
      if (y < post.base.y || y > post.base.y + post.height) return;
      this.push({ p: this.onPost(post, angle, y), post, wind: cur.wind, angle });
    }
  }

  private catchPosts(hand: Vector3) {
    const last = this.nodes[this.nodes.length - 1];
    const q = last.p, ex = hand.x - q.x, ez = hand.z - q.z, len2 = ex * ex + ez * ez;
    if (len2 < 0.01) return;
    for (const post of this.posts) {
      if (post === last.post) continue;
      const cx = post.base.x - q.x, cz = post.base.z - q.z;
      const t = (cx * ex + cz * ez) / len2;
      if (t <= 0 || t >= 1) continue;
      if (Math.hypot(cx - ex * t, cz - ez * t) > post.radius - 0.02) continue;
      const y = q.y + (hand.y - q.y) * t;
      if (y < post.base.y || y > post.base.y + post.height) continue;
      // The axis lies to one side of the line; the line winds the other way round it.
      const wind = ex * cz - ez * cx > 0 ? 1 : -1;
      const angle = this.tangent(post, q, wind);
      this.push({ p: this.onPost(post, angle, y), post, wind, angle });
      return;
    }
  }

  private catchEdges(hand: Vector3) {
    if (this.nodes.length > 160) return;
    const from = this.pivot;
    const h = this.phys.segment(hand, from);
    if (!h || (1 - h.t) * from.distanceTo(hand) < 0.45) return;
    if (h.t * from.distanceTo(hand) < 0.8) return;
    const p = h.point.addScaledVector(h.normal, EDGE_OFFSET);
    if (this.nodes.filter((n) => !n.post).length > 24 || p.distanceTo(from) < 0.3) return;
    this.push({ p, post: null, wind: 0, angle: 0 });
  }

  /** Apply reel input and the elastic constraint to `vel`. Returns the outward unit direction. */
  pull(hand: Vector3, vel: Vector3, reel: number, pay: number, dt: number): Vector3 {
    const out = new Vector3().subVectors(hand, this.pivot);
    const dist = Math.max(out.length(), 1e-4);
    out.multiplyScalar(1 / dist);

    if (reel > 0) this.length = Math.max(this.wrapped + T.min, this.length - T.reel * reel * dt);
    if (pay > 0 && dist > this.live - 0.6) this.length = Math.min(T.max, this.length + T.pay * pay * dt);
    if (pay <= 0 && dist < this.live) this.length = Math.max(this.wrapped + T.min, this.length - Math.min(T.slack * dt, this.live - dist));

    const stretch = dist - this.live;
    const vr = vel.dot(out), before = vel.length();
    let load = 0;
    if (stretch > 0) {
      load = Math.max(0, T.k * stretch + T.c * vr);
      vel.addScaledVector(out, -load * dt);
      const limit = this.live * T.maxStrain;
      const vr2 = vel.dot(out);
      if (stretch > limit && vr2 > 0) { load += vr2 / dt * 0.1; vel.addScaledVector(out, -vr2); }
      // Elastic catch: outward speed the line absorbs is turned along the arc instead of being lost.
      const after = vel.length();
      if (vr > 0 && after < before && after > 3) vel.multiplyScalar(1 + (T.redirect * (before - after)) / after);
    }
    this.taut = stretch > -0.05;
    const target = clamp(load / T.fullLoad);
    this.tension += (target - this.tension) * (1 - Math.exp(-18 * dt));
    this.charge = this.tension > this.charge
      ? this.charge + (this.tension - this.charge) * (1 - Math.exp(-T.chargeUp * dt))
      : Math.max(this.tension, this.charge - T.chargeDown * dt * (0.25 + this.charge));
    return out;
  }
}
