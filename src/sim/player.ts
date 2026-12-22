import { Vector3 } from 'three';
import { TUNE } from '../core/tune';
import { clamp, wrapAngle } from '../core/math';
import type { LevelSim } from '../world/types';
import type { PhysicsWorld } from './physics';
import { Sockets, type LiveAnchor } from './sockets';
import { Tether, anchorPoint } from './tether';

export interface StepInput {
  /** Stick / WASD, camera relative. y is forward. */
  mx: number; my: number;
  yaw: number;
  aimOrigin: Vector3; aimDir: Vector3;
  jump: boolean; tether: boolean;
  /** Context pair: reel on the line, dive off it. / pay out on the line, air-brake off it. */
  tuck: number; open: number;
  /** Widens target assist for touch. */
  assist: number;
}

export type SimEvent =
  | { type: 'attach' | 'whiff' | 'jump' | 'wrap' | 'vault' | 'plant' | 'wallrun' | 'walljump' | 'snap' }
  | { type: 'sling' | 'linejump'; quality: number }
  | { type: 'release'; quality: number; launch: number; pitch: number }
  | { type: 'land'; clean: boolean; impact: number }
  | { type: 'bonk'; impact: number }
  | { type: 'gate'; index: number; streak: number }
  | { type: 'rearm'; index: number }
  | { type: 'checkpoint'; index: number; time: number }
  | { type: 'finish'; time: number }
  | { type: 'section'; index: number; time: number }
  | { type: 'recover' };

/** Gust strength 0..1: a swell, a peak, and a lull long enough to go through. */
export const gustAt = (g: { period: number; phase: number }, t: number) => Math.pow(Math.max(0, Math.sin(((t / g.period + g.phase) % 1) * Math.PI * 2)), 1.3);

const UP = new Vector3(0, 1, 0);
const SKIN = 0.02;

export class Player {
  pos = new Vector3();
  vel = new Vector3();
  grounded = false;
  groundNormal = new Vector3(0, 1, 0);
  tether: Tether;
  diving = false;
  braking = false;
  inWind = 0;
  airTime = 0;
  /** What a tether press would catch right now. */
  target: { anchor: LiveAnchor; point: Vector3 } | null = null;
  /** Launch bonus from flow, 0..1. */
  flow = 0;
  events: SimEvent[] = [];
  sockets: Sockets;
  /** Feet dug in, drawing the line back. */
  planted = false;
  /** Normal of the wall being run along. */
  wall: Vector3 | null = null;

  private draw = 0; private wallTime = 0; private wallCool = 0; private windCut = 0;
  private coyote = 0; private buffer = 0; private jumpHeld = false; private tetherHeld = false;
  private seek = 0; private reach = false; private noSnap = 0; private lastWrap = 0; private vaultLock = 0;

  constructor(private level: LevelSim, private phys: PhysicsWorld) {
    this.tether = new Tether(level.posts, phys); this.sockets = new Sockets(level.anchors);
  }

  get hand() { return new Vector3(this.pos.x, this.pos.y + 0.75, this.pos.z); }
  get speed() { return this.vel.length(); }

  reset(p: Vector3) {
    this.pos.copy(p); this.vel.set(0, 0, 0); this.tether.detach();
    this.grounded = false; this.airTime = 0; this.seek = 0; this.reach = false; this.tetherHeld = true; this.jumpHeld = true;
    this.diving = this.braking = this.planted = false; this.wall = null; this.wallCool = this.windCut = 0;
  }

  step(inp: StepInput, dt: number) {
    if (this.sockets.step(dt, this.tether.anchor)) { this.release(inp); this.reach = false; this.events.push({ type: 'snap' }); }
    if (this.tether.active) this.tether.follow();
    this.findTarget(inp);
    this.tetherInput(inp, dt);
    const wish = this.wish(inp);
    this.jumpInput(inp, dt);
    this.plantInput(inp);

    if (this.planted) this.brace(inp, wish, dt);
    else if (this.wall) this.skim(inp, wish, dt);
    else if (this.tether.active) this.swing(inp, wish, dt);
    else if (this.grounded) this.run(wish, dt);
    else this.fly(inp, wish, dt);

    this.wind(dt);
    this.vel.multiplyScalar(Math.max(0, 1 - TUNE.air.drag * this.speed * dt));
    const s = this.speed;
    if (s > TUNE.air.maxSpeed) this.vel.multiplyScalar(1 - Math.min(1, 3 * dt) * (1 - TUNE.air.maxSpeed / s));

    this.move(dt);
    this.probeGround(dt);
  }

  private wish(inp: StepInput) {
    const m = Math.min(1, Math.hypot(inp.mx, inp.my));
    if (m < 0.08) return new Vector3();
    const s = Math.sin(inp.yaw), c = Math.cos(inp.yaw);
    // yaw 0 faces -Z.
    return new Vector3(inp.mx * c - inp.my * s, 0, -inp.mx * s - inp.my * c).normalize().multiplyScalar(m);
  }

  // --- tether -------------------------------------------------------------

  private findTarget(inp: StepInput) {
    this.target = null;
    const range = TUNE.tether.range, hand = this.hand;
    const cone = (TUNE.tether.assistDeg * inp.assist * Math.PI) / 180;
    const aimYaw = Math.atan2(-inp.aimDir.x, -inp.aimDir.z), aimPitch = Math.asin(clamp(inp.aimDir.y, -1, 1));
    const found: { anchor: LiveAnchor; point: Vector3; score: number }[] = [];
    const to = new Vector3();
    for (const anchor of this.sockets.list) {
      if (anchor.gone > 0) continue;
      const point = anchorPoint(anchor, inp.aimOrigin, inp.aimDir);
      const d = point.distanceTo(hand);
      if (d > range || d < 2.5) continue;
      // Sockets hang overhead while people look where they are going, so aiming too low is forgiven most.
      to.subVectors(point, inp.aimOrigin).normalize();
      const up = Math.asin(clamp(to.y, -1, 1)), side = wrapAngle(Math.atan2(-to.x, -to.z) - aimYaw) * Math.cos(up);
      const lift = up - aimPitch, miss = Math.hypot(side, lift * (lift > 0 ? TUNE.tether.assistUp : 1));
      if (miss > cone) continue;
      found.push({ anchor, point, score: (1 - Math.cos(miss)) * 9 + (d / range) * 0.35 });
    }
    found.sort((a, b) => a.score - b.score);
    for (const f of found.slice(0, 5)) {
      const h = this.phys.segment(hand, f.point);
      if (h && (1 - h.t) * hand.distanceTo(f.point) > 0.6) continue;
      this.target = f;
      return;
    }
  }

  private tetherInput(inp: StepInput, dt: number) {
    const pressed = inp.tether && !this.tetherHeld;
    this.tetherHeld = inp.tether;
    if (pressed) { this.seek = TUNE.tether.seek; this.reach = true; }
    if (!inp.tether) {
      this.seek = 0; this.reach = false;
      if (this.tether.active) this.release(inp);
      return;
    }
    if (this.tether.active) return;
    // Still holding means still reaching: looking up a moment late must never strand anyone.
    if (this.target && this.reach) {
      this.tether.attach(this.target.anchor, this.target.point, this.hand);
      this.seek = 0; this.reach = false; this.lastWrap = 0; this.wall = null;
      this.events.push({ type: 'attach' });
    } else if (this.seek > 0 && (this.seek -= dt) <= 0) this.events.push({ type: 'whiff' });
  }

  /** Backing away from a socket with your feet on the ground draws the line like a catapult. */
  private plantInput(inp: StepInput) {
    if (this.planted) {
      if (!this.tether.active) this.planted = false;
      else if (!this.grounded || inp.my > 0.35 || inp.tuck > 0.3) { this.planted = false; this.tether.length = this.tether.pivot.distanceTo(this.hand); }
      return;
    }
    // Standing still with a line braces too, so nobody is plucked off a deck while they line up.
    if (!this.tether.active || !this.grounded || inp.tuck > 0.3 || this.tether.nodes.length > 1 || this.speed > (inp.my < -0.35 ? 14 : 5) || inp.my > 0.1) return;
    this.planted = true; this.draw = 0;
    this.events.push({ type: 'plant' });
  }

  private brace(inp: StepInput, wish: Vector3, dt: number) {
    const T = TUNE.plant, t = this.tether, out = this.hand.sub(t.pivot), dist = out.length();
    out.setY(0).normalize();
    // Drawing follows intent, so a wall or an edge at your back never cheats you of a full pull.
    const back = wish.dot(out), pace = TUNE.ground.run * T.pace; let s = this.draw;
    this.draw = s = clamp(s + (back > 0 ? back * (1.02 - s * s * s) : back * 0.4) * pace * dt / T.draw);
    const go = wish.clone().addScaledVector(out, -back).multiplyScalar(0.5).addScaledVector(out, back * (back > 0 ? 1.02 - s * s * s : 0.4));
    go.multiplyScalar(pace); go.addScaledVector(this.groundNormal, -go.dot(this.groundNormal));
    this.vel.lerp(go, 1 - Math.exp(-14 * dt));
    // Heels dig in at the edge: nobody can see behind them.
    const step = this.pos.clone().addScaledVector(this.vel, 0.12).setY(this.pos.y), foot = step.clone(); foot.y -= 2.4;
    if (!this.phys.segment(step, foot, true)) this.vel.multiplyScalar(0.2 * Math.exp(-20 * dt));
    this.diving = this.braking = false;
    t.length = dist; t.taut = true; t.tension += (s - t.tension) * (1 - Math.exp(-20 * dt)); t.charge = s;
  }

  private sling(inp: StepInput) {
    const T = TUNE.plant, q = this.tether.charge, dir = this.tether.pivot.clone().sub(this.hand).normalize();
    this.tether.detach(); this.planted = false;
    if (q < 0.12) return;
    dir.lerp(inp.aimDir, T.aim * clamp(dir.dot(inp.aimDir) * 1.5)).normalize(); dir.y = Math.max(dir.y, T.minRise); dir.normalize();
    this.vel.copy(dir).multiplyScalar(T.base + T.power * Math.pow(q, 0.85) * (1 + 0.1 * this.flow));
    this.grounded = false; this.noSnap = 0.25; this.coyote = 0; this.airTime = 0.1;
    this.events.push({ type: 'sling', quality: q });
  }

  /** Along a runnable wall: nearly weightless for a moment, then the wall lets you go. */
  private skim(inp: StepInput, wish: Vector3, dt: number) {
    const W = TUNE.wall, n = this.wall!; this.wallTime += dt; this.diving = this.braking = false;
    const heavy = clamp((this.wallTime - W.hold) / W.fade);
    this.vel.y -= TUNE.gravity * (W.gravity + (1 - W.gravity) * heavy) * dt;
    const flat = Math.hypot(this.vel.x, this.vel.z);
    if (flat > 0.1 && flat < W.pace && wish.lengthSq() > 0) { const k = Math.min(W.pace, flat + 16 * dt) / flat; this.vel.x *= k; this.vel.z *= k; }
    const reach = n.clone().multiplyScalar(-0.7), hit = this.phys.sweep(this.pos, reach);
    if (!hit || !hit.wall || Math.abs(hit.normal.y) > 0.7 || inp.tuck > 0.3 || wish.dot(n) > 0.75 || heavy >= 1 || flat < 4) { this.wall = null; this.wallCool = 0.3; return; }
    this.pos.addScaledVector(reach, Math.max(0, hit.t - SKIN / 0.7)); n.copy(hit.normal);
    const sp = this.speed; this.vel.addScaledVector(n, -this.vel.dot(n)); if (this.vel.lengthSq() > 0.01) this.vel.setLength(sp);
  }

  private release(inp: StepInput) {
    if (this.planted) { this.sling(inp); return; }
    const charge = this.tether.charge, v = this.speed;
    this.tether.detach();
    if (this.grounded || v < 4) { this.events.push({ type: 'release', quality: 0, launch: 0, pitch: 0 }); return; }
    const dir = this.vel.clone().normalize();
    const pitch = Math.asin(clamp(dir.y, -1, 1));
    // The line's stored stretch fires along your travel, bent toward where you look.
    const launch = charge * TUNE.tether.launch * (1 + 0.25 * this.flow);
    const aim = inp.aimDir.clone();
    const agree = clamp(dir.dot(aim));
    dir.addScaledVector(aim, TUNE.tether.aimBlend * agree).normalize();
    // Quality reads the two things the player controls: how loaded the line was and the exit angle.
    const angle = pitch < 0 ? clamp(1 + pitch * 2.2) * 0.6 : pitch < 0.95 ? 1 : clamp(1 - (pitch - 0.95) * 1.8);
    const quality = clamp(charge * 1.25) * angle;
    this.vel.addScaledVector(dir, launch * (0.35 + 0.65 * angle));
    this.events.push({ type: 'release', quality, launch, pitch });
  }

  private swing(inp: StepInput, wish: Vector3, dt: number) {
    this.diving = false; this.braking = false;
    this.vel.y -= TUNE.gravity * dt;
    const hand = this.hand;
    this.tether.wrap(hand);
    const wound = Math.abs(this.tether.wound);
    if (wound > this.lastWrap + 0.5) { this.lastWrap = wound; this.events.push({ type: 'wrap' }); }
    // Solved in the socket's own frame, so a moving socket carries you and throws you with its speed.
    const ride = this.tether.nodes.length === 1 && this.tether.anchor?.kind === 'point' ? (this.tether.anchor as LiveAnchor).vel : null;
    if (ride) this.vel.sub(ride);
    const out = this.tether.pull(hand, this.vel, inp.tuck, inp.open, dt);
    if (ride) this.vel.add(ride);
    // Lean: pushes only along the arc, never against the line.
    const lean = wish.clone().multiplyScalar(TUNE.tether.steer);
    if (this.tether.taut) lean.addScaledVector(out, -lean.dot(out));
    if (this.grounded) { this.run(wish, dt); return; }
    this.vel.addScaledVector(lean, dt);
  }

  // --- body ---------------------------------------------------------------

  private jumpInput(inp: StepInput, dt: number) {
    const pressed = inp.jump && !this.jumpHeld;
    this.coyote = this.grounded ? TUNE.jump.coyote : this.coyote - dt;
    this.buffer = pressed ? TUNE.jump.buffer : this.buffer - dt;
    if (this.jumpHeld && !inp.jump && !this.grounded && this.vel.y > 0 && this.vel.y < TUNE.jump.speed && !this.tether.active && this.airTime < 0.4) this.vel.y *= TUNE.jump.cut;
    this.jumpHeld = inp.jump;
    if (pressed && this.wall) {
      this.vel.addScaledVector(this.wall, TUNE.wall.kick); this.vel.y = Math.max(this.vel.y, 0) + TUNE.wall.rise;
      this.wall = null; this.wallCool = 0.35; this.buffer = 0; this.events.push({ type: 'walljump' }); return;
    }
    const L = TUNE.lineJump, q = this.tether.charge;
    if (pressed && this.tether.active && !this.grounded && q > L.minCharge) {
      this.tether.detach(); this.vel.x *= L.keep; this.vel.z *= L.keep; this.vel.y = Math.max(this.vel.y, this.vel.y * 0.4) + L.base + L.power * q;
      this.buffer = 0; this.events.push({ type: 'linejump', quality: q }); return;
    }
    if (this.buffer > 0 && this.coyote > 0) {
      this.vel.y = Math.max(this.vel.y, 0) + TUNE.jump.speed;
      this.grounded = false; this.buffer = this.coyote = 0; this.noSnap = 0.12;
      this.events.push({ type: 'jump' });
    }
  }

  private run(wish: Vector3, dt: number) {
    const g = TUNE.ground, n = this.groundNormal;
    this.diving = this.braking = false;
    const dir = wish.clone().addScaledVector(n, -wish.dot(n));
    const want = wish.length() * g.run;
    // Slopes trade height for speed.
    const pull = new Vector3(0, -g.slopePull, 0); pull.addScaledVector(n, -pull.dot(n));
    if (wish.lengthSq() > 0 || this.speed > 4) this.vel.addScaledVector(pull, dt);
    const v = this.speed;
    if (want < 0.5) {
      const s = Math.max(0, v - g.stop * dt * (v > g.run ? 0.5 : 1));
      if (v > 0) this.vel.multiplyScalar(s / v);
      return;
    }
    dir.normalize();
    if (v > want && this.vel.dot(dir) > 0.3 * v) {
      // Carrying more speed than asked for: keep it, bleed gently, allow carving. Only a clearly
      // eased-off stick brakes, so a thumb that is not quite at full tilt still gets the whole hill.
      const ease = 1 - clamp(want / g.run / 0.7);
      const s = Math.max(want, v - (g.overspeedDrag + ease * 20) * dt);
      this.vel.lerp(dir.multiplyScalar(v), 1 - Math.exp(-4.5 * dt)).normalize().multiplyScalar(s);
    } else {
      const dv = dir.multiplyScalar(want).sub(this.vel), m = dv.length(), step = g.accel * dt;
      this.vel.addScaledVector(dv, m > step ? step / m : 1);
    }
  }

  private fly(inp: StepInput, wish: Vector3, dt: number) {
    const a = TUNE.air;
    this.diving = inp.tuck > 0.3; this.braking = !this.diving && inp.open > 0.3;
    this.vel.y -= TUNE.gravity * dt;
    const h = Math.hypot(this.vel.x, this.vel.z);
    if (wish.lengthSq() > 0) {
      const dirx = wish.x, dirz = wish.z, along = this.vel.x * dirx + this.vel.z * dirz;
      // Add speed only up to running pace; above that, steering turns momentum instead of creating it.
      if (along < TUNE.ground.run) { this.vel.x += dirx * a.steer * dt; this.vel.z += dirz * a.steer * dt; }
      if (h > 6) {
        const cur = Math.atan2(this.vel.x, this.vel.z), to = Math.atan2(dirx, dirz);
        let d = to - cur; d = Math.atan2(Math.sin(d), Math.cos(d));
        if (Math.abs(d) < 2.2) {
          const turn = clamp(d, -a.carve * dt, a.carve * dt) * (this.braking ? 1.9 : 1), hh = Math.hypot(this.vel.x, this.vel.z);
          this.vel.x = Math.sin(cur + turn) * hh; this.vel.z = Math.cos(cur + turn) * hh;
        }
      }
    }
    if (this.diving) {
      this.vel.y -= TUNE.dive.accel * dt;
      const l = Math.hypot(inp.aimDir.x, inp.aimDir.z) || 1;
      this.vel.x += (inp.aimDir.x / l) * TUNE.dive.forward * dt; this.vel.z += (inp.aimDir.z / l) * TUNE.dive.forward * dt;
    }
    if (this.braking) {
      const k = Math.exp(-TUNE.brake.drag * dt);
      this.vel.x *= k; this.vel.z *= k;
      if (this.vel.y < 0) this.vel.y += TUNE.brake.lift * dt;
      if (this.vel.y < -TUNE.brake.fallCap) this.vel.y = Math.min(-TUNE.brake.fallCap, this.vel.y + 40 * dt);
    }
  }

  private wind(dt: number) {
    this.inWind = 0; this.windCut -= dt;
    const ax = new Vector3(), rel = new Vector3();
    for (const w of this.level.winds) {
      ax.subVectors(w.b, w.a); const len = ax.length(); ax.multiplyScalar(1 / len);
      rel.subVectors(this.pos, w.a); const t = rel.dot(ax);
      if (t < 0 || t > len) continue;
      const r = rel.addScaledVector(ax, -t).length();
      if (r > w.radius) continue;
      if (this.windCut > 0 && ax.y > 0.5) continue;
      this.inWind = 1;
      if (w.gust) { // shoves sideways in pulses; feet on the ground feel far less of it
        const puff = gustAt(w.gust, this.sockets.time);
        this.inWind = puff; this.vel.addScaledVector(ax, w.accel * puff * (this.grounded || this.wall ? 0.25 : 1) * dt); continue;
      }
      const v = this.vel.dot(ax);
      if (v < w.speed) this.vel.addScaledVector(ax, Math.min(w.accel * dt, w.speed - v));
      if (ax.y > 0.5 && this.grounded) { this.grounded = false; this.noSnap = 0.2; }
      // Streams are caught, not aimed at: lifts hold you in the column, jets bear your weight.
      const lift = ax.y > 0.7;
      this.vel.addScaledVector(rel, (lift ? -7 : -3) * dt);
      const side = this.vel.clone().addScaledVector(ax, -this.vel.dot(ax));
      this.vel.addScaledVector(side, Math.exp(-(lift ? 3.2 : 2) * dt) - 1);
      if (!lift && !this.diving) this.vel.y += TUNE.gravity * 0.8 * dt; // jets carry you
    }
  }

  private move(dt: number) {
    const left = this.vel.clone().multiplyScalar(dt);
    const planes: Vector3[] = [];
    for (let i = 0; i < 4 && left.lengthSq() > 1e-10; i++) {
      const hit = this.phys.sweep(this.pos, left);
      if (!hit) { this.pos.add(left); break; }
      const len = left.length();
      const go = Math.max(0, hit.t * len - SKIN / Math.max(0.15, -hit.normal.dot(left) / len));
      this.pos.addScaledVector(left, go / len);
      left.multiplyScalar(1 - go / len);
      const n = hit.normal, into = this.vel.dot(n);
      if (hit.wall && this.meetWall(n)) break;
      if (n.y < TUNE.ground.minNormalY && !this.grounded && this.vault(n)) break;
      if (n.y < TUNE.ground.minNormalY && this.grounded && this.stepUp(left)) continue;
      if (into < 0) {
        if (n.y >= TUNE.ground.minNormalY && !this.grounded) this.land(n, -into);
        else {
          // A lift that presses you against something lets go, so nobody is ever pinned.
          if (n.y < -0.15 && this.inWind && this.windCut <= 0) { this.windCut = 0.55; this.vel.x += n.x * 5; this.vel.z += n.z * 5; }
          if (-into > 13) this.events.push({ type: 'bonk', impact: -into });
          this.vel.addScaledVector(n, -into);
        }
      }
      left.addScaledVector(n, -left.dot(n));
      for (const p of planes) if (left.dot(p) < 0) left.addScaledVector(p, -left.dot(p));
      planes.push(n);
    }
    this.phys.depenetrate(this.pos, SKIN * 0.5);
  }

  private meetWall(n: Vector3): boolean {
    if (this.wall || this.grounded || this.tether.active || this.wallCool > 0 || this.diving || Math.abs(n.y) > 0.6) return false;
    const along = this.vel.clone().addScaledVector(n, -this.vel.dot(n)), sp = this.speed;
    if (Math.hypot(along.x, along.z) < TUNE.wall.minSpeed) return false;
    // Turned along the wall, most of the approach speed is kept.
    this.vel.copy(along).setLength(Math.max(9, along.length() * 0.35 + sp * 0.65)); this.vel.y = clamp(this.vel.y, 3.2, 10);
    this.wall = n.clone(); this.wallTime = 0; this.events.push({ type: 'wallrun' });
    return true;
  }

  /** Kerbs and deck seams up to knee height are walked over, not into. */
  private stepUp(left: Vector3): boolean {
    const H = 0.5, up = this.pos.clone(), rise = new Vector3(0, H, 0);
    if (this.phys.sweep(up, rise)) return false;
    up.y += H;
    const fwd = new Vector3(left.x, 0, left.z);
    if (fwd.lengthSq() < 1e-10) return false;
    fwd.setLength(Math.max(0.12, fwd.length()));
    if (this.phys.sweep(up, fwd)) return false;
    up.add(fwd);
    const down = this.phys.sweep(up, rise.negate());
    if (!down || down.normal.y < TUNE.ground.minNormalY) return false;
    up.y -= Math.max(0, H * down.t - SKIN);
    this.pos.copy(up);
    left.set(0, 0, 0);
    return true;
  }

  private land(n: Vector3, impact: number) {
    const speed = this.speed;
    this.vel.addScaledVector(n, -this.vel.dot(n));
    // A shallow approach keeps everything; a flat slam costs speed.
    const steep = impact / Math.max(speed, 1);
    const clean = impact < 19 || steep < 0.72;
    if (!clean) this.vel.multiplyScalar(0.7);
    this.grounded = true; this.groundNormal.copy(n);
    if (this.airTime > 0.25) this.events.push({ type: 'land', clean, impact });
  }

  /** Catch a lip that was only just missed, so near misses stay in motion. */
  private vault(n: Vector3): boolean {
    if (this.vaultLock > 0 || this.tether.active || this.vel.y < -16) return false;
    if (this.vel.x * n.x + this.vel.z * n.z > -2) return false;
    const over = this.pos.clone().addScaledVector(new Vector3(n.x, 0, n.z).normalize(), -0.85);
    const top = over.clone(); top.y += 1.5; over.y -= 0.9;
    const h = this.phys.segment(top, over, true);
    if (!h || h.normal.y < 0.7 || h.t < 0.02) return false;
    const rise = h.point.y - (this.pos.y - 0.9) + 0.35;
    this.vel.y = Math.sqrt(2 * TUNE.gravity * Math.max(0.3, rise));
    this.vaultLock = 0.5; this.noSnap = 0.1;
    this.vel.x = -n.x * 6 + this.vel.x * 0.2; this.vel.z = -n.z * 6 + this.vel.z * 0.2;
    this.pos.addScaledVector(n, 0.05);
    this.events.push({ type: 'vault' });
    return true;
  }

  private probeGround(dt: number) {
    this.noSnap -= dt; this.vaultLock -= dt; this.wallCool -= dt;
    const was = this.grounded;
    const reach = was ? 0.3 : 0.06;
    if (this.noSnap > 0 || (!was && this.vel.y > 1)) this.grounded = false;
    else {
      const hit = this.phys.sweep(this.pos, UP.clone().multiplyScalar(-reach));
      if (hit && hit.normal.y >= TUNE.ground.minNormalY) {
        // Fast over a crest: leave the ground instead of sticking to it.
        const lift = this.vel.dot(hit.normal);
        if (was && lift > 3.5) this.grounded = false;
        else {
          if (!was) this.land(hit.normal, Math.max(0, -lift));
          this.grounded = true; this.groundNormal.copy(hit.normal);
          this.pos.y -= Math.max(0, hit.t * reach - SKIN);
          const s = this.speed; // follow the slope without paying for it
          this.vel.addScaledVector(hit.normal, -this.vel.dot(hit.normal));
          if (this.vel.lengthSq() > 0.01) this.vel.setLength(s);
        }
      } else this.grounded = false;
    }
    if (this.grounded) this.wall = null;
    if (this.tether.active && !this.planted && this.grounded && this.tether.tension > 0.35) { this.grounded = false; this.noSnap = 0.1; }
    this.airTime = this.grounded ? 0 : this.airTime + dt;
  }
}
